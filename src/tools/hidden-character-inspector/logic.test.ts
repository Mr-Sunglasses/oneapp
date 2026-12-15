import { describe, expect, it } from 'vitest';
import { cleanHiddenCharacters, hiddenCharacterSummary, inspectCharacters } from './logic';

describe('hidden character inspector', () => {
  it('detects zero-width and non-breaking characters', () => {
    const text = 'a\u200bb\u00a0c';
    const rows = inspectCharacters(text);
    expect(rows).toHaveLength(5);
    expect(rows[1]).toMatchObject({ codePoint: 0x200b, name: 'Zero-width space', suspicious: true });
    expect(rows[3]).toMatchObject({ codePoint: 0x00a0, name: 'No-break space', suspicious: true });
    expect(hiddenCharacterSummary(text)).toEqual({ total: 5, invisible: 2, suspicious: 2 });
  });

  it('labels tabs, newlines and controls', () => {
    const rows = inspectCharacters('a\t\n\u0001');
    expect(rows[1]?.name).toBe('Tab');
    expect(rows[2]?.name).toBe('Line feed');
    expect(rows[3]).toMatchObject({ name: 'Control character', suspicious: true });
  });

  it('handles emoji indices', () => {
    const rows = inspectCharacters('a😀b');
    expect(rows).toHaveLength(3);
    expect(rows[1]?.codePoint).toBeGreaterThan(0xffff);
  });

  it('detects and removes soft hyphens, separators and bidi isolates', () => {
    const text = 'a\u00adb\u180ec\u2066d\u2067e\u2068f\u2069g\u061ch';
    const rows = inspectCharacters(text);
    expect(rows.filter((row) => row.suspicious)).toHaveLength(7);
    expect(rows[1]).toMatchObject({ codePoint: 0x00ad, suspicious: true });
    expect(rows[3]).toMatchObject({ codePoint: 0x180e, suspicious: true });
    expect(rows.find((row) => row.codePoint === 0x2066)?.name).toBe('Left-to-right isolate');
    expect(rows.find((row) => row.codePoint === 0x061c)?.name).toBe('Arabic letter mark');
    expect(cleanHiddenCharacters(text)).toBe('abcdefgh');
  });

  it('cleans suspicious characters while preserving normal whitespace', () => {
    expect(cleanHiddenCharacters('a\u200bb\u00a0c\nnext')).toBe('ab c\nnext');
    expect(cleanHiddenCharacters('normal text')).toBe('normal text');
    expect(inspectCharacters('')).toEqual([]);
  });
});
