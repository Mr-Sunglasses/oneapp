export const CSP_HEADER = 'Content-Security-Policy';
export const CSP_NONCE_HEADER = 'x-nonce';

/** Generate a fresh per-request CSP nonce. */
export function generateNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString('base64');
}

/**
 * Build the per-request Content Security Policy.
 *
 * Scripts are restricted to nonce-bearing tags with `'strict-dynamic'`; inline
 * styles remain allowed because React/Next emit inline style attributes.
 * `'unsafe-eval'` is only added in development for React's debugging tools.
 */
export function buildContentSecurityPolicy(
  nonce: string,
  isDev: boolean = process.env.NODE_ENV === 'development',
): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    "'wasm-unsafe-eval'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(' ');

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "manifest-src 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}
