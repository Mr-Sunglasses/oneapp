import { describe, expect, it } from 'vitest';
import { safeNextPath } from '@/lib/server/next-path';

describe('safeNextPath', () => {
  it('allows internal paths with query and hash', () => {
    expect(safeNextPath('/t/dns-lookup')).toBe('/t/dns-lookup');
    expect(safeNextPath('/t/dns-lookup?types=A,AAAA#result')).toBe('/t/dns-lookup?types=A,AAAA#result');
    expect(safeNextPath(['/c/network', '/ignored'])).toBe('/c/network');
    expect(safeNextPath('/foo/../bar')).toBe('/bar');
  });

  it('falls back to the home page for empty, external or malformed values', () => {
    expect(safeNextPath(undefined)).toBe('/');
    expect(safeNextPath('')).toBe('/');
    expect(safeNextPath('relative/path')).toBe('/');
    expect(safeNextPath('https://evil.example/phish')).toBe('/');
    expect(safeNextPath('http://internal.invalid/foo')).toBe('/');
    expect(safeNextPath('//evil.example')).toBe('/');
    expect(safeNextPath('///evil.example')).toBe('/');
    expect(safeNextPath('/\\evil.example')).toBe('/');
    expect(safeNextPath('/t/x\nLocation: https://evil.example')).toBe('/');
    expect(safeNextPath('/t/x\t')).toBe('/');
    expect(safeNextPath('/t/x\u0000')).toBe('/');
    expect(safeNextPath('javascript:alert(1)')).toBe('/');
  });

  it('rejects login paths with and without the base path', () => {
    expect(safeNextPath('/login')).toBe('/');
    expect(safeNextPath('/login?next=/foo')).toBe('/');
    expect(safeNextPath('/login/extra')).toBe('/');
    expect(safeNextPath('/oneapp/login', '/oneapp')).toBe('/');
    expect(safeNextPath('/oneapp/login?next=/t/x', '/oneapp')).toBe('/');
    expect(safeNextPath('/oneapp/login/extra', '/oneapp')).toBe('/');
  });

  it('strips the base path prefix so Next.js does not double-prefix it', () => {
    expect(safeNextPath('/oneapp/t/dns-lookup?x=1', '/oneapp')).toBe('/t/dns-lookup?x=1');
    expect(safeNextPath('/oneapp', '/oneapp')).toBe('/');
    expect(safeNextPath('/oneapplication/foo', '/oneapp')).toBe('/oneapplication/foo');
    expect(safeNextPath('/t/dns-lookup', '/oneapp')).toBe('/t/dns-lookup');
  });

  it('handles a base path with a trailing slash', () => {
    expect(safeNextPath('/oneapp/t/dns-lookup', '/oneapp/')).toBe('/t/dns-lookup');
    expect(safeNextPath('/oneapp/login', '/oneapp/')).toBe('/');
  });
});
