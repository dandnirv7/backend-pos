import { sql } from 'drizzle-orm';
import {
  bigint, boolean, date, index, integer, jsonb, pgEnum, pgTable, primaryKey,
  text, timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

const money = (name: string) => bigint(name, { mode: 'bigint' }).notNull().default(sql`0`);
const ts = (name: string) => timestamp(name, { withTimezone: true });
const created = () => ts('created_at').notNull().defaultNow();
const updated = () => ts('updated_at').notNull().defaultNow();
export const deviceRole = pgEnum('device_role', ['POS_HUB', 'POS', 'KDS', 'KIOSK']);
export const staffRole = pgEnum('user_role', ['OWNER', 'SUPERVISOR', 'CASHIER', 'BARISTA', 'KITCHEN']);
export const station = pgEnum('station', ['BARISTA', 'KITCHEN', 'NONE']);
export const orderType = pgEnum('order_type', ['DINE_IN', 'TAKEAWAY']);
export const orderStatus = pgEnum('order_status', ['DRAFT', 'PENDING_PAYMENT', 'OPEN', 'COMPLETED', 'CANCELLED', 'VOIDED', 'LATE_PAYMENT_REVIEW']);
export const itemStatus = pgEnum('item_status', ['DRAFT', 'SENT', 'VOIDED']);
export const stockAction = pgEnum('stock_action', ['RESTOCK', 'WASTE']);
export const paymentStatus = pgEnum('payment_status', ['UNPAID', 'PARTIAL', 'PAID', 'REFUNDED']);
export const payMethod = pgEnum('pay_method', ['CASH', 'EDC', 'QRIS_STATIC', 'QRIS_DYNAMIC']);
export const payState = pgEnum('pay_state', ['PENDING', 'SETTLED', 'EXPIRED', 'FAILED', 'REFUNDED']);

export const outlets = pgTable('outlets', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('Asia/Jakarta'),
});
export const outletSettings = pgTable('outlet_settings', {
  outletId: uuid('outlet_id').primaryKey().references(() => outlets.id),
  pb1RateBp: integer('pb1_rate_bp'),
  serviceRateBp: integer('service_rate_bp'),
  serviceOnTakeaway: boolean('service_on_takeaway'),
  cashRoundingUnit: integer('cash_rounding_unit'),
  mdrQrisBp: integer('mdr_qris_bp').notNull().default(70),
  mdrEdcBp: integer('mdr_edc_bp').notNull().default(0),
  businessDayStartsAt: text('business_day_starts_at').notNull().default('04:00'),
  updatedAt: updated(),
});
export const devices = pgTable('devices', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  code: text('code').notNull(),
  role: deviceRole('role').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  active: boolean('active').notNull().default(true),
}, (t) => [uniqueIndex('device_code').on(t.outletId, t.code)]);
export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  name: text('name').notNull(),
  role: staffRole('role').notNull(),
  pinHash: text('pin_hash').notNull(),
  active: boolean('active').notNull().default(true),
});
export const pinAttempts = pgTable('pin_attempts', {
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  userId: uuid('user_id').notNull(),
  count: integer('count').notNull(),
  resetsAt: ts('resets_at').notNull(),
}, (t) => [primaryKey({ columns: [t.outletId, t.userId] })]);

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
});
export const products = pgTable('products', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  categoryId: uuid('category_id').notNull().references(() => categories.id),
  name: text('name').notNull(),
  basePrice: money('base_price'),
  stationTarget: station('station_target').notNull().default('BARISTA'),
  isSoldOut: boolean('is_sold_out').notNull().default(false),
  active: boolean('active').notNull().default(true),
});
export const tables = pgTable('tables', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  name: text('name').notNull(),
  active: boolean('active').notNull().default(true),
});

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  deviceId: uuid('device_id').notNull().references(() => devices.id),
  orderNumber: text('order_number').notNull(),
  businessDate: date('business_date').notNull(),
  queueNumber: text('queue_number'),
  source: text('source').notNull().default('POS_CASHIER'),
  type: orderType('type').notNull(),
  status: orderStatus('status').notNull(),
  paymentStatus: paymentStatus('payment_status').notNull().default('UNPAID'),
  subtotal: money('subtotal'),
  discountTotal: money('discount_total'),
  serviceCharge: money('service_charge'),
  serviceRateBp: integer('service_rate_bp').notNull(),
  serviceOnTakeaway: boolean('service_on_takeaway').notNull(),
  pb1Amount: money('pb1_amount'),
  pb1RateBp: integer('pb1_rate_bp').notNull(),
  grandTotal: money('grand_total'),
  billDiscount: jsonb('bill_discount').$type<DiscountSnapshot>(),
  version: integer('version').notNull(),
  createdAt: created(),
  updatedAt: updated(),
}, (t) => [
  uniqueIndex('orders_number').on(t.outletId, t.orderNumber),
  index('orders_business_date').on(t.outletId, t.businessDate),
]);
export type DiscountSnapshot = { type: 'PERCENT' | 'AMOUNT'; value: string };
export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  productId: uuid('product_id').notNull().references(() => products.id),
  productName: text('product_name').notNull(),
  station: station('station').notNull(),
  unitPrice: money('unit_price'),
  qty: integer('qty').notNull(),
  lineSubtotal: money('line_subtotal'),
  lineDiscount: money('line_discount'),
  discount: jsonb('discount').$type<DiscountSnapshot>(),
  status: itemStatus('status').notNull(),
  voidReason: text('void_reason'),
  voidStockAction: stockAction('void_stock_action'),
  voidApprovedBy: uuid('void_approved_by').references(() => users.id),
  voidedAt: ts('voided_at'),
}, (t) => [index('order_items_order').on(t.orderId)]);
export const payments = pgTable('payments', {
  id: uuid('id').primaryKey(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  method: payMethod('method').notNull(),
  state: payState('state').notNull().default('PENDING'),
  amount: money('amount'),
  roundingAmount: money('rounding_amount'),
  edcApprovalCode: text('edc_approval_code'),
  reference: text('reference'),
  mdrAmount: money('mdr_amount'),
  createdAt: created(),
}, (t) => [index('payments_order').on(t.orderId)]);

export const idempotencyKeys = pgTable('idempotency_keys', {
  deviceId: uuid('device_id').notNull().references(() => devices.id),
  key: uuid('key').notNull(),
  fingerprint: text('fingerprint').notNull(),
  result: jsonb('result').$type<unknown>(),
  createdAt: created(),
}, (t) => [primaryKey({ columns: [t.deviceId, t.key] })]);
export const syncMutations = pgTable('sync_mutations', {
  deviceId: uuid('device_id').notNull().references(() => devices.id),
  mutationId: uuid('mutation_id').notNull(),
  fingerprint: text('fingerprint').notNull(),
  result: jsonb('result').$type<unknown>(),
  appliedAt: created(),
}, (t) => [primaryKey({ columns: [t.deviceId, t.mutationId] })]);
export const outboxEvents = pgTable('outbox_events', {
  id: bigint('id', { mode: 'bigint' }).generatedAlwaysAsIdentity().primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  topic: text('topic').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: created(),
  dispatchedAt: ts('dispatched_at'),
}, (t) => [index('outbox_pending').on(t.id).where(sql`${t.dispatchedAt} is null`)]);
export const changeLog = pgTable('change_log', {
  seq: bigint('seq', { mode: 'bigint' }).generatedAlwaysAsIdentity().primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id').notNull(),
  op: text('op').notNull(),
  originDeviceId: uuid('origin_device_id').references(() => devices.id),
  createdAt: created(),
}, (t) => [index('change_log_outlet_seq').on(t.outletId, t.seq)]);
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey(),
  outletId: uuid('outlet_id').notNull().references(() => outlets.id),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: uuid('entity_id').notNull(),
  userId: uuid('user_id').notNull().references(() => users.id),
  approvedBy: uuid('approved_by').notNull().references(() => users.id),
  deviceId: uuid('device_id').notNull().references(() => devices.id),
  data: jsonb('data').notNull(),
  createdAt: created(),
});
