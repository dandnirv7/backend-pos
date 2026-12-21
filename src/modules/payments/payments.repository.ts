import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { orders, payments } from '../../db/schema.js';

export function findOrderPayments(db: Db, outletId: string, orderId: string) {
  return db.select({ id: payments.id, method: payments.method, state: payments.state,
    amount: payments.amount, roundingAmount: payments.roundingAmount })
    .from(payments).innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(eq(orders.outletId, outletId), eq(orders.id, orderId))).orderBy(asc(payments.createdAt)).limit(100);
}
