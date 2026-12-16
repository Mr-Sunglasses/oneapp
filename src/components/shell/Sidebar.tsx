'use client';

import { usePathname } from 'next/navigation';
import {
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORIES, type CategoryDef } from '@/lib/categories';
import { cn } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { Logo } from '@/components/shell/Logo';
import { ThemeToggle } from '@/components/shell/ThemeToggle';

type NavItem = { href: string; label: string; icon: LucideIcon };

const PRIMARY_NAV: NavItem[] = [{ href: '/', label: 'Home', icon: Home }];

/** Desktop navigation: collapsible sidebar with categories and Cmd/Ctrl+K search. */
export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const pathname = usePathname();
  const { openSearch, availableTools, config } = useShell();
  const basePath = config.basePath;
  const toggle = onToggle;

  const categoryIds = [...new Set(availableTools.map((tool) => tool.category))];
  const categories = categoryIds
    .map((id) => CATEGORIES[id])
    .sort((a, b) => a.name.localeCompare(b.name)) as CategoryDef[];

  const iconButton =
    'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none';

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-card transition-[width] duration-200 lg:flex print:hidden',
        collapsed ? 'w-[4.75rem]' : 'w-[17rem]',
      )}
    >
      <div className={cn('flex h-16 items-center border-b border-border px-4', collapsed ? 'justify-center' : 'justify-between')}>
        <Logo compact={collapsed} basePath={basePath} />
        {collapsed ? null : (
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={toggle}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className={iconButton}
            >
              <PanelLeftClose className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {collapsed ? (
          <div className="mb-3 flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={toggle}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className={cn(iconButton, 'w-full')}
            >
              <PanelLeftOpen className="size-5" aria-hidden="true" />
            </button>
            <ThemeToggle />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => openSearch()}
          aria-label={collapsed ? 'Search tools' : undefined}
          className={cn(
            'mb-4 flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background px-3 text-sm text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none',
            collapsed && 'justify-center px-0',
          )}
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          {collapsed ? null : (
            <>
              <span className="flex-1 text-left">Search…</span>
              <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-sans text-[10px] font-semibold text-muted-foreground">
                ⌘K
              </kbd>
            </>
          )}
        </button>

        <nav aria-label="Main" className="space-y-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <a
                key={item.href}
                href={item.href === '/' ? `${basePath}/` : `${basePath}${item.href}`}
                data-global-link=""
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  collapsed && 'justify-center px-0',
                  active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className={cn('size-[18px] shrink-0', !active && 'text-muted-foreground')} aria-hidden="true" />
                {collapsed ? null : <span>{item.label}</span>}
              </a>
            );
          })}
        </nav>

        <div className="my-4 h-px bg-border" />

        {collapsed ? null : (
          <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Categories</p>
        )}
        <nav aria-label="Categories" className="space-y-1">
          {categories.map((category) => {
            const Icon = category.icon;
            const active = pathname === `/c/${category.id}`;
            return (
              <a
                key={category.id}
                href={`${basePath}/c/${category.id}`}
                data-global-link=""
                aria-label={category.name}
                title={collapsed ? category.name : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  collapsed && 'justify-center px-0',
                  active ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="size-[18px] shrink-0 text-muted-foreground" aria-hidden="true" />
                {collapsed ? null : <span className="truncate">{category.name}</span>}
              </a>
            );
          })}
        </nav>
      </div>

      <div className={cn('border-t border-border px-4 py-3 text-xs text-muted-foreground', collapsed && 'px-2 text-center')}>
        {collapsed ? availableTools.length : `${availableTools.length} tools`}
      </div>
    </aside>
  );
}

