import { NextResponse } from 'next/server';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { resolveShortLink } from '@/lib/server/server-storage';
import { log } from '@/lib/server/log';
import { getToolMeta } from '@/tools/registry';
import { isHttpUrl, isValidShortCode } from '@/tools/url-shortener/logic';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_TEXT_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function notFoundResponse(): NextResponse {
  return new NextResponse('Short link not found', { status: 404, headers: NO_STORE_TEXT_HEADERS });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> },
): Promise<NextResponse> {
  const { code } = await context.params;
  if (!isValidShortCode(code)) return notFoundResponse();

  let link;
  try {
    const config = getServerConfig();
    const toolMeta = getToolMeta('url-shortener');
    if (!toolMeta || !isToolEnabled(toolMeta, config)) return notFoundResponse();
    link = resolveShortLink(config.dataDir, code);
  } catch (error) {
    log('error', 'short link lookup failed', {
      reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
    });
    return new NextResponse('Short link unavailable', { status: 500, headers: NO_STORE_TEXT_HEADERS });
  }

  if (!link || !isHttpUrl(link.target)) return notFoundResponse();

  const response = NextResponse.redirect(link.target, 302);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}
