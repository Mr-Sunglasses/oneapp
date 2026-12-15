import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Sticky thumb-reach action bar. On phones it sits just above the bottom tab
 * bar; on desktop it floats at the bottom of the content area.
 */
export function ActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.5rem)] z-30 mt-4 rounded-xl border border-border bg-card p-2 lg:bottom-4 print:hidden',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
