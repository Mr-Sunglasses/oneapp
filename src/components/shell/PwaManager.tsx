'use client';

import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

/**
 * Registers the service worker, shows a non-intrusive "new version" prompt
 * instead of reloading mid-task, and surfaces an offline banner. The app is
 * installable through the web manifest; this component handles updates.
 */
export function PwaManager({ basePath, buildId }: { basePath: string; buildId: string }) {
  const [updateReady, setUpdateReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const acceptedRef = useRef(false);
  const waitingRef = useRef<ServiceWorker | null>(null);

  useEffect(() => {
    const updateOnline = () => setOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    let cancelled = false;
    let refreshing = false;
    let cleanupVisibility: (() => void) | null = null;

    const onControllerChange = () => {
      if (!acceptedRef.current || refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    const register = async () => {
      try {
        // The build id rotates the SW script URL and its cache names on every deploy.
        const swUrl = `${basePath}/sw.js?v=${encodeURIComponent(buildId)}`;
        const registration = await navigator.serviceWorker.register(swUrl, { scope: `${basePath}/` });
        if (cancelled) return;

        const offer = (worker: ServiceWorker | null) => {
          if (!worker) return;
          // Never prompt for the first install: only offer when an older worker
          // is already controlling the page and the waiting worker is new.
          if (!navigator.serviceWorker.controller || !registration.active) return;
          if (worker === registration.active) return;
          waitingRef.current = worker;
          setUpdateReady(true);
        };
        if (registration.waiting) offer(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed') offer(registration.waiting ?? installing);
          });
        });
        // Check for a new build when the app returns to the foreground.
        const onVisible = () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
        };
        document.addEventListener('visibilitychange', onVisible);
        cleanupVisibility = () => document.removeEventListener('visibilitychange', onVisible);
      } catch {
        // Service workers are an enhancement; the app still works without one.
      }
    };
    void register();

    return () => {
      cancelled = true;
      cleanupVisibility?.();
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, [basePath, buildId]);

  const applyUpdate = () => {
    const waiting = waitingRef.current;
    if (!waiting) {
      window.location.reload();
      return;
    }
    acceptedRef.current = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  };

  if (!updateReady && !offline) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 pt-[env(safe-area-inset-top)]">
      {offline ? (
        <div
          role="status"
          className="pointer-events-auto flex max-w-md items-center gap-2 rounded-xl border border-amber-500/30 bg-card px-4 py-2.5 text-sm font-medium text-foreground"
        >
          <WifiOff className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>You&apos;re offline. Tools you&apos;ve opened still work; server lookups need a connection.</span>
        </div>
      ) : null}
      {updateReady && !dismissed ? (
        <div
          role="status"
          className="pointer-events-auto flex w-full max-w-md flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2 pl-4 text-sm"
        >
          <span className="min-w-0 flex-1 py-2 font-semibold">A new version of OneApp is ready.</span>
          <Button size="default" onClick={applyUpdate} className="px-3">
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setDismissed(true)} aria-label="Dismiss update notice">
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
