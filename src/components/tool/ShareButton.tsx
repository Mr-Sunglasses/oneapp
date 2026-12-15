'use client';

import { Check, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { shareResult } from '@/lib/client/share';

type ShareDoneOutcome = 'shared' | 'copied' | 'downloaded';

type ShareButtonProps = Omit<ButtonProps, 'onClick' | 'children' | 'value'> & {
  title: string;
  text?: string;
  file?: File | null;
  filename?: string;
  label?: string;
  iconOnly?: boolean;
  disabled?: boolean;
};

const DONE_LABELS: Record<ShareDoneOutcome, string> = {
  shared: 'Shared',
  copied: 'Copied',
  downloaded: 'Downloaded',
};

export function ShareButton({
  title,
  text,
  file,
  filename,
  label = 'Share',
  iconOnly = false,
  variant = 'outline',
  disabled,
  className,
  ...props
}: ShareButtonProps) {
  const [done, setDone] = useState<ShareDoneOutcome | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onShare = async () => {
    if (timer.current) clearTimeout(timer.current);
    const outcome = await shareResult({ title, text, file }, filename);
    if (outcome === 'shared' || outcome === 'copied' || outcome === 'downloaded') {
      setDone(outcome);
      timer.current = setTimeout(() => {
        timer.current = null;
        setDone(null);
      }, 2000);
    }
  };
  const doneLabel = done ? DONE_LABELS[done] : null;

  return (
    <Button
      type="button"
      variant={variant}
      onClick={onShare}
      disabled={disabled || (!file && !text)}
      aria-label={iconOnly ? (doneLabel ? `${label} (${doneLabel.toLowerCase()})` : label) : undefined}
      className={className}
      {...props}
    >
      {doneLabel ? <Check className="size-4" aria-hidden="true" /> : <Share2 className="size-4" aria-hidden="true" />}
      {iconOnly ? null : <span>{doneLabel ?? label}</span>}
    </Button>
  );
}
