import { describe, expect, it } from 'vitest';
import {
  HEADER_BYTES,
  MIN_ITERATIONS,
  decryptFile,
  decryptedFallbackName,
  encryptFile,
  encryptedName,
  looksEncrypted,
  parseHeader,
  passphraseProblem,
  safeFileName,
  validateFileSize,
} from './logic';

const FAST = { iterations: MIN_ITERATIONS, chunkSize: 1024 };
const PASS = 'correct horse battery';

function bytes(length: number, seed = 7): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(length));
  for (let i = 0; i < length; i += 1) out[i] = (i * 31 + seed) & 0xff;
  return out;
}

async function roundTrip(length: number) {
  const plain = bytes(length);
  const enc = await encryptFile(new Blob([plain]), { name: 'photo.jpg', type: 'image/jpeg', size: length }, PASS, FAST);
  if (!enc.ok) throw new Error(enc.error);
  const dec = await decryptFile(enc.value, PASS);
  if (!dec.ok) throw new Error(dec.error);
  return { plain, enc: enc.value, dec: dec.value, out: new Uint8Array(await dec.value.blob.arrayBuffer()) };
}

describe('file encryption', () => {
  it('round-trips files of awkward sizes, keeping name and type', async () => {
    for (const length of [0, 1, 1023, 1024, 1025, 4096, 5000]) {
      const { plain, out, dec, enc } = await roundTrip(length);
      expect(out).toEqual(plain);
      expect(dec.meta).toEqual({ name: 'photo.jpg', type: 'image/jpeg', size: length });
      expect(dec.blob.type).toBe('image/jpeg');
      expect(looksEncrypted(new Uint8Array(await enc.slice(0, 5).arrayBuffer()))).toBe(true);
    }
  });

  it('never repeats ciphertext for the same input', async () => {
    const a = await encryptFile(new Blob([bytes(100)]), { name: 'a', type: '', size: 100 }, PASS, FAST);
    const b = await encryptFile(new Blob([bytes(100)]), { name: 'a', type: '', size: 100 }, PASS, FAST);
    if (!a.ok || !b.ok) throw new Error('encrypt failed');
    expect(new Uint8Array(await a.value.arrayBuffer())).not.toEqual(new Uint8Array(await b.value.arrayBuffer()));
  });

  it('rejects a wrong passphrase', async () => {
    const { enc } = await roundTrip(10);
    expect(await decryptFile(enc, 'wrong passphrase')).toEqual({ ok: false, error: 'Wrong passphrase, or the file is damaged.' });
  });

  it('detects a flipped bit in the data', async () => {
    const { enc } = await roundTrip(3000);
    const data = new Uint8Array(await enc.arrayBuffer());
    data[data.length - 100]! ^= 1;
    expect((await decryptFile(new Blob([data]), PASS)).ok).toBe(false);
  });

  it('detects truncation at a record boundary', async () => {
    const { enc } = await roundTrip(3000);
    // Drop the final record (3000 = 1024 + 1024 + 952 bytes → last record is 952 + 16).
    const truncated = enc.slice(0, enc.size - (952 + 16));
    const result = await decryptFile(truncated, PASS);
    expect(result).toMatchObject({ ok: false });
  });

  it('detects swapped records', async () => {
    const { enc } = await roundTrip(2048);
    const data = new Uint8Array(await enc.arrayBuffer());
    const recordStart = data.length - 2 * (1024 + 16);
    const first = data.slice(recordStart, recordStart + 1040);
    const second = data.slice(recordStart + 1040);
    data.set(second, recordStart);
    data.set(first, recordStart + 1040);
    expect((await decryptFile(new Blob([data]), PASS)).ok).toBe(false);
  });

  it('rejects files that are not ours or have tampered headers', async () => {
    expect(await decryptFile(new Blob([bytes(100)]), PASS)).toMatchObject({ ok: false, error: expect.stringContaining('not a file encrypted') });
    const { enc } = await roundTrip(10);
    const data = new Uint8Array(await enc.arrayBuffer());
    data[5] = 9;
    expect(await decryptFile(new Blob([data]), PASS)).toMatchObject({ ok: false, error: expect.stringContaining('newer version') });
    const header = new Uint8Array(await enc.slice(0, HEADER_BYTES).arrayBuffer());
    new DataView(header.buffer).setUint32(6, 10, false);
    expect(parseHeader(header).ok).toBe(false);
  });

  it('validates passphrases and sizes', async () => {
    expect(passphraseProblem('short')).toMatch(/8 characters/);
    expect(passphraseProblem('long enough', 'different')).toMatch(/do not match/);
    expect(passphraseProblem('long enough', 'long enough')).toBeNull();
    expect(validateFileSize(600 * 1024 * 1024).ok).toBe(false);
    expect(validateFileSize(200 * 1024 * 1024)).toMatchObject({ ok: true, warning: expect.any(String) });
    expect((await encryptFile(new Blob(['x']), { name: 'x', type: '', size: 1 }, 'short', FAST)).ok).toBe(false);
  });

  it('keeps stored file names safe', () => {
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('C:\\Users\\me\\doc.pdf')).toBe('doc.pdf');
    expect(safeFileName('bad\u0000name.txt')).toBe('badname.txt');
    expect(safeFileName('..')).toBeNull();
    expect(safeFileName(42)).toBeNull();
    expect(encryptedName('report.pdf')).toBe('report.pdf.oaenc');
    expect(decryptedFallbackName('report.pdf.oaenc')).toBe('report.pdf');
    expect(decryptedFallbackName('blob')).toBe('blob.decrypted');
  });
});
