import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  DEFAULT_PASSWORD_OPTIONS,
  generatePassphrase,
  generatePassword,
  randomInt,
  shuffle,
  strengthFromEntropy,
} from './logic';
import { PASSPHRASE_WORDS } from './words';

function sequenceRandom(start = 0): (values: Uint32Array) => Uint32Array {
  let next = start;
  return (values) => {
    for (let i = 0; i < values.length; i += 1) values[i] = (next += 2654435761) >>> 0;
    return values;
  };
}

describe('password generator logic', () => {
  it('has a unique 256-word passphrase list', () => {
    expect(PASSPHRASE_WORDS).toHaveLength(256);
    expect(new Set(PASSPHRASE_WORDS).size).toBe(256);
    expect(PASSPHRASE_WORDS.every((word) => /^[a-z]+$/.test(word))).toBe(true);
  });

  it('uses rejection sampling for unbiased random integers', () => {
    const values = [0xffffffff, 0xffffffff, 7];
    let index = 0;
    const random = (buffer: Uint32Array) => {
      buffer[0] = values[index++] ?? 0;
      return buffer;
    };
    expect(randomInt(10, random)).toBe(7);
    expect(index).toBe(3);
    expect(() => randomInt(0)).toThrow();
  });

  it('shuffles deterministically with an injected source', () => {
    expect(shuffle([1, 2, 3, 4], sequenceRandom(1))).toHaveLength(4);
    expect(shuffle([1, 2, 3, 4], sequenceRandom(1))).toEqual(shuffle([1, 2, 3, 4], sequenceRandom(1)));
  });

  it('generates passwords containing every selected class', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      const result = generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: 16 }, sequenceRandom(seed));
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value).toHaveLength(16);
      expect(result.value).toMatch(/[a-z]/);
      expect(result.value).toMatch(/[A-Z]/);
      expect(result.value).toMatch(/[0-9]/);
      expect(result.value).toMatch(/[^A-Za-z0-9]/);
      expect(result.entropyBits).toBeCloseTo(16 * Math.log2(26 + 26 + 10 + 24), 5);
    }
  });

  it('excludes ambiguous characters when asked', () => {
    const result = generatePassword(
      { length: 64, lowercase: true, uppercase: true, digits: true, symbols: true, excludeAmbiguous: true },
      sequenceRandom(42),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).not.toMatch(/[il1Lo0O|`'"]/);
  });

  it('validates password options', () => {
    expect(generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: 3 }).ok).toBe(false);
    expect(
      generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, lowercase: false, uppercase: false, digits: false, symbols: false }).ok,
    ).toBe(false);
    expect(generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: 2, symbols: false, lowercase: true, uppercase: true, digits: true }).ok).toBe(false);
  });

  it('generates passphrases with separators, capitals and numbers', () => {
    const result = generatePassphrase(
      { ...DEFAULT_PASSPHRASE_OPTIONS, words: 5, separator: '.', capitalize: true, includeNumber: true },
      sequenceRandom(7),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parts = result.value.split('.');
    expect(parts).toHaveLength(6);
    expect(parts[0]![0]).toBe(parts[0]![0]!.toUpperCase());
    expect(parts[5]).toMatch(/^[0-9]$/);
    expect(result.entropyBits).toBeCloseTo(5 * 8 + Math.log2(10), 5);
    expect(generatePassphrase({ ...DEFAULT_PASSPHRASE_OPTIONS, words: 1 }).ok).toBe(false);
  });

  it('maps entropy to strength labels', () => {
    expect(strengthFromEntropy(30)).toMatchObject({ label: 'Weak', level: 1 });
    expect(strengthFromEntropy(55)).toMatchObject({ label: 'Fair', level: 2 });
    expect(strengthFromEntropy(75)).toMatchObject({ label: 'Good', level: 3 });
    expect(strengthFromEntropy(120)).toMatchObject({ label: 'Strong', level: 4 });
  });
});
