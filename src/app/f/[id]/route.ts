import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { NextResponse } from 'next/server';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { getClientIp } from '@/lib/server/headers';
import { log } from '@/lib/server/log';
import { getDownloadRateLimiter } from '@/lib/server/rate-limit';
import { readFileDropFile } from '@/lib/server/server-storage';
import { getToolMeta } from '@/tools/registry';
import { buildContentDisposition, isValidFileDropId, sanitizeMime } from '@/tools/file-drop/logic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TEXT_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function notFoundResponse(): NextResponse {
  return new NextResponse('File not found or expired', { status: 404, headers: TEXT_HEADERS });
}

function rateLimitedResponse(retryAfterSeconds: number): NextResponse {
  return new NextResponse('Too many download requests. Try again shortly.', {
    status: 429,
    headers: { ...TEXT_HEADERS, 'Retry-After': String(retryAfterSeconds) },
  });
}

function busyResponse(): NextResponse {
  return new NextResponse('Server is busy. Try again shortly.', {
    status: 503,
    headers: { ...TEXT_HEADERS, 'Retry-After': '2' },
  });
}

function createTrackedFileStream(path: string, release: () => void): ReadableStream<Uint8Array> {
  const fileStream = createReadStream(path);
  const source = Readable.toWeb(fileStream) as unknown as ReadableStream<Uint8Array>;
  let released = false;
  const releaseOnce = () => {
    if (released) return;
    released = true;
    release();
  };
  fileStream.once('error', releaseOnce);
  fileStream.once('close', releaseOnce);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      const reader = source.getReader();
      const pump = async () => {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) {
              releaseOnce();
              controller.close();
              return;
            }
            if (value) controller.enqueue(value);
          }
        } catch (error) {
          releaseOnce();
          try {
            controller.error(error);
          } catch {
            // The stream was already closed or cancelled.
          }
        }
      };
      void pump();
    },
    cancel(reason) {
      releaseOnce();
      fileStream.destroy();
      return source.cancel(reason).catch(() => undefined);
    },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  if (!isValidFileDropId(id)) return notFoundResponse();

  let config;
  try {
    config = getServerConfig();
  } catch (error) {
    log('error', 'file drop download failed', {
      reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
    });
    return new NextResponse('File could not be loaded', { status: 500, headers: TEXT_HEADERS });
  }

  const toolMeta = getToolMeta('file-drop');
  if (!toolMeta || !isToolEnabled(toolMeta, config)) return notFoundResponse();

  const ip = getClientIp(request.headers, config.trustProxyHops, config.clientIpHeader);
  const limiter = getDownloadRateLimiter();
  const limited = limiter.consume(ip);
  if (!limited.ok) {
    log('warn', 'file drop download rate limited');
    return rateLimitedResponse(limited.retryAfterSeconds);
  }
  const release = limiter.enter();
  if (!release) {
    log('warn', 'file drop download concurrency cap reached');
    return busyResponse();
  }

  let result;
  try {
    result = readFileDropFile(config.dataDir, id);
  } catch (error) {
    release();
    log('error', 'file drop download failed', {
      reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
    });
    return new NextResponse('File could not be loaded', { status: 500, headers: TEXT_HEADERS });
  }

  if (!result) {
    release();
    return notFoundResponse();
  }
  const { meta, path } = result;

  const headers = new Headers({
    'Content-Type': sanitizeMime(meta.mime),
    'Content-Disposition': buildContentDisposition(meta.filename),
    'Content-Length': String(meta.size),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, no-store',
  });

  let stream: ReadableStream<Uint8Array>;
  try {
    stream = createTrackedFileStream(path, release);
  } catch (error) {
    release();
    log('error', 'file drop download failed', {
      reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
    });
    return new NextResponse('File could not be loaded', { status: 500, headers: TEXT_HEADERS });
  }
  return new Response(stream, { status: 200, headers });
}
