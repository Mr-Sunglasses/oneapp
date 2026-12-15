'use client';

import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  addToDate,
  calculateAge,
  calculateDifference,
  DATE_UNIT_LABELS,
  DATE_UNITS,
  type DateDirection,
  type DateUnit,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

type CalcMode = 'difference' | 'add' | 'age';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function localIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function part(value: number, singular: string): string {
  return `${value} ${singular}${value === 1 ? '' : 's'}`;
}

function InfoRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-border bg-background/60 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      <span
        className={`min-w-0 text-sm font-semibold break-words text-foreground sm:text-right ${mono ? 'font-mono text-[13px]' : ''}`}
      >
        {value}
      </span>
    </div>
  );
}

export default function DateCalculatorTool() {
  const [mode, setMode] = useState<CalcMode>('difference');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [base, setBase] = useState('');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<DateUnit>('days');
  const [direction, setDirection] = useState<DateDirection>('add');
  const [birth, setBirth] = useState('');
  const [asOf, setAsOf] = useState('');

  useEffect(() => {
    const today = new Date();
    setStart(localIsoDate(today));
    const later = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7, 12);
    setEnd(localIsoDate(later));
    setBase(localIsoDate(today));
    setAsOf(localIsoDate(today));
  }, []);

  const difference = useMemo(() => {
    if (mode !== 'difference' || !start.trim() || !end.trim()) return null;
    return calculateDifference(start, end);
  }, [mode, start, end]);

  const addition = useMemo(() => {
    if (mode !== 'add' || !base.trim()) return null;
    return addToDate(base, amount, unit, direction);
  }, [mode, base, amount, unit, direction]);

  const age = useMemo(() => {
    if (mode !== 'age' || !birth.trim() || !asOf.trim()) return null;
    return calculateAge(birth, asOf);
  }, [mode, birth, asOf]);

  const summary = useMemo(() => {
    if (mode === 'difference' && difference?.ok) {
      return [
        `Difference: ${difference.startDate} → ${difference.endDate}`,
        `${part(difference.years, 'year')}, ${part(difference.months, 'month')}, ${part(difference.days, 'day')}`,
        `Total days: ${difference.totalDays}`,
        `Weeks: ${part(difference.weeks, 'week')}, ${part(difference.remainingDays, 'day')}`,
        `Business days (Mon–Fri): ${difference.businessDays}`,
      ].join('\n');
    }
    if (mode === 'add' && addition?.ok) {
      const verb = direction === 'add' ? '+' : '−';
      return `${base} ${verb} ${amount} ${unit} = ${addition.date} (${addition.formatted})`;
    }
    if (mode === 'age' && age?.ok) {
      return [
        `Age on ${asOf}: ${part(age.years, 'year')}, ${part(age.months, 'month')}, ${part(age.days, 'day')}`,
        `Total days: ${age.totalDays}`,
        `Next birthday: ${age.nextBirthdayWeekday}, ${age.nextBirthday} (in ${age.daysUntilNextBirthday} days)`,
      ].join('\n');
    }
    return '';
  }, [mode, difference, addition, age, direction, amount, unit, base, asOf]);

  let activeResult: { ok: boolean; error?: string } | null = null;
  if (mode === 'difference') activeResult = difference;
  else if (mode === 'add') activeResult = addition;
  else activeResult = age;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy result" />
          <ShareButton title="Date calculation" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Mode</h2>
          <Segmented
            ariaLabel="Date calculator mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'difference', label: 'Difference' },
              { value: 'add', label: 'Add / subtract' },
              { value: 'age', label: 'Age' },
            ]}
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Input</h2>

          {mode === 'difference' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Start date" htmlFor="date-start">
                  <Input
                    id="date-start"
                    type="date"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </Field>
                <Field label="End date" htmlFor="date-end">
                  <Input id="date-end" type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
                </Field>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Business days count Monday to Friday, excluding weekends but not public holidays.
              </p>
            </div>
          ) : null}

          {mode === 'add' ? (
            <div className="space-y-3">
              <Field label="Base date" htmlFor="date-base">
                <Input id="date-base" type="date" value={base} onChange={(event) => setBase(event.target.value)} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Amount" htmlFor="date-amount">
                  <Input
                    id="date-amount"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    inputMode="numeric"
                    placeholder="1"
                    enterKeyHint="done"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Unit" htmlFor="date-unit">
                  <Select id="date-unit" value={unit} onChange={(event) => setUnit(event.target.value as DateUnit)}>
                    {DATE_UNITS.map((item) => (
                      <option key={item} value={item}>
                        {DATE_UNIT_LABELS[item]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div>
                <p className="mb-1.5 text-sm font-semibold text-foreground">Operation</p>
                <Segmented
                  ariaLabel="Add or subtract"
                  value={direction}
                  onChange={setDirection}
                  options={[
                    { value: 'add', label: 'Add' },
                    { value: 'subtract', label: 'Subtract' },
                  ]}
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Month-end dates clamp to the last day of the month (31 January + 1 month = 28 or 29 February).
              </p>
            </div>
          ) : null}

          {mode === 'age' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Birth date" htmlFor="date-birth">
                  <Input
                    id="date-birth"
                    type="date"
                    value={birth}
                    onChange={(event) => setBirth(event.target.value)}
                  />
                </Field>
                <Field label="As-of date" htmlFor="date-asof" hint="Defaults to today on your device.">
                  <Input id="date-asof" type="date" value={asOf} onChange={(event) => setAsOf(event.target.value)} />
                </Field>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Result">
          {activeResult === null ? (
            <EmptyState>
              {mode === 'difference'
                ? 'Pick a start date and an end date to calculate the difference.'
                : mode === 'add'
                  ? 'Pick a base date and an amount to add or subtract.'
                  : 'Enter a birth date to calculate age and the next birthday.'}
            </EmptyState>
          ) : !activeResult.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {activeResult.error}
            </div>
          ) : mode === 'difference' && difference?.ok ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-5 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Calendar difference</p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums break-words">
                  {part(difference.years, 'year')}, {part(difference.months, 'month')},{' '}
                  {part(difference.days, 'day')}
                </p>
                <p className="mt-2 text-sm break-words text-muted-foreground">
                  {difference.startWeekday}, {difference.startDate} → {difference.endWeekday}, {difference.endDate}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <InfoRow label="Total days" value={String(difference.totalDays)} />
                <InfoRow
                  label="Weeks"
                  value={`${part(difference.weeks, 'week')}, ${part(difference.remainingDays, 'day')}`}
                />
                <InfoRow label="Business days (Mon–Fri)" value={String(difference.businessDays)} />
                <InfoRow
                  label="Start / end weekday"
                  value={`${difference.startWeekday} → ${difference.endWeekday}`}
                  mono={false}
                />
              </div>
            </div>
          ) : mode === 'add' && addition?.ok ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-5 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Resulting date</p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums break-all">
                  {addition.date}
                </p>
                <p className="mt-2 text-sm break-words text-muted-foreground">
                  {addition.weekday} · {addition.formatted}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <InfoRow label="Base date" value={base} />
                <InfoRow label="Result date" value={addition.date} />
                <InfoRow label="Weekday" value={addition.weekday} mono={false} />
                <InfoRow
                  label="Calculation"
                  value={`${direction === 'add' ? '+' : '−'}${amount} ${unit}`}
                />
              </div>
            </div>
          ) : mode === 'age' && age?.ok ? (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-5 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Age</p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums break-words">
                  {part(age.years, 'year')}, {part(age.months, 'month')}, {part(age.days, 'day')}
                </p>
                <p className="mt-2 text-sm break-words text-muted-foreground">
                  Born {birth} · as of {asOf}
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <InfoRow label="Total days lived" value={String(age.totalDays)} />
                <InfoRow
                  label="Next birthday"
                  value={`${age.nextBirthdayWeekday}, ${age.nextBirthday}`}
                  mono={false}
                />
                <InfoRow
                  label="Days until next birthday"
                  value={`${age.daysUntilNextBirthday} (turns ${age.nextAge})`}
                />
                <InfoRow label="As-of date" value={asOf} />
              </div>
            </div>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
