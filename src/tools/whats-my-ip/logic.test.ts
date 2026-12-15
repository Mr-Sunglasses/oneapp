import { describe, expect, it } from 'vitest';
import {
  buildIpResponse,
  classifyIp,
  formatIpResponse,
  IP_FAMILY_LABELS,
  isIpv4,
  isIpv6,
} from './logic';

describe("what's my IP logic", () => {
  it('classifies IPv4, IPv6 and invalid values', () => {
    expect(isIpv4('203.0.113.7')).toBe(true);
    expect(isIpv4('0.0.0.0')).toBe(true);
    expect(isIpv4('255.255.255.255')).toBe(true);
    expect(isIpv4('256.0.0.1')).toBe(false);
    expect(isIpv4('1.2.3')).toBe(false);
    expect(isIpv4('01.2.3.4')).toBe(false);

    expect(isIpv6('2001:db8::1')).toBe(true);
    expect(isIpv6('::1')).toBe(true);
    expect(isIpv6('::ffff:192.0.2.1')).toBe(true);
    expect(isIpv6('fe80::1%eth0')).toBe(false);
    expect(isIpv6('1:2:3:4:5:6:7:8:9')).toBe(false);
    expect(isIpv6('a::b::c')).toBe(false);

    expect(classifyIp('192.0.2.10')).toBe('ipv4');
    expect(classifyIp(' 2001:db8::1 ')).toBe('ipv6');
    expect(classifyIp('[2001:db8::1]')).toBe('ipv6');
    expect(classifyIp('unknown')).toBe('unknown');
    expect(classifyIp('example.com')).toBe('unknown');
    expect(classifyIp('')).toBe('unknown');
  });

  it('builds a known response with family and proxy flag', () => {
    const response = buildIpResponse('203.0.113.7', true, Date.parse('2026-01-01T00:00:00Z'));
    expect(response).toEqual({
      known: true,
      ip: '203.0.113.7',
      family: 'ipv4',
      trustProxy: true,
      checkedAt: '2026-01-01T00:00:00.000Z',
    });
    expect(buildIpResponse('2001:db8::1', false, 0).family).toBe('ipv6');
  });

  it('explains when the address is not known', () => {
    const response = buildIpResponse('unknown', false, 0);
    expect(response.known).toBe(false);
    expect(response.ip).toBe('');
    expect(response.family).toBe('unknown');
    expect(response.trustProxy).toBe(false);
    expect(response.message).toContain('could not determine');
    expect(buildIpResponse('not-an-ip', true, 0).known).toBe(false);
    expect(buildIpResponse('  ', true, 0).known).toBe(false);
  });

  it('formats a copyable answer', () => {
    const known = formatIpResponse(buildIpResponse('203.0.113.7', true, 0));
    expect(known).toContain('Your IP address: 203.0.113.7');
    expect(known).toContain('Family: IPv4');
    expect(known).toContain('Trusted proxy configured: yes');
    expect(IP_FAMILY_LABELS).toEqual({ ipv4: 'IPv4', ipv6: 'IPv6', unknown: 'Unknown' });

    const unknown = formatIpResponse(buildIpResponse('unknown', false, 0));
    expect(unknown).toContain("What's my IP");
    expect(unknown).toContain('could not determine');
  });
});
