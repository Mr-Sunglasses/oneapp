import { describe, expect, it } from 'vitest';
import { SafeFetchError, type SafeFetchOptions, type SafeFetchResult } from '@/lib/server/safe-fetch';
import {
  LINK_PREVIEW_MAX_BYTES,
  LINK_PREVIEW_MAX_REDIRECTS,
  LINK_PREVIEW_TIMEOUT_MS,
  linkPreviewSchema,
  performLinkPreview,
} from './server';

const SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Sample &amp; Page</title>
  <meta name="description" content="Sample description">
  <meta property="og:title" content="OG Sample">
  <meta property="og:image" content="/images/card.png">
  <link rel="icon" href="/favicon.ico">
</head>
</html>`;

function fakeResult(overrides: Partial<SafeFetchResult> = {}): SafeFetchResult {
  const body = new TextEncoder().encode(SAMPLE_HTML);
  return {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
    body,
    finalUrl: 'https://example.com/',
    redirects: [],
    hops: [{ url: 'https://example.com/', status: 200 }],
    ...overrides,
  };
}

describe('link preview handler', () => {
  it('extracts metadata and resolves relative URLs against the final URL', async () => {
    let seen: SafeFetchOptions | undefined;
    const result = await performLinkPreview(
      'https://example.com/start',
      async (_url, options) => {
        seen = options;
        return fakeResult({
          finalUrl: 'https://www.example.com/blog/post',
          redirects: ['https://www.example.com/blog/post'],
          hops: [
            { url: 'https://example.com/start', status: 301, location: 'https://www.example.com/blog/post' },
            { url: 'https://www.example.com/blog/post', status: 200 },
          ],
        });
      },
      { allowPrivateTargets: false },
    );

    expect(seen?.maxRedirects).toBe(LINK_PREVIEW_MAX_REDIRECTS);
    expect(seen?.maxBytes).toBe(LINK_PREVIEW_MAX_BYTES);
    expect(seen?.timeoutMs).toBe(LINK_PREVIEW_TIMEOUT_MS);
    expect(seen?.method).toBe('GET');
    expect(seen?.allowPrivateTargets).toBe(false);
    expect(result.requestedUrl).toBe('https://example.com/start');
    expect(result.finalUrl).toBe('https://www.example.com/blog/post');
    expect(result.status).toBe(200);
    expect(result.contentType).toBe('text/html');
    expect(result.charset).toBe('utf-8');
    expect(result.fetchedBytes).toBe(new TextEncoder().encode(SAMPLE_HTML).byteLength);
    expect(result.pageTitle).toBe('Sample & Page');
    expect(result.title).toBe('OG Sample');
    expect(result.description).toBe('Sample description');
    expect(result.ogImage).toBe('https://www.example.com/images/card.png');
    expect(result.imageUrl).toBe('https://www.example.com/images/card.png');
    expect(result.faviconUrl).toBe('https://www.example.com/favicon.ico');
    expect(result.lang).toBe('en');
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('rejects non-HTML responses with the content type but no internal details', async () => {
    await expect(
      performLinkPreview(
        'https://example.com/image.png',
        async () =>
          fakeResult({
            headers: { 'content-type': 'image/png' },
            body: Uint8Array.from([1, 2, 3]),
          }),
        { allowPrivateTargets: false },
      ),
    ).rejects.toThrow(/image\/png, not an HTML page/);
  });

  it('handles missing content-type as non-HTML', async () => {
    await expect(
      performLinkPreview(
        'https://example.com/',
        async () => fakeResult({ headers: {}, body: new Uint8Array(0) }),
        { allowPrivateTargets: false },
      ),
    ).rejects.toThrow(/unknown content type/);
  });

  it('decodes bodies using the declared charset', async () => {
    const html = '<html><head><title>caf\u00e9</title></head></html>';
    const latin1 = Uint8Array.from(html, (char) => char.charCodeAt(0));
    const result = await performLinkPreview(
      'https://example.com/',
      async () =>
        fakeResult({
          headers: { 'content-type': 'text/html; charset=iso-8859-1' },
          body: latin1,
        }),
      { allowPrivateTargets: false },
    );
    expect(result.pageTitle).toBe('café');
    expect(result.charset).toBe('iso-8859-1');
  });

  it('maps size-limit and blocked-address errors without leaking details', async () => {
    const tooLarge = async (): Promise<SafeFetchResult> => {
      throw new SafeFetchError('Response body is too large', 'too-large');
    };
    await expect(performLinkPreview('https://big.example', tooLarge, { allowPrivateTargets: false })).rejects.toThrow(
      /256 KB/,
    );

    const blocked = async (): Promise<SafeFetchResult> => {
      throw new SafeFetchError('Blocked address: 10.0.0.8', 'blocked-address');
    };
    await expect(performLinkPreview('https://internal.example', blocked, { allowPrivateTargets: false })).rejects.toThrow(
      /blocked/i,
    );
    await expect(performLinkPreview('https://internal.example', blocked, { allowPrivateTargets: false })).rejects.not.toThrow(
      /10\.0\.0\.8/,
    );
  });

  it('validates URLs and schema input', async () => {
    await expect(
      performLinkPreview('not a url', async () => fakeResult(), { allowPrivateTargets: false }),
    ).rejects.toThrow(/valid URL/i);
    expect(linkPreviewSchema.safeParse({ url: 'https://example.com' }).success).toBe(true);
    expect(linkPreviewSchema.safeParse({ url: 'ftp://example.com' }).success).toBe(false);
    expect(linkPreviewSchema.safeParse({ url: 'https://user:pass@example.com' }).success).toBe(false);
    expect(linkPreviewSchema.safeParse({}).success).toBe(false);
  });
});
