'use client';

import { Upload } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type FileDropzoneProps = {
  accept?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title: string;
  hint?: string;
  icon?: ReactNode;
  /** Ask phones for the rear camera (QR scanner). */
  capture?: 'environment' | 'user';
  className?: string;
  compact?: boolean;
};

/**
 * Native file picker first (so phones offer Photos, Files and Camera), with
 * drag and drop as a desktop extra. The whole label is a large touch target.
 */
export function FileDropzone({
  accept,
  multiple = false,
  onFiles,
  title,
  hint,
  icon,
  capture,
  className,
  compact = false,
}: FileDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const emit = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list));
  };

  return (
    <label
      htmlFor={inputId}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        emit(event.dataTransfer.files);
      }}
      className={cn(
        'flex min-h-11 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/40 px-4 text-center transition-colors hover:border-foreground/25 hover:bg-muted focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background',
        compact ? 'py-4' : 'py-8',
        dragging && 'border-primary bg-primary/5',
        className,
      )}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        capture={capture}
        className="sr-only"
        onChange={(event) => {
          emit(event.target.files);
          event.target.value = '';
        }}
      />
      <span className="flex size-11 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
        {icon ?? <Upload className="size-5" />}
      </span>
      <span className="text-sm font-semibold text-foreground">{title}</span>
      {hint ? <span className="max-w-sm text-xs leading-relaxed text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
