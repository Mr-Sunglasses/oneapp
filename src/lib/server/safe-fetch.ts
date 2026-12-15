import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import { isIP } from 'node:net';
import { isBlockedAddress } from '@/lib/server/ip';

export type LookupAddress = { address: string; family: number };

export type SafeFetchOptions = {
  allowPrivateTargets?: boolean;
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  method?: 'GET' | 'HEAD';
  /** Drain but do not store response bodies (used by the redirect tracer). */
  discardBody?: boolean;
  userAgent?: string;
  signal?: AbortSignal;
  /** Test seams. Production code never overrides these. */
  lookup?: (hostname: string) => Promise<LookupAddress[]>;
  requestImpl?: typeof http.request;
};

/** One request/response in a safeFetch chain, including the final response. */
export type SafeFetchHop = {
  url: string;
  status: number;
  /** Raw Location header when this hop was a redirect. */
  location?: string;
};

export type SafeFetchResult = {
  status: number;
  statusText?: string;
  headers: Record<string, string>;
  body: Uint8Array;
  finalUrl: string;
  redirects: string[];
  /** Every hop that was requested, oldest first, always including the final response. */
  hops?: SafeFetchHop[];
};

export class SafeFetchError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'invalid-url'
      | 'blocked-address'
      | 'too-many-redirects'
      | 'too-large'
      | 'timeout'
      | 'network',
    /** Hops already completed when the error happened (used for partial redirect traces). */
    readonly hops?: SafeFetchHop[],
  ) {
    super(message);
    this.name = 'SafeFetchError';
  }
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const DEFAULT_PORTS: Record<string, number> = { 'http:': 80, 'https:': 443 };

function defaultLookup(hostname: string): Promise<LookupAddress[]> {
  return new Promise((resolve, reject) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
      if (error) reject(error);
      else resolve(addresses.map((item) => ({ address: item.address, family: item.family })));
    });
  });
}

function validateUrl(raw: string, allowPrivateTargets: boolean): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError('Invalid URL', 'invalid-url');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SafeFetchError('Only http and https URLs are allowed', 'invalid-url');
  }
  if (url.username || url.password) {
    throw new SafeFetchError('URLs with credentials are not allowed', 'invalid-url');
  }
  const port = Number(url.port || DEFAULT_PORTS[url.protocol]);
  if (!allowPrivateTargets && port !== 80 && port !== 443) {
    throw new SafeFetchError('Only ports 80 and 443 are allowed', 'invalid-url');
  }
  return url;
}

type HopResult = { status: number; statusText?: string; headers: Record<string, string>; body: Uint8Array };

function collectHeaders(response: http.IncomingMessage): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(response.headers)) {
    if (typeof value === 'string') headers[key.toLowerCase()] = value;
    else if (Array.isArray(value)) headers[key.toLowerCase()] = value.join(', ');
  }
  return headers;
}

