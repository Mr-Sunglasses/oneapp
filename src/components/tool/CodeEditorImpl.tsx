'use client';

import { basicSetup } from 'codemirror';
import { json } from '@codemirror/lang-json';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import type { CodeEditorProps } from './CodeEditor';

const editorTheme = EditorView.theme({
  '&': {
    fontSize: '16px',
    backgroundColor: 'var(--card)',
    color: 'var(--foreground)',
    borderRadius: '0.75rem',
  },
  '.cm-content': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    padding: '10px 0',
    caretColor: 'var(--primary)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--muted)',
    color: 'var(--muted-foreground)',
    borderRight: '1px solid var(--border)',
  },
  '.cm-activeLine': { backgroundColor: 'color-mix(in oklab, var(--primary) 6%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'color-mix(in oklab, var(--primary) 10%, transparent)' },
  '&.cm-focused': { outline: '2px solid var(--ring)', outlineOffset: '1px' },
  '.cm-scroller': { overflow: 'auto' },
  '.cm-tooltip': { backgroundColor: 'var(--card)', color: 'var(--foreground)', border: '1px solid var(--border)' },
});

export default function CodeEditorImpl({
  value,
  onChange,
  language = 'text',
  readOnly = false,
  minHeight = 180,
  ariaLabel,
  placeholder,
  className,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!hostRef.current) return;
    const extensions = [
      basicSetup,
      EditorView.lineWrapping,
      editorTheme,
      EditorView.contentAttributes.of({
        'aria-label': ariaLabel,
        spellcheck: 'false',
        autocapitalize: 'off',
        autocorrect: 'off',
      }),
      ...(language === 'json' ? [json()] : []),
      ...(readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) onChangeRef.current?.(update.state.doc.toString());
      }),
    ];
    const view = new EditorView({
      state: EditorState.create({ doc: value, extensions }),
      parent: hostRef.current,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The editor is created once per mount/language; external value changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, readOnly, ariaLabel]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      className={`overflow-hidden rounded-xl border border-input bg-card focus-within:border-primary ${className ?? ''}`}
      style={{ minHeight }}
      data-placeholder={placeholder}
    />
  );
}
