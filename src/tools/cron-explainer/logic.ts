import { CronExpressionParser } from 'cron-parser';
import cronstrue from 'cronstrue';

export const DEFAULT_CRON_COUNT = 5;
const MAX_CRON_COUNT = 20;
/** Reject pathological expressions before handing them to the parser. */
export const MAX_CRON_EXPRESSION_LENGTH = 256;

/** Common aliases normalized to standard 5-field expressions both libraries understand. */
const CRON_ALIASES: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
  '@minutely': '* * * * *',
  '@weekdays': '0 0 * * 1-5',
  '@weekends': '0 0 * * 0,6',
};

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Resolve the browser/device time zone, falling back to UTC when unavailable. */
export function resolveLocalTimeZone(fallback = 'UTC'): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && isValidTimeZone(zone)) return zone;
  } catch {
    // Intl unavailable or restricted.
  }
  return isValidTimeZone(fallback) ? fallback : 'UTC';
}

export function normalizeCronExpression(expression: string): string {
  const compact = expression.trim().replace(/\s+/g, ' ');
  return CRON_ALIASES[compact.toLowerCase()] ?? compact;
}

function cleanErrorMessage(error: unknown, fallback: string): string {
  const raw = typeof error === 'string' ? error : error instanceof Error ? error.message : '';
  const cleaned = raw.replace(/^Error:\s*/i, '').trim();
  return cleaned ? `Invalid cron expression: ${cleaned}` : fallback;
}

export type CronOptions = {
  /** Reference time for the next-run preview; defaults to the current time. */
  now?: Date;
  /** Number of upcoming runs to return (1–20, default 5). */
  count?: number;
  /** IANA zone used to interpret the schedule; defaults to UTC for deterministic callers. */
  timeZone?: string;
  locale?: string;
};

export type CronResult =
  | {
      ok: true;
      expression: string;
      description: string;
      /** ISO 8601 instants in UTC, in chronological order. */
      nextRuns: string[];
      timeZone: string;
      fieldCount: number;
    }
  | { ok: false; error: string };

/**
 * Validate a cron expression, explain it in plain English and calculate the
 * next runs in the requested time zone.
 */
export function analyzeCron(expression: string, options: CronOptions = {}): CronResult {
  const raw = expression.trim();
  if (!raw) return { ok: false, error: 'Enter a cron expression, for example "*/15 * * * *".' };
  if (raw.length > MAX_CRON_EXPRESSION_LENGTH) {
    return { ok: false, error: `Cron expressions are limited to ${MAX_CRON_EXPRESSION_LENGTH} characters.` };
  }

  const normalized = normalizeCronExpression(raw);
  const timeZone = options.timeZone ?? 'UTC';
  if (!isValidTimeZone(timeZone)) return { ok: false, error: `Unknown time zone: ${timeZone}` };

  const now = options.now ?? new Date();
  if (Number.isNaN(now.getTime())) {
    return { ok: false, error: 'The reference time for the schedule preview is not valid.' };
  }
  const requestedCount = options.count ?? DEFAULT_CRON_COUNT;
  const count = Math.min(Math.max(Math.trunc(Number.isFinite(requestedCount) ? requestedCount : DEFAULT_CRON_COUNT), 1), MAX_CRON_COUNT);

  let description: string;
  try {
    description = cronstrue.toString(normalized, {
      locale: options.locale ?? 'en',
      use24HourTimeFormat: true,
      throwExceptionOnParseError: true,
    });
  } catch (error) {
    return {
      ok: false,
      error: cleanErrorMessage(error, 'Invalid cron expression. Check the fields and their ranges.'),
    };
  }
  if (!description || /^An error occurred/i.test(description)) {
    return { ok: false, error: 'Invalid cron expression. Check the fields and their ranges.' };
  }

  let nextRuns: string[];
  try {
    const parsed = CronExpressionParser.parse(normalized, { currentDate: now, tz: timeZone });
    const dates = parsed.take(count);
    nextRuns = dates.map((date) => date.toISOString() ?? date.toDate().toISOString());
  } catch (error) {
    return {
      ok: false,
      error: cleanErrorMessage(error, 'Invalid cron expression. Check the fields and their ranges.'),
    };
  }

  return {
    ok: true,
    expression: normalized,
    description,
    nextRuns,
    timeZone,
    fieldCount: normalized.split(' ').length,
  };
}

export function formatRunInZone(isoString: string, timeZone: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime()) || !isValidTimeZone(timeZone)) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatRunDistance(target: Date, now: Date): string {
  const diffMs = target.getTime() - now.getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'now';
  const seconds = Math.round(diffMs / 1000);
  if (seconds < 60) return `in ${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 60) return `in ${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.round(diffMs / 3_600_000);
  if (hours < 24) return `in ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(diffMs / 86_400_000);
  return `in ${days} day${days === 1 ? '' : 's'}`;
}
