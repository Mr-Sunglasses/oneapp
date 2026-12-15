import { describe, expect, it } from 'vitest';
import { convertUnit, formatUnitValue, isUnitInCategory, parseUnitInput, UNIT_CATEGORIES, UNIT_CATEGORY_IDS } from './logic';

function value(...args: Parameters<typeof convertUnit>): number {
  const result = convertUnit(...args);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe('unit converter logic', () => {
  it('has valid default units for every category', () => {
    for (const id of UNIT_CATEGORY_IDS) {
      const category = UNIT_CATEGORIES[id];
      expect(category.units.some((unit) => unit.id === category.defaultFrom)).toBe(true);
      expect(category.units.some((unit) => unit.id === category.defaultTo)).toBe(true);
      expect(new Set(category.units.map((unit) => unit.id)).size).toBe(category.units.length);
    }
  });

  it('converts length, mass and speed accurately', () => {
    expect(value(1, 'length', 'kilometer', 'meter')).toBeCloseTo(1000, 10);
    expect(value(1, 'length', 'mile', 'kilometer')).toBeCloseTo(1.609344, 10);
    expect(value(1, 'length', 'inch', 'centimeter')).toBeCloseTo(2.54, 10);
    expect(value(1, 'mass', 'pound', 'gram')).toBeCloseTo(453.59237, 8);
    expect(value(100, 'speed', 'kilometer-per-hour', 'mile-per-hour')).toBeCloseTo(62.1371192237, 8);
    expect(value(1, 'speed', 'knot', 'kilometer-per-hour')).toBeCloseTo(1.852, 10);
  });

  it('converts temperature non-linearly', () => {
    expect(value(100, 'temperature', 'celsius', 'fahrenheit')).toBeCloseTo(212, 10);
    expect(value(32, 'temperature', 'fahrenheit', 'celsius')).toBeCloseTo(0, 10);
    expect(value(0, 'temperature', 'kelvin', 'celsius')).toBeCloseTo(-273.15, 10);
    expect(value(-40, 'temperature', 'celsius', 'fahrenheit')).toBeCloseTo(-40, 10);
  });

  it('converts volume, data and pressure', () => {
    expect(value(1, 'volume', 'us-gallon', 'liter')).toBeCloseTo(3.785411784, 10);
    expect(value(1, 'data', 'mebibyte', 'megabyte')).toBeCloseTo(1.048576, 10);
    expect(value(8, 'data', 'bit', 'byte')).toBe(1);
    expect(value(1, 'pressure', 'bar', 'psi')).toBeCloseTo(14.503773773, 6);
    expect(value(1, 'time', 'day', 'hour')).toBe(24);
  });

  it('round-trips values', () => {
    const there = value(123.456, 'area', 'acre', 'square-meter');
    expect(value(there, 'area', 'square-meter', 'acre')).toBeCloseTo(123.456, 8);
  });

  it('rejects bad input and handles formatting', () => {
    expect(convertUnit(1, 'length', 'bogus', 'meter').ok).toBe(false);
    expect(convertUnit(Number.NaN, 'length', 'meter', 'foot').ok).toBe(false);
    expect(parseUnitInput('')).toEqual({ ok: false, error: 'Enter a value to convert.' });
    expect(parseUnitInput('1,234.5')).toEqual({ ok: true, value: 1234.5 });
    expect(parseUnitInput('1,5')).toEqual({ ok: true, value: 1.5 });
    expect(parseUnitInput('12,50')).toEqual({ ok: true, value: 12.5 });
    expect(parseUnitInput('1,234,567')).toEqual({ ok: true, value: 1234567 });
    expect(parseUnitInput('abc').ok).toBe(false);
    expect(formatUnitValue(0.621371192)).toBe('0.621371192');
    expect(formatUnitValue(1e-9)).toContain('e-9');
    expect(formatUnitValue(Number.POSITIVE_INFINITY)).toBe('—');
    expect(isUnitInCategory('length', 'meter')).toBe(true);
    expect(isUnitInCategory('length', 'litre')).toBe(false);
    expect(isUnitInCategory('nonsense', 'meter')).toBe(false);
  });
});
