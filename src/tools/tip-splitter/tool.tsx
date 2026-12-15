'use client';

import { useState } from 'react';
import meta from './meta';
import { calculateTip, formatMoney, parseBillInput } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'INR', 'BRL', 'ZAR'];

export default function TipSplitterTool() {
  const [bill, setBill] = useState('100');
  const [tipPercent, setTipPercent] = useState(15);
  const [people, setPeople] = useState(2);
  const [roundUp, setRoundUp] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const parsedBill = parseBillInput(bill);
  const result = parsedBill.ok
    ? calculateTip({ bill: parsedBill.value, tipPercent, people, roundUp })
    : ({ ok: false, error: parsedBill.error } as const);
  const summary = result.ok && parsedBill.ok
    ? `Bill ${formatMoney(parsedBill.value, currency)}\nTip ${tipPercent}%: ${formatMoney(result.tip, currency)}\nTotal: ${formatMoney(result.total, currency)}\nPer person (${people}): ${formatMoney(result.perPerson, currency)}`
    : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy result" /><ShareButton title="Bill split" text={summary || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bill amount" htmlFor="tip-bill"><Input id="tip-bill" value={bill} onChange={(event) => setBill(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
            <Field label="Currency" htmlFor="tip-currency"><Select id="tip-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>{CURRENCIES.map((item) => <option key={item}>{item}</option>)}</Select></Field>
          </div>
          <div className="mt-4">
            <label htmlFor="tip-percent" className="flex items-center justify-between text-sm font-semibold"><span>Tip</span><span className="rounded-lg bg-muted px-2 py-0.5 tabular-nums">{tipPercent}%</span></label>
            <input id="tip-percent" type="range" min={0} max={40} value={tipPercent} onChange={(event) => setTipPercent(Number(event.target.value))} className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]" />
          </div>
          <div className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
            <div><p className="text-sm font-semibold">People</p><p className="text-xs text-muted-foreground">Split the total evenly.</p></div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setPeople((value) => Math.max(1, value - 1))} className="size-11 rounded-xl border border-border text-lg font-bold" aria-label="One fewer person">−</button>
              <span className="w-8 text-center font-bold tabular-nums">{people}</span>
              <button type="button" onClick={() => setPeople((value) => Math.min(100, value + 1))} className="size-11 rounded-xl border border-border text-lg font-bold" aria-label="One more person">+</button>
            </div>
          </div>
          <div className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
            <div><p className="text-sm font-semibold">Round each share up</p><p className="text-xs text-muted-foreground">Round to the next cent.</p></div>
            <Switch checked={roundUp} onCheckedChange={setRoundUp} aria-label="Round each share up" />
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Split">
          {result.ok ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-5 text-center"><p className="text-xs font-bold tracking-wider text-primary uppercase">Per person</p><p className="mt-1 text-4xl font-extrabold tracking-tight tabular-nums">{formatMoney(result.perPerson, currency)}</p></div>
              <div className="grid grid-cols-2 gap-2">
                {[['Tip', formatMoney(result.tip, currency)], ['Total', formatMoney(result.total, currency)], ['People', String(people)], ['Rounding', formatMoney(result.rounding, currency)]].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-border bg-background/60 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-lg font-bold tabular-nums">{value}</p></div>
                ))}
              </div>
            </div>
          ) : <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
