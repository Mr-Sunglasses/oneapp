import { describe, expect, it } from 'vitest';
import {
  addToDate,
  calculateAge,
  calculateDifference,
  DATE_UNITS,
  formatIsoDate,
  formatLongDate,
  formatWeekday,
  parseIsoDate,
} from './logic';

describe('date calculator logic', () => {
  it('parses ISO dates strictly and formats weekdays', () => {
    const date = parseIsoDate('2025-01-15');
    expect(date).not.toBeNull();
    if (!date) return;
    expect(formatIsoDate(date)).toBe('2025-01-15');
    expect(formatWeekday(date)).toBe('Wednesday');
    expect(formatLongDate(date)).toBe('Wednesday, January 15, 2025');

    expect(parseIsoDate('2024-02-29')).not.toBeNull();
    expect(parseIsoDate('2025-02-29')).toBeNull();
    expect(parseIsoDate('2025-04-31')).toBeNull();
    expect(parseIsoDate('2025-13-01')).toBeNull();
    expect(parseIsoDate('')).toBeNull();
    expect(parseIsoDate('15/01/2025')).toBeNull();
  });

  it('calculates calendar differences and total, week and business days', () => {
    const result = calculateDifference('1990-05-15', '2025-08-20');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result).toMatchObject({
      years: 35,
      months: 3,
      days: 5,
      totalDays: 12881,
      startWeekday: 'Tuesday',
      endWeekday: 'Wednesday',
    });
    expect(result.weeks).toBe(Math.trunc(12881 / 7));
    expect(result.remainingDays).toBe(12881 % 7);

    const leap = calculateDifference('2024-02-28', '2024-03-01');
    expect(leap).toMatchObject({ ok: true, years: 0, months: 0, days: 2, totalDays: 2 });

    const sameDay = calculateDifference('2025-01-15', '2025-01-15');
    expect(sameDay).toMatchObject({ ok: true, years: 0, months: 0, days: 0, totalDays: 0, businessDays: 0 });

    const yearBoundary = calculateDifference('2024-12-31', '2025-01-01');
    expect(yearBoundary).toMatchObject({ ok: true, years: 0, months: 0, days: 1, totalDays: 1 });
  });

  it('clamps month ends in calendar differences', () => {
    const result = calculateDifference('2023-01-31', '2023-03-01');
    expect(result).toMatchObject({ ok: true, years: 0, months: 1, days: 1, totalDays: 29 });
    const leap = calculateDifference('2024-01-31', '2024-03-01');
    expect(leap).toMatchObject({ ok: true, months: 1, days: 1, totalDays: 30 });
  });

  it('counts business days Monday to Friday across weekends', () => {
    // Mon 13 Jan 2025 → Fri 17 Jan 2025: 4 weekdays elapsed.
    expect(calculateDifference('2025-01-13', '2025-01-17')).toMatchObject({ ok: true, businessDays: 4 });
    // Mon 13 Jan 2025 → Mon 20 Jan 2025: one full working week.
    expect(calculateDifference('2025-01-13', '2025-01-20')).toMatchObject({
      ok: true,
      totalDays: 7,
      weeks: 1,
      remainingDays: 0,
      businessDays: 5,
    });
    // Fri 17 Jan 2025 → Mon 20 Jan 2025 skips the weekend.
    expect(calculateDifference('2025-01-17', '2025-01-20')).toMatchObject({ ok: true, businessDays: 1 });
    // Sat 18 Jan 2025 → Sun 19 Jan 2025 contains no business days.
    expect(calculateDifference('2025-01-18', '2025-01-19')).toMatchObject({ ok: true, businessDays: 0 });
  });

  it('rejects empty, invalid and reversed date ranges', () => {
    expect(calculateDifference('', '2025-01-15')).toEqual({
      ok: false,
      error: 'Enter both a start date and an end date.',
    });
    expect(calculateDifference('2025-02-30', '2025-03-01').ok).toBe(false);
    expect(calculateDifference('2025-01-15', '2025-01-14')).toEqual({
      ok: false,
      error: 'The end date must be on or after the start date.',
    });
  });

  it('adds and subtracts days, weeks, months and years', () => {
    expect(addToDate('2025-01-15', '10', 'days', 'add')).toMatchObject({
      ok: true,
      date: '2025-01-25',
      weekday: 'Saturday',
    });
    expect(addToDate('2025-01-15', 2, 'weeks', 'add')).toMatchObject({ ok: true, date: '2025-01-29' });
    expect(addToDate('2025-03-10', '1', 'weeks', 'subtract')).toMatchObject({
      ok: true,
      date: '2025-03-03',
      weekday: 'Monday',
    });
    expect(addToDate('2024-12-31', '1', 'days', 'add')).toMatchObject({
      ok: true,
      date: '2025-01-01',
      weekday: 'Wednesday',
    });
    expect(addToDate('2025-01-15', '0', 'days', 'add')).toMatchObject({ ok: true, date: '2025-01-15' });
    expect(DATE_UNITS).toEqual(['days', 'weeks', 'months', 'years']);
  });

  it('clamps month-end dates when adding or subtracting months and years', () => {
    expect(addToDate('2023-01-31', '1', 'months', 'add')).toMatchObject({ ok: true, date: '2023-02-28' });
    expect(addToDate('2024-01-31', '1', 'months', 'add')).toMatchObject({ ok: true, date: '2024-02-29' });
    expect(addToDate('2024-03-31', '1', 'months', 'subtract')).toMatchObject({ ok: true, date: '2024-02-29' });
    expect(addToDate('2024-02-29', '1', 'years', 'add')).toMatchObject({
      ok: true,
      date: '2025-02-28',
      weekday: 'Friday',
    });
    expect(addToDate('2025-01-31', '1', 'years', 'subtract')).toMatchObject({ ok: true, date: '2024-01-31' });
  });

  it('rejects invalid add/subtract inputs', () => {
    expect(addToDate('', '1', 'days', 'add')).toEqual({ ok: false, error: 'Pick a base date.' });
    expect(addToDate('2025-02-30', '1', 'days', 'add').ok).toBe(false);
    expect(addToDate('2025-01-15', '', 'days', 'add').ok).toBe(false);
    expect(addToDate('2025-01-15', '-1', 'days', 'add').ok).toBe(false);
    expect(addToDate('2025-01-15', '1.5', 'days', 'add').ok).toBe(false);
    expect(addToDate('2025-01-15', 'abc', 'days', 'add').ok).toBe(false);
    expect(addToDate('2025-01-15', '999999999999', 'years', 'add').ok).toBe(false);
  });

  it('calculates age, days lived and the next birthday', () => {
    const result = calculateAge('1990-05-15', '2025-08-20');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result).toMatchObject({
      years: 35,
      months: 3,
      days: 5,
      totalDays: 12881,
      nextBirthday: '2026-05-15',
      nextBirthdayWeekday: 'Friday',
      nextAge: 36,
    });
    expect(result.daysUntilNextBirthday).toBeGreaterThan(0);

    const onBirthday = calculateAge('2000-01-01', '2025-01-01');
    expect(onBirthday).toMatchObject({
      ok: true,
      years: 25,
      months: 0,
      days: 0,
      totalDays: 9132,
      nextBirthday: '2026-01-01',
      nextAge: 26,
    });

    const newborn = calculateAge('2025-01-15', '2025-01-15');
    expect(newborn).toMatchObject({
      ok: true,
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      nextBirthday: '2026-01-15',
      daysUntilNextBirthday: 365,
      nextAge: 1,
    });

    const leapBirth = calculateAge('2000-02-29', '2025-02-28');
    expect(leapBirth).toMatchObject({
      ok: true,
      years: 25,
      months: 0,
      days: 0,
      nextBirthday: '2026-02-28',
      nextAge: 26,
    });
  });

  it('rejects invalid age inputs and reversed dates', () => {
    expect(calculateAge('', '2025-01-01')).toEqual({
      ok: false,
      error: 'Enter both a birth date and an as-of date.',
    });
    expect(calculateAge('2025-02-30', '2025-03-01').ok).toBe(false);
    expect(calculateAge('2025-01-02', '2025-01-01')).toEqual({
      ok: false,
      error: 'The as-of date must be on or after the birth date.',
    });
  });
});
