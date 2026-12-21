import { sql } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import { ApiError } from '../../shared/http.js';
import type { AppBindings } from '../../shared/http.js';
import { fingerprint } from '../../shared/idempotency.js';
import type { OrdersService } from '../orders/orders.service.js';
import { claimBatch, claimMutation, findBatch, findMutation, saveBatch, saveMutation } from './sync.repository.js';
import { mutationResult, syncResult } from './sync.schemas.js';
import type { MutationResult, SyncPush } from './sync.schemas.js';

type Device = AppBindings['Variables']['device'];
function isConstraintConflict(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ('code' in error && (error.code === '23505' || error.code === '23503')) return true;
  return isConstraintConflict(error.cause);
}

export function syncService(db: Db, orders: OrdersService) {
  async function applyMutation(tx: Tx, device: Device, mutation: SyncPush['mutations'][number]): Promise<MutationResult> {
    const { mutationId } = mutation;
    const digest = fingerprint(mutation);
    if (!await claimMutation(tx, device.id, mutationId, digest)) {
      const previous = await findMutation(tx, device.id, mutationId);
      if (previous?.fingerprint !== digest) return { mutationId, status: 'REJECTED', error: 'MUTATION_ID_REUSED' };
      const saved = mutationResult.parse(previous.result);
      return saved.status === 'REJECTED' ? saved : { ...saved, status: 'DUPLICATE' };
    }

    let result: MutationResult;
    try {
      const applied = await tx.transaction((savepoint) => orders.upsert(savepoint, device, mutation.payload));
      result = { mutationId, status: applied ? 'APPLIED' : 'DUPLICATE', error: null };
    } catch (error) {
      if (!(error instanceof ApiError) && !isConstraintConflict(error)) throw error;
      result = { mutationId, status: 'REJECTED', error: error instanceof ApiError ? error.code : 'ORDER_CONFLICT' };
    }
    await saveMutation(tx, device.id, mutationId, result);
    return result;
  }

  return {
    push(device: Device, key: string, input: SyncPush) {
      if (input.deviceId !== device.id) throw new ApiError(403, 'WRONG_DEVICE', 'ID perangkat tidak cocok dengan token.');
      const digest = fingerprint(input);
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${device.id}, 1))`);
        if (!await claimBatch(tx, device.id, key, digest)) {
          const previous = await findBatch(tx, device.id, key);
          if (previous?.fingerprint !== digest) throw new ApiError(409, 'IDEMPOTENCY_KEY_REUSED', 'Kunci telah dipakai untuk data lain.');
          return syncResult.parse(previous.result);
        }
        const results: MutationResult[] = [];
        for (const mutation of input.mutations) results.push(await applyMutation(tx, device, mutation));
        await saveBatch(tx, device.id, key, { results });
        return { results };
      });
    },
  };
}
export type SyncService = ReturnType<typeof syncService>;
