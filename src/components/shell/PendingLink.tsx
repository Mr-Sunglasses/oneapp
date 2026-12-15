'use client';

import Link, { useLinkStatus } from 'next/link';
import { useEffect, useId, useState, type ComponentProps, type MouseEvent } from 'react';
import { cn } from '@/lib/utils';
import { useNavigationProgress } from '@/components/shell/NavigationProgress';

type PendingLinkProps = ComponentProps<typeof Link> & {
  /** Report immediately on click for links that unmount while navigating. */
  reportOnClick?: boolean;
};

function isModifiedClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/** Runs inside <Link> so the Next.js link-status context is available. */
function LinkPendingReporter({
  id,
  onChange,
}: {
  id: string;
  onChange: (pending: boolean) => void;
}) {
  const { pending } = useLinkStatus();
  const progress = useNavigationProgress();

  useEffect(() => {
    onChange(pending);
    progress?.reportPending(id, pending);
  }, [id, onChange, pending, progress]);

  return null;
}

/**
 * A Next.js Link with a subtle per-link pending state (reduced opacity and
 * aria-busy) plus reporting into the global top progress bar.
 */
export function PendingLink({ className, children, onClick, reportOnClick = false, ...props }: PendingLinkProps) {
  const id = useId();
  const progress = useNavigationProgress();
  const [pending, setPending] = useState(false);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (reportOnClick && !event.defaultPrevented && !isModifiedClick(event)) {
      // Result rows unmount when the search sheet closes, so report before
      // the link's own pending effect can run.
      progress?.reportPending(id, true);
    }
  };

  return (
    <Link
      {...props}
      onClick={handleClick}
      aria-busy={pending || undefined}
      data-link-pending={pending ? 'true' : undefined}
      className={cn(className, pending && 'opacity-60')}
    >
      {children}
      <LinkPendingReporter id={id} onChange={setPending} />
    </Link>
  );
}
