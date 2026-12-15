import { describe, expect, it } from 'vitest';
import {
  convertCssUnits,
  CSS_UNIT_LABELS,
  CSS_UNITS,
  DEFAULT_CSS_CONTEXT,
  formatCssValue,
  type CssConversionRow,
  type CssUnit,
} from './logic';

function converted(rows: CssConversionRow[], unit: CssUnit): number {
  const row = rows.find((item) => item.unit === unit);
  if (!row) throw new Error(`Missing unit ${unit}`);
  return row.value;
}

describe('CSS unit converter', () => {
  it('converts rem, em and px using the editable context', () => {
    const result = convertCssUnits(1, 'rem', DEFAULT_CSS_CONTEXT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.px).toBe(16);
    expect(converted(result.rows, 'px')).toBe(16);
    expect(converted(result.rows, 'rem')).toBe(1);
    expect(converted(result.rows, 'em')).toBe(1);

    const withRoot = convertCssUnits(2, 'rem', { ...DEFAULT_CSS_CONTEXT, rootFontSize: 20 });
    expect(withRoot.ok && withRoot.px).toBe(40);

    const withParent = convertCssUnits(2, 'em', { ...DEFAULT_CSS_CONTEXT, parentFontSize: 18 });
    expect(withParent.ok && withParent.px).toBe(36);
    expect(withParent.ok && converted(withParent.rows, 'rem')).toBe(2.25);
  });

  it('uses the fixed physical conversion factors', () => {
    const inch = convertCssUnits(1, 'in', DEFAULT_CSS_CONTEXT);
    expect(inch.ok).toBe(true);
    if (!inch.ok) return;
    expect(inch.px).toBe(96);
    expect(converted(inch.rows, 'pt')).toBeCloseTo(72, 6);
    expect(converted(inch.rows, 'pc')).toBeCloseTo(6, 6);
    expect(converted(inch.rows, 'cm')).toBeCloseTo(2.54, 6);
    expect(converted(inch.rows, 'mm')).toBeCloseTo(25.4, 6);
    expect(converted(inch.rows, 'q')).toBeCloseTo(101.6, 6);

    const point = convertCssUnits(1, 'pt', DEFAULT_CSS_CONTEXT);
    expect(point.ok).toBe(true);
    if (!point.ok) return;
    expect(point.px).toBeCloseTo(96 / 72, 6);
    expect(point.rows.find((row) => row.unit === 'pt')?.formatted).toBe('1');

    const cm = convertCssUnits(1, 'cm', DEFAULT_CSS_CONTEXT);
    expect(cm.ok).toBe(true);
    if (!cm.ok) return;
    expect(cm.px).toBeCloseTo(96 / 2.54, 6);
    expect(cm.rows.find((row) => row.unit === 'cm')?.formatted).toBe('1');
    expect(cm.rows.find((row) => row.unit === 'mm')?.formatted).toBe('10');
    expect(cm.rows.find((row) => row.unit === 'q')?.formatted).toBe('40');
  });

  it('converts percent against the editable percentage base', () => {
    const result = convertCssUnits(50, '%', DEFAULT_CSS_CONTEXT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.px).toBe(8);
    expect(converted(result.rows, '%')).toBe(50);
    expect(converted(result.rows, 'rem')).toBe(0.5);

    const custom = convertCssUnits(24, 'px', { ...DEFAULT_CSS_CONTEXT, percentBase: 20 });
    expect(custom.ok && converted(custom.rows, '%')).toBe(120);
  });

  it('handles negative values gracefully', () => {
    const result = convertCssUnits(-10, 'px', DEFAULT_CSS_CONTEXT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.px).toBe(-10);
    expect(converted(result.rows, 'rem')).toBe(-0.625);
    expect(result.rows.find((row) => row.unit === 'rem')?.formatted).toBe('-0.625');
  });

  it('returns every supported unit in order', () => {
    const result = convertCssUnits(16, 'px', DEFAULT_CSS_CONTEXT);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((row) => row.unit)).toEqual([...CSS_UNITS]);
    expect(Object.keys(CSS_UNIT_LABELS)).toHaveLength(CSS_UNITS.length);
  });

  it('rejects invalid numbers and non-positive context values', () => {
    expect(convertCssUnits(Number.NaN, 'px', DEFAULT_CSS_CONTEXT).ok).toBe(false);
    expect(convertCssUnits(Number.POSITIVE_INFINITY, 'px', DEFAULT_CSS_CONTEXT).ok).toBe(false);
    expect(convertCssUnits(1, 'px', { ...DEFAULT_CSS_CONTEXT, rootFontSize: 0 }).ok).toBe(false);
    expect(convertCssUnits(1, 'px', { ...DEFAULT_CSS_CONTEXT, parentFontSize: -1 }).ok).toBe(false);
    expect(convertCssUnits(1, 'px', { ...DEFAULT_CSS_CONTEXT, percentBase: Number.NaN }).ok).toBe(false);
  });

  it('formats values with up to four decimals and trims zeros', () => {
    expect(formatCssValue(16)).toBe('16');
    expect(formatCssValue(100)).toBe('100');
    expect(formatCssValue(0.5)).toBe('0.5');
    expect(formatCssValue(1 / 3)).toBe('0.3333');
    expect(formatCssValue(12.34)).toBe('12.34');
    expect(formatCssValue(-0)).toBe('0');
    expect(formatCssValue(-0.00001)).toBe('0');
    expect(formatCssValue(Number.NaN)).toBe('—');
  });
});
