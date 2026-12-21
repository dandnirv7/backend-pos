import { z } from '@hono/zod-openapi';
import { itemStatus, orderType, station, stockAction } from '../../db/schema.js';
import { rupiah, uuidV7 } from '../../shared/http.js';

const discount = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('PERCENT'), value: z.string().regex(/^(0|[1-9][0-9]{0,3}|10000)$/) }),
  z.strictObject({ type: z.literal('AMOUNT'), value: rupiah }),
]);
const item = z.strictObject({
  id: uuidV7,
  productId: uuidV7,
  productName: z.string().trim().min(1).max(160),
  station: z.enum(station.enumValues),
  unitPrice: rupiah,
  qty: z.number().int().min(1).max(999),
  discount: discount.nullish(),
  status: z.enum(itemStatus.enumValues),
});
export const orderSnapshot = z.strictObject({
  order: z.strictObject({
    id: uuidV7,
    orderNumber: z.string().regex(/^[A-Z]-\d{6}-\d{4}$/),
    businessDate: z.iso.date(),
    queueNumber: z.string().regex(/^[A-Z][1-9][0-9]{0,7}$/).nullish(),
    type: z.enum(orderType.enumValues),
    status: z.enum(['DRAFT', 'OPEN', 'CANCELLED']),
    version: z.number().int().min(1).max(2147483646),
    billDiscount: discount.nullish(),
  }),
  items: z.array(item).max(100),
});
export type OrderSnapshot = z.infer<typeof orderSnapshot>;

export const voidRequest = z.object({ reason: z.string().trim().min(1).max(500), stockAction: z.enum(stockAction.enumValues) });
export const voidResponse = z.object({
  orderId: uuidV7, itemId: uuidV7, status: z.literal('VOIDED'), version: z.number().int(), grandTotal: z.string(),
});
