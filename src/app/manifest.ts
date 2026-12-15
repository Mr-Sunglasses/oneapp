import type { MetadataRoute } from 'next';

function basePath(): string {
  const raw = (process.env.BASE_PATH ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export default function manifest(): MetadataRoute.Manifest {
  const base = basePath();
  const appName = (process.env.APP_NAME ?? 'OneApp').trim() || 'OneApp';
  const manifest = {
    id: `${base}/`,
    name: `${appName} — essentials toolbox`,
    short_name: appName,
    description: 'Everyday utilities for text, data, images, PDFs and the web. Most run entirely in your browser.',
    start_url: `${base}/`,
    scope: `${base}/`,
    display: 'standalone',
    orientation: 'any',
    background_color: '#fafafa',
    theme_color: '#fafafa',
    categories: ['utilities', 'productivity', 'developer'],
    icons: [
      { src: `${base}/icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${base}/icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${base}/icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'QR code generator', short_name: 'QR code', url: `${base}/t/qr-code-generator`, icons: [{ src: `${base}/icons/icon-192.png`, sizes: '192x192' }] },
      { name: 'Word counter', short_name: 'Count', url: `${base}/t/word-counter`, icons: [{ src: `${base}/icons/icon-192.png`, sizes: '192x192' }] },
      { name: 'Search tools', short_name: 'Search', url: `${base}/?search=1`, icons: [{ src: `${base}/icons/icon-192.png`, sizes: '192x192' }] },
    ],
    // Share target for links, text and files (Android/Chromium). POST is required
    // for files; public/sw.js intercepts it, validates the multipart body and
    // stores accepted files in Cache Storage before redirecting to /share?in=<id>.
    share_target: {
      action: `${base}/share`,
      method: 'POST',
      enctype: 'multipart/form-data',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
        files: [
          {
            name: 'files',
            accept: ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'application/pdf'],
          },
        ],
      },
    },
  };
  return manifest as unknown as MetadataRoute.Manifest;
}
