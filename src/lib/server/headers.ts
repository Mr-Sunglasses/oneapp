/**
 * Client IP extraction for rate limiting and logs (plan section 7.8).
 * X-Forwarded-For is a comma-separated chain, oldest (client) first and the
 * nearest proxy last. `trustProxyHops` says how many entries our own proxies
 * appended, so the entry just before them is the client.
 */
export function getClientIp(headers: Headers, trustProxyHops: number): string {
  // With no trusted proxy every forwarded header can be spoofed by the client.
  if (!Number.isFinite(trustProxyHops) || trustProxyHops <= 0) return 'unknown';

  const forwarded = headers.get('x-forwarded-for');
  const realIp = headers.get('x-real-ip');
  const chain = (forwarded ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (chain.length > 0) {
    const hops = Math.min(trustProxyHops, chain.length);
    return normalizeIp(chain[chain.length - hops] ?? 'unknown');
  }
  if (realIp) return normalizeIp(realIp.trim());
  return 'unknown';
}

export function normalizeIp(value: string): string {
  let ip = value.trim();
  if (ip.startsWith('[') && ip.includes(']')) {
    ip = ip.slice(1, ip.indexOf(']'));
  }
  if (ip.startsWith('::ffff:') && ip.includes('.')) {
    ip = ip.slice('::ffff:'.length);
  }
  return ip.slice(0, 64) || 'unknown';
}

function firstHeaderValue(value: string | null): string | undefined {
  if (!value) return undefined;
  const first = value.split(',')[0]?.trim();
  return first || undefined;
}

function requestOrigin(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const host =
      firstHeaderValue(request.headers.get('x-forwarded-host')) ??
      firstHeaderValue(request.headers.get('host')) ??
      url.host;
    const proto =
      firstHeaderValue(request.headers.get('x-forwarded-proto'))?.toLowerCase() ??
      url.protocol.replace(/:$/, '').toLowerCase();
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF guard for state-changing requests. Browsers send `Origin` (and
 * `Sec-Fetch-Site`) on cross-site POSTs; non-browser clients may send neither.
 */
export function isSameOriginRequest(request: Request): boolean {
  const originHeader = request.headers.get('origin');
  if (originHeader !== null) {
    if (!originHeader || originHeader === 'null') return false;
    let origin: string;
    try {
      origin = new URL(originHeader).origin;
    } catch {
      return false;
    }
    if (origin !== requestOrigin(request)) return false;
  }
  const fetchSite = firstHeaderValue(request.headers.get('sec-fetch-site'))?.toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  return true;
}

/** True when the request reached us over HTTPS directly or via a trusted proxy header. */
export function isSecureRequest(request: Request): boolean {
  if (firstHeaderValue(request.headers.get('x-forwarded-proto'))?.toLowerCase() === 'https') return true;
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}
