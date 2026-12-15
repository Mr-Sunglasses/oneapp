export type Base64Variant = 'standard' | 'url';

export type Base64Result = { ok: true; output: string } | { ok: false; error: string };

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(input: string, variant: Base64Variant = 'standard'): Uint8Array {
  const cleaned = input.replace(/\s+/g, '');
  if (cleaned === '') return new Uint8Array(0);
  const normalized = variant === 'url' ? cleaned.replace(/-/g, '+').replace(/_/g, '/') : cleaned;
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized) || normalized.length % 4 === 1) {
    throw new Error('That is not valid Base64.');
  }
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodeBase64Utf8(text: string, variant: Base64Variant = 'standard'): string {
  const standard = bytesToBase64(new TextEncoder().encode(text));
  if (variant === 'url') return standard.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return standard;
}

export function decodeBase64Utf8(input: string): Base64Result {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Paste some Base64 to decode.' };
  // Accept standard and URL-safe alphabets, padded or unpadded.
  const isUrl = /[-_]/.test(trimmed);
  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const bytes = base64ToBytes(normalized, 'standard');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    void isUrl;
    return { ok: true, output: text };
  } catch (error) {
    if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TypeError')) {
      return { ok: false, error: 'Decoded bytes are not valid UTF-8 text. This tool is for text, not binary files.' };
    }
    return { ok: false, error: error instanceof Error ? error.message : 'That is not valid Base64.' };
  }
}

export function transformBase64(input: string, mode: 'encode' | 'decode', variant: Base64Variant): Base64Result {
  if (mode === 'encode') {
    if (!input) return { ok: true, output: '' };
    return { ok: true, output: encodeBase64Utf8(input, variant) };
  }
  return decodeBase64Utf8(input);
}
