export const MAX_URL_LENGTH = 2048;
export const MAX_LOCATION_LENGTH = 2048;

export type UrlValidation = { ok: true; url: URL } | { ok: false; error: string };

/** Strict absolute http(s) URL validation shared by the form and the server. */
export function validateHttpUrl(input: string): UrlValidation {
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Enter a URL, for example https://example.com.' };
  if (raw.length > MAX_URL_LENGTH) {
    return { ok: false, error: `URLs must be ${MAX_URL_LENGTH} characters or fewer.` };
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return { ok: false, error: 'The URL contains characters that are not allowed.' };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'That does not look like a valid URL. Include http:// or https://.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }
  if (!url.hostname) {
    return { ok: false, error: 'The URL needs a host name.' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'URLs with a username or password are not allowed.' };
  }
  return { ok: true, url };
}

/** Resolve a Location header against the URL that returned it. */
export function resolveRedirectLocation(location: string, baseUrl: string): string | undefined {
  const trimmed = location.trim();
  if (!trimmed) return undefined;
  let resolved: URL;
  try {
    resolved = new URL(trimmed, baseUrl);
  } catch {
    return undefined;
  }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return undefined;
  if (resolved.username || resolved.password) return undefined;
  const href = resolved.href;
  if (href.length > MAX_LOCATION_LENGTH) return undefined;
  return href;
}

export function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

export type RawHop = {
  url: string;
  status: number;
  statusText?: string;
  location?: string;
};

export type RedirectTraceHop = {
  index: number;
  url: string;
  status: number;
  statusText?: string;
  /** Raw Location header from this response, when it was a redirect. */
  location?: string;
  /** Location resolved against `url`; undefined when missing or not an http(s) URL. */
  resolvedLocation?: string;
};

export type RedirectTraceResponse = {
  requestedUrl: string;
  finalUrl: string;
  hops: RedirectTraceHop[];
  totalRedirects: number;
  elapsedMs: number;
  /** True when tracing stopped because the redirect limit was reached. */
  truncated: boolean;
};

function cleanDisplayValue(value: string, maxLength: number): string {
  return value
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function buildTraceHops(rawHops: RawHop[]): RedirectTraceHop[] {
  return rawHops.map((hop, index) => {
    const resolvedLocation = hop.location ? resolveRedirectLocation(hop.location, hop.url) : undefined;
    const location = hop.location ? cleanDisplayValue(hop.location, MAX_LOCATION_LENGTH) : undefined;
    return {
      index,
      url: cleanDisplayValue(hop.url, MAX_LOCATION_LENGTH),
      status: hop.status,
      ...(hop.statusText ? { statusText: cleanDisplayValue(hop.statusText, 120) } : {}),
      ...(location ? { location } : {}),
      ...(resolvedLocation ? { resolvedLocation } : {}),
    };
  });
}

export function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
}

export type StatusClass = 'success' | 'redirect' | 'client-error' | 'server-error' | 'other';

export function classifyStatus(status: number): StatusClass {
  if (status >= 200 && status <= 299) return 'success';
  if (status >= 300 && status <= 399) return 'redirect';
  if (status >= 400 && status <= 499) return 'client-error';
  if (status >= 500 && status <= 599) return 'server-error';
  return 'other';
}

export function formatRedirectChain(response: RedirectTraceResponse): string {
  const lines = [
    `Redirect trace for ${response.requestedUrl}`,
    `Redirects: ${response.totalRedirects}`,
    `Final URL: ${response.finalUrl}`,
    `Time: ${formatElapsed(response.elapsedMs)}`,
  ];
  if (response.truncated) lines.push('Stopped at the redirect limit; the chain continues.');
  lines.push('');
  for (const hop of response.hops) {
    lines.push(
      `${hop.index + 1}. ${hop.url} — ${hop.status}${hop.statusText ? ` ${hop.statusText}` : ''}`,
    );
    if (hop.resolvedLocation) lines.push(`   → ${hop.resolvedLocation}`);
    else if (hop.location) lines.push(`   → ${hop.location} (unresolved)`);
    else if (hop.index === response.hops.length - 1) lines.push('   final response');
  }
  return lines.join('\n');
}

/** Short, safe user-facing messages. Never include the underlying error message. */
export function describeFetchError(code: string | undefined): string {
  switch (code) {
    case 'invalid-url':
      return 'That URL is not allowed. Use a full http:// or https:// address without a username or password.';
    case 'blocked-address':
      return 'That address is blocked. This instance only contacts public internet addresses.';
    case 'too-many-redirects':
      return 'The URL redirected too many times.';
    case 'too-large':
      return 'A response in the chain was too large to read safely.';
    case 'timeout':
      return 'The site did not respond in time. Try again or use a different URL.';
    case 'network':
      return 'Could not connect to that site. Check the address and try again.';
    default:
      return 'The redirect trace failed. Check the URL and try again.';
  }
}
