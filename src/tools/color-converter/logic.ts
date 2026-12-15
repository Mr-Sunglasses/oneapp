export type Rgba = { r: number; g: number; b: number; a: number };
export type Hsl = { h: number; s: number; l: number; a: number };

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

export function parseColor(input: string): Rgba | null {
  const value = input.trim().toLowerCase();
  const hex = value.match(/^#?([0-9a-f]{3,8})$/i);
  if (hex) {
    let digits = hex[1]!;
    if (digits.length === 3 || digits.length === 4) digits = [...digits].map((char) => char + char).join('');
    if (digits.length === 6 || digits.length === 8) {
      return {
        r: parseInt(digits.slice(0, 2), 16),
        g: parseInt(digits.slice(2, 4), 16),
        b: parseInt(digits.slice(4, 6), 16),
        a: digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1,
      };
    }
  }
  const rgb = value.match(/^rgba?\(\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)\s*[, ]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (rgb) {
    const channel = (raw: string | undefined) => {
      const parsed = parseNumberToken(raw);
      if (!Number.isFinite(parsed)) return Number.NaN;
      return raw?.trim().endsWith('%') ? (parsed / 100) * 255 : parsed;
    };
    const alpha = parseAlphaToken(rgb[4]);
    const result = { r: channel(rgb[1]), g: channel(rgb[2]), b: channel(rgb[3]), a: alpha };
    if ([result.r, result.g, result.b, alpha].some((n) => !Number.isFinite(n))) return null;
    return { r: clamp(Math.round(result.r), 0, 255), g: clamp(Math.round(result.g), 0, 255), b: clamp(Math.round(result.b), 0, 255), a: clamp(alpha, 0, 1) };
  }
  const hsl = value.match(/^hsla?\(\s*([\d.]+)(?:deg)?\s*[, ]\s*([\d.]+)%\s*[, ]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (hsl) {
    const h = parseNumberToken(hsl[1]);
    const s = parseNumberToken(hsl[2]);
    const l = parseNumberToken(hsl[3]);
    const alpha = parseAlphaToken(hsl[4]);
    if ([h, s, l, alpha].some((n) => !Number.isFinite(n))) return null;
    return hslToRgb({ h, s, l, a: clamp(alpha, 0, 1) });
  }
  return null;
}

export function rgbToHsl({ r, g, b, a }: Rgba): Hsl {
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
  return { h: Math.round(h), s: Math.round(s * 1000) / 10, l: Math.round(l * 1000) / 10, a };
}

export function hslToRgb({ h, s, l, a }: Hsl): Rgba {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let rgb: [number, number, number];
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return { r: Math.round((rgb[0] + m) * 255), g: Math.round((rgb[1] + m) * 255), b: Math.round((rgb[2] + m) * 255), a: clamp(a, 0, 1) };
}

export function toHex(color: Rgba, includeAlpha = false): string {
  const part = (value: number) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
  return `#${part(color.r)}${part(color.g)}${part(color.b)}${includeAlpha ? part(color.a * 255) : ''}`;
}

export function toRgbString(color: Rgba): string {
  return color.a < 1 ? `rgba(${color.r}, ${color.g}, ${color.b}, ${Number(color.a.toFixed(3))})` : `rgb(${color.r}, ${color.g}, ${color.b})`;
}

export function toHslString(color: Rgba): string {
  const hsl = rgbToHsl(color);
  return color.a < 1 ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${Number(color.a.toFixed(3))})` : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Rgba): number {
  return 0.2126 * channelLuminance(color.r) + 0.7152 * channelLuminance(color.g) + 0.0722 * channelLuminance(color.b);
}

/** Alpha-composite `foreground` over an opaque `background`, rounding channels to 8-bit values. */
export function compositeOver(foreground: Rgba, background: Rgba): Rgba {
  const alpha = clamp(foreground.a, 0, 1);
  if (alpha >= 1) return { ...foreground, a: 1 };
  return {
    r: Math.round(foreground.r * alpha + background.r * (1 - alpha)),
    g: Math.round(foreground.g * alpha + background.g * (1 - alpha)),
    b: Math.round(foreground.b * alpha + background.b * (1 - alpha)),
    a: 1,
  };
}

export function contrastRatio(a: Rgba, b: Rgba): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  const light = Math.max(first, second);
  const dark = Math.min(first, second);
  return (light + 0.05) / (dark + 0.05);
}

export function wcagGrades(ratio: number): Array<{ label: string; pass: boolean }> {
  return [
    { label: 'AA normal (4.5:1)', pass: ratio >= 4.5 },
    { label: 'AA large (3:1)', pass: ratio >= 3 },
    { label: 'AAA normal (7:1)', pass: ratio >= 7 },
    { label: 'AAA large (4.5:1)', pass: ratio >= 4.5 },
  ];
}
