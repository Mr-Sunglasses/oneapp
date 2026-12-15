import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getServerConfig } from '@/lib/server/config';
import { authRequired, isAuthenticated } from '@/lib/server/auth';
import { CATEGORIES } from '@/lib/categories';
import { CATEGORY_IDS, type CategoryId } from '@/tools/_types';
import { CategoryView } from '@/components/home/CategoryView';

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return Object.keys(CATEGORIES).map((category) => ({ category }));
}

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  const def = (CATEGORY_IDS as readonly string[]).includes(category) ? CATEGORIES[category as keyof typeof CATEGORIES] : null;
  return { title: def ? def.name : 'Category not found' };
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (!(CATEGORY_IDS as readonly string[]).includes(category)) notFound();
  const config = getServerConfig();
  if (config.disabledCategories.includes(category as keyof typeof CATEGORIES)) notFound();
  if (authRequired(config, 'page')) {
    const signedIn = await isAuthenticated(config, await headers());
    if (!signedIn) redirect(`/login?next=${encodeURIComponent(`/c/${category}`)}`);
  }
  return <CategoryView categoryId={category as CategoryId} />;
}
