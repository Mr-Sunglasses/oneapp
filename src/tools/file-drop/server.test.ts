import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import serverModule, { limitsSchema, type FileDropLimits } from './server';
import { createFileDrop, fileDropFilePath, readFileDrop, resetServerStorageForTests } from '@/lib/server/server-storage';
import { POST as uploadFile } from '@/app/api/file-drop/upload/route';
import { GET as downloadFile } from '@/app/f/[id]/route';
import { DOWNLOAD_CONCURRENCY, getDownloadRateLimiter } from '@/lib/server/rate-limit';

const ENV_KEYS = [
  'DATA_DIR',
  'ALLOW_ABUSE_TOOLS',
  'AUTH_MODE',
  'AUTH_SCOPE',
  'SESSION_SECRET',
  'SERVER_TOOLS',
  'BASE_PATH',
  'FILEDROP_MAX_BYTES',
  'FILEDROP_MAX_TOTAL_BYTES',
  'DISABLED_TOOLS',
  'RATE_LIMIT_PER_MIN',
  'GLOBAL_RATE_LIMIT_PER_MIN',
  'TRUST_PROXY_HOPS',
] as const;

const tempDirs: string[] = [];
let savedEnv: Record<string, string | undefined> = {};
let dataDir = '';

function tempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'oneapp-filedrop-'));
  tempDirs.push(dir);
  return dir;
}

function uploadRequest(form: FormData, headers: Record<string, string> = {}): Request {
  return new Request('http://app.test/api/file-drop/upload', {
    method: 'POST',
    headers: { origin: 'http://app.test', ...headers },
    body: form,
  });
}

async function responseJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  dataDir = tempDataDir();
  process.env.DATA_DIR = dataDir;
  process.env.ALLOW_ABUSE_TOOLS = '1';
  process.env.AUTH_MODE = 'none';
  process.env.SERVER_TOOLS = '1';
  process.env.BASE_PATH = '';
  process.env.RATE_LIMIT_PER_MIN = '1000';
  process.env.GLOBAL_RATE_LIMIT_PER_MIN = '10000';
  getDownloadRateLimiter().reset();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetServerStorageForTests();
  getDownloadRateLimiter().reset();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('file drop limits action', () => {
  it('reports the configured maximum and expiry', async () => {
    expect(limitsSchema.safeParse({}).success).toBe(true);
    const result = (await serverModule.limits.handler({}, {
      config: { fileDropMaxBytes: 12345 },
      ip: 'unknown',
    } as never)) as FileDropLimits;
    expect(result).toEqual({ ok: true, maxBytes: 12345, maxExpiryHours: 168 });
  });
});

