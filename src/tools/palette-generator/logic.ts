export type Rgb = { r: number; g: number; b: number };
export type Hsl = { h: number; s: number; l: number };

export const PALETTE_TYPES = [
  'shades',
  'tints',
  'tones',
  'complementary',
  'analogous',
  'triadic',
  'monochromatic',
] as const;

export type PaletteType = (typeof PALETTE_TYPES)[number];

export const PALETTE_TYPE_LABELS: Record<PaletteType, string> = {
  shades: 'Shades',
  tints: 'Tints',
  tones: 'Tones',
  complementary: 'Complementary',
  analogous: 'Analogous',
  triadic: 'Triadic',
  monochromatic: 'Monochromatic',
};

export type ContrastText = '#000000' | '#ffffff';

export type Swatch = {
  key: string;
  label: string;
  hex: string;
  textColor: ContrastText;
};

const WHITE: Rgb = { r: 255, g: 255, b: 255 };
const BLACK: Rgb = { r: 0, g: 0, b: 0 };
const GRAY: Rgb = { r: 128, g: 128, b: 128 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseNumberToken(raw: string | undefined): number {
  if (!raw) return Number.NaN;
  const numeric = raw.trim().replace(/%$/, '');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(numeric)) return Number.NaN;
  const parsed = Number.parseFloat(numeric);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function parseAlphaToken(raw: string | undefined): number {
  if (raw === undefined) return 1;
  const percent = raw.trim().endsWith('%');
  const parsed = parseNumberToken(raw);
  if (!Number.isFinite(parsed)) return Number.NaN;
  return percent ? parsed / 100 : parsed;
}

/** Parse HEX, RGB(A) or HSL(A) into opaque 8-bit RGB channels. */
export function parseColor(input: string): Rgb | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;

  const hex = value.match(/^#?([0-9a-f]{3,8})$/i);
  if (hex) {
    let digits = hex[1]!;
    if (digits.length === 3 || digits.length === 4) {
      digits = [...digits].map((char) => char + char).join('');
    }
    if (digits.length === 6 || digits.length === 8) {
      return {
        r: Number.parseInt(digits.slice(0, 2), 16),
        g: Number.parseInt(digits.slice(2, 4), 16),
        b: Number.parseInt(digits.slice(4, 6), 16),
      };
    }
    return null;
  }

  const rgb = value.match(
    /^rgba?\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/,
  );
  if (rgb) {
    const channel = (raw: string | undefined): number => {
      const parsed = parseNumberToken(raw);
      if (!Number.isFinite(parsed)) return Number.NaN;
      return raw?.trim().endsWith('%') ? (parsed / 100) * 255 : parsed;
    };
    const red = channel(rgb[1]);
    const green = channel(rgb[2]);
    const blue = channel(rgb[3]);
    const alpha = parseAlphaToken(rgb[4]);
    if ([red, green, blue, alpha].some((number) => !Number.isFinite(number))) return null;
    return {
      r: clamp(Math.round(red), 0, 255),
      g: clamp(Math.round(green), 0, 255),
      b: clamp(Math.round(blue), 0, 255),
    };
  }

  const hsl = value.match(
    /^hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/,
  );
  if (hsl) {
    const hue = parseNumberToken(hsl[1]);
    const saturation = parseNumberToken(hsl[2]);
    const lightness = parseNumberToken(hsl[3]);
    const alpha = parseAlphaToken(hsl[4]);
    if ([hue, saturation, lightness, alpha].some((number) => !Number.isFinite(number))) return null;
    return hslToRgb({ h: hue, s: saturation, l: lightness });
  }

  return null;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === red) h = ((green - blue) / delta) % 6;
    else if (max === green) h = (blue - red) / delta + 2;
    else h = (red - green) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return {
    h: Math.round(h),
    s: Math.round(s * 1000) / 10,
    l: Math.round(l * 1000) / 10,
  };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const hue = ((h % 360) + 360) % 360;
  const saturation = clamp(s, 0, 100) / 100;
  const lightness = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - c / 2;
  let channels: [number, number, number];
  if (hue < 60) channels = [c, x, 0];
  else if (hue < 120) channels = [x, c, 0];
  else if (hue < 180) channels = [0, c, x];
  else if (hue < 240) channels = [0, x, c];
  else if (hue < 300) channels = [x, 0, c];
  else channels = [c, 0, x];
  return {
    r: Math.round((channels[0] + m) * 255),
    g: Math.round((channels[1] + m) * 255),
    b: Math.round((channels[2] + m) * 255),
  };
}

