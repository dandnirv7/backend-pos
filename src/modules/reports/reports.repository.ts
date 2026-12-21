import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { orders } from '../../db/schema.js';

export async function paidDailyTotals(db: Db, outletId: string, day: string) {
  const [totals] = await db.select({
    count: sql<string>`count(*)::text`,
    grandTotal: sql<string>`coalesce(sum(${orders.grandTotal}), 0)::text`,
    serviceCharge: sql<string>`coalesce(sum(${orders.serviceCharge}), 0)::text`,
    pb1Amount: sql<string>`coalesce(sum(${orders.pb1Amount}), 0)::text`,
  }).from(orders).where(and(eq(orders.outletId, outletId), eq(orders.businessDate, day),
    eq(orders.status, 'COMPLETED'), eq(orders.paymentStatus, 'PAID')));
  return totals;
}
