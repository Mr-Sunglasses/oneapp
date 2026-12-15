import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  SafeFetchError,
  safeFetch,
  type SafeFetchOptions,
  type SafeFetchResult,
} from '@/lib/server/safe-fetch';
import {
  decodeHtmlBody,
  describeFetchError,
  isHtmlContentType,
  MAX_URL_LENGTH,
  parseContentType,
  parseLinkPreview,
  validateHttpUrl,
  type LinkPreviewResponse,
} from './logic';

export const linkPreviewSchema = z.object({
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

export type LinkPreviewInput = z.infer<typeof linkPreviewSchema>;

export type LinkPreviewFetcher = (url: string, options: SafeFetchOptions) => Promise<SafeFetchResult>;

export const LINK_PREVIEW_MAX_BYTES = 256 * 1024;
export const LINK_PREVIEW_TIMEOUT_MS = 8000;
export const LINK_PREVIEW_MAX_REDIRECTS = 3;

export type LinkPreviewOptions = {
  allowPrivateTargets: boolean;
  signal?: AbortSignal;
};

/** Fetch an HTML page through safeFetch and extract its preview metadata. */
export async function performLinkPreview(
  rawUrl: string,
  fetcher: LinkPreviewFetcher,
  options: LinkPreviewOptions,
): Promise<LinkPreviewResponse> {
  const validation = validateHttpUrl(rawUrl);
  if (!validation.ok) throw new Error(validation.error);
  const requestedUrl = validation.url.href;
  const started = Date.now();

  let result: SafeFetchResult;
  try {
    result = await fetcher(requestedUrl, {
      allowPrivateTargets: options.allowPrivateTargets,
      maxRedirects: LINK_PREVIEW_MAX_REDIRECTS,
      maxBytes: LINK_PREVIEW_MAX_BYTES,
      timeoutMs: LINK_PREVIEW_TIMEOUT_MS,
      method: 'GET',
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof SafeFetchError) throw new Error(describeFetchError(error.code));
    throw new Error('The preview failed. Check the URL and try again.');
  }

  const contentTypeHeader = result.headers['content-type'] ?? '';
  const parsedType = parseContentType(contentTypeHeader);
  if (!isHtmlContentType(contentTypeHeader)) {
    const label = parsedType.mime || 'an unknown content type';
    throw new Error(`That URL returned ${label}, not an HTML page.`);
  }

  const html = decodeHtmlBody(result.body, contentTypeHeader);
  const preview = parseLinkPreview(html, result.finalUrl);
  return {
    requestedUrl,
    finalUrl: result.finalUrl.slice(0, MAX_URL_LENGTH),
    status: result.status,
    elapsedMs: Date.now() - started,
    fetchedBytes: result.body.byteLength,
    contentType: parsedType.mime,
    ...(parsedType.charset ? { charset: parsedType.charset } : {}),
    ...preview,
  };
}

const inspect = {
  schema: linkPreviewSchema,
  async handler(input: LinkPreviewInput, { config, signal }: ServerToolContext): Promise<LinkPreviewResponse> {
    return performLinkPreview(input.url, safeFetch, {
      allowPrivateTargets: config.allowPrivateTargets,
      signal,
    });
  },
};

const serverModule: ServerToolModule = { inspect };
export default serverModule;
