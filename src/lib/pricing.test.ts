import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { calculateBill } from './pricing.js';
import type { BillInput } from './pricing.js';

const moneyKeys = new Set(['basePrice', 'variantDelta', 'modifierDeltas', 'value', 'cashRoundingUnit', 'paidTotal', 'tendered']);
const cases = JSON.parse(
  readFileSync(new URL('../../fixtures/pricing/bills.json', import.meta.url), 'utf8'),
  (key, value) => moneyKeys.has(key) ? (Array.isArray(value) ? value.map(BigInt) : BigInt(value)) : value,
) as { name: string; input: BillInput; expected: Record<string, string | null> }[];

describe('calculateBill', () => {
  it.each(cases)('$name', ({ input, expected }) => {
    const { lines, ...bill } = calculateBill(input);
    expect(lines).toHaveLength(input.items.length);
    expect(Object.fromEntries(Object.entries(bill).map(([key, value]) => [key, value?.toString() ?? null]))).toEqual(expected);
  });

  it('keeps integer precision above Number.MAX_SAFE_INTEGER', () => {
    const { grandTotal } = calculateBill({
      items: [{ basePrice: 9007199254740993n, quantity: 1 }],
      type: 'DINE_IN', serviceRateBp: 0, pb1RateBp: 0,
    });
    expect(grandTotal).toBe(9007199254740993n);
  });
});
