import { describe, expect, it } from 'vitest';
import { DEFAULT_SLUG_OPTIONS, toSlug } from './logic';

describe('slug generator', () => {
  it('creates clean lowercase slugs', () => {
    expect(toSlug('Hello World! This is a Test')).toBe('hello-world-this-is-a-test');
    expect(toSlug('  Multiple   spaces & symbols --- here ')).toBe('multiple-spaces-and-symbols-here');
  });

  it('transliterates accents, removes apostrophes and keeps unicode letters', () => {
    expect(toSlug('München café déjà vu')).toBe('munchen-cafe-deja-vu');
    expect(toSlug("It's a nice day")).toBe('its-a-nice-day');
    expect(toSlug('你好 世界')).toBe('你好-世界');
  });

  it('supports underscores, uppercase and max length', () => {
    expect(toSlug('Hello World', { ...DEFAULT_SLUG_OPTIONS, separator: '_' })).toBe('hello_world');
    expect(toSlug('Hello World', { ...DEFAULT_SLUG_OPTIONS, lowercase: false })).toBe('Hello-World');
    expect(toSlug('one two three four', { ...DEFAULT_SLUG_OPTIONS, maxLength: 8 })).toBe('one-two');
  });

  it('handles empty and separator-only input', () => {
    expect(toSlug('')).toBe('');
    expect(toSlug(' --- ')).toBe('');
  });
});
