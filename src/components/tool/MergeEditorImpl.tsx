'use client';

import { MergeView } from '@codemirror/merge';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { useEffect, useRef } from 'react';
import type { MergeEditorProps } from './MergeEditor';

const readOnlyTheme = EditorView.theme({
  '&': { fontSize: '14px', backgroundColor: 'var(--card)', color: 'var(--foreground)' },
  '.cm-content': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' },
  '.cm-gutters': { backgroundColor: 'var(--muted)', color: 'var(--muted-foreground)', borderRight: '1px solid var(--border)' },
  '&.cm-focused': { outline: 'none' },
});

function extensions(label: string) {
  return [
    basicSetup,
    EditorView.lineWrapping,
    readOnlyTheme,
    EditorState.readOnly.of(true),
    EditorView.editable.of(false),
    EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' }),
  ];
}

export default function MergeEditorImpl({ left, right, leftLabel = 'Original', rightLabel = 'Changed', minHeight = 360 }: MergeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    const view = new MergeView({
      a: { doc: left, extensions: extensions(leftLabel) },
      b: { doc: right, extensions: extensions(rightLabel) },
      parent: hostRef.current,
      gutter: true,
      highlightChanges: true,
      collapseUnchanged: { margin: 3, minSize: 4 },
    });
    return () => view.destroy();
    // Created once for the mounted diff; changed via the key prop in the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>
      <div
        ref={hostRef}
        className="merge-host overflow-auto rounded-xl border border-input bg-card"
        style={{ height: minHeight }}
      />
    </div>
  );
}
