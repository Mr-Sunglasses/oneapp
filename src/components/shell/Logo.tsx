import { cn } from '@/lib/utils';

export function Logo({
  compact = false,
  className,
  basePath = '',
}: {
  compact?: boolean;
  className?: string;
  basePath?: string;
}) {
  return (
    <a
      href={`${basePath}/`}
      data-global-link=""
      aria-label="OneApp"
      className={cn(
        'flex min-h-11 min-w-11 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <span className="grid size-9 shrink-0 grid-cols-2 gap-[3px] rounded-lg bg-foreground p-[6px]" aria-hidden="true">
        <span className="rounded-[2px] bg-background" />
        <span className="rounded-[2px] bg-background" />
        <span className="rounded-[2px] bg-background" />
        <span className="rounded-[2px] bg-background" />
      </span>
      {compact ? null : <span className="text-[1.05rem] font-semibold tracking-tight text-foreground">OneApp</span>}
    </a>
  );
}
