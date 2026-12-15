import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BodyTooLargeError,
  guardServerTool,
  readBodyWithLimit,
} from '@/lib/server/guard';

const ENV_KEYS = ['AUTH_MODE', 'AUTH_SCOPE', 'SESSION_SECRET', 'DISABLED_TOOLS', 'RATE_LIMIT_PER_MIN'] as const;
let savedEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  process.env.RATE_LIMIT_PER_MIN = '1000';
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe('readBodyWithLimit', () => {
  it('reads bodies within the limit', async () => {
    const first = new Request('http://example.test/', { method: 'POST', body: 'hello' });
    expect(await readBodyWithLimit(first, 10)).toBe('hello');
    const second = new Request('http://example.test/', { method: 'POST', body: 'hello' });
    expect(await readBodyWithLimit(second, 5)).toBe('hello');
  });

  it('rejects oversized bodies', async () => {
    const request = new Request('http://example.test/', { method: 'POST', body: 'hello world' });
    await expect(readBodyWithLimit(request, 5)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it('accepts an empty request body', async () => {
    expect(await readBodyWithLimit(new Request('http://example.test/', { method: 'POST' }), 10)).toBe('');
  });
});

describe('guardServerTool', () => {
  it('rejects unknown and client-only tools', async () => {
    const request = new Request('http://example.test/', { method: 'POST' });
    const unknown = await guardServerTool(request, 'constructor');
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.response.status).toBe(404);

    const clientTool = await guardServerTool(request, 'word-counter');
    expect(clientTool.ok).toBe(false);
    if (!clientTool.ok) expect(clientTool.response.status).toBe(404);
  });

  it('allows enabled server tools when auth is off and releases the slot', async () => {
    const request = new Request('http://example.test/', { method: 'POST' });
    const result = await guardServerTool(request, 'dns-lookup');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.meta.slug).toBe('dns-lookup');
      expect(result.ip).toBe('unknown');
      result.release();
    }
  });

  it('requires authentication for server tools in protected modes', async () => {
    process.env.AUTH_MODE = 'password';
    process.env.AUTH_SCOPE = 'all';
    process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough';
    const request = new Request('http://example.test/', { method: 'POST' });
    const result = await guardServerTool(request, 'dns-lookup');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(401);
  });

  it('returns 404 for disabled tools', async () => {
    process.env.DISABLED_TOOLS = 'dns-lookup';
    const request = new Request('http://example.test/', { method: 'POST' });
    const result = await guardServerTool(request, 'dns-lookup');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(404);
  });
});
