'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '@/lib/server/config';
import { usePrefs } from '@/lib/client/prefs';
import { cn } from '@/lib/utils';

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export function ThemeIcon({ theme, className }: { theme: ThemePreference; className?: string }) {
  if (theme === 'light') return <Sun className={className} aria-hidden="true" />;
  if (theme === 'dark') return <Moon className={className} aria-hidden="true" />;
  return <Monitor className={className} aria-hidden="true" />;
}

/** Compact theme cycler: system → light → dark → system. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, cycleTheme } = usePrefs();
  const label = `Theme: ${THEME_LABELS[theme]}. Switch theme`;
  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none',
        className,
      )}
    >
      <ThemeIcon theme={theme} className="size-5" />
    </button>
  );
}
