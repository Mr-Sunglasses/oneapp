import { describe, expect, it } from 'vitest';
import { formatSavedAt, scratchpadStats } from './logic';

describe('scratchpad helpers', () => {
  it('counts characters, words and lines', () => {
    expect(scratchpadStats('')).toEqual({ characters: 0, words: 0, lines: 0 });
    expect(scratchpadStats('hello world\nsecond line')).toEqual({ characters: 23, words: 4, lines: 2 });
  });

  it('formats save time and no-save state', () => {
    expect(formatSavedAt(null)).toBe('Not saved yet');
    expect(formatSavedAt(Date.now())).toMatch(/^Saved /);
  });
});
