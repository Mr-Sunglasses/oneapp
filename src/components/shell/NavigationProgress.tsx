'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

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
  const pendingIds = useRef(new Set<string>());
  const [active, setActive] = useState(false);
  const safetyTimer = useRef<number | null>(null);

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
        setActive(false);
        safetyTimer.current = null;
      }, SAFETY_CLEAR_MS);
    }
  }, [clearSafetyTimer]);

  const reportPending = useCallback(
    (id: string, pending: boolean) => {
      const has = pendingIds.current.has(id);
      if (pending === has) return;
      if (pending) pendingIds.current.add(id);
      else pendingIds.current.delete(id);
      sync();
    },
    [sync],
  );

  // A committed route change ends the pending phase, including links that
  // unmounted with a closing search sheet or dialog.
  useEffect(() => {
    if (pendingIds.current.size === 0) return;
    pendingIds.current.clear();
    sync();
  }, [pathname, sync]);

  useEffect(() => clearSafetyTimer, [clearSafetyTimer]);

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
