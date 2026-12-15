'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  convertUnit,
  formatUnitValue,
  parseUnitInput,
  UNIT_CATEGORIES,
  UNIT_CATEGORY_IDS,
  type UnitCategoryId,
} from './logic';
import { useHashState } from '@/lib/client/hooks';
import { cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

type ConverterState = { category: string; value: string; from: string; to: string };

const DEFAULT_CATEGORY_ID: UnitCategoryId = 'length';
const INITIAL: ConverterState = { category: DEFAULT_CATEGORY_ID, value: '1', from: 'kilometer', to: 'mile' };

function normalizeState(raw: ConverterState): ConverterState {
  const category = (UNIT_CATEGORY_IDS as readonly string[]).includes(raw.category) ? (raw.category as UnitCategoryId) : 'length';
  const def = UNIT_CATEGORIES[category];
  const unitIds = new Set(def.units.map((unit) => unit.id));
  return {
    category,
    value: typeof raw.value === 'string' ? raw.value : '1',
    from: unitIds.has(raw.from) ? raw.from : def.defaultFrom,
    to: unitIds.has(raw.to) ? raw.to : def.defaultTo,
  };
}

export default function UnitConverterTool() {
  const [rawState, setRawState, ready] = useHashState<ConverterState>(INITIAL);
  const [state, setState] = useState<ConverterState>(INITIAL);

  useEffect(() => {
    if (!ready) return;
    // Only reconcile once the hash has been read; malformed or outdated unit
    // ids in a shared link fall back to the category defaults.
    const merged = normalizeState(rawState);
    setState(merged);
    if (merged.category !== rawState.category || merged.from !== rawState.from || merged.to !== rawState.to) {
      setRawState(merged);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const update = (next: Partial<ConverterState>) => {
    const merged = { ...state, ...next };
    setState(merged);
    setRawState(merged);
  };

  const category = UNIT_CATEGORIES[state.category as UnitCategoryId] ?? UNIT_CATEGORIES[DEFAULT_CATEGORY_ID];
  const parsed = parseUnitInput(state.value);
  const conversion = parsed.ok ? convertUnit(parsed.value, category.id, state.from, state.to) : null;

  const allValues = useMemo(() => {
    if (!parsed.ok) return [];
    return category.units.map((unit) => {
      const result = convertUnit(parsed.value, category.id, state.from, unit.id);
      return { unit, formatted: result.ok ? result.formatted : '—', raw: result.ok ? result.value : Number.NaN };
    });
  }, [parsed, category, state.from]);

  const fromUnit = category.units.find((unit) => unit.id === state.from) ?? category.units[0]!;
  const toUnit = category.units.find((unit) => unit.id === state.to) ?? category.units[1]!;
  const resultText = conversion?.ok ? `${conversion.formatted} ${conversion.to.symbol}` : '';
  const formula = conversion?.ok && parsed.ok
    ? `${formatUnitValue(parsed.value)} ${fromUnit.symbol} = ${conversion.formatted} ${toUnit.symbol}`
    : '';

  const changeCategory = (nextCategory: UnitCategoryId) => {
    const def = UNIT_CATEGORIES[nextCategory];
    update({ category: nextCategory, from: def.defaultFrom, to: def.defaultTo });
  };

  const swap = () => update({ from: state.to, to: state.from });

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={resultText} label="Copy result" />
          <Button variant="secondary" onClick={swap}>
            <ArrowLeftRight className="size-4" aria-hidden="true" />
            Swap units
          </Button>
          <ShareButton title="Unit conversion" text={formula || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Conversion</h2>
          <div className="space-y-3">
            <Field label="Category" htmlFor="unit-category">
              <Select id="unit-category" value={category.id} onChange={(event) => changeCategory(event.target.value as UnitCategoryId)}>
                {UNIT_CATEGORY_IDS.map((id) => (
                  <option key={id} value={id}>
                    {UNIT_CATEGORIES[id].name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Value" htmlFor="unit-value" hint={!parsed.ok && state.value !== '' ? parsed.error : undefined}>
              <div className="flex gap-2">
                <Input
                  id="unit-value"
                  value={state.value}
                  onChange={(event) => update({ value: event.target.value })}
                  inputMode="decimal"
                  enterKeyHint="done"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className={cn('font-mono text-base', !parsed.ok && state.value !== '' && 'border-destructive')}
                />
                <PasteButton onPaste={(value) => update({ value: value.trim() })} iconOnly label="Paste value" className="size-11 shrink-0" />
              </div>
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
              <Field label="From" htmlFor="unit-from">
                <Select id="unit-from" value={fromUnit.id} onChange={(event) => update({ from: event.target.value })}>
                  {category.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} ({unit.symbol})
                    </option>
                  ))}
                </Select>
              </Field>
              <Button variant="outline" size="icon" onClick={swap} aria-label="Swap from and to units" title="Swap units" className="mb-0">
                <ArrowLeftRight className="size-4" aria-hidden="true" />
              </Button>
              <Field label="To" htmlFor="unit-to">
                <Select id="unit-to" value={toUnit.id} onChange={(event) => update({ to: event.target.value })}>
                  {category.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} ({unit.symbol})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Result"
          actions={<CopyButton value={resultText} iconOnly label="Copy result" variant="ghost" />}
        >
          {!parsed.ok || !conversion?.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {parsed.ok ? (conversion && !conversion.ok ? conversion.error : 'Enter a value to convert.') : parsed.error}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-primary/8 p-4">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">
                  {formatUnitValue(parsed.value)} {fromUnit.symbol} equals
                </p>
                <p className="mt-1 text-3xl leading-tight font-extrabold tracking-tight break-words text-foreground tabular-nums sm:text-4xl">
                  {conversion.formatted}
                  <span className="ml-1.5 text-xl font-bold text-muted-foreground">{conversion.to.symbol}</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{formula}</p>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">All {category.name.toLowerCase()} units</h3>
                <div className="overflow-hidden rounded-xl border border-border">
                  {allValues.map(({ unit, formatted }, index) => (
                    <div
                      key={unit.id}
                      className={cn(
                        'flex min-h-11 items-center justify-between gap-3 px-3 py-2 text-sm',
                        index % 2 === 0 ? 'bg-background/60' : 'bg-card',
                      )}
                    >
                      <span className="min-w-0 truncate text-muted-foreground">
                        {unit.name} <span className="text-foreground/70">({unit.symbol})</span>
                      </span>
                      <span className="shrink-0 font-mono text-[13px] font-semibold text-foreground tabular-nums">{formatted}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
