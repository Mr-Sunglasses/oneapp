export type TipInput = { bill: number; tipPercent: number; people: number; roundUp: boolean };
export type TipResult = { ok: true; tip: number; total: number; perPerson: number; rounding: number } | { ok: false; error: string };

export function parseBillInput(input: string): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter a bill amount.' };
  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const cleaned = commaCount === 1 && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a valid bill amount.' };
  return { ok: true, value };
}

export function calculateTip(input: TipInput): TipResult {
  if (!Number.isFinite(input.bill) || input.bill < 0) return { ok: false, error: 'Enter a bill amount of zero or more.' };
  if (!Number.isFinite(input.tipPercent) || input.tipPercent < 0 || input.tipPercent > 100) return { ok: false, error: 'Tip must be between 0 and 100%.' };
  const people = Math.max(1, Math.round(input.people));
  if (!Number.isFinite(people)) return { ok: false, error: 'Enter at least one person.' };
  const rawTip = input.bill * (input.tipPercent / 100);
  const rawTotal = input.bill + rawTip;
  const rawPerPerson = rawTotal / people;
  const perPerson = input.roundUp ? Math.ceil(rawPerPerson * 100) / 100 : Math.round(rawPerPerson * 100) / 100;
  return {
    ok: true,
    tip: Math.round(rawTip * 100) / 100,
    total: Math.round(perPerson * people * 100) / 100,
    perPerson,
    rounding: Math.round((perPerson * people - rawTotal) * 100) / 100,
  };
}

export function formatMoney(value: number, currency = 'USD'): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return value.toFixed(2);
  }
}
