import { asc, eq, isNull, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { changeLog, outboxEvents } from '../../db/schema.js';

export const outboxChannel = 'pos_outbox';

export async function writeOrderEvent(tx: Tx, event: {
  outletId: string; deviceId: string; orderId: string; topic: string; payload: Record<string, unknown>;
}) {
  await tx.insert(changeLog).values({
    outletId: event.outletId, originDeviceId: event.deviceId, entity: 'orders', entityId: event.orderId, op: 'UPSERT',
  });
  await tx.insert(outboxEvents).values({ outletId: event.outletId, topic: event.topic, payload: event.payload });
  await tx.execute(sql`select pg_notify(${outboxChannel}, '')`);
}

export const pendingEvents = (tx: Tx) => tx.select().from(outboxEvents).where(isNull(outboxEvents.dispatchedAt))
  .orderBy(asc(outboxEvents.id)).limit(50).for('update', { skipLocked: true });
export const markDispatched = (tx: Tx, id: bigint) =>
  tx.update(outboxEvents).set({ dispatchedAt: new Date() }).where(eq(outboxEvents.id, id));
