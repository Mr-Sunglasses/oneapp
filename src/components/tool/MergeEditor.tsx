'use client';

import dynamic from 'next/dynamic';

export const MergeEditor = dynamic(() => import('./MergeEditorImpl'), {
  ssr: false,
  loading: () => (
    <div className="h-80 w-full animate-pulse rounded-xl border border-border bg-muted/60" aria-hidden="true" />
  ),
});

export type MergeEditorProps = {
  left: string;
  right: string;
  leftLabel?: string;
  rightLabel?: string;
  minHeight?: number;
};
