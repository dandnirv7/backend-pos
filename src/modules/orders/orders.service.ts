import { v7 } from 'uuid';
import type { Env } from '../../config/env.js';
import type { Db, Tx } from '../../db/client.js';
import type { DiscountSnapshot, orderItems } from '../../db/schema.js';
import { calculateBill } from '../../lib/pricing.js';
import { ApiError } from '../../shared/http.js';
import type { AppBindings } from '../../shared/http.js';
import { writeOrderEvent } from '../realtime/realtime.repository.js';
import {
  deleteDraftLines, insertAudit, insertLines, insertOrder, lockOrder, orderLines,
  outletProductIds, outletRates, updateLine, updateOrder,
} from './orders.repository.js';
import type { OrderSnapshot } from './orders.schemas.js';

type Device = AppBindings['Variables']['device'];
type Rates = { pb1RateBp: number; serviceRateBp: number; serviceOnTakeaway: boolean };
type Line = { unitPrice: string | bigint; qty: number; status: string; discount?: DiscountSnapshot | null };
const discountInput = (value?: DiscountSnapshot | null) =>
  value ? { type: value.type, value: BigInt(value.value) } : undefined;
const totals = (items: Line[], type: 'DINE_IN' | 'TAKEAWAY', rates: Rates, billDiscount?: DiscountSnapshot | null) =>
  calculateBill({
    pb1RateBp: rates.pb1RateBp, serviceRateBp: rates.serviceRateBp, serviceOnTakeaway: rates.serviceOnTakeaway,
    type, billDiscount: discountInput(billDiscount),
    items: items.map((item) => ({
      basePrice: BigInt(item.unitPrice), quantity: item.qty, discount: discountInput(item.discount),
      voided: item.status === 'VOIDED',
    })),
  });
const orderTotals = ({ subtotal, discountTotal, serviceCharge, pb1Amount, grandTotal }: ReturnType<typeof totals>) =>
  ({ subtotal, discountTotal, serviceCharge, pb1Amount, grandTotal });
const invalid = (message: string) => new ApiError(422, 'INVALID_ORDER_STATE', message);

function checkSnapshot(snapshot: OrderSnapshot, prior: (typeof orderItems.$inferSelect)[]) {
  const { items, order } = snapshot;
  const byId = new Map(items.map((item) => [item.id, item]));
  const oldItems = new Map(prior.map((item) => [item.id, item]));
  if (byId.size !== items.length) throw invalid('ID item tidak boleh berulang.');
  if (order.status !== 'OPEN' && items.some((item) => item.status !== 'DRAFT')) {
    throw invalid('Item terkirim harus berasal dari pesanan OPEN.');
  }
  if (order.status === 'OPEN' && !order.queueNumber) throw invalid('Nomor antrean wajib untuk order OPEN.');
  if (items.some((item) => item.status === 'VOIDED' && oldItems.get(item.id)?.status !== 'VOIDED')) {
    throw invalid('Gunakan aksi void dengan persetujuan supervisor.');
  }
  for (const old of prior) {
    if (old.status === 'DRAFT') continue;
    const item = byId.get(old.id);
    if (!item || item.status !== old.status || item.qty !== old.qty || item.unitPrice !== old.unitPrice.toString()
      || item.productId !== old.productId || item.productName !== old.productName || item.station !== old.station
      || item.discount?.type !== old.discount?.type || item.discount?.value !== old.discount?.value) {
      throw invalid('Item terkirim atau void tidak dapat diubah melalui snapshot.');
    }
  }
}

