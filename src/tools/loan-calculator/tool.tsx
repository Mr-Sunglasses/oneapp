'use client';

import { useEffect, useState } from 'react';
import meta from './meta';
import {
  calculateCompoundInterest,
  calculateLoan,
  COMPOUND_FREQUENCIES,
  COMPOUND_FREQUENCY_LABELS,
  formatAmount,
  formatTerm,
  FREQUENCY_LABELS,
  loanScheduleToCsv,
  parseAmountInput,
  PAYMENT_FREQUENCIES,
  type CompoundFrequency,
  type PaymentFrequency,
  type TermUnit,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';

type CalculatorMode = 'loan' | 'compound';

function parseOptionalAmount(input: string): number {
  if (!input.trim()) return 0;
  return parseAmountInput(input);
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-base font-bold break-all tabular-nums">{value}</p>
    </div>
  );
}

export default function LoanCalculatorTool() {
  const prefill = usePastedInput();
  const [mode, setMode] = useState<CalculatorMode>('loan');

  const [principal, setPrincipal] = useState('300000');
  const [rate, setRate] = useState('6');
  const [termValue, setTermValue] = useState('30');
  const [termUnit, setTermUnit] = useState<TermUnit>('years');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [extraPayment, setExtraPayment] = useState('');

  const [initialAmount, setInitialAmount] = useState('10000');
  const [monthlyContribution, setMonthlyContribution] = useState('200');
  const [compoundRate, setCompoundRate] = useState('6');
  const [compoundYears, setCompoundYears] = useState('10');
  const [compoundFrequency, setCompoundFrequency] = useState<CompoundFrequency>('monthly');

  useEffect(() => {
    if (prefill === null) return;
    const match = /-?\d[\d,]*(?:\.\d+)?/.exec(prefill);
    if (match) {
      setPrincipal(match[0]);
      setMode('loan');
    }
  }, [prefill]);

  const loanValues = {
    principal: parseAmountInput(principal),
    annualRatePercent: parseAmountInput(rate),
    termValue: parseAmountInput(termValue),
    termUnit,
    frequency,
    extraPayment: parseOptionalAmount(extraPayment),
  };
  const loanResult = calculateLoan(loanValues);

  const compoundValues = {
    principal: parseAmountInput(initialAmount),
    monthlyContribution: parseOptionalAmount(monthlyContribution),
    annualRatePercent: parseAmountInput(compoundRate),
    years: parseAmountInput(compoundYears),
    frequency: compoundFrequency,
  };
  const compoundResult = calculateCompoundInterest(compoundValues);

  let summary = '';
  if (mode === 'loan' && loanResult.ok) {
    summary = [
      'Loan summary',
      `Loan amount: ${formatAmount(loanValues.principal)}`,
      `Annual interest rate: ${loanValues.annualRatePercent}%`,
      `Term: ${termValue.trim()} ${termUnit === 'years' ? 'years' : 'months'}`,
      `Payment frequency: ${FREQUENCY_LABELS[frequency]}`,
      ...(loanValues.extraPayment > 0
        ? [`Extra payment: ${formatAmount(loanValues.extraPayment)} per payment`]
        : []),
      `Payment: ${formatAmount(loanResult.periodicPayment)} per payment`,
      `Total interest: ${formatAmount(loanResult.totalInterest)}`,
      `Total paid: ${formatAmount(loanResult.totalPaid)}`,
      `Payoff: ${formatTerm(loanResult.payoffMonths)} (${loanResult.actualPayments} payments)`,
    ].join('\n');
  } else if (mode === 'compound' && compoundResult.ok) {
    summary = [
      'Compound interest summary',
      `Initial amount: ${formatAmount(compoundValues.principal)}`,
      `Monthly contribution: ${formatAmount(compoundValues.monthlyContribution)}`,
      `Annual interest rate: ${compoundValues.annualRatePercent}%`,
      `Compounding: ${COMPOUND_FREQUENCY_LABELS[compoundFrequency]}`,
      `Term: ${formatTerm(compoundResult.months)}`,
      `Future value: ${formatAmount(compoundResult.futureValue)}`,
      `Total contributions: ${formatAmount(compoundResult.totalContributions)}`,
      `Interest earned: ${formatAmount(compoundResult.interestEarned)}`,
    ].join('\n');
  }

  const downloadData =
    mode === 'loan'
      ? loanResult.ok
        ? loanScheduleToCsv(loanResult.schedule)
        : null
      : compoundResult.ok
        ? summary
        : null;
  const downloadFilename = mode === 'loan' ? 'loan-amortization.csv' : 'compound-interest.txt';
  const downloadMime = mode === 'loan' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8';

  const earlyPayments =
    mode === 'loan' && loanResult.ok ? loanResult.scheduledPayments - loanResult.actualPayments : 0;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy summary" />
          <DownloadButton
            data={downloadData}
            filename={downloadFilename}
            mime={downloadMime}
            label={mode === 'loan' ? 'Download CSV' : 'Download'}
          />
          <ShareButton title="Loan and compound interest" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Segmented
            ariaLabel="Calculator mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'loan', label: 'Loan' },
              { value: 'compound', label: 'Compound interest' },
            ]}
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">
            {mode === 'loan' ? 'Loan details' : 'Compound interest details'}
          </h2>

          {mode === 'loan' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Loan amount" htmlFor="loan-principal">
                  <Input
                    id="loan-principal"
                    value={principal}
                    onChange={(event) => setPrincipal(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Annual interest rate (%)" htmlFor="loan-rate">
                  <Input
                    id="loan-rate"
                    value={rate}
                    onChange={(event) => setRate(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
                <Field label="Term" htmlFor="loan-term">
                  <Input
                    id="loan-term"
                    value={termValue}
                    onChange={(event) => setTermValue(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Term unit" htmlFor="loan-term-unit">
                  <Select
                    id="loan-term-unit"
                    value={termUnit}
                    onChange={(event) => setTermUnit(event.target.value as TermUnit)}
                  >
                    <option value="years">Years</option>
                    <option value="months">Months</option>
                  </Select>
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Payment frequency"
                  htmlFor="loan-frequency"
                  hint="Interest compounds monthly; biweekly and weekly payments use the equivalent rate."
                >
                  <Select
                    id="loan-frequency"
                    value={frequency}
                    onChange={(event) => setFrequency(event.target.value as PaymentFrequency)}
                  >
                    {PAYMENT_FREQUENCIES.map((item) => (
                      <option key={item} value={item}>
                        {FREQUENCY_LABELS[item]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Extra payment (optional)" htmlFor="loan-extra" hint="Added to every payment.">
                  <Input
                    id="loan-extra"
                    value={extraPayment}
                    onChange={(event) => setExtraPayment(event.target.value)}
                    placeholder="0"
                    inputMode="decimal"
                    enterKeyHint="done"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Rates of 0% are supported. Terms are capped at 50 years to keep the amortization schedule manageable.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Initial amount" htmlFor="compound-initial">
                  <Input
                    id="compound-initial"
                    value={initialAmount}
                    onChange={(event) => setInitialAmount(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Monthly contribution" htmlFor="compound-contribution">
                  <Input
                    id="compound-contribution"
                    value={monthlyContribution}
                    onChange={(event) => setMonthlyContribution(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Annual interest rate (%)" htmlFor="compound-rate">
                  <Input
                    id="compound-rate"
                    value={compoundRate}
                    onChange={(event) => setCompoundRate(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
                <Field label="Term (years)" htmlFor="compound-years">
                  <Input
                    id="compound-years"
                    value={compoundYears}
                    onChange={(event) => setCompoundYears(event.target.value)}
                    inputMode="decimal"
                    enterKeyHint="next"
                    autoComplete="off"
                    className="font-mono"
                  />
                </Field>
              </div>
              <Field
                label="Compounding"
                htmlFor="compound-frequency"
                hint="Contributions are added at the end of each month."
              >
                <Select
                  id="compound-frequency"
                  value={compoundFrequency}
                  onChange={(event) => setCompoundFrequency(event.target.value as CompoundFrequency)}
                >
                  {COMPOUND_FREQUENCIES.map((item) => (
                    <option key={item} value={item}>
                      {COMPOUND_FREQUENCY_LABELS[item]}
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Terms are capped at 100 years. Rates of 0% are supported.
              </p>
            </div>
          )}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title={mode === 'loan' ? 'Loan summary' : 'Compound interest'}>
          {mode === 'loan' ? (
            !loanResult.ok ? (
              <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
                {loanResult.error}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl bg-primary/8 p-4 text-center">
                  <p className="text-xs font-bold tracking-wider text-primary uppercase">
                    {FREQUENCY_LABELS[frequency]} payment
                  </p>
                  <p className="mt-1 font-mono text-3xl font-extrabold tracking-tight break-all tabular-nums sm:text-4xl">
                    {formatAmount(loanResult.periodicPayment)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Principal and interest per payment</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <SummaryCard label="Total interest" value={formatAmount(loanResult.totalInterest)} />
                  <SummaryCard label="Total paid" value={formatAmount(loanResult.totalPaid)} />
                  <div className="col-span-2 min-w-0 rounded-xl border border-border bg-background/60 p-3">
                    <p className="text-xs text-muted-foreground">Payoff time</p>
                    <p className="mt-1 font-mono text-base font-bold break-words tabular-nums">
                      {formatTerm(loanResult.payoffMonths)}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {loanResult.actualPayments} payment{loanResult.actualPayments === 1 ? '' : 's'}
                      {earlyPayments > 0
                        ? ` · ${earlyPayments} fewer than the ${loanResult.scheduledPayments} scheduled`
                        : ''}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                    Amortization by year
                  </h3>
                  {loanResult.yearly.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
                      No payments are needed for a zero loan amount.
                    </p>
                  ) : (
                    <div
                      role="region"
                      aria-label="Amortization schedule"
                      tabIndex={0}
                      className="overflow-x-auto rounded-xl border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      <table className="w-full min-w-[26rem] border-collapse text-sm">
                        <caption className="sr-only">Yearly amortization summary</caption>
                        <thead className="bg-muted/60 text-xs text-muted-foreground">
                          <tr>
                            <th scope="col" className="px-3 py-2 text-left font-semibold">
                              Year
                            </th>
                            <th scope="col" className="px-3 py-2 text-right font-semibold">
                              Principal
                            </th>
                            <th scope="col" className="px-3 py-2 text-right font-semibold">
                              Interest
                            </th>
                            <th scope="col" className="px-3 py-2 text-right font-semibold">
                              Balance
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {loanResult.yearly.map((year) => (
                            <tr key={year.year} className="border-t border-border">
                              <td className="px-3 py-2 font-mono tabular-nums">{year.year}</td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">
                                {formatAmount(year.principalPaid)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">
                                {formatAmount(year.interestPaid)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">
                                {formatAmount(year.endingBalance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    Yearly summary. Download the CSV for the full payment-by-payment schedule.
                  </p>
                </div>
              </div>
            )
          ) : !compoundResult.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {compoundResult.error}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Future value</p>
                <p className="mt-1 font-mono text-3xl font-extrabold tracking-tight break-all tabular-nums sm:text-4xl">
                  {formatAmount(compoundResult.futureValue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  After {formatTerm(compoundResult.months)} at {compoundValues.annualRatePercent}% compounded{' '}
                  {COMPOUND_FREQUENCY_LABELS[compoundFrequency].toLowerCase()}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <SummaryCard label="Total contributions" value={formatAmount(compoundResult.totalContributions)} />
                <SummaryCard label="Interest earned" value={formatAmount(compoundResult.interestEarned)} />
              </div>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
