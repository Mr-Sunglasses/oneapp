import { describe, expect, it } from 'vitest';
import { checkTextInputSize, formatByteLimit, utf8ByteLength } from './input-caps';

describe('input caps', () => {
  it('counts UTF-8 bytes including multi-byte characters', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('你好')).toBe(6);
    expect(utf8ByteLength('😀')).toBe(4);
    expect(utf8ByteLength('')).toBe(0);
  });

  it('formats byte limits', () => {
    expect(formatByteLimit(500 * 1024)).toBe('500 KB');
    expect(formatByteLimit(1024 * 1024)).toBe('1 MB');
    expect(formatByteLimit(512)).toBe('512 B');
  });

  it('accepts input at the limit and rejects input over it', () => {
    expect(checkTextInputSize('a'.repeat(10), 10)).toEqual({ ok: true, bytes: 10 });

    const overLength = checkTextInputSize('a'.repeat(11), 10, 'This text');
    expect(overLength.ok).toBe(false);
    if (!overLength.ok) expect(overLength.error).toContain('This text is over the 10 B limit');

    // Length is within the limit, but UTF-8 bytes are over it.
    const overBytes = checkTextInputSize('é'.repeat(6), 10, 'This field');
    expect(overBytes.ok).toBe(false);
    if (!overBytes.ok) expect(overBytes.error).toContain('This field is about 12 B');
  });
});