async function requestHop(
  url: URL,
  method: 'GET' | 'HEAD',
  options: Required<Pick<SafeFetchOptions, 'allowPrivateTargets' | 'maxBytes' | 'timeoutMs' | 'discardBody' | 'userAgent'>> & {
    lookup: (hostname: string) => Promise<LookupAddress[]>;
    requestImpl?: typeof http.request;
    signal?: AbortSignal;
  },
): Promise<HopResult> {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  let addresses: LookupAddress[];
  if (isIP(hostname)) {
    addresses = [{ address: hostname, family: isIP(hostname) }];
  } else {
    try {
      addresses = await options.lookup(hostname);
    } catch {
      throw new SafeFetchError('DNS lookup failed', 'network');
    }
  }
  if (addresses.length === 0) throw new SafeFetchError('DNS returned no addresses', 'network');

  // Check every returned address, then pin the socket to one checked address.
  for (const entry of addresses) {
    if (isBlockedAddress(entry.address, options.allowPrivateTargets)) {
      throw new SafeFetchError(`Blocked address: ${entry.address}`, 'blocked-address');
    }
  }
  const pinned = addresses[0]!;
  const family = isIP(pinned.address);

  return new Promise<HopResult>((resolve, reject) => {
    let settled = false;
    const timeoutRef: { timer?: ReturnType<typeof setTimeout> } = {};
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timeoutRef.timer) clearTimeout(timeoutRef.timer);
      options.signal?.removeEventListener('abort', onAbort);
      fn();
    };
    const transport = url.protocol === 'https:' ? https : http;
    const request = (options.requestImpl ?? transport.request)(
      url,
      {
        method,
        headers: {
          Host: url.host,
          'User-Agent': options.userAgent,
          Accept: '*/*',
          'Accept-Encoding': 'identity',
          Connection: 'close',
        },
        lookup: ((_host: string, lookupOptions: dns.LookupAllOptions | dns.LookupOneOptions, callback: (...args: any[]) => void) => {
          if (lookupOptions && (lookupOptions as dns.LookupAllOptions).all) {
            callback(null, [{ address: pinned.address, family }]);
          } else {
            callback(null, pinned.address, family);
          }
        }) as never,
        ...(url.protocol === 'https:' ? { servername: hostname } : {}),
        agent: false,
      } as http.RequestOptions,
      (response) => {
        if (options.discardBody) {
          const headers = collectHeaders(response);
          finish(() =>
            resolve({
              status: response.statusCode ?? 0,
              ...(response.statusMessage ? { statusText: response.statusMessage } : {}),
              headers,
              body: new Uint8Array(0),
            }),
          );
          // Headers are all we need; do not download the rest of the body.
          response.destroy();
          return;
        }
        const chunks: Uint8Array[] = [];
        let total = 0;
        response.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > options.maxBytes) {
            request.destroy();
            finish(() => reject(new SafeFetchError('Response body is too large', 'too-large')));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          finish(() =>
            resolve({
              status: response.statusCode ?? 0,
              ...(response.statusMessage ? { statusText: response.statusMessage } : {}),
              headers: collectHeaders(response),
              body: Buffer.concat(chunks),
            }),
          );
        });
        response.on('error', () => finish(() => reject(new SafeFetchError('Response failed', 'network'))));
      },
    );
    request.on('error', (error: NodeJS.ErrnoException) => {
      finish(() => reject(new SafeFetchError(error.message || 'Request failed', 'network')));
    });
    timeoutRef.timer = setTimeout(() => {
      request.destroy();
      finish(() => reject(new SafeFetchError('Request timed out', 'timeout')));
    }, options.timeoutMs);
    const onAbort = () => {
      request.destroy();
      finish(() => reject(new SafeFetchError('Request aborted', 'network')));
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    if (options.signal?.aborted) onAbort();
    request.end();
  });
}

/**
 * The single outbound HTTP path for server tools (plan section 7.7).
 * - http/https only, ports 80/443 unless private targets are opted in
 * - resolve once, validate every address, connect to a checked address
 * - manual redirects, each hop re-checked, ten at most
 * - bounded response size and time, no cookies or credentials
 */
export async function safeFetch(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const allowPrivateTargets = options.allowPrivateTargets ?? false;
  const requestedMaxRedirects = options.maxRedirects ?? 3;
  const maxRedirects = Number.isFinite(requestedMaxRedirects)
    ? Math.min(10, Math.max(0, Math.trunc(requestedMaxRedirects)))
    : 3;
  const maxBytes = options.maxBytes ?? 1024 * 1024;
  const timeoutMs = options.timeoutMs ?? 8000;
  const method = options.method ?? 'GET';
  const discardBody = options.discardBody ?? false;
  const userAgent = options.userAgent ?? 'OneApp/0.1 (+self-hosted link checker)';
  const lookup = options.lookup ?? defaultLookup;
  const requestImpl = options.requestImpl;
  const deadline = Date.now() + timeoutMs;

  let url = validateUrl(rawUrl, allowPrivateTargets);
  const redirects: string[] = [];
  const hops: SafeFetchHop[] = [];

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new SafeFetchError('Request timed out', 'timeout', hops);
    const result = await requestHop(url, method, {
      allowPrivateTargets,
      maxBytes,
      timeoutMs: remaining,
      discardBody,
      userAgent,
      lookup,
      requestImpl,
      signal: options.signal,
    });
    hops.push({
      url: url.href,
      status: result.status,
      ...(result.headers.location ? { location: result.headers.location } : {}),
    });

    if (REDIRECT_STATUSES.has(result.status) && result.headers.location) {
      if (hop === maxRedirects) throw new SafeFetchError('Too many redirects', 'too-many-redirects', hops);
      let next: URL;
      try {
        next = new URL(result.headers.location, url);
      } catch {
        throw new SafeFetchError('Invalid redirect target', 'invalid-url', hops);
      }
      url = validateUrl(next.href, allowPrivateTargets);
      redirects.push(url.href);
      continue;
    }

    return {
      status: result.status,
      ...(result.statusText ? { statusText: result.statusText } : {}),
      headers: result.headers,
      body: result.body,
      finalUrl: url.href,
      redirects,
      hops,
    };
  }

  throw new SafeFetchError('Too many redirects', 'too-many-redirects', hops);
}
