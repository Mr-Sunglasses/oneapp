import { Resolver } from 'node:dns/promises';
import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  describeEmailDnsError,
  isMissingDnsError,
  joinTxtChunks,
  normalizeDomain,
  parseDkim,
  parseDmarc,
  parseSpf,
  summarizeChecks,
  type DkimCheck,
  type DmarcCheck,
  type EmailDnsResponse,
  type MxCheck,
  type SpfCheck,
} from './logic';

export const emailDnsSchema = z.object({
  domain: z
    .string()
    .min(1)
    .max(300)
    .superRefine((value, context) => {
      const domain = normalizeDomain(value);
      if (!domain.ok) context.addIssue({ code: 'custom', message: domain.error });
    }),
  selector: z
    .string()
    .max(63)
    .optional()
    .superRefine((value, context) => {
      if (value === undefined) return;
      const selector = value.trim();
      if (!selector) return;
      if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(selector)) {
        context.addIssue({
          code: 'custom',
          message: 'Enter one DKIM selector label, for example default or selector1, or leave it blank to skip DKIM.',
        });
      }
    }),
});

export type EmailDnsInput = z.infer<typeof emailDnsSchema>;

/** The subset of node:dns Resolver we use, so tests can inject a fake. */
export type ResolverLike = {
  resolveMx(hostname: string): Promise<Array<{ exchange: string; priority: number }>>;
  resolveTxt(hostname: string): Promise<string[][]>;
};

function errorCode(error: unknown): string | undefined {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : undefined;
}

async function checkMx(domain: string, resolver: ResolverLike): Promise<MxCheck> {
  try {
    const records = (await resolver.resolveMx(domain))
      .map((record) => ({ exchange: record.exchange, priority: record.priority }))
      .sort((a, b) => a.priority - b.priority);
    if (records.length === 0) {
      return { status: 'missing', records: [], message: 'No MX records were found, so this domain cannot receive email directly.' };
    }
    return { status: 'pass', records };
  } catch (error) {
    const code = errorCode(error);
    if (isMissingDnsError(code)) {
      return { status: 'missing', records: [], message: 'No MX records were found, so this domain cannot receive email directly.' };
    }
    return { status: 'error', records: [], message: describeEmailDnsError(code) };
  }
}

async function checkSpf(domain: string, resolver: ResolverLike): Promise<SpfCheck> {
  try {
    const records = joinTxtChunks(await resolver.resolveTxt(domain)).filter((record) => /^v=spf1(?:\s|$)/i.test(record.trim()));
    if (records.length === 0) {
      return {
        status: 'missing',
        records: [],
        issues: [],
        message: 'No SPF record was found at the domain root, so senders are not told which servers may send mail.',
      };
    }
    const parsed = records.map((record) => parseSpf(record));
    const issues = [...new Set(parsed.flatMap((item) => item.issues))];
    if (records.length > 1) issues.unshift('More than one SPF record was found; receivers may ignore all of them.');
    return {
      status: issues.length > 0 ? 'issue' : 'pass',
      records,
      ...(parsed[0]?.all ? { all: parsed[0].all } : {}),
      issues,
    };
  } catch (error) {
    const code = errorCode(error);
    if (isMissingDnsError(code)) {
      return {
        status: 'missing',
        records: [],
        issues: [],
        message: 'No SPF record was found at the domain root, so senders are not told which servers may send mail.',
      };
    }
    return { status: 'error', records: [], issues: [], message: describeEmailDnsError(code) };
  }
}

