'use client';

import { Calculator, Eraser, History, Loader2, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  CALCULATOR_EXAMPLES,
  evaluateExpression,
  insertAtSelection,
  MAX_EXPRESSION_LENGTH,
  type Evaluation,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type HistoryEntry = { expression: string; formatted: string; value: number };

type KeypadKey = { label: string; token: string; action?: 'backspace' | 'clear' };

const KEYPAD_ROWS: KeypadKey[][] = [
  [
    { label: 'sin(', token: 'sin(' },
    { label: 'cos(', token: 'cos(' },
    { label: 'tan(', token: 'tan(' },
    { label: '√(', token: 'sqrt(' },
    { label: 'ln(', token: 'log(' },
  ],
  [
    { label: '7', token: '7' },
    { label: '8', token: '8' },
    { label: '9', token: '9' },
    { label: '÷', token: '÷' },
    { label: '⌫', token: '', action: 'backspace' },
  ],
  [
    { label: '4', token: '4' },
    { label: '5', token: '5' },
    { label: '6', token: '6' },
    { label: '×', token: '×' },
    { label: '(', token: '(' },
  ],
  [
    { label: '1', token: '1' },
    { label: '2', token: '2' },
    { label: '3', token: '3' },
    { label: '−', token: '−' },
    { label: ')', token: ')' },
  ],
  [
    { label: '0', token: '0' },
    { label: '.', token: '.' },
    { label: 'π', token: 'π' },
    { label: '+', token: '+' },
    { label: '^', token: '^' },
  ],
  [
    { label: 'ans', token: 'ans' },
    { label: 'log₁₀(', token: 'log10(' },
    { label: 'e', token: 'e' },
    { label: '!', token: '!' },
    { label: 'C', token: '', action: 'clear' },
  ],
];

const HISTORY_LIMIT = 12;

export default function ScientificCalculatorTool() {
  const prefill = usePastedInput();
  const inputRef = useRef<HTMLInputElement>(null);
  const lastAnswerRef = useRef<number | undefined>(undefined);
  const requestRef = useRef(0);
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    if (prefill !== null) setExpression(prefill);
  }, [prefill]);

  const evaluate = async (raw: string) => {
    const requestId = ++requestRef.current;
    setBusy(true);
    const outcome = await evaluateExpression(raw, lastAnswerRef.current);
    if (requestId !== requestRef.current) return;
    setBusy(false);
    setResult(outcome);
    if (outcome.ok) {
      lastAnswerRef.current = outcome.value;
      setHistory((current) => [
        { expression: outcome.expression, formatted: outcome.formatted, value: outcome.value },
        ...current.filter((entry) => entry.expression !== outcome.expression),
      ].slice(0, HISTORY_LIMIT));
    }
  };

  const setCaret = (caret: number) => {
    requestAnimationFrame(() => inputRef.current?.setSelectionRange(caret, caret));
  };

  const insert = (token: string) => {
    const node = inputRef.current;
    const next = insertAtSelection(
      expression,
      token,
      node?.selectionStart ?? expression.length,
      node?.selectionEnd ?? expression.length,
    );
    setExpression(next.value);
    setCaret(next.caret);
  };

  const backspace = () => {
    const node = inputRef.current;
    const start = node?.selectionStart ?? expression.length;
    const end = node?.selectionEnd ?? expression.length;
    if (start !== end) {
      setExpression(`${expression.slice(0, start)}${expression.slice(end)}`);
      setCaret(start);
      return;
    }
    if (start === 0) return;
    // Remove a surrogate pair safely, e.g. an emoji pasted into the input.
    const before = Array.from(expression.slice(0, start));
    before.pop();
    const next = before.join('') + expression.slice(end);
    setExpression(next);
    setCaret(next.length);
  };

  const clear = () => {
    setExpression('');
    setResult(null);
  };

  const reuse = (entry: HistoryEntry) => {
    requestRef.current += 1;
    setBusy(false);
    setExpression(entry.expression);
    setResult({ ok: true, expression: entry.expression, value: entry.value, formatted: entry.formatted });
    lastAnswerRef.current = entry.value;
  };

  const copyValue = result?.ok ? result.formatted : '';
  const shareText = result?.ok ? `${result.expression} = ${result.formatted}` : undefined;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={copyValue} label="Copy result" />
          <ShareButton title="Calculator result" text={shareText} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field
            label="Expression"
            htmlFor="scientific-expression"
            hint="Angles use radians. log(x) is natural log; use log10(x) for base 10. ans reuses the previous result."
          >
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                id="scientific-expression"
                value={expression}
                onChange={(event) => setExpression(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    if (!busy) void evaluate(expression);
                  }
                }}
                placeholder="e.g. sin(pi/2) + sqrt(2)"
                inputMode="text"
                enterKeyHint="go"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={MAX_EXPRESSION_LENGTH}
                className="font-mono text-base"
                aria-invalid={result?.ok === false ? true : undefined}
              />
              <Button
                variant="outline"
                size="icon"
                onClick={clear}
                disabled={!expression}
                aria-label="Clear expression"
                title="Clear expression"
                className="shrink-0"
              >
                <Eraser className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </Field>

          <Button
            size="wide"
            className="mt-3 w-full"
            onClick={() => void evaluate(expression)}
            disabled={busy || !expression.trim()}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Calculator className="size-4" aria-hidden="true" />
            )}
            {busy ? 'Evaluating…' : 'Evaluate'}
          </Button>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {CALCULATOR_EXAMPLES.map((example) => (
              <Button
                key={example}
                variant="ghost"
                className="min-h-11 px-2 font-mono text-xs"
                onClick={() => {
                  setExpression(example);
                  void evaluate(example);
                }}
              >
                <Sparkles className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {example}
              </Button>
            ))}
          </div>

          <div className="mt-4 border-t border-border pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Keypad</h2>
              <Badge tone="neutral">RAD</Badge>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {KEYPAD_ROWS.flat().map((key, index) => {
                const digit = /^[0-9.]$/.test(key.label);
                return (
                  <Button
                    key={`${key.label}-${index}`}
                    variant={digit ? 'outline' : 'secondary'}
                    className={cn('h-11 w-full px-0 font-mono', digit ? 'text-base' : 'text-xs')}
                    onClick={() => {
                      if (key.action === 'backspace') backspace();
                      else if (key.action === 'clear') clear();
                      else insert(key.token);
                    }}
                    aria-label={
                      key.action === 'backspace'
                        ? 'Backspace'
                        : key.action === 'clear'
                          ? 'Clear expression'
                          : key.label === '√('
                            ? 'Square root'
                            : key.label === 'log₁₀('
                              ? 'log10 (logarithm base 10)'
                              : undefined
                    }
                    title={key.action === 'backspace' ? 'Backspace' : key.action === 'clear' ? 'Clear' : undefined}
                  >
                    {key.label}
                  </Button>
                );
              })}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Tap digits and functions to build an expression, then press Evaluate.
            </p>
          </div>
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <OutputPanel
          title="Result"
          actions={
            <CopyButton value={copyValue} iconOnly label="Copy result" variant="ghost" />
          }
        >
          {!result ? (
            <EmptyState>
              Type an expression or tap the keypad, then press Evaluate. Try <span className="font-mono">sin(pi/2)</span>.
            </EmptyState>
          ) : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm break-words text-destructive">
              {result.error}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl bg-primary/8 p-4">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Result</p>
                <p aria-live="polite" className="mt-1 font-mono text-3xl leading-tight font-extrabold break-all text-foreground tabular-nums sm:text-4xl">
                  {result.formatted}
                </p>
                <p className="mt-2 font-mono text-xs leading-relaxed break-all text-muted-foreground">{result.expression}</p>
              </div>
              <p className="text-xs text-muted-foreground">Rounded to 12 significant digits.</p>
            </div>
          )}
        </OutputPanel>

        <section className="min-w-0 rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold tracking-wide text-muted-foreground uppercase">
              <History className="size-4" aria-hidden="true" />
              History
            </h2>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setHistory([])}
              disabled={history.length === 0}
              aria-label="Clear history"
              title="Clear history"
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
          {history.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
              Evaluated expressions appear here. Tap one to reuse it.
            </p>
          ) : (
            <ul className="-mx-1 divide-y divide-border">
              {history.map((entry) => (
                <li key={`${entry.expression}-${entry.value}`}>
                  <button
                    type="button"
                    onClick={() => reuse(entry)}
                    className="flex min-h-11 w-full cursor-pointer flex-col items-start gap-0.5 rounded-lg px-1 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    title="Reuse this expression"
                  >
                    <span className="w-full font-mono text-xs break-all text-muted-foreground">{entry.expression}</span>
                    <span className="font-mono text-sm font-semibold break-all text-foreground tabular-nums">= {entry.formatted}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {history.length > 0 ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
              Tap an entry to load it back into the expression field.
            </div>
          ) : null}
        </section>
      </div>
    </ToolShell>
  );
}
