'use client';

import { Eraser, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  formatSql,
  KEYWORD_CASES,
  SQL_DIALECT_HELP,
  SQL_DIALECT_LIST,
  SQL_INDENTS,
  SQL_KEYWORD_CASE_LABELS,
  type SqlDialect,
  type SqlIndent,
  type SqlKeywordCase,
} from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { TEXT_DEBOUNCE_MS } from '@/lib/input-caps';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

const SAMPLE =
  'select u.id,u.name,count(o.id) as orders from users u left join orders o on o.user_id=u.id where u.active=true group by u.id,u.name order by orders desc limit 10';

export default function SqlFormatterTool() {
  const prefill = usePastedInput();
  const [input, setInput] = useState('');
  const [dialect, setDialect] = useState<SqlDialect>('sql');
  const [keywordCase, setKeywordCase] = useState<SqlKeywordCase>('upper');
  const [indent, setIndent] = useState<SqlIndent>(2);

  useEffect(() => {
    if (prefill !== null) setInput(prefill);
  }, [prefill]);

  const debouncedInput = useDebouncedValue(input, TEXT_DEBOUNCE_MS);
  const result = useMemo(() => {
    if (!debouncedInput.trim()) return null;
    return formatSql(debouncedInput, { dialect, keywordCase, indent });
  }, [debouncedInput, dialect, keywordCase, indent]);

  const output = result?.ok ? result.output : '';
  const status = !input.trim()
    ? { label: 'Waiting for SQL', tone: 'neutral' as const }
    : input !== debouncedInput
      ? { label: 'Formatting…', tone: 'info' as const }
      : result?.ok
        ? { label: 'Formatted', tone: 'success' as const }
        : result
          ? { label: 'Could not format', tone: 'danger' as const }
          : { label: 'Waiting for SQL', tone: 'neutral' as const };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy SQL" />
          <DownloadButton data={output || null} filename="formatted.sql" mime="application/sql;charset=utf-8" label="Download" />
          <ShareButton title="Formatted SQL" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Input SQL</h2>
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
          <CodeEditor value={input} onChange={setInput} language="text" ariaLabel="SQL input" minHeight={260} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-sm font-semibold">Keyword case</p>
              <Segmented
                ariaLabel="Keyword case"
                value={keywordCase}
                onChange={setKeywordCase}
                options={KEYWORD_CASES.map((item) => ({ value: item, label: SQL_KEYWORD_CASE_LABELS[item] }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Dialect" htmlFor="sql-dialect" hint={SQL_DIALECT_HELP[dialect]}>
                <Select id="sql-dialect" value={dialect} onChange={(event) => setDialect(event.target.value as SqlDialect)}>
                  {SQL_DIALECT_LIST.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Indentation" htmlFor="sql-indent">
                <Select
                  id="sql-indent"
                  value={String(indent)}
                  onChange={(event) => setIndent(event.target.value === '4' ? 4 : 2)}
                >
                  {SQL_INDENTS.map((item) => (
                    <option key={item} value={item}>
                      {item} spaces
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Formatted SQL"
          actions={
            <>
              <Badge tone={status.tone}>{status.label}</Badge>
              {result?.ok ? <Badge>{formatBytes(result.bytes)}</Badge> : null}
              {result?.ok ? <Badge>{result.lines} lines</Badge> : null}
            </>
          }
        >
          {!input.trim() ? (
            <EmptyState>Paste a SQL query on the left. It will be formatted here without leaving your device.</EmptyState>
          ) : result && !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4">
              <p className="text-sm font-semibold text-destructive">Could not format this SQL</p>
              <p className="mt-1 text-sm leading-relaxed break-words text-destructive/90">{result.error}</p>
            </div>
          ) : output ? (
            <CodeEditor value={output} readOnly language="text" ariaLabel="Formatted SQL output" minHeight={360} />
          ) : (
            <div className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              Formatting…
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
