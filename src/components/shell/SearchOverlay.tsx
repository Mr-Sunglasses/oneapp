'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronRight, ClipboardPaste, Search, Server } from 'lucide-react';
import type { ToolMeta } from '@/tools/_types';
import { tools as allTools } from '@/tools/registry';
import { isToolVisible } from '@/lib/tool-visibility';
import { CATEGORIES } from '@/lib/categories';
import { analyzePasted, buildPrefillHref, searchTools } from '@/lib/search';
import { useShell } from '@/components/shell/ShellContext';
import { cn } from '@/lib/utils';
import { ResponsiveDialog } from '@/components/ui/responsive-dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PasteButton } from '@/components/tool/PasteButton';
import { PendingLink } from '@/components/shell/PendingLink';
import { useNavigationProgress } from '@/components/shell/NavigationProgress';

const PLANNED_NAMES: Record<string, string> = {
  'url-parser': 'URL parser',
  'redirect-tracer': 'Redirect tracer',
  'jwt-decoder': 'JWT decoder',
  'color-converter': 'Colour converter',
  'contrast-checker': 'Contrast checker',
  'json-formatter': 'JSON formatter',
  'unix-timestamp-converter': 'Unix timestamp converter',
  'base64-text': 'Base64 text',
  'word-counter': 'Word counter',
  'text-diff': 'Text diff',
  'qr-code-generator': 'QR code generator',
};

type SearchOverlayProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialQuery?: string;
  onInitialQueryConsumed?: () => void;
};

const ROW_CLASS =
  'flex min-h-16 min-w-0 items-center gap-3 rounded-xl px-2 py-2 transition-colors outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring';

function ResultRow({
  tool,
  activePath,
  onClose,
}: {
  tool: ToolMeta;
  activePath: string;
  onClose: () => void;
}) {
  const category = CATEGORIES[tool.category];
  const Icon = tool.icon;
  const path = `/t/${tool.slug}`;
  return (
    <PendingLink
      href={path}
      replace
      reportOnClick={activePath !== path}
      onClick={onClose}
      className={ROW_CLASS}
    >
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-lg', category.tile)}>
        <Icon className={cn('size-5', category.iconColor)} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-semibold text-foreground">{tool.name}</span>
        <span className="line-clamp-1 text-xs text-muted-foreground">{tool.description}</span>
      </span>
      {tool.runtime !== 'client' ? <Server className="size-4 shrink-0 text-muted-foreground" aria-label="Uses server" /> : null}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
    </PendingLink>
  );
}

function PasteRowContent({ name }: { name: string }) {
  return (
    <>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-card text-foreground">
        <ClipboardPaste className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-foreground">{name}</span>
        <span className="line-clamp-1 text-xs text-muted-foreground">Use the pasted content without retyping</span>
      </span>
      <Badge tone="primary">Open</Badge>
    </>
  );
}

function PasteRowHardReload({
  slug,
  name,
  query,
  basePath,
  onHardNavigate,
}: {
  slug: string;
  name: string;
  query: string;
  basePath: string;
  onHardNavigate: (href: string) => void;
}) {
  const id = useId();
  const progress = useNavigationProgress();
  const [pending, setPending] = useState(false);
  const href = buildPrefillHref(slug, query.trim());
  const className =
    'flex min-h-16 min-w-0 items-center gap-3 rounded-xl bg-muted px-2 py-2 transition-colors outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <a
      href={`${basePath}${href}`}
      onClick={(event) => {
        event.preventDefault();
        setPending(true);
        progress?.reportPending(id, true);
        onHardNavigate(href);
      }}
      aria-busy={pending || undefined}
      data-link-pending={pending ? 'true' : undefined}
      className={cn(className, pending && 'opacity-60')}
    >
      <PasteRowContent name={name} />
    </a>
  );
}

function PasteRow({
  slug,
  name,
  query,
  live,
  basePath,
  activePath,
  onCloseForReplacement,
  onHardNavigate,
}: {
  slug: string;
  name: string;
  query: string;
  live: boolean;
  basePath: string;
  activePath: string;
  onCloseForReplacement: () => void;
  onHardNavigate: (href: string) => void;
}) {
  if (!live) {
    return (
      <div className="flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 opacity-70">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <ClipboardPaste className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{name}</span>
          <span className="text-xs text-muted-foreground">Not available on this instance</span>
        </span>
        <Badge>Unavailable</Badge>
      </div>
    );
  }
  const targetPath = `/t/${slug}`;
  if (activePath === targetPath) {
    return <PasteRowHardReload slug={slug} name={name} query={query} basePath={basePath} onHardNavigate={onHardNavigate} />;
  }
  const href = buildPrefillHref(slug, query.trim());
  return (
    <PendingLink
      href={href}
      replace
      reportOnClick
      onClick={onCloseForReplacement}
      className="flex min-h-16 min-w-0 items-center gap-3 rounded-xl bg-muted px-2 py-2 transition-colors outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
    >
      <PasteRowContent name={name} />
    </PendingLink>
  );
}

