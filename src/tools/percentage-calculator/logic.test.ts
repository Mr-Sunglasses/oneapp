import { describe, expect, it } from 'vitest';
import { calculatePercentage, formatNumber, formatPercent, parsePercentInput, PERCENT_MODE_LABELS } from './logic';

describe('percentage calculator', () => {
  it('calculates a percentage of a number', () => {
    expect(calculatePercentage('percentOf', 20, 150)).toEqual({ ok: true, value: 30, expression: '20% of 150 = 30' });
  });

  it('calculates what percent and percentage change', () => {
    expect(calculatePercentage('whatPercent', 30, 150)).toMatchObject({ ok: true, value: 20 });
    expect(calculatePercentage('change', 200, 250)).toMatchObject({ ok: true, value: 25 });
    expect(calculatePercentage('change', 250, 200)).toMatchObject({ ok: true, value: -20 });
  });

  it('adds and subtracts percentages', () => {
    expect(calculatePercentage('add', 10, 90)).toMatchObject({ ok: true, value: 99 });
    expect(calculatePercentage('subtract', 10, 90)).toMatchObject({ ok: true, value: 81 });
  });

  it('parses numbers and rejects empty input', () => {
    expect(parsePercentInput('20')).toEqual({ ok: true, value: 20 });
    expect(parsePercentInput('12,5')).toEqual({ ok: true, value: 12.5 });
    expect(parsePercentInput('1,234.5')).toEqual({ ok: true, value: 1234.5 });
    expect(parsePercentInput('')).toMatchObject({ ok: false });
    expect(parsePercentInput('   ')).toMatchObject({ ok: false });
    expect(parsePercentInput('abc')).toMatchObject({ ok: false });
  });

  it('rejects invalid inputs and zero denominators', () => {
    expect(calculatePercentage('whatPercent', 1, 0).ok).toBe(false);
    expect(calculatePercentage('change', 0, 5).ok).toBe(false);
    expect(calculatePercentage('percentOf', Number.NaN, 2).ok).toBe(false);
    expect(formatPercent(12.3456)).toBe('12.3456%');
    expect(formatNumber(1000)).toBe('1,000');
    expect(Object.keys(PERCENT_MODE_LABELS)).toHaveLength(5);
  });
});
