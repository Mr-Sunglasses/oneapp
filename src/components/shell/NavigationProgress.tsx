'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';

type NavigationProgressContextValue = {
  reportPending: (id: string, pending: boolean) => void;
};

const NavigationProgressContext = createContext<NavigationProgressContextValue | null>(null);

/** Lets pending links report into the shared top progress bar. */
export function useNavigationProgress(): NavigationProgressContextValue | null {
  return useContext(NavigationProgressContext);
}

/** Safety net if a link unmounts mid-navigation and no route commit arrives. */
const SAFETY_CLEAR_MS = 15_000;

/**
 * Tracks pending link navigations from around the app and renders one thin
 * top progress bar. No streamed Suspense boundary is involved; the bar is a
 * pure CSS overlay driven by the link pending state.
 */
export function NavigationProgressProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const pendingIds = useRef(new Set<string>());
  const pendingAnchors = useRef(new Map<string, HTMLAnchorElement>());
  const globalLinkSeq = useRef(0);
  const [active, setActive] = useState(false);
  const safetyTimer = useRef<number | null>(null);

  const clearAnchor = useCallback((id: string) => {
    const anchor = pendingAnchors.current.get(id);
    if (!anchor) return;
    pendingAnchors.current.delete(id);
    anchor.removeAttribute('aria-busy');
    anchor.removeAttribute('data-link-pending');
    anchor.style.opacity = '';
  }, []);

  const clearAllAnchors = useCallback(() => {
    for (const id of [...pendingAnchors.current.keys()]) clearAnchor(id);
  }, [clearAnchor]);

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimer.current === null) return;
    window.clearTimeout(safetyTimer.current);
    safetyTimer.current = null;
  }, []);

  const sync = useCallback(() => {
    const next = pendingIds.current.size > 0;
    setActive(next);
    clearSafetyTimer();
    if (next) {
      safetyTimer.current = window.setTimeout(() => {
        pendingIds.current.clear();
        clearAllAnchors();
        setActive(false);
        safetyTimer.current = null;
      }, SAFETY_CLEAR_MS);
    }
  }, [clearSafetyTimer, clearAllAnchors]);

  const reportPending = useCallback(
    (id: string, pending: boolean) => {
      const has = pendingIds.current.has(id);
      if (pending === has) return;
      if (pending) pendingIds.current.add(id);
      else {
        pendingIds.current.delete(id);
        clearAnchor(id);
      }
      sync();
    },
    [sync, clearAnchor],
  );

  // A committed route change ends the pending phase, including links that
  // unmounted with a closing search sheet or dialog.
  useEffect(() => {
    if (pendingIds.current.size === 0) return;
    pendingIds.current.clear();
    clearAllAnchors();
    sync();
  }, [pathname, sync, clearAllAnchors]);

  useEffect(() => clearSafetyTimer, [clearSafetyTimer]);

  // Server-rendered home/category links opt into client navigation with a
  // data attribute instead of hydrating a Link wrapper per card. The click is
  // delegated here so the page only ships a handful of client islands.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest<HTMLAnchorElement>('a[data-global-link][href]');
      if (!anchor || anchor.hasAttribute('download')) return;
      if (anchor.target && anchor.target !== '_self') return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      const id = `global-${++globalLinkSeq.current}`;
      pendingAnchors.current.set(id, anchor);
      anchor.setAttribute('aria-busy', 'true');
      anchor.setAttribute('data-link-pending', 'true');
      anchor.style.opacity = '0.6';
      reportPending(id, true);
      router.push(`${url.pathname}${url.search}${url.hash}`);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [router, reportPending]);

  const value = useMemo(() => ({ reportPending }), [reportPending]);

  return (
    <NavigationProgressContext.Provider value={value}>
      {children}
      {active ? (
        <div
          data-navigation-progress="true"
          aria-hidden="true"
          className="navigation-progress pointer-events-none fixed inset-x-0 top-0 z-[80] h-0.5 overflow-hidden print:hidden"
        >
          <span className="navigation-progress-bar block h-full w-full origin-left bg-primary" />
        </div>
      ) : null}
    </NavigationProgressContext.Provider>
  );
}
