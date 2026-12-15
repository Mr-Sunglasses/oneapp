import { describe, expect, it } from 'vitest';
import { MAX_FIND_REPLACE_BYTES, replaceText } from './logic';

const base = { regex: false, flags: '', replacement: 'X' };

describe('find and replace', () => {
  it('replaces literal text globally and counts', () => {
    const result = replaceText('foo bar foo', 'foo', base);
    expect(result).toMatchObject({ ok: true, output: 'X bar X', count: 2 });
  });

  it('supports regular expressions, flags and capture groups', () => {
    const result = replaceText('John Smith, Jane Doe', '(\\w+) (\\w+)', { ...base, regex: true, flags: 'g', replacement: '$2, $1' });
    expect(result.output).toBe('Smith, John, Doe, Jane');
    const caseSensitive = replaceText('a A a', 'a', { ...base, regex: true, flags: 'g', replacement: 'b' });
    expect(caseSensitive.output).toBe('b A b');
  });

  it('ignores flags for literal replacement and treats case sensitively', () => {
    const result = replaceText('FOO foo Foo', 'foo', { ...base, flags: 'gi', replacement: 'X' });
    expect(result).toMatchObject({ ok: true, output: 'FOO X Foo', count: 1 });
  });

  it('uses an empty string for unmatched named groups', () => {
    const result = replaceText('x y', '(?<first>x)|(?<second>y)', {
      ...base,
      regex: true,
      flags: 'g',
      replacement: '[$<first>|$<second>]',
    });
    expect(result).toMatchObject({ ok: true, output: '[x|] [|y]', count: 2 });
  });

  it('handles named groups and literal dollars', () => {
    const result = replaceText('2026-12-15', '(?<year>\\d{4})-(?<month>\\d{2})-(?<day>\\d{2})', {
      ...base,
      regex: true,
      replacement: '$<day>.$<month>.$<year> ($$ $&)',
    });
    expect(result.output).toBe('15.12.2026 ($ 2026-12-15)');
  });

  it('reports invalid regex and handles empty search', () => {
    expect(replaceText('abc', '(', { ...base, regex: true }).ok).toBe(false);
    expect(replaceText('abc', '', base)).toEqual({ ok: true, output: 'abc', count: 0 });
  });

  it('caps oversized text before replacing', () => {
    const result = replaceText('a'.repeat(MAX_FIND_REPLACE_BYTES + 1), 'a', base);
    expect(result.ok).toBe(false);
    expect(result.count).toBe(0);
    expect(result.error).toContain('1 MB');
  });
});
