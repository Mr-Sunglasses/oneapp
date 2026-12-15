import { describe, expect, it } from 'vitest';
import serverModule, {
  performDnsLookup,
  performDnsLookupWithSignal,
  type ResolverLike,
} from '@/tools/dns-lookup/server';

function fakeResolver(overrides: Partial<ResolverLike> = {}): ResolverLike {
  return {
    resolve4: async () => ['93.184.216.34'],
    resolve6: async () => ['2606:2800:220:1:248:1893:25c8:1946'],
    resolveMx: async () => [{ exchange: 'mail.example.com', priority: 10 }],
    resolveTxt: async () => [['v=spf1 ', '-all']],
    resolveNs: async () => ['a.iana-servers.net'],
    resolveCname: async () => ['example.com'],
    resolveSoa: async () => ({
      nsname: 'ns.example.com',
      hostmaster: 'hostmaster.example.com',
      serial: 1,
      refresh: 2,
      retry: 3,
      expire: 4,
      minttl: 5,
    }),
    resolveCaa: async () => [{ critical: 0, issue: 'letsencrypt.org' }],
    resolveSrv: async () => [{ name: 'srv.example.com', port: 443, priority: 10, weight: 5 }],
    ...overrides,
  };
}

describe('DNS lookup handler', () => {
  it('collects records of every requested type', async () => {
    const response = await performDnsLookup('example.com', ['A', 'MX', 'TXT', 'CAA'], fakeResolver());
    expect(response.name).toBe('example.com');
    expect(response.results.A).toEqual(['93.184.216.34']);
    expect(response.results.MX).toEqual([{ exchange: 'mail.example.com', priority: 10 }]);
    expect(response.results.TXT).toEqual([['v=spf1 ', '-all']]);
    expect(response.results.CAA).toEqual([{ critical: 0, issue: 'letsencrypt.org' }]);
    expect(response.errors).toEqual({});
    expect(response.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('returns per-type errors without failing the whole lookup', async () => {
    const resolver = fakeResolver({
      resolve6: async () => {
        throw Object.assign(new Error('no data'), { code: 'ENODATA' });
      },
      resolveMx: async () => {
        throw Object.assign(new Error('nxdomain'), { code: 'ENOTFOUND' });
      },
    });
    const response = await performDnsLookup('example.com', ['A', 'AAAA', 'MX'], resolver);
    expect(response.results.A).toEqual(['93.184.216.34']);
    expect(response.errors.AAAA).toContain('No records');
    expect(response.errors.MX).toContain('NXDOMAIN');
    expect(response.results.AAAA).toBeUndefined();
  });

  it('maps unknown errors to a generic message and never leaks internals', async () => {
    const resolver = fakeResolver({
      resolve4: async () => {
        throw Object.assign(new Error('internal stack trace 10.0.0.5'), { code: 'EWHATEVER' });
      },
    });
    const response = await performDnsLookup('example.com', ['A'], resolver);
    expect(response.errors.A).toBe('No records returned.');
    expect(JSON.stringify(response)).not.toContain('10.0.0.5');
  });

  it('cancels the resolver once when the signal aborts mid-flight', async () => {
    let rejectLookup: ((error: unknown) => void) | undefined;
    let cancelCalls = 0;
    const resolver = fakeResolver({
      resolve4: () =>
        new Promise<string[]>((_resolve, reject) => {
          rejectLookup = reject;
        }),
    });
    (resolver as ResolverLike & { cancel: () => void }).cancel = () => {
      cancelCalls += 1;
      rejectLookup?.(Object.assign(new Error('cancelled'), { code: 'ECANCELLED' }));
    };
    const controller = new AbortController();
    const pending = performDnsLookupWithSignal('example.com', ['A'], resolver, controller.signal);
    controller.abort();
    const result = await pending;
    expect(cancelCalls).toBe(1);
    expect(result.errors.A).toBeDefined();
  });

  it('short-circuits when the signal is already aborted', async () => {
    let cancelCalls = 0;
    const resolver = fakeResolver();
    (resolver as ResolverLike & { cancel: () => void }).cancel = () => {
      cancelCalls += 1;
    };
    const controller = new AbortController();
    controller.abort();
    await expect(
      performDnsLookupWithSignal('example.com', ['A'], resolver, controller.signal),
    ).rejects.toThrow(/cancelled/);
    expect(cancelCalls).toBe(1);

    await expect(
      serverModule.lookup.handler(
        { name: 'example.com', types: ['A'] },
        { config: { dnsResolvers: [] }, ip: 'unknown', signal: controller.signal } as never,
      ),
    ).rejects.toThrow(/cancelled/);
  });

  it('removes the abort listener after a completed lookup', async () => {
    let cancelCalls = 0;
    const resolver = fakeResolver();
    (resolver as ResolverLike & { cancel: () => void }).cancel = () => {
      cancelCalls += 1;
    };
    const controller = new AbortController();
    const result = await performDnsLookupWithSignal('example.com', ['A'], resolver, controller.signal);
    expect(result.results.A).toEqual(['93.184.216.34']);
    controller.abort();
    expect(cancelCalls).toBe(0);
  });
});
