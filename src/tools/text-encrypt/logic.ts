// Current OWASP guidance for PBKDF2-HMAC-SHA256. Decryption reads the iteration
// count embedded in the payload, so older 150,000-iteration payloads still work.
export const PBKDF2_ITERATIONS = 600_000;
const PREFIX = 'oneapp-aesgcm-v1';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptText(
  text: string,
  passphrase: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<{ ok: true; output: string } | { ok: false; error: string }> {
  if (!text) return { ok: false, error: 'Enter some text to encrypt.' };
  if (passphrase.length < 8) return { ok: false, error: 'Use a passphrase of at least 8 characters.' };
  if (typeof crypto === 'undefined' || !crypto.subtle) return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, iterations);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  return { ok: true, output: [PREFIX, iterations, toBase64Url(salt), toBase64Url(iv), toBase64Url(cipher)].join('.') };
}

export async function decryptText(payload: string, passphrase: string): Promise<{ ok: true; output: string } | { ok: false; error: string }> {
  if (!passphrase) return { ok: false, error: 'Enter the passphrase used to encrypt.' };
  if (typeof crypto === 'undefined' || !crypto.subtle) return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  const parts = payload.trim().split('.');
  if (parts.length !== 5 || parts[0] !== PREFIX) return { ok: false, error: 'That is not a OneApp encrypted payload.' };
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 2_000_000) return { ok: false, error: 'Unsupported key derivation settings.' };
  try {
    const salt = fromBase64Url(parts[2]!); const iv = fromBase64Url(parts[3]!); const cipher = fromBase64Url(parts[4]!);
    if (iv.length !== 12 || salt.length !== 16) return { ok: false, error: 'The encrypted payload is damaged.' };
    const key = await deriveKey(passphrase, salt, iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return { ok: true, output: new TextDecoder('utf-8', { fatal: true }).decode(plain) };
  } catch {
    return { ok: false, error: 'Could not decrypt: wrong passphrase or damaged payload.' };
  }
}
