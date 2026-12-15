import { safeFetch } from '@/lib/server/safe-fetch';
import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import { normalizeDomain, parseRdapDomain, type DomainLookupResponse } from './logic';

export const domainLookupSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(300)
    .superRefine((value, context) => {
      const domain = normalizeDomain(value);
      if (!domain.ok) context.addIssue({ code: 'custom', message: domain.error });
    }),
});

export type DomainLookupInput = z.infer<typeof domainLookupSchema>;

export type RdapFetchOptions = {
  allowPrivateTargets: boolean;
  maxRedirects: number;
  maxBytes: number;
  timeoutMs: number;
  signal?: AbortSignal;
};

export type RdapFetchResponse = { status: number; body: Uint8Array };

export type RdapFetcher = (url: string, options: RdapFetchOptions) => Promise<RdapFetchResponse>;

export type DomainLookupOptions = { signal?: AbortSignal; allowPrivateTargets?: boolean };

const RDAP_ENDPOINT = 'https://rdap.org/domain/';
const RDAP_TIMEOUT_MS = 8000;
const RDAP_MAX_BYTES = 512 * 1024;
const RDAP_MAX_REDIRECTS = 5;

/** Short, safe messages for outbound failures; never includes internal details. */
export function describeRdapFetchError(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
  switch (code) {
    case 'timeout':
      return 'The RDAP service did not answer in time. Try again shortly.';
    case 'blocked-address':
      return 'That name points to a private or reserved address, so the lookup was blocked.';
    case 'too-many-redirects':
      return 'The RDAP service redirected too many times.';
    case 'too-large':
      return 'The RDAP service returned more data than this tool accepts.';
    case 'invalid-url':
      return 'The RDAP service returned an invalid redirect.';
    case 'network':
      return 'Could not reach the RDAP service. Try again shortly.';
    default:
      return 'Could not reach the RDAP service. Try again shortly.';
  }
}

/**
 * Look a domain up in RDAP. rdap.org redirects to the authoritative registry,
 * and safeFetch re-validates every redirect hop against private ranges.
 */
export async function performDomainLookup(
  name: string,
  fetcher: RdapFetcher = safeFetch,
  options: DomainLookupOptions = {},
): Promise<DomainLookupResponse> {
  const started = Date.now();
  const domain = normalizeDomain(name);
  if (!domain.ok) throw new Error(domain.error);

  let response: RdapFetchResponse;
  try {
    response = await fetcher(`${RDAP_ENDPOINT}${encodeURIComponent(domain.name)}`, {
      allowPrivateTargets: options.allowPrivateTargets ?? false,
      maxRedirects: RDAP_MAX_REDIRECTS,
      maxBytes: RDAP_MAX_BYTES,
      timeoutMs: RDAP_TIMEOUT_MS,
      signal: options.signal,
    });
  } catch (error) {
    return {
      found: false,
      name: domain.name,
      message: describeRdapFetchError(error),
      elapsedMs: Date.now() - started,
    };
  }

  const elapsedMs = Date.now() - started;
  if (response.status === 404) {
    return {
      found: false,
      name: domain.name,
      message: 'No RDAP data was found for this domain. It may be unregistered, or its registry may not publish RDAP data.',
      elapsedMs,
    };
  }
  if (response.status === 429) {
    return {
      found: false,
      name: domain.name,
      message: 'The RDAP service is rate limiting requests. Try again shortly.',
      elapsedMs,
    };
  }
  if (response.status < 200 || response.status >= 300) {
    return {
      found: false,
      name: domain.name,
      message: `The RDAP service returned an error (HTTP ${response.status}).`,
      elapsedMs,
    };
  }

  let payload: unknown;
  try {
    const text = new TextDecoder().decode(response.body);
    payload = JSON.parse(text) as unknown;
  } catch {
    return {
      found: false,
      name: domain.name,
      message: 'The RDAP service returned a response that is not valid JSON.',
      elapsedMs,
    };
  }

  const data = parseRdapDomain(payload, domain.name);
  if (!data) {
    return {
      found: false,
      name: domain.name,
      message: 'The RDAP service did not return domain registration data.',
      elapsedMs,
    };
  }

  return { found: true, data, elapsedMs };
}

const lookup = {
  schema: domainLookupSchema,
  async handler(input: DomainLookupInput, { config, signal }: ServerToolContext): Promise<DomainLookupResponse> {
    return performDomainLookup(input.name, safeFetch, { signal, allowPrivateTargets: config.allowPrivateTargets });
  },
};

const serverModule: ServerToolModule = { lookup };
export default serverModule;
