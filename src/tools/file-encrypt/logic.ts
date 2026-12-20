/**
 * OneApp encrypted file format, version 1 (".oaenc").
 *
 *   header  (38 bytes)
 *     magic       5  "OAENC"
 *     version     1  0x01
 *     iterations  4  PBKDF2-SHA-256 iterations, big-endian
 *     salt       16  PBKDF2 salt
 *     noncePrefix 8  random; each record's 12-byte IV is noncePrefix || counter (u32 BE)
 *     chunkSize   4  plaintext bytes per data record, big-endian
 *   metaLength  4  byte length of the encrypted metadata record, big-endian
 *   record 0       AES-256-GCM(JSON {name, type, size}), counter 0
 *   records 1..n   AES-256-GCM(file bytes in chunkSize pieces), counters 1..n
 *
 * Every record's additional data is the 38-byte header plus one flag byte:
 * 1 for the last record, 0 otherwise. The counter stops records being
 * reordered, the header binding stops parameters being swapped, and the final
 * flag stops the file being silently truncated at a record boundary.
 */

export const PBKDF2_ITERATIONS = 600_000;
export const MIN_ITERATIONS = 100_000;
export const MAX_ITERATIONS = 5_000_000;
export const CHUNK_SIZE = 1024 * 1024;
export const TAG_BYTES = 16;
export const HEADER_BYTES = 38;
export const MAX_FILE_BYTES = 500 * 1024 * 1024;
export const LARGE_FILE_BYTES = 100 * 1024 * 1024;
export const EXTENSION = '.oaenc';
const MAGIC = [0x4f, 0x41, 0x45, 0x4e, 0x43]; // "OAENC"
const VERSION = 1;
const MAX_META_BYTES = 4096;

export type FileMeta = { name: string; type: string; size: number };
export type Progress = (done: number, total: number) => void;
export type CryptoResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function passphraseProblem(passphrase: string, confirm?: string): string | null {
  if (passphrase.length < 8) return 'Use a passphrase of at least 8 characters.';
  if (confirm !== undefined && passphrase !== confirm) return 'The passphrases do not match.';
  return null;
}

export function validateFileSize(size: number): { ok: true; warning?: string } | { ok: false; error: string } {
  if (size > MAX_FILE_BYTES) return { ok: false, error: 'Files over 500 MB are not supported in the browser.' };
  if (size > LARGE_FILE_BYTES) return { ok: true, warning: 'Large file: this may take a while and use a lot of memory on a phone.' };
  return { ok: true };
}

export function looksEncrypted(head: Uint8Array): boolean {
  return head.length >= MAGIC.length && MAGIC.every((byte, i) => head[i] === byte);
}

export function encryptedName(name: string): string {
  return `${name || 'file'}${EXTENSION}`;
}

/** Fallback name when the stored one is unusable: strip ".oaenc". */
export function decryptedFallbackName(name: string): string {
  return name.toLowerCase().endsWith(EXTENSION) ? name.slice(0, -EXTENSION.length) || 'decrypted' : `${name || 'file'}.decrypted`;
}

/** The stored name comes from the file, so keep it to a plain file name. */
export function safeFileName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
  return cleaned && cleaned !== '.' && cleaned !== '..' ? cleaned : null;
}

function writeU32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value, false);
}

function buildHeader(iterations: number, salt: Uint8Array, noncePrefix: Uint8Array, chunkSize: number): Uint8Array<ArrayBuffer> {
  const header = new Uint8Array(new ArrayBuffer(HEADER_BYTES));
  const view = new DataView(header.buffer);
  header.set(MAGIC, 0);
  header[5] = VERSION;
  writeU32(view, 6, iterations);
  header.set(salt, 10);
  header.set(noncePrefix, 26);
  writeU32(view, 34, chunkSize);
  return header;
}

function ivFor(noncePrefix: Uint8Array, counter: number): Uint8Array<ArrayBuffer> {
  const iv = new Uint8Array(new ArrayBuffer(12));
  iv.set(noncePrefix, 0);
  new DataView(iv.buffer).setUint32(8, counter, false);
  return iv;
}

function aad(header: Uint8Array, final: boolean): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(new ArrayBuffer(header.length + 1));
  data.set(header, 0);
  data[header.length] = final ? 1 : 0;
  return data;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function hasWebCrypto(): boolean {
  return typeof crypto !== 'undefined' && Boolean(crypto.subtle);
}

