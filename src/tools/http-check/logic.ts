export const MAX_URL_LENGTH = 2048;
export const MAX_HEADERS = 100;
export const MAX_HEADER_VALUE_LENGTH = 1000;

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

export type HttpHeader = { name: string; value: string };

const SENSITIVE_RESPONSE_HEADERS = new Set(['set-cookie', 'set-cookie2']);
const HEADER_NAME = /^[a-z0-9!#$%&'*+.^_`|~-]+$/;

/**
 * Normalise response headers for display: lower-case names, no cookies,
 * no control characters, capped count and value length.
 */
export function sanitizeHeaders(headers: Record<string, string>): HttpHeader[] {
  const out: HttpHeader[] = [];
  for (const [rawName, rawValue] of Object.entries(headers)) {
    if (out.length >= MAX_HEADERS) break;
    const name = rawName.trim().toLowerCase();
    if (!name || !HEADER_NAME.test(name) || SENSITIVE_RESPONSE_HEADERS.has(name)) continue;
    const value = String(rawValue)
      .replace(/[\r\n]+/g, ' ')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .trim()
      .slice(0, MAX_HEADER_VALUE_LENGTH);
    out.push({ name, value });
  }
  return out.sort((left, right) => left.name.localeCompare(right.name));
}

export function findHeader(headers: HttpHeader[], name: string): string | undefined {
  return headers.find((header) => header.name === name.toLowerCase())?.value;
}

export type StatusClass = 'success' | 'redirect' | 'client-error' | 'server-error' | 'other';

/** 2xx success, 3xx redirect, 4xx client error, 5xx server error. */
export function classifyStatus(status: number): StatusClass {
  if (status >= 200 && status <= 299) return 'success';
  if (status >= 300 && status <= 399) return 'redirect';
  if (status >= 400 && status <= 499) return 'client-error';
  if (status >= 500 && status <= 599) return 'server-error';
  return 'other';
}

export type HttpCheckMethod = 'GET' | 'HEAD';

export type HttpCheckResponse = {
  requestedUrl: string;
  finalUrl: string;
  method: HttpCheckMethod;
  status: number;
  statusText?: string;
  elapsedMs: number;
  redirects: string[];
  headers: HttpHeader[];
  contentType?: string;
  server?: string;
  bodyBytes: number;
};

export function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
}

export function formatHeaderLines(headers: HttpHeader[]): string {
  return headers.map((header) => `${header.name}: ${header.value}`).join('\n');
}

export function formatHttpCheckSummary(response: HttpCheckResponse): string {
  const lines = [
    `${response.method} ${response.requestedUrl}`,
    '',
    `Status: ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`,
    `Time: ${formatElapsed(response.elapsedMs)}`,
    `Final URL: ${response.finalUrl}`,
    `Redirects: ${response.redirects.length}`,
  ];
  if (response.contentType) lines.push(`Content-Type: ${response.contentType}`);
  if (response.server) lines.push(`Server: ${response.server}`);
  if (response.bodyBytes > 0) lines.push(`Body read: ${response.bodyBytes} bytes`);
  lines.push('', 'Headers:', formatHeaderLines(response.headers) || '(none)');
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
      return 'The URL redirected too many times. Check the address or trace the redirects first.';
    case 'too-large':
      return 'The response was too large to read safely.';
    case 'timeout':
      return 'The site did not respond in time. Try again or use a different URL.';
    case 'network':
      return 'Could not connect to that site. Check the address and try again.';
    default:
      return 'The check failed. Check the URL and try again.';
  }
}
