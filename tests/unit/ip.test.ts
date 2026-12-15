import { describe, expect, it } from 'vitest';
import { isBlockedAddress, isIpLiteral } from '@/lib/server/ip';

describe('IPv4-compatible IPv6 blocking', () => {
  it.each(['::7f00:1', '::127.0.0.1', '::a00:1', '::808:808', '::10.0.0.5', '0:0:0:0:0:0:7f00:1'])(
    'blocks IPv4-compatible IPv6 %s',
    (ip) => {
      expect(isBlockedAddress(ip)).toBe(true);
    },
  );

  it.each(['2606:4700::1111', '2001:4860:4860::8888', '2a00:1450:4001:800::200e'])(
    'keeps public IPv6 %s allowed',
    (ip) => {
      expect(isBlockedAddress(ip)).toBe(false);
    },
  );

  it('still blocks IPv4-mapped and translated forms', () => {
    expect(isBlockedAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isBlockedAddress('::ffff:0:127.0.0.1')).toBe(true);
  });

  it('respects the private-target opt-in and identifier helper', () => {
    expect(isBlockedAddress('::127.0.0.1', true)).toBe(false);
    expect(isBlockedAddress('2606:4700::1111', true)).toBe(false);
    expect(isIpLiteral('[2606:4700::1111]')).toBe(6);
    expect(isIpLiteral('203.0.113.1')).toBe(4);
    expect(isIpLiteral('not-an-ip')).toBe(0);
  });
});
