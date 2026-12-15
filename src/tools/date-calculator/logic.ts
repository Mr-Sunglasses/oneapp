import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInBusinessDays,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarYears,
} from 'date-fns';

export const DATE_UNITS = ['days', 'weeks', 'months', 'years'] as const;
export type DateUnit = (typeof DATE_UNITS)[number];

export const DATE_UNIT_LABELS: Record<DateUnit, string> = {
  days: 'Days',
  weeks: 'Weeks',
  months: 'Months',
  years: 'Years',
};

export type DateDirection = 'add' | 'subtract';

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/**
 * Parse YYYY-MM-DD into a local-noon Date. Noon avoids midnight DST edges, and
 * all calendar fields are read back locally so results do not depend on the
 * host time zone.
 */
export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 100 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(2000, 0, 1, 12, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

export function formatIsoDate(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function civilAsUtc(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12));
}

export function formatWeekday(date: Date): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(civilAsUtc(date));
}

export function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(civilAsUtc(date));
}

export type CalendarDifference = { years: number; months: number; days: number };

/** Calendar difference between two local-noon dates where start <= end. */
export function calendarDifference(start: Date, end: Date): CalendarDifference {
  let years = differenceInCalendarYears(end, start);
  let anchor = addYears(start, years);
  if (anchor.getTime() > end.getTime()) {
    years -= 1;
    anchor = addYears(start, years);
  }
  let months = differenceInCalendarMonths(end, anchor);
  let anchorWithMonths = addMonths(anchor, months);
  if (anchorWithMonths.getTime() > end.getTime()) {
    months -= 1;
    anchorWithMonths = addMonths(anchor, months);
  }
  const days = differenceInCalendarDays(end, anchorWithMonths);
  return { years, months, days };
}

export type DifferenceResult =
  | {
      ok: true;
      years: number;
      months: number;
      days: number;
      totalDays: number;
      weeks: number;
      remainingDays: number;
      businessDays: number;
      startDate: string;
      endDate: string;
      startWeekday: string;
      endWeekday: string;
    }
  | { ok: false; error: string };

export function calculateDifference(startInput: string, endInput: string): DifferenceResult {
  const startRaw = startInput.trim();
  const endRaw = endInput.trim();
  if (!startRaw || !endRaw) return { ok: false, error: 'Enter both a start date and an end date.' };
  const start = parseIsoDate(startRaw);
  const end = parseIsoDate(endRaw);
  if (!start || !end) return { ok: false, error: 'Enter valid dates in YYYY-MM-DD format.' };
  if (end.getTime() < start.getTime()) {
    return { ok: false, error: 'The end date must be on or after the start date.' };
  }
  const { years, months, days } = calendarDifference(start, end);
  const totalDays = differenceInCalendarDays(end, start);
  const weeks = Math.trunc(totalDays / 7);
  const remainingDays = totalDays % 7;
  const businessDays = differenceInBusinessDays(end, start);
  return {
    ok: true,
    years,
    months,
    days,
    totalDays,
    weeks,
    remainingDays,
    businessDays,
    startDate: formatIsoDate(start),
    endDate: formatIsoDate(end),
    startWeekday: formatWeekday(start),
    endWeekday: formatWeekday(end),
  };
}

export type AddResult =
  | { ok: true; date: string; weekday: string; formatted: string }
  | { ok: false; error: string };

export function addToDate(
  baseInput: string,
  amountInput: string | number,
  unit: DateUnit,
  direction: DateDirection,
): AddResult {
  const baseRaw = baseInput.trim();
  if (!baseRaw) return { ok: false, error: 'Pick a base date.' };
  const base = parseIsoDate(baseRaw);
  if (!base) return { ok: false, error: 'Enter a valid base date in YYYY-MM-DD format.' };

  const amountText = typeof amountInput === 'number' ? String(amountInput) : amountInput.trim();
  if (!amountText) return { ok: false, error: 'Enter an amount to add or subtract.' };
  if (!/^\d+$/.test(amountText)) return { ok: false, error: 'Enter a whole number (0 or more).' };
  const amount = Number(amountText);
  if (!Number.isSafeInteger(amount)) return { ok: false, error: 'That amount is too large to calculate.' };
  if (!DATE_UNITS.includes(unit)) return { ok: false, error: 'Choose days, weeks, months or years.' };

  const signed = direction === 'subtract' ? -amount : amount;
  let result: Date;
  switch (unit) {
    case 'days':
      result = addDays(base, signed);
      break;
    case 'weeks':
      result = addWeeks(base, signed);
      break;
    case 'months':
      result = addMonths(base, signed);
      break;
    case 'years':
      result = addYears(base, signed);
      break;
  }
  if (Number.isNaN(result.getTime())) return { ok: false, error: 'That amount is too large to calculate.' };
  const year = result.getFullYear();
  if (year < 100 || year > 9999) return { ok: false, error: 'That amount is outside the supported date range.' };
  return { ok: true, date: formatIsoDate(result), weekday: formatWeekday(result), formatted: formatLongDate(result) };
}

export type AgeResult =
  | {
      ok: true;
      years: number;
      months: number;
      days: number;
      totalDays: number;
      nextBirthday: string;
      nextBirthdayWeekday: string;
      daysUntilNextBirthday: number;
      nextAge: number;
    }
  | { ok: false; error: string };

export function calculateAge(birthInput: string, asOfInput: string): AgeResult {
  const birthRaw = birthInput.trim();
  const asOfRaw = asOfInput.trim();
  if (!birthRaw || !asOfRaw) return { ok: false, error: 'Enter both a birth date and an as-of date.' };
  const birth = parseIsoDate(birthRaw);
  const asOf = parseIsoDate(asOfRaw);
  if (!birth || !asOf) return { ok: false, error: 'Enter valid dates in YYYY-MM-DD format.' };
  if (asOf.getTime() < birth.getTime()) {
    return { ok: false, error: 'The as-of date must be on or after the birth date.' };
  }
  const { years, months, days } = calendarDifference(birth, asOf);
  const totalDays = differenceInCalendarDays(asOf, birth);
  const nextBirthdayDate = addYears(birth, years + 1);
  if (Number.isNaN(nextBirthdayDate.getTime())) {
    return { ok: false, error: 'That date is outside the supported range.' };
  }
  const daysUntilNextBirthday = differenceInCalendarDays(nextBirthdayDate, asOf);
  return {
    ok: true,
    years,
    months,
    days,
    totalDays,
    nextBirthday: formatIsoDate(nextBirthdayDate),
    nextBirthdayWeekday: formatWeekday(nextBirthdayDate),
    daysUntilNextBirthday,
    nextAge: years + 1,
  };
}
