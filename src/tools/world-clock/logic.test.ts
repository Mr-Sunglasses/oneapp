import { describe, expect, it } from 'vitest';
import {
  addClockZone,
  availableClockZones,
  buildWorldClock,
  dayDifference,
  defaultWorldClockZones,
  formatDayDelta,
  formatOffset,
  isValidTimeZone,
  removeClockZone,
  worldClockLabel,
  zoneDateTime,
} from './logic';

describe('world clock formatting', () => {
  it('formats GMT offsets with hours and minutes', () => {
    expect(formatOffset(0)).toBe('GMT+00:00');
    expect(formatOffset(330)).toBe('GMT+05:30');
    expect(formatOffset(-300)).toBe('GMT-05:00');
    expect(formatOffset(540)).toBe('GMT+09:00');
    expect(formatOffset(Number.NaN)).toBe('GMT');
  });

  it('formats relative day labels', () => {
    expect(formatDayDelta(0)).toBe('Same day');
    expect(formatDayDelta(1)).toBe('+1 day');
    expect(formatDayDelta(-1)).toBe('-1 day');
    expect(formatDayDelta(2)).toBe('+2 days');
    expect(formatDayDelta(-2)).toBe('-2 days');
  });

  it('formats times and dates independently of the host time zone in winter', () => {
    const instant = new Date('2026-01-15T12:00:00Z');
    expect(zoneDateTime(instant, 'America/New_York')).toMatchObject({
      date: '2026-01-15',
      time: '07:00:00',
      hour: 7,
      weekday: 'Thu',
      dateLabel: 'Thu, 15 Jan 2026',
      offsetMinutes: -300,
      offsetLabel: 'GMT-05:00',
    });
    expect(zoneDateTime(instant, 'Europe/London')).toMatchObject({
      time: '12:00:00',
      offsetLabel: 'GMT+00:00',
    });
    expect(zoneDateTime(instant, 'Europe/Berlin')).toMatchObject({
      time: '13:00:00',
      offsetLabel: 'GMT+01:00',
    });
    expect(zoneDateTime(instant, 'Asia/Tokyo')).toMatchObject({
      time: '21:00:00',
      offsetLabel: 'GMT+09:00',
    });
    expect(zoneDateTime(instant, 'Asia/Kolkata')).toMatchObject({
      time: '17:30:00',
      offsetLabel: 'GMT+05:30',
    });
    expect(zoneDateTime(instant, 'Australia/Sydney')).toMatchObject({
      time: '23:00:00',
      offsetLabel: 'GMT+11:00',
    });
  });

  it('reflects daylight saving changes in summer', () => {
    const instant = new Date('2026-07-15T12:00:00Z');
    expect(zoneDateTime(instant, 'America/New_York')).toMatchObject({
      time: '08:00:00',
      offsetLabel: 'GMT-04:00',
      weekday: 'Wed',
      dateLabel: 'Wed, 15 Jul 2026',
    });
    expect(zoneDateTime(instant, 'Europe/London')).toMatchObject({
      time: '13:00:00',
      offsetLabel: 'GMT+01:00',
    });
    expect(zoneDateTime(instant, 'Europe/Berlin')).toMatchObject({
      time: '14:00:00',
      offsetLabel: 'GMT+02:00',
    });
    expect(zoneDateTime(instant, 'Australia/Sydney')).toMatchObject({
      time: '22:00:00',
      offsetLabel: 'GMT+10:00',
    });
  });

  it('returns null for invalid instants and time zones', () => {
    expect(zoneDateTime(new Date(Number.NaN), 'UTC')).toBeNull();
    expect(zoneDateTime(new Date('2026-01-15T12:00:00Z'), 'Not/AZone')).toBeNull();
    expect(isValidTimeZone('Asia/Tokyo')).toBe(true);
    expect(isValidTimeZone('')).toBe(false);
  });

  it('calculates day differences between ISO dates', () => {
    expect(dayDifference('2026-03-10', '2026-03-11')).toBe(1);
    expect(dayDifference('2026-03-11', '2026-03-10')).toBe(-1);
    expect(dayDifference('2026-03-10', '2026-03-10')).toBe(0);
    expect(dayDifference('bad', '2026-03-10')).toBe(0);
  });
});

