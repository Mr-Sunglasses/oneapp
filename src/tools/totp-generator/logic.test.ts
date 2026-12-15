import { describe, expect, it } from 'vitest';
import { generateTotp, isValidBase32, normalizeBase32 } from './logic';

// RFC 6238 test secret: ASCII "12345678901234567890" in Base32.
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('TOTP generator', () => {
  it('normalises and validates Base32 secrets', () => {
    expect(normalizeBase32('gezd gnbv-gy3t')).toBe('GEZDGNBVGY3T');
    expect(isValidBase32(SECRET)).toBe(true);
    expect(isValidBase32('short')).toBe(false);
    expect(isValidBase32('INVALID0189')).toBe(false);
  });

  it('matches RFC 6238 SHA-1 vectors', () => {
    const eight = generateTotp({ secret: SECRET, digits: 8, period: 30, algorithm: 'SHA1' }, 59_000);
    expect(eight).toMatchObject({ ok: true, code: '94287082', remaining: 1 });
    const six = generateTotp({ secret: SECRET, digits: 6, period: 30, algorithm: 'SHA1' }, 59_000);
    expect(six).toMatchObject({ ok: true, code: '287082' });
  });

  it('matches SHA-256 and SHA-512 vectors', () => {
    const sha256 = generateTotp({ secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA', digits: 8, period: 30, algorithm: 'SHA256' }, 59_000);
    expect(sha256.ok && sha256.code).toBe('46119246');
    const sha512 = generateTotp({ secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNA', digits: 8, period: 30, algorithm: 'SHA512' }, 59_000);
    expect(sha512.ok && sha512.code).toBe('90693936');
  });

  it('rejects invalid options', () => {
    expect(generateTotp({ secret: SECRET, digits: 5, period: 30, algorithm: 'SHA1' }).ok).toBe(false);
    expect(generateTotp({ secret: SECRET, digits: 6, period: 5, algorithm: 'SHA1' }).ok).toBe(false);
    expect(generateTotp({ secret: 'nope', digits: 6, period: 30, algorithm: 'SHA1' }).ok).toBe(false);
  });
});
