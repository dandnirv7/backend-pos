import { z } from '@hono/zod-openapi';
import { uuidV7 } from '../../shared/http.js';
import { orderSnapshot } from '../orders/orders.schemas.js';

export const mutation = z.strictObject({
  mutationId: uuidV7,
  type: z.literal('order.upsert'),
  createdAt: z.iso.datetime(),
  payload: orderSnapshot,
});
export const syncPush = z.strictObject({ deviceId: uuidV7, mutations: z.array(mutation).min(1).max(100) });
export const mutationResult = z.object({
  mutationId: uuidV7, status: z.enum(['APPLIED', 'DUPLICATE', 'REJECTED']),
  error: z.string().nullable(),
});
export const syncResult = z.object({ results: z.array(mutationResult) });
export type SyncPush = z.infer<typeof syncPush>;
export type MutationResult = z.infer<typeof mutationResult>;
