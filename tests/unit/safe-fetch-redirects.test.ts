import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { SafeFetchError, safeFetch } from '@/lib/server/safe-fetch';

describe('safeFetch redirect details (local fixture server)', () => {
  let server: http.Server;
  let base = '';

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      if (request.url === '/one') {
        response.writeHead(302, { Location: '/two' });
        response.end();
      } else if (request.url === '/two') {
        response.writeHead(307, { Location: 'final' });
        response.end();
      } else if (request.url === '/final') {
        response.writeHead(200, { 'Content-Type': 'text/plain' });
        response.end('done');
      } else if (request.url === '/loop') {
        response.writeHead(302, { Location: '/loop' });
        response.end();
      } else if (request.url === '/no-location') {
        response.writeHead(302);
        response.end();
      } else if (request.url === '/big') {
        response.writeHead(200, { 'Content-Type': 'text/plain' });
        response.end('x'.repeat(5000));
      } else {
        response.writeHead(404);
        response.end('missing');
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as AddressInfo;
    base = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('reports every hop including the final response', async () => {
    const result = await safeFetch(`${base}/one`, { allowPrivateTargets: true });
    expect(result.hops).toEqual([
      { url: `${base}/one`, status: 302, location: '/two' },
      { url: `${base}/two`, status: 307, location: 'final' },
      { url: `${base}/final`, status: 200 },
    ]);
    expect(result.redirects).toEqual([`${base}/two`, `${base}/final`]);
    expect(result.finalUrl).toBe(`${base}/final`);
    expect(result.statusText).toBe('OK');
    expect(new TextDecoder().decode(result.body)).toBe('done');
  });

  it('returns a single hop when there is no redirect', async () => {
    const result = await safeFetch(`${base}/final`, { allowPrivateTargets: true });
    expect(result.hops).toEqual([{ url: `${base}/final`, status: 200 }]);
    expect(result.redirects).toEqual([]);
  });

  it('treats a redirect without a Location header as the final response', async () => {
    const result = await safeFetch(`${base}/no-location`, { allowPrivateTargets: true });
    expect(result.status).toBe(302);
    expect(result.hops).toEqual([{ url: `${base}/no-location`, status: 302 }]);
  });

  it('attaches the hops completed so far to a too-many-redirects error', async () => {
    let caught: unknown;
    try {
      await safeFetch(`${base}/loop`, { allowPrivateTargets: true, maxRedirects: 2 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SafeFetchError);
    const error = caught as SafeFetchError;
    expect(error.code).toBe('too-many-redirects');
    expect(error.hops).toHaveLength(3);
    expect(error.hops?.every((hop) => hop.status === 302 && hop.location === '/loop')).toBe(true);
  });

  it('drains but discards bodies when discardBody is set', async () => {
    const result = await safeFetch(`${base}/big`, {
      allowPrivateTargets: true,
      maxBytes: 10,
      discardBody: true,
    });
    expect(result.status).toBe(200);
    expect(result.body.byteLength).toBe(0);
  });

  it('clamps an excessive maxRedirects value to ten', async () => {
    await expect(
      safeFetch(`${base}/loop`, { allowPrivateTargets: true, maxRedirects: 1000 }),
    ).rejects.toMatchObject({ code: 'too-many-redirects' });
  });
});
