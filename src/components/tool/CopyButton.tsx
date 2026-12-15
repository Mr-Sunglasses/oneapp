'use client';

import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { copyText } from '@/lib/utils';

type CopyButtonProps = Omit<ButtonProps, 'onClick' | 'children'> & {
  value: string;
  label?: string;
  /** Icon-only buttons are allowed because they keep a 44 px hit area and an aria-label. */
  iconOnly?: boolean;
  disabled?: boolean;
};

export function CopyButton({ value, label = 'Copy', iconOnly = false, variant = 'outline', disabled, className, ...props }: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const onCopy = async () => {
    if (timer.current) clearTimeout(timer.current);
    try {
      await copyText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
    timer.current = setTimeout(() => setState('idle'), 1800);
  };

  const Icon = state === 'copied' ? Check : state === 'failed' ? X : Copy;
  return (
    <Button
      type="button"
      variant={variant}
      onClick={onCopy}
      disabled={disabled || !value}
      aria-label={iconOnly ? (state === 'copied' ? 'Copied' : label) : undefined}
      className={className}
      {...props}
    >
      <Icon className="size-4" aria-hidden="true" />
      {iconOnly ? null : <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}</span>}
      {iconOnly ? <span className="sr-only" aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : ''}</span> : null}
    </Button>
  );
}
