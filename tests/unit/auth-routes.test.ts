import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes, scryptSync } from 'node:crypto';
import { POST as loginPOST } from '@/app/api/auth/login/route';
import { POST as logoutPOST } from '@/app/api/auth/logout/route';
import { POST as toolPOST } from '@/app/api/tools/[slug]/[action]/route';
import { getLoginRateLimiter } from '@/lib/server/rate-limit';

const ENV_KEYS = [
  'AUTH_MODE',
  'AUTH_SCOPE',
  'AUTH_PASSWORD_HASH',
  'AUTH_PASSWORD',
  'SESSION_SECRET',
  'SESSION_TTL_HOURS',
  'SESSION_VERSION',
  'BASE_PATH',
  'RATE_LIMIT_PER_MIN',
  'CLIENT_IP_HEADER',
  'TRUST_PROXY_HOPS',
  'CONFIG_FILE',
] as const;

let savedEnv: Record<string, string | undefined> = {};

function makeHash(password: string): string {
  const salt = randomBytes(16);
  const N = 16384;
  const r = 8;
  const p = 1;
  const hash = scryptSync(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

const PASSWORD = 'correct horse battery staple';

function jsonRequest(url: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  process.env.AUTH_MODE = 'password';
  process.env.AUTH_PASSWORD_HASH = makeHash(PASSWORD);
  process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough';
  process.env.BASE_PATH = '/oneapp/';
  process.env.RATE_LIMIT_PER_MIN = '1000';
  process.env.TRUST_PROXY_HOPS = '1';
  getLoginRateLimiter().reset();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('login route', () => {
  const url = 'http://app.test/oneapp/api/auth/login';

  it('signs in with a valid password and sets a secure base-path cookie', async () => {
    const response = await loginPOST(
      jsonRequest(url, { password: PASSWORD }, { origin: 'https://app.test', 'x-forwarded-proto': 'https' }),
    );
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('oneapp_session=');
    expect(cookie).toContain('Path=/oneapp');
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it('uses the request URL protocol for the Secure flag', async () => {
    const response = await loginPOST(
      jsonRequest('https://app.test/oneapp/api/auth/login', { password: PASSWORD }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie') ?? '').toMatch(/Secure/i);
  });

  it('applies SESSION_TTL_HOURS to both the cookie and token expiry', async () => {
    process.env.SESSION_TTL_HOURS = '2';
    const before = Math.floor(Date.now() / 1000);
    const response = await loginPOST(jsonRequest(url, { password: PASSWORD }));
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/Max-Age=7200/i);
    const token = /oneapp_session=([^;]+)/.exec(cookie)?.[1] ?? '';
    const payload = JSON.parse(Buffer.from(token.split('.')[0] ?? '', 'base64url').toString('utf8')) as {
      exp?: number;
    };
    expect(payload.exp).toBeGreaterThanOrEqual(before + 7200);
    expect(payload.exp).toBeLessThanOrEqual(before + 7200 + 5);
  });

  it('rejects existing sessions when SESSION_VERSION changes', async () => {
    const toolUrl = 'http://app.test/oneapp/api/tools/dns-lookup/lookup';
    const login = await loginPOST(jsonRequest(url, { password: PASSWORD }));
    const token = /oneapp_session=([^;]+)/.exec(login.headers.get('set-cookie') ?? '')?.[1] ?? '';
    const cookie = `oneapp_session=${token}`;

    const before = await toolPOST(
      jsonRequest(toolUrl, { name: '' }, { cookie }),
      { params: Promise.resolve({ slug: 'dns-lookup', action: 'lookup' }) },
    );
    expect(before.status).toBe(400);

    process.env.SESSION_VERSION = '2';
    const after = await toolPOST(
      jsonRequest(toolUrl, { name: '' }, { cookie }),
      { params: Promise.resolve({ slug: 'dns-lookup', action: 'lookup' }) },
    );
    expect(after.status).toBe(401);
  });

  it('signs in with plaintext AUTH_PASSWORD when no hash is configured', async () => {
    delete process.env.AUTH_PASSWORD_HASH;
    process.env.AUTH_PASSWORD = 'correct-horse-battery';
    const ok = await loginPOST(jsonRequest(url, { password: 'correct-horse-battery' }));
    expect(ok.status).toBe(200);

    const wrong = await loginPOST(jsonRequest(url, { password: 'correct-horse-battery-wrong' }));
    expect(wrong.status).toBe(401);

    process.env.AUTH_PASSWORD = 'new-password-value';
    const old = await loginPOST(jsonRequest(url, { password: 'correct-horse-battery' }));
    expect(old.status).toBe(401);
    const fresh = await loginPOST(jsonRequest(url, { password: 'new-password-value' }));
    expect(fresh.status).toBe(200);
  });

  it('refuses login with 503 when AUTH_PASSWORD is too short or credentials are missing', async () => {
    delete process.env.AUTH_PASSWORD_HASH;
    process.env.AUTH_PASSWORD = 'short';
    const short = await loginPOST(jsonRequest(url, { password: 'short' }));
    expect(short.status).toBe(503);
    expect(((await short.json()) as { error: string }).error).toContain('at least 8 characters');

    delete process.env.AUTH_PASSWORD;
    const missing = await loginPOST(jsonRequest(url, { password: 'whatever' }));
    expect(missing.status).toBe(503);
  });

  it('prefers AUTH_PASSWORD_HASH when both AUTH_PASSWORD_HASH and AUTH_PASSWORD are set', async () => {
    process.env.AUTH_PASSWORD_HASH = makeHash(PASSWORD);
    process.env.AUTH_PASSWORD = 'plain-password-value';
    const plain = await loginPOST(jsonRequest(url, { password: 'plain-password-value' }));
    expect(plain.status).toBe(401);
    const hashed = await loginPOST(jsonRequest(url, { password: PASSWORD }));
    expect(hashed.status).toBe(200);
  });

  it('uses CLIENT_IP_HEADER for separate login rate-limit buckets', async () => {
    process.env.CLIENT_IP_HEADER = 'cf-connecting-ip';
    process.env.TRUST_PROXY_HOPS = '0';
    const ip = '203.0.113.50';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await loginPOST(
        jsonRequest(url, { password: 'wrong' }, { 'cf-connecting-ip': ip, 'x-forwarded-for': '198.51.100.1' }),
      );
      expect(response.status).toBe(401);
    }
    const blocked = await loginPOST(
      jsonRequest(url, { password: PASSWORD }, { 'cf-connecting-ip': ip }),
    );
    expect(blocked.status).toBe(429);
    const other = await loginPOST(
      jsonRequest(url, { password: PASSWORD }, { 'cf-connecting-ip': '203.0.113.51' }),
    );
    expect(other.status).toBe(200);
  });

  it('rejects wrong passwords', async () => {
    const response = await loginPOST(jsonRequest(url, { password: 'wrong' }));
    expect(response.status).toBe(401);
  });

  it('rejects cross-site requests', async () => {
    const response = await loginPOST(
      jsonRequest(url, { password: PASSWORD }, { origin: 'https://evil.test' }),
    );
    expect(response.status).toBe(403);
    const secFetch = await loginPOST(
      jsonRequest(url, { password: PASSWORD }, { 'sec-fetch-site': 'cross-site' }),
    );
    expect(secFetch.status).toBe(403);
  });

  it('requires JSON content type and caps the body size', async () => {
    const noType = await loginPOST(
      new Request(url, { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }),
    );
    expect(noType.status).toBe(415);

    const tooLarge = await loginPOST(
      jsonRequest(url, { password: 'x'.repeat(5000) }),
    );
    expect(tooLarge.status).toBe(413);
  });

  it('rejects malformed JSON and invalid input', async () => {
    const malformed = await loginPOST(
      new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{not json',
      }),
    );
    expect(malformed.status).toBe(400);

    const missing = await loginPOST(jsonRequest(url, { password: '' }));
    expect(missing.status).toBe(400);
  });

  it('limits login attempts to 10 per minute per IP', async () => {
    const ip = '203.0.113.5';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await loginPOST(
        jsonRequest(url, { password: 'wrong' }, { 'x-forwarded-for': ip }),
      );
      expect(response.status).toBe(401);
    }
    const blocked = await loginPOST(
      jsonRequest(url, { password: PASSWORD }, { 'x-forwarded-for': ip }),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
    expect((await blocked.json()) as { error: string }).toEqual({
      error: 'Too many attempts. Try again shortly.',
    });

    const otherIp = await loginPOST(
      jsonRequest(url, { password: 'wrong' }, { 'x-forwarded-for': '203.0.113.6' }),
    );
    expect(otherIp.status).toBe(401);
  });
});

describe('logout route', () => {
  const url = 'http://app.test/oneapp/api/auth/logout';

  it('rejects cross-site POSTs with 403', async () => {
    const response = await logoutPOST(
      new Request(url, { method: 'POST', headers: { origin: 'https://evil.test' } }),
    );
    expect(response.status).toBe(403);
  });

  it('clears the cookie for same-origin POST without a JSON content type', async () => {
    const response = await logoutPOST(new Request(url, { method: 'POST' }));
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('oneapp_session=');
    expect(cookie).toContain('Path=/oneapp');
    expect(cookie).toMatch(/Max-Age=0/i);

    const withOrigin = await logoutPOST(
      new Request(url, { method: 'POST', headers: { origin: 'http://app.test' } }),
    );
    expect(withOrigin.status).toBe(200);
  });
});

describe('server tool route hardening', () => {
  const toolUrl = 'http://app.test/oneapp/api/tools/dns-lookup/lookup';

  beforeEach(() => {
    process.env.AUTH_MODE = 'none';
  });

  it('returns 404 for inherited tool/action names', async () => {
    const inheritedAction = await toolPOST(jsonRequest(toolUrl, {}), {
      params: Promise.resolve({ slug: 'dns-lookup', action: 'constructor' }),
    });
    expect(inheritedAction.status).toBe(404);

    const inheritedSlug = await toolPOST(jsonRequest(toolUrl, {}), {
      params: Promise.resolve({ slug: 'constructor', action: 'lookup' }),
    });
    expect(inheritedSlug.status).toBe(404);
  });

  it('enforces same-origin and JSON content type', async () => {
    const crossSite = await toolPOST(
      jsonRequest(toolUrl, { name: 'example.com' }, { origin: 'https://evil.test' }),
      { params: Promise.resolve({ slug: 'dns-lookup', action: 'lookup' }) },
    );
    expect(crossSite.status).toBe(403);

    const wrongType = await toolPOST(
      new Request(toolUrl, {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({ name: 'example.com' }),
      }),
      { params: Promise.resolve({ slug: 'dns-lookup', action: 'lookup' }) },
    );
    expect(wrongType.status).toBe(415);
  });

  it('returns a validation error before running the handler', async () => {
    const response = await toolPOST(jsonRequest(toolUrl, { name: '' }), {
      params: Promise.resolve({ slug: 'dns-lookup', action: 'lookup' }),
    });
    expect(response.status).toBe(400);
  });
});
