import { parseColor, toHex } from '../color-converter/logic';

export type GradientStop = { id: string; color: string; position: number };
export type GradientType = 'linear' | 'radial';

export function normalizeStops(stops: GradientStop[]): GradientStop[] {
  return [...stops]
    .filter((stop) => parseColor(stop.color) !== null)
    .map((stop) => ({ ...stop, position: Math.max(0, Math.min(100, Math.round(stop.position))) }))
    .sort((a, b) => a.position - b.position);
}

export function generateGradient(type: GradientType, angle: number, stops: GradientStop[]): string {
  const valid = normalizeStops(stops);
  if (valid.length < 2) return '';
  const colors = valid.map((stop) => `${toHex(parseColor(stop.color)!, false)} ${stop.position}%`).join(', ');
  if (type === 'radial') return `radial-gradient(circle, ${colors})`;
  const normalizedAngle = ((Math.round(angle) % 360) + 360) % 360;
  return `linear-gradient(${normalizedAngle}deg, ${colors})`;
}

export function gradientDeclaration(css: string): string {
  return css ? `background: ${css};` : '';
}
