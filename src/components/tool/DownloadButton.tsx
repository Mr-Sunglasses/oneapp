'use client';

import { Download } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { downloadBlob } from '@/lib/client/share';

type DownloadButtonProps = Omit<ButtonProps, 'onClick' | 'children' | 'value'> & {
  data: Blob | string | null | undefined;
  filename: string;
  mime?: string;
  label?: string;
  iconOnly?: boolean;
};

export function DownloadButton({
  data,
  filename,
  mime = 'text/plain;charset=utf-8',
  label = 'Download',
  iconOnly = false,
  variant = 'outline',
  disabled,
  className,
  ...props
}: DownloadButtonProps) {
  const onDownload = () => {
    if (!data) return;
    const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
    downloadBlob(blob, filename);
  };
  return (
    <Button
      type="button"
      variant={variant}
      onClick={onDownload}
      disabled={disabled || !data}
      aria-label={iconOnly ? label : undefined}
      className={className}
      {...props}
    >
      <Download className="size-4" aria-hidden="true" />
      {iconOnly ? null : <span>{label}</span>}
    </Button>
  );
}