async function readSlice(blob: Blob, start: number, end: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

export async function encryptFile(
  file: Blob,
  meta: FileMeta,
  passphrase: string,
  options: { iterations?: number; chunkSize?: number; onProgress?: Progress; signal?: AbortSignal } = {},
): Promise<CryptoResult<Blob>> {
  if (!hasWebCrypto()) return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  const problem = passphraseProblem(passphrase);
  if (problem) return { ok: false, error: problem };
  const size = validateFileSize(file.size);
  if (!size.ok) return size;
  const iterations = options.iterations ?? PBKDF2_ITERATIONS;
  const chunkSize = options.chunkSize ?? CHUNK_SIZE;
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const noncePrefix = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(8)));
  const header = buildHeader(iterations, salt, noncePrefix, chunkSize);
  const key = await deriveKey(passphrase, salt, iterations);
  const chunkCount = Math.max(1, Math.ceil(file.size / chunkSize));

  const metaPlain = new TextEncoder().encode(JSON.stringify({ name: meta.name.slice(0, 200), type: meta.type.slice(0, 200), size: file.size }));
  const metaCipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivFor(noncePrefix, 0), additionalData: aad(header, false) }, key, metaPlain));
  const metaLength = new Uint8Array(new ArrayBuffer(4));
  new DataView(metaLength.buffer).setUint32(0, metaCipher.length, false);

  const parts: BlobPart[] = [header, metaLength, metaCipher];
  for (let i = 0; i < chunkCount; i += 1) {
    if (options.signal?.aborted) return { ok: false, error: 'Cancelled.' };
    const plain = await readSlice(file, i * chunkSize, Math.min(file.size, (i + 1) * chunkSize));
    const final = i === chunkCount - 1;
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivFor(noncePrefix, i + 1), additionalData: aad(header, final) }, key, plain);
    parts.push(cipher);
    options.onProgress?.(i + 1, chunkCount);
  }
  return { ok: true, value: new Blob(parts, { type: 'application/octet-stream' }) };
}

type ParsedHeader = { header: Uint8Array<ArrayBuffer>; iterations: number; salt: Uint8Array<ArrayBuffer>; noncePrefix: Uint8Array<ArrayBuffer>; chunkSize: number };

export function parseHeader(bytes: Uint8Array): CryptoResult<ParsedHeader> {
  if (bytes.length < HEADER_BYTES || !looksEncrypted(bytes)) return { ok: false, error: 'This is not a file encrypted with this tool.' };
  if (bytes[5] !== VERSION) return { ok: false, error: 'This file was made by a newer version of the tool.' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, HEADER_BYTES);
  const iterations = view.getUint32(6, false);
  const chunkSize = view.getUint32(34, false);
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) return { ok: false, error: 'Unsupported key settings in this file.' };
  if (chunkSize < 1024 || chunkSize > 16 * 1024 * 1024) return { ok: false, error: 'Unsupported chunk size in this file.' };
  const header = new Uint8Array(new ArrayBuffer(HEADER_BYTES));
  header.set(bytes.subarray(0, HEADER_BYTES));
  return { ok: true, value: { header, iterations, salt: header.slice(10, 26), noncePrefix: header.slice(26, 34), chunkSize } };
}

export async function decryptFile(
  file: Blob,
  passphrase: string,
  options: { onProgress?: Progress; signal?: AbortSignal } = {},
): Promise<CryptoResult<{ blob: Blob; meta: FileMeta }>> {
  if (!hasWebCrypto()) return { ok: false, error: 'Web Crypto is unavailable. Open OneApp over HTTPS.' };
  if (!passphrase) return { ok: false, error: 'Enter the passphrase used to encrypt this file.' };
  const head = await readSlice(file, 0, HEADER_BYTES + 4);
  const parsed = parseHeader(head);
  if (!parsed.ok) return parsed;
  const { header, iterations, salt, noncePrefix, chunkSize } = parsed.value;
  if (head.length < HEADER_BYTES + 4) return { ok: false, error: 'The file is damaged or incomplete.' };
  const metaLength = new DataView(head.buffer, HEADER_BYTES, 4).getUint32(0, false);
  if (metaLength < TAG_BYTES || metaLength > MAX_META_BYTES) return { ok: false, error: 'The file is damaged or incomplete.' };
  const dataStart = HEADER_BYTES + 4 + metaLength;
  const dataBytes = file.size - dataStart;
  const record = chunkSize + TAG_BYTES;
  if (dataBytes < TAG_BYTES) return { ok: false, error: 'The file is damaged or incomplete.' };
  const chunkCount = Math.ceil(dataBytes / record);
  const key = await deriveKey(passphrase, salt, iterations);

  let meta: FileMeta;
  try {
    const metaCipher = await readSlice(file, HEADER_BYTES + 4, dataStart);
    const metaPlain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivFor(noncePrefix, 0), additionalData: aad(header, false) }, key, metaCipher);
    const raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(metaPlain)) as Record<string, unknown>;
    meta = {
      name: safeFileName(raw.name) ?? 'decrypted',
      type: typeof raw.type === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(raw.type) ? raw.type : 'application/octet-stream',
      size: typeof raw.size === 'number' && Number.isSafeInteger(raw.size) ? raw.size : -1,
    };
  } catch {
    return { ok: false, error: 'Wrong passphrase, or the file is damaged.' };
  }

  const parts: BlobPart[] = [];
  let total = 0;
  for (let i = 0; i < chunkCount; i += 1) {
    if (options.signal?.aborted) return { ok: false, error: 'Cancelled.' };
    const start = dataStart + i * record;
    const cipher = await readSlice(file, start, Math.min(file.size, start + record));
    const final = i === chunkCount - 1;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivFor(noncePrefix, i + 1), additionalData: aad(header, final) }, key, cipher);
      total += plain.byteLength;
      parts.push(plain);
    } catch {
      return { ok: false, error: final && i > 0 ? 'The file is incomplete or has been changed.' : 'The file is damaged or has been changed.' };
    }
    options.onProgress?.(i + 1, chunkCount);
  }
  if (meta.size >= 0 && meta.size !== total) return { ok: false, error: 'The file is incomplete or has been changed.' };
  return { ok: true, value: { blob: new Blob(parts, { type: meta.type }), meta } };
}
