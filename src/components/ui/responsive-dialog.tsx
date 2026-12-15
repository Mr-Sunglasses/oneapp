'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useBackDismiss } from '@/lib/client/use-back-dismiss';
import { cn } from '@/lib/utils';

type ResponsiveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Full-height sheet on phones (used by search), centred dialog on desktop. */
  fullscreenOnMobile?: boolean;
  className?: string;
  /** Lets the owner close the sheet, pop its history entry, then navigate. */
  registerDismissThen?: (fn: ((action: () => void) => void) | null) => void;
  /** Lets the owner close the sheet when a Link navigation replaces its history entry. */
  registerCloseReplaced?: (fn: (() => void) | null) => void;
};

/**
 * Dialog on desktop, bottom drawer on phones (plan section 6.2). Both the
 * system back gesture and Escape close it. Shared by every tool that needs
 * options or a modal.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  fullscreenOnMobile = false,
  className,
  registerDismissThen,
  registerCloseReplaced,
}: ResponsiveDialogProps) {
  const { dismissThen, closeForReplacement } = useBackDismiss(open, () => onOpenChange(false));

  useEffect(() => {
    if (!registerDismissThen) return;
    registerDismissThen(dismissThen);
    return () => registerDismissThen(null);
  }, [dismissThen, registerDismissThen]);

  useEffect(() => {
    if (!registerCloseReplaced) return;
    registerCloseReplaced(closeForReplacement);
    return () => registerCloseReplaced(null);
  }, [closeForReplacement, registerCloseReplaced]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-black/50" />
        <Dialog.Popup
          className={cn(
            'dialog-popup fixed z-50 flex flex-col overflow-hidden border border-border bg-card text-card-foreground outline-none',
            fullscreenOnMobile
              ? 'inset-0 h-dvh max-h-dvh rounded-none pt-[env(safe-area-inset-top)] md:pt-0'
              : 'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-xl border-b-0',
            'md:inset-auto md:top-1/2 md:left-1/2 md:h-auto md:max-h-[85dvh] md:w-[min(92vw,34rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border-b',
            className,
          )}
        >
          <div className="flex items-start gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-base font-semibold leading-tight">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-sm text-muted-foreground">{description}</Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close
              aria-label="Close"
              className="-mr-1 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
            >
              <X className="size-5" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
