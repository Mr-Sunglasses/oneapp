import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  SafeFetchError,
  safeFetch,
  type SafeFetchOptions,
  type SafeFetchResult,
} from '@/lib/server/safe-fetch';
import {
  describeFetchError,
  findHeader,
  MAX_URL_LENGTH,
  sanitizeHeaders,
  validateHttpUrl,
  type HttpCheckMethod,
  type HttpCheckResponse,
} from './logic';

export const httpCheckSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, 'Enter a URL.')
    .max(MAX_URL_LENGTH, `URLs must be ${MAX_URL_LENGTH} characters or fewer.`)
    .superRefine((value, context) => {
      const result = validateHttpUrl(value);
      if (!result.ok) context.addIssue({ code: 'custom', message: result.error });
    }),
  method: z.enum(['GET', 'HEAD']).optional(),
});

export type HttpCheckInput = z.infer<typeof httpCheckSchema>;

export type HttpCheckFetcher = (url: string, options: SafeFetchOptions) => Promise<SafeFetchResult>;

export const HTTP_CHECK_MAX_BYTES = 128 * 1024;
export const HTTP_CHECK_TIMEOUT_MS = 8000;
export const HTTP_CHECK_MAX_REDIRECTS = 3;

export type HttpCheckOptions = {
  allowPrivateTargets: boolean;
  method?: HttpCheckMethod;
  signal?: AbortSignal;
};

/** Fetch status and headers through safeFetch. Injected in tests, never hits the network. */
export async function performHttpCheck(
  rawUrl: string,
  fetcher: HttpCheckFetcher,
  options: HttpCheckOptions,
): Promise<HttpCheckResponse> {
  const validation = validateHttpUrl(rawUrl);
  if (!validation.ok) throw new Error(validation.error);
  const requestedUrl = validation.url.href;
  const method = options.method ?? 'GET';
  const started = Date.now();

  let result: SafeFetchResult;
  try {
    result = await fetcher(requestedUrl, {
      allowPrivateTargets: options.allowPrivateTargets,
      maxRedirects: HTTP_CHECK_MAX_REDIRECTS,
      maxBytes: HTTP_CHECK_MAX_BYTES,
      timeoutMs: HTTP_CHECK_TIMEOUT_MS,
      method,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof SafeFetchError) throw new Error(describeFetchError(error.code));
    throw new Error('The check failed. Check the URL and try again.');
  }

  const headers = sanitizeHeaders(result.headers);
  const contentType = findHeader(headers, 'content-type');
  const server = findHeader(headers, 'server');
  const statusText = result.statusText
    ?.replace(/[\r\n]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 120);
  return {
    requestedUrl,
    finalUrl: result.finalUrl.slice(0, MAX_URL_LENGTH),
    method,
    status: result.status,
    ...(statusText ? { statusText } : {}),
    elapsedMs: Date.now() - started,
    redirects: result.redirects
      .slice(0, HTTP_CHECK_MAX_REDIRECTS)
      .map((redirect) => redirect.slice(0, MAX_URL_LENGTH)),
    headers,
    ...(contentType ? { contentType: contentType.slice(0, 200) } : {}),
    ...(server ? { server: server.slice(0, 200) } : {}),
    bodyBytes: result.body.byteLength,
  };
}

const check = {
  schema: httpCheckSchema,
  async handler(input: HttpCheckInput, { config, signal }: ServerToolContext): Promise<HttpCheckResponse> {
    return performHttpCheck(input.url, safeFetch, {
      allowPrivateTargets: config.allowPrivateTargets,
      method: input.method ?? 'GET',
      signal,
    });
  },
};

const serverModule: ServerToolModule = { check };
export default serverModule;
