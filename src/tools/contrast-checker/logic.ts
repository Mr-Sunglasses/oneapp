import { compositeOver, contrastRatio, parseColor, wcagGrades, type Rgba } from '../color-converter/logic';

export type ContrastResult = {
  ok: boolean;
  ratio?: number;
  grades?: Array<{ label: string; pass: boolean }>;
  error?: string;
};

export function checkContrast(foreground: string, background: string): ContrastResult {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (!fg || !bg) return { ok: false, error: !fg ? 'Foreground colour is not valid.' : 'Background colour is not valid.' };
  const white: Rgba = { r: 255, g: 255, b: 255, a: 1 };
  const opaqueBg = bg.a < 1 ? compositeOver(bg, white) : bg;
  const opaqueFg = fg.a < 1 ? compositeOver(fg, opaqueBg) : fg;
  const ratio = contrastRatio(opaqueFg, opaqueBg);
  return { ok: true, ratio, grades: wcagGrades(ratio) };
}

export function formatRatio(ratio: number): string {
  return `${ratio.toFixed(2)}:1`;
}
