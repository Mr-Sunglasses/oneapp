import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  SafeFetchError,
  safeFetch,
  type SafeFetchOptions,
  type SafeFetchResult,
} from '@/lib/server/safe-fetch';
import {
  buildTraceHops,
  describeFetchError,
  MAX_URL_LENGTH,
  validateHttpUrl,
  type RedirectTraceResponse,
} from './logic';

export const redirectTracerSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, 'Enter a URL.')
    .max(MAX_URL_LENGTH, `URLs must be ${MAX_URL_LENGTH} characters or fewer.`)
    .superRefine((value, context) => {
      const result = validateHttpUrl(value);
      if (!result.ok) context.addIssue({ code: 'custom', message: result.error });
    }),
});

export type RedirectTracerInput = z.infer<typeof redirectTracerSchema>;

export type RedirectTracerFetcher = (url: string, options: SafeFetchOptions) => Promise<SafeFetchResult>;

export const REDIRECT_TRACE_MAX_REDIRECTS = 8;
export const REDIRECT_TRACE_MAX_BYTES = 128 * 1024;
export const REDIRECT_TRACE_TIMEOUT_MS = 8000;

export type RedirectTraceOptions = {
  allowPrivateTargets: boolean;
  signal?: AbortSignal;
};

/**
 * Fetch through safeFetch and return the full hop chain. If the redirect limit
 * is reached, safeFetch attaches the completed hops to its error and we return
 * a truncated but useful trace instead of discarding it.
 */
export async function performRedirectTrace(
  rawUrl: string,
  fetcher: RedirectTracerFetcher,
  options: RedirectTraceOptions,
): Promise<RedirectTraceResponse> {
  const validation = validateHttpUrl(rawUrl);
  if (!validation.ok) throw new Error(validation.error);
  const requestedUrl = validation.url.href;
  const started = Date.now();

  try {
    const result = await fetcher(requestedUrl, {
      allowPrivateTargets: options.allowPrivateTargets,
      maxRedirects: REDIRECT_TRACE_MAX_REDIRECTS,
      maxBytes: REDIRECT_TRACE_MAX_BYTES,
      timeoutMs: REDIRECT_TRACE_TIMEOUT_MS,
      method: 'GET',
      discardBody: true,
      signal: options.signal,
    });
    const rawHops =
      result.hops && result.hops.length > 0
        ? result.hops
        : [{ url: result.finalUrl || requestedUrl, status: result.status }];
    const hops = buildTraceHops(rawHops);
    return {
      requestedUrl,
      finalUrl: result.finalUrl.slice(0, MAX_URL_LENGTH),
      hops,
      totalRedirects: result.redirects.length,
      elapsedMs: Date.now() - started,
      truncated: false,
    };
  } catch (error) {
    if (error instanceof SafeFetchError) {
      if (error.code === 'too-many-redirects' && error.hops && error.hops.length > 0) {
        const hops = buildTraceHops(error.hops);
        const last = hops[hops.length - 1];
        return {
          requestedUrl,
          finalUrl: last?.resolvedLocation ?? last?.url ?? requestedUrl,
          hops,
          totalRedirects: Math.max(0, hops.length - 1),
          elapsedMs: Date.now() - started,
          truncated: true,
        };
      }
      throw new Error(describeFetchError(error.code));
    }
    throw new Error('The redirect trace failed. Check the URL and try again.');
  }
}

const trace = {
  schema: redirectTracerSchema,
  async handler(input: RedirectTracerInput, { config, signal }: ServerToolContext): Promise<RedirectTraceResponse> {
    return performRedirectTrace(input.url, safeFetch, {
      allowPrivateTargets: config.allowPrivateTargets,
      signal,
    });
  },
};

const serverModule: ServerToolModule = { trace };
export default serverModule;
