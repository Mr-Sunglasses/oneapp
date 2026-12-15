import { describe, expect, it } from 'vitest';
import { calculateDataSize, formatDataValue, formatDuration, parseDecimalInput, toBytes } from './logic';

describe('data size calculator', () => {
  it('converts decimal and binary units', () => {
    expect(toBytes(1, 'KB')).toBe(1000);
    expect(toBytes(1, 'KiB')).toBe(1024);
    expect(calculateDataSize(1, 'GB').ok).toBe(true);
    const result = calculateDataSize(1, 'GiB');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bytes).toBe(1073741824);
    expect(result.rows.find((row) => row.unit === 'MiB')?.value).toBe(1024);
  });

  it('estimates transfer time in Mbps and MB/s', () => {
    const mbps = calculateDataSize(10, 'MB', 8, 'Mbps');
    const bytesPerSecond = calculateDataSize(10, 'MB', 10, 'MB/s');
    const noSpeed = calculateDataSize(1, 'MB');
    expect(mbps.ok && mbps.transferSeconds).toBe(10);
    expect(bytesPerSecond.ok && bytesPerSecond.transferSeconds).toBe(1);
    expect(noSpeed.ok && noSpeed.transferSeconds).toBeNull();
  });

  it('validates inputs', () => {
    expect(calculateDataSize(-1, 'MB').ok).toBe(false);
    expect(calculateDataSize(1, 'MB', -1).ok).toBe(false);
    expect(calculateDataSize(Number.NaN, 'MB').ok).toBe(false);
  });

  it('parses decimal input and rejects empty or malformed values', () => {
    expect(parseDecimalInput('1')).toBe(1);
    expect(parseDecimalInput(' 2.5 ')).toBe(2.5);
    expect(parseDecimalInput('1,5')).toBe(1.5);
    expect(parseDecimalInput('.5')).toBe(0.5);
    expect(parseDecimalInput('')).toBeNull();
    expect(parseDecimalInput('   ')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('1,2,3')).toBeNull();
    expect(parseDecimalInput('-1')).toBeNull();
    expect(parseDecimalInput('1e3')).toBeNull();
  });

  it('formats values and durations', () => {
    expect(formatDataValue(1234.5678)).toBe('1,234.5678');
    expect(formatDuration(0.5)).toBe('500 ms');
    expect(formatDuration(10)).toBe('10.0 s');
    expect(formatDuration(61)).toBe('1 min 1 s');
    expect(formatDuration(7200)).toBe('2 h 0 min');
    expect(formatDuration(Number.NaN)).toBe('—');
  });

  it('rounds durations without emitting 60 seconds or 60 minutes', () => {
    expect(formatDuration(59.6)).toBe('59.6 s');
    expect(formatDuration(59.96)).toBe('1 min 0 s');
    expect(formatDuration(60)).toBe('1 min 0 s');
    expect(formatDuration(3599.6)).toBe('1 h 0 min');
    expect(formatDuration(3599.4)).toBe('59 min 59 s');
    expect(formatDuration(119.8)).toBe('2 min 0 s');
  });
});
