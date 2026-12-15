import { describe, expect, it } from 'vitest';
import { applyLineTools, DEFAULT_LINE_OPTIONS, MAX_LINE_TOOLS_BYTES, validateLineToolsInput } from './logic';

describe('line tools', () => {
  it('sorts and deduplicates', () => {
    const result = applyLineTools('banana\nApple\nbanana\napple', {
      ...DEFAULT_LINE_OPTIONS,
      sort: 'asc',
      dedupe: true,
      caseInsensitive: true,
      number: false,
    });
    expect(result).toBe('Apple\nbanana');
  });

  it('trims, removes empty lines and numbers', () => {
    const result = applyLineTools('  a  \n\n b\n', { ...DEFAULT_LINE_OPTIONS, trim: true, removeEmpty: true, number: true });
    expect(result).toBe('1. a\n2. b');
  });

  it('reverses after sorting', () => {
    const result = applyLineTools('a\nc\nb', { ...DEFAULT_LINE_OPTIONS, sort: 'asc', reverse: true, number: false });
    expect(result).toBe('c\nb\na');
  });

  it('sorts numerically and handles empty input', () => {
    expect(applyLineTools('item 10\nitem 2', { ...DEFAULT_LINE_OPTIONS, sort: 'asc', number: false })).toBe('item 2\nitem 10');
    expect(applyLineTools('', DEFAULT_LINE_OPTIONS)).toBe('');
  });

  it('does not add a phantom blank line for a trailing newline', () => {
    expect(applyLineTools('a\nb\n', DEFAULT_LINE_OPTIONS)).toBe('1. a\n2. b');
    expect(applyLineTools('a\nb\r\n', DEFAULT_LINE_OPTIONS)).toBe('1. a\n2. b');
    expect(applyLineTools('a\n\n', DEFAULT_LINE_OPTIONS)).toBe('1. a\n2. ');
  });

  it('caps oversized input', () => {
    expect(validateLineToolsInput('a\nb')).toEqual({ ok: true });
    const oversized = 'a'.repeat(MAX_LINE_TOOLS_BYTES + 1);
    const validation = validateLineToolsInput(oversized);
    expect(validation.ok).toBe(false);
    if (!validation.ok) expect(validation.error).toContain('1 MB');
    expect(applyLineTools(oversized, DEFAULT_LINE_OPTIONS)).toBe('');
  });
});
