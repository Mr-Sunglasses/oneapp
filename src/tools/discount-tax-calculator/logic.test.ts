import { describe, expect, it } from 'vitest';
import { calculateDiscount, calculateTax, formatMoney, originalFromSale, parseAmount } from './logic';

describe('discount and tax calculator', () => {
  it('applies a single discount', () => {
    expect(calculateDiscount({ price: 80, discounts: [25], taxPercent: 0 })).toMatchObject({ ok: true, discounted: 60, saved: 20, effectivePercent: 25, final: 60 });
  });

  it('stacks discounts multiplicatively, not additively', () => {
    const result = calculateDiscount({ price: 100, discounts: [20, 10], taxPercent: 0 });
    expect(result).toMatchObject({ ok: true, discounted: 72, saved: 28, effectivePercent: 28 });
    expect(result.ok && result.steps).toEqual([
      { percent: 20, saved: 20, priceAfter: 80 },
      { percent: 10, saved: 8, priceAfter: 72 },
    ]);
  });

  it('adds tax after the discount', () => {
    expect(calculateDiscount({ price: 50, discounts: [10], taxPercent: 8 })).toMatchObject({ discounted: 45, tax: 3.6, final: 48.6 });
  });

  it('handles a zero price and rejects bad percentages', () => {
    expect(calculateDiscount({ price: 0, discounts: [50], taxPercent: 0 })).toMatchObject({ ok: true, effectivePercent: 0, final: 0 });
    expect(calculateDiscount({ price: 10, discounts: [120], taxPercent: 0 }).ok).toBe(false);
    expect(calculateDiscount({ price: -1, discounts: [], taxPercent: 0 }).ok).toBe(false);
    expect(calculateDiscount({ price: 10, discounts: [], taxPercent: 101 }).ok).toBe(false);
  });

  it('adds tax to a net price', () => {
    expect(calculateTax(100, 20, 'add')).toEqual({ ok: true, net: 100, tax: 20, gross: 120, splitHalf: 10 });
  });

  it('removes tax from a gross price', () => {
    expect(calculateTax(118, 18, 'remove')).toEqual({ ok: true, net: 100, tax: 18, gross: 118, splitHalf: 9 });
    expect(calculateTax(10, 7.5, 'remove')).toMatchObject({ net: 9.3, tax: 0.7 });
  });

  it('finds the original price from a sale price', () => {
    expect(originalFromSale(75, 25)).toEqual({ ok: true, value: 100 });
    expect(originalFromSale(10, 100).ok).toBe(false);
  });

  it('parses typed amounts', () => {
    expect(parseAmount('12,50')).toEqual({ ok: true, value: 12.5 });
    expect(parseAmount('1,234.50')).toEqual({ ok: true, value: 1234.5 });
    expect(parseAmount(' 99 ')).toEqual({ ok: true, value: 99 });
    expect(parseAmount('').ok).toBe(false);
    expect(parseAmount('12abc').ok).toBe(false);
  });

  it('formats money', () => {
    expect(formatMoney(48.6)).toBe('$48.60');
    expect(formatMoney(1, 'NOT_A_CURRENCY')).toBe('1.00');
  });
});
