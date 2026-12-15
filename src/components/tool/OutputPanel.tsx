import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Right-hand (desktop) / final (phone) result area with a safe empty state. */
export function OutputPanel({
  title = 'Output',
  actions,
  children,
  empty,
  className,
  contentClassName,
}: {
  title?: string;
  actions?: ReactNode;
  children?: ReactNode;
  empty?: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn('min-w-0 rounded-xl border border-border bg-card p-4', className)}
    >
      <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div className={cn('min-w-0', contentClassName)}>{children ?? empty}</div>
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  );
}