describe('file drop upload and download routes', () => {
  it('uploads a file, stores bytes and serves them with safe headers', async () => {
    const form = new FormData();
    form.append('file', new File(['hello world'], 'My Report.txt', { type: 'text/plain' }));
    form.append('expiryHours', '1');

    const before = Date.now();
    const response = await uploadFile(uploadRequest(form));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const data = await responseJson(response);
    expect(data.ok).toBe(true);
    expect(typeof data.id).toBe('string');
    expect(data.url).toBe(`/f/${String(data.id)}`);
    expect(data.filename).toBe('My Report.txt');
    expect(data.size).toBe(11);
    expect(data.mime).toBe('text/plain');
    expect(Number(data.expiresAt)).toBeGreaterThanOrEqual(before + 3600_000);

    const id = String(data.id);
    const storedPath = fileDropFilePath(dataDir, id);
    expect(existsSync(storedPath)).toBe(true);

    const download = await downloadFile(new Request(`http://app.test/f/${id}`), {
      params: Promise.resolve({ id }),
    });
    expect(download.status).toBe(200);
    expect(await download.text()).toBe('hello world');
    expect(download.headers.get('content-type')).toBe('text/plain');
    expect(download.headers.get('content-length')).toBe('11');
    expect(download.headers.get('content-disposition')).toBe(
      `attachment; filename="My Report.txt"; filename*=UTF-8''My%20Report.txt`,
    );
    expect(download.headers.get('x-content-type-options')).toBe('nosniff');
    expect(download.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(download.headers.get('cache-control')).toBe('private, no-store');
  });

  it('sanitizes filenames and falls back for missing MIME types and expiry', async () => {
    const form = new FormData();
    form.append('file', new File(['abc'], '..\\..\\folder\\bad\r\nname.txt', { type: '' }));
    form.append('expiryHours', '999');
    const response = await uploadFile(uploadRequest(form));
    expect(response.status).toBe(200);
    const data = await responseJson(response);
    expect(data.filename).toBe('badname.txt');
    expect(data.mime).toBe('application/octet-stream');
    const expiresAt = Number(data.expiresAt);
    expect(expiresAt).toBeGreaterThan(Date.now() + 23 * 3600_000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 24 * 3600_000 + 5000);
  });

  it('rejects cross-site requests, missing files, empty files and invalid ids', async () => {
    const crossSite = await uploadFile(
      uploadRequest(new FormData(), { origin: 'https://evil.test' }),
    );
    expect(crossSite.status).toBe(403);

    const missing = await uploadFile(uploadRequest(new FormData()));
    expect(missing.status).toBe(400);

    const emptyForm = new FormData();
    emptyForm.append('file', new File([], 'empty.txt', { type: 'text/plain' }));
    const empty = await uploadFile(uploadRequest(emptyForm));
    expect(empty.status).toBe(400);
    expect((await responseJson(empty)).error).toContain('non-empty');

    const invalidId = await downloadFile(new Request('http://app.test/f/nope'), {
      params: Promise.resolve({ id: 'nope' }),
    });
    expect(invalidId.status).toBe(404);
    expect(await invalidId.text()).toBe('File not found or expired');

    const unknownId = '123e4567-e89b-42d3-a456-426614174000';
    const unknown = await downloadFile(new Request(`http://app.test/f/${unknownId}`), {
      params: Promise.resolve({ id: unknownId }),
    });
    expect(unknown.status).toBe(404);
  });

  it('rejects files larger than the configured limit', async () => {
    process.env.FILEDROP_MAX_BYTES = '1024';
    const form = new FormData();
    form.append('file', new File(['x'.repeat(2048)], 'big.bin', { type: 'application/octet-stream' }));
    const response = await uploadFile(uploadRequest(form));
    expect(response.status).toBe(413);
    expect((await responseJson(response)).error).toBe('File is larger than this instance allows.');
  });

  it('caps streamed upload bodies even when Content-Length is absent', async () => {
    process.env.FILEDROP_MAX_BYTES = '1024';
    const chunk = new Uint8Array(64 * 1024).fill(120);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let index = 0; index < 4; index += 1) controller.enqueue(chunk);
        controller.close();
      },
    });
    const request = new Request('http://app.test/api/file-drop/upload', {
      method: 'POST',
      headers: { origin: 'http://app.test', 'content-type': 'multipart/form-data; boundary=streamed' },
      body,
      duplex: 'half',
    } as RequestInit & { duplex: 'half' });
    expect(request.headers.get('content-length')).toBeNull();
    const response = await uploadFile(request);
    expect(response.status).toBe(413);
    expect((await responseJson(response)).error).toBe('File is larger than this instance allows.');
  });

  it('rejects uploads that would exceed FILEDROP_MAX_TOTAL_BYTES with 507 and writes nothing', async () => {
    // 1 MiB is the minimum allowed total quota.
    process.env.FILEDROP_MAX_TOTAL_BYTES = String(1024 * 1024);
    const first = new FormData();
    first.append('file', new File([new Uint8Array(500 * 1024)], 'one.bin', { type: 'application/octet-stream' }));
    const firstResponse = await uploadFile(uploadRequest(first));
    expect(firstResponse.status).toBe(200);
    const firstData = await responseJson(firstResponse);
    const firstId = String(firstData.id);

    const second = new FormData();
    second.append('file', new File([new Uint8Array(600 * 1024)], 'two.bin', { type: 'application/octet-stream' }));
    const secondResponse = await uploadFile(uploadRequest(second));
    expect(secondResponse.status).toBe(507);
    expect(String((await responseJson(secondResponse)).error)).toMatch(/storage is full/i);

    // Only the first file exists on disk; the rejected upload wrote nothing.
    const dropsDir = join(dataDir, 'file-drops');
    expect(existsSync(fileDropFilePath(dataDir, firstId))).toBe(true);
    const storedIds = readdirSync(dropsDir).filter((name) => name !== firstId);
    expect(storedIds).toEqual([]);

    // Expired drops are cleaned before the quota check, freeing their space.
    // Current live total is 500 KiB, so a further 400 KiB upload fits under 1 MiB.
    const shortId = '123e4567-e89b-42d3-a456-426614174020';
    createFileDrop(dataDir, {
      id: shortId,
      filename: 'expired.bin',
      mime: 'application/octet-stream',
      size: 600 * 1024,
      bytes: new Uint8Array(600 * 1024),
      createdAt: Date.now() - 10_000,
      expiresAt: Date.now() - 5_000,
    });
    const third = new FormData();
    third.append('file', new File([new Uint8Array(400 * 1024)], 'three.bin', { type: 'application/octet-stream' }));
    const thirdResponse = await uploadFile(uploadRequest(third));
    expect(thirdResponse.status).toBe(200);
  });

  it('rate-limits downloads per IP and enforces the download concurrency cap', async () => {
    const form = new FormData();
    form.append('file', new File(['hello'], 'a.txt', { type: 'text/plain' }));
    const uploaded = await uploadFile(uploadRequest(form));
    const id = String((await responseJson(uploaded)).id);
    const ip = '203.0.113.7';
    const call = (requestIp: string) =>
      downloadFile(new Request(`http://app.test/f/${id}`, { headers: { 'x-forwarded-for': requestIp } }), {
        params: Promise.resolve({ id }),
      });

    const limiter = getDownloadRateLimiter();
    const held = Array.from({ length: DOWNLOAD_CONCURRENCY }, () => limiter.enter());
    expect(held.every(Boolean)).toBe(true);
    try {
      const busy = await call(ip);
      expect(busy.status).toBe(503);
      expect(busy.headers.get('retry-after')).toBe('2');
    } finally {
      for (const release of held) release?.();
    }
    limiter.reset();

    for (let attempt = 0; attempt < 120; attempt += 1) {
      const response = await call(ip);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('hello');
    }
    const blocked = await call(ip);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBeTruthy();
    expect(await blocked.text()).toBe('Too many download requests. Try again shortly.');

    const otherIp = await call('203.0.113.8');
    expect(otherIp.status).toBe(200);
    expect(await otherIp.text()).toBe('hello');
  });

  it('returns 404 for file downloads when file drop is disabled', async () => {
    const id = '123e4567-e89b-42d3-a456-426614174010';
    createFileDrop(dataDir, {
      id,
      filename: 'kept.txt',
      mime: 'text/plain',
      size: 2,
      bytes: new Uint8Array([65, 66]),
      createdAt: Date.now(),
      expiresAt: Date.now() + 60_000,
    });
    process.env.DISABLED_TOOLS = 'file-drop';
    const disabled = await downloadFile(new Request(`http://app.test/f/${id}`), {
      params: Promise.resolve({ id }),
    });
    expect(disabled.status).toBe(404);
    expect(await disabled.text()).toBe('File not found or expired');

    process.env.DISABLED_TOOLS = '';
    process.env.ALLOW_ABUSE_TOOLS = '';
    const abuseOff = await downloadFile(new Request(`http://app.test/f/${id}`), {
      params: Promise.resolve({ id }),
    });
    expect(abuseOff.status).toBe(404);
    expect(existsSync(fileDropFilePath(dataDir, id))).toBe(true);
  });

  it('requires sign-in when server auth is enabled and hides disabled tools', async () => {
    process.env.AUTH_MODE = 'password';
    process.env.AUTH_SCOPE = 'all';
    process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough';
    const form = new FormData();
    form.append('file', new File(['x'], 'a.txt', { type: 'text/plain' }));
    const unauthorized = await uploadFile(uploadRequest(form));
    expect(unauthorized.status).toBe(401);

    process.env.AUTH_MODE = 'none';
    process.env.AUTH_SCOPE = 'server-tools';
    process.env.ALLOW_ABUSE_TOOLS = '';
    const disabled = await uploadFile(uploadRequest(form));
    expect(disabled.status).toBe(404);
  });

  it('returns 404 when an expired or missing file is downloaded', async () => {
    const id = '123e4567-e89b-42d3-a456-426614174009';
    createFileDrop(dataDir, {
      id,
      filename: 'old.txt',
      mime: 'text/plain',
      size: 3,
      bytes: new Uint8Array([97, 98, 99]),
      createdAt: Date.now() - 5000,
      expiresAt: Date.now() - 1000,
    });
    const expired = await downloadFile(new Request(`http://app.test/f/${id}`), {
      params: Promise.resolve({ id }),
    });
    expect(expired.status).toBe(404);
    expect(existsSync(fileDropFilePath(dataDir, id))).toBe(false);

    const secondForm = new FormData();
    secondForm.append('file', new File(['abc'], 'there.txt', { type: 'text/plain' }));
    const uploaded = await uploadFile(uploadRequest(secondForm));
    const secondData = await responseJson(uploaded);
    const secondId = String(secondData.id);
    unlinkSync(fileDropFilePath(dataDir, secondId));
    const missing = await downloadFile(new Request(`http://app.test/f/${secondId}`), {
      params: Promise.resolve({ id: secondId }),
    });
    expect(missing.status).toBe(404);
    expect(readFileDrop(dataDir, secondId)).toBeNull();
  });
});
