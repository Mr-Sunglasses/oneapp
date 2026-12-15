'use client';

import { useEffect, useState } from 'react';
import meta from './meta';
import {
  convertCssUnits,
  CSS_UNIT_LABELS,
  CSS_UNITS,
  formatCssValue,
  type CssUnit,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';
import { cn } from '@/lib/utils';

function parseDecimal(input: string): number {
  const text = input.trim();
  if (!text) return Number.NaN;
  return Number(text.replace(',', '.'));
}

function extractNumber(input: string): string | null {
  const match = /[-+]?\d+(?:[.,]\d+)?/.exec(input);
  return match ? match[0].replace(',', '.') : null;
}

export default function CssUnitConverterTool() {
  const prefill = usePastedInput();
  const [value, setValue] = useState('1.5');
  const [from, setFrom] = useState<CssUnit>('rem');
  const [rootFontSize, setRootFontSize] = useState('16');
  const [parentFontSize, setParentFontSize] = useState('16');
  const [percentBase, setPercentBase] = useState('16');

  useEffect(() => {
    if (prefill === null) return;
    const number = extractNumber(prefill);
    if (number !== null) setValue(number);
  }, [prefill]);

  const parsedValue = parseDecimal(value);
  const result = convertCssUnits(parsedValue, from, {
    rootFontSize: parseDecimal(rootFontSize),
    parentFontSize: parseDecimal(parentFontSize),
    percentBase: parseDecimal(percentBase),
  });

  const summary = result.ok
    ? [
        `${formatCssValue(result.inputValue)}${result.from} = ${formatCssValue(result.px)}px`,
        ...result.rows.map((row) => `${row.formatted}${row.unit}`),
      ].join('\n')
    : '';

  const applyExample = () => {
    setValue('1.5');
    setFrom('rem');
    setRootFontSize('16');
    setParentFontSize('16');
    setPercentBase('16');
  };

  const applyPasted = (text: string) => {
    const number = extractNumber(text);
    if (number !== null) setValue(number);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy all" />
          <DownloadButton data={summary || null} filename="css-units.txt" label="Download" />
          <ShareButton title="CSS unit conversion" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Conversion</h2>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field label="Value" htmlFor="css-value" hint="Negative values are allowed, for example for margins.">
              <Input
                id="css-value"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="font-mono"
              />
            </Field>
            <Field label="Unit" htmlFor="css-from">
              <Select id="css-from" value={from} onChange={(event) => setFrom(event.target.value as CssUnit)}>
                {CSS_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <PasteButton onPaste={applyPasted} label="Paste value" className="w-full" />
            <Button variant="outline" onClick={applyExample} className="w-full">
              Example
            </Button>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-1 text-sm font-bold tracking-wide text-muted-foreground uppercase">Context</h2>
          <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
            Relative units depend on the surrounding page: rem uses the root font size, em uses the parent font size and
            percent is measured against the base length.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Root font size (px)" htmlFor="css-root">
              <Input
                id="css-root"
                value={rootFontSize}
                onChange={(event) => setRootFontSize(event.target.value)}
                inputMode="decimal"
                enterKeyHint="next"
                autoComplete="off"
                className="font-mono"
              />
            </Field>
            <Field label="Parent font size for em (px)" htmlFor="css-parent">
              <Input
                id="css-parent"
                value={parentFontSize}
                onChange={(event) => setParentFontSize(event.target.value)}
                inputMode="decimal"
                enterKeyHint="next"
                autoComplete="off"
                className="font-mono"
              />
            </Field>
            <Field label="Percentage base (px)" htmlFor="css-percent-base">
              <Input
                id="css-percent-base"
                value={percentBase}
                onChange={(event) => setPercentBase(event.target.value)}
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                className="font-mono"
              />
            </Field>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Conversions">
          {!result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {result.error}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Base value</p>
                <p className="mt-1 font-mono text-2xl font-extrabold tracking-tight break-all tabular-nums sm:text-3xl">
                  {formatCssValue(result.inputValue)}
                  {result.from} = {formatCssValue(result.px)}px
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {result.rows.map((row) => (
                  <div
                    key={row.unit}
                    className={cn(
                      'min-w-0 rounded-xl border p-3',
                      row.unit === result.from
                        ? 'border-primary/40 bg-primary/8'
                        : 'border-border bg-background/60',
                    )}
                  >
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono font-semibold text-foreground">{row.unit}</span> · {CSS_UNIT_LABELS[row.unit]}
                    </p>
                    <p className="mt-1 font-mono text-sm font-semibold break-all tabular-nums">{row.formatted}</p>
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
