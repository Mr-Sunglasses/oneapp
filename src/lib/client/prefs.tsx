'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ThemePreference } from '@/lib/server/config';
import { createDefaultPrefs, loadPrefs, savePrefs, type Prefs, type PrefsDefaults } from '@/lib/client/storage';

export const THEME_ORDER: ThemePreference[] = ['system', 'light', 'dark'];

export const THEME_COLORS: Record<'light' | 'dark', string> = {
  light: '#fafafa',
  dark: '#101012',
};

type PrefsContextValue = {
  theme: ThemePreference;
  hydrated: boolean;
  setTheme: (theme: ThemePreference) => void;
  cycleTheme: () => void;
};

const PrefsContext = createContext<PrefsContextValue | null>(null);

function applyTheme(theme: ThemePreference): void {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = theme === 'dark' || (theme === 'system' && prefersDark);
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = dark ? 'dark' : 'light';
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', THEME_COLORS[dark ? 'dark' : 'light']);
    meta.removeAttribute('media');
  }
}

export function PrefsProvider({ defaults, children }: { defaults: PrefsDefaults; children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(() => createDefaultPrefs(defaults));
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const loaded = loadPrefs(window.localStorage, defaults);
    setPrefs(loaded);
    setHydrated(true);
  }, [defaults]);

  useEffect(() => {
    if (!hydrated) return;
    savePrefs(window.localStorage, prefs);
  }, [prefs, hydrated]);

  useEffect(() => {
    // The inline head script applies the stored theme before paint; wait for
    // hydration so the server default theme never flashes over it.
    if (!hydrated) return;
    applyTheme(prefs.theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (prefs.theme === 'system') applyTheme('system');
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [prefs.theme, hydrated]);

  const setTheme = useCallback((theme: ThemePreference) => {
    setPrefs((current) => ({ ...current, theme }));
  }, []);

  const cycleTheme = useCallback(() => {
    setPrefs((current) => {
      const index = THEME_ORDER.indexOf(current.theme);
      const next = THEME_ORDER[(index + 1) % THEME_ORDER.length] ?? 'system';
      return { ...current, theme: next };
    });
  }, []);

  const value = useMemo<PrefsContextValue>(
    () => ({ theme: prefs.theme, hydrated, setTheme, cycleTheme }),
    [prefs.theme, hydrated, setTheme, cycleTheme],
  );

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  const context = useContext(PrefsContext);
  if (!context) throw new Error('usePrefs must be used inside PrefsProvider');
  return context;
}
