import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { guardServerTool } from '@/lib/server/guard';
import { isSameOriginRequest } from '@/lib/server/headers';
import { log } from '@/lib/server/log';
import { createFileDrop, fileDropTotalBytes } from '@/lib/server/server-storage';
import {
  buildFileDropUrl,
  checkFileSize,
  parseFileDropExpiryHours,
  sanitizeFilename,
  sanitizeMime,
} from '@/tools/file-drop/logic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MULTIPART_OVERHEAD_BYTES = 128 * 1024;

function jsonError(status: number, error: string, headers: Record<string, string> = {}): NextResponse {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, 'Cross-site request rejected');
  }

  const guard = await guardServerTool(request, 'file-drop');
  if (!guard.ok) return guard.response;
  const { config, release } = guard;

  try {
    const maxBodyBytes = config.fileDropMaxBytes + MULTIPART_OVERHEAD_BYTES;
    const declared = Number.parseInt(request.headers.get('content-length') ?? '', 10);
    if (Number.isFinite(declared) && declared > maxBodyBytes) {
      return jsonError(413, 'File is larger than this instance allows.');
    }

    let bodyBytes: Uint8Array<ArrayBuffer>;
    const body = request.body;
    if (!body) {
      bodyBytes = new Uint8Array(0);
    } else {
      const reader = body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      let exceeded = false;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          total += value.byteLength;
          if (total > maxBodyBytes) {
            exceeded = true;
            await reader.cancel().catch(() => undefined);
            break;
          }
          chunks.push(value);
        }
      } catch {
        return jsonError(400, 'Could not read the upload. Choose a file and try again.');
      }
      if (exceeded) return jsonError(413, 'File is larger than this instance allows.');
      bodyBytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bodyBytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    }

    let form: FormData;
    try {
      const contentType = request.headers.get('content-type');
      form = await new Response(bodyBytes, {
        headers: contentType ? { 'content-type': contentType } : {},
      }).formData();
    } catch {
      return jsonError(400, 'Could not read the upload. Choose a file and try again.');
    }

    const entry = form.get('file');
    if (!(entry instanceof File)) {
      return jsonError(400, 'Choose a file to upload.');
    }

    const declaredSize = checkFileSize(entry.size, config.fileDropMaxBytes);
    if (!declaredSize.ok) return jsonError(declaredSize.status, declaredSize.error);

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await entry.arrayBuffer());
    } catch {
      return jsonError(400, 'Could not read the uploaded file. Try again.');
    }
    const actualSize = checkFileSize(bytes.byteLength, config.fileDropMaxBytes);
    if (!actualSize.ok) return jsonError(actualSize.status, actualSize.error);

    let currentTotalBytes: number;
    try {
      currentTotalBytes = fileDropTotalBytes(config.dataDir);
    } catch (error) {
      log('error', 'file drop quota check failed', {
        reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
      });
      return jsonError(500, 'The file could not be stored. Try again shortly.');
    }
    if (currentTotalBytes + bytes.byteLength > config.fileDropMaxTotalBytes) {
      return jsonError(507, 'File drop storage is full. Try again later or upload a smaller file.');
    }

    const expiryRaw = form.get('expiryHours') ?? form.get('expiresInHours');
    const expiryHours = parseFileDropExpiryHours(expiryRaw);
    const filename = sanitizeFilename(entry.name);
    const mime = sanitizeMime(entry.type);
    const id = randomUUID();
    const now = Date.now();
    const expiresAt = now + expiryHours * 60 * 60 * 1000;

    try {
      createFileDrop(config.dataDir, {
        id,
        filename,
        mime,
        size: bytes.byteLength,
        bytes,
        createdAt: now,
        expiresAt,
      });
    } catch (error) {
      log('error', 'file drop upload failed', {
        reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
      });
      return jsonError(500, 'The file could not be stored. Try again shortly.');
    }

    return NextResponse.json(
      {
        ok: true,
        id,
        url: buildFileDropUrl(config.basePath, id),
        filename,
        size: bytes.byteLength,
        mime,
        expiresAt,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } finally {
    release();
  }
}
