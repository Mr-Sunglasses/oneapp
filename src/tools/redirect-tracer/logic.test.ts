import { describe, expect, it } from 'vitest';
import {
  buildTraceHops,
  classifyStatus,
  describeFetchError,
  formatRedirectChain,
  isRedirectStatus,
  resolveRedirectLocation,
  validateHttpUrl,
  type RedirectTraceResponse,
} from './logic';

describe('redirect-tracer logic', () => {
  it('accepts absolute http(s) URLs and trims whitespace', () => {
    const result = validateHttpUrl(' https://example.com/a?b=1 ');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url.href).toBe('https://example.com/a?b=1');
  });

  it('rejects relative, credential-bearing and non-http URLs', () => {
    expect(validateHttpUrl('').ok).toBe(false);
    expect(validateHttpUrl('/relative').ok).toBe(false);
    expect(validateHttpUrl('example.com').ok).toBe(false);
    expect(validateHttpUrl('mailto:hi@example.com').ok).toBe(false);
    expect(validateHttpUrl('https://user:pass@example.com').ok).toBe(false);
    expect(validateHttpUrl(`https://example.com/${'a'.repeat(2048)}`).ok).toBe(false);
  });

  it('resolves relative, absolute and protocol-relative locations', () => {
    expect(resolveRedirectLocation('/next', 'https://example.com/a/b')).toBe('https://example.com/next');
    expect(resolveRedirectLocation('next', 'https://example.com/a/b')).toBe('https://example.com/a/next');
    expect(resolveRedirectLocation('https://other.example/x', 'https://example.com/')).toBe('https://other.example/x');
    expect(resolveRedirectLocation('//cdn.example/x', 'https://example.com/')).toBe('https://cdn.example/x');
    expect(resolveRedirectLocation('mailto:hi@example.com', 'https://example.com/')).toBeUndefined();
    expect(resolveRedirectLocation('https://user:pass@example.com/', 'https://example.com/')).toBeUndefined();
    expect(resolveRedirectLocation('', 'https://example.com/')).toBeUndefined();
  });

  it('recognises redirect statuses and classifies statuses', () => {
    for (const status of [301, 302, 303, 307, 308]) expect(isRedirectStatus(status)).toBe(true);
    expect(isRedirectStatus(200)).toBe(false);
    expect(isRedirectStatus(304)).toBe(false);
    expect(classifyStatus(204)).toBe('success');
    expect(classifyStatus(302)).toBe('redirect');
    expect(classifyStatus(404)).toBe('client-error');
    expect(classifyStatus(503)).toBe('server-error');
  });

  it('builds hop entries with resolved targets', () => {
    const hops = buildTraceHops([
      { url: 'https://example.com/start', status: 302, statusText: 'Found', location: '/next' },
      { url: 'https://example.com/next', status: 200, statusText: 'OK' },
    ]);
    expect(hops).toEqual([
      {
        index: 0,
        url: 'https://example.com/start',
        status: 302,
        statusText: 'Found',
        location: '/next',
        resolvedLocation: 'https://example.com/next',
      },
      { index: 1, url: 'https://example.com/next', status: 200, statusText: 'OK' },
    ]);
  });

  it('marks a location that cannot be resolved without dropping the hop', () => {
    const hops = buildTraceHops([{ url: 'https://example.com/', status: 302, location: 'javascript:alert(1)' }]);
    expect(hops[0]?.location).toBe('javascript:alert(1)');
    expect(hops[0]?.resolvedLocation).toBeUndefined();
  });

  it('formats the chain for copy and share', () => {
    const response: RedirectTraceResponse = {
      requestedUrl: 'https://example.com/start',
      finalUrl: 'https://example.com/final',
      hops: buildTraceHops([
        { url: 'https://example.com/start', status: 302, location: '/next' },
        { url: 'https://example.com/next', status: 200 },
      ]),
      totalRedirects: 1,
      elapsedMs: 45,
      truncated: false,
    };
    const text = formatRedirectChain(response);
    expect(text).toContain('Redirect trace for https://example.com/start');
    expect(text).toContain('1. https://example.com/start — 302');
    expect(text).toContain('→ https://example.com/next');
    expect(text).toContain('2. https://example.com/next — 200');
    expect(text).toContain('final response');
    expect(text).toContain('Redirects: 1');
    expect(text).toContain('45 ms');
  });

  it('notes a truncated chain', () => {
    const text = formatRedirectChain({
      requestedUrl: 'https://example.com/loop',
      finalUrl: 'https://example.com/loop',
      hops: buildTraceHops([{ url: 'https://example.com/loop', status: 302, location: '/loop' }]),
      totalRedirects: 1,
      elapsedMs: 10,
      truncated: true,
    });
    expect(text).toContain('Stopped at the redirect limit');
  });

  it('maps fetch errors to safe messages', () => {
    expect(describeFetchError('blocked-address')).toContain('blocked');
    expect(describeFetchError('network')).toContain('Could not connect');
    expect(describeFetchError('internal-detail')).toBe('The redirect trace failed. Check the URL and try again.');
  });
});