/**
 * One search experience for both form factors (plan section 6.1): a
 * full-screen sheet on phones, a command palette on desktop. Includes
 * "paste anything" detection and one-tap clipboard paste.
 */
export function SearchOverlay({ open, onOpenChange, initialQuery, onInitialQueryConsumed }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const dismissThenRef = useRef<((action: () => void) => void) | null>(null);
  const closeReplacedRef = useRef<(() => void) | null>(null);
  const registerDismissThen = useCallback((fn: ((action: () => void) => void) | null) => {
    dismissThenRef.current = fn;
  }, []);
  const registerCloseReplaced = useCallback((fn: (() => void) | null) => {
    closeReplacedRef.current = fn;
  }, []);
  const closeForReplacement = useCallback(() => {
    closeReplacedRef.current?.();
  }, []);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      // Fresh open: apply any prefilled query, otherwise clear stale text.
      wasOpenRef.current = true;
      if (initialQuery) {
        setQuery(initialQuery);
        onInitialQueryConsumed?.();
      } else {
        setQuery('');
      }
      return;
    }
    if (initialQuery) {
      setQuery(initialQuery);
      onInitialQueryConsumed?.();
    }
  }, [open, initialQuery, onInitialQueryConsumed]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  const { config } = useShell();
  // The registry (metadata + icons + paste matchers) is loaded with this lazy
  // overlay chunk, not with the initial shell bundle.
  const tools = useMemo(() => allTools.filter((tool) => isToolVisible(tool, config)), [config]);
  const pathname = usePathname();
  const activePath =
    config.basePath && pathname.startsWith(config.basePath)
      ? pathname.slice(config.basePath.length) || '/'
      : pathname;
  const analysis = useMemo(() => analyzePasted(query), [query]);
  const results = useMemo(() => searchTools(tools, query, 40), [tools, query]);
  const liveSlugs = useMemo(() => new Set(tools.map((tool) => tool.slug)), [tools]);
  const showPaste = query.trim().length > 0 && analysis.confidence >= 0.5 && analysis.suggestions.length > 0;
  const pasteRows = showPaste
    ? analysis.suggestions.map((slug) => ({
        slug,
        live: liveSlugs.has(slug),
        name: tools.find((tool) => tool.slug === slug)?.name ?? PLANNED_NAMES[slug] ?? slug,
      }))
    : [];

  const navigateHard = (href: string) => {
    // A full document load is deliberate when the target is the same tool with
    // a new #i= prefill, which needs a fresh mount to read the hash.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    const action = () => window.location.assign(`${config.basePath}${href}`);
    if (dismissThenRef.current) dismissThenRef.current(action);
    else action();
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search"
      description="Find a tool or paste anything."
      fullscreenOnMobile
      registerDismissThen={registerDismissThen}
      registerCloseReplaced={registerCloseReplaced}
      className="md:w-[min(92vw,40rem)]"
    >
      <div className="sticky top-0 z-10 border-b border-border bg-card px-4 pt-3 pb-3">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search tools or paste anything…"
              aria-label="Search tools or paste anything"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="h-12 rounded-xl pr-3 pl-10 text-base"
            />
          </div>
          <PasteButton
            onPaste={(text) => setQuery(text)}
            iconOnly
            variant="outline"
            label="Paste from clipboard"
            className="size-12 rounded-xl"
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
          {query.trim() ? `${results.length} ${results.length === 1 ? 'tool' : 'tools'}` : `${tools.length} tools`}
        </p>
      </div>

      <div className="px-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {showPaste ? (
          <section aria-label="Paste anything" className="mb-4">
            <h3 className="mb-1 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {analysis.label}
            </h3>
            <div className="space-y-1">
              {pasteRows.map((row) => (
                <PasteRow
                  key={row.slug}
                  {...row}
                  query={query}
                  basePath={config.basePath}
                  activePath={activePath}
                  onCloseForReplacement={closeForReplacement}
                  onHardNavigate={navigateHard}
                />
              ))}
            </div>
          </section>
        ) : null}

        {query.trim() && results.length === 0 && !showPaste ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-6 text-center">
            <p className="text-base font-semibold text-foreground">No tool matches “{query.trim()}”</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try a shorter phrase, or paste a link and let OneApp suggest a tool.
            </p>
          </div>
        ) : (
          <section aria-label={query.trim() ? 'Search results' : 'All tools'}>
            <h3 className="mb-1 px-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {query.trim() ? 'Tools' : 'All tools'}
            </h3>
            <div className="space-y-0.5">
              {results.map((tool) => (
                <ResultRow key={tool.slug} tool={tool} activePath={activePath} onClose={closeForReplacement} />
              ))}
            </div>
          </section>
        )}
      </div>
    </ResponsiveDialog>
  );
}
