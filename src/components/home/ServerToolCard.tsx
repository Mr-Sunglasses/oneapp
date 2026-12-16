import type { ToolMeta } from '@/tools/_types';

/** Server-rendered tool row for the home page's long tool list. */
export function ServerToolCard({ tool, basePath = '' }: { tool: ToolMeta; basePath?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card transition-colors hover:border-foreground/25">
      <a
        href={`${basePath}/t/${tool.slug}`}
        data-global-link=""
        className="flex min-h-11 min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{tool.name}</span>
          <span className="line-clamp-1 text-xs text-muted-foreground">{tool.description}</span>
        </span>
        {tool.runtime !== 'client' ? (
          <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            server
          </span>
        ) : null}
      </a>
    </div>
  );
}
