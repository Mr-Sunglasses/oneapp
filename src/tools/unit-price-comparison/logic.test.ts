import { describe, expect, it } from 'vitest';
import { compareItems, formatUnitPrice, referencesFor, type Item } from './logic';

const item = (label: string, price: number, quantity: number, unitId: string, packs = 1): Item => ({ label, price, quantity, unitId, packs });

describe('unit price comparison', () => {
  it('finds the cheapest per kilogram across units', () => {
    const result = compareItems([item('Small', 2.5, 500, 'g'), item('Big', 4, 1, 'kg')]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.dimension).toBe('mass');
    expect(result.ranked[0]).toMatchObject({ label: 'Big', unitPrice: 4, best: true, percentMore: 0 });
    expect(result.ranked[1]).toMatchObject({ label: 'Small', unitPrice: 5, best: false });
    expect(result.ranked[1]!.percentMore).toBeCloseTo(25);
    expect(result.savingsPerReference).toBeCloseTo(1);
  });

  it('counts multipacks', () => {
    const result = compareItems([item('6-pack', 6, 330, 'ml', 6), item('2 L bottle', 3, 2, 'l')], '100ml');
    if (!result.ok) throw new Error(result.error);
    expect(result.ranked[0]!.label).toBe('2 L bottle');
    expect(result.ranked[0]!.unitPrice).toBeCloseTo(0.15);
    expect(result.ranked[1]!.unitPrice).toBeCloseTo(6 / 19.8);
  });

  it('converts imperial units', () => {
    const result = compareItems([item('A', 1, 1, 'lb'), item('B', 1, 16, 'oz')], 'lb');
    if (!result.ok) throw new Error(result.error);
    expect(result.ranked[0]!.unitPrice).toBeCloseTo(1);
    expect(result.ranked[1]!.unitPrice).toBeCloseTo(1);
    expect(result.ranked.every((entry) => entry.best)).toBe(true);
  });

  it('falls back to the default reference when it does not match the units', () => {
    const result = compareItems([item('A', 3, 3, 'item'), item('B', 5, 4, 'item')], 'kg');
    if (!result.ok) throw new Error(result.error);
    expect(result.ranked[0]).toMatchObject({ label: 'A', unitPrice: 1 });
  });

  it('rejects mixed dimensions and bad input', () => {
    expect(compareItems([item('A', 1, 1, 'kg'), item('B', 1, 1, 'l')])).toMatchObject({ ok: false, error: expect.stringContaining('Mixed units') });
    expect(compareItems([item('A', 1, 1, 'kg')]).ok).toBe(false);
    expect(compareItems([item('A', 1, 0, 'kg'), item('B', 1, 1, 'kg')])).toMatchObject({ ok: false, error: expect.stringContaining('A: size') });
    expect(compareItems([item('', -1, 1, 'kg'), item('B', 1, 1, 'kg')])).toMatchObject({ ok: false, error: expect.stringContaining('Option 1') });
    expect(compareItems([item('A', 1, 1, 'kg', 1.5), item('B', 1, 1, 'kg')]).ok).toBe(false);
  });

  it('lists references per dimension and formats small unit prices', () => {
    expect(referencesFor('volume').map((ref) => ref.id)).toEqual(['100ml', 'l', 'floz']);
    expect(formatUnitPrice(0.0123)).toBe('$0.0123');
    expect(formatUnitPrice(4)).toBe('$4.00');
  });
});
