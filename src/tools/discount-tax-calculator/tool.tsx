'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import meta from './meta';
import { calculateDiscount, calculateTax, formatMoney, originalFromSale, parseAmount, type TaxDirection } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';

type Mode = 'discount' | 'tax' | 'original';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CHF', 'SGD', 'AED', 'BRL', 'ZAR'];
const QUICK_DISCOUNTS = [10, 15, 20, 25, 30, 50];
const QUICK_TAXES = [5, 8, 12, 18, 20, 28];
const MAX_DISCOUNTS = 4;

function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{message}</div>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-background/60 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}

function Hero({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-primary/8 p-5 text-center">
      <p className="text-xs font-bold tracking-wider text-primary uppercase">{label}</p>
      <p className="mt-1 text-4xl font-extrabold tracking-tight break-all tabular-nums">{value}</p>
    </div>
  );
}

function Chips({ values, onPick, label }: { values: number[]; onPick: (value: number) => void; label: string }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {values.map((value) => (
        <button key={value} type="button" onClick={() => onPick(value)} className="min-h-11 min-w-11 rounded-lg border border-border px-3 text-sm font-semibold tabular-nums hover:bg-muted">
          {value}%
        </button>
      ))}
    </div>
  );
}

export default function DiscountTaxCalculatorTool() {
  const [mode, setMode] = useState<Mode>('discount');
  const [currency, setCurrency] = useState('USD');
  const [price, setPrice] = useState('80');
  const [discounts, setDiscounts] = useState<string[]>(['25']);
  const [discountTax, setDiscountTax] = useState('0');
  const [taxAmount, setTaxAmount] = useState('100');
  const [taxRate, setTaxRate] = useState('18');
  const [direction, setDirection] = useState<TaxDirection>('add');
  const [salePrice, setSalePrice] = useState('75');
  const [salePercent, setSalePercent] = useState('25');

  const money = (value: number) => formatMoney(value, currency);
  let summary = '';
  let output: React.ReactNode;

  if (mode === 'discount') {
    const p = parseAmount(price, 'a price');
    const parsedDiscounts = discounts.map((value) => parseAmount(value || '0', 'the discount'));
    const t = parseAmount(discountTax || '0', 'the tax rate');
    const firstError = [p, ...parsedDiscounts, t].find((item) => !item.ok);
    if (firstError && !firstError.ok) {
      output = <ErrorBox message={firstError.error} />;
    } else if (p.ok && t.ok) {
      const result = calculateDiscount({ price: p.value, discounts: parsedDiscounts.map((d) => (d.ok ? d.value : 0)), taxPercent: t.value });
      if (!result.ok) output = <ErrorBox message={result.error} />;
      else {
        summary = [
          `Original: ${money(p.value)}`,
          ...result.steps.map((step) => `−${step.percent}%: −${money(step.saved)} → ${money(step.priceAfter)}`),
          `You save ${money(result.saved)} (${result.effectivePercent}% off)`,
          t.value > 0 ? `Tax ${t.value}%: ${money(result.tax)}` : '',
          `Final price: ${money(result.final)}`,
        ].filter(Boolean).join('\n');
        output = (
          <div className="space-y-3">
            <Hero label="Final price" value={money(result.final)} />
            <div className="grid grid-cols-2 gap-2">
              <Stat label="You save" value={money(result.saved)} />
              <Stat label="Total off" value={`${result.effectivePercent}%`} />
              <Stat label="After discount" value={money(result.discounted)} />
              <Stat label="Tax" value={money(result.tax)} />
            </div>
            {result.steps.length > 1 ? (
              <ol className="space-y-1.5 rounded-xl border border-border bg-background/60 p-3 text-sm">
                {result.steps.map((step, index) => (
                  <li key={index} className="flex justify-between gap-2 tabular-nums">
                    <span className="text-muted-foreground">Step {index + 1}: −{step.percent}%</span>
                    <span>−{money(step.saved)} → <b>{money(step.priceAfter)}</b></span>
                  </li>
                ))}
              </ol>
            ) : null}
            {result.steps.length > 1 ? (
              <p className="text-xs leading-relaxed text-muted-foreground">Stacked discounts multiply: each one applies to the already-reduced price, so they add up to less than their sum.</p>
            ) : null}
          </div>
        );
      }
    }
  } else if (mode === 'tax') {
    const a = parseAmount(taxAmount, 'an amount');
    const r = parseAmount(taxRate, 'the tax rate');
    if (!a.ok) output = <ErrorBox message={a.error} />;
    else if (!r.ok) output = <ErrorBox message={r.error} />;
    else {
      const result = calculateTax(a.value, r.value, direction);
      if (!result.ok) output = <ErrorBox message={result.error} />;
      else {
        summary = `Net (before tax): ${money(result.net)}\nTax ${r.value}%: ${money(result.tax)}\nGross (with tax): ${money(result.gross)}`;
        output = (
          <div className="space-y-3">
            <Hero label={direction === 'add' ? 'Price with tax' : 'Price before tax'} value={money(direction === 'add' ? result.gross : result.net)} />
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Net (before tax)" value={money(result.net)} />
              <Stat label={`Tax at ${r.value}%`} value={money(result.tax)} />
              <Stat label="Gross (with tax)" value={money(result.gross)} />
              <Stat label="Half of tax (e.g. CGST / SGST)" value={money(result.splitHalf)} />
            </div>
          </div>
        );
      }
    }
  } else {
    const s = parseAmount(salePrice, 'the sale price');
    const d = parseAmount(salePercent, 'the discount');
    if (!s.ok) output = <ErrorBox message={s.error} />;
    else if (!d.ok) output = <ErrorBox message={d.error} />;
    else {
      const result = originalFromSale(s.value, d.value);
      if (!result.ok) output = <ErrorBox message={result.error} />;
      else {
        summary = `Sale price ${money(s.value)} at ${d.value}% off\nOriginal price: ${money(result.value)}\nSaved: ${money(result.value - s.value)}`;
        output = (
          <div className="space-y-3">
            <Hero label="Original price" value={money(result.value)} />
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Sale price" value={money(s.value)} />
              <Stat label="Amount saved" value={money(result.value - s.value)} />
            </div>
          </div>
        );
      }
    }
  }

  const updateDiscount = (index: number, value: string) => setDiscounts((list) => list.map((item, i) => (i === index ? value : item)));

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy result" /><ShareButton title="Price calculation" text={summary || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <Segmented<Mode>
          ariaLabel="Calculation"
          value={mode}
          onChange={setMode}
          options={[{ value: 'discount', label: 'Discount' }, { value: 'tax', label: 'Tax / VAT / GST' }, { value: 'original', label: 'Original price' }]}
        />
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Currency" htmlFor="dt-currency" className="mb-3">
            <Select id="dt-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              {CURRENCIES.map((item) => <option key={item}>{item}</option>)}
            </Select>
          </Field>

          {mode === 'discount' ? (
            <div className="space-y-3">
              <Field label="Original price" htmlFor="dt-price"><Input id="dt-price" value={price} onChange={(event) => setPrice(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
              {discounts.map((value, index) => (
                <div key={index}>
                  <Field label={index === 0 ? 'Discount (%)' : `Extra discount ${index} (%)`} htmlFor={`dt-discount-${index}`}>
                    <div className="flex gap-2">
                      <Input id={`dt-discount-${index}`} value={value} onChange={(event) => updateDiscount(index, event.target.value)} inputMode="decimal" className="font-mono" />
                      {index > 0 ? (
                        <Button variant="outline" size="icon" aria-label={`Remove extra discount ${index}`} onClick={() => setDiscounts((list) => list.filter((_, i) => i !== index))}>
                          <X className="size-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  </Field>
                  {index === 0 ? <Chips label="Common discounts" values={QUICK_DISCOUNTS} onPick={(v) => updateDiscount(0, String(v))} /> : null}
                </div>
              ))}
              {discounts.length < MAX_DISCOUNTS ? (
                <Button variant="outline" className="w-full" onClick={() => setDiscounts((list) => [...list, '10'])}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add an extra discount
                </Button>
              ) : null}
              <Field label="Sales tax after discount (%)" htmlFor="dt-discount-tax" hint="Leave at 0 if prices already include tax.">
                <Input id="dt-discount-tax" value={discountTax} onChange={(event) => setDiscountTax(event.target.value)} inputMode="decimal" className="font-mono" />
              </Field>
            </div>
          ) : mode === 'tax' ? (
            <div className="space-y-3">
              <Segmented<TaxDirection>
                ariaLabel="Tax direction"
                value={direction}
                onChange={setDirection}
                options={[{ value: 'add', label: 'Add tax' }, { value: 'remove', label: 'Remove tax' }]}
              />
              <Field label={direction === 'add' ? 'Price before tax' : 'Price including tax'} htmlFor="dt-tax-amount">
                <Input id="dt-tax-amount" value={taxAmount} onChange={(event) => setTaxAmount(event.target.value)} inputMode="decimal" className="font-mono" />
              </Field>
              <div>
                <Field label="Tax rate (%)" htmlFor="dt-tax-rate">
                  <Input id="dt-tax-rate" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} inputMode="decimal" className="font-mono" />
                </Field>
                <Chips label="Common tax rates" values={QUICK_TAXES} onPick={(v) => setTaxRate(String(v))} />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <Field label="Sale price you paid" htmlFor="dt-sale-price"><Input id="dt-sale-price" value={salePrice} onChange={(event) => setSalePrice(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
              <div>
                <Field label="Discount (%)" htmlFor="dt-sale-percent"><Input id="dt-sale-percent" value={salePercent} onChange={(event) => setSalePercent(event.target.value)} inputMode="decimal" className="font-mono" /></Field>
                <Chips label="Common discounts" values={QUICK_DISCOUNTS} onPick={(v) => setSalePercent(String(v))} />
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result">{output}</OutputPanel>
      </div>
    </ToolShell>
  );
}
