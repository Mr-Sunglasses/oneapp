import { NextResponse, type NextRequest } from 'next/server';
import { getServerConfig, isToolEnabled, type ServerConfig } from '@/lib/server/config';
import { authRequired, isAuthenticated } from '@/lib/server/auth';
import { getToolMeta } from '@/tools/registry';
import { CATEGORY_IDS } from '@/tools/_types';
import { buildContentSecurityPolicy, CSP_HEADER, CSP_NONCE_HEADER, generateNonce } from '@/lib/server/csp';

const ROBOTS_HEADER = 'X-Robots-Tag';
const ROBOTS_NOINDEX = 'noindex, nofollow';

function normalizePath(config: ServerConfig, pathname: string): string {
  if (config.basePath) {
    if (pathname === config.basePath) return '/';
    if (pathname.startsWith(`${config.basePath}/`)) return pathname.slice(config.basePath.length) || '/';
  }
  return pathname;
}

function decodeParam(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function unavailable(
  request: NextRequest,
  config: ServerConfig,
  requestHeaders: Headers,
  nonce: string,
  policy: string,
): NextResponse {
  const url = new URL(`${config.basePath}/unavailable`, request.url);
  const response = NextResponse.rewrite(url, { status: 404, request: { headers: requestHeaders } });
  response.headers.set(CSP_HEADER, policy);
  response.headers.set(CSP_NONCE_HEADER, nonce);
  if (!config.searchIndexing) response.headers.set(ROBOTS_HEADER, ROBOTS_NOINDEX);
  return response;
}

function json(
  status: number,
  error: string,
  nonce: string,
  policy: string,
  headers: Record<string, string> = {},
  noindex = false,
): NextResponse {
  return new NextResponse(JSON.stringify({ error }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      [CSP_HEADER]: policy,
      [CSP_NONCE_HEADER]: nonce,
      ...(noindex ? { [ROBOTS_HEADER]: ROBOTS_NOINDEX } : {}),
      ...headers,
    },
  });
}

/**
 * Next.js 16 proxy (formerly middleware). It attaches a per-request nonce-based
 * Content Security Policy, enforces tool visibility before a page renders (404
 * for disabled or unknown tools) and the auth redirect for pages. The same
 * checks run again in the tool API guard, because proxy bypasses have happened
 * before (CVE-2025-29927, plan section 7.8).
 */
export async function proxy(request: NextRequest) {
  const config = getServerConfig();
  const path = normalizePath(config, request.nextUrl.pathname);

  const nonce = generateNonce();
  const policy = buildContentSecurityPolicy(nonce);
  const requestWithCsp = () => {
    const headers = new Headers(request.headers);
    headers.set(CSP_HEADER, policy);
    headers.set(CSP_NONCE_HEADER, nonce);
    return headers;
  };
  const withCsp = (response: NextResponse) => {
    response.headers.set(CSP_HEADER, policy);
    response.headers.set(CSP_NONCE_HEADER, nonce);
    if (!config.searchIndexing) response.headers.set(ROBOTS_HEADER, ROBOTS_NOINDEX);
    return response;
  };

  // Static assets and the health probe that should never pay for auth or tool checks.
  if (
    path.startsWith('/_next/') ||
    path.startsWith('/icons/') ||
    path.startsWith('/wasm/') ||
    path.startsWith('/ocr/') ||
    path.startsWith('/qpdf/') ||
    path.startsWith('/heic/') ||
    path === '/sw.js' ||
    path === '/manifest.webmanifest' ||
    path === '/favicon.ico' ||
    path === '/robots.txt' ||
    path === '/api/health' ||
    path === '/api/health/'
  ) {
    return withCsp(NextResponse.next());
  }

  // Public expiring links: short links and file-drop downloads work even when
  // AUTH_SCOPE=all protects pages, because anyone holding the link may use it.
  if (
    /^\/s\/[A-Za-z0-9]{4,16}\/?$/.test(path) ||
    /^\/f\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/?$/.test(path)
  ) {
    return withCsp(NextResponse.next());
  }

  // Tool pages: unknown or disabled tools return 404.
  const toolMatch = path.match(/^\/t\/([^/]+)\/?$/);
  let toolMeta: ReturnType<typeof getToolMeta>;
  if (toolMatch) {
    const slug = decodeParam(toolMatch[1]!);
    if (slug === null) return unavailable(request, config, requestWithCsp(), nonce, policy);
    toolMeta = getToolMeta(slug);
    if (!toolMeta || !isToolEnabled(toolMeta, config)) {
      return unavailable(request, config, requestWithCsp(), nonce, policy);
    }
  }

  // Category pages for disabled categories return 404.
  const categoryMatch = path.match(/^\/c\/([^/]+)\/?$/);
  if (categoryMatch) {
    const category = decodeParam(categoryMatch[1]!);
    if (
      category === null ||
      !(CATEGORY_IDS as readonly string[]).includes(category) ||
      config.disabledCategories.includes(category as never)
    ) {
      return unavailable(request, config, requestWithCsp(), nonce, policy);
    }
  }

  // Server tool API: reject disabled tools here as well as in the guard.
  const apiMatch = path.match(/^\/api\/tools\/([^/]+)\/([^/]+)\/?$/);
  if (apiMatch) {
    const slug = decodeParam(apiMatch[1]!);
    const action = decodeParam(apiMatch[2]!);
    if (slug === null || action === null) return json(404, 'Tool not found', nonce, policy, {}, !config.searchIndexing);
    const meta = getToolMeta(slug);
    if (!meta || meta.runtime === 'client' || !isToolEnabled(meta, config)) {
      return json(404, 'Tool not found', nonce, policy, {}, !config.searchIndexing);
    }
  }

  const signedIn = await isAuthenticated(config, request.headers);
  const isLogin = path === '/login';
  const isAuthEndpoint = path.startsWith('/api/auth/');
  const isUtilityPage = path === '/offline' || path === '/unavailable';

  // AUTH_SCOPE=all protects every page and API except login and utilities.
  if (authRequired(config, 'page') && !isAuthEndpoint && !isLogin && !isUtilityPage && !signedIn) {
    if (path.startsWith('/api/')) return json(401, 'Authentication required', nonce, policy, {}, !config.searchIndexing);
    const loginUrl = new URL(`${config.basePath}/login`, request.url);
    const next = `${path}${request.nextUrl.search}`;
    if (next && next !== '/') loginUrl.searchParams.set('next', next);
    return withCsp(NextResponse.redirect(loginUrl));
  }

  // AUTH_SCOPE=server-tools: browser tools stay public, server tool pages redirect.
  if (toolMatch && toolMeta && config.authScope === 'server-tools' && !signedIn) {
    if (toolMeta.runtime !== 'client' && authRequired(config, 'server-tool')) {
      const loginUrl = new URL(`${config.basePath}/login`, request.url);
      loginUrl.searchParams.set('next', `${path}${request.nextUrl.search}`);
      return withCsp(NextResponse.redirect(loginUrl));
    }
  }

  return withCsp(NextResponse.next({ request: { headers: requestWithCsp() } }));
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|icons/|wasm/|ocr/|qpdf/|heic/|sw\\.js|manifest\\.webmanifest|robots\\.txt).*)',
  ],
};
