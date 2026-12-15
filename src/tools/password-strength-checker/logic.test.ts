import { describe, expect, it } from 'vitest';
import { estimatePasswordStrength, MAX_PASSWORD_LENGTH } from './logic';

describe('password strength checker', () => {
  it('returns null for empty input', () => {
    expect(estimatePasswordStrength('')).toBeNull();
  });

  it('rates common passwords as weak and suggests changes', () => {
    const result = estimatePasswordStrength('password');
    expect(result).not.toBeNull();
    expect(result!.score).toBeLessThanOrEqual(1);
    expect(result!.label).toMatch(/weak/i);
    expect(result!.suggestions.length + (result!.warning ? 1 : 0)).toBeGreaterThan(0);
  });

  it('rates long random passphrases as strong', () => {
    const result = estimatePasswordStrength('correct-horse-battery-staple-92!x')!;
    expect(result.score).toBeGreaterThanOrEqual(3);
    expect(result.crackTime.length).toBeGreaterThan(0);
    expect(result.guessesLog10).toBeGreaterThan(8);
  });

  it('is sensitive to length and patterns', () => {
    const weak = estimatePasswordStrength('abc123')!;
    const longer = estimatePasswordStrength('k9Q!m2Z@v7L#p4X$')!;
    expect(longer.score).toBeGreaterThan(weak.score);
    expect(longer.truncated).toBe(false);
  });

  it('caps analysis at the maximum length and reports truncation', () => {
    const long = 'a'.repeat(MAX_PASSWORD_LENGTH + 250);
    const result = estimatePasswordStrength(long)!;
    const capped = estimatePasswordStrength(long.slice(0, MAX_PASSWORD_LENGTH))!;
    expect(result.truncated).toBe(true);
    expect(capped.truncated).toBe(false);
    expect(result.crackTime).toBe(capped.crackTime);
    expect(result.score).toBe(capped.score);
  });
});
