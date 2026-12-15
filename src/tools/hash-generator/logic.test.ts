import { describe, expect, it } from 'vitest';
import {
  digestsMatch,
  formatChecksumLine,
  HASH_ALGORITHMS,
  HASH_ALGORITHM_HELP,
  isHashAlgorithm,
  isLikelyHashInput,
  normalizeExpectedDigest,
} from './logic';

describe('hash logic', () => {
  it('lists algorithms with helpers', () => {
    expect(HASH_ALGORITHMS).toEqual(['MD5', 'SHA-1', 'SHA-256', 'SHA-512', 'SHA3-256']);
    expect(isHashAlgorithm('SHA-256')).toBe(true);
    expect(isHashAlgorithm('sha256')).toBe(false);
    expect(Object.values(HASH_ALGORITHM_HELP).every((text) => text.length > 10)).toBe(true);
  });

  it('normalises expected digests', () => {
    expect(normalizeExpectedDigest('  ABCDEF0123  file.zip\n')).toBe('abcdef0123');
    expect(normalizeExpectedDigest('0xDEADBEEF')).toBe('deadbeef');
  });

  it('compares digests case-insensitively and rejects different values', () => {
    expect(digestsMatch('a'.repeat(64), 'A'.repeat(64))).toBe(true);
    expect(digestsMatch('a'.repeat(64), `${'a'.repeat(64)}  file`)).toBe(true);
    expect(digestsMatch('a'.repeat(64), 'a'.repeat(63))).toBe(false);
    expect(digestsMatch('a'.repeat(64), 'b'.repeat(64))).toBe(false);
    expect(digestsMatch('', '')).toBe(false);
  });

  it('formats checksum lines and recognises hex digests', () => {
    expect(formatChecksumLine('SHA-256', 'abc', 'file.bin')).toContain('abc  file.bin');
    expect(formatChecksumLine('SHA-256', 'abc', 'file.bin')).toContain('sha256sum');
    expect(isLikelyHashInput('a'.repeat(64))).toBe(true);
    expect(isLikelyHashInput('hello')).toBe(false);
  });
});
