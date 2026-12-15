export const PERCENT_MODES = ['percentOf', 'whatPercent', 'change', 'add', 'subtract'] as const;
export type PercentMode = (typeof PERCENT_MODES)[number];

export const PERCENT_MODE_LABELS: Record<PercentMode, string> = {
  percentOf: 'What is X% of Y?',
  whatPercent: 'X is what % of Y?',
  change: 'Percentage change X → Y',
  add: 'Add X% to Y',
  subtract: 'Subtract X% from Y',
};

export type PercentResult = { ok: true; value: number; expression: string } | { ok: false; error: string };

export function parsePercentInput(input: string): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter a number in both fields.' };
  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const cleaned = commaCount === 1 && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a number in both fields.' };
  return { ok: true, value };
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value) + '%';
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }).format(value);
}

export function calculatePercentage(mode: PercentMode, x: number, y: number): PercentResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, error: 'Enter two valid numbers.' };
  const round = (value: number) => Math.round(value * 1e10) / 1e10;
  switch (mode) {
    case 'percentOf':
      return { ok: true, value: round((x / 100) * y), expression: `${formatPercent(x)} of ${formatNumber(y)} = ${formatNumber(round((x / 100) * y))}` };
    case 'whatPercent':
      if (y === 0) return { ok: false, error: 'The second number cannot be zero for this calculation.' };
      return { ok: true, value: round((x / y) * 100), expression: `${formatNumber(x)} is ${formatPercent(round((x / y) * 100))} of ${formatNumber(y)}` };
    case 'change':
      if (x === 0) return { ok: false, error: 'The starting value cannot be zero for percentage change.' };
      return { ok: true, value: round(((y - x) / Math.abs(x)) * 100), expression: `From ${formatNumber(x)} to ${formatNumber(y)}` };
    case 'add':
      return { ok: true, value: round(y * (1 + x / 100)), expression: `${formatNumber(y)} + ${formatPercent(x)} = ${formatNumber(round(y * (1 + x / 100)))}` };
    case 'subtract':
      return { ok: true, value: round(y * (1 - x / 100)), expression: `${formatNumber(y)} − ${formatPercent(x)} = ${formatNumber(round(y * (1 - x / 100)))}` };
    default:
      return { ok: false, error: 'Choose a calculation.' };
  }
}
