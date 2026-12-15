import { describe, expect, it } from 'vitest';
import { base64ToBytes, decodeBase64Utf8, encodeBase64Utf8, transformBase64 } from './logic';

describe('Base64 text logic', () => {
  it('round-trips ASCII, unicode and emoji', () => {
    for (const text of ['hello world', 'café ☕', '你好，世界', 'family 👨‍👩‍👧‍👦', 'line 1\nline 2']) {
      const encoded = encodeBase64Utf8(text);
      expect(decodeBase64Utf8(encoded)).toEqual({ ok: true, output: text });
    }
    expect(encodeBase64Utf8('hello')).toBe('aGVsbG8=');
  });

  it('creates URL-safe output without padding', () => {
    const text = '??>>??';
    const url = encodeBase64Utf8(text, 'url');
    expect(url).not.toMatch(/[+/=]/);
    expect(decodeBase64Utf8(url)).toEqual({ ok: true, output: text });
    expect(base64ToBytes(url.replace(/-/g, '+').replace(/_/g, '/'))).toEqual(new TextEncoder().encode(text));
  });

  it('accepts whitespace, missing padding and URL-safe input', () => {
    expect(decodeBase64Utf8('aGVs\nbG8')).toEqual({ ok: true, output: 'hello' });
    expect(decodeBase64Utf8('5L2g5aW9')).toEqual({ ok: true, output: '你好' });
  });

  it('rejects invalid characters and empty decode input', () => {
    expect(decodeBase64Utf8('not base64!').ok).toBe(false);
    expect(decodeBase64Utf8('')).toEqual({ ok: false, error: 'Paste some Base64 to decode.' });
    expect(decodeBase64Utf8('a').ok).toBe(false);
  });

  it('reports binary data that is not UTF-8 text', () => {
    const result = decodeBase64Utf8('/w==');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('not valid UTF-8');
  });

  it('handles empty encode and dispatches by mode', () => {
    expect(transformBase64('', 'encode', 'standard')).toEqual({ ok: true, output: '' });
    expect(transformBase64('hi', 'encode', 'url')).toEqual({ ok: true, output: 'aGk' });
  });

  it('encodes long input without call stack issues', () => {
    const long = 'a'.repeat(100_000);
    expect(decodeBase64Utf8(encodeBase64Utf8(long)).ok).toBe(true);
  });
});
