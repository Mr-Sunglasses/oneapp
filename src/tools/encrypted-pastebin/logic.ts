export const PASTE_EXPIRY_HOURS = [1, 24, 168] as const;
export type PasteExpiryHours = (typeof PASTE_EXPIRY_HOURS)[number];

export const PASTE_EXPIRY_OPTIONS: ReadonlyArray<{ hours: PasteExpiryHours; label: string }> = [
  { hours: 1, label: '1 hour' },
  { hours: 24, label: '1 day' },
  { hours: 168, label: '7 days' },
];

export const PASTE_KEY_BYTES = 32;
export const PASTE_IV_BYTES = 12;
export const PASTE_SLUG = 'encrypted-pastebin';

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!value || !BASE64URL_RE.test(value) || value.length % 4 === 1) return null;
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function isValidPasteId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isValidPasteKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const bytes = decodeBase64Url(value);
  return bytes !== null && bytes.length === PASTE_KEY_BYTES;
}

export function generatePasteKey(): string {
  const bytes = new Uint8Array(new ArrayBuffer(PASTE_KEY_BYTES));
  globalThis.crypto.getRandomValues(bytes);
  return encodeBase64Url(bytes);
}

export function isPasteExpiryHours(value: unknown): value is PasteExpiryHours {
  return typeof value === 'number' && (PASTE_EXPIRY_HOURS as readonly number[]).includes(value);
}

export function pasteExpiryLabel(hours: PasteExpiryHours): string {
  return PASTE_EXPIRY_OPTIONS.find((option) => option.hours === hours)?.label ?? `${hours} hours`;
}

export function payloadByteLength(payload: string): number {
  return new TextEncoder().encode(payload).byteLength;
}

export function checkPastePayloadSize(
  payload: string,
  maxBytes: number,
): { ok: true } | { ok: false; error: string } {
  if (payloadByteLength(payload) > maxBytes) {
    return { ok: false, error: 'This paste is too large for this instance.' };
  }
  return { ok: true };
}

export function buildPasteLink(basePath: string, id: string, key: string): string {
  const prefix = basePath.replace(/\/+$/, '');
  return `${prefix}/t/${PASTE_SLUG}#${id}.${key}`;
}

export function parsePasteLinkHash(
  hash: string,
): { ok: true; id: string; key: string } | { ok: false; error: string } {
  let raw = hash.trim();
  if (raw.startsWith('#')) raw = raw.slice(1);
  if (!raw) return { ok: false, error: 'This link does not contain a paste id or key.' };
  const parts = raw.split('.');
  if (parts.length !== 2) return { ok: false, error: 'This paste link is not valid.' };
  const rawId = parts[0] ?? '';
  const key = parts[1] ?? '';
  const id = rawId.toLowerCase();
  if (!isValidPasteId(id)) return { ok: false, error: 'This paste link is not valid.' };
  if (!isValidPasteKey(key)) return { ok: false, error: 'This paste link is missing a valid decryption key.' };
  return { ok: true, id, key };
}

function webCryptoAvailable(): boolean {
  return typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle !== 'undefined';
}

async function importPasteKey(key: string, usages: KeyUsage[]): Promise<CryptoKey> {
  const keyBytes = decodeBase64Url(key);
  if (!keyBytes || keyBytes.length !== PASTE_KEY_BYTES) throw new Error('Invalid key');
  return globalThis.crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, usages);
}

export async function encryptPaste(
  plaintext: string,
  key: string,
): Promise<{ ok: true; payload: string } | { ok: false; error: string }> {
  if (plaintext.length === 0) return { ok: false, error: 'Enter some text to encrypt.' };
  if (!webCryptoAvailable()) {
    return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  }
  if (!isValidPasteKey(key)) return { ok: false, error: 'The encryption key is not valid.' };
  try {
    const iv = new Uint8Array(new ArrayBuffer(PASTE_IV_BYTES));
    globalThis.crypto.getRandomValues(iv);
    const cryptoKey = await importPasteKey(key, ['encrypt']);
    const cipher = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      new TextEncoder().encode(plaintext),
    );
    return { ok: true, payload: `${encodeBase64Url(iv)}.${encodeBase64Url(new Uint8Array(cipher))}` };
  } catch {
    return { ok: false, error: 'Could not encrypt the text in this browser.' };
  }
}

export async function createPasteEncryption(
  plaintext: string,
): Promise<{ ok: true; payload: string; key: string } | { ok: false; error: string }> {
  if (plaintext.length === 0) return { ok: false, error: 'Enter some text to encrypt.' };
  if (!webCryptoAvailable()) {
    return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  }
  const key = generatePasteKey();
  const encrypted = await encryptPaste(plaintext, key);
  if (!encrypted.ok) return encrypted;
  return { ok: true, payload: encrypted.payload, key };
}

export async function decryptPaste(
  payload: string,
  key: string,
): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (!webCryptoAvailable()) {
    return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  }
  if (!isValidPasteKey(key)) {
    return { ok: false, error: 'The decryption key in this link is not valid.' };
  }
  const parts = payload.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'This paste data is damaged or unsupported.' };
  }
  const iv = decodeBase64Url(parts[0] ?? '');
  const cipher = decodeBase64Url(parts[1] ?? '');
  if (!iv || iv.length !== PASTE_IV_BYTES || !cipher || cipher.length < 16) {
    return { ok: false, error: 'This paste data is damaged or unsupported.' };
  }
  try {
    const cryptoKey = await importPasteKey(key, ['decrypt']);
    const plain = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, cipher);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(plain);
    return { ok: true, text };
  } catch {
    return { ok: false, error: 'Could not decrypt this paste. The key is wrong or the data is damaged.' };
  }
}

export function pasteApiError(status: number, serverError?: string): string {
  if (status === 401) return 'Sign in to use server tools on this instance.';
  if (status === 404) return 'Encrypted pastebin is disabled on this instance.';
  if (status === 413) return 'This paste is too large for this instance.';
  if (status === 429) return serverError || 'Too many requests. Wait a moment and try again.';
  if (status === 400) return serverError || 'Could not create the paste. Check your input and try again.';
  if (status >= 500) return 'The server could not complete the request. Try again shortly.';
  return serverError || 'Could not complete the request. Try again shortly.';
}
