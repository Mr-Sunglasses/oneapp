import { describe, expect, it } from 'vitest';
import { calculateSubnet } from './logic';

describe('subnet calculator', () => {
  it('calculates a typical IPv4 /24', () => {
    const result = calculateSubnet('192.168.1.10/24');
    expect(result).toMatchObject({ ok: true, version: 4, cidr: '192.168.1.10/24', network: '192.168.1.0', mask: '255.255.255.0', firstHost: '192.168.1.1', lastHost: '192.168.1.254', broadcast: '192.168.1.255', totalAddresses: '256', usableHosts: '254' });
  });

  it('handles /31, /32 and /0 IPv4 edge cases', () => {
    expect(calculateSubnet('10.0.0.0/31')).toMatchObject({ ok: true, network: '10.0.0.0', firstHost: '10.0.0.0', lastHost: '10.0.0.1', totalAddresses: '2', usableHosts: '2' });
    expect(calculateSubnet('10.0.0.5/32')).toMatchObject({ ok: true, totalAddresses: '1', usableHosts: '1' });
    expect(calculateSubnet('10.0.0.5/0')).toMatchObject({ ok: true, network: '0.0.0.0', broadcast: '255.255.255.255', totalAddresses: '4,294,967,296' });
  });

  it('calculates IPv6 subnets with large counts', () => {
    const result = calculateSubnet('2001:db8::1/32');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.version).toBe(6);
    expect(result.network).toBe('2001:db8::');
    expect(result.broadcast).toBeNull();
    expect(result.totalAddresses).toBe('79,228,162,514,264,337,593,543,950,336');
  });

  it('handles IPv6 /127, /128 and normal prefixes', () => {
    expect(calculateSubnet('2001:db8::1/128')).toMatchObject({
      ok: true,
      network: '2001:db8::1',
      firstHost: '2001:db8::1',
      lastHost: '2001:db8::1',
      totalAddresses: '1',
      usableHosts: '1',
    });
    expect(calculateSubnet('2001:db8::/127')).toMatchObject({
      ok: true,
      network: '2001:db8::',
      firstHost: '2001:db8::',
      lastHost: '2001:db8::1',
      totalAddresses: '2',
      usableHosts: '2',
    });
    expect(calculateSubnet('2001:db8::1/127')).toMatchObject({
      ok: true,
      network: '2001:db8::',
      firstHost: '2001:db8::',
      lastHost: '2001:db8::1',
      totalAddresses: '2',
      usableHosts: '2',
    });
    expect(calculateSubnet('2001:db8::/64')).toMatchObject({
      ok: true,
      network: '2001:db8::',
      firstHost: '2001:db8::1',
      lastHost: '2001:db8::ffff:ffff:ffff:ffff',
    });
  });

  it('rejects malformed input', () => {
    expect(calculateSubnet('').ok).toBe(false);
    expect(calculateSubnet('192.168.1.1').ok).toBe(false);
    expect(calculateSubnet('300.1.1.1/24').ok).toBe(false);
    expect(calculateSubnet('192.168.1.1/33').ok).toBe(false);
  });
});
