'use client';

import { Search } from 'lucide-react';
import { useShell } from '@/components/shell/ShellContext';
import { PasteButton } from '@/components/tool/PasteButton';

/** The home search launcher: opens the shared search sheet / command palette. */
export function HomeSearch() {
  const { openSearch } = useShell();
  return (
    <>
      <div className="mt-5 flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => openSearch()}
          className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 text-left transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background outline-none"
        >
          <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-[15px] text-muted-foreground sm:text-base">Search tools or paste a link…</span>
          <kbd className="hidden shrink-0 rounded-md border border-border bg-muted px-2 py-1 font-sans text-[11px] font-semibold text-muted-foreground md:inline-block">
            Ctrl / ⌘ K
          </kbd>
        </button>
        <PasteButton onPaste={(text) => openSearch(text)} iconOnly label="Paste anything" className="size-14 shrink-0 rounded-xl" />
      </div>
      <p className="mt-2 px-1 text-xs text-muted-foreground">
        Tip: paste a link and OneApp offers the QR generator. Paste JSON and it offers the formatter.
      </p>
    </>
  );
}