describe('world clock rows and zone list', () => {
  it('builds local and remote rows with day deltas relative to local date', () => {
    const now = new Date('2026-03-10T23:30:00Z');
    const state = buildWorldClock(now, 'Europe/Berlin', ['America/New_York', 'Asia/Tokyo', 'Europe/Berlin']);
    expect(state).not.toBeNull();
    if (!state) return;

    expect(state.local).toMatchObject({
      label: 'Local',
      timeZone: 'Europe/Berlin',
      date: '2026-03-11',
      time: '00:30:00',
      offsetLabel: 'GMT+01:00',
      dayDelta: 0,
    });
    expect(state.zones).toHaveLength(2);
    expect(state.zones[0]).toMatchObject({
      label: 'New York',
      timeZone: 'America/New_York',
      date: '2026-03-10',
      time: '19:30:00',
      offsetLabel: 'GMT-04:00',
      dayDelta: -1,
    });
    expect(state.zones[1]).toMatchObject({
      label: 'Tokyo',
      timeZone: 'Asia/Tokyo',
      date: '2026-03-11',
      time: '08:30:00',
      offsetLabel: 'GMT+09:00',
      dayDelta: 0,
    });
  });

  it('skips invalid remote zones and rejects an invalid local zone', () => {
    const now = new Date('2026-01-15T12:00:00Z');
    const state = buildWorldClock(now, 'UTC', ['Not/AZone', 'Asia/Tokyo']);
    expect(state?.zones.map((row) => row.timeZone)).toEqual(['Asia/Tokyo']);
    expect(buildWorldClock(now, 'Not/AZone', ['UTC'])).toBeNull();
  });

  it('provides a default list that omits the local zone', () => {
    const berlinDefaults = defaultWorldClockZones('Europe/Berlin');
    expect(berlinDefaults).toContain('UTC');
    expect(berlinDefaults).toContain('America/New_York');
    expect(berlinDefaults).toContain('Asia/Tokyo');
    expect(berlinDefaults).not.toContain('Europe/Berlin');
    expect(defaultWorldClockZones('America/Lima')).toEqual([
      'UTC',
      'America/New_York',
      'Europe/London',
      'Europe/Berlin',
      'Asia/Tokyo',
      'Australia/Sydney',
    ]);
  });

  it('adds and removes zones without duplicates or invalid entries', () => {
    const base = ['UTC', 'Asia/Tokyo'];
    expect(addClockZone(base, 'Europe/London')).toEqual(['UTC', 'Asia/Tokyo', 'Europe/London']);
    expect(addClockZone(base, 'UTC')).toEqual(base);
    expect(addClockZone(base, 'Not/AZone')).toEqual(base);
    expect(removeClockZone(base, 'UTC')).toEqual(['Asia/Tokyo']);
    expect(removeClockZone(base, 'Europe/Berlin')).toEqual(base);
  });

  it('offers only zones not already shown or used as local', () => {
    const available = availableClockZones(['UTC', 'Asia/Tokyo'], 'Europe/Berlin');
    expect(available.some((item) => item.zone === 'UTC')).toBe(false);
    expect(available.some((item) => item.zone === 'Asia/Tokyo')).toBe(false);
    expect(available.some((item) => item.zone === 'Europe/Berlin')).toBe(false);
    expect(available.some((item) => item.zone === 'Europe/London')).toBe(true);
  });

  it('labels curated zones and falls back to the zone city segment', () => {
    expect(worldClockLabel('Asia/Tokyo')).toBe('Tokyo');
    expect(worldClockLabel('UTC')).toBe('UTC');
    expect(worldClockLabel('Europe/Kyiv')).toBe('Kyiv');
  });
});
