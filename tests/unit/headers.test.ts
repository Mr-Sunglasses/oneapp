import { describe, expect, it } from 'vitest';
import { getClientIp, isSameOriginRequest, isSecureRequest, normalizeIp } from '@/lib/server/headers';

describe('client IP extraction', () => {
  it('uses the last entry when one trusted proxy appended it', () => {
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' });
    expect(getClientIp(headers, 1)).toBe('10.0.0.1');
  });

  it('ignores spoofed leading entries and handles multiple hops', () => {
    const headers = new Headers({ 'x-forwarded-for': '198.51.100.7, 203.0.113.9, 10.0.0.1' });
    expect(getClientIp(headers, 2)).toBe('203.0.113.9');
    expect(getClientIp(headers, 1)).toBe('10.0.0.1');
    expect(getClientIp(headers, 99)).toBe('198.51.100.7');
    expect(getClientIp(new Headers({ 'x-forwarded-for': '   ' }), 1)).toBe('unknown');
  });

  it('handles spoofed chains for one and two trusted hops', () => {
    expect(getClientIp(new Headers({ 'x-forwarded-for': 'spoofed, real' }), 1)).toBe('real');
    expect(getClientIp(new Headers({ 'x-forwarded-for': 'a, b, c' }), 2)).toBe('b');
  });

  it('ignores forwarded headers when no proxy is trusted', () => {
    const headers = new Headers({ 'x-forwarded-for': '203.0.113.9', 'x-real-ip': '198.51.100.7' });
    expect(getClientIp(headers, 0)).toBe('unknown');
    expect(getClientIp(headers, -1)).toBe('unknown');
    expect(getClientIp(headers, Number.NaN)).toBe('unknown');
  });

  it('falls back to x-real-ip and normalises addresses', () => {
    expect(getClientIp(new Headers({ 'x-real-ip': '::ffff:192.0.2.5' }), 1)).toBe('192.0.2.5');
    expect(getClientIp(new Headers({ 'x-forwarded-for': '[2001:db8::1]:443' }), 1)).toBe('2001:db8::1');
    expect(normalizeIp('')).toBe('unknown');
  });
});

describe('request origin and transport checks', () => {
  it('accepts same-origin Origin headers and rejects cross-site ones', () => {
    expect(
      isSameOriginRequest(new Request('https://app.example/api/auth/login', { headers: { origin: 'https://app.example' } })),
    ).toBe(true);
    expect(
      isSameOriginRequest(new Request('https://app.example/api/auth/login', { headers: { origin: 'https://evil.example' } })),
    ).toBe(false);
    expect(
      isSameOriginRequest(new Request('https://app.example/api/auth/login', { headers: { origin: 'null' } })),
    ).toBe(false);
    expect(
      isSameOriginRequest(new Request('https://app.example/api/auth/login', { headers: { origin: 'not a url' } })),
    ).toBe(false);
  });

  it('checks Sec-Fetch-Site when present and allows requests without either header', () => {
    expect(isSameOriginRequest(new Request('https://app.example/api/auth/logout', { method: 'POST' }))).toBe(true);
    expect(
      isSameOriginRequest(
        new Request('https://app.example/api/auth/logout', {
          method: 'POST',
          headers: { 'sec-fetch-site': 'same-origin' },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        new Request('https://app.example/api/auth/logout', {
          method: 'POST',
          headers: { 'sec-fetch-site': 'cross-site' },
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        new Request('https://app.example/api/auth/logout', {
          method: 'POST',
          headers: { 'sec-fetch-site': 'same-site' },
        }),
      ),
    ).toBe(false);
  });

  it('supports forwarded host/proto headers', () => {
    expect(
      isSameOriginRequest(
        new Request('http://127.0.0.1:3000/api/auth/login', {
          headers: { origin: 'https://app.example', 'x-forwarded-host': 'app.example', 'x-forwarded-proto': 'https' },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        new Request('http://127.0.0.1:3000/api/auth/login', {
          headers: { origin: 'https://evil.example', 'x-forwarded-host': 'app.example', 'x-forwarded-proto': 'https' },
        }),
      ),
    ).toBe(false);
  });

  it('detects HTTPS from x-forwarded-proto or the request URL', () => {
    expect(isSecureRequest(new Request('http://localhost/api/auth/login'))).toBe(false);
    expect(isSecureRequest(new Request('https://app.example/api/auth/login'))).toBe(true);
    expect(
      isSecureRequest(new Request('http://127.0.0.1:3000/api/auth/login', { headers: { 'x-forwarded-proto': 'https' } })),
    ).toBe(true);
    expect(
      isSecureRequest(new Request('http://127.0.0.1:3000/api/auth/login', { headers: { 'x-forwarded-proto': 'http' } })),
    ).toBe(false);
  });
});
