import { describe, expect, it } from 'vitest';
import { convertCase, MAX_CASE_CONVERTER_BYTES, splitWords, validateCaseConverterInput } from './logic';

describe('case converter', () => {
  it('splits words across separators and camel boundaries', () => {
    expect(splitWords('helloWorld foo-bar_baz XMLHttpRequest')).toEqual(['hello', 'World', 'foo', 'bar', 'baz', 'XML', 'Http', 'Request']);
    expect(splitWords('  already spaced  ')).toEqual(['already', 'spaced']);
  });

  it('converts every supported style', () => {
    const input = 'The quick brown fox-jumps';
    expect(convertCase(input, 'lower')).toBe('the quick brown fox-jumps');
    expect(convertCase(input, 'upper')).toBe('THE QUICK BROWN FOX-JUMPS');
    expect(convertCase(input, 'camel')).toBe('theQuickBrownFoxJumps');
    expect(convertCase(input, 'pascal')).toBe('TheQuickBrownFoxJumps');
    expect(convertCase(input, 'snake')).toBe('the_quick_brown_fox_jumps');
    expect(convertCase(input, 'kebab')).toBe('the-quick-brown-fox-jumps');
    expect(convertCase(input, 'constant')).toBe('THE_QUICK_BROWN_FOX_JUMPS');
  });

  it('handles title and sentence casing', () => {
    expect(convertCase('hELLO wORLD', 'title')).toBe('Hello World');
    expect(convertCase('hello WORLD. next sentence! another?', 'sentence')).toBe('Hello world. Next sentence! Another?');
  });

  it('handles unicode and empty input', () => {
    expect(convertCase('münchen café', 'pascal')).toBe('MünchenCafé');
    expect(convertCase('', 'upper')).toBe('');
  });

  it('caps oversized input', () => {
    expect(validateCaseConverterInput('hello')).toEqual({ ok: true });
    const oversized = 'a'.repeat(MAX_CASE_CONVERTER_BYTES + 1);
    const validation = validateCaseConverterInput(oversized);
    expect(validation.ok).toBe(false);
    if (!validation.ok) expect(validation.error).toContain('1 MB');
    expect(convertCase(oversized, 'upper')).toBe('');
  });
});
