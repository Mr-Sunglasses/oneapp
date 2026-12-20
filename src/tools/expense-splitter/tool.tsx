'use client';

import { ArrowRight, Plus, RotateCcw, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  MAX_EXPENSES,
  MAX_PEOPLE,
  STORAGE_KEY,
  formatCents,
  sanitizeState,
  settle,
  summaryText,
  toSettleInput,
  type StoredExpense,
  type StoredPerson,
  type StoredState,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CHF', 'SGD', 'AED', 'BRL', 'ZAR'];

const DEFAULT_STATE: StoredState = {
  version: 1,
  currency: 'USD',
  people: [{ id: 1, name: 'Ana' }, { id: 2, name: 'Ben' }, { id: 3, name: 'Chen' }],
  expenses: [
    { id: 1, description: 'Groceries', amount: '90', paidBy: 1, splitAmong: [] },
    { id: 2, description: 'Taxi', amount: '30', paidBy: 2, splitAmong: [] },
  ],
};

function nextIdFor(items: Array<{ id: number }>): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export default function ExpenseSplitterTool() {
  const [state, setState] = useState<StoredState>(DEFAULT_STATE);
  const [newPerson, setNewPerson] = useState('');
  const [storageError, setStorageError] = useState(false);
  const hydratedRef = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? sanitizeState(JSON.parse(raw)) : null;
      if (saved) setState(saved);
    } catch {
      setStorageError(true);
    }
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [state]);

  const { people, expenses, currency } = state;
  const names = people.map((p) => p.name.trim() || `Person ${p.id}`);
  const { expenses: settleInput, invalid } = toSettleInput(state);
  const result = settle(people.length, settleInput);
  const summary = result.ok ? summaryText(names, result, currency) : '';
  const money = (cents: number) => formatCents(cents, currency);

  const patch = (next: Partial<StoredState>) => setState((current) => ({ ...current, ...next }));
  const updatePerson = (id: number, name: string) => patch({ people: people.map((p) => (p.id === id ? { ...p, name } : p)) });
  const updateExpense = (id: number, change: Partial<StoredExpense>) => patch({ expenses: expenses.map((e) => (e.id === id ? { ...e, ...change } : e)) });

  const addPerson = () => {
    if (people.length >= MAX_PEOPLE) return;
    const person: StoredPerson = { id: nextIdFor(people), name: newPerson.trim().slice(0, 60) || `Person ${people.length + 1}` };
    // Existing "everyone" expenses (empty split) automatically include the newcomer; explicit splits do not.
    patch({ people: [...people, person] });
    setNewPerson('');
  };

  const removePerson = (id: number) => {
    patch({
      people: people.filter((p) => p.id !== id),
      expenses: expenses.map((e) => ({ ...e, splitAmong: e.splitAmong.filter((pid) => pid !== id) })),
    });
  };

  const addExpense = () => {
    if (expenses.length >= MAX_EXPENSES || people.length === 0) return;
    patch({ expenses: [...expenses, { id: nextIdFor(expenses), description: '', amount: '', paidBy: people[0]!.id, splitAmong: [] }] });
  };

  const toggleSplit = (expense: StoredExpense, personId: number) => {
    const current = expense.splitAmong.length > 0 ? expense.splitAmong : people.map((p) => p.id);
    const next = current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId];
    // Everyone selected is stored as "everyone" so new people join automatically.
    updateExpense(expense.id, { splitAmong: next.length === people.length ? [] : next });
  };

  const startOver = () => {
    if (!window.confirm('Clear all people and expenses on this device?')) return;
    setState({ version: 1, currency, people: [{ id: 1, name: '' }, { id: 2, name: '' }], expenses: [] });
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy summary" />
          <ShareButton title="Settle up" text={summary || undefined} label="Share" />
          <Button variant="outline" onClick={startOver}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Start over
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section aria-label="People" className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">People</h2>
            <Select aria-label="Currency" value={currency} onChange={(event) => patch({ currency: event.target.value })} className="w-28">
              {CURRENCIES.map((item) => <option key={item}>{item}</option>)}
            </Select>
          </div>
          <ul className="space-y-2">
            {people.map((person, index) => {
              const hasPaid = expenses.some((e) => e.paidBy === person.id);
              return (
                <li key={person.id} className="flex items-center gap-2">
                  <Input aria-label={`Person ${index + 1} name`} value={person.name} placeholder={`Person ${index + 1}`} onChange={(event) => updatePerson(person.id, event.target.value.slice(0, 60))} />
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={hasPaid || people.length <= 2}
                    title={hasPaid ? 'Remove their expenses first' : people.length <= 2 ? 'A group needs at least two people' : undefined}
                    aria-label={`Remove ${names[index]}`}
                    onClick={() => removePerson(person.id)}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
          {people.length < MAX_PEOPLE ? (
            <form className="mt-2 flex gap-2" onSubmit={(event) => { event.preventDefault(); addPerson(); }}>
              <Input aria-label="New person name" value={newPerson} onChange={(event) => setNewPerson(event.target.value)} placeholder="Add a person…" />
              <Button type="submit" variant="secondary">
                <UserPlus className="size-4" aria-hidden="true" />
                Add
              </Button>
            </form>
          ) : null}
        </section>

        <section aria-label="Expenses" className="space-y-3">
          {expenses.map((expense, index) => {
            const everyone = expense.splitAmong.length === 0;
            const isInvalid = invalid.includes(expense.id) && expense.amount.trim() !== '';
            return (
              <div key={expense.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <Input aria-label={`Expense ${index + 1} description`} value={expense.description} placeholder={`Expense ${index + 1}`} onChange={(event) => updateExpense(expense.id, { description: event.target.value.slice(0, 120) })} className="font-semibold" />
                  <Button variant="outline" size="icon" aria-label={`Delete expense ${index + 1}`} onClick={() => patch({ expenses: expenses.filter((e) => e.id !== expense.id) })}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Field label="Amount" htmlFor={`ex-amount-${expense.id}`} hint={isInvalid ? 'Use a number with up to 2 decimals.' : undefined}>
                    <Input id={`ex-amount-${expense.id}`} value={expense.amount} onChange={(event) => updateExpense(expense.id, { amount: event.target.value.slice(0, 20) })} inputMode="decimal" placeholder="0.00" className={cn('font-mono', isInvalid && 'border-destructive')} aria-invalid={isInvalid || undefined} />
                  </Field>
                  <Field label="Paid by" htmlFor={`ex-payer-${expense.id}`}>
                    <Select id={`ex-payer-${expense.id}`} value={String(expense.paidBy)} onChange={(event) => updateExpense(expense.id, { paidBy: Number(event.target.value) })}>
                      {people.map((p, i) => <option key={p.id} value={p.id}>{names[i]}</option>)}
                    </Select>
                  </Field>
                </div>
                <fieldset className="mt-3">
                  <legend className="mb-1.5 text-sm font-semibold">Split between {everyone ? <span className="font-normal text-muted-foreground">(everyone)</span> : null}</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {people.map((p, i) => {
                      const included = everyone || expense.splitAmong.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={included}
                          onClick={() => toggleSplit(expense, p.id)}
                          className={cn('min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold', included ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground line-through')}
                        >
                          {names[i]}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            );
          })}
          {expenses.length < MAX_EXPENSES ? (
            <Button variant="outline" className="w-full" onClick={addExpense}>
              <Plus className="size-4" aria-hidden="true" />
              Add expense
            </Button>
          ) : null}
          <p className="text-xs leading-relaxed text-muted-foreground">
            {storageError ? 'Could not save on this device (storage may be full or disabled). Your entries last until you close the page.' : 'Saved on this device only. Nothing is uploaded.'}
          </p>
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <OutputPanel title="Settle up">
          {!result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-primary/8 p-4 text-center">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Total spent</p>
                <p className="mt-1 text-3xl font-extrabold tabular-nums">{money(result.totalCents)}</p>
              </div>
              {result.transfers.length === 0 ? (
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 text-center text-sm font-semibold">Everyone is settled up.</p>
              ) : (
                <ul className="space-y-2">
                  {result.transfers.map((t, i) => (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3">
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                        <span className="truncate">{names[t.from]}</span>
                        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-label="pays" />
                        <span className="truncate">{names[t.to]}</span>
                      </span>
                      <span className="text-lg font-bold tabular-nums">{money(t.amountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {invalid.length > 0 ? <p className="text-xs text-destructive">{invalid.length} expense{invalid.length === 1 ? ' has' : 's have'} an unreadable amount and {invalid.length === 1 ? 'is' : 'are'} left out.</p> : null}
            </div>
          )}
        </OutputPanel>
        {result.ok ? (
          <OutputPanel title="Balances">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 font-medium">Person</th>
                  <th className="py-1 text-right font-medium">Paid</th>
                  <th className="py-1 text-right font-medium">Share</th>
                  <th className="py-1 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody>
                {result.balances.map((b) => (
                  <tr key={b.person} className="border-t border-border">
                    <td className="max-w-28 truncate py-2 font-semibold">{names[b.person]}</td>
                    <td className="py-2 text-right">{money(b.paidCents)}</td>
                    <td className="py-2 text-right">{money(b.shareCents)}</td>
                    <td className={cn('py-2 text-right font-bold', b.netCents > 0 && 'text-emerald-700 dark:text-emerald-300', b.netCents < 0 && 'text-destructive')}>
                      {b.netCents > 0 ? '+' : ''}{money(b.netCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted-foreground">Positive means they are owed money; negative means they owe.</p>
          </OutputPanel>
        ) : null}
      </div>
    </ToolShell>
  );
}
