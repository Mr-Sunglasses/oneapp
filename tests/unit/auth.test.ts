import { describe, expect, it } from 'vitest';
import { createHmac, randomBytes, scryptSync } from 'node:crypto';
import {
  authRequired,
  createSessionToken,
  isAuthenticated,
  readCookie,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyConfiguredPassword,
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

function signRawPayload(payload: Record<string, unknown>, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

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

describe('configured password verification', () => {
  it('prefers the hash and falls back to plaintext with a minimum length', async () => {
    const hash = makeHash('hash-password');
    expect(await verifyConfiguredPassword('hash-password', { authPasswordHash: hash, authPassword: '' })).toBe(true);
    expect(await verifyConfiguredPassword('hash-password', { authPasswordHash: hash, authPassword: 'plain-password' })).toBe(true);
    expect(await verifyConfiguredPassword('plain-password', { authPasswordHash: hash, authPassword: 'plain-password' })).toBe(false);

    expect(await verifyConfiguredPassword('plain-password', { authPasswordHash: '', authPassword: 'plain-password' })).toBe(true);
    expect(await verifyConfiguredPassword('wrong-password', { authPasswordHash: '', authPassword: 'plain-password' })).toBe(false);
    expect(await verifyConfiguredPassword('short', { authPasswordHash: '', authPassword: 'short' })).toBe(false);
    expect(await verifyConfiguredPassword('anything', { authPasswordHash: '', authPassword: '' })).toBe(false);

    // Picks up changes to the configured plaintext password.
    expect(await verifyConfiguredPassword('changed-password', { authPasswordHash: '', authPassword: 'changed-password' })).toBe(true);
    expect(await verifyConfiguredPassword('plain-password', { authPasswordHash: '', authPassword: 'changed-password' })).toBe(false);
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

  it('rejects tokens issued with a different session version', async () => {
    const tokenV2 = await createSessionToken(SECRET, 60, '2');
    expect(await verifySessionToken(tokenV2, SECRET, '2')).toBe(true);
    expect(await verifySessionToken(tokenV2, SECRET)).toBe(false);
    expect(await verifySessionToken(tokenV2, SECRET, '3')).toBe(false);

    const tokenV1 = await createSessionToken(SECRET, 60);
    expect(await verifySessionToken(tokenV1, SECRET)).toBe(true);
    expect(await verifySessionToken(tokenV1, SECRET, '2')).toBe(false);
  });

  it('keeps legacy tokens without a session version valid for the default version only', async () => {
    const legacy = signRawPayload(
      { sub: 'owner', exp: Math.floor(Date.now() / 1000) + 60, v: 1 },
      SECRET,
    );
    expect(await verifySessionToken(legacy, SECRET)).toBe(true);
    expect(await verifySessionToken(legacy, SECRET, '1')).toBe(true);
    expect(await verifySessionToken(legacy, SECRET, '2')).toBe(false);

    const malformedVersion = signRawPayload(
      { sub: 'owner', exp: Math.floor(Date.now() / 1000) + 60, v: 1, sv: null },
      SECRET,
    );
    expect(await verifySessionToken(malformedVersion, SECRET)).toBe(false);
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

  it('sets cookie options with the configured base path and TTL', () => {
    expect(sessionCookieOptions(true)).toMatchObject({ secure: true, httpOnly: true, path: '/' });
    expect(sessionCookieOptions(false, '/oneapp')).toMatchObject({ secure: false, path: '/oneapp' });
    expect(sessionCookieOptions(false, '')).toMatchObject({ path: '/' });
    expect(sessionCookieOptions(true, '/', 7200)).toMatchObject({ maxAge: 7200 });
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

    const tokenV2 = await createSessionToken(SECRET, 60, '2');
    expect(
      await isAuthenticated(
        { ...base, authMode: 'password', sessionVersion: '2' },
        new Headers({ cookie: `${SESSION_COOKIE}=${tokenV2}` }),
      ),
    ).toBe(true);
    expect(
      await isAuthenticated(
        { ...base, authMode: 'password', sessionVersion: '1' },
        new Headers({ cookie: `${SESSION_COOKIE}=${tokenV2}` }),
      ),
    ).toBe(false);
  });
});
