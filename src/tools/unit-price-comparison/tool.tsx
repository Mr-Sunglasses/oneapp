'use client';

import { Plus, Trophy, X } from 'lucide-react';
import { useRef, useState } from 'react';
import meta from './meta';
import { UNITS, compareItems, defaultReference, formatUnitPrice, getUnit, referencesFor, type Dimension } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';

type Row = { id: number; label: string; price: string; quantity: string; unitId: string; packs: string };

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CHF', 'SGD', 'AED', 'BRL', 'ZAR'];
const MAX_ROWS = 8;
const DIMENSION_LABEL: Record<Dimension, string> = { mass: 'Weight', volume: 'Volume', count: 'Count' };

function toNumber(value: string): number {
  const trimmed = value.trim().replace(/\s/g, '');
  if (!trimmed) return Number.NaN;
  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const cleaned = commaCount === 1 && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  return /^(\d+\.?\d*|\.\d+)$/.test(cleaned) ? Number(cleaned) : Number.NaN;
}

export default function UnitPriceComparisonTool() {
  const nextId = useRef(3);
  const [currency, setCurrency] = useState('USD');
  const [referenceId, setReferenceId] = useState('kg');
  const [rows, setRows] = useState<Row[]>([
    { id: 1, label: 'Small pack', price: '2.50', quantity: '500', unitId: 'g', packs: '1' },
    { id: 2, label: 'Large pack', price: '4.00', quantity: '1', unitId: 'kg', packs: '1' },
  ]);

  const dimension = getUnit(rows[0]?.unitId ?? 'g')?.dimension ?? 'mass';
  const references = referencesFor(dimension);
  const activeReference = references.find((ref) => ref.id === referenceId) ?? defaultReference(dimension);

  const result = compareItems(
    rows.map((row) => ({ label: row.label, price: toNumber(row.price), quantity: toNumber(row.quantity), unitId: row.unitId, packs: toNumber(row.packs || '1') })),
    activeReference.id,
  );

  const update = (id: number, patch: Partial<Row>) => setRows((list) => list.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const addRow = () => setRows((list) => [...list, { id: nextId.current++, label: '', price: '', quantity: '', unitId: list[list.length - 1]?.unitId ?? 'g', packs: '1' }]);

  const summary = result.ok
    ? [`Price per ${activeReference.label}:`, ...result.ranked.map((item, i) => `${i + 1}. ${item.label}: ${formatUnitPrice(item.unitPrice, currency)}${item.best ? ' (best value)' : ` (+${item.percentMore.toFixed(1)}%)`}`)].join('\n')
    : '';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy result" /><ShareButton title="Unit price comparison" text={summary || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Currency" htmlFor="up-currency">
              <Select id="up-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {CURRENCIES.map((item) => <option key={item}>{item}</option>)}
              </Select>
            </Field>
            <Field label="Compare price per" htmlFor="up-reference">
              <Select id="up-reference" value={activeReference.id} onChange={(event) => setReferenceId(event.target.value)}>
                {references.map((ref) => <option key={ref.id} value={ref.id}>{ref.label}</option>)}
              </Select>
            </Field>
          </div>
        </section>

        {rows.map((row, index) => (
          <section key={row.id} aria-label={`Option ${index + 1}`} className="rounded-xl border border-border bg-card p-4">
            <div className="mb-3 flex items-center gap-2">
              <Input aria-label={`Option ${index + 1} name`} value={row.label} onChange={(event) => update(row.id, { label: event.target.value })} placeholder={`Option ${index + 1}`} className="font-semibold" />
              {rows.length > 2 ? (
                <Button variant="outline" size="icon" aria-label={`Remove option ${index + 1}`} onClick={() => setRows((list) => list.filter((item) => item.id !== row.id))}>
                  <X className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Price" htmlFor={`up-price-${row.id}`}>
                <Input id={`up-price-${row.id}`} value={row.price} onChange={(event) => update(row.id, { price: event.target.value })} inputMode="decimal" className="font-mono" />
              </Field>
              <Field label="Size" htmlFor={`up-qty-${row.id}`}>
                <Input id={`up-qty-${row.id}`} value={row.quantity} onChange={(event) => update(row.id, { quantity: event.target.value })} inputMode="decimal" className="font-mono" />
              </Field>
              <Field label="Unit" htmlFor={`up-unit-${row.id}`}>
                <Select id={`up-unit-${row.id}`} value={row.unitId} onChange={(event) => update(row.id, { unitId: event.target.value })}>
                  {(['mass', 'volume', 'count'] as Dimension[]).map((dim) => (
                    <optgroup key={dim} label={DIMENSION_LABEL[dim]}>
                      {UNITS.filter((unit) => unit.dimension === dim).map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
                    </optgroup>
                  ))}
                </Select>
              </Field>
              <Field label="Packs" htmlFor={`up-packs-${row.id}`}>
                <Input id={`up-packs-${row.id}`} value={row.packs} onChange={(event) => update(row.id, { packs: event.target.value })} inputMode="numeric" className="font-mono" />
              </Field>
            </div>
          </section>
        ))}
        {rows.length < MAX_ROWS ? (
          <Button variant="outline" className="w-full" onClick={addRow}>
            <Plus className="size-4" aria-hidden="true" />
            Add another option
          </Button>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel title="Best value">
          {result.ok ? (
            <ol className="space-y-2">
              {result.ranked.map((item) => (
                <li key={item.index} className={item.best ? 'rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3' : 'rounded-xl border border-border bg-background/60 p-3'}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex min-w-0 items-center gap-1.5 font-semibold">
                      {item.best ? <Trophy className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> : null}
                      <span className="truncate">{item.label}</span>
                    </p>
                    <p className="shrink-0 text-lg font-bold tabular-nums">{formatUnitPrice(item.unitPrice, currency)}<span className="text-xs font-normal text-muted-foreground"> / {activeReference.label}</span></p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.best ? 'Best value' : Number.isFinite(item.percentMore) ? `${item.percentMore.toFixed(1)}% more per ${activeReference.label}` : 'More expensive'}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
