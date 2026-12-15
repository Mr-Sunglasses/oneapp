'use client';

import { Eraser, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { jsonToTypescript, sanitizeRootName } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

const SAMPLE = `{
  "name": "OneApp",
  "version": 1,
  "private": true,
  "tags": ["tools", "private"],
  "author": {
    "name": "Ada",
    "email": "ada@example.com"
  },
  "tools": [
    { "slug": "json-formatter", "runtime": "client", "enabled": true },
    { "slug": "jsonpath-tester", "runtime": "client", "enabled": false, "beta": true }
  ]
}`;

export default function JsonToTypescriptTool() {
  const prefill = usePastedInput();
  const [input, setInput] = useState('');
  const [rootName, setRootName] = useState('Root');
  const [declaration, setDeclaration] = useState<'interface' | 'type'>('interface');

  useEffect(() => {
    if (prefill !== null) setInput(prefill);
  }, [prefill]);

  const debouncedInput = useDebouncedValue(input, 150);
  const result = useMemo(() => {
    if (!debouncedInput.trim()) return null;
    return jsonToTypescript(debouncedInput, {
      rootName,
      useTypeAlias: declaration === 'type',
    });
  }, [debouncedInput, rootName, declaration]);

  const output = result?.ok ? result.output : '';
  const effectiveName = sanitizeRootName(rootName);
  const status = !input.trim()
    ? { label: 'Waiting for JSON', tone: 'neutral' as const }
    : result?.ok
      ? { label: 'Types ready', tone: 'success' as const }
      : { label: 'Cannot convert', tone: 'danger' as const };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy TypeScript" />
          <DownloadButton data={output || null} filename="types.ts" mime="text/typescript;charset=utf-8" label="Download" />
          <ShareButton title="TypeScript types" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Input JSON</h2>
            <div className="flex flex-wrap items-center gap-2">
              <PasteButton onPaste={(value) => setInput(value)} label="Paste" />
              <Button variant="ghost" onClick={() => setInput(SAMPLE)}>
                <Sparkles className="size-4" aria-hidden="true" />
                Example
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setInput('')} disabled={!input} aria-label="Clear input">
                <Eraser className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <CodeEditor value={input} onChange={setInput} language="json" ariaLabel="JSON input" minHeight={260} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-sm font-semibold">Declaration style</p>
              <Segmented
                ariaLabel="TypeScript declaration style"
                value={declaration}
                onChange={setDeclaration}
                options={[
                  { value: 'interface', label: 'Interface' },
                  { value: 'type', label: 'Type alias' },
                ]}
              />
            </div>
            <Field
              label="Root type name"
              htmlFor="json-to-typescript-root-name"
              hint="Invalid characters are cleaned up. Empty or unusable names fall back to Root."
            >
              <Input
                id="json-to-typescript-root-name"
                value={rootName}
                onChange={(event) => setRootName(event.target.value)}
                placeholder="Root"
                className="font-mono"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
              />
            </Field>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="TypeScript output"
          actions={
            <>
              <Badge tone={status.tone}>{status.label}</Badge>
              {result?.ok ? <Badge>{effectiveName}</Badge> : null}
            </>
          }
        >
          {!input.trim() ? (
            <EmptyState>
              Paste JSON on the left and TypeScript interfaces will appear here, or an error will point to the exact line.
            </EmptyState>
          ) : result && !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4">
              <p className="text-sm font-semibold text-destructive">Could not convert JSON</p>
              <p className="mt-1 text-sm leading-relaxed break-words text-destructive/90">{result.error}</p>
              {result.line ? (
                <p className="mt-2 font-mono text-xs text-destructive">
                  Line {result.line}, column {result.column}
                </p>
              ) : null}
            </div>
          ) : (
            <CodeEditor value={output} readOnly language="text" ariaLabel="TypeScript output" minHeight={360} />
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
