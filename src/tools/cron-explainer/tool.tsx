'use client';

import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { analyzeCron, formatRunDistance, formatRunInZone, resolveLocalTimeZone } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

const EXAMPLES = [
  { label: 'Every 15 min', expression: '*/15 * * * *' },
  { label: 'Weekdays 9am', expression: '0 9 * * 1-5' },
  { label: 'Midnight daily', expression: '0 0 * * *' },
  { label: '9–5 every 5 min', expression: '*/5 9-17 * * 1-5' },
];

export default function CronExplainerTool() {
  const prefill = usePastedInput();
  const [expression, setExpression] = useState('*/15 * * * *');
  const [now, setNow] = useState<Date | null>(null);
  const [timeZone, setTimeZone] = useState('UTC');
  const debounced = useDebouncedValue(expression, 150);

  useEffect(() => {
    setTimeZone(resolveLocalTimeZone());
    setNow(new Date());
  }, []);

  useEffect(() => {
    if (prefill === null) return;
    const firstLine = prefill
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (firstLine) setExpression(firstLine);
  }, [prefill]);

  const result = useMemo(() => {
    if (now === null || !debounced.trim()) return null;
    return analyzeCron(debounced, { now, timeZone });
  }, [debounced, now, timeZone]);

  const summary = useMemo(() => {
    if (!result?.ok || !now) return '';
    const lines = [
      `Cron: ${result.expression}`,
      `Meaning: ${result.description}`,
      '',
      `Next ${result.nextRuns.length} runs (${result.timeZone}):`,
      ...result.nextRuns.map((iso, index) => {
        const date = new Date(iso);
        return `${index + 1}. ${formatRunInZone(iso, result.timeZone)} (${formatRunDistance(date, now)})`;
      }),
    ];
    return lines.join('\n');
  }, [result, now]);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy schedule" />
          <ShareButton title="Cron schedule" text={summary || undefined} label="Share" />
          <DownloadButton data={summary || null} filename="cron-schedule.txt" label="Download" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field
            label="Cron expression"
            htmlFor="cron-expression"
            hint="5 fields (minute hour day month weekday), 6 fields with seconds, or an alias such as @daily."
          >
            <div className="flex min-w-0 items-center gap-2">
              <Input
                id="cron-expression"
                value={expression}
                onChange={(event) => setExpression(event.target.value)}
                placeholder="*/15 * * * *"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                className="min-w-0 flex-1 font-mono"
              />
              <PasteButton
                onPaste={(value) => {
                  const firstLine = value
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .find(Boolean);
                  if (firstLine) setExpression(firstLine);
                }}
                label="Paste cron expression"
                iconOnly
              />
            </div>
          </Field>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Examples</h2>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example.expression}
                type="button"
                onClick={() => setExpression(example.expression)}
                aria-pressed={expression.trim() === example.expression}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-xl border px-3 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  expression.trim() === example.expression
                    ? 'border-primary/40 bg-primary/10 text-primary'
                    : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'
                }`}
              >
                {example.label}
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <OutputPanel title="Explanation">
          {now === null ? (
            <EmptyState>Checking the schedule…</EmptyState>
          ) : !debounced.trim() ? (
            <EmptyState>Enter a cron expression to see what it means.</EmptyState>
          ) : !result ? (
            <EmptyState>Enter a cron expression to see what it means.</EmptyState>
          ) : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm leading-relaxed break-words text-destructive">
              {result.error}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="min-w-0 rounded-xl bg-primary/8 p-4">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Schedule</p>
                <p className="mt-1 text-lg leading-snug font-bold break-words text-foreground">{result.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral" className="max-w-full font-mono break-all whitespace-normal">
                  {result.expression}
                </Badge>
                <Badge tone="neutral">{result.fieldCount} fields</Badge>
              </div>
            </div>
          )}
        </OutputPanel>

        <OutputPanel title="Next runs">
          {result?.ok ? (
            <>
              <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
                Times shown in <strong className="font-semibold text-foreground">{result.timeZone}</strong>. A real cron
                daemon uses the time zone of the machine it runs on.
              </p>
              <ol className="space-y-2">
                {result.nextRuns.map((iso, index) => (
                  <li
                    key={iso}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border bg-background/60 p-3"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                        {index + 1}
                      </span>
                      <span className="min-w-0 text-sm font-semibold break-words text-foreground">
                        {formatRunInZone(iso, result.timeZone)}
                      </span>
                    </span>
                    {now ? (
                      <span className="shrink-0 pl-8 text-xs text-muted-foreground">
                        {formatRunDistance(new Date(iso), now)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <EmptyState>Next run times appear here once the cron expression is valid.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
