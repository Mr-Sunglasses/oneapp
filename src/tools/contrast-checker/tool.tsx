'use client';

import { useState } from 'react';
import meta from './meta';
import { checkContrast, formatRatio } from './logic';
import { parseColor, toHex } from '../color-converter/logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function ContrastCheckerTool() {
  const [foreground, setForeground] = useState('#1f2937');
  const [background, setBackground] = useState('#ffffff');
  const result = checkContrast(foreground, background);
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  const summary = result.ok ? `Contrast ${formatRatio(result.ratio!)}\n${result.grades!.map((grade) => `${grade.pass ? 'PASS' : 'FAIL'} ${grade.label}`).join('\n')}` : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy report" /><ShareButton title="Contrast report" text={summary || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="space-y-3">
            {[['Foreground text', foreground, setForeground, 'fg'], ['Background', background, setBackground, 'bg']].map(([label, value, setter, id]) => (
              <div key={String(id)} className="flex items-end gap-3">
                <Field label={String(label)} htmlFor={`contrast-${id}`} className="flex-1">
                  <Input id={`contrast-${id}`} value={String(value)} onChange={(event) => (setter as (v: string) => void)(event.target.value)} className="font-mono" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                </Field>
                <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border p-1" aria-label={`Pick ${String(label).toLowerCase()}`}>
                  <input type="color" value={parseColor(String(value)) ? toHex(parseColor(String(value))!) : '#000000'} onChange={(event) => (setter as (v: string) => void)(event.target.value)} className="size-11 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
                </label>
              </div>
            ))}
          </div>
          {fg && bg ? (
            <div className="mt-4 rounded-xl border border-border p-5" style={{ backgroundColor: toHex(bg), color: toHex(fg) }}>
              <p className="text-xl font-bold">Large heading sample</p>
              <p className="mt-1 text-sm">Normal body text sample. Check it at the size you actually use.</p>
            </div>
          ) : null}
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="WCAG result" actions={result.ok ? <Badge tone={result.ratio! >= 4.5 ? 'success' : 'danger'}>{formatRatio(result.ratio!)}</Badge> : null}>
          {!result.ok ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div> : (
            <div className="space-y-3">
              <div className="rounded-xl bg-background/60 p-4 text-center">
                <p className="text-4xl font-extrabold tracking-tight tabular-nums">{formatRatio(result.ratio!)}</p>
                <p className="mt-1 text-xs text-muted-foreground">contrast ratio</p>
              </div>
              <div className="space-y-2">
                {result.grades!.map((grade) => (
                  <div key={grade.label} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-background/60 px-3 py-2">
                    <span className="text-sm font-medium">{grade.label}</span>
                    <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', grade.pass ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/12 text-red-700 dark:text-red-300')}>{grade.pass ? 'Pass' : 'Fail'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
