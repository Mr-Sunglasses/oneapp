import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import serverModule, {
  createShortLinkWithRetry,
  generateShortCode,
  shortenUrlSchema,
  type ShortenUrlResult,
} from './server';
import { createShortLink, readShortLink, resetServerStorageForTests } from '@/lib/server/server-storage';
import { GET as followShortLink } from '@/app/s/[code]/route';

const tempDirs: string[] = [];
const ENV_KEYS = ['DATA_DIR', 'ALLOW_ABUSE_TOOLS', 'DISABLED_TOOLS'] as const;
let savedEnv: Record<string, string | undefined> = {};

function tempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'oneapp-short-'));
  tempDirs.push(dir);
  return dir;
}

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  process.env.ALLOW_ABUSE_TOOLS = '1';
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetServerStorageForTests();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('url shortener code generation', () => {
  it('produces 7-character base62 codes', () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateShortCode()).toMatch(/^[A-Za-z0-9]{7}$/);
    }
  });

  it('rejects biased high bytes and draws more bytes when needed', () => {
    let calls = 0;
    const source = (size: number) => {
      calls += 1;
      // 62 * 4 = 248, so 248 and 255 must be rejected. 0 -> '0', 61 -> 'z'.
      return calls === 1 ? new Uint8Array(size).fill(248) : Uint8Array.from([0, 61, 1, 2, 3, 4, 5, 6]);
    };
    expect(generateShortCode(3, source)).toBe('0z1');
    expect(calls).toBe(2);
  });

  it('validates lengths', () => {
    expect(() => generateShortCode(0)).toThrow();
    expect(() => generateShortCode(65)).toThrow();
  });
});

describe('url shortener server handler', () => {
  it('validates the create schema', () => {
    expect(shortenUrlSchema.safeParse({ url: 'https://example.com', expiresInDays: 30 }).success).toBe(true);
    expect(shortenUrlSchema.safeParse({ url: 'https://example.com' }).success).toBe(true);
    expect(shortenUrlSchema.safeParse({ url: 'https://example.com', expiresInDays: 7 }).success).toBe(true);
    expect(shortenUrlSchema.safeParse({ url: 'https://example.com', expiresInDays: 90 }).success).toBe(true);
    expect(shortenUrlSchema.safeParse({ url: 'https://example.com', expiresInDays: 10 }).success).toBe(false);
    expect(shortenUrlSchema.safeParse({ url: 'ftp://example.com' }).success).toBe(false);
    expect(shortenUrlSchema.safeParse({ url: 'https://user:pass@example.com' }).success).toBe(false);
    expect(shortenUrlSchema.safeParse({ url: 'x'.repeat(2049) }).success).toBe(false);
    const parsed = shortenUrlSchema.safeParse({ url: 'https://example.com' });
    expect(parsed.success && parsed.data.expiresInDays).toBe(30);
  });

  it('creates a short link and stores the target', async () => {
    const dataDir = tempDataDir();
    const before = Date.now();
    const result = (await serverModule.create.handler(
      { url: 'https://example.com/long/path', expiresInDays: 7 },
      { config: { dataDir }, ip: 'unknown' } as never,
    )) as ShortenUrlResult;
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.code).toMatch(/^[A-Za-z0-9]{7}$/);
    expect(result.expiresAt).toBeGreaterThanOrEqual(before + 7 * 86_400_000);
    const stored = readShortLink(dataDir, result.code);
    expect(stored?.target).toBe('https://example.com/long/path');
    expect(stored?.hits).toBe(0);
  });

  it('retries after collisions and gives up after five attempts', async () => {
    const dataDir = tempDataDir();
    const existing = createShortLink(dataDir, {
      code: 'AAAAAAA',
      target: 'https://example.com/first',
      expiresAt: Date.now() + 60_000,
    });
    expect(existing.code).toBe('AAAAAAA');

    const sequence = ['AAAAAAA', 'AAAAAAA', 'BBBBBBB'];
    let index = 0;
    const ok = createShortLinkWithRetry(
      dataDir,
      { target: 'https://example.com/second', expiresAt: Date.now() + 60_000 },
      () => sequence[index++] ?? 'CCCCCCC',
    );
    expect(ok).toEqual({ ok: true, code: 'BBBBBBB', expiresAt: expect.any(Number) });
    expect(index).toBe(3);

    index = 0;
    const exhausted = createShortLinkWithRetry(
      dataDir,
      { target: 'https://example.com/third', expiresAt: Date.now() + 60_000 },
      () => 'AAAAAAA',
      5,
    );
    expect(exhausted.ok).toBe(false);
    if (!exhausted.ok) expect(exhausted.error).toContain('unique');
  });

  it('returns a safe failure when storage is unavailable', async () => {
    const { writeFileSync } = await import('node:fs');
    const blockingFile = join(tempDataDir(), 'blocker');
    writeFileSync(blockingFile, 'x');
    const result = (await serverModule.create.handler(
      { url: 'https://example.com/', expiresInDays: 30 },
      { config: { dataDir: blockingFile }, ip: 'unknown' } as never,
    )) as ShortenUrlResult;
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('unavailable');
  });
});

