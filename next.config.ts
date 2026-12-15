import type { NextConfig } from 'next';

const basePath = process.env.BASE_PATH?.replace(/\/$/, '') || undefined;
const buildId = process.env.APP_BUILD_ID ?? Date.now().toString(36);

/**
 * Static, deny-by-default browser security headers (plan section 7.9).
 * Content-Security-Policy is generated per request with a nonce in `src/proxy.ts`.
 */
const securityHeaders = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  env: { APP_BUILD_ID: buildId },
  turbopack: {
    resolveAlias: {
      // @keeratita/heic-converter's decoder glue has a guarded Node branch that
      // dynamically imports "module"; the browser build must never resolve it.
      module: { browser: './src/lib/empty.ts' },
    },
  },
  ...(basePath ? { basePath } : {}),
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