export function ordersService(db: Db, env: Env) {
  return {
    async upsert(tx: Tx, device: Device, snapshot: OrderSnapshot) {
      const { order, items } = snapshot;
      const existing = await lockOrder(tx, order.id);
      if (existing && (existing.outletId !== device.outletId || existing.deviceId !== device.id)) {
        throw new ApiError(409, 'ORDER_CONFLICT', 'ID pesanan tidak tersedia untuk perangkat ini.');
      }
      if (existing && existing.version >= order.version) return false;
      if (existing && (existing.orderNumber !== order.orderNumber || existing.businessDate !== order.businessDate
        || existing.type !== order.type || (existing.queueNumber && existing.queueNumber !== order.queueNumber)
        || (existing.status !== 'DRAFT' && (existing.status !== 'OPEN' || order.status !== 'OPEN')))) {
        throw invalid('Transisi atau identitas pesanan tidak valid.');
      }
      const publishedDay = order.businessDate.slice(2).replaceAll('-', '');
      if (!order.orderNumber.startsWith(`${device.code}-${publishedDay}-`)) throw invalid('Nomor pesanan tidak cocok dengan perangkat/tanggal.');
      const prior = existing ? await orderLines(tx, order.id) : [];
      checkSnapshot(snapshot, prior);
      const ids = [...new Set(items.map((item) => item.productId))];
      if (ids.length && (await outletProductIds(tx, device.outletId, ids)).length !== ids.length) {
        throw invalid('Produk tidak tersedia di outlet.');
      }
      const settings = existing ?? await outletRates(tx, device.outletId);
      const rates = {
        pb1RateBp: settings?.pb1RateBp ?? env.PB1_RATE_BP,
        serviceRateBp: settings?.serviceRateBp ?? env.SERVICE_RATE_BP,
        serviceOnTakeaway: settings?.serviceOnTakeaway ?? env.SERVICE_ON_TAKEAWAY,
      };
      const computed = totals(items, order.type, rates, order.billDiscount);
      const values = { ...order, ...orderTotals(computed), ...rates, outletId: device.outletId, deviceId: device.id,
        queueNumber: order.queueNumber ?? null, billDiscount: order.billDiscount ?? null };
      if (existing) {
        await updateOrder(tx, order.id, values);
        await deleteDraftLines(tx, order.id);
      } else await insertOrder(tx, values);
      const retained = new Set(prior.filter((item) => item.status !== 'DRAFT').map((item) => item.id));
      const lines = items.flatMap((item, index) => retained.has(item.id) ? [] : [{
        ...item, orderId: order.id, ...computed.lines[index],
      }]);
      if (lines.length) await insertLines(tx, lines);
      await writeOrderEvent(tx, {
        outletId: device.outletId, deviceId: device.id, orderId: order.id,
        topic: 'order.upserted', payload: { orderId: order.id, version: order.version },
      });
      return true;
    },
    voidItem(device: Device, userId: string, approvedBy: string, orderId: string, itemId: string,
      input: { reason: string; stockAction: 'RESTOCK' | 'WASTE' }) {
      return db.transaction(async (tx) => {
        const order = await lockOrder(tx, orderId);
        if (!order || order.outletId !== device.outletId || order.deviceId !== device.id) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.');
        }
        const items = await orderLines(tx, orderId);
        const item = items.find((line) => line.id === itemId);
        if (!item) throw new ApiError(404, 'ITEM_NOT_FOUND', 'Item tidak ditemukan.');
        if (order.status !== 'OPEN' || order.paymentStatus !== 'UNPAID' || item.status !== 'SENT') {
          throw invalid('Hanya item SENT di order OPEN yang belum dibayar dapat di-void.');
        }
        if (order.version >= 2147483647) throw invalid('Versi pesanan tidak dapat ditambah.');
        const computed = totals(items.map((line) => line.id === itemId ? { ...line, status: 'VOIDED' } : line),
          order.type, order, order.billDiscount);
        const version = order.version + 1;
        await updateLine(tx, itemId, {
          status: 'VOIDED', voidReason: input.reason, voidStockAction: input.stockAction,
          voidApprovedBy: approvedBy, voidedAt: new Date(),
        });
        await updateOrder(tx, orderId, { ...orderTotals(computed), version });
        await insertAudit(tx, {
          id: v7(), outletId: device.outletId, action: 'ORDER_ITEM_VOID', entity: 'order_item', entityId: itemId,
          userId, approvedBy, deviceId: device.id, data: { orderId, ...input },
        });
        await writeOrderEvent(tx, {
          outletId: device.outletId, deviceId: device.id, orderId,
          topic: 'order.item_voided', payload: { orderId, itemId, version },
        });
        return { orderId, itemId, version, status: 'VOIDED' as const, grandTotal: computed.grandTotal.toString() };
      });
    },
  };
}
export type OrdersService = ReturnType<typeof ordersService>;
