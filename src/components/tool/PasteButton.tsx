'use client';

import { ClipboardPaste } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';

type PasteButtonProps = Omit<ButtonProps, 'onClick' | 'children' | 'onPaste'> & {
  onPaste: (text: string) => void;
  label?: string;
  iconOnly?: boolean;
};

/** One-tap paste. Clipboard reads need HTTPS and a user gesture. */
export function PasteButton({ onPaste, label = 'Paste', iconOnly = false, variant = 'outline', className, ...props }: PasteButtonProps) {
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const onClick = async () => {
    if (timer.current) clearTimeout(timer.current);
    setFailed(false);
    try {
      if (!navigator.clipboard?.readText) throw new Error('Clipboard unavailable');
      const text = await navigator.clipboard.readText();
      onPaste(text);
    } catch {
      setFailed(true);
      timer.current = setTimeout(() => {
        timer.current = null;
        setFailed(false);
      }, 2400);
    }
  };
  const failureLabel = 'Clipboard permission needed';
  return (
    <Button
      type="button"
      variant={variant}
      onClick={onClick}
      aria-label={iconOnly ? (failed ? `${label} — ${failureLabel.toLowerCase()}` : label) : undefined}
      title={iconOnly && failed ? failureLabel : undefined}
      className={className}
      {...props}
    >
      <ClipboardPaste className="size-4" aria-hidden="true" />
      {iconOnly ? null : <span>{failed ? 'Allow paste first' : label}</span>}
      {iconOnly && failed ? <span role="status" className="sr-only">{failureLabel}</span> : null}
    </Button>
  );
}
