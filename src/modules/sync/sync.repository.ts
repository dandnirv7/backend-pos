import { and, eq } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { idempotencyKeys, syncMutations } from '../../db/schema.js';

export async function claimBatch(tx: Tx, deviceId: string, key: string, fingerprint: string) {
  const rows = await tx.insert(idempotencyKeys).values({ deviceId, key, fingerprint }).onConflictDoNothing().returning();
  return rows.length > 0;
}
const batchWhere = (deviceId: string, key: string) =>
  and(eq(idempotencyKeys.deviceId, deviceId), eq(idempotencyKeys.key, key));
export async function findBatch(tx: Tx, deviceId: string, key: string) {
  const [row] = await tx.select().from(idempotencyKeys).where(batchWhere(deviceId, key));
  return row;
}
export const saveBatch = (tx: Tx, deviceId: string, key: string, result: unknown) =>
  tx.update(idempotencyKeys).set({ result }).where(batchWhere(deviceId, key));

export async function claimMutation(tx: Tx, deviceId: string, mutationId: string, fingerprint: string) {
  const rows = await tx.insert(syncMutations).values({ deviceId, mutationId, fingerprint }).onConflictDoNothing().returning();
  return rows.length > 0;
}
const mutationWhere = (deviceId: string, mutationId: string) =>
  and(eq(syncMutations.deviceId, deviceId), eq(syncMutations.mutationId, mutationId));
export async function findMutation(tx: Tx, deviceId: string, mutationId: string) {
  const [row] = await tx.select().from(syncMutations).where(mutationWhere(deviceId, mutationId));
  return row;
}
export const saveMutation = (tx: Tx, deviceId: string, mutationId: string, result: unknown) =>
  tx.update(syncMutations).set({ result }).where(mutationWhere(deviceId, mutationId));
