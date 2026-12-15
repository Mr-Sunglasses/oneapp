export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds';
export type ResolvedUnit = 'seconds' | 'milliseconds';

export type ParsedTimestamp =
  | { ok: true; date: Date; unit: ResolvedUnit; milliseconds: number }
  | { ok: false; error: string };

const MAX_DATE_MS = 8.64e15;

export function parseTimestamp(input: string, unit: TimestampUnit = 'auto'): ParsedTimestamp {
  const value = input.trim();
  if (!value) return { ok: false, error: 'Enter a Unix timestamp.' };
  if (!/^-?\d+$/.test(value)) return { ok: false, error: 'A Unix timestamp is a whole number, for example 1700000000.' };
  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric)) return { ok: false, error: 'That number is too large to be a Unix timestamp.' };

  let resolved: ResolvedUnit;
  if (unit === 'auto') {
    const digits = value.replace('-', '').length;
    if (digits === 10) resolved = 'seconds';
    else if (digits === 13) resolved = 'milliseconds';
    else {
      return {
        ok: false,
        error: 'Auto-detect understands 10-digit seconds or 13-digit milliseconds. Choose a unit to convert other values.',
      };
    }
  } else {
    resolved = unit;
  }

  const milliseconds = resolved === 'seconds' ? numeric * 1000 : numeric;
  if (!Number.isFinite(milliseconds) || Math.abs(milliseconds) > MAX_DATE_MS) {
    return { ok: false, error: 'That timestamp is outside the range JavaScript dates can represent.' };
  }
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) return { ok: false, error: 'That timestamp is not a valid date.' };
  return { ok: true, date, unit: resolved, milliseconds };
}

export function dateToTimestamp(date: Date, unit: Exclude<ResolvedUnit, never>): number | null {
  const ms = date.getTime();
  if (Number.isNaN(ms)) return null;
  return unit === 'seconds' ? Math.floor(ms / 1000) : ms;
}

export function formatUtc(date: Date): string {
  return date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

export function formatLocal(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

export function formatRelative(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? 'from now' : 'ago';
  const units: Array<[number, string]> = [
    [1000, 'second'],
    [60_000, 'minute'],
    [3_600_000, 'hour'],
    [86_400_000, 'day'],
    [2_592_000_000, 'month'],
    [31_536_000_000, 'year'],
  ];
  if (abs < 1000) return 'just now';
  let chosen = units[0]!;
  for (const unit of units) {
    if (abs >= unit[0]) chosen = unit;
  }
  const next = units.find((unit) => unit[0] > chosen[0]);
  const divisor = chosen[0];
  const amount = Math.round(abs / divisor);
  if (next && chosen[0] >= 86_400_000) {
    const nextAmount = abs / next[0];
    if (nextAmount >= 0.9) {
      return `${Math.round(nextAmount)} ${next[1]}${Math.round(nextAmount) === 1 ? '' : 's'} ${suffix}`;
    }
  }
  return `${amount} ${chosen[1]}${amount === 1 ? '' : 's'} ${suffix}`;
}

export function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
