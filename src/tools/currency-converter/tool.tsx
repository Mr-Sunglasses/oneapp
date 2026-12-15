'use client';

import { ArrowLeftRight, ArrowUpDown, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  CURRENCY_OPTIONS,
  DEFAULT_AMOUNT,
  DEFAULT_FROM,
  DEFAULT_TO,
  formatAmount,
  formatConversionRate,
  formatConversionSummary,
  normalizeCurrency,
  parseAmountInput,
  type CurrencyCode,
  type CurrencyConvertResponse,
  type CurrencyConvertSuccess,
} from './logic';
import { useShell } from '@/components/shell/ShellContext';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';

export default function CurrencyConverterTool() {
  const { config } = useShell();
  const [amountInput, setAmountInput] = useState(String(DEFAULT_AMOUNT));
  const [from, setFrom] = useState<CurrencyCode>(DEFAULT_FROM);
  const [to, setTo] = useState<CurrencyCode>(DEFAULT_TO);
  const [result, setResult] = useState<CurrencyConvertSuccess | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const parsedAmount = useMemo(() => parseAmountInput(amountInput), [amountInput]);
  const formatted = useMemo(() => (result ? formatConversionSummary(result) : ''), [result]);
  const shareTitle = result
    ? `${formatAmount(result.amount, result.from)} = ${formatAmount(result.converted, result.to)}`
    : 'Currency conversion';

  const swapCurrencies = () => {
    setFrom(to);
    setTo(from);
    setResult(null);
    setError(null);
  };

  const convert = async () => {
    const request = ++requestRef.current;
    const parsed = parseAmountInput(amountInput);
    if (!parsed.ok) {
      setLoading(false);
      setResult(null);
      setError(parsed.error);
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(`${config.basePath}/api/tools/currency-converter/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: parsed.value, from, to }),
      });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (request !== requestRef.current) return;
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'error' in payload
            ? String((payload as { error: unknown }).error)
            : '';
        if (response.status === 401) setError('Sign in to use server tools on this instance.');
        else if (response.status === 404) setError('Currency converter is disabled on this instance.');
        else if (response.status === 429) setError(message || 'Too many conversions. Wait a moment and try again.');
        else if (response.status === 413) setError('That request was too large. Try a smaller amount.');
        else if (response.status === 400 || response.status === 415) {
          setError('Check the amount and currencies, then try again.');
        } else setError(message || 'The conversion failed. Try again.');
        return;
      }
      const data = payload as CurrencyConvertResponse | null;
      if (data && data.ok === true) {
        setResult(data);
      } else if (data && data.ok === false) {
        setError(data.error || 'Exchange rates are temporarily unavailable. Try again later.');
      } else {
        setError('The server returned an unexpected response. Try again.');
      }
    } catch {
      if (request === requestRef.current) {
        setError('Could not reach the OneApp server. Server tools need a connection.');
      }
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={formatted} label="Copy result" />
          <ShareButton title={shareTitle} text={formatted || undefined} label="Share" />
          <Button variant="secondary" onClick={() => void convert()} disabled={loading}>
            {loading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowLeftRight className="size-4" aria-hidden="true" />
            )}
            Convert
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Convert</h2>
          <Field
            label="Amount"
            htmlFor="currency-amount"
            hint={
              !parsedAmount.ok && amountInput.trim()
                ? parsedAmount.error
                : 'Use a decimal amount, for example 100 or 12.50.'
            }
          >
            <Input
              id="currency-amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              placeholder={String(DEFAULT_AMOUNT)}
              enterKeyHint="go"
              aria-invalid={!parsedAmount.ok && amountInput.trim() ? true : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void convert();
              }}
            />
          </Field>

          <div className="mt-3 space-y-2">
            <Field label="From" htmlFor="currency-from">
              <Select
                id="currency-from"
                value={from}
                onChange={(event) => {
                  const next = normalizeCurrency(event.target.value);
                  if (next) setFrom(next);
                }}
              >
                {CURRENCY_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.code} — {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="flex justify-center">
              <Button
                variant="outline"
                size="icon"
                onClick={swapCurrencies}
                aria-label="Swap currencies"
                title="Swap currencies"
              >
                <ArrowUpDown className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <Field label="To" htmlFor="currency-to">
              <Select
                id="currency-to"
                value={to}
                onChange={(event) => {
                  const next = normalizeCurrency(event.target.value);
                  if (next) setTo(next);
                }}
              >
                {CURRENCY_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.code} — {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Button size="wide" className="mt-4 w-full" onClick={() => void convert()} disabled={loading}>
            {loading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowLeftRight className="size-4" aria-hidden="true" />
            )}
            {loading ? 'Converting…' : 'Convert'}
          </Button>
          <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
            Rates fetched by this server from the European Central Bank once a day and cached.
          </p>
          {!config.serverTools ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Server tools are turned off on this instance.
            </p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Result"
          actions={
            result ? (
              <Badge tone={result.stale ? 'warning' : 'info'}>
                {result.stale ? 'Cached stale rates' : 'ECB daily rates'}
              </Badge>
            ) : null
          }
        >
          {loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Fetching daily exchange rates…
            </div>
          ) : error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{error}</span>
            </div>
          ) : !result ? (
            <EmptyState>
              Enter an amount, choose the currencies, then press Convert. Rates come from the European Central Bank and
              are cached by this server.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Converted amount
                </p>
                <p className="mt-1 text-3xl font-semibold tracking-tight break-words text-foreground tabular-nums">
                  {formatAmount(result.converted, result.to)}
                </p>
                <p className="mt-2 text-sm break-words text-foreground tabular-nums">
                  {formatConversionRate(result)}
                </p>
                <p className="mt-1 text-xs break-words text-muted-foreground tabular-nums">
                  {formatAmount(result.amount, result.from)} → {formatAmount(result.converted, result.to)}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">Rate date</span>
                  <time dateTime={result.rateDate} className="font-medium text-foreground tabular-nums">
                    {result.rateDate}
                  </time>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted-foreground">Source</span>
                  <span className="font-medium text-foreground">{result.source}</span>
                </div>
              </div>

              {result.stale ? (
                <p
                  role="status"
                  className="rounded-xl border border-border bg-muted/60 p-3 text-xs leading-relaxed text-foreground"
                >
                  Using cached/stale rates from {result.rateDate}. The latest rates could not be fetched.
                </p>
              ) : null}

              <p className="text-xs leading-relaxed text-muted-foreground">
                Rates fetched by this server from the European Central Bank once a day and cached.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
