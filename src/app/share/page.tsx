import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServerConfig } from '@/lib/server/config';
import { authRequired, isAuthenticated } from '@/lib/server/auth';
import { ShareLanding } from '@/components/home/ShareLanding';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Share to OneApp' };

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

/**
 * Web Share Target landing page (Android/Chromium). The manifest registers a
 * POST multipart target for text, links and files; public/sw.js stores the
 * payload in Cache Storage and redirects here with `?in=<id>`. The GET
 * `title`/`text`/`url` parameters remain supported for direct links.
 */
export default async function SharePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const config = getServerConfig();
  if (authRequired(config, 'page')) {
    const signedIn = await isAuthenticated(config, await headers());
    if (!signedIn) {
      const query = new URLSearchParams();
      for (const key of ['title', 'text', 'url', 'in', 'inError']) {
        const value = first(params[key]);
        if (!value) continue;
        query.set(key, key === 'in' ? value.slice(0, 128) : value.slice(0, 8000));
      }
      redirect(`/login?next=${encodeURIComponent(`/share${query.size ? `?${query.toString()}` : ''}`)}`);
    }
  }

  const sharedUrl = first(params.url).slice(0, 8000);
  const sharedText = first(params.text).slice(0, 20000);
  const sharedTitle = first(params.title).slice(0, 500);
  const sharedId = first(params.in).slice(0, 128);
  const inError = first(params.inError);
  const sharedError = inError === '1' || inError === 'true';

  return (
    <ShareLanding
      sharedUrl={sharedUrl}
      sharedText={sharedText}
      sharedTitle={sharedTitle}
      sharedId={sharedId}
      sharedError={sharedError}
    />
  );
}
