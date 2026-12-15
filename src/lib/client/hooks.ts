'use client';

import { useEffect, useState } from 'react';

export type Capabilities = {
  mounted: boolean;
  secureContext: boolean;
  camera: boolean;
  clipboardRead: boolean;
  clipboardWrite: boolean;
  share: boolean;
  shareFiles: boolean;
  serviceWorker: boolean;
  wasm: boolean;
  standalone: boolean;
};

const INITIAL_CAPABILITIES: Capabilities = {
  mounted: false,
  secureContext: false,
  camera: false,
  clipboardRead: false,
  clipboardWrite: false,
  share: false,
  shareFiles: false,
  serviceWorker: false,
  wasm: false,
  standalone: false,
};

/** Browser capability checks. Everything is false during SSR/hydration. */
export function useCapabilities(): Capabilities {
  const [capabilities, setCapabilities] = useState<Capabilities>(INITIAL_CAPABILITIES);

  useEffect(() => {
    const secure = window.isSecureContext;
    let shareFiles = false;
    try {
      const testFile = new File(['x'], 'test.txt', { type: 'text/plain' });
      shareFiles = typeof navigator.canShare === 'function' && navigator.canShare({ files: [testFile] });
    } catch {
      shareFiles = false;
    }
    setCapabilities({
      mounted: true,
      secureContext: secure,
      camera: Boolean(navigator.mediaDevices?.getUserMedia),
      clipboardRead: Boolean(navigator.clipboard?.readText),
      clipboardWrite: Boolean(navigator.clipboard?.writeText),
      share: typeof navigator.share === 'function',
      shareFiles,
      serviceWorker: 'serviceWorker' in navigator,
      wasm: typeof WebAssembly === 'object',
      standalone:
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone),
    });
  }, []);

  return capabilities;
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    let baseline = window.innerHeight;
    let width = window.innerWidth;
    let keyboardOpen = false;
    let rotateTimer: ReturnType<typeof setTimeout> | null = null;

    const update = () => {
      // Rotation or a window resize changes the closed-keyboard baseline.
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        baseline = window.innerHeight;
      }
      const height = viewport.height;
      keyboardOpen = baseline - height > 150 && height < baseline * 0.8;
      setOpen(keyboardOpen);
      if (!keyboardOpen) baseline = window.innerHeight;
    };
    const onOrientationChange = () => {
      // Some browsers update innerWidth/innerHeight just after the event fires.
      if (rotateTimer) clearTimeout(rotateTimer);
      rotateTimer = setTimeout(() => {
        rotateTimer = null;
        width = window.innerWidth;
        baseline = window.innerHeight;
        update();
      }, 120);
    };

    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', onOrientationChange);
    return () => {
      if (rotateTimer) clearTimeout(rotateTimer);
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', onOrientationChange);
    };
  }, []);
  return open;
}

function decodeBase64Url(value: string): string | null {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Read `#i=<base64url>` prefill links produced by "paste anything" / share target. */
export function usePastedInput(): string | null {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#i=')) return;
    const decoded = decodeBase64Url(hash.slice(3));
    if (decoded !== null) setValue(decoded);
  }, []);
  return value;
}

export function decodeHashState(hash: string): Record<string, unknown> | null {
  if (!hash.startsWith('#s=')) return null;
  const decoded = decodeBase64Url(hash.slice(3));
  if (!decoded) return null;
  try {
    const parsed = JSON.parse(decoded) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function encodeHashState(state: Record<string, unknown>): string {
  return `#s=${encodeBase64Url(JSON.stringify(state))}`;
}

/**
 * Shareable, non-sensitive tool state lives in the URL hash only. `sensitive`
 * tools never call this hook (or pass `enabled: false`).
 */
export function useHashState<T extends Record<string, unknown>>(
  initial: T,
  options: { enabled?: boolean; pick?: (state: T) => Record<string, unknown> } = {},
) {
  const enabled = options.enabled !== false;
  const [state, setState] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setReady(true);
      return;
    }
    const stored = decodeHashState(window.location.hash);
    if (stored) setState((current) => ({ ...current, ...stored }) as T);
    setReady(true);
    // Only on mount: subsequent writes are one-way to avoid loops.
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !ready) return;
    const pick = options.pick ?? ((value: T) => value);
    const hash = encodeHashState(pick(state));
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    window.history.replaceState(window.history.state, '', url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, ready, enabled]);

  return [state, setState, ready] as const;
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
