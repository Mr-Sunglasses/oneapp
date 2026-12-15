import { describe, expect, it } from 'vitest';
import { base64ToBytes, decodedFilename, fileToBase64, formatBytes, makeDataUri, MAX_BASE64_INPUT_CHARS, parseDataUri, validateBase64DecodeInput, validateBase64File } from './logic';

describe('Base64 file logic', () => {
  it('round-trips binary data', () => {
    const bytes = new Uint8Array([0, 1, 2, 253, 254, 255]);
    expect(Array.from(base64ToBytes(fileToBase64(bytes)))).toEqual(Array.from(bytes));
    expect(fileToBase64(new TextEncoder().encode('hello'))).toBe('aGVsbG8=');
  });

  it('builds and parses data URIs', () => {
    const uri = makeDataUri('image/png', 'aGVsbG8=');
    expect(uri).toBe('data:image/png;base64,aGVsbG8=');
    expect(parseDataUri(uri)).toEqual({ mime: 'image/png', base64: 'aGVsbG8=' });
    expect(parseDataUri('not a uri')).toBeNull();
    expect(base64ToBytes(uri)).toEqual(new TextEncoder().encode('hello'));
  });

  it('handles whitespace and rejects bad Base64', () => {
    expect(base64ToBytes('aGVs\nbG8')).toEqual(new TextEncoder().encode('hello'));
    expect(() => base64ToBytes('bad!!')).toThrow('Not valid Base64.');
    expect(() => base64ToBytes('a')).toThrow();
  });

  it('derives decoded filenames from MIME types with a binary fallback', () => {
    expect(decodedFilename('image/png')).toBe('decoded.png');
    expect(decodedFilename('text/plain; charset=utf-8')).toBe('decoded.txt');
    expect(decodedFilename('application/octet-stream')).toBe('decoded.bin');
    expect(decodedFilename('')).toBe('decoded.bin');
    expect(decodedFilename(null)).toBe('decoded.bin');
  });

  it('formats sizes and enforces the file cap', () => {
    expect(formatBytes(12)).toBe('12 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(validateBase64File({ size: 100 })).toBeNull();
    expect(validateBase64File({ size: 16 * 1024 * 1024 })).toContain('15 MB');
    expect(validateBase64DecodeInput('aGVsbG8=')).toBeNull();
    expect(validateBase64DecodeInput('a'.repeat(MAX_BASE64_INPUT_CHARS + 1))).toContain('20 MB');
  });
});
