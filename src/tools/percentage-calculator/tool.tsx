'use client';

import { useState } from 'react';
import meta from './meta';
import { calculatePercentage, formatNumber, parsePercentInput, PERCENT_MODE_LABELS, PERCENT_MODES, type PercentMode } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

const INPUT_LABELS: Record<PercentMode, [string, string]> = {
  percentOf: ['Percentage (%)', 'Of number'],
  whatPercent: ['Number X', 'Out of Y'],
  change: ['Starting value', 'Ending value'],
  add: ['Percentage (%)', 'Starting value'],
  subtract: ['Percentage (%)', 'Starting value'],
};

export default function PercentageCalculatorTool() {
  const [mode, setMode] = useState<PercentMode>('percentOf');
  const [x, setX] = useState('20');
  const [y, setY] = useState('150');
  const parsedX = parsePercentInput(x);
  const parsedY = parsePercentInput(y);
  const result = parsedX.ok && parsedY.ok
    ? calculatePercentage(mode, parsedX.value, parsedY.value)
    : ({ ok: false, error: !parsedX.ok ? parsedX.error : parsedY.ok ? 'Enter a number in both fields.' : parsedY.error } as const);
  const summary = result.ok ? `${PERCENT_MODE_LABELS[mode]}\n${result.expression}\nResult: ${formatNumber(result.value)}` : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy result" /><ShareButton title="Percentage result" text={summary || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Calculation</h2>
          <div className="flex flex-wrap gap-2">
            {PERCENT_MODES.map((item) => (
              <button key={item} type="button" onClick={() => setMode(item)} className={`inline-flex min-h-11 cursor-pointer items-center rounded-xl border px-3 text-xs font-semibold transition-colors ${mode === item ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-background/60 text-muted-foreground hover:text-foreground'}`} aria-pressed={mode === item}>{PERCENT_MODE_LABELS[item]}</button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label={INPUT_LABELS[mode][0]} htmlFor="percent-x"><Input id="percent-x" value={x} onChange={(event) => setX(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
            <Field label={INPUT_LABELS[mode][1]} htmlFor="percent-y"><Input id="percent-y" value={y} onChange={(event) => setY(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result">
          {result.ok ? (
            <div className="rounded-xl bg-primary/8 p-5 text-center">
              <p className="text-xs font-bold tracking-wider text-primary uppercase">{mode === 'change' ? 'Change' : 'Answer'}</p>
              <p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums break-all">{formatNumber(result.value)}{mode === 'whatPercent' || mode === 'change' ? '%' : ''}</p>
              <p className="mt-2 text-sm text-muted-foreground">{result.expression}</p>
            </div>
          ) : <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
