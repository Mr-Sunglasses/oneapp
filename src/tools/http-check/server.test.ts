import { describe, expect, it } from 'vitest';
import { SafeFetchError, type SafeFetchOptions, type SafeFetchResult } from '@/lib/server/safe-fetch';
import {
  HTTP_CHECK_MAX_BYTES,
  HTTP_CHECK_MAX_REDIRECTS,
  HTTP_CHECK_TIMEOUT_MS,
  httpCheckSchema,
  performHttpCheck,
} from './server';
import { formatHttpCheckSummary } from './logic';

function fakeResult(overrides: Partial<SafeFetchResult> = {}): SafeFetchResult {
  return {
    status: 200,
    statusText: 'OK',
    headers: {
      'content-type': 'text/html; charset=utf-8',
      server: 'nginx',
      'set-cookie': 'session=secret',
    },
    body: new TextEncoder().encode('hello'),
    finalUrl: 'https://example.com/',
    redirects: [],
    hops: [{ url: 'https://example.com/', status: 200 }],
    ...overrides,
  };
}

function fakeFetcher(result: SafeFetchResult, capture?: (options: SafeFetchOptions) => void) {
  return async (_url: string, options: SafeFetchOptions): Promise<SafeFetchResult> => {
    capture?.(options);
    return result;
  };
}

describe('http-check handler', () => {
  it('returns status, timing, redirects and sanitised headers', async () => {
    let seen: SafeFetchOptions | undefined;
    const result = await performHttpCheck(
      'https://example.com/start',
      fakeFetcher(
        fakeResult({
          status: 301,
          statusText: 'Moved Permanently',
          finalUrl: 'https://www.example.com/',
          redirects: ['https://www.example.com/'],
          hops: [
            { url: 'https://example.com/start', status: 301, location: 'https://www.example.com/' },
            { url: 'https://www.example.com/', status: 200 },
          ],
        }),
        (options) => {
          seen = options;
        },
      ),
      { allowPrivateTargets: false },
    );

    expect(seen?.allowPrivateTargets).toBe(false);
    expect(seen?.maxRedirects).toBe(HTTP_CHECK_MAX_REDIRECTS);
    expect(seen?.maxBytes).toBe(HTTP_CHECK_MAX_BYTES);
    expect(seen?.timeoutMs).toBe(HTTP_CHECK_TIMEOUT_MS);
    expect(seen?.method).toBe('GET');
    expect(result.status).toBe(301);
    expect(result.statusText).toBe('Moved Permanently');
    expect(result.finalUrl).toBe('https://www.example.com/');
    expect(result.redirects).toEqual(['https://www.example.com/']);
    expect(result.contentType).toBe('text/html; charset=utf-8');
    expect(result.server).toBe('nginx');
    expect(result.bodyBytes).toBe(5);
    expect(result.headers.find((header) => header.name === 'set-cookie')).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain('session=secret');
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(formatHttpCheckSummary(result)).toContain('Status: 301 Moved Permanently');
  });

  it('passes HEAD through and reports no body', async () => {
    let seen: SafeFetchOptions | undefined;
    const result = await performHttpCheck(
      'https://example.com/',
      fakeFetcher(fakeResult({ body: new Uint8Array(0) }), (options) => {
        seen = options;
      }),
      { allowPrivateTargets: true, method: 'HEAD' },
    );
    expect(seen?.method).toBe('HEAD');
    expect(seen?.allowPrivateTargets).toBe(true);
    expect(result.method).toBe('HEAD');
    expect(result.bodyBytes).toBe(0);
  });

  it('maps safeFetch errors without leaking internal details', async () => {
    const blocked = async (): Promise<SafeFetchResult> => {
      throw new SafeFetchError('Blocked address: 10.0.0.5', 'blocked-address');
    };
    await expect(performHttpCheck('https://internal.example', blocked, { allowPrivateTargets: false })).rejects.toThrow(
      /blocked/i,
    );
    await expect(performHttpCheck('https://internal.example', blocked, { allowPrivateTargets: false })).rejects.not.toThrow(
      /10\.0\.0\.5/,
    );

    const timeout = async (): Promise<SafeFetchResult> => {
      throw new SafeFetchError('Request timed out', 'timeout');
    };
    await expect(performHttpCheck('https://slow.example', timeout, { allowPrivateTargets: false })).rejects.toThrow(
      /did not respond/i,
    );
  });

  it('validates and canonicalises the URL before fetching', async () => {
    await expect(
      performHttpCheck('not a url', fakeFetcher(fakeResult()), { allowPrivateTargets: false }),
    ).rejects.toThrow(/valid URL/i);

    let requested = '';
    await performHttpCheck(
      '  https://EXAMPLE.com  ',
      async (url) => {
        requested = url;
        return fakeResult();
      },
      { allowPrivateTargets: false },
    );
    expect(requested).toBe('https://example.com/');
  });

  it('schema accepts GET and HEAD and rejects invalid URLs', () => {
    expect(httpCheckSchema.safeParse({ url: 'https://example.com', method: 'GET' }).success).toBe(true);
    expect(httpCheckSchema.safeParse({ url: 'https://example.com', method: 'HEAD' }).success).toBe(true);
    expect(httpCheckSchema.safeParse({ url: 'https://example.com', method: 'POST' }).success).toBe(false);
    expect(httpCheckSchema.safeParse({ url: 'example.com' }).success).toBe(false);
    expect(httpCheckSchema.safeParse({ url: 'https://user:pass@example.com' }).success).toBe(false);
  });
});
