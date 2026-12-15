import { describe, expect, it } from 'vitest';
import { flipCoins, parseCountInput, pickFromList, randomInt, rollDice, type ByteSource } from './logic';

const zeros: ByteSource = (length) => new Uint8Array(length);

describe('random picker logic', () => {
  it('generates integers within the inclusive range', () => {
    for (let i = 0; i < 20; i += 1) {
      const value = randomInt(5, 10);
      expect(value).toBeGreaterThanOrEqual(5);
      expect(value).toBeLessThanOrEqual(10);
    }
    expect(randomInt(3, 3)).toBe(3);
    expect(() => randomInt(Number.NaN, 2)).toThrow();
  });

  it('parses count input and rejects empty or non-integer drafts', () => {
    expect(parseCountInput('2')).toBe(2);
    expect(parseCountInput(' 10 ')).toBe(10);
    expect(parseCountInput('')).toBeNull();
    expect(parseCountInput('   ')).toBeNull();
    expect(parseCountInput('0')).toBe(0);
    expect(parseCountInput('2.5')).toBeNull();
    expect(parseCountInput('-1')).toBeNull();
  });

  it('rolls dice and flips coins', () => {
    expect(rollDice(6, 5)).toHaveLength(5);
    expect(rollDice(20, 3).every((value) => value >= 1 && value <= 20)).toBe(true);
    expect(rollDice(6, 3, zeros)).toEqual([1, 1, 1]);
    expect(flipCoins(4, zeros)).toEqual(['Heads', 'Heads', 'Heads', 'Heads']);
    expect(() => rollDice(1, 2)).toThrow();
  });

  it('picks a winner from non-empty lines', () => {
    expect(pickFromList('Ada\n\nGrace\n  Linus  ', zeros)).toEqual({ winner: 'Ada', count: 3 });
    expect(() => pickFromList('  \n ', zeros)).toThrow();
  });
});
