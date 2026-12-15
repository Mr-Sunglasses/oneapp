import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { authRequired, isAuthenticated } from '@/lib/server/auth';
import { getToolMeta, tools } from '@/tools/registry';
import { ToolPageClient } from '@/components/tool/ToolPageClient';

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return tools.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = getToolMeta(slug);
  if (!meta) return { title: 'Tool not found' };
  return { title: meta.name, description: meta.description };
}

export default async function ToolPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meta = getToolMeta(slug);
  if (!meta) notFound();

  const config = getServerConfig();
  if (!isToolEnabled(meta, config)) notFound();

  const signedIn = await isAuthenticated(config, await headers());
  const needsAuth =
    (authRequired(config, 'page') && !signedIn) ||
    (meta.runtime !== 'client' && authRequired(config, 'server-tool') && !signedIn);
  if (needsAuth) redirect(`/login?next=${encodeURIComponent(`/t/${slug}`)}`);

  return <ToolPageClient slug={slug} />;
}
