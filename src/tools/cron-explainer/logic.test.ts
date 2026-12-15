import { describe, expect, it } from 'vitest';
import {
  analyzeCron,
  formatRunDistance,
  formatRunInZone,
  isValidTimeZone,
  MAX_CRON_EXPRESSION_LENGTH,
  normalizeCronExpression,
  resolveLocalTimeZone,
} from './logic';

const NOW = new Date('2025-01-15T12:05:00.000Z');

describe('cron explainer logic', () => {
  it('explains an every-15-minutes expression and lists deterministic next runs', () => {
    const result = analyzeCron('*/15 * * * *', { now: NOW, timeZone: 'UTC' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.description).toBe('Every 15 minutes');
    expect(result.expression).toBe('*/15 * * * *');
    expect(result.timeZone).toBe('UTC');
    expect(result.fieldCount).toBe(5);
    expect(result.nextRuns).toEqual([
      '2025-01-15T12:15:00.000Z',
      '2025-01-15T12:30:00.000Z',
      '2025-01-15T12:45:00.000Z',
      '2025-01-15T13:00:00.000Z',
      '2025-01-15T13:15:00.000Z',
    ]);
  });

  it('explains weekday 9am and skips the weekend', () => {
    const result = analyzeCron('0 9 * * 1-5', { now: NOW, timeZone: 'UTC' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.description).toBe('At 09:00, Monday through Friday');
    expect(result.nextRuns).toEqual([
      '2025-01-16T09:00:00.000Z',
      '2025-01-17T09:00:00.000Z',
      '2025-01-20T09:00:00.000Z',
      '2025-01-21T09:00:00.000Z',
      '2025-01-22T09:00:00.000Z',
    ]);
  });

  it('supports @daily and other common aliases', () => {
    const daily = analyzeCron('@daily', { now: NOW, timeZone: 'UTC', count: 2 });
    expect(daily.ok).toBe(true);
    if (!daily.ok) return;
    expect(daily.expression).toBe('0 0 * * *');
    expect(daily.description).toBe('At 00:00');
    expect(daily.nextRuns).toEqual(['2025-01-16T00:00:00.000Z', '2025-01-17T00:00:00.000Z']);

    const hourly = analyzeCron('@hourly', { now: NOW, timeZone: 'UTC', count: 2 });
    expect(hourly.ok && hourly.description).toBe('Every hour');
    expect(hourly.ok && hourly.nextRuns).toEqual(['2025-01-15T13:00:00.000Z', '2025-01-15T14:00:00.000Z']);

    const weekdays = analyzeCron('@weekdays', { now: NOW, timeZone: 'UTC', count: 1 });
    expect(weekdays.ok && weekdays.description).toBe('At 00:00, Monday through Friday');
    expect(weekdays.ok && weekdays.nextRuns).toEqual(['2025-01-16T00:00:00.000Z']);

    expect(normalizeCronExpression('  @DAILY  ')).toBe('0 0 * * *');
    expect(normalizeCronExpression('*/5   *  * * *')).toBe('*/5 * * * *');
  });

  it('supports every minute and 6-field second schedules', () => {
    const everyMinute = analyzeCron('* * * * *', { now: NOW, timeZone: 'UTC', count: 3 });
    expect(everyMinute.ok).toBe(true);
    if (!everyMinute.ok) return;
    expect(everyMinute.description).toBe('Every minute');
    expect(everyMinute.nextRuns).toEqual([
      '2025-01-15T12:06:00.000Z',
      '2025-01-15T12:07:00.000Z',
      '2025-01-15T12:08:00.000Z',
    ]);

    const everyFifteenSeconds = analyzeCron('*/15 * * * * *', { now: NOW, timeZone: 'UTC', count: 2 });
    expect(everyFifteenSeconds.ok).toBe(true);
    if (!everyFifteenSeconds.ok) return;
    expect(everyFifteenSeconds.description).toBe('Every 15 seconds');
    expect(everyFifteenSeconds.fieldCount).toBe(6);
    expect(everyFifteenSeconds.nextRuns).toEqual([
      '2025-01-15T12:05:15.000Z',
      '2025-01-15T12:05:30.000Z',
    ]);
  });

  it('uses the requested time zone and respects DST transitions', () => {
    const result = analyzeCron('0 9 * * *', {
      now: new Date('2025-03-08T12:00:00.000Z'),
      timeZone: 'America/New_York',
      count: 2,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.timeZone).toBe('America/New_York');
    // 09:00 EST on 8 March, then 09:00 EDT on 9 March after spring-forward.
    expect(result.nextRuns).toEqual(['2025-03-08T14:00:00.000Z', '2025-03-09T13:00:00.000Z']);
  });

  it('clamps the run count and defaults to UTC', () => {
    const result = analyzeCron('0 9 * * *', { now: NOW, count: 99 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.timeZone).toBe('UTC');
    expect(result.nextRuns).toHaveLength(20);
  });

  it('rejects empty, malformed and impossible expressions', () => {
    expect(analyzeCron('   ', { now: NOW })).toEqual({
      ok: false,
      error: 'Enter a cron expression, for example "*/15 * * * *".',
    });
    for (const expression of ['not a cron', '61 * * * *', '*/15 * * *', '0 25 * * *']) {
      const result = analyzeCron(expression, { now: NOW, timeZone: 'UTC' });
      expect(result.ok, expression).toBe(false);
      if (!result.ok) expect(result.error.length).toBeGreaterThan(10);
    }
    const badZone = analyzeCron('*/15 * * * *', { now: NOW, timeZone: 'Mars/Olympus' });
    expect(badZone.ok).toBe(false);
    const badNow = analyzeCron('*/15 * * * *', { now: new Date('invalid'), timeZone: 'UTC' });
    expect(badNow.ok).toBe(false);

    const tooLong = analyzeCron(`* * * * * ${'1'.repeat(MAX_CRON_EXPRESSION_LENGTH)}`, { now: NOW, timeZone: 'UTC' });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error).toContain(String(MAX_CRON_EXPRESSION_LENGTH));
  });

  it('formats runs in a zone and relative distances', () => {
    expect(formatRunInZone('2025-01-15T12:15:00.000Z', 'UTC')).toBe('Wed, Jan 15, 2025, 12:15');
    expect(formatRunInZone('2025-01-15T12:15:00.000Z', 'America/New_York')).toBe('Wed, Jan 15, 2025, 07:15');
    expect(formatRunInZone('not-a-date', 'UTC')).toBe('not-a-date');

    expect(formatRunDistance(new Date('2025-01-15T12:15:00.000Z'), NOW)).toBe('in 10 minutes');
    expect(formatRunDistance(new Date('2025-01-15T13:05:00.000Z'), NOW)).toBe('in 1 hour');
    expect(formatRunDistance(new Date('2025-01-17T12:05:00.000Z'), NOW)).toBe('in 2 days');
    expect(formatRunDistance(new Date('2025-01-15T11:00:00.000Z'), NOW)).toBe('now');
  });

  it('checks time zones and resolves a local zone', () => {
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(resolveLocalTimeZone().length).toBeGreaterThan(0);
  });
});
