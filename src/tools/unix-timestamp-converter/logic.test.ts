import { describe, expect, it } from 'vitest';
import {
  dateToTimestamp,
  formatLocal,
  formatRelative,
  formatUtc,
  parseTimestamp,
  toDateTimeLocalValue,
} from './logic';

describe('timestamp converter logic', () => {
  it('auto-detects seconds and milliseconds', () => {
    const seconds = parseTimestamp('1700000000');
    expect(seconds.ok).toBe(true);
    if (!seconds.ok) return;
    expect(seconds.unit).toBe('seconds');
    expect(seconds.date.toISOString()).toBe('2023-11-14T22:13:20.000Z');

    const millis = parseTimestamp('1700000000123');
    expect(millis.ok && millis.unit).toBe('milliseconds');
    expect(millis.ok && millis.date.toISOString()).toBe('2023-11-14T22:13:20.123Z');
  });

  it('honours explicit units and negative timestamps', () => {
    const asMs = parseTimestamp('1700000000', 'milliseconds');
    expect(asMs.ok && asMs.date.toISOString()).toBe('1970-01-20T16:13:20.000Z');
    const beforeEpoch = parseTimestamp('1700000000', 'seconds');
    expect(beforeEpoch.ok && beforeEpoch.milliseconds).toBe(1_700_000_000_000);
    const negative = parseTimestamp('-1', 'seconds');
    expect(negative.ok && negative.date.toISOString()).toBe('1969-12-31T23:59:59.000Z');
  });

  it('rejects malformed, ambiguous and out-of-range values', () => {
    expect(parseTimestamp('').ok).toBe(false);
    expect(parseTimestamp('2023-11-14').ok).toBe(false);
    expect(parseTimestamp('12.5').ok).toBe(false);
    expect(parseTimestamp('12345').ok).toBe(false);
    const huge = parseTimestamp('999999999999999999999999', 'milliseconds');
    expect(huge.ok).toBe(false);
  });

  it('converts dates to seconds and milliseconds', () => {
    const date = new Date('2023-11-14T22:13:20.999Z');
    expect(dateToTimestamp(date, 'seconds')).toBe(1700000000);
    expect(dateToTimestamp(date, 'milliseconds')).toBe(1700000000999);
    expect(dateToTimestamp(new Date('invalid'), 'seconds')).toBeNull();
  });

  it('formats dates and relative times', () => {
    const date = new Date('2023-11-14T22:13:20.000Z');
    expect(formatUtc(date)).toBe('2023-11-14 22:13:20 UTC');
    expect(formatLocal(date).length).toBeGreaterThan(10);
    expect(toDateTimeLocalValue(new Date(2023, 10, 14, 9, 5, 3))).toBe('2023-11-14T09:05:03');
    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    expect(formatRelative(now, now)).toBe('just now');
    expect(formatRelative(now + 45_000, now)).toBe('45 seconds from now');
    expect(formatRelative(now - 2 * 3_600_000, now)).toBe('2 hours ago');
    expect(formatRelative(now - 86_400_000, now)).toBe('1 day ago');
    expect(formatRelative(now + 400 * 86_400_000, now)).toBe('1 year from now');
  });
});
