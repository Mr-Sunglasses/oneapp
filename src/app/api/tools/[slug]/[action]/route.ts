import { NextResponse } from 'next/server';
import {
  BodyTooLargeError,
  DEFAULT_MAX_BODY_BYTES,
  guardServerTool,
  readBodyWithLimit,
} from '@/lib/server/guard';
import { isSameOriginRequest } from '@/lib/server/headers';
import { serverTools } from '@/tools/registry.server';
import { log } from '@/lib/server/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TOOL_TIMEOUT_MS = 12_000;

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string; action: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-site request rejected' }, { status: 403 });
  }
  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return NextResponse.json({ error: 'Content-Type must be application/json' }, { status: 415 });
  }

  const { slug, action } = await context.params;
  const started = Date.now();
  const guard = await guardServerTool(request, slug);
  if (!guard.ok) return guard.response;
  const { release, config, ip } = guard;

  let releaseDeferred = false;
  try {
    const toolModule = Object.hasOwn(serverTools, slug) ? serverTools[slug] : undefined;
    const entry = toolModule && Object.hasOwn(toolModule, action) ? toolModule[action] : undefined;
    if (!entry) {
      return NextResponse.json({ error: 'Unknown action' }, { status: 404 });
    }

    const maxBytes = entry.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
    let raw: string;
    try {
      raw = await readBodyWithLimit(request, maxBytes);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: 'Request body is too large' }, { status: 413 });
      }
      throw error;
    }

    let body: unknown = {};
    if (raw.trim()) {
      try {
        body = JSON.parse(raw);
      } catch {
        return NextResponse.json({ error: 'Body must be valid JSON' }, { status: 400 });
      }
    }

    const parsed = entry.schema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json(
        { error: issue ? `${issue.path.join('.') || 'input'}: ${issue.message}` : 'Invalid input' },
        { status: 400 },
      );
    }

    const controller = new AbortController();
    const handlerPromise = Promise.resolve().then(() =>
      entry.handler(parsed.data, { config, ip, signal: controller.signal }),
    );
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        reject(new Error('Tool timed out'));
      }, TOOL_TIMEOUT_MS);
    });
    try {
      const result = await Promise.race([handlerPromise, timeout]);
      log('info', 'server tool ok', { tool: slug, action, ms: Date.now() - started });
      return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
    } finally {
      if (timer) clearTimeout(timer);
      if (timedOut) {
        // Keep the concurrency slot held until the underlying handler settles.
        releaseDeferred = true;
        handlerPromise.then(
          () => release(),
          () => release(),
        );
      }
    }
  } catch (error) {
    log('error', 'server tool failed', {
      tool: slug,
      action,
      ms: Date.now() - started,
      reason: error instanceof Error ? error.message.slice(0, 200) : 'unknown',
    });
    return NextResponse.json({ error: 'Lookup failed. Check the input and try again.' }, { status: 502 });
  } finally {
    if (!releaseDeferred) release();
  }
}
