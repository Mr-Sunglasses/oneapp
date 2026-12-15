'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicConfig } from '@/lib/server/config';
import { tools as allTools } from '@/tools/registry';
import type { ToolMeta } from '@/tools/_types';
import { cn } from '@/lib/utils';
import { SIDEBAR_KEY, Sidebar } from '@/components/shell/Sidebar';
import { BottomNav } from '@/components/shell/BottomNav';
import { ShellContext, type ShellContextValue } from '@/components/shell/ShellContext';
import { NavigationProgressProvider } from '@/components/shell/NavigationProgress';

// Search (Base UI dialog) and the PWA manager are not needed for first paint or
// hydration: load them on demand / when the browser is idle to keep phones fast.
const SearchOverlay = dynamic(() => import('@/components/shell/SearchOverlay').then((mod) => mod.SearchOverlay), {
  ssr: false,
});
const PwaManager = dynamic(() => import('@/components/shell/PwaManager').then((mod) => mod.PwaManager), {
  ssr: false,
});

export function isToolVisible(meta: ToolMeta, config: PublicConfig): boolean {
  if (meta.runtime !== 'client' && !config.serverTools) return false;
  if (meta.risk === 'abuse' && !config.allowAbuseTools) return false;
  if (config.disabledTools.includes(meta.slug)) return false;
  if (config.enabledTools.length > 0 && !config.enabledTools.includes(meta.slug)) return false;
  if (config.disabledCategories.includes(meta.category)) return false;
  return true;
}

/**
 * App frame: desktop sidebar + phone bottom tabs, one shared search overlay
 * (full-screen sheet on phones, command palette on desktop), skip link and
 * PWA update/offline notices.
 */
export function AppShell({ config, children }: { config: PublicConfig; children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMounted, setSearchMounted] = useState(false);
  const [initialQuery, setInitialQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pwaReady, setPwaReady] = useState(false);
  const [ready, setReady] = useState(false);

  const availableTools = useMemo(() => allTools.filter((tool) => isToolVisible(tool, config)), [config]);

  useLayoutEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === '1');
    } catch {
      // Storage may be blocked; default layout is fine.
    }
  }, []);

  useEffect(() => {
    // Signals to tests that client listeners are attached (mirrors ToolShell's data-tool-ready).
    setReady(true);

    // Open the overlay when launched from the manifest's Search shortcut.
    const url = new URL(window.location.href);
    if (url.searchParams.get('search') === '1') {
      url.searchParams.delete('search');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      setInitialQuery('');
      setSearchMounted(true);
      setSearchOpen(true);
    }

    // Register the service worker after the first paint/hydration so it never
    // competes with the critical path. The offline test waits for readiness.
    const timer = window.setTimeout(() => setPwaReady(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((current) => {
      const next = !current;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      } catch {
        // Ignore.
      }
      return next;
    });
  }, []);

  const openSearch = useCallback((query = '') => {
    setInitialQuery(query);
    setSearchMounted(true);
    setSearchOpen(true);
  }, []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const consumeInitialQuery = useCallback(() => setInitialQuery(''), []);
  const onSearchOpenChange = useCallback((open: boolean) => {
    setSearchOpen(open);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setInitialQuery('');
        setSearchMounted(true);
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const contextValue = useMemo<ShellContextValue>(
    () => ({ config, availableTools, openSearch, closeSearch }),
    [config, availableTools, openSearch, closeSearch],
  );

  return (
    <ShellContext.Provider value={contextValue}>
      <NavigationProgressProvider>
        <a
          href="#main"
          className="sr-only z-[70] rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <Sidebar collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
        <div
          className={cn(
            'min-h-dvh min-w-0 transition-[padding] duration-200',
            sidebarCollapsed ? 'lg:pl-[4.75rem]' : 'lg:pl-[17rem]',
          )}
        >
          <main
            id="main"
            data-app-ready={ready ? 'true' : undefined}
            className="min-h-dvh min-w-0 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-8"
          >
            {children}
          </main>
        </div>
        <BottomNav searchOpen={searchOpen} />
        {searchMounted ? (
          <SearchOverlay
            open={searchOpen}
            onOpenChange={onSearchOpenChange}
            tools={availableTools}
            initialQuery={initialQuery}
            onInitialQueryConsumed={consumeInitialQuery}
          />
        ) : null}
        {pwaReady ? <PwaManager basePath={config.basePath} buildId={config.buildId} /> : null}
      </NavigationProgressProvider>
    </ShellContext.Provider>
  );
}
