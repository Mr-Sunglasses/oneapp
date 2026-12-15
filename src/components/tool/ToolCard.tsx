'use client';

import { ChevronRight, Server } from 'lucide-react';
import type { ToolMeta } from '@/tools/_types';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { PendingLink } from '@/components/shell/PendingLink';

export function ToolCard({ tool, variant = 'tile' }: { tool: ToolMeta; variant?: 'tile' | 'row' }) {
  const category = CATEGORIES[tool.category];
  const Icon = tool.icon;

  if (variant === 'row') {
    return (
      <div className="min-w-0 rounded-xl border border-border bg-card transition-colors hover:border-foreground/25">
        <PendingLink
          href={`/t/${tool.slug}`}
          className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-lg', category.tile)}>
            <Icon className={cn('size-5', category.iconColor)} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-foreground">{tool.name}</span>
            <span className="line-clamp-1 text-xs text-muted-foreground">{tool.description}</span>
          </span>
          {tool.runtime !== 'client' ? (
            <Server className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-label="Uses server" />
          ) : null}
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
        </PendingLink>
      </div>
    );
  }

  return (
    <div className="relative flex min-w-0 rounded-xl border border-border bg-card transition-colors hover:border-foreground/25">
      <PendingLink
        href={`/t/${tool.slug}`}
        className="flex min-h-[8.25rem] min-w-0 flex-1 flex-col gap-2 rounded-xl p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn('flex size-11 items-center justify-center rounded-lg', category.tile)}>
          <Icon className={cn('size-5', category.iconColor)} aria-hidden="true" />
        </span>
        <span className="block text-sm leading-snug font-semibold text-foreground">{tool.name}</span>
        <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{tool.description}</span>
      </PendingLink>
    </div>
  );
}
