export const TEXT_FORMATS = ['text', 'hex', 'binary', 'unicode', 'punycode'] as const;
export type TextFormat = (typeof TEXT_FORMATS)[number];

export const TEXT_FORMAT_LABELS: Record<TextFormat, string> = {
  text: 'Text (UTF-8)',
  hex: 'Hex bytes',
  binary: 'Binary bytes',
  unicode: 'Unicode escapes',
  punycode: 'Punycode domain',
};

export type ByteSeparator = 'space' | 'none';
export type UnicodeEscapeStyle = 'utf16' | 'codepoint';

export type ConvertOptions = {
  separator?: ByteSeparator;
  uppercase?: boolean;
  unicodeStyle?: UnicodeEscapeStyle;
};

export type ConvertResult = { ok: true; output: string } | { ok: false; error: string };

function decodeUtf8(bytes: Uint8Array, label: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${label} are not valid UTF-8 text.`);
  }
}

export function encodeHex(text: string, separator: ByteSeparator = 'space', uppercase = false): string {
  const parts = Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, '0'));
  const formatted = uppercase ? parts.map((part) => part.toUpperCase()) : parts;
  return formatted.join(separator === 'space' ? ' ' : '');
}

export function decodeHex(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const invalid = trimmed.match(/[^0-9a-fA-F\s]/);
  if (invalid) throw new Error(`Invalid hex character "${invalid[0]}". Use only 0-9, A-F and whitespace.`);
  const digits = trimmed.replace(/\s+/g, '');
  if (digits.length % 2 !== 0) {
    throw new Error('Hex input must have an even number of digits (two digits per byte).');
  }
  const bytes = new Uint8Array(digits.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(digits.slice(index * 2, index * 2 + 2), 16);
  }
  return decodeUtf8(bytes, 'Hex bytes');
}

export function encodeBinary(text: string, separator: ByteSeparator = 'space'): string {
  const parts = Array.from(new TextEncoder().encode(text), (byte) => byte.toString(2).padStart(8, '0'));
  return parts.join(separator === 'space' ? ' ' : '');
}

export function decodeBinary(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const invalid = trimmed.match(/[^01\s]/);
  if (invalid) throw new Error(`Invalid binary digit "${invalid[0]}". Use only 0, 1 and whitespace.`);
  const bits = trimmed.replace(/\s+/g, '');
  if (bits.length % 8 !== 0) {
    throw new Error('Binary input must contain a multiple of 8 bits (one byte per 8 digits).');
  }
  const bytes = new Uint8Array(bits.length / 8);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(bits.slice(index * 8, index * 8 + 8), 2);
  }
  return decodeUtf8(bytes, 'Binary bytes');
}

export function encodeUnicodeEscapes(text: string, style: UnicodeEscapeStyle = 'utf16'): string {
  if (style === 'codepoint') {
    let output = '';
    for (const char of text) {
      const codePoint = char.codePointAt(0)!;
      output += codePoint <= 0xffff
        ? `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`
        : `\\u{${codePoint.toString(16).toUpperCase()}}`;
    }
    return output;
  }
  let output = '';
  for (let index = 0; index < text.length; index += 1) {
    output += `\\u${text.charCodeAt(index).toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return output;
}

export function decodeUnicodeEscapes(input: string): string {
  let output = '';
  let index = 0;
  while (index < input.length) {
    const char = input[index]!;
    if (char !== '\\') {
      output += char;
      index += 1;
      continue;
    }
    const next = input[index + 1];
    if (next === '\\') {
      output += '\\';
      index += 2;
      continue;
    }
    if (next === 'u') {
      if (input[index + 2] === '{') {
        const close = input.indexOf('}', index + 3);
        if (close === -1) throw new Error('Unterminated Unicode escape. Expected \\u{XXXX}.');
        const hex = input.slice(index + 3, close);
        if (!/^[0-9a-fA-F]{1,6}$/.test(hex)) {
          throw new Error(`Invalid Unicode escape "\\u{${hex}}". Use 1 to 6 hex digits.`);
        }
        const codePoint = Number.parseInt(hex, 16);
        if (codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
          throw new Error(`Invalid Unicode code point "\\u{${hex}}".`);
        }
        output += String.fromCodePoint(codePoint);
        index = close + 1;
        continue;
      }
      const hex = input.slice(index + 2, index + 6);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
        throw new Error('Invalid Unicode escape. Expected \\u followed by four hex digits or \\u{XXXX}.');
      }
      output += String.fromCharCode(Number.parseInt(hex, 16));
      index += 6;
      continue;
    }
    throw new Error(`Unsupported escape sequence "\\${next ?? ''}". Use \\uXXXX, \\u{XXXX} or \\\\.`);
  }
  return output;
}

const PUNYCODE_BASE = 36;
const PUNYCODE_TMIN = 1;
const PUNYCODE_TMAX = 26;
const PUNYCODE_SKEW = 38;
const PUNYCODE_DAMP = 700;
const PUNYCODE_INITIAL_BIAS = 72;
const PUNYCODE_INITIAL_N = 128;

