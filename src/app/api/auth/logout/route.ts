import { NextResponse } from 'next/server';
import { getServerConfig } from '@/lib/server/config';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/server/auth';
import { isSameOriginRequest, isSecureRequest } from '@/lib/server/headers';

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-site request rejected' }, { status: 403 });
  }
  const config = getServerConfig();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', {
    ...sessionCookieOptions(isSecureRequest(request), config.basePath || '/'),
    maxAge: 0,
  });
  return response;
}
