import { describe, expect, it } from 'vitest';
import {
  createDefaultPrefs,
  loadPrefs,
  PREFS_KEY,
  PREFS_VERSION,
  sanitizePrefs,
  savePrefs,
  type Prefs,
} from '@/lib/client/storage';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, value),
  };
}

const defaults = { theme: 'dark' as const };

describe('preferences storage', () => {
  it('uses defaults when nothing is stored or storage is unavailable', () => {
    const prefs = loadPrefs(memoryStorage(), defaults);
    expect(prefs).toEqual(createDefaultPrefs(defaults));
    expect(prefs.version).toBe(PREFS_VERSION);
    expect(prefs.theme).toBe('dark');

    expect(loadPrefs(undefined, { theme: 'system' })).toEqual({ version: PREFS_VERSION, theme: 'system' });
    expect(createDefaultPrefs({ theme: 'light' })).toEqual({ version: PREFS_VERSION, theme: 'light' });
  });

  it('saves and loads theme under a versioned key', () => {
    expect(PREFS_KEY).toBe('oneapp:v1:prefs');
    expect(PREFS_VERSION).toBe(1);

    const storage = memoryStorage();
    const prefs: Prefs = { version: PREFS_VERSION, theme: 'light' };
    savePrefs(storage, prefs);
    expect(storage.getItem(PREFS_KEY)).toBe(JSON.stringify({ version: PREFS_VERSION, theme: 'light' }));
    expect(loadPrefs(storage, defaults)).toEqual({ version: PREFS_VERSION, theme: 'light' });
    expect(sanitizePrefs(loadPrefs(storage, defaults))).toEqual({ version: PREFS_VERSION, theme: 'light' });
  });

  it('sanitizes stored themes and falls back to defaults for unsupported values', () => {
    expect(sanitizePrefs({ version: PREFS_VERSION, theme: 'dark' })).toEqual({ version: PREFS_VERSION, theme: 'dark' });
    expect(sanitizePrefs({ version: PREFS_VERSION, theme: 'neon' }, { theme: 'light' })).toEqual({
      version: PREFS_VERSION,
      theme: 'light',
    });
    expect(sanitizePrefs({ version: PREFS_VERSION, theme: 42 }, defaults)).toEqual({
      version: PREFS_VERSION,
      theme: 'dark',
    });

    expect(sanitizePrefs(null)).toBeNull();
    expect(sanitizePrefs([])).toBeNull();
    expect(sanitizePrefs('dark')).toBeNull();
    expect(sanitizePrefs({})).toBeNull();
    expect(sanitizePrefs({ version: 99, theme: 'light' })).toBeNull();
  });

  it('keeps a valid theme from the old favourites/recents shape and drops removed fields', () => {
    const legacy = {
      version: PREFS_VERSION,
      theme: 'light',
      favorites: ['qr-code-generator'],
      recents: [{ slug: 'word-counter', at: 5 }],
    };
    expect(sanitizePrefs(legacy, defaults)).toEqual({ version: PREFS_VERSION, theme: 'light' });
    expect(sanitizePrefs({ theme: 'dark' }, defaults)).toEqual({ version: PREFS_VERSION, theme: 'dark' });
    expect(sanitizePrefs({ favorites: ['qr-code-generator'] }, defaults)).toBeNull();

    const storage = memoryStorage();
    storage.setItem(PREFS_KEY, JSON.stringify(legacy));
    const loaded = loadPrefs(storage, defaults);
    expect(loaded).toEqual({ version: PREFS_VERSION, theme: 'light' });
    expect('favorites' in loaded).toBe(false);
    expect('recents' in loaded).toBe(false);
    savePrefs(storage, loaded);
    expect(JSON.parse(storage.getItem(PREFS_KEY) ?? '{}')).toEqual({ version: PREFS_VERSION, theme: 'light' });
  });

  it('survives malformed stored JSON and invalid shapes', () => {
    const storage = memoryStorage();
    storage.setItem(PREFS_KEY, '{broken');
    expect(loadPrefs(storage, defaults)).toEqual(createDefaultPrefs(defaults));

    storage.setItem(PREFS_KEY, JSON.stringify({ version: PREFS_VERSION, theme: 'neon' }));
    expect(loadPrefs(storage, defaults)).toEqual(createDefaultPrefs(defaults));

    storage.setItem(PREFS_KEY, JSON.stringify({ version: 99, theme: 'light' }));
    expect(loadPrefs(storage, defaults)).toEqual(createDefaultPrefs(defaults));

    storage.setItem(PREFS_KEY, JSON.stringify(['dark']));
    expect(loadPrefs(storage, defaults)).toEqual(createDefaultPrefs(defaults));

    storage.setItem(PREFS_KEY, JSON.stringify({ version: PREFS_VERSION }));
    expect(loadPrefs(storage, defaults)).toEqual(createDefaultPrefs(defaults));
  });

  it('ignores storage access errors', () => {
    const blocked: Storage = {
      length: 0,
      clear: () => undefined,
      getItem: () => {
        throw new Error('blocked');
      },
      key: () => null,
      removeItem: () => undefined,
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadPrefs(blocked, defaults)).toEqual(createDefaultPrefs(defaults));
    expect(() => savePrefs(blocked, createDefaultPrefs(defaults))).not.toThrow();
    expect(() => savePrefs(undefined, createDefaultPrefs(defaults))).not.toThrow();
  });
});
