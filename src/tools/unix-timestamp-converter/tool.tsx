'use client';

import { Clock, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  dateToTimestamp,
  formatLocal,
  formatRelative,
  formatUtc,
  parseTimestamp,
  toDateTimeLocalValue,
  type TimestampUnit,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

function InfoRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-border bg-background/60 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      <span className={`min-w-0 text-sm font-semibold break-all text-foreground sm:text-right ${mono ? 'font-mono text-[13px]' : ''}`}>{value}</span>
    </div>
  );
}

export default function UnixTimestampConverterTool() {
  const prefill = usePastedInput();
  const [mode, setMode] = useState<'toDate' | 'toTimestamp'>('toDate');
  const [unit, setUnit] = useState<TimestampUnit>('auto');
  const [timestamp, setTimestamp] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const current = Date.now();
    setNow(current);
    setTimestamp(String(Math.floor(current / 1000)));
    setDateInput(toDateTimeLocalValue(new Date(current)));
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (prefill !== null) {
      setMode('toDate');
      setTimestamp(prefill.trim());
      setUnit('auto');
    }
  }, [prefill]);

  const parsed = useMemo(() => (mode === 'toDate' ? parseTimestamp(timestamp, unit) : null), [mode, timestamp, unit]);
  const date = useMemo(() => (mode === 'toTimestamp' && dateInput ? new Date(dateInput) : null), [mode, dateInput]);
  const dateValid = date !== null && !Number.isNaN(date.getTime());

  const setToNow = () => {
    const current = Date.now();
    if (mode === 'toDate') {
      setTimestamp(String(unit === 'milliseconds' ? current : Math.floor(current / 1000)));
      setUnit(unit === 'auto' ? 'auto' : unit);
    } else {
      setDateInput(toDateTimeLocalValue(new Date(current)));
    }
  };

  let primaryCopy = '';
  if (mode === 'toDate' && parsed?.ok) primaryCopy = parsed.date.toISOString();
  if (mode === 'toTimestamp' && dateValid && date) primaryCopy = String(dateToTimestamp(date, 'seconds'));

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={primaryCopy} label="Copy result" />
          <Button variant="secondary" onClick={setToNow}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Use now
          </Button>
          <ShareButton title="Unix timestamp conversion" text={primaryCopy || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Direction</h2>
          <Segmented
            ariaLabel="Conversion direction"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'toDate', label: 'Timestamp → Date' },
              { value: 'toTimestamp', label: 'Date → Timestamp' },
            ]}
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Input</h2>
          {mode === 'toDate' ? (
            <div className="space-y-3">
              <Field label="Unix timestamp" htmlFor="timestamp-input" hint="10 digits are treated as seconds, 13 as milliseconds in Auto mode.">
                <Input
                  id="timestamp-input"
                  value={timestamp}
                  onChange={(event) => setTimestamp(event.target.value)}
                  placeholder="1700000000"
                  inputMode="numeric"
                  enterKeyHint="done"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="font-mono"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Unit" htmlFor="timestamp-unit">
                  <Select id="timestamp-unit" value={unit} onChange={(event) => setUnit(event.target.value as TimestampUnit)}>
                    <option value="auto">Auto-detect</option>
                    <option value="seconds">Seconds</option>
                    <option value="milliseconds">Milliseconds</option>
                  </Select>
                </Field>
                <div className="flex items-end">
                  <PasteButton onPaste={(value) => setTimestamp(value.trim())} label="Paste timestamp" className="w-full" />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <Field label="Date and time (your device’s time zone)" htmlFor="date-input" hint="Uses the clock and time zone of this device. Converted timestamps are always UTC-based.">
                <Input
                  id="date-input"
                  type="datetime-local"
                  step={1}
                  value={dateInput}
                  onChange={(event) => setDateInput(event.target.value)}
                />
              </Field>
              <Button variant="outline" onClick={setToNow}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Set to now
              </Button>
            </div>
          )}
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4" aria-label="Current time">
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Clock className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">Current time</p>
              <p className="font-mono text-sm font-semibold break-all text-foreground sm:text-base">
                {now === null ? '—' : `${Math.floor(now / 1000)} · ${new Date(now).toISOString().replace('T', ' ').slice(0, 19)} UTC`}
              </p>
            </div>
            {now !== null ? <CopyButton value={String(Math.floor(now / 1000))} label="Copy" iconOnly variant="ghost" /> : null}
          </div>
        </section>

        <OutputPanel title="Converted value">
          {mode === 'toDate' ? (
            parsed && !parsed.ok ? (
              <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
                {parsed.error}
              </div>
            ) : !parsed ? (
              <EmptyState>Enter or paste a timestamp to see the date.</EmptyState>
            ) : (
              <div className="space-y-2">
                <InfoRow label="Local time" value={formatLocal(parsed.date)} />
                <InfoRow label="UTC" value={formatUtc(parsed.date)} />
                <InfoRow label="ISO 8601" value={parsed.date.toISOString()} />
                <InfoRow label="Relative" value={now === null ? '—' : formatRelative(parsed.milliseconds, now)} mono={false} />
                <InfoRow label="Detected unit" value={parsed.unit} />
              </div>
            )
          ) : !dateInput ? (
            <EmptyState>Pick a date and time to see its Unix timestamp.</EmptyState>
          ) : !dateValid || !date ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              That date could not be read. Pick a date and time again.
            </div>
          ) : (
            <div className="space-y-2">
              <InfoRow label="Unix seconds" value={String(dateToTimestamp(date, 'seconds'))} />
              <InfoRow label="Unix milliseconds" value={String(dateToTimestamp(date, 'milliseconds'))} />
              <InfoRow label="ISO 8601" value={date.toISOString()} />
              <InfoRow label="UTC" value={formatUtc(date)} />
              <InfoRow label="Relative" value={now === null ? '—' : formatRelative(date.getTime(), now)} mono={false} />
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
