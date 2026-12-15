import { describe, expect, it } from 'vitest';
import { calculateTip, formatMoney, parseBillInput } from './logic';

describe('tip splitter', () => {
  it('calculates tip, total and per-person share', () => {
    expect(calculateTip({ bill: 100, tipPercent: 15, people: 2, roundUp: false })).toEqual({ ok: true, tip: 15, total: 115, perPerson: 57.5, rounding: 0 });
    expect(calculateTip({ bill: 80, tipPercent: 20, people: 3, roundUp: false })).toMatchObject({ tip: 16, total: 96, perPerson: 32 });
  });

  it('rounds each share up when requested', () => {
    const result = calculateTip({ bill: 100, tipPercent: 10, people: 3, roundUp: true });
    expect(result).toMatchObject({ perPerson: 36.67, total: 110.01 });
    expect(result.ok && result.rounding).toBeCloseTo(0.01, 2);
  });

  it('validates inputs', () => {
    expect(calculateTip({ bill: -1, tipPercent: 10, people: 1, roundUp: false }).ok).toBe(false);
    expect(calculateTip({ bill: 10, tipPercent: 101, people: 1, roundUp: false }).ok).toBe(false);
    expect(calculateTip({ bill: 10, tipPercent: 10, people: Number.NaN, roundUp: false }).ok).toBe(false);
  });

  it('parses bill input with comma decimals and thousands separators', () => {
    expect(parseBillInput('12,50')).toEqual({ ok: true, value: 12.5 });
    expect(parseBillInput('1,234.50')).toEqual({ ok: true, value: 1234.5 });
    expect(parseBillInput('  100 ')).toEqual({ ok: true, value: 100 });
    expect(parseBillInput('')).toMatchObject({ ok: false });
    expect(parseBillInput('   ')).toMatchObject({ ok: false });
    expect(parseBillInput('abc')).toMatchObject({ ok: false });
  });

  it('formats money and caps invalid currency formatting', () => {
    expect(formatMoney(12.5)).toBe('$12.50');
    expect(formatMoney(Number.NaN)).toBe('—');
    expect(formatMoney(1, 'NOT_A_CURRENCY')).toBe('1.00');
  });
});
