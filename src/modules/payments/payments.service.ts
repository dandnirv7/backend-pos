import type { Db } from '../../db/client.js';
import { findOrderPayments } from './payments.repository.js';

export function paymentService(db: Db) {
  return {
    async listOrderPayments(outletId: string, orderId: string) {
      const rows = await findOrderPayments(db, outletId, orderId);
      return rows.map(({ amount, roundingAmount, ...row }) => ({
        ...row, amount: amount.toString(), roundingAmount: roundingAmount.toString(),
      }));
    },
  };
}

export type PaymentService = ReturnType<typeof paymentService>;