export function toHex({ r, g, b }: Rgb): string {
  const part = (value: number) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

export function mixColors(from: Rgb, to: Rgb, amount: number): Rgb {
  const weight = clamp(amount, 0, 1);
  return {
    r: Math.round(from.r + (to.r - from.r) * weight),
    g: Math.round(from.g + (to.g - from.g) * weight),
    b: Math.round(from.b + (to.b - from.b) * weight),
  };
}

export function rotateHue(color: Rgb, degrees: number): Rgb {
  const hsl = rgbToHsl(color);
  return hslToRgb({ ...hsl, h: (((hsl.h + degrees) % 360) + 360) % 360 });
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Rgb): number {
  return (
    0.2126 * channelLuminance(color.r) +
    0.7152 * channelLuminance(color.g) +
    0.0722 * channelLuminance(color.b)
  );
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return (light + 0.05) / (dark + 0.05);
}

/** Pick black or white, whichever has the higher WCAG contrast against the colour. */
export function contrastText(color: Rgb): ContrastText {
  return contrastRatio(color, BLACK) >= contrastRatio(color, WHITE) ? '#000000' : '#ffffff';
}

function makeSwatch(key: string, label: string, color: Rgb): Swatch {
  return { key, label, hex: toHex(color), textColor: contrastText(color) };
}

const SHADE_SPECS: ReadonlyArray<{ key: string; mix: 'white' | 'black' | 'base'; amount: number }> = [
  { key: '50', mix: 'white', amount: 0.94 },
  { key: '100', mix: 'white', amount: 0.86 },
  { key: '200', mix: 'white', amount: 0.72 },
  { key: '300', mix: 'white', amount: 0.56 },
  { key: '400', mix: 'white', amount: 0.3 },
  { key: '500', mix: 'base', amount: 0 },
  { key: '600', mix: 'black', amount: 0.15 },
  { key: '700', mix: 'black', amount: 0.32 },
  { key: '800', mix: 'black', amount: 0.49 },
  { key: '900', mix: 'black', amount: 0.66 },
];

export function generateShades(base: Rgb): Swatch[] {
  return SHADE_SPECS.map((step) => {
    if (step.mix === 'white') return makeSwatch(step.key, step.key, mixColors(base, WHITE, step.amount));
    if (step.mix === 'black') return makeSwatch(step.key, step.key, mixColors(base, BLACK, step.amount));
    return makeSwatch(step.key, step.key, base);
  });
}

function generateBlendScale(base: Rgb, target: Rgb): Swatch[] {
  return [10, 20, 30, 40, 50, 60, 70, 80, 90].map((percent) =>
    makeSwatch(String(percent), `${percent}%`, mixColors(base, target, percent / 100)),
  );
}

export function generateTints(base: Rgb): Swatch[] {
  return generateBlendScale(base, WHITE);
}

export function generateTones(base: Rgb): Swatch[] {
  return generateBlendScale(base, GRAY);
}

export function generateComplementary(base: Rgb): Swatch[] {
  const complement = rotateHue(base, 180);
  return [
    makeSwatch('base', 'Base', base),
    makeSwatch('base-light', 'Base light', mixColors(base, WHITE, 0.35)),
    makeSwatch('base-dark', 'Base dark', mixColors(base, BLACK, 0.3)),
    makeSwatch('complement', 'Complement', complement),
    makeSwatch('complement-light', 'Complement light', mixColors(complement, WHITE, 0.35)),
    makeSwatch('complement-dark', 'Complement dark', mixColors(complement, BLACK, 0.3)),
  ];
}

export function generateAnalogous(base: Rgb): Swatch[] {
  return [
    makeSwatch('minus-60', '-60°', rotateHue(base, -60)),
    makeSwatch('minus-30', '-30°', rotateHue(base, -30)),
    makeSwatch('base', 'Base', base),
    makeSwatch('plus-30', '+30°', rotateHue(base, 30)),
    makeSwatch('plus-60', '+60°', rotateHue(base, 60)),
  ];
}

export function generateTriadic(base: Rgb): Swatch[] {
  return [
    makeSwatch('base', 'Base', base),
    makeSwatch('plus-120', '+120°', rotateHue(base, 120)),
    makeSwatch('plus-240', '+240°', rotateHue(base, 240)),
  ];
}

export function generateMonochromatic(base: Rgb): Swatch[] {
  const hsl = rgbToHsl(base);
  return [15, 27, 38, 50, 61, 73, 85].map((lightness) =>
    makeSwatch(`l-${lightness}`, `L ${lightness}%`, hslToRgb({ h: hsl.h, s: hsl.s, l: lightness })),
  );
}

export function generatePalette(base: Rgb, type: PaletteType): Swatch[] {
  switch (type) {
    case 'shades':
      return generateShades(base);
    case 'tints':
      return generateTints(base);
    case 'tones':
      return generateTones(base);
    case 'complementary':
      return generateComplementary(base);
    case 'analogous':
      return generateAnalogous(base);
    case 'triadic':
      return generateTriadic(base);
    case 'monochromatic':
      return generateMonochromatic(base);
    default:
      return generateShades(base);
  }
}

export function formatHexList(swatches: readonly Swatch[]): string {
  return swatches.map((swatch) => swatch.hex).join('\n');
}

export function formatCssVariables(swatches: readonly Swatch[], name = 'palette'): string {
  const prefix = name.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'palette';
  const lines = swatches.map((swatch) => `  --${prefix}-${swatch.key}: ${swatch.hex};`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}
