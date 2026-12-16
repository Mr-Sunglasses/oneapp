import 'server-only';
import { toolsBySlug } from '@/tools/registry';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { authRequired, isAuthenticated } from '@/lib/server/auth';
import { getClientIp } from '@/lib/server/headers';
import { getRateLimiter } from '@/lib/server/rate-limit';
import { log } from '@/lib/server/log';
import type { ToolMeta } from '@/tools/_types';

export const DEFAULT_MAX_BODY_BYTES = 64 * 1024;

export type GuardSuccess = {
  ok: true;
  meta: ToolMeta;
  config: ReturnType<typeof getServerConfig>;
  ip: string;
  release: () => void;
};

export type GuardFailure = { ok: false; response: Response };

function jsonError(status: number, error: string, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders },
  });
}

/**
 * One guard for every server tool call (plan section 7.6): tool exists and is
 * enabled, auth, rate limit, concurrency cap. Input validation, body limit and
 * timeout are applied by the dispatcher directly afterwards.
 */
export async function guardServerTool(request: Request, slug: string): Promise<GuardSuccess | GuardFailure> {
  const meta = toolsBySlug.get(slug);
  if (!meta || meta.runtime === 'client') {
    return { ok: false, response: jsonError(404, 'Tool not found') };
  }

  const config = getServerConfig();
  if (!isToolEnabled(meta, config)) {
    // No distinction between disabled and missing: less information for abusers.
    return { ok: false, response: jsonError(404, 'Tool not found') };
  }

  if (authRequired(config, 'server-tool')) {
    const signedIn = await isAuthenticated(config, request.headers);
    if (!signedIn) return { ok: false, response: jsonError(401, 'Authentication required') };
  }

  const ip = getClientIp(request.headers, config.trustProxyHops, config.clientIpHeader);
  const limiter = getRateLimiter(config.rateLimitPerMin, config.globalRateLimitPerMin, config.globalConcurrency);
  const limited = limiter.consume(ip);
  if (!limited.ok) {
    log('warn', 'rate limited', { tool: slug });
    return {
      ok: false,
      response: jsonError(429, 'Too many requests. Try again shortly.', {
        'Retry-After': String(limited.retryAfterSeconds),
      }),
    };
  }

  const release = limiter.enter();
  if (!release) {
    log('warn', 'concurrency cap reached', { tool: slug });
    return { ok: false, response: jsonError(503, 'Server is busy. Try again shortly.', { 'Retry-After': '2' }) };
  }

  return { ok: true, meta, config, ip, release };
}

export async function readBodyWithLimit(request: Request, maxBytes: number): Promise<string> {
  const declared = Number.parseInt(request.headers.get('content-length') ?? '', 10);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new BodyTooLargeError();
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  }
  const buffer = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(buffer);
}

export class BodyTooLargeError extends Error {
  constructor() {
    super('Request body is too large');
    this.name = 'BodyTooLargeError';
  }
}