function adaptBias(delta: number, numPoints: number, firstTime: boolean): number {
  let value = firstTime ? Math.floor(delta / PUNYCODE_DAMP) : Math.floor(delta / 2);
  value += Math.floor(value / numPoints);
  let k = 0;
  while (value > Math.floor(((PUNYCODE_BASE - PUNYCODE_TMIN) * PUNYCODE_TMAX) / 2)) {
    value = Math.floor(value / (PUNYCODE_BASE - PUNYCODE_TMIN));
    k += PUNYCODE_BASE;
  }
  return k + Math.floor(((PUNYCODE_BASE - PUNYCODE_TMIN + 1) * value) / (value + PUNYCODE_SKEW));
}

function encodeDigit(digit: number): string {
  return digit < 26
    ? String.fromCharCode(97 + digit)
    : String.fromCharCode(48 + digit - 26);
}

function decodeDigit(charCode: number): number {
  if (charCode >= 48 && charCode <= 57) return charCode - 48 + 26;
  if (charCode >= 65 && charCode <= 90) return charCode - 65;
  if (charCode >= 97 && charCode <= 122) return charCode - 97;
  return -1;
}

/** RFC 3492 punycode encode of a single label (without the `xn--` prefix). */
export function punycodeEncodeLabel(label: string): string {
  const codePoints = Array.from(label, (char) => char.codePointAt(0)!);
  if (codePoints.some((codePoint) => !Number.isInteger(codePoint) || codePoint > 0x10ffff)) {
    throw new Error('Punycode label contains an invalid code point.');
  }
  const output: string[] = [];
  for (const codePoint of codePoints) {
    if (codePoint < 0x80) output.push(String.fromCharCode(codePoint));
  }
  const basicCount = output.length;
  let handled = basicCount;
  if (basicCount > 0) output.push('-');

  let n = PUNYCODE_INITIAL_N;
  let delta = 0;
  let bias = PUNYCODE_INITIAL_BIAS;

  while (handled < codePoints.length) {
    let next = Number.POSITIVE_INFINITY;
    for (const codePoint of codePoints) {
      if (codePoint >= n && codePoint < next) next = codePoint;
    }
    if (!Number.isFinite(next)) throw new Error('Could not encode this label as punycode.');
    delta += (next - n) * (handled + 1);
    if (!Number.isSafeInteger(delta)) throw new Error('Label is too large to encode as punycode.');
    n = next;

    for (const codePoint of codePoints) {
      if (codePoint < n) {
        delta += 1;
        if (!Number.isSafeInteger(delta)) throw new Error('Label is too large to encode as punycode.');
      }
      if (codePoint === n) {
        let q = delta;
        for (let k = PUNYCODE_BASE; ; k += PUNYCODE_BASE) {
          const t = k <= bias ? PUNYCODE_TMIN : k >= bias + PUNYCODE_TMAX ? PUNYCODE_TMAX : k - bias;
          if (q < t) break;
          output.push(encodeDigit(t + ((q - t) % (PUNYCODE_BASE - t))));
          q = Math.floor((q - t) / (PUNYCODE_BASE - t));
        }
        output.push(encodeDigit(q));
        bias = adaptBias(delta, handled + 1, handled === basicCount);
        delta = 0;
        handled += 1;
      }
    }
    delta += 1;
    n += 1;
  }
  return output.join('');
}

/** RFC 3492 punycode decode of a single label (without the `xn--` prefix). */
export function punycodeDecodeLabel(encoded: string): string {
  if (!encoded) return '';
  const delimiter = encoded.lastIndexOf('-');
  const output: number[] = [];
  let index = 0;
  if (delimiter >= 0) {
    const basic = encoded.slice(0, delimiter);
    for (let position = 0; position < basic.length; position += 1) {
      const codeUnit = basic.charCodeAt(position);
      if (codeUnit >= 0x80) throw new Error('Punycode basic characters must be ASCII.');
      output.push(codeUnit);
    }
    index = delimiter + 1;
  }

  let n = PUNYCODE_INITIAL_N;
  let i = 0;
  let bias = PUNYCODE_INITIAL_BIAS;

  while (index < encoded.length) {
    const oldI = i;
    let w = 1;
    for (let k = PUNYCODE_BASE; ; k += PUNYCODE_BASE) {
      if (index >= encoded.length) throw new Error('Truncated punycode number.');
      const digit = decodeDigit(encoded.charCodeAt(index));
      index += 1;
      if (digit < 0) throw new Error(`Invalid punycode character "${encoded[index - 1]}".`);
      if (digit > Math.floor((Number.MAX_SAFE_INTEGER - i) / w)) throw new Error('Punycode number is too large.');
      i += digit * w;
      const t = k <= bias ? PUNYCODE_TMIN : k >= bias + PUNYCODE_TMAX ? PUNYCODE_TMAX : k - bias;
      if (digit < t) break;
      if (w > Math.floor(Number.MAX_SAFE_INTEGER / (PUNYCODE_BASE - t))) {
        throw new Error('Punycode number is too large.');
      }
      w *= PUNYCODE_BASE - t;
    }
    const length = output.length + 1;
    bias = adaptBias(i - oldI, length, oldI === 0);
    const increment = Math.floor(i / length);
    if (!Number.isSafeInteger(n + increment)) throw new Error('Punycode code point is too large.');
    n += increment;
    i %= length;
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) {
      throw new Error('Punycode code point is outside the Unicode range.');
    }
    output.splice(i, 0, n);
    i += 1;
  }
  return String.fromCodePoint(...output);
}

