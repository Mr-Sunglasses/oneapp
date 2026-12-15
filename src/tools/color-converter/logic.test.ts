import { describe, expect, it } from 'vitest';
import { contrastRatio, hslToRgb, parseColor, rgbToHsl, toHex, toHslString, toRgbString, wcagGrades } from './logic';

describe('colour converter', () => {
  it('parses hex colours with short, long and alpha forms', () => {
    expect(parseColor('#f00')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('#00ff0080')).toMatchObject({ r: 0, g: 255, b: 0 });
    expect(parseColor('00ff0080')?.a).toBeCloseTo(0.5, 1);
    expect(parseColor('#zzz')).toBeNull();
  });

  it('parses rgb and hsl strings', () => {
    expect(parseColor('rgb(12, 34, 56)')).toEqual({ r: 12, g: 34, b: 56, a: 1 });
    expect(parseColor('rgba(12,34,56,0.5)')?.a).toBe(0.5);
    expect(parseColor('hsl(120, 100%, 50%)')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
    expect(parseColor('rgb(a,b,c)')).toBeNull();
  });

  it('rejects non-numeric channels and alpha', () => {
    expect(parseColor('hsl(., 50%, 50%)')).toBeNull();
    expect(parseColor('hsla(120, 100%, 50%, .)')).toBeNull();
    expect(parseColor('hsl(120, .%, 50%)')).toBeNull();
    expect(parseColor('rgba(1, 2, 3, .)')).toBeNull();
    expect(parseColor('rgb(1, 2, .)')).toBeNull();
    expect(parseColor('rgb(1.2.3, 0, 0)')).toBeNull();
  });

  it('round-trips rgb ↔ hsl', () => {
    const hsl = rgbToHsl({ r: 255, g: 0, b: 0, a: 1 });
    expect(hsl).toEqual({ h: 0, s: 100, l: 50, a: 1 });
    expect(hslToRgb(hsl)).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(toHex(hslToRgb({ h: 210, s: 50, l: 40, a: 1 }))).toBe('#336699');
  });

  it('formats colours', () => {
    expect(toHex({ r: 255, g: 0, b: 0, a: 1 })).toBe('#ff0000');
    expect(toHex({ r: 255, g: 0, b: 0, a: 0.5 })).toBe('#ff0000');
    expect(toHex({ r: 255, g: 0, b: 0, a: 0.5 }, true)).toBe('#ff000080');
    expect(toHex({ r: 255, g: 0, b: 0, a: 1 }, true)).toBe('#ff0000ff');
    expect(toRgbString({ r: 255, g: 0, b: 0, a: 0.5 })).toBe('rgba(255, 0, 0, 0.5)');
    expect(toHslString({ r: 255, g: 0, b: 0, a: 1 })).toBe('hsl(0, 100%, 50%)');
  });

  it('calculates contrast and WCAG grades', () => {
    expect(contrastRatio(parseColor('#000')!, parseColor('#fff')!)).toBeCloseTo(21, 1);
    expect(contrastRatio(parseColor('#777')!, parseColor('#fff')!)).toBeCloseTo(4.48, 1);
    expect(wcagGrades(21).every((grade) => grade.pass)).toBe(true);
    expect(wcagGrades(2).every((grade) => !grade.pass)).toBe(true);
  });
});
