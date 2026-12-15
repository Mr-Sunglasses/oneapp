import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { NextResponse } from 'next/server';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { log } from '@/lib/server/log';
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

export async function GET(
  _request: Request,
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

  let result;
  try {
    result = readFileDropFile(config.dataDir, id);
  } catch (error) {
    log('error', 'file drop download failed', {
      reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
    });
    return new NextResponse('File could not be loaded', { status: 500, headers: TEXT_HEADERS });
  }

  if (!result) return notFoundResponse();
  const { meta, path } = result;

  const headers = new Headers({
    'Content-Type': sanitizeMime(meta.mime),
    'Content-Disposition': buildContentDisposition(meta.filename),
    'Content-Length': String(meta.size),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, no-store',
  });

  const stream = Readable.toWeb(createReadStream(path)) as unknown as ReadableStream<Uint8Array>;
  return new Response(stream, { status: 200, headers });
}
