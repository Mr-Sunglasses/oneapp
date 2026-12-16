import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerConfig, MIN_PASSWORD_LENGTH } from '@/lib/server/config';
import {
  createSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
  verifyConfiguredPassword,
} from '@/lib/server/auth';
import { getClientIp, isSameOriginRequest, isSecureRequest } from '@/lib/server/headers';
import { getLoginRateLimiter } from '@/lib/server/rate-limit';
import { BodyTooLargeError, readBodyWithLimit } from '@/lib/server/guard';

export const runtime = 'nodejs';

const MAX_BODY_BYTES = 4 * 1024;
const schema = z.object({ password: z.string().min(1).max(1024) });

export async function POST(request: Request) {
  const config = getServerConfig();
  if (config.authMode !== 'password') {
    return NextResponse.json({ error: 'Password sign-in is not enabled' }, { status: 404 });
  }
  if (!config.authPasswordHash && !config.authPassword) {
    return NextResponse.json({ error: 'Password mode is not configured on the server' }, { status: 503 });
  }
  if (!config.authPasswordHash && config.authPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `AUTH_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters` },
      { status: 503 },
    );
  }
  if (!config.sessionSecret) {
    return NextResponse.json({ error: 'Password mode is not configured on the server' }, { status: 503 });
  }
  if (config.sessionSecret.length < 16) {
    return NextResponse.json({ error: 'SESSION_SECRET must be at least 16 characters' }, { status: 503 });
  }

  const ip = getClientIp(request.headers, config.trustProxyHops, config.clientIpHeader);
  const limiter = getLoginRateLimiter();
  const limited = limiter.consume(ip);
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many attempts. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSeconds) } },
    );
  }

  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Cross-site request rejected' }, { status: 403 });
  }
  const contentType = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (contentType !== 'application/json') {
    return NextResponse.json({ error: 'Content-Type must be application/json' }, { status: 415 });
  }

  let raw: string;
  try {
    raw = await readBodyWithLimit(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return NextResponse.json({ error: 'Request body is too large' }, { status: 413 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a password' }, { status: 400 });
  }

  if (!(await verifyConfiguredPassword(parsed.data.password, config))) {
    return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
  }

  const sessionTtlSeconds = config.sessionTtlHours * 60 * 60;
  const token = await createSessionToken(config.sessionSecret, sessionTtlSeconds, config.sessionVersion);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    SESSION_COOKIE,
    token,
    sessionCookieOptions(isSecureRequest(request), config.basePath || '/', sessionTtlSeconds),
  );
  return response;
}
