'use client';

import { Eraser, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { runJsonPath } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

const SAMPLE_JSON = `{
  "store": {
    "book": [
      { "category": "reference", "author": "Nigel Rees", "title": "Sayings of the Century", "price": 8.95 },
      { "category": "fiction", "author": "Evelyn Waugh", "title": "Sword of Honour", "price": 12.99 },
      { "category": "fiction", "author": "Herman Melville", "title": "Moby Dick", "isbn": "0-553-21311-3", "price": 8.99 }
    ],
    "bicycle": { "color": "red", "price": 19.95 }
  }
}`;

const SAMPLE_PATH = '$.store.book[?(@.price < 10)].title';
const DEFAULT_PATH = '$.store.book[*].author';

export default function JsonpathTesterTool() {
  const prefill = usePastedInput();
  const [jsonInput, setJsonInput] = useState('');
  const [path, setPath] = useState(DEFAULT_PATH);

  useEffect(() => {
    if (prefill !== null) setJsonInput(prefill);
  }, [prefill]);

  const debouncedJson = useDebouncedValue(jsonInput, 150);
  const debouncedPath = useDebouncedValue(path, 150);
  const result = useMemo(() => {
    if (!debouncedJson.trim()) return null;
    return runJsonPath(debouncedJson, debouncedPath);
  }, [debouncedJson, debouncedPath]);

  const output = result?.ok ? result.output : '';
  const status = !jsonInput.trim()
    ? { label: 'Waiting for JSON', tone: 'neutral' as const }
    : result?.ok
      ? {
          label: `${result.count} match${result.count === 1 ? '' : 'es'}`,
          tone: result.count > 0 ? ('success' as const) : ('neutral' as const),
        }
      : result && result.line
        ? { label: 'Invalid JSON', tone: 'danger' as const }
        : { label: 'Invalid query', tone: 'danger' as const };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy matches" />
          <DownloadButton data={output || null} filename="jsonpath-results.json" mime="application/json" label="Download" />
          <ShareButton title="JSONPath results" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Input JSON</h2>
            <div className="flex flex-wrap items-center gap-2">
              <PasteButton onPaste={(value) => setJsonInput(value)} label="Paste" />
              <Button
                variant="ghost"
                onClick={() => {
                  setJsonInput(SAMPLE_JSON);
                  setPath(SAMPLE_PATH);
                }}
              >
                <Sparkles className="size-4" aria-hidden="true" />
                Example
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setJsonInput('')} disabled={!jsonInput} aria-label="Clear input">
                <Eraser className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <CodeEditor value={jsonInput} onChange={setJsonInput} language="json" ariaLabel="JSON input" minHeight={240} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <Field
            label="JSONPath expression"
            htmlFor="jsonpath-tester-path"
            hint="Try $.store.book[*].author, $..author or filters like $.store.book[?(@.price < 10)].title. Expressions run in a CSP-safe sandbox."
          >
            <Input
              id="jsonpath-tester-path"
              value={path}
              onChange={(event) => setPath(event.target.value)}
              placeholder={DEFAULT_PATH}
              className="font-mono"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Matches"
          actions={<Badge tone={status.tone}>{status.label}</Badge>}
        >
          {!jsonInput.trim() ? (
            <EmptyState>
              Paste JSON on the left, enter a JSONPath expression and every match will appear here.
            </EmptyState>
          ) : result && !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4">
              <p className="text-sm font-semibold text-destructive">
                {result.line ? 'Could not parse JSON' : 'Could not evaluate JSONPath'}
              </p>
              <p className="mt-1 text-sm leading-relaxed break-words text-destructive/90">{result.error}</p>
              {result.line ? (
                <p className="mt-2 font-mono text-xs text-destructive">
                  Line {result.line}, column {result.column}
                </p>
              ) : null}
            </div>
          ) : (
            <CodeEditor value={output} readOnly language="json" ariaLabel="JSONPath matches" minHeight={360} />
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
