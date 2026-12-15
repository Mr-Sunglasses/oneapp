'use client';

import { useState } from 'react';
import meta from './meta';
import { calculateDataSize, DATA_UNITS, formatDataValue, formatDuration, parseDecimalInput, type DataResult, type DataUnit, type SpeedUnit } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';

export default function DataSizeCalculatorTool() {
  const [value, setValue] = useState('1');
  const [unit, setUnit] = useState<DataUnit>('GB');
  const [speed, setSpeed] = useState('100');
  const [speedUnit, setSpeedUnit] = useState<SpeedUnit>('Mbps');
  const sizeValue = parseDecimalInput(value);
  const speedText = speed.trim();
  const speedValue = speedText ? parseDecimalInput(speed) : undefined;
  let result: DataResult;
  if (sizeValue === null) {
    result = { ok: false, error: value.trim() ? 'Enter a data size as a number, for example 1.5.' : 'Enter a data size.' };
  } else if (speedText && speedValue === null) {
    result = { ok: false, error: 'Enter the transfer speed as a number, or leave it empty.' };
  } else {
    result = calculateDataSize(sizeValue, unit, speedValue ?? undefined, speedUnit);
  }
  const summary = result.ok ? `Data: ${formatDataValue(sizeValue ?? 0)} ${unit}\n${result.rows.map((row) => `${formatDataValue(row.value)} ${row.unit}`).join('\n')}\nTransfer: ${result.transferSeconds === null ? '—' : formatDuration(result.transferSeconds)} at ${speedValue ?? 0} ${speedUnit}` : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy all" /><ShareButton title="Data size result" text={summary || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field label="Size" htmlFor="data-value"><Input id="data-value" value={value} onChange={(event) => setValue(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
            <Field label="Unit" htmlFor="data-unit"><Select id="data-unit" value={unit} onChange={(event) => setUnit(event.target.value as DataUnit)}>{DATA_UNITS.map((item) => <option key={item}>{item}</option>)}</Select></Field>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field label="Transfer speed (optional)" htmlFor="data-speed"><Input id="data-speed" value={speed} onChange={(event) => setSpeed(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
            <Field label="Speed unit" htmlFor="data-speed-unit"><Select id="data-speed-unit" value={speedUnit} onChange={(event) => setSpeedUnit(event.target.value as SpeedUnit)}><option value="Mbps">Mbps</option><option value="MB/s">MB/s</option></Select></Field>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Conversions">
          {!result.ok ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div> : (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center"><p className="text-xs font-bold tracking-wider text-primary uppercase">Transfer time</p><p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">{result.transferSeconds === null ? '—' : formatDuration(result.transferSeconds)}</p><p className="mt-1 text-xs text-muted-foreground">At {speed || 0} {speedUnit} (decimal units)</p></div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {result.rows.map((row) => (
                  <div key={row.unit} className="min-w-0 rounded-xl border border-border bg-background/60 p-3"><p className="text-xs text-muted-foreground">{row.unit}</p><p className="mt-1 truncate font-mono text-sm font-semibold tabular-nums" title={formatDataValue(row.value)}>{formatDataValue(row.value)}</p></div>
                ))}
              </div>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