async function checkDmarc(domain: string, resolver: ResolverLike): Promise<DmarcCheck> {
  try {
    const records = joinTxtChunks(await resolver.resolveTxt(`_dmarc.${domain}`)).filter((record) =>
      /^v=DMARC1(?:\s*;|\s*$)/i.test(record.trim()),
    );
    if (records.length === 0) {
      return {
        status: 'missing',
        rua: [],
        issues: [],
        message: 'No DMARC record was found at _dmarc, so there is no domain-level policy.',
      };
    }
    const parsed = parseDmarc(records[0]!);
    const issues = [...parsed.issues];
    if (records.length > 1) issues.unshift('More than one DMARC record was found; receivers may ignore all of them.');
    return {
      status: issues.length > 0 ? 'issue' : 'pass',
      record: records[0]!,
      ...(parsed.policy ? { policy: parsed.policy } : {}),
      ...(parsed.subdomainPolicy ? { subdomainPolicy: parsed.subdomainPolicy } : {}),
      rua: parsed.rua,
      ...(parsed.pct !== undefined ? { pct: parsed.pct } : {}),
      issues,
    };
  } catch (error) {
    const code = errorCode(error);
    if (isMissingDnsError(code)) {
      return {
        status: 'missing',
        rua: [],
        issues: [],
        message: 'No DMARC record was found at _dmarc, so there is no domain-level policy.',
      };
    }
    return { status: 'error', rua: [], issues: [], message: describeEmailDnsError(code) };
  }
}

async function checkDkim(domain: string, selector: string | null, resolver: ResolverLike): Promise<DkimCheck> {
  if (!selector) {
    return {
      status: 'skipped',
      selector: null,
      issues: [],
      message: 'Enter a selector to check DKIM. Common values are default and selector1.',
    };
  }
  const name = `${selector}._domainkey.${domain}`;
  try {
    const records = joinTxtChunks(await resolver.resolveTxt(name)).filter((record) => /(?:^|;)\s*p\s*=/i.test(record));
    if (records.length === 0) {
      return {
        status: 'missing',
        selector,
        issues: [],
        message: `No DKIM key was found at ${name}. Check the selector, or ask your mail provider for it.`,
      };
    }
    const parsed = parseDkim(records[0]!);
    const issues = [...parsed.issues];
    if (records.length > 1) issues.unshift('More than one DKIM key was found for this selector.');
    return {
      status: issues.length > 0 ? 'issue' : 'pass',
      selector,
      record: records[0]!,
      ...(parsed.keyType ? { keyType: parsed.keyType } : {}),
      ...(parsed.keyBytes !== undefined ? { keyBytes: parsed.keyBytes } : {}),
      issues,
    };
  } catch (error) {
    const code = errorCode(error);
    if (isMissingDnsError(code)) {
      return {
        status: 'missing',
        selector,
        issues: [],
        message: `No DKIM key was found at ${name}. Check the selector, or ask your mail provider for it.`,
      };
    }
    return { status: 'error', selector, issues: [], message: describeEmailDnsError(code) };
  }
}

/** Run every check in parallel; one failing lookup never fails the whole result. */
export async function performEmailDnsCheck(
  domain: string,
  selector: string | null,
  resolver: ResolverLike,
): Promise<EmailDnsResponse> {
  const started = Date.now();
  const target = normalizeDomain(domain);
  if (!target.ok) throw new Error(target.error);
  const cleanSelector = selector?.trim() || null;

  const [mx, spf, dmarc, dkim] = await Promise.all([
    checkMx(target.name, resolver),
    checkSpf(target.name, resolver),
    checkDmarc(target.name, resolver),
    checkDkim(target.name, cleanSelector, resolver),
  ]);

  return {
    domain: target.name,
    selector: cleanSelector,
    elapsedMs: Date.now() - started,
    mx,
    spf,
    dmarc,
    dkim,
    summary: summarizeChecks([mx, spf, dmarc, dkim]),
  };
}

const check = {
  schema: emailDnsSchema,
  async handler(input: EmailDnsInput, { config, signal }: ServerToolContext): Promise<EmailDnsResponse> {
    const domain = normalizeDomain(input.domain);
    if (!domain.ok) throw new Error(domain.error);

    const resolver = new Resolver({ timeout: 5000, tries: 2 });
    if (config.dnsResolvers.length > 0) {
      try {
        resolver.setServers(config.dnsResolvers);
      } catch {
        throw new Error('DNS_RESOLVERS contains an invalid server address');
      }
    }
    if (signal?.aborted) {
      resolver.cancel();
      throw new Error('DNS check was cancelled.');
    }
    const onAbort = () => resolver.cancel();
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      return await performEmailDnsCheck(domain.name, input.selector ?? null, resolver as unknown as ResolverLike);
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  },
};

const serverModule: ServerToolModule = { check };
export default serverModule;
