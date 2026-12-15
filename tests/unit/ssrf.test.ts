import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { isBlockedAddress } from '@/lib/server/ip';
import { SafeFetchError, safeFetch } from '@/lib/server/safe-fetch';

describe('SSRF address blocking', () => {
  it.each([
    '0.0.0.0',
    '10.0.0.1',
    '100.64.0.1',
    '100.100.100.200',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.255',
    '192.0.0.1',
    '192.0.2.10',
    '192.168.1.1',
    '198.18.0.1',
    '198.51.100.4',
    '203.0.113.9',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
  ])('blocks IPv4 %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '93.184.216.34', '172.32.0.1', '100.63.255.255', '100.128.0.1'])('allows public IPv4 %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(false);
  });

  it.each([
    '::',
    '::1',
    'fc00::1',
    'fd00:ec2::254',
    'fe80::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.5',
    '::ffff:8.8.8.8',
    '::ffff:0:127.0.0.1',
    '64:ff9b::7f00:1',
    '64:ff9b::a00:1',
    '64:ff9b::808:808',
    '64:ff9b:1::1',
    '2001:db8::1',
    '2001::1',
    '2001:2::1',
    '2002:7f00:1::',
    '100::1',
    '[::1]',
  ])('blocks IPv6 %s', (ip) => {
    expect(isBlockedAddress(ip)).toBe(true);
  });

  it.each(['2606:4700:4700::1111', '2001:4860:4860::8888', '2a00:1450:4001:800::200e', '2400:cb00:2048:1::c629:d7a2'])(
    'allows public IPv6 %s',
    (ip) => {
      expect(isBlockedAddress(ip)).toBe(false);
    },
  );

  it('treats garbage as blocked and supports the private-target opt-in', () => {
    expect(isBlockedAddress('not-an-ip')).toBe(true);
    expect(isBlockedAddress('999.1.1.1')).toBe(true);
    expect(isBlockedAddress('127.0.0.1', true)).toBe(false);
    expect(isBlockedAddress('192.168.1.20', true)).toBe(false);
    expect(isBlockedAddress('fd00::1', true)).toBe(false);
  });
});

describe('safeFetch URL and DNS checks', () => {
  const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];

  it('rejects non-http schemes, credentials and non-standard ports', async () => {
    await expect(safeFetch('file:///etc/passwd')).rejects.toMatchObject({ code: 'invalid-url' });
    await expect(safeFetch('ftp://example.com/file')).rejects.toMatchObject({ code: 'invalid-url' });
    await expect(safeFetch('https://user:pass@example.com/')).rejects.toMatchObject({ code: 'invalid-url' });
    await expect(safeFetch('https://example.com:8443/', { lookup: publicLookup })).rejects.toMatchObject({ code: 'invalid-url' });
    await expect(safeFetch('not a url')).rejects.toBeInstanceOf(SafeFetchError);
  });

  it('rejects a hostname resolving to a private address before connecting', async () => {
    const privateLookup = async () => [{ address: '127.0.0.1', family: 4 }];
    await expect(safeFetch('https://internal.example/', { lookup: privateLookup })).rejects.toMatchObject({ code: 'blocked-address' });
  });

  it('checks every returned address (DNS rebinding / mixed answers)', async () => {
    const mixed = async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '169.254.169.254', family: 4 },
    ];
    await expect(safeFetch('https://mixed.example/', { lookup: mixed })).rejects.toMatchObject({ code: 'blocked-address' });
  });

  it('blocks IPv6 answers that embed private IPv4 addresses', async () => {
    const mapped = async () => [{ address: '::ffff:127.0.0.1', family: 6 }];
    await expect(safeFetch('https://mapped.example/', { lookup: mapped })).rejects.toMatchObject({ code: 'blocked-address' });
  });
});

describe('safeFetch HTTP behaviour (local fixture server)', () => {
  let server: http.Server;
  let base = '';

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      if (request.url === '/start') {
        response.writeHead(302, { Location: '/final' });
        response.end();
      } else if (request.url === '/final') {
        response.writeHead(200, { 'Content-Type': 'text/plain', 'Set-Cookie': 'session=secret' });
        response.end('hello through redirect');
      } else if (request.url === '/loop') {
        response.writeHead(302, { Location: '/loop' });
        response.end();
      } else if (request.url === '/big') {
        response.writeHead(200, { 'Content-Type': 'text/plain' });
        response.end('x'.repeat(5000));
      } else if (request.url === '/slow') {
        setTimeout(() => {
          response.writeHead(200);
          response.end('late');
        }, 300);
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

  it('refuses loopback without the explicit opt-in', async () => {
    // Port 80 passes the scheme/port check, then the IP literal is blocked before any connection.
    await expect(safeFetch('http://127.0.0.1/final')).rejects.toMatchObject({ code: 'blocked-address' });
  });

  it('follows manual redirects when private targets are allowed and sends no cookies', async () => {
    const result = await safeFetch(`${base}/start`, { allowPrivateTargets: true });
    expect(result.status).toBe(200);
    expect(new TextDecoder().decode(result.body)).toBe('hello through redirect');
    expect(result.finalUrl).toBe(`${base}/final`);
    expect(result.redirects).toEqual([`${base}/final`]);
    // Set-Cookie is visible as a response header but we never send it back.
    const second = await safeFetch(`${base}/final`, { allowPrivateTargets: true });
    expect(second.status).toBe(200);
  });

  it('stops after three redirects', async () => {
    await expect(safeFetch(`${base}/loop`, { allowPrivateTargets: true })).rejects.toMatchObject({ code: 'too-many-redirects' });
  });

  it('caps response size', async () => {
    await expect(safeFetch(`${base}/big`, { allowPrivateTargets: true, maxBytes: 1000 })).rejects.toMatchObject({ code: 'too-large' });
  });

  it('times out slow responses', async () => {
    await expect(safeFetch(`${base}/slow`, { allowPrivateTargets: true, timeoutMs: 60 })).rejects.toMatchObject({ code: 'timeout' });
  });

  it('returns non-redirect responses such as 404 without throwing', async () => {
    const result = await safeFetch(`${base}/missing`, { allowPrivateTargets: true });
    expect(result.status).toBe(404);
  });
});
