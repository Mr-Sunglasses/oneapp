import { ArrowRight } from 'lucide-react';
import type { ToolMeta } from '@/tools/_types';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/shell/Logo';
import { Badge } from '@/components/ui/badge';
import { HomeSearch } from '@/components/home/HomeSearch';
import { ServerToolCard } from '@/components/home/ServerToolCard';

/**
 * Home screen (server component): search launcher, category tiles and the full
 * tool list are rendered on the server so the phone only hydrates a handful of
 * small islands.
 */
export function HomeServerView({ tools, basePath = '' }: { tools: ToolMeta[]; basePath?: string }) {
  const groups = new Map<string, ToolMeta[]>();
  for (const tool of tools) {
    const list = groups.get(tool.category) ?? [];
    list.push(tool);
    groups.set(tool.category, list);
  }
  const categoryGroups = [...groups.entries()]
    .map(([id, list]) => ({ category: CATEGORIES[id as keyof typeof CATEGORIES], tools: list }))
    .sort((a, b) => a.category.name.localeCompare(b.category.name));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-10 sm:px-6 lg:px-8 lg:pt-8">
      <div className="mb-6 flex items-center justify-between lg:hidden">
        <Logo basePath={basePath} />
        <Badge>{tools.length} tools</Badge>
      </div>

      <section className="mb-9">
        <h1 className="max-w-2xl text-3xl leading-tight font-semibold tracking-tight text-foreground sm:text-4xl">
          Everyday tools, fast and private
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
          {tools.length} utilities for text, data, images, PDFs and the web. Most run entirely in your browser.
        </p>
        <HomeSearch />
      </section>

      <section aria-labelledby="categories-heading" className="mb-9">
        <div className="mb-3">
          <h2 id="categories-heading" className="text-lg font-semibold tracking-tight">Categories</h2>
          <p className="text-xs text-muted-foreground">Browse by what you are trying to do.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {categoryGroups.map(({ category, tools: categoryTools }) => {
            const Icon = category.icon;
            return (
              <a
                key={category.id}
                href={`${basePath}/c/${category.id}`}
                data-global-link=""
                className="group flex min-h-[5.5rem] min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-foreground/25 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-lg', category.tile)}>
                  <Icon className={cn('size-5', category.iconColor)} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{category.shortName}</span>
                  <span className="block text-xs text-muted-foreground">
                    {categoryTools.length} {categoryTools.length === 1 ? 'tool' : 'tools'}
                  </span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground/50" aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </section>

      <section id="all-tools" aria-labelledby="all-tools-heading" className="scroll-mt-4">
        <div className="mb-4 flex items-end justify-between gap-2">
          <div>
            <h2 id="all-tools-heading" className="text-lg font-semibold tracking-tight">All tools</h2>
            <p className="text-xs text-muted-foreground">{tools.length} tools</p>
          </div>
        </div>
        <div className="space-y-6">
          {categoryGroups.map(({ category, tools: categoryTools }) => {
            const Icon = category.icon;
            return (
              <div key={category.id} className="home-tools-group">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon className={cn('size-4 shrink-0', category.iconColor)} aria-hidden="true" />
                    <h3 className="truncate text-sm font-semibold text-foreground">{category.name}</h3>
                    <span className="text-xs text-muted-foreground">{categoryTools.length}</span>
                  </div>
                  <a
                    href={`${basePath}/c/${category.id}`}
                    data-global-link=""
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
                  >
                    View category
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </a>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {categoryTools.map((tool) => (
                    <ServerToolCard key={tool.slug} tool={tool} basePath={basePath} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
