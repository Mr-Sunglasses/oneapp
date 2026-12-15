'use client';

import { Eraser, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { formatJson, minifyJson } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { formatBytes } from '@/lib/utils';

const SAMPLE = '{"name":"OneApp","private":true,"tools":[{"slug":"json-formatter","runtime":"client"}],"version":1}';

export default function JsonFormatterTool() {
  const prefill = usePastedInput();
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'format' | 'minify'>('format');
  const [indent, setIndent] = useState<'2' | '4'>('2');
  const [sortKeys, setSortKeys] = useState(false);

  useEffect(() => {
    if (prefill !== null) setInput(prefill);
  }, [prefill]);

  const debouncedInput = useDebouncedValue(input, 150);
  const result = useMemo(() => {
    if (!debouncedInput.trim()) return null;
    return mode === 'format'
      ? formatJson(debouncedInput, { indent: indent === '4' ? 4 : 2, sortKeys })
      : minifyJson(debouncedInput, sortKeys);
  }, [debouncedInput, mode, indent, sortKeys]);

  const output = result?.ok ? result.output : '';
  const status = !input.trim()
    ? { label: 'Waiting for JSON', tone: 'neutral' as const }
    : result?.ok
      ? { label: 'Valid JSON', tone: 'success' as const }
      : { label: 'Invalid JSON', tone: 'danger' as const };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy JSON" />
          <DownloadButton data={output || null} filename="formatted.json" mime="application/json" label="Download" />
          <ShareButton title="Formatted JSON" text={output || undefined} label="Share" />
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
              <p className="mb-1.5 text-sm font-semibold">Action</p>
              <Segmented
                ariaLabel="JSON action"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'format', label: 'Format' },
                  { value: 'minify', label: 'Minify' },
                ]}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Indentation" htmlFor="json-indent">
                <Select id="json-indent" value={indent} onChange={(event) => setIndent(event.target.value as '2' | '4')} disabled={mode === 'minify'}>
                  <option value="2">2 spaces</option>
                  <option value="4">4 spaces</option>
                </Select>
              </Field>
              <div className="flex min-h-11 items-center justify-between gap-3 self-end rounded-xl border border-border px-3 py-2">
                <div>
                  <p className="text-sm font-semibold">Sort keys</p>
                  <p className="text-xs text-muted-foreground">Alphabetical, recursive</p>
                </div>
                <Switch checked={sortKeys} onCheckedChange={setSortKeys} aria-label="Sort keys alphabetically" />
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Formatted output"
          actions={
            <>
              <Badge tone={status.tone}>{status.label}</Badge>
              {result?.ok ? <Badge>{formatBytes(result.bytes)}</Badge> : null}
            </>
          }
        >
          {!input.trim() ? (
            <EmptyState>Paste JSON on the left and it will be formatted here, or an error will point to the exact line.</EmptyState>
          ) : result && !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4">
              <p className="text-sm font-semibold text-destructive">
                {result.tooDeep ? 'Could not process JSON' : 'Could not parse JSON'}
              </p>
              <p className="mt-1 text-sm leading-relaxed break-words text-destructive/90">{result.error}</p>
              {result.line ? (
                <p className="mt-2 font-mono text-xs text-destructive">
                  Line {result.line}, column {result.column}
                </p>
              ) : null}
            </div>
          ) : (
            <CodeEditor value={output} readOnly language="json" ariaLabel="Formatted JSON output" minHeight={360} />
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
