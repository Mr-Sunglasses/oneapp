import { describe, expect, it } from 'vitest';
import {
  buildMeetingPlanner,
  convertDateTime,
  CURATED_TIME_ZONES,
  dayDifference,
  defaultTargetZones,
  formatCalendarDate,
  formatInZone,
  formatOffset,
  formatTimeZoneOptionLabel,
  isWorkingHour,
  parseDateInput,
  parseTimeInput,
  resolveLocalTimeZone,
  wallClockToInstant,
  zoneOptions,
} from './logic';

describe('timezone converter logic', () => {
  it('parses dates and times strictly', () => {
    expect(parseDateInput('2025-01-15')).toEqual({ year: 2025, month: 1, day: 15 });
    expect(parseDateInput('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseDateInput('2025-02-29')).toBeNull();
    expect(parseDateInput('2025-02-30')).toBeNull();
    expect(parseDateInput('2025-13-01')).toBeNull();
    expect(parseDateInput('2025-1-5')).toBeNull();
    expect(parseTimeInput('09:05')).toEqual({ hour: 9, minute: 5 });
    expect(parseTimeInput('23:59')).toEqual({ hour: 23, minute: 59 });
    expect(parseTimeInput('24:00')).toBeNull();
    expect(parseTimeInput('9:05')).toBeNull();
  });

  it('converts a winter wall-clock time to other zones and formats offsets', () => {
    const result = convertDateTime(
      { date: '2025-01-15', time: '12:00', sourceZone: 'UTC' },
      ['Asia/Tokyo', 'America/New_York'],
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instant.toISOString()).toBe('2025-01-15T12:00:00.000Z');
    expect(result.source.time).toBe('12:00');
    expect(result.source.date).toBe('2025-01-15');
    expect(result.source.offsetLabel).toBe('GMT+00:00');

    const [tokyo, newYork] = result.targets;
    expect(tokyo).toMatchObject({
      date: '2025-01-15',
      time: '21:00',
      weekday: 'Wed',
      offsetLabel: 'GMT+09:00',
      offsetMinutes: 540,
      dayDelta: 0,
    });
    expect(newYork).toMatchObject({
      date: '2025-01-15',
      time: '07:00',
      weekday: 'Wed',
      offsetLabel: 'GMT-05:00',
      offsetMinutes: -300,
      dayDelta: 0,
    });
  });

  it('applies summer DST offsets for both source and target zones', () => {
    const result = convertDateTime(
      { date: '2025-07-15', time: '13:00', sourceZone: 'Europe/London' },
      ['America/New_York'],
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.instant.toISOString()).toBe('2025-07-15T12:00:00.000Z');
    expect(result.source.offsetLabel).toBe('GMT+01:00');
    expect(result.targets[0]).toMatchObject({
      date: '2025-07-15',
      time: '08:00',
      offsetLabel: 'GMT-04:00',
      dayDelta: 0,
    });

    // The same wall-clock time in winter is four hours apart instead of five.
    const winter = convertDateTime(
      { date: '2025-01-15', time: '13:00', sourceZone: 'Europe/London' },
      ['America/New_York'],
    );
    expect(winter.ok).toBe(true);
    if (!winter.ok) return;
    expect(winter.source.offsetLabel).toBe('GMT+00:00');
    expect(winter.targets[0]?.time).toBe('08:00');
    expect(winter.targets[0]?.offsetLabel).toBe('GMT-05:00');

    const sydney = convertDateTime(
      { date: '2025-07-15', time: '12:00', sourceZone: 'UTC' },
      ['Australia/Sydney'],
    );
    expect(sydney.ok).toBe(true);
    if (!sydney.ok) return;
    expect(sydney.targets[0]).toMatchObject({ time: '22:00', offsetLabel: 'GMT+10:00', dayDelta: 0 });
  });

  it('marks day rollover forwards and backwards', () => {
    const forward = convertDateTime(
      { date: '2025-01-15', time: '23:30', sourceZone: 'UTC' },
      ['Asia/Tokyo'],
    );
    expect(forward.ok).toBe(true);
    if (!forward.ok) return;
    expect(forward.targets[0]).toMatchObject({ date: '2025-01-16', time: '08:30', dayDelta: 1 });

    const backward = convertDateTime(
      { date: '2025-01-15', time: '01:00', sourceZone: 'UTC' },
      ['America/New_York'],
    );
    expect(backward.ok).toBe(true);
    if (!backward.ok) return;
    expect(backward.targets[0]).toMatchObject({ date: '2025-01-14', time: '20:00', dayDelta: -1 });
    expect(dayDifference('2025-01-15', '2025-01-14')).toBe(-1);
    expect(dayDifference('2025-01-15', '2025-01-17')).toBe(2);
  });

  it('handles DST spring-forward gaps and fall-back times without crashing', () => {
    const gap = wallClockToInstant('2025-03-09', '02:30', 'America/New_York');
    expect(gap?.toISOString()).toBe('2025-03-09T07:30:00.000Z');
    const gapFormatted = gap ? formatInZone(gap, 'America/New_York') : null;
    expect(gapFormatted?.time).toBe('03:30');

    const fallBack = wallClockToInstant('2025-11-02', '01:30', 'America/New_York');
    expect(fallBack).not.toBeNull();
    expect(fallBack?.toISOString().startsWith('2025-11-02T0')).toBe(true);
  });

  it('rejects invalid dates, times and zones', () => {
    expect(convertDateTime({ date: '', time: '12:00', sourceZone: 'UTC' }, [])).toEqual({
      ok: false,
      error: 'Pick a date.',
    });
    expect(convertDateTime({ date: '2025-02-30', time: '12:00', sourceZone: 'UTC' }, []).ok).toBe(false);
    expect(convertDateTime({ date: '2025-01-15', time: '25:00', sourceZone: 'UTC' }, []).ok).toBe(false);
    expect(convertDateTime({ date: '2025-01-15', time: '12:00', sourceZone: 'Mars/Olympus' }, []).ok).toBe(false);
    expect(
      convertDateTime({ date: '2025-01-15', time: '12:00', sourceZone: 'UTC' }, ['Mars/Olympus']).ok,
    ).toBe(false);
    expect(wallClockToInstant('2025-02-29', '12:00', 'UTC')).toBeNull();
    expect(wallClockToInstant('not-a-date', '12:00', 'UTC')).toBeNull();
    expect(wallClockToInstant('2024-02-29', '12:00', 'UTC')?.toISOString()).toBe('2024-02-29T12:00:00.000Z');
  });

  it('formats offsets and calendar dates', () => {
    expect(formatOffset(0)).toBe('GMT+00:00');
    expect(formatOffset(-300)).toBe('GMT-05:00');
    expect(formatOffset(330)).toBe('GMT+05:30');
    expect(formatOffset(540)).toBe('GMT+09:00');
    expect(formatOffset(Number.NaN)).toBe('GMT');
    expect(formatCalendarDate('2025-01-15')).toBe('Wed, Jan 15, 2025');
    expect(formatCalendarDate('not-a-date')).toBe('not-a-date');
  });

  it('builds time zone options with the browser zone appended once', () => {
    for (const zone of [
      'UTC',
      'Europe/London',
      'Europe/Berlin',
      'Europe/Paris',
      'America/New_York',
      'America/Chicago',
      'America/Los_Angeles',
      'Asia/Kolkata',
      'Asia/Singapore',
      'Asia/Tokyo',
      'Australia/Sydney',
      'Pacific/Auckland',
    ]) {
      expect(CURATED_TIME_ZONES).toContain(zone);
    }
    expect(zoneOptions('Asia/Kathmandu').some((option) => option.value === 'Asia/Kathmandu')).toBe(true);
    expect(zoneOptions('UTC').filter((option) => option.value === 'UTC')).toHaveLength(1);
    expect(formatTimeZoneOptionLabel('Asia/Tokyo')).toBe('Tokyo (Asia/Tokyo)');
    expect(formatTimeZoneOptionLabel('Asia/Kathmandu')).toBe('Asia/Kathmandu');
    const local = resolveLocalTimeZone();
    expect(typeof local).toBe('string');
    expect(local.length).toBeGreaterThan(0);
  });

  it('picks default target zones that differ from the source', () => {
    const targets = defaultTargetZones('Europe/London');
    expect(targets).toHaveLength(3);
    expect(targets).not.toContain('Europe/London');
    expect(new Set(targets).size).toBe(3);
  });

  it('checks working hours as 09:00–17:00', () => {
    expect(isWorkingHour(9)).toBe(true);
    expect(isWorkingHour(12)).toBe(true);
    expect(isWorkingHour(16)).toBe(true);
    expect(isWorkingHour(17)).toBe(false);
    expect(isWorkingHour(8)).toBe(false);
    expect(isWorkingHour(Number.NaN)).toBe(false);
  });

  it('builds meeting planner cells with working hours and day markers', () => {
    const planner = buildMeetingPlanner('2025-01-15', 'UTC', ['America/New_York', 'Asia/Tokyo']);
    expect(planner.ok).toBe(true);
    if (!planner.ok) return;
    expect(planner.hours).toHaveLength(24);
    expect(planner.rows.map((row) => row.timeZone)).toEqual(['America/New_York', 'Asia/Tokyo']);

    const newYork = planner.rows[0];
    const tokyo = planner.rows[1];
    expect(newYork?.cells[12]).toMatchObject({ sourceHour: 12, hour: 7, working: false, dayDelta: 0 });
    expect(newYork?.cells[15]).toMatchObject({ sourceHour: 15, hour: 10, working: true, dayDelta: 0 });
    expect(newYork?.cells[1]).toMatchObject({ sourceHour: 1, hour: 20, working: false, dayDelta: -1 });
    expect(tokyo?.cells[0]).toMatchObject({ sourceHour: 0, hour: 9, working: true, dayDelta: 0 });
    expect(tokyo?.cells[16]).toMatchObject({ sourceHour: 16, hour: 1, working: false, dayDelta: 1 });

    expect(buildMeetingPlanner('', 'UTC', ['Asia/Tokyo']).ok).toBe(false);
    expect(buildMeetingPlanner('2025-01-15', 'UTC', ['Mars/Olympus']).ok).toBe(false);
  });
});
