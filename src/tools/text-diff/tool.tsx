'use client';

import { ArrowLeftRight, Eraser } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { buildPatch, computeDiff, diffStats, formatDiffSummary, validateDiffInput } from './logic';
import { useDebouncedValue, usePastedInput, useMediaQuery } from '@/lib/client/hooks';
import { TEXT_DEBOUNCE_MS } from '@/lib/input-caps';
import { cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { MergeEditor } from '@/components/tool/MergeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

export default function TextDiffTool() {
  const prefill = usePastedInput();
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  useEffect(() => {
    if (prefill !== null) setLeft(prefill);
  }, [prefill]);

  const debouncedLeft = useDebouncedValue(left, TEXT_DEBOUNCE_MS);
  const debouncedRight = useDebouncedValue(right, TEXT_DEBOUNCE_MS);
  const updating = left !== debouncedLeft || right !== debouncedRight;
  const validation = useMemo(() => validateDiffInput(debouncedLeft, debouncedRight), [debouncedLeft, debouncedRight]);
  const rows = useMemo(
    () => (validation.ok ? computeDiff(debouncedLeft, debouncedRight, ignoreWhitespace) : []),
    [validation.ok, debouncedLeft, debouncedRight, ignoreWhitespace],
  );
  const stats = useMemo(() => diffStats(rows), [rows]);
  const summary = formatDiffSummary(stats);
  const patch = useMemo(
    () => (validation.ok ? buildPatch(debouncedLeft, debouncedRight, ignoreWhitespace) : ''),
    [validation.ok, debouncedLeft, debouncedRight, ignoreWhitespace],
  );
  const bothEmpty = left === '' && right === '';

  const swap = () => {
    setLeft(right);
    setRight(left);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={patch} label="Copy patch" disabled={bothEmpty || !stats.changed} />
          <DownloadButton data={stats.changed ? patch : null} filename="changes.patch" label="Patch" disabled={!stats.changed} />
          <ShareButton title="Text diff" text={stats.changed ? patch : undefined} label="Share" disabled={!stats.changed} />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="diff-left" className="text-sm font-semibold">Original</label>
            <span className="text-xs text-muted-foreground">{left ? `${left.split('\n').length} lines` : 'Empty'}</span>
          </div>
          <CodeEditor value={left} onChange={setLeft} ariaLabel="Original text" minHeight={150} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="diff-right" className="text-sm font-semibold">Changed</label>
            <span className="text-xs text-muted-foreground">{right ? `${right.split('\n').length} lines` : 'Empty'}</span>
          </div>
          <CodeEditor value={right} onChange={setRight} ariaLabel="Changed text" minHeight={150} />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <div>
              <p id="ignore-whitespace-label" className="text-sm font-semibold">Ignore leading/trailing whitespace</p>
              <p className="text-xs text-muted-foreground">Spaces at the start or end of a line are not treated as changes.</p>
            </div>
            <Switch checked={ignoreWhitespace} onCheckedChange={setIgnoreWhitespace} aria-label="Ignore leading and trailing whitespace" />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="outline" onClick={swap} disabled={bothEmpty}>
              <ArrowLeftRight className="size-4" aria-hidden="true" />
              Swap sides
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setLeft('');
                setRight('');
              }}
              disabled={bothEmpty}
            >
              <Eraser className="size-4" aria-hidden="true" />
              Clear both
            </Button>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Differences"
          actions={
            bothEmpty ? null : (
              <>
                {updating ? <Badge tone="info">Updating…</Badge> : null}
                <Badge tone="success">+{stats.additions}</Badge>
                <Badge tone="danger">−{stats.deletions}</Badge>
              </>
            )
          }
        >
          {bothEmpty ? (
            <EmptyState>Paste or type text on both sides to see line-by-line differences.</EmptyState>
          ) : !validation.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {validation.error}
            </div>
          ) : !stats.changed ? (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4 text-sm font-medium text-emerald-800 dark:text-emerald-200">
              The two texts are identical{ignoreWhitespace ? ' (ignoring whitespace)' : ''}.
            </div>
          ) : isDesktop ? (
            <>
              <MergeEditor key={`${debouncedLeft}\u0000${debouncedRight}\u0000${ignoreWhitespace}`} left={debouncedLeft} right={debouncedRight} minHeight={400} />
              <p className="mt-2 text-xs text-muted-foreground">{summary}</p>
            </>
          ) : (
            <div className="min-w-0">
              <p className="mb-2 text-xs font-medium text-muted-foreground">{summary}</p>
              <div
                role="region"
                aria-label="Unified diff, scrolls horizontally and vertically"
                tabIndex={0}
                className="max-h-[28rem] overflow-auto rounded-xl border border-border bg-background/60 focus-visible:ring-2 focus-visible:ring-ring outline-none"
              >
                <div className="min-w-max">
                  {rows.map((row, index) => (
                    <div
                      key={`${index}-${row.kind}`}
                      className={cn(
                        'flex border-b border-border/50 font-mono text-[13px] leading-relaxed last:border-b-0',
                        row.kind === 'add' && 'bg-emerald-500/10',
                        row.kind === 'remove' && 'bg-red-500/10',
                      )}
                    >
                      <span className="w-9 shrink-0 border-r border-border/50 px-1 py-1 text-right text-[11px] text-muted-foreground tabular-nums select-none">
                        {row.oldLine ?? ''}
                      </span>
                      <span className="w-9 shrink-0 border-r border-border/50 px-1 py-1 text-right text-[11px] text-muted-foreground tabular-nums select-none">
                        {row.newLine ?? ''}
                      </span>
                      <span
                        className={cn(
                          'w-5 shrink-0 text-center font-bold select-none',
                          row.kind === 'add' && 'text-emerald-700 dark:text-emerald-300',
                          row.kind === 'remove' && 'text-red-700 dark:text-red-300',
                        )}
                        aria-hidden="true"
                      >
                        {row.kind === 'add' ? '+' : row.kind === 'remove' ? '−' : ' '}
                      </span>
                      <span className="px-1 py-1 pr-4 whitespace-pre">
                        <span className="sr-only">{row.kind === 'add' ? 'Added: ' : row.kind === 'remove' ? 'Removed: ' : 'Unchanged: '}</span>
                        {row.text || ' '}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Side-by-side merge view is available on a larger screen.</p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
