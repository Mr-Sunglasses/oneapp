import { describe, expect, it } from 'vitest';
import { COMMON_BASES, formatInBase, MAX_NUMBER_BASE_DIGITS, parseInBase } from './logic';

describe('number base converter', () => {
  it('parses common bases', () => {
    expect(parseInBase('1010', 2)).toEqual({ ok: true, value: 10n, formatted: '1010' });
    expect(parseInBase('ff', 16)).toEqual({ ok: true, value: 255n, formatted: 'ff' });
    expect(parseInBase('0xFF', 16)).toEqual({ ok: true, value: 255n, formatted: 'ff' });
    expect(parseInBase('zz', 36)).toEqual({ ok: true, value: 1295n, formatted: 'zz' });
  });

  it('handles negatives, whitespace and underscores', () => {
    expect(parseInBase('-1 000_000', 2)).toEqual({ ok: true, value: -64n, formatted: '-1000000' });
    expect(formatInBase(1295n, 36)).toBe('zz');
    expect(COMMON_BASES).toEqual([2, 8, 10, 16, 36]);
  });

  it('rejects invalid digits and bases', () => {
    expect(parseInBase('102', 2).ok).toBe(false);
    expect(parseInBase('g', 16).ok).toBe(false);
    expect(parseInBase('1', 1).ok).toBe(false);
    expect(parseInBase('', 10).ok).toBe(false);
  });

  it('strips signs before prefixes and only strips prefixes for matching bases', () => {
    expect(parseInBase('-0xff', 16)).toEqual({ ok: true, value: -255n, formatted: '-ff' });
    expect(parseInBase('0B1010', 2)).toEqual({ ok: true, value: 10n, formatted: '1010' });
    expect(parseInBase('0O17', 8)).toEqual({ ok: true, value: 15n, formatted: '17' });
    // "0b10" is valid hex digits (0, b, 1, 0) but must not be treated as binary 2.
    expect(parseInBase('0b10', 16)).toEqual({ ok: true, value: 0xb10n, formatted: 'b10' });
    expect(parseInBase('0x10', 2).ok).toBe(false);
    expect(parseInBase('0o10', 10).ok).toBe(false);
    expect(parseInBase('-0b10', 2)).toEqual({ ok: true, value: -2n, formatted: '-10' });
  });

  it('supports huge integers beyond Number safe range', () => {
    const value = 2n ** 200n - 1n;
    const hex = formatInBase(value, 16);
    expect(parseInBase(hex, 16)).toEqual({ ok: true, value, formatted: hex });
  });

  it('caps the number of digits to avoid unbounded BigInt work', () => {
    const atLimit = parseInBase('1'.repeat(MAX_NUMBER_BASE_DIGITS), 10);
    expect(atLimit.ok).toBe(true);

    const tooLong = parseInBase('1'.repeat(MAX_NUMBER_BASE_DIGITS + 1), 10);
    expect(tooLong).toEqual({
      ok: false,
      error: 'That number has more than 10,000 digits. Enter a shorter number.',
    });
  });
});
