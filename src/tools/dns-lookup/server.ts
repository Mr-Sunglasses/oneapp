import { Resolver } from 'node:dns/promises';
import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  DEFAULT_DNS_TYPES,
  describeDnsError,
  DNS_RECORD_TYPES,
  normalizeDomain,
  type DnsLookupResponse,
  type DnsRecordType,
  type DnsResults,
} from './logic';

export const dnsLookupSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(300)
    .superRefine((value, context) => {
      const domain = normalizeDomain(value);
      if (!domain.ok) context.addIssue({ code: 'custom', message: domain.error });
    }),
  types: z.array(z.enum(DNS_RECORD_TYPES)).min(1).max(DNS_RECORD_TYPES.length).optional(),
});

export type DnsLookupInput = z.infer<typeof dnsLookupSchema>;

/** The subset of node:dns Resolver we use, so tests can inject a fake. */
export type ResolverLike = {
  resolve4(hostname: string): Promise<string[]>;
  resolve6(hostname: string): Promise<string[]>;
  resolveMx(hostname: string): Promise<Array<{ exchange: string; priority: number }>>;
  resolveTxt(hostname: string): Promise<string[][]>;
  resolveNs(hostname: string): Promise<string[]>;
  resolveCname(hostname: string): Promise<string[]>;
  resolveSoa(hostname: string): Promise<Record<string, unknown>>;
  resolveCaa(hostname: string): Promise<Array<Record<string, unknown>>>;
  resolveSrv(hostname: string): Promise<Array<{ name: string; port: number; priority: number; weight: number }>>;
};

function errorCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : undefined;
}

export async function performDnsLookup(
  name: string,
  types: DnsRecordType[],
  resolver: ResolverLike,
): Promise<DnsLookupResponse> {
  const started = Date.now();
  const results: DnsResults = {};
  const errors: Partial<Record<DnsRecordType, string>> = {};

  const tasks = types.map(async (type) => {
    try {
      switch (type) {
        case 'A':
          results.A = await resolver.resolve4(name);
          break;
        case 'AAAA':
          results.AAAA = await resolver.resolve6(name);
          break;
        case 'MX':
          results.MX = (await resolver.resolveMx(name)).map((record) => ({ exchange: record.exchange, priority: record.priority }));
          break;
        case 'TXT':
          results.TXT = await resolver.resolveTxt(name);
          break;
        case 'NS':
          results.NS = await resolver.resolveNs(name);
          break;
        case 'CNAME':
          results.CNAME = await resolver.resolveCname(name);
          break;
        case 'SOA': {
          const soa = await resolver.resolveSoa(name);
          results.SOA = {
            nsname: String(soa.nsname ?? ''),
            hostmaster: String(soa.hostmaster ?? ''),
            serial: Number(soa.serial ?? 0),
            refresh: Number(soa.refresh ?? 0),
            retry: Number(soa.retry ?? 0),
            expire: Number(soa.expire ?? 0),
            minttl: Number(soa.minttl ?? 0),
          };
          break;
        }
        case 'CAA': {
          const records = await resolver.resolveCaa(name);
          results.CAA = records.map((record) => ({
            critical: Number(record.critical ?? 0),
            ...(typeof record.issue === 'string' ? { issue: record.issue } : {}),
            ...(typeof record.issuewild === 'string' ? { issuewild: record.issuewild } : {}),
            ...(typeof record.iodef === 'string' ? { iodef: record.iodef } : {}),
          }));
          break;
        }
        case 'SRV':
          results.SRV = (await resolver.resolveSrv(name)).map((record) => ({
            name: record.name,
            port: record.port,
            priority: record.priority,
            weight: record.weight,
          }));
          break;
      }
    } catch (error) {
      errors[type] = describeDnsError(errorCode(error));
    }
  });

  await Promise.all(tasks);
  return { name, elapsedMs: Date.now() - started, results, errors };
}

/** Run a lookup while wiring the request signal to resolver cancellation. */
export async function performDnsLookupWithSignal(
  name: string,
  types: DnsRecordType[],
  resolver: ResolverLike,
  signal?: AbortSignal,
): Promise<DnsLookupResponse> {
  const cancelable = resolver as ResolverLike & { cancel?: () => void };
  if (signal?.aborted) {
    cancelable.cancel?.();
    throw new Error('DNS lookup was cancelled.');
  }
  const onAbort = () => cancelable.cancel?.();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await performDnsLookup(name, types, resolver);
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
}

const lookup = {
  schema: dnsLookupSchema,
  async handler(input: DnsLookupInput, { config, signal }: ServerToolContext): Promise<DnsLookupResponse> {
    const domain = normalizeDomain(input.name);
    if (!domain.ok) throw new Error(domain.error);
    const resolver = new Resolver({ timeout: 5000, tries: 2 }) as unknown as ResolverLike;
    if (config.dnsResolvers.length > 0) {
      try {
        (resolver as unknown as Resolver).setServers(config.dnsResolvers);
      } catch {
        throw new Error('DNS_RESOLVERS contains an invalid server address');
      }
    }
    const types = input.types && input.types.length > 0 ? [...new Set(input.types)] : [...DEFAULT_DNS_TYPES];
    return performDnsLookupWithSignal(domain.name, types, resolver, signal);
  },
};

const serverModule: ServerToolModule = { lookup };
export default serverModule;
