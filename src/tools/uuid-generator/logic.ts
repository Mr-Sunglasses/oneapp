export type IdKind = 'uuid4' | 'uuid7' | 'ulid' | 'nanoid';
export type BytesSource = (length: number) => Uint8Array;

export const DEFAULT_NANOID_ALPHABET = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';
export const NANOID_ALPHABETS: Record<string, { label: string; chars: string }> = {
  urlsafe: { label: 'URL-safe (A–Z, a–z, 0–9, -_)', chars: DEFAULT_NANOID_ALPHABET },
  alphanumeric: { label: 'Letters and digits only', chars: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' },
  hex: { label: 'Lowercase hexadecimal', chars: '0123456789abcdef' },
};

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function secureBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

function formatUuid(bytes: Uint8Array): string {
  const hex = toHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function uuidV4(random: BytesSource = secureBytes): string {
  const bytes = random(16);
  if (bytes.length < 16) throw new Error('Not enough random bytes');
  const copy = bytes.slice(0, 16);
  copy[6] = ((copy[6] ?? 0) & 0x0f) | 0x40;
  copy[8] = ((copy[8] ?? 0) & 0x3f) | 0x80;
  return formatUuid(copy);
}

/** UUID v7: 48-bit Unix milliseconds, version 7, 74 random bits (RFC 9562). */
export function uuidV7(timestamp: number = Date.now(), random: BytesSource = secureBytes): string {
  const bytes = random(16).slice(0, 16);
  if (bytes.length < 16) throw new Error('Not enough random bytes');
  let time = Math.max(0, Math.floor(timestamp));
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = time % 256;
    time = Math.floor(time / 256);
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  return formatUuid(bytes);
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

/** ULID: 10 Crockford Base32 time characters + 16 random characters. */
export function ulid(timestamp: number = Date.now(), random: BytesSource = secureBytes): string {
  const randomBytes = random(10);
  if (randomBytes.length < 10) throw new Error('Not enough random bytes');
  const chars = new Array<string>(26);
  let time = BigInt(Math.max(0, Math.floor(timestamp))) & ((1n << 48n) - 1n);
  for (let i = 9; i >= 0; i -= 1) {
    chars[i] = CROCKFORD[Number(time & 31n)]!;
    time >>= 5n;
  }
  let rand = bytesToBigInt(randomBytes.slice(0, 10));
  for (let i = 25; i >= 10; i -= 1) {
    chars[i] = CROCKFORD[Number(rand & 31n)]!;
    rand >>= 5n;
  }
  return chars.join('');
}

/** Decode the millisecond timestamp from a ULID (useful in tests and UIs). */
export function ulidTimestamp(id: string): number | null {
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) return null;
  let value = 0;
  for (const char of id.slice(0, 10)) {
    const index = CROCKFORD.indexOf(char);
    if (index < 0) return null;
    value = value * 32 + index;
  }
  return value;
}

function randomIndex(max: number, random: BytesSource): number {
  const limit = Math.floor(0x100000000 / max) * max;
  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const bytes = random(4);
    const value = ((bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!) >>> 0;
    if (value < limit) return value % max;
  }
  throw new Error('Random source did not produce an acceptable value');
}

export function nanoid(
  size = 21,
  alphabet: string = DEFAULT_NANOID_ALPHABET,
  random: BytesSource = secureBytes,
): string {
  const chars = [...new Set(alphabet)];
  if (size < 1 || size > 128) throw new Error('NanoID size must be between 1 and 128');
  if (chars.length < 2 || chars.length > 256) throw new Error('Alphabet must contain between 2 and 256 unique characters');
  let id = '';
  for (let i = 0; i < size; i += 1) id += chars[randomIndex(chars.length, random)]!;
  return id;
}

export type GenerateIdsOptions = {
  kind: IdKind;
  count: number;
  nanoidSize: number;
  nanoidAlphabet: string;
  timestamp?: number;
};

export function generateIds(options: GenerateIdsOptions, random: BytesSource = secureBytes): string[] {
  const count = Math.max(1, Math.min(100, Math.round(options.count)));
  const timestamp = options.timestamp ?? Date.now();
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) {
    if (options.kind === 'uuid4') ids.push(uuidV4(random));
    else if (options.kind === 'uuid7') ids.push(uuidV7(timestamp, random));
    else if (options.kind === 'ulid') ids.push(ulid(timestamp, random));
    else ids.push(nanoid(options.nanoidSize, options.nanoidAlphabet, random));
  }
  return ids;
}

export function idKindLabel(kind: IdKind): string {
  return kind === 'uuid4' ? 'UUID v4' : kind === 'uuid7' ? 'UUID v7' : kind === 'ulid' ? 'ULID' : 'NanoID';
}
