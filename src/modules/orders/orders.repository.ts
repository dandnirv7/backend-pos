import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { auditLogs, orderItems, orders, outletSettings, products } from '../../db/schema.js';

export async function lockOrder(tx: Tx, id: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`);
  const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
  return order;
}
export const orderLines = (tx: Tx, id: string) =>
  tx.select().from(orderItems).where(eq(orderItems.orderId, id));
export async function outletRates(tx: Tx, outletId: string) {
  const [settings] = await tx.select().from(outletSettings).where(eq(outletSettings.outletId, outletId));
  return settings;
}
export const outletProductIds = (tx: Tx, outletId: string, ids: string[]) =>
  tx.select({ id: products.id }).from(products).where(and(eq(products.outletId, outletId), inArray(products.id, ids)));
export const insertOrder = (tx: Tx, order: typeof orders.$inferInsert) => tx.insert(orders).values(order);
export const updateOrder = (tx: Tx, id: string, values: Partial<typeof orders.$inferInsert>) =>
  tx.update(orders).set({ ...values, updatedAt: new Date() }).where(eq(orders.id, id));
export const deleteDraftLines = (tx: Tx, orderId: string) =>
  tx.delete(orderItems).where(and(eq(orderItems.orderId, orderId), eq(orderItems.status, 'DRAFT')));
export const insertLines = (tx: Tx, lines: (typeof orderItems.$inferInsert)[]) =>
  tx.insert(orderItems).values(lines);
export const updateLine = (tx: Tx, itemId: string, values: Partial<typeof orderItems.$inferInsert>) =>
  tx.update(orderItems).set(values).where(eq(orderItems.id, itemId));
export const insertAudit = (tx: Tx, entry: typeof auditLogs.$inferInsert) => tx.insert(auditLogs).values(entry);
