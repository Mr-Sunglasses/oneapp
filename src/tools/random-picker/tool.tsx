'use client';

import { useState } from 'react';
import meta from './meta';
import { flipCoins, parseCountInput, pickFromList, randomInt, rollDice } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

type Mode = 'number' | 'dice' | 'coin' | 'list';
const MODES: Array<{ id: Mode; label: string }> = [{ id: 'number', label: 'Number' }, { id: 'dice', label: 'Dice' }, { id: 'coin', label: 'Coin' }, { id: 'list', label: 'List' }];

export default function RandomPickerTool() {
  const [mode, setMode] = useState<Mode>('number');
  const [min, setMin] = useState('1'); const [max, setMax] = useState('100'); const [countInput, setCountInput] = useState('2'); const [sides, setSides] = useState(6); const [list, setList] = useState('Ada\nGrace\nLinus\nMargaret');
  const [result, setResult] = useState<{ lines: string[]; headline: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = (nextMode: Mode = mode) => {
    try {
      setError(null);
      if (nextMode === 'number') { const value = randomInt(Number(min), Number(max)); setResult({ headline: String(value), lines: [`${min} to ${max}`] }); }
      else if (nextMode === 'dice') { const count = parseCountInput(countInput); if (count === null || count < 1) throw new Error('Enter how many dice as a whole number of at least 1.'); const rolls = rollDice(sides, count); setResult({ headline: String(rolls.reduce((a, b) => a + b, 0)), lines: rolls.map((roll, index) => `Die ${index + 1}: ${roll}`) }); }
      else if (nextMode === 'coin') { const count = parseCountInput(countInput); if (count === null || count < 1) throw new Error('Enter how many coins as a whole number of at least 1.'); const flips = flipCoins(count); setResult({ headline: flips[0]!, lines: flips.map((flip, index) => `Flip ${index + 1}: ${flip}`) }); }
      else { const pick = pickFromList(list); setResult({ headline: pick.winner, lines: [`Chosen from ${pick.count} entries`] }); }
    } catch (caught) { setResult(null); setError(caught instanceof Error ? caught.message : 'Could not generate a result.'); }
  };
  const chooseMode = (next: Mode) => { setMode(next); setResult(null); setError(null); };
  const summary = result ? [result.headline, ...result.lines].join('\n') : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy result" /><button type="button" onClick={() => run()} className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Roll again</button></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap gap-2">{MODES.map((item) => <button key={item.id} type="button" onClick={() => chooseMode(item.id)} aria-pressed={mode === item.id} className={`min-h-11 cursor-pointer rounded-xl border px-4 text-sm font-semibold ${mode === item.id ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>{item.label}</button>)}</div>
          <div className="mt-4 space-y-3">
            {mode === 'number' ? <div className="grid gap-3 sm:grid-cols-2"><Field label="Minimum" htmlFor="rnd-min"><Input id="rnd-min" value={min} onChange={(event) => setMin(event.target.value)} inputMode="numeric" /></Field><Field label="Maximum" htmlFor="rnd-max"><Input id="rnd-max" value={max} onChange={(event) => setMax(event.target.value)} inputMode="numeric" /></Field></div> : null}
            {mode === 'dice' || mode === 'coin' ? <div className="grid gap-3 sm:grid-cols-2"><Field label="How many" htmlFor="rnd-count"><Input id="rnd-count" value={countInput} onChange={(event) => setCountInput(event.target.value)} inputMode="numeric" /></Field>{mode === 'dice' ? <Field label="Sides per die" htmlFor="rnd-sides"><Select id="rnd-sides" value={sides} onChange={(event) => setSides(Number(event.target.value))}>{[4, 6, 8, 10, 12, 20, 100].map((item) => <option key={item} value={item}>d{item}</option>)}</Select></Field> : null}</div> : null}
            {mode === 'list' ? <Field label="Entries (one per line)" htmlFor="rnd-list"><Textarea id="rnd-list" value={list} onChange={(event) => setList(event.target.value)} rows={8} /></Field> : null}
          </div>
          <button type="button" onClick={() => run()} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-4 text-base font-semibold text-primary-foreground">Generate</button>
          {error ? <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result" actions={result ? <Badge tone="success">Secure random</Badge> : null}>
          {result ? <div className="space-y-2"><div className="rounded-xl bg-primary/8 p-5 text-center text-2xl font-extrabold break-words">{result.headline}</div>{result.lines.map((line, index) => <p key={index} className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm">{line}</p>)}</div> : <EmptyState>Choose a mode and press Generate.</EmptyState>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
