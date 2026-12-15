import { describe, expect, it } from 'vitest';
import { claimTimeSummary, decodeJwt, formatJwtTime, verifyJwtHmac } from './logic';

function b64url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const header = b64url({ alg: 'HS256', typ: 'JWT' });
const payload = b64url({ sub: '123', name: 'Ada', iat: 1700000000, exp: 1700003600 });
const unsigned = `${header}.${payload}`;

async function sign(secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(unsigned)));
  let binary = '';
  for (const byte of sig) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('JWT decoder', () => {
  it('decodes header, payload and signature', () => {
    const result = decodeJwt(`${unsigned}.sig`);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.jwt.algorithm).toBe('HS256');
    expect(result.jwt.payload).toMatchObject({ sub: '123', name: 'Ada' });
    expect(result.jwt.signature).toBe('sig');
  });

  it('reports malformed tokens', () => {
    expect(decodeJwt('a.b').ok).toBe(false);
    expect(decodeJwt('not-base64.also-not.payload').ok).toBe(false);
    expect(decodeJwt(`${b64url([1, 2])}.${payload}.x`).ok).toBe(false);
  });

  it('verifies HS256 signatures', async () => {
    const token = `${unsigned}.${await sign('secret')}`;
    expect(await verifyJwtHmac(token, 'secret')).toEqual({ ok: true, valid: true });
    expect(await verifyJwtHmac(token, 'wrong')).toEqual({ ok: true, valid: false });
    expect(await verifyJwtHmac(`${unsigned}.bad`, 'secret')).toEqual({ ok: true, valid: false });
    expect(await verifyJwtHmac(`${unsigned}.!!!`, 'secret')).toEqual({ ok: true, valid: false });
    expect(await verifyJwtHmac(`${unsigned}.A`, 'secret')).toEqual({ ok: true, valid: false });
    expect((await verifyJwtHmac(token, '')).ok).toBe(false);
  });

  it('handles out-of-range time claims without throwing', () => {
    const huge = `${header}.${b64url({ exp: 1e20 })}.sig`;
    const decoded = decodeJwt(huge);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.jwt.payload.exp).toBe(1e20);
    expect(claimTimeSummary(decoded.jwt.payload)).toEqual([{ claim: 'exp', value: '—' }]);
    expect(formatJwtTime(1e20)).toBe('—');
    expect(formatJwtTime(-1e20)).toBe('—');
    expect(formatJwtTime(1e309)).toBe('—');
  });

  it('refuses unsupported algorithms and formats claim times', async () => {
    const rs = `${b64url({ alg: 'RS256' })}.${payload}.sig`;
    const result = await verifyJwtHmac(rs, 'secret');
    expect(result.ok).toBe(false);
    expect(formatJwtTime(1700000000)).toBe('2023-11-14T22:13:20.000Z');
    expect(formatJwtTime('x')).toBe('—');
    const summary = claimTimeSummary({ iat: 1700000000, exp: 1700003600, sub: 'x' });
    expect(summary.map((item) => item.claim)).toEqual(['iat', 'exp']);
  });
});
