type Discount = { type: 'PERCENT' | 'AMOUNT'; value: bigint };
type LineInput = {
  basePrice: bigint;
  quantity: number;
  variantDelta?: bigint;
  modifierDeltas?: bigint[];
  discount?: Discount;
  voided?: boolean;
};

export type BillInput = {
  items: LineInput[];
  billDiscount?: Discount;
  type: 'DINE_IN' | 'TAKEAWAY';
  serviceOnTakeaway?: boolean;
  serviceRateBp: number;
  pb1RateBp: number;
  method?: 'CASH' | 'EDC' | 'QRIS_STATIC' | 'QRIS_DYNAMIC';
  paidTotal?: bigint;
  cashRoundingUnit?: bigint;
  tendered?: bigint;
};

const min = (a: bigint, b: bigint) => a < b ? a : b;
const atRate = (base: bigint, bp: bigint) => {
  if (bp < 0n || bp > 10_000n) throw new RangeError('Invalid basis points');
  return (base * bp + 5_000n) / 10_000n;
};
const discountFor = (total: bigint, discount?: Discount) => {
  if (!discount) return 0n;
  if (discount.value < 0n) throw new RangeError('Invalid discount');
  return discount.type === 'PERCENT' ? atRate(total, discount.value) : min(total, discount.value);
};

export function calculateBill(input: BillInput) {
  const lines = input.items.map((item) => {
    const unitPrice = item.basePrice + (item.variantDelta ?? 0n)
      + (item.modifierDeltas ?? []).reduce((sum, delta) => sum + delta, 0n);
    if (unitPrice < 0n || !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw new RangeError('Invalid unit price or quantity');
    }
    const lineSubtotal = item.voided ? 0n : unitPrice * BigInt(item.quantity);
    return { unitPrice, lineSubtotal, lineDiscount: discountFor(lineSubtotal, item.discount) };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.lineSubtotal, 0n);
  const itemDiscount = lines.reduce((sum, line) => sum + line.lineDiscount, 0n);
  const billDiscount = discountFor(subtotal - itemDiscount, input.billDiscount);
  const discountTotal = itemDiscount + billDiscount;
  const net = subtotal - discountTotal;
  const serviceCharge = input.type === 'DINE_IN' || input.serviceOnTakeaway
    ? atRate(net, BigInt(input.serviceRateBp)) : 0n;
  const pb1Amount = atRate(net + serviceCharge, BigInt(input.pb1RateBp));
  const grandTotal = net + serviceCharge + pb1Amount;
  const paid = input.paidTotal ?? 0n;
  const unit = input.cashRoundingUnit ?? 100n;
  if (unit < 1n || paid < 0n || (input.tendered !== undefined && input.tendered < 0n)) {
    throw new RangeError('Invalid payment input');
  }
  const due = grandTotal - min(grandTotal, paid);
  const roundingAmount = input.method === 'CASH' ? -(due % unit) : 0n;
  const payable = due + roundingAmount;
  const change = input.method === 'CASH' && input.tendered !== undefined && input.tendered >= payable
    ? input.tendered - payable : null;
  return { lines, subtotal, discountTotal, serviceCharge, pb1Amount, grandTotal, due, roundingAmount, payable, change };
}
