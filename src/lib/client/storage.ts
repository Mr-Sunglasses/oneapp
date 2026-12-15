import type { ThemePreference } from '@/lib/server/config';

export const PREFS_KEY = 'oneapp:v1:prefs';
export const PREFS_VERSION = 1;

export type Prefs = {
  version: number;
  theme: ThemePreference;
};

export type PrefsDefaults = {
  theme: ThemePreference;
};

function normalizeTheme(value: unknown, fallback: ThemePreference): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : fallback;
}

export function sanitizePrefs(input: unknown, defaults: PrefsDefaults = { theme: 'system' }): Prefs | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  if (!('theme' in raw)) return null;
  if (raw.version !== undefined && raw.version !== PREFS_VERSION) return null;
  return {
    version: PREFS_VERSION,
    theme: normalizeTheme(raw.theme, defaults.theme),
  };
}

export function createDefaultPrefs(defaults: PrefsDefaults): Prefs {
  return {
    version: PREFS_VERSION,
    theme: normalizeTheme(defaults.theme, 'system'),
  };
}

export function loadPrefs(storage: Storage | undefined, defaults: PrefsDefaults): Prefs {
  if (!storage) return createDefaultPrefs(defaults);
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (!raw) return createDefaultPrefs(defaults);
    return sanitizePrefs(JSON.parse(raw), defaults) ?? createDefaultPrefs(defaults);
  } catch {
    return createDefaultPrefs(defaults);
  }
}

export function savePrefs(storage: Storage | undefined, prefs: Prefs): void {
  if (!storage) return;
  try {
    storage.setItem(PREFS_KEY, JSON.stringify({ version: PREFS_VERSION, theme: prefs.theme }));
  } catch {
    // Storage can be full or disabled (private mode); the app still works for this session.
  }
}
