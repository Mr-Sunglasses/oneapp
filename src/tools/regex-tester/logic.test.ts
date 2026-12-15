import { describe, expect, it } from 'vitest';
import {
  describeRegexMatches,
  isRegexTimeoutError,
  REGEX_TIMEOUT_MESSAGE,
  REGEX_TIMEOUT_MS,
  regexTimeoutResult,
  testRegex,
} from './logic';

describe('regex tester', () => {
  it('finds all global matches with indexes', () => {
    const result = testRegex('a.', 'g', 'cat bat ant');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.matches.map((match) => match.value)).toEqual(['at', 'at', 'an']);
    expect(result.matches.map((match) => match.index)).toEqual([1, 5, 8]);
  });

  it('returns groups and named groups', () => {
    const result = testRegex('(?<year>\\d{4})-(\\d{2})', 'g', '2026-12 2025-01');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.matches[0]).toMatchObject({ value: '2026-12', groups: ['2026', '12'], named: { year: '2026' } });
    expect(describeRegexMatches(result.matches)).toContain('1. "2026-12" at 0 groups: 2026, 12');
  });

  it('does not loop on zero-length matches', () => {
    const result = testRegex('(?=a)', 'g', 'aaa');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.matches).toHaveLength(3);
  });

  it('flags truncated results at the match cap', () => {
    const result = testRegex('a', 'g', 'a'.repeat(10_005));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.matches).toHaveLength(10_000);
    expect(result.truncated).toBe(true);
    const complete = testRegex('a', 'g', 'aaa');
    expect(complete.ok && complete.truncated).toBe(false);
  });

  it('reports invalid patterns and empty patterns', () => {
    expect(testRegex('(', 'g', 'x').ok).toBe(false);
    expect(testRegex('', 'g', 'x')).toEqual({ ok: true, matches: [], truncated: false });
  });

  it('describes a timeout as a failed result with a user-facing message', () => {
    expect(REGEX_TIMEOUT_MS).toBeGreaterThanOrEqual(1500);
    expect(REGEX_TIMEOUT_MS).toBeLessThanOrEqual(2000);
    const result = regexTimeoutResult();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(REGEX_TIMEOUT_MESSAGE);
      expect(isRegexTimeoutError(result.error)).toBe(true);
      expect(isRegexTimeoutError('Invalid regular expression.')).toBe(false);
    }
  });
});
