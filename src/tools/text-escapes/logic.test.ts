import { describe, expect, it } from 'vitest';
import {
  convertText,
  decodeBinary,
  decodeHex,
  decodePunycodeDomain,
  decodeUnicodeEscapes,
  encodeBinary,
  encodeHex,
  encodePunycodeDomain,
  encodeUnicodeEscapes,
  punycodeDecodeLabel,
  punycodeEncodeLabel,
  TEXT_FORMAT_LABELS,
  TEXT_FORMATS,
} from './logic';

describe('text escapes logic', () => {
  it('converts text to hex and back as UTF-8 with separators and case options', () => {
    expect(encodeHex('Hi')).toBe('48 69');
    expect(encodeHex('Hi', 'none')).toBe('4869');
    expect(encodeHex('Hi', 'space', true)).toBe('48 69');
    expect(encodeHex('café', 'space', true)).toBe('63 61 66 C3 A9');
    expect(encodeHex('😀')).toBe('f0 9f 98 80');
    expect(decodeHex('48 69')).toBe('Hi');
    expect(decodeHex('4869')).toBe('Hi');
    expect(decodeHex('f0 9f 98 80')).toBe('😀');
    expect(convertText('Hello 🌍', 'text', 'hex')).toEqual({ ok: true, output: '48 65 6c 6c 6f 20 f0 9f 8c 8d' });
    expect(convertText('48 65 6c 6c 6f', 'hex', 'text')).toEqual({ ok: true, output: 'Hello' });
  });

  it('reports clear hex errors', () => {
    expect(() => decodeHex('zz')).toThrow(/Invalid hex character/);
    expect(() => decodeHex('abc')).toThrow(/even number of digits/);
    expect(() => decodeHex('ff')).toThrow(/not valid UTF-8/);
    expect(convertText('48 6', 'hex', 'text')).toMatchObject({ ok: false });
    expect(convertText('nope', 'hex', 'text').ok).toBe(false);
  });

  it('converts text to binary and back as UTF-8', () => {
    expect(encodeBinary('A')).toBe('01000001');
    expect(encodeBinary('Hi', 'none')).toBe('0100100001101001');
    expect(decodeBinary('01001000 01101001')).toBe('Hi');
    expect(decodeBinary('11110000 10011111 10011000 10000000')).toBe('😀');
    expect(convertText('café', 'text', 'binary')).toEqual({ ok: true, output: '01100011 01100001 01100110 11000011 10101001' });
    const encoded = convertText('café', 'text', 'binary');
    expect(encoded.ok && convertText(encoded.output, 'binary', 'text')).toEqual({ ok: true, output: 'café' });
  });

  it('reports clear binary errors', () => {
    expect(() => decodeBinary('0102')).toThrow(/Invalid binary digit/);
    expect(() => decodeBinary('0101010')).toThrow(/multiple of 8 bits/);
    expect(() => decodeBinary('11111111')).toThrow(/not valid UTF-8/);
    expect(convertText('0101010', 'binary', 'text').ok).toBe(false);
  });

  it('encodes and decodes Unicode escapes in both styles', () => {
    expect(encodeUnicodeEscapes('Hi')).toBe('\\u0048\\u0069');
    expect(encodeUnicodeEscapes('é')).toBe('\\u00E9');
    expect(encodeUnicodeEscapes('😀', 'utf16')).toBe('\\uD83D\\uDE00');
    expect(encodeUnicodeEscapes('😀', 'codepoint')).toBe('\\u{1F600}');
    expect(decodeUnicodeEscapes('\\u0048\\u0069')).toBe('Hi');
    expect(decodeUnicodeEscapes('\\uD83D\\uDE00')).toBe('😀');
    expect(decodeUnicodeEscapes('\\u{1F600}')).toBe('😀');
    expect(decodeUnicodeEscapes('Hello \\u{20}world')).toBe('Hello  world');
    expect(decodeUnicodeEscapes('Spring \\\\u0041')).toBe('Spring \\u0041');
    for (const style of ['utf16', 'codepoint'] as const) {
      const encoded = encodeUnicodeEscapes('Café 😀 日本語', style);
      expect(decodeUnicodeEscapes(encoded)).toBe('Café 😀 日本語');
    }
  });

  it('reports clear Unicode escape errors', () => {
    expect(() => decodeUnicodeEscapes('\\u12')).toThrow(/Invalid Unicode escape/);
    expect(() => decodeUnicodeEscapes('\\u{1F600')).toThrow(/Unterminated/);
    expect(() => decodeUnicodeEscapes('\\u{110000}')).toThrow(/Invalid Unicode code point/);
    expect(() => decodeUnicodeEscapes('\\u{D800}')).toThrow(/Invalid Unicode code point/);
    expect(() => decodeUnicodeEscapes('\\q')).toThrow(/Unsupported escape/);
    expect(convertText('\\u12', 'unicode', 'text').ok).toBe(false);
  });

  it('implements RFC 3492 punycode labels', () => {
    expect(punycodeEncodeLabel('bücher')).toBe('bcher-kva');
    expect(punycodeDecodeLabel('bcher-kva')).toBe('bücher');
    expect(punycodeEncodeLabel('münich')).toBe('mnich-kva');
    expect(punycodeDecodeLabel('mnich-kva')).toBe('münich');
    expect(punycodeEncodeLabel('日本語')).toBe('wgv71a119e');
    expect(punycodeDecodeLabel('wgv71a119e')).toBe('日本語');
    expect(punycodeEncodeLabel('mañana')).toBe('maana-pta');
    expect(punycodeDecodeLabel('maana-pta')).toBe('mañana');
    expect(punycodeEncodeLabel('abc')).toBe('abc-');
    expect(punycodeDecodeLabel('abc-')).toBe('abc');
    for (const label of ['bücher', 'münich', '日本語', 'mañana', '東京タワー', 'naïve café']) {
      expect(punycodeDecodeLabel(punycodeEncodeLabel(label))).toBe(label);
    }
  });

  it('encodes and decodes domain labels with xn-- prefixes', () => {
    expect(encodePunycodeDomain('münich.de')).toBe('xn--mnich-kva.de');
    expect(decodePunycodeDomain('xn--mnich-kva.de')).toBe('münich.de');
    expect(encodePunycodeDomain('bücher.example')).toBe('xn--bcher-kva.example');
    expect(encodePunycodeDomain('日本語.jp')).toBe('xn--wgv71a119e.jp');
    expect(decodePunycodeDomain('xn--wgv71a119e.jp')).toBe('日本語.jp');
    expect(encodePunycodeDomain('Example.COM')).toBe('Example.COM');
    expect(decodePunycodeDomain('Example.COM')).toBe('Example.COM');
    expect(encodePunycodeDomain('münich.de.')).toBe('xn--mnich-kva.de.');
    expect(decodePunycodeDomain('xn--mnich-kva.de.')).toBe('münich.de.');
    expect(encodePunycodeDomain('sub.münich.de')).toBe('sub.xn--mnich-kva.de');
  });

  it('rejects invalid punycode and domain input', () => {
    expect(() => encodePunycodeDomain('')).toThrow(/Enter a domain/);
    expect(() => encodePunycodeDomain('bad label.com')).toThrow(/whitespace/);
    expect(() => encodePunycodeDomain('.example.com')).toThrow(/empty/);
    expect(() => encodePunycodeDomain('a..b')).toThrow(/empty/);
    expect(() => encodePunycodeDomain('münich!.de')).toThrow(/Invalid character/);
    expect(() => decodePunycodeDomain('münich.de')).toThrow(/must be ASCII/);
    expect(() => decodePunycodeDomain('xn--.de')).toThrow(/missing encoded text/);
    expect(() => decodePunycodeDomain('xn--!!.de')).toThrow(/Invalid punycode label/);
    expect(() => decodePunycodeDomain('xn--a-')).not.toThrow();
    expect(() => punycodeDecodeLabel('a-!')).toThrow(/Invalid punycode character/);
    expect(convertText('xn--!!.de', 'punycode', 'text').ok).toBe(false);
  });

  it('converts across every pair through the shared text intermediate', () => {
    expect(convertText('münich.de', 'text', 'punycode')).toEqual({ ok: true, output: 'xn--mnich-kva.de' });
    expect(convertText('xn--mnich-kva.de', 'punycode', 'text')).toEqual({ ok: true, output: 'münich.de' });
    expect(convertText('münich.de', 'text', 'hex', { separator: 'none', uppercase: true })).toEqual({
      ok: true,
      output: '6DC3BC6E6963682E6465',
    });
    expect(convertText('48 69', 'hex', 'binary')).toEqual({ ok: true, output: '01001000 01101001' });
    expect(convertText('Hello', 'text', 'unicode', { unicodeStyle: 'codepoint' })).toEqual({
      ok: true,
      output: '\\u0048\\u0065\\u006C\\u006C\\u006F',
    });
    expect(convertText('', 'text', 'hex')).toEqual({ ok: true, output: '' });
    expect(convertText('   ', 'hex', 'text')).toEqual({ ok: true, output: '' });
    expect(TEXT_FORMATS).toHaveLength(5);
    expect(Object.keys(TEXT_FORMAT_LABELS)).toHaveLength(TEXT_FORMATS.length);
  });
});
