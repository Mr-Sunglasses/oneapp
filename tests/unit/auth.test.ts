import { describe, expect, it } from 'vitest';
import { randomBytes, scryptSync } from 'node:crypto';
import {
  authRequired,
  createSessionToken,
  isAuthenticated,
  readCookie,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyPassword,
  verifySessionToken,
} from '@/lib/server/auth';

function makeHash(password: string): string {
  const salt = randomBytes(16);
  const N = 16384;
  const r = 8;
  const p = 1;
  const hash = scryptSync(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

const SECRET = 'test-session-secret-that-is-long-enough';

describe('password verification', () => {
  it('accepts the right password and rejects wrong or malformed hashes', async () => {
    const stored = makeHash('correct horse battery staple');
    expect(await verifyPassword('correct horse battery staple', stored)).toBe(true);
    expect(await verifyPassword('wrong', stored)).toBe(false);
    expect(await verifyPassword('anything', 'not-a-hash')).toBe(false);
    expect(await verifyPassword('anything', 'scrypt$x$8$1$aa$bb')).toBe(false);
    expect(await verifyPassword('anything', 'scrypt$16384$8$1$c2FsdA==$')).toBe(false);
    expect(await verifyPassword('anything', '')).toBe(false);
  });
});

describe('session cookies', () => {
  it('creates and verifies a signed token', async () => {
    const token = await createSessionToken(SECRET, 60);
    expect(await verifySessionToken(token, SECRET)).toBe(true);
    expect(await verifySessionToken(token, 'another-secret-that-is-long-enough')).toBe(false);
    expect(await verifySessionToken(`${token}x`, SECRET)).toBe(false);
    expect(await verifySessionToken(`${token}.extra`, SECRET)).toBe(false);
    expect(await verifySessionToken(undefined, SECRET)).toBe(false);
    expect(await verifySessionToken(token, '')).toBe(false);
  });

  it('rejects malformed tokens with a wrong number of segments', async () => {
    const token = await createSessionToken(SECRET, 60);
    const [payload, signature] = token.split('.');
    expect(await verifySessionToken('', SECRET)).toBe(false);
    expect(await verifySessionToken('onlyone', SECRET)).toBe(false);
    expect(await verifySessionToken('a.b.c', SECRET)).toBe(false);
    expect(await verifySessionToken(`${payload}.${signature}.extra`, SECRET)).toBe(false);
    expect(await verifySessionToken('!!!.???', SECRET)).toBe(false);
    expect(await verifySessionToken('.', SECRET)).toBe(false);
  });

  it('rejects expired and tampered payloads', async () => {
    const expired = await createSessionToken(SECRET, -10);
    expect(await verifySessionToken(expired, SECRET)).toBe(false);
    const token = await createSessionToken(SECRET, 60);
    const [payload, signature] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ sub: 'owner', exp: 9999999999, v: 1 })).toString('base64url')}.${signature}`;
    expect(payload).not.toBeUndefined();
    expect(await verifySessionToken(forged, SECRET)).toBe(false);
  });

  it('requires a secret to create a token', async () => {
    await expect(createSessionToken('')).rejects.toThrow('SESSION_SECRET');
  });

  it('reads cookies safely', () => {
    expect(readCookie('a=1; oneapp_session=abc.def; b=2', SESSION_COOKIE)).toBe('abc.def');
    expect(readCookie('other=1', SESSION_COOKIE)).toBeUndefined();
    expect(readCookie(null, SESSION_COOKIE)).toBeUndefined();
    expect(readCookie('novalue; oneapp_session=', SESSION_COOKIE)).toBe('');
  });

  it('does not throw on malformed percent-encoding in cookies', () => {
    expect(() => readCookie('oneapp_session=%E0%A4%A', SESSION_COOKIE)).not.toThrow();
    expect(readCookie('oneapp_session=%E0%A4%A', SESSION_COOKIE)).toBe('%E0%A4%A');
    expect(readCookie('oneapp_session=%zz; x=1', SESSION_COOKIE)).toBe('%zz');
    expect(readCookie('oneapp_session=hello%20world', SESSION_COOKIE)).toBe('hello world');
  });

  it('sets cookie options with the configured base path', () => {
    expect(sessionCookieOptions(true)).toMatchObject({ secure: true, httpOnly: true, path: '/' });
    expect(sessionCookieOptions(false, '/oneapp')).toMatchObject({ secure: false, path: '/oneapp' });
    expect(sessionCookieOptions(false, '')).toMatchObject({ path: '/' });
  });
});

describe('authentication modes', () => {
  it('reports whether a scope needs a signed-in user', () => {
    expect(authRequired({ authMode: 'none', authScope: 'all' }, 'page')).toBe(false);
    expect(authRequired({ authMode: 'password', authScope: 'all' }, 'page')).toBe(true);
    expect(authRequired({ authMode: 'proxy', authScope: 'server-tools' }, 'page')).toBe(false);
    expect(authRequired({ authMode: 'proxy', authScope: 'server-tools' }, 'server-tool')).toBe(true);
  });

  it('handles none, proxy and password modes', async () => {
    const base = { authPasswordHash: '', sessionSecret: SECRET, proxyAuthHeader: 'Remote-User' };
    expect(await isAuthenticated({ ...base, authMode: 'none' }, new Headers())).toBe(true);
    expect(await isAuthenticated({ ...base, authMode: 'proxy' }, new Headers({ 'Remote-User': 'anton' }))).toBe(true);
    expect(await isAuthenticated({ ...base, authMode: 'proxy' }, new Headers())).toBe(false);

    const token = await createSessionToken(SECRET, 60);
    expect(await isAuthenticated({ ...base, authMode: 'password' }, new Headers({ cookie: `${SESSION_COOKIE}=${token}` }))).toBe(true);
    expect(await isAuthenticated({ ...base, authMode: 'password' }, new Headers({ cookie: `${SESSION_COOKIE}=nope` }))).toBe(false);
    expect(
      await isAuthenticated(
        { ...base, authMode: 'password' },
        new Headers({ cookie: `${SESSION_COOKIE}=%E0%A4%A` }),
      ),
    ).toBe(false);
    expect(await isAuthenticated({ ...base, authMode: 'password', sessionSecret: '' }, new Headers({ cookie: `${SESSION_COOKIE}=${token}` }))).toBe(false);
  });
});