const ASCII_LABEL_PATTERN = /^[A-Za-z0-9-]+$/;

function validateAsciiLabel(label: string): void {
  if (!ASCII_LABEL_PATTERN.test(label)) {
    throw new Error(`Invalid domain label "${label}". Use letters, digits and hyphens only.`);
  }
  if (label.length > 63) throw new Error(`Domain label "${label}" exceeds 63 characters.`);
}

function splitDomain(domain: string): { labels: string[]; trailingDot: boolean } {
  const trimmed = domain.trim();
  if (!trimmed) throw new Error('Enter a domain name or punycode labels.');
  if (/\s/.test(trimmed)) throw new Error('Domain names cannot contain whitespace.');
  const trailingDot = trimmed.endsWith('.');
  const body = trailingDot ? trimmed.slice(0, -1) : trimmed;
  if (!body) throw new Error('Enter a domain name or punycode labels.');
  const labels = body.split('.');
  if (labels.some((label) => label.length === 0)) {
    throw new Error('Domain labels cannot be empty. Check for consecutive or leading dots.');
  }
  return { labels, trailingDot };
}

function isAsciiLabel(label: string): boolean {
  return Array.from(label).every((char) => char.codePointAt(0)! < 0x80);
}

/** Encode each Unicode domain label with the `xn--` prefix; ASCII labels stay as-is. */
export function encodePunycodeDomain(domain: string): string {
  const { labels, trailingDot } = splitDomain(domain);
  const encoded = labels.map((label) => {
    if (isAsciiLabel(label)) {
      validateAsciiLabel(label);
      return label;
    }
    for (const char of label) {
      const codePoint = char.codePointAt(0)!;
      if (codePoint < 0x80 && !/[A-Za-z0-9-]/.test(char)) {
        throw new Error(`Invalid character in domain label "${label}".`);
      }
    }
    const result = `xn--${punycodeEncodeLabel(label)}`;
    if (result.length > 63) throw new Error(`Encoded label "${result}" exceeds 63 characters.`);
    return result;
  });
  const joined = `${encoded.join('.')}${trailingDot ? '.' : ''}`;
  if (joined.length > 253) throw new Error('Domain name exceeds 253 characters.');
  return joined;
}

/** Decode `xn--` domain labels back to Unicode; plain ASCII labels stay as-is. */
export function decodePunycodeDomain(domain: string): string {
  const { labels, trailingDot } = splitDomain(domain);
  const decoded = labels.map((label) => {
    if (!isAsciiLabel(label)) {
      throw new Error(`Invalid punycode label "${label}". Punycode input must be ASCII.`);
    }
    if (label.toLocaleLowerCase().startsWith('xn--')) {
      const suffix = label.slice(4);
      if (!suffix) throw new Error(`Invalid punycode label "${label}": missing encoded text.`);
      try {
        const decodedLabel = punycodeDecodeLabel(suffix);
        if (!decodedLabel) throw new Error('decoded label is empty.');
        return decodedLabel;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'invalid encoding';
        throw new Error(`Invalid punycode label "${label}": ${message}`);
      }
    }
    validateAsciiLabel(label);
    return label;
  });
  return `${decoded.join('.')}${trailingDot ? '.' : ''}`;
}

export function convertText(
  input: string,
  source: TextFormat,
  target: TextFormat,
  options: ConvertOptions = {},
): ConvertResult {
  if (input === '') return { ok: true, output: '' };
  const separator = options.separator ?? 'space';
  const uppercase = options.uppercase ?? false;
  const unicodeStyle = options.unicodeStyle ?? 'utf16';
  try {
    let text: string;
    switch (source) {
      case 'text':
        text = input;
        break;
      case 'hex':
        text = decodeHex(input);
        break;
      case 'binary':
        text = decodeBinary(input);
        break;
      case 'unicode':
        text = decodeUnicodeEscapes(input);
        break;
      case 'punycode':
        text = decodePunycodeDomain(input);
        break;
      default:
        return { ok: false, error: 'Choose a source format.' };
    }
    let output: string;
    switch (target) {
      case 'text':
        output = text;
        break;
      case 'hex':
        output = encodeHex(text, separator, uppercase);
        break;
      case 'binary':
        output = encodeBinary(text, separator);
        break;
      case 'unicode':
        output = encodeUnicodeEscapes(text, unicodeStyle);
        break;
      case 'punycode':
        output = encodePunycodeDomain(text);
        break;
      default:
        return { ok: false, error: 'Choose a target format.' };
    }
    return { ok: true, output };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not convert this input.' };
  }
}
