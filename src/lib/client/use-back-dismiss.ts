'use client';

import { useCallback, useEffect, useRef } from 'react';

let sequence = 0;

/**
 * Makes the system/browser back gesture close an open sheet instead of
 * leaving the tool page (plan section 6.1). When the sheet is closed by a
 * button, Escape or backdrop, the pushed history entry is removed quietly.
 *
 * `dismissThen(action)` closes the sheet first, waits until the history entry
 * has been popped, and only then runs `action` (used for result navigation so
 * the back gesture can never undo the navigation).
 */
export function useBackDismiss(
  open: boolean,
  onClose: () => void,
): {
  dismissThen: (action: () => void) => void;
  /** Close because a client navigation is replacing the sheet's history entry. */
  closeForReplacement: () => void;
} {
  const closeRef = useRef(onClose);
  const afterActionRef = useRef<(() => void) | null>(null);
  const replacedRef = useRef(false);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    sequence += 1;
    replacedRef.current = false;
    const token = `sheet-${Date.now()}-${sequence}`;
    const previous = window.history.state as Record<string, unknown> | null;
    window.history.pushState({ ...(previous ?? {}), __oneappSheet: token }, '');

    let active = true;
    const onPop = () => {
      if (!active) return;
      active = false;
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);

    return () => {
      window.removeEventListener('popstate', onPop);
      const state = window.history.state as Record<string, unknown> | null;
      if (active && state?.__oneappSheet === token) {
        active = false;
        if (replacedRef.current) {
          // The upcoming client navigation replaces this history entry, so
          // popping it here would undo the navigation.
          replacedRef.current = false;
          afterActionRef.current = null;
          return;
        }
        const after = afterActionRef.current;
        afterActionRef.current = null;
        if (after) {
          let ran = false;
          const run = () => {
            if (ran) return;
            ran = true;
            after();
          };
          window.addEventListener('popstate', run, { once: true });
          window.setTimeout(run, 350);
        }
        window.history.back();
      }
      active = false;
    };
  }, [open]);

  const dismissThen = useCallback((action: () => void) => {
    afterActionRef.current = action;
    closeRef.current();
  }, []);

  const closeForReplacement = useCallback(() => {
    replacedRef.current = true;
    afterActionRef.current = null;
    closeRef.current();
  }, []);

  return { dismissThen, closeForReplacement };
}
