'use client';

import { usePathname } from 'next/navigation';
import { Home, LayoutGrid, Search } from 'lucide-react';
import { useKeyboardOpen } from '@/lib/client/hooks';
import { usePrefs } from '@/lib/client/prefs';
import { cn } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { THEME_LABELS, ThemeIcon } from '@/components/shell/ThemeToggle';

/**
 * Phone navigation: four large bottom tabs above the home-indicator safe area.
 * Hidden while the on-screen keyboard is open so it never fights the input.
 */
export function BottomNav({ searchOpen }: { searchOpen: boolean }) {
  const pathname = usePathname();
  const keyboardOpen = useKeyboardOpen();
  const { openSearch, config } = useShell();
  const basePath = config.basePath;
  const { theme, cycleTheme } = usePrefs();

  if (keyboardOpen) return null;

  const itemClasses = (active: boolean) =>
    cn(
      'flex min-h-16 min-w-11 cursor-pointer flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold transition-colors outline-none focus-visible:bg-muted',
      active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
    );

  const iconWrap = (active: boolean) =>
    cn(
      'flex h-7 w-12 items-center justify-center rounded-lg transition-colors',
      active ? 'bg-muted text-foreground' : 'text-muted-foreground',
    );

  const homeActive = pathname === '/' && !searchOpen;
  const themeLabel = `Theme: ${THEME_LABELS[theme]}. Switch theme`;

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-4">
        <a href={`${basePath}/`} data-global-link="" aria-current={homeActive ? 'page' : undefined} className={itemClasses(homeActive)}>
          <span className={iconWrap(homeActive)}>
            <Home className={cn('size-[21px]', homeActive && 'stroke-[2.2]')} aria-hidden="true" />
          </span>
          <span>Home</span>
        </a>

        <button
          type="button"
          onClick={() => openSearch()}
          aria-haspopup="dialog"
          aria-expanded={searchOpen}
          className={itemClasses(searchOpen)}
        >
          <span className={iconWrap(searchOpen)}>
            <Search className={cn('size-[21px]', searchOpen && 'stroke-[2.2]')} aria-hidden="true" />
          </span>
          <span>Search</span>
        </button>

        <a href={`${basePath}/#all-tools`} data-global-link="" className={itemClasses(false)}>
          <span className={iconWrap(false)}>
            <LayoutGrid className="size-[21px]" aria-hidden="true" />
          </span>
          <span>All tools</span>
        </a>

        <button type="button" onClick={cycleTheme} aria-label={themeLabel} title={themeLabel} className={itemClasses(false)}>
          <span className={iconWrap(false)}>
            <ThemeIcon theme={theme} className="size-[21px]" />
          </span>
          <span>Theme</span>
        </button>
      </div>
    </nav>
  );
}
