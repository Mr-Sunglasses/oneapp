import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { isAuthenticated } from '@/lib/server/auth';
import { toPublicConfig } from '@/lib/server/config';
import { Providers } from '@/app/providers';
import { tools } from '@/tools/registry';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fafafa',
  colorScheme: 'light dark',
};

export async function generateMetadata(): Promise<Metadata> {
  const config = getServerConfig();
  const base = config.basePath;
  return {
    title: {
      default: `${config.appName} — essentials toolbox`,
      template: `%s · ${config.appName}`,
    },
    description:
      'Everyday utilities for text, data, images, PDFs and the web. Most run entirely in your browser.',
    applicationName: config.appName,
    manifest: `${base}/manifest.webmanifest`,
    robots: config.searchIndexing ? undefined : 'noindex,nofollow',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: config.appName,
    },
    icons: {
      icon: [
        { url: `${base}/icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
        { url: `${base}/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: `${base}/icons/apple-touch-icon.png`, sizes: '180x180', type: 'image/png' }],
    },
    formatDetection: { telephone: false, email: false, address: false },
  };
}

const THEME_SCRIPT = `(function(){try{var raw=localStorage.getItem('oneapp:v1:prefs');var t=raw?JSON.parse(raw).theme:'system';var dark=t==='dark'||((!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(dark)r.classList.add('dark');r.dataset.theme=dark?'dark':'light';r.style.colorScheme=dark?'dark':'light';var ms=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<ms.length;i++){ms[i].setAttribute('content',dark?'#101012':'#fafafa');ms[i].removeAttribute('media');}}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const config = getServerConfig();
  const requestHeaders = await headers();
  const signedIn = await isAuthenticated(config, requestHeaders);
  const nonce = requestHeaders.get('x-nonce') ?? undefined;
  const publicConfig = toPublicConfig(config, signedIn);
  const availableTools = tools
    .filter((tool) => isToolEnabled(tool, config))
    .map((tool) => ({ slug: tool.slug, category: tool.category }));

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        <Providers config={publicConfig} availableTools={availableTools}>{children}</Providers>
      </body>
    </html>
  );
}
