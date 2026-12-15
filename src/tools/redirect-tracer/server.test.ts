import { describe, expect, it } from 'vitest';
import { SafeFetchError, type SafeFetchOptions, type SafeFetchResult } from '@/lib/server/safe-fetch';
import {
  performRedirectTrace,
  REDIRECT_TRACE_MAX_BYTES,
  REDIRECT_TRACE_MAX_REDIRECTS,
  REDIRECT_TRACE_TIMEOUT_MS,
  redirectTracerSchema,
} from './server';

function fakeResult(overrides: Partial<SafeFetchResult> = {}): SafeFetchResult {
  return {
    status: 200,
    headers: {},
    body: new Uint8Array(0),
    finalUrl: 'https://example.com/',
    redirects: [],
    hops: [{ url: 'https://example.com/', status: 200 }],
    ...overrides,
  };
}

describe('redirect tracer handler', () => {
  it('returns every hop and the final destination', async () => {
    let seen: SafeFetchOptions | undefined;
    const result = await performRedirectTrace(
      'https://example.com/start',
      async (_url, options) => {
        seen = options;
        return fakeResult({
          finalUrl: 'https://www.example.com/final',
          redirects: ['https://example.com/next', 'https://www.example.com/final'],
          hops: [
            { url: 'https://example.com/start', status: 301, location: '/next' },
            { url: 'https://example.com/next', status: 302, location: 'https://www.example.com/final' },
            { url: 'https://www.example.com/final', status: 200 },
          ],
        });
      },
      { allowPrivateTargets: false },
    );

    expect(seen?.maxRedirects).toBe(REDIRECT_TRACE_MAX_REDIRECTS);
    expect(seen?.maxBytes).toBe(REDIRECT_TRACE_MAX_BYTES);
    expect(seen?.timeoutMs).toBe(REDIRECT_TRACE_TIMEOUT_MS);
    expect(seen?.method).toBe('GET');
    expect(seen?.discardBody).toBe(true);
    expect(result.requestedUrl).toBe('https://example.com/start');
    expect(result.finalUrl).toBe('https://www.example.com/final');
    expect(result.totalRedirects).toBe(2);
    expect(result.truncated).toBe(false);
    expect(result.hops).toHaveLength(3);
    expect(result.hops[0]).toMatchObject({
      index: 0,
      status: 301,
      location: '/next',
      resolvedLocation: 'https://example.com/next',
    });
    expect(result.hops[1]).toMatchObject({
      index: 1,
      status: 302,
      resolvedLocation: 'https://www.example.com/final',
    });
    expect(result.hops[2]).toMatchObject({ index: 2, status: 200 });
  });

  it('returns a single hop for a direct response', async () => {
    const result = await performRedirectTrace(
      'https://example.com/',
      async () => fakeResult({ hops: [{ url: 'https://example.com/', status: 204 }] }),
      { allowPrivateTargets: true },
    );
    expect(result.totalRedirects).toBe(0);
    expect(result.hops).toEqual([{ index: 0, url: 'https://example.com/', status: 204 }]);
  });

  it('returns a partial, truncated chain for too-many-redirects', async () => {
    const result = await performRedirectTrace(
      'https://example.com/loop',
      async () => {
        throw new SafeFetchError('Too many redirects', 'too-many-redirects', [
          { url: 'https://example.com/loop', status: 302, location: '/loop' },
          { url: 'https://example.com/loop', status: 302, location: '/loop' },
          { url: 'https://example.com/loop', status: 302, location: '/loop' },
        ]);
      },
      { allowPrivateTargets: false },
    );
    expect(result.truncated).toBe(true);
    expect(result.totalRedirects).toBe(2);
    expect(result.hops).toHaveLength(3);
    expect(result.finalUrl).toBe('https://example.com/loop');
  });

  it('maps other safeFetch errors without leaking internal details', async () => {
    const blocked = async (): Promise<SafeFetchResult> => {
      throw new SafeFetchError('Blocked address: 192.168.1.10', 'blocked-address');
    };
    await expect(performRedirectTrace('https://internal.example', blocked, { allowPrivateTargets: false })).rejects.toThrow(
      /blocked/i,
    );
    await expect(performRedirectTrace('https://internal.example', blocked, { allowPrivateTargets: false })).rejects.not.toThrow(
      /192\.168\.1\.10/,
    );

    const network = async (): Promise<SafeFetchResult> => {
      throw new SafeFetchError('getaddrinfo ENOTFOUND secret.internal', 'network');
    };
    await expect(performRedirectTrace('https://missing.example', network, { allowPrivateTargets: false })).rejects.toThrow(
      /Could not connect/i,
    );
  });

  it('validates the URL before fetching', async () => {
    await expect(
      performRedirectTrace('https://user:pass@example.com', async () => fakeResult(), { allowPrivateTargets: false }),
    ).rejects.toThrow(/username or password/i);
    expect(redirectTracerSchema.safeParse({ url: 'https://example.com' }).success).toBe(true);
    expect(redirectTracerSchema.safeParse({ url: 'example.com' }).success).toBe(false);
    expect(redirectTracerSchema.safeParse({}).success).toBe(false);
  });
});
