'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import type { PublicConfig } from '@/lib/server/config';
import type { ToolSummary } from '@/tools/_types';
import { cn } from '@/lib/utils';

import { BottomNav } from '@/components/shell/BottomNav';
import { ShellContext, type ShellContextValue } from '@/components/shell/ShellContext';
import { NavigationProgressProvider } from '@/components/shell/NavigationProgress';

// Search (Base UI dialog) and the PWA manager are not needed for first paint or
// hydration: load them on demand / when the browser is idle to keep phones fast.
const Sidebar = dynamic(() => import('@/components/shell/Sidebar').then((mod) => mod.Sidebar), {
  ssr: false,
});
const SearchOverlay = dynamic(() => import('@/components/shell/SearchOverlay').then((mod) => mod.SearchOverlay), {
  ssr: false,
});
const PwaManager = dynamic(() => import('@/components/shell/PwaManager').then((mod) => mod.PwaManager), {
  ssr: false,
});

/**
 * App frame: desktop sidebar + phone bottom tabs, one shared search overlay
 * (full-screen sheet on phones, command palette on desktop), skip link and
 * PWA update/offline notices.
 */
const SIDEBAR_KEY = 'oneapp:v1:sidebar-collapsed';

export function AppShell({
  config,
  availableTools,
  children,
}: {
  config: PublicConfig;
  availableTools: ToolSummary[];
  children: ReactNode;
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchMounted, setSearchMounted] = useState(false);
  const [initialQuery, setInitialQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const [pwaReady, setPwaReady] = useState(false);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    try {
      setSidebarCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === '1');
    } catch {
      // Storage may be blocked; default layout is fine.
    }
  }, []);

  useEffect(() => {
    // The desktop sidebar is hidden on phones; skip loading and hydrating it
    // unless the viewport actually shows it.
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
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
  }, []);

  useEffect(() => {
    // Load the PWA manager and register the service worker only once the
    // browser is idle, keeping it off the critical path and input latency.
    let cancelled = false;
    let idleHandle: number | null = null;
    let timer: number | null = null;
    const enable = () => {
      if (!cancelled) setPwaReady(true);
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleHandle = window.requestIdleCallback(enable, { timeout: 2500 });
    } else {
      timer = window.setTimeout(enable, 1500);
    }
    return () => {
      cancelled = true;
      if (idleHandle !== null) window.cancelIdleCallback(idleHandle);
      if (timer !== null) window.clearTimeout(timer);
    };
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
        {desktop ? <Sidebar collapsed={sidebarCollapsed} onToggle={toggleSidebar} /> : null}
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
            initialQuery={initialQuery}
            onInitialQueryConsumed={consumeInitialQuery}
          />
        ) : null}
        {pwaReady ? <PwaManager basePath={config.basePath} buildId={config.buildId} /> : null}
      </NavigationProgressProvider>
    </ShellContext.Provider>
  );
}
