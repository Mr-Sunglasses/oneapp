import { describe, expect, it } from 'vitest';
import type { ServerConfig } from '@/lib/server/config';
import whatsMyIp, { performIpLookup, whatsMyIpSchema } from './server';

function configWithTrust(trustProxyHops: number): ServerConfig {
  return { trustProxyHops } as unknown as ServerConfig;
}

describe("what's my IP handler", () => {
  it('returns the client address from the request context', async () => {
    const response = await performIpLookup('203.0.113.7', true, 0);
    expect(response).toEqual({
      known: true,
      ip: '203.0.113.7',
      family: 'ipv4',
      trustProxy: true,
      checkedAt: '1970-01-01T00:00:00.000Z',
    });
    expect(response).not.toHaveProperty('headers');
  });

  it('reports an unknown address with guidance instead of throwing', async () => {
    const response = await performIpLookup('unknown', false, 0);
    expect(response.known).toBe(false);
    expect(response.family).toBe('unknown');
    expect(response.message).toContain('could not determine');
  });

  it('handler reflects whether trusted proxy hops are configured', async () => {
    const trusted = await whatsMyIp.check.handler({}, { config: configWithTrust(2), ip: '2001:db8::1' });
    expect(trusted.known).toBe(true);
    expect(trusted.ip).toBe('2001:db8::1');
    expect(trusted.family).toBe('ipv6');
    expect(trusted.trustProxy).toBe(true);

    const untrusted = await whatsMyIp.check.handler({}, { config: configWithTrust(0), ip: 'unknown' });
    expect(untrusted.known).toBe(false);
    expect(untrusted.trustProxy).toBe(false);
  });

  it('accepts an empty object body and tolerates extra fields', () => {
    expect(whatsMyIpSchema.safeParse({}).success).toBe(true);
    expect(whatsMyIpSchema.safeParse({ unexpected: true }).success).toBe(true);
    expect(whatsMyIpSchema.safeParse(null).success).toBe(false);
  });
});
