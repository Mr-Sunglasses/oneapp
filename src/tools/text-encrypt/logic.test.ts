import { describe, expect, it, vi } from 'vitest';
import { decryptText, encryptText } from './logic';

const FAST_ITERATIONS = 20_000;

describe('AES-GCM text encryption', () => {
  it('round-trips unicode text with the default 600,000 iterations', async () => {
    const encrypted = await encryptText('Secret message 🚀 café', 'correct horse battery');
    expect(encrypted.ok).toBe(true);
    if (!encrypted.ok) return;
    expect(encrypted.output.startsWith('oneapp-aesgcm-v1.600000.')).toBe(true);
    const decrypted = await decryptText(encrypted.output, 'correct horse battery');
    expect(decrypted).toEqual({ ok: true, output: 'Secret message 🚀 café' });
  });

  it('decrypts legacy payloads encrypted with 150,000 iterations', async () => {
    const encrypted = await encryptText('legacy secret', 'correct horse battery', 150_000);
    if (!encrypted.ok) throw new Error('encrypt failed');
    expect(encrypted.output.startsWith('oneapp-aesgcm-v1.150000.')).toBe(true);
    expect(await decryptText(encrypted.output, 'correct horse battery')).toEqual({ ok: true, output: 'legacy secret' });
  });

  it('uses a fresh salt and IV for every encryption', async () => {
    const first = await encryptText('same', 'passphrase123', FAST_ITERATIONS);
    const second = await encryptText('same', 'passphrase123', FAST_ITERATIONS);
    if (!first.ok || !second.ok) throw new Error('encrypt failed');
    expect(first.output).not.toBe(second.output);
  });

  it('fails with the wrong passphrase or tampered payload', async () => {
    const encrypted = await encryptText('secret', 'passphrase123', FAST_ITERATIONS);
    if (!encrypted.ok) throw new Error('encrypt failed');
    expect((await decryptText(encrypted.output, 'wrongpassphrase')).ok).toBe(false);
    const parts = encrypted.output.split('.');
    const unchangedCipher = parts[4]!;
    parts[4] = `${unchangedCipher[0] === 'A' ? 'B' : 'A'}${unchangedCipher.slice(1)}`;
    expect((await decryptText(parts.join('.'), 'passphrase123')).ok).toBe(false);
    expect((await decryptText('garbage', 'passphrase123')).ok).toBe(false);
  });

  it('validates inputs', async () => {
    expect((await encryptText('', 'passphrase123')).ok).toBe(false);
    expect((await encryptText('x', 'short')).ok).toBe(false);
    expect((await decryptText('oneapp-aesgcm-v1.x.y.z.w', 'passphrase123')).ok).toBe(false);
  });

  it('reports unavailable Web Crypto without blaming the payload', async () => {
    const encrypted = await encryptText('secret', 'passphrase123', FAST_ITERATIONS);
    if (!encrypted.ok) throw new Error('encrypt failed');
    vi.stubGlobal('crypto', undefined);
    try {
      expect(await encryptText('secret', 'passphrase123', FAST_ITERATIONS)).toEqual({
        ok: false,
        error: 'Web Crypto is unavailable. Open OneApp over HTTPS.',
      });
      expect(await decryptText(encrypted.output, 'passphrase123')).toEqual({
        ok: false,
        error: 'Web Crypto is unavailable. Open OneApp over HTTPS.',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
