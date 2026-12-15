export const SHORT_CODE_LENGTH = 7;
export const SHORT_CODE_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const SHORT_CODE_RE = /^[A-Za-z0-9]{4,16}$/;
export const MAX_SHORTEN_URL_LENGTH = 2048;

export const SHORT_EXPIRY_DAYS = [7, 30, 90] as const;
export type ShortExpiryDays = (typeof SHORT_EXPIRY_DAYS)[number];
export const DEFAULT_SHORT_EXPIRY_DAYS: ShortExpiryDays = 30;

export const SHORT_EXPIRY_OPTIONS: ReadonlyArray<{ days: ShortExpiryDays; label: string }> = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

export type UrlValidation =
  | { ok: true; url: string }
  | { ok: false; error: string };

export function isShortExpiryDays(value: unknown): value is ShortExpiryDays {
  return typeof value === 'number' && (SHORT_EXPIRY_DAYS as readonly number[]).includes(value);
}

export function isValidShortCode(value: unknown): value is string {
  return typeof value === 'string' && SHORT_CODE_RE.test(value);
}

export function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function validateShortenUrl(input: string): UrlValidation {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter a URL to shorten.' };
  if (trimmed.length > MAX_SHORTEN_URL_LENGTH) {
    return { ok: false, error: 'The URL is too long. Use 2048 characters or fewer.' };
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, error: 'The URL contains characters that are not allowed.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a full URL starting with http:// or https://.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// links can be shortened.' };
  }
  if (!parsed.hostname) {
    return { ok: false, error: 'Enter a URL with a valid host name.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URLs with a username or password are not allowed.' };
  }
  const normalized = parsed.toString();
  if (normalized.length > MAX_SHORTEN_URL_LENGTH) {
    return { ok: false, error: 'The URL is too long. Use 2048 characters or fewer.' };
  }
  return { ok: true, url: normalized };
}

export function buildShortLink(basePath: string, code: string): string {
  const prefix = basePath.replace(/\/+$/, '');
  return `${prefix}/s/${code}`;
}

export function shortenApiError(status: number, serverError?: string): string {
  if (status === 401) return 'Sign in to use server tools on this instance.';
  if (status === 404) return 'URL shortener is disabled on this instance.';
  if (status === 413) return 'The URL is too large for this instance.';
  if (status === 429) return serverError || 'Too many requests. Wait a moment and try again.';
  if (status === 400) return serverError || 'Check the URL and try again.';
  if (status >= 500) return 'The server could not complete the request. Try again shortly.';
  return serverError || 'Could not create the short link. Try again shortly.';
}
