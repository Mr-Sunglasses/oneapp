import 'server-only';
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { MIN_PASSWORD_LENGTH, type ServerConfig } from '@/lib/server/config';

export { safeNext, safeNextPath } from '@/lib/server/next-path';

export const SESSION_COOKIE = 'oneapp_session';
export const DEFAULT_SESSION_VERSION = '1';
const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

function normalizeSessionVersion(value: unknown): string {
  if (typeof value === 'string') return value.trim() || DEFAULT_SESSION_VERSION;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return DEFAULT_SESSION_VERSION;
}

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

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

function scryptAsync(password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

/** Verify the `scrypt$N$r$p$salt$hash` string produced by `pnpm hash-password`. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number.parseInt(parts[1] ?? '', 10);
  const r = Number.parseInt(parts[2] ?? '', 10);
  const p = Number.parseInt(parts[3] ?? '', 10);
  if (![N, r, p].every((n) => Number.isFinite(n) && n > 0)) return false;
  try {
    const saltRaw = parts[4] ?? '';
    const hashRaw = parts[5] ?? '';
    if (!saltRaw || !hashRaw) return false;
    const salt = Buffer.from(saltRaw, 'base64');
    const expected = Buffer.from(hashRaw, 'base64');
    if (expected.length === 0) return false;
    const actual = await scryptAsync(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: Math.max(64 * 1024 * 1024, 256 * N * r),
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

type DerivedPlaintextHash = { password: string; hash: string };
let derivedPlaintextHash: DerivedPlaintextHash | null = null;

/**
 * Derive a scrypt hash once per configured AUTH_PASSWORD value, then run the
 * normal verifyPassword/timingSafeEqual path. Caching the derived hash (keyed
 * by the env value) avoids touching scrypt per comparison while picking up
 * environment changes. The plaintext value itself is never compared.
 */
async function derivePasswordHash(password: string): Promise<string> {
  if (derivedPlaintextHash?.password === password) return derivedPlaintextHash.hash;
  const N = 16384;
  const r = 8;
  const p = 1;
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  const hash = `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${derived.toString('base64')}`;
  derivedPlaintextHash = { password, hash };
  return hash;
}

/** Verify against AUTH_PASSWORD_HASH (preferred) or plaintext AUTH_PASSWORD. */
export async function verifyConfiguredPassword(
  password: string,
  config: Pick<ServerConfig, 'authPasswordHash' | 'authPassword'>,
): Promise<boolean> {
  if (config.authPasswordHash) return verifyPassword(password, config.authPasswordHash);
  if (!config.authPassword || config.authPassword.length < MIN_PASSWORD_LENGTH) return false;
  return verifyPassword(password, await derivePasswordHash(config.authPassword));
}

export async function createSessionToken(
  secret: string,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS,
  sessionVersion = DEFAULT_SESSION_VERSION,
): Promise<string> {
  if (!secret) throw new Error('SESSION_SECRET is required in password mode');
  const payload = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        sub: 'owner',
        exp: Math.floor(Date.now() / 1000) + ttlSeconds,
        v: 1,
        sv: normalizeSessionVersion(sessionVersion),
      }),
    ),
  );
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  sessionVersion = DEFAULT_SESSION_VERSION,
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  if (!payload || !signature) return false;
  try {
    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      fromBase64Url(signature),
      new TextEncoder().encode(payload),
    );
    if (!valid) return false;
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as {
      exp?: number;
      v?: number;
      sv?: unknown;
    };
    const expectedVersion = normalizeSessionVersion(sessionVersion);
    // Tokens issued before SESSION_VERSION existed had no `sv` field and were
    // implicitly version "1", so they stay valid until the version is bumped.
    const tokenVersion =
      data.sv === undefined
        ? DEFAULT_SESSION_VERSION
        : typeof data.sv === 'string'
          ? data.sv
          : typeof data.sv === 'number' && Number.isFinite(data.sv)
            ? String(data.sv)
            : null;
    return (
      data.v === 1 &&
      tokenVersion === expectedVersion &&
      typeof data.exp === 'number' &&
      data.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

export function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const pair of cookieHeader.split(';')) {
    const index = pair.indexOf('=');
    if (index === -1) continue;
    if (pair.slice(0, index).trim() === name) {
      const raw = pair.slice(index + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return undefined;
}

export async function isAuthenticated(
  config: Pick<ServerConfig, 'authMode' | 'authPasswordHash' | 'sessionSecret' | 'proxyAuthHeader'> & {
    sessionVersion?: string;
  },
  headers: Headers,
): Promise<boolean> {
  if (config.authMode === 'none') return true;
  if (config.authMode === 'proxy') {
    const user = headers.get(config.proxyAuthHeader);
    return Boolean(user && user.trim());
  }
  if (config.authMode === 'password') {
    if (!config.sessionSecret) return false;
    const token = readCookie(headers.get('cookie'), SESSION_COOKIE);
    return verifySessionToken(token, config.sessionSecret, config.sessionVersion);
  }
  return false;
}

/** Whether a page/API in this scope needs a signed-in user. */
export function authRequired(
  config: Pick<ServerConfig, 'authMode' | 'authScope'>,
  scope: 'page' | 'server-tool',
): boolean {
  if (config.authMode === 'none') return false;
  return config.authScope === 'all' || scope === 'server-tool';
}

export function sessionCookieOptions(
  secure: boolean,
  path = '/',
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS,
) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure,
    path: path || '/',
    maxAge: ttlSeconds,
  };
}
