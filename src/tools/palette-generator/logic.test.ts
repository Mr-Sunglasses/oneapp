import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  contrastText,
  formatCssVariables,
  formatHexList,
  generateAnalogous,
  generateComplementary,
  generateMonochromatic,
  generatePalette,
  generateShades,
  generateTints,
  generateTones,
  generateTriadic,
  hslToRgb,
  mixColors,
  PALETTE_TYPE_LABELS,
  PALETTE_TYPES,
  parseColor,
  relativeLuminance,
  rgbToHsl,
  rotateHue,
  toHex,
  type Rgb,
} from './logic';

const RED: Rgb = { r: 255, g: 0, b: 0 };
const BASE = { r: 91, g: 79, b: 233 };

describe('palette generator logic', () => {
  it('parses hex, rgb and hsl colours', () => {
    expect(parseColor('#f00')).toEqual(RED);
    expect(parseColor('00ff0080')).toEqual({ r: 0, g: 255, b: 0 });
    expect(parseColor('rgb(12, 34, 56)')).toEqual({ r: 12, g: 34, b: 56 });
    expect(parseColor('rgba(12, 34, 56, 0.5)')).toEqual({ r: 12, g: 34, b: 56 });
    expect(parseColor('rgb(100%, 0%, 0%)')).toEqual(RED);
    expect(parseColor('hsl(120, 100%, 50%)')).toEqual({ r: 0, g: 255, b: 0 });
    expect(parseColor('hsla(0 100% 50% / 50%)')).toEqual(RED);
  });

  it('rejects invalid colours', () => {
    expect(parseColor('')).toBeNull();
    expect(parseColor('#zzz')).toBeNull();
    expect(parseColor('#12345')).toBeNull();
    expect(parseColor('rgb(a,b,c)')).toBeNull();
    expect(parseColor('rgb(1, 2, 3, .)')).toBeNull();
    expect(parseColor('hsl(., 50%, 50%)')).toBeNull();
    expect(parseColor('not-a-colour')).toBeNull();
  });

  it('round-trips RGB and HSL and formats hex', () => {
    expect(rgbToHsl(RED)).toEqual({ h: 0, s: 100, l: 50 });
    expect(hslToRgb({ h: 0, s: 100, l: 50 })).toEqual(RED);
    expect(hslToRgb({ h: 210, s: 50, l: 40 })).toEqual({ r: 51, g: 102, b: 153 });
    expect(toHex({ r: 51, g: 102, b: 153 })).toBe('#336699');
    expect(toHex(RED)).toBe('#ff0000');
  });

  it('mixes colours and rotates hue', () => {
    expect(mixColors({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, 0.5)).toEqual({ r: 128, g: 128, b: 128 });
    expect(mixColors({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, 2)).toEqual({ r: 255, g: 255, b: 255 });
    expect(mixColors(RED, { r: 255, g: 255, b: 255 }, 0)).toEqual(RED);
    expect(toHex(rotateHue(RED, 120))).toBe('#00ff00');
    expect(toHex(rotateHue(RED, 180))).toBe('#00ffff');
    expect(toHex(rotateHue(RED, -120))).toBe('#0000ff');
  });

  it('computes contrast and selects readable text colour', () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 5);
    expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5);
    expect(contrastText({ r: 0, g: 0, b: 0 })).toBe('#ffffff');
    expect(contrastText({ r: 255, g: 255, b: 255 })).toBe('#000000');
    expect(contrastText({ r: 255, g: 255, b: 0 })).toBe('#000000');
    expect(contrastText({ r: 51, g: 102, b: 153 })).toBe('#ffffff');
    expect(contrastText({ r: 119, g: 119, b: 119 })).toBe('#000000');
  });

  it('generates a 10-step shade scale with the base at 500', () => {
    const shades = generateShades(BASE);
    expect(shades).toHaveLength(10);
    expect(shades.map((swatch) => swatch.label)).toEqual(['50', '100', '200', '300', '400', '500', '600', '700', '800', '900']);
    expect(shades[5]!.hex).toBe('#5b4fe9');
    expect(relativeLuminance(parseColor(shades[0]!.hex)!)).toBeGreaterThan(relativeLuminance(BASE));
    expect(relativeLuminance(parseColor(shades[9]!.hex)!)).toBeLessThan(relativeLuminance(BASE));
    for (const swatch of shades) {
      expect(swatch.hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(['#000000', '#ffffff']).toContain(swatch.textColor);
    }
  });

  it('generates tints, tones, complementary, analogous, triadic and monochromatic palettes', () => {
    const tints = generateTints(BASE);
    expect(tints).toHaveLength(9);
    expect(tints[0]!.label).toBe('10%');
    expect(relativeLuminance(parseColor(tints[8]!.hex)!)).toBeGreaterThan(relativeLuminance(BASE));

    const tones = generateTones(BASE);
    expect(tones).toHaveLength(9);
    expect(tones[0]!.label).toBe('10%');

    const complementary = generateComplementary(RED);
    expect(complementary).toHaveLength(6);
    expect(complementary[0]!.hex).toBe('#ff0000');
    expect(complementary[3]!.hex).toBe('#00ffff');
    expect(complementary[1]!.hex).not.toBe(complementary[2]!.hex);

    const analogous = generateAnalogous(RED);
    expect(analogous).toHaveLength(5);
    expect(analogous.map((swatch) => swatch.label)).toEqual(['-60°', '-30°', 'Base', '+30°', '+60°']);
    expect(analogous[2]!.hex).toBe('#ff0000');

    const triadic = generateTriadic(RED);
    expect(triadic).toHaveLength(3);
    expect(triadic.map((swatch) => swatch.hex)).toEqual(['#ff0000', '#00ff00', '#0000ff']);

    const mono = generateMonochromatic(BASE);
    expect(mono).toHaveLength(7);
    expect(mono[0]!.label).toBe('L 15%');
    expect(new Set(mono.map((swatch) => swatch.hex)).size).toBe(7);
    expect(relativeLuminance(parseColor(mono[0]!.hex)!)).toBeLessThan(relativeLuminance(parseColor(mono[6]!.hex)!));
  });

  it('dispatches every palette type and formats hex and CSS outputs', () => {
    expect(PALETTE_TYPES).toHaveLength(7);
    for (const type of PALETTE_TYPES) {
      expect(PALETTE_TYPE_LABELS[type].length).toBeGreaterThan(0);
      expect(generatePalette(BASE, type).length).toBeGreaterThan(0);
    }
    const shades = generatePalette(RED, 'shades');
    expect(formatHexList(shades)).toBe(shades.map((swatch) => swatch.hex).join('\n'));
    expect(formatCssVariables(shades, 'brand')).toContain('  --brand-50:');
    expect(formatCssVariables(shades, 'brand')).toContain('  --brand-500: #ff0000;');
    expect(formatCssVariables(shades, 'My Brand!')).toContain('--my-brand-500: #ff0000;');
    expect(formatCssVariables(shades, '!!!')).toContain('--palette-50:');
  });
});