describe('short link redirect route', () => {
  function params(code: string) {
    return { params: Promise.resolve({ code }) };
  }

  it('redirects with no-store and increments hits', async () => {
    const dataDir = tempDataDir();
    process.env.DATA_DIR = dataDir;
    createShortLink(dataDir, {
      code: 'Ab12Cd3',
      target: 'https://example.com/target?a=1',
      expiresAt: Date.now() + 60_000,
    });

    const first = await followShortLink(new Request('http://app.test/s/Ab12Cd3'), params('Ab12Cd3'));
    expect(first.status).toBe(302);
    expect(first.headers.get('location')).toBe('https://example.com/target?a=1');
    expect(first.headers.get('cache-control')).toBe('no-store');
    expect(readShortLink(dataDir, 'Ab12Cd3')?.hits).toBe(1);

    const second = await followShortLink(new Request('http://app.test/s/Ab12Cd3'), params('Ab12Cd3'));
    expect(second.status).toBe(302);
    expect(readShortLink(dataDir, 'Ab12Cd3')?.hits).toBe(2);
  });

  it('returns 404 for missing, malformed, expired and unsafe links', async () => {
    const dataDir = tempDataDir();
    process.env.DATA_DIR = dataDir;

    const malformed = await followShortLink(new Request('http://app.test/s/bad-code'), params('bad-code'));
    expect(malformed.status).toBe(404);
    expect(malformed.headers.get('cache-control')).toBe('no-store');
    expect(await malformed.text()).toBe('Short link not found');

    const missing = await followShortLink(new Request('http://app.test/s/ZZZZZZZ'), params('ZZZZZZZ'));
    expect(missing.status).toBe(404);

    createShortLink(dataDir, {
      code: 'Old1234',
      target: 'https://example.com/old',
      expiresAt: Date.now() - 1000,
    });
    const expired = await followShortLink(new Request('http://app.test/s/Old1234'), params('Old1234'));
    expect(expired.status).toBe(404);
    expect(readShortLink(dataDir, 'Old1234')).toBeNull();

    createShortLink(dataDir, {
      code: 'Bad1234',
      target: 'javascript:alert(1)',
      expiresAt: Date.now() + 60_000,
    });
    const unsafe = await followShortLink(new Request('http://app.test/s/Bad1234'), params('Bad1234'));
    expect(unsafe.status).toBe(404);
  });

  it('returns 404 when the URL shortener tool is disabled', async () => {
    const dataDir = tempDataDir();
    process.env.DATA_DIR = dataDir;
    createShortLink(dataDir, {
      code: 'Kill123',
      target: 'https://example.com/alive',
      expiresAt: Date.now() + 60_000,
    });

    process.env.DISABLED_TOOLS = 'url-shortener';
    const disabled = await followShortLink(new Request('http://app.test/s/Kill123'), params('Kill123'));
    expect(disabled.status).toBe(404);
    expect(await disabled.text()).toBe('Short link not found');

    process.env.DISABLED_TOOLS = '';
    process.env.ALLOW_ABUSE_TOOLS = '';
    const abuseOff = await followShortLink(new Request('http://app.test/s/Kill123'), params('Kill123'));
    expect(abuseOff.status).toBe(404);
    expect(readShortLink(dataDir, 'Kill123')?.hits).toBe(0);
  });
});
