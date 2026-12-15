'use client';

import dynamic from 'next/dynamic';

/**
 * The single shared lazy CodeMirror component (plan section 7.3 item 5).
 * Nothing in the shell imports CodeMirror; it is fetched with the first tool
 * that needs it.
 */
export const CodeEditor = dynamic(() => import('./CodeEditorImpl'), {
  ssr: false,
  loading: () => (
    <div className="h-40 w-full animate-pulse rounded-xl border border-border bg-muted/60" aria-hidden="true" />
  ),
});

export type CodeEditorProps = {
  value: string;
  onChange?: (value: string) => void;
  language?: 'json' | 'text';
  readOnly?: boolean;
  minHeight?: number;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
};
