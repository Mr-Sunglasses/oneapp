'use client';

import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { CATEGORIES } from '@/lib/categories';
import { tools as allTools } from '@/tools/registry';
import { isToolVisible } from '@/lib/tool-visibility';
import type { CategoryId } from '@/tools/_types';
import { useShell } from '@/components/shell/ShellContext';
import { ToolCard } from '@/components/tool/ToolCard';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { PendingLink } from '@/components/shell/PendingLink';

/**
 * Category page body. Only the serializable category id is passed from the
 * Server Component; the icon and labels are looked up here on the client.
 */
export function CategoryView({ categoryId }: { categoryId: CategoryId }) {
  const { config } = useShell();
  const category = CATEGORIES[categoryId];
  const tools = useMemo(() => allTools.filter((tool) => isToolVisible(tool, config) && tool.category === categoryId), [config, categoryId]);
  const Icon = category.icon;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-10 sm:px-6 lg:px-8 lg:pt-8">
      <PendingLink
        href="/"
        className="-ml-2 mb-4 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Home
      </PendingLink>
      <header className="mb-6 flex items-start gap-3.5">
        <div className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${category.tile}`}>
          <Icon className={`size-6 ${category.iconColor}`} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{category.name}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{category.description}</p>
        </div>
      </header>

      {tools.length === 0 ? (
        <OutputPanel title="Tools">
          <EmptyState>No tools in this category are enabled on this instance.</EmptyState>
        </OutputPanel>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {tools.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} variant="row" />
          ))}
        </div>
      )}
    </div>
  );
}
