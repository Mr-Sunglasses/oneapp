'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import meta from './meta';
import { COMMON_BASES, parseInBase } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

export default function NumberBaseConverterTool() {
  const [input, setInput] = useState('');
  const [base, setBase] = useState(10);
  const deferredInput = useDeferredValue(input);
  const pending = input !== deferredInput;
  const result = useMemo(() => parseInBase(deferredInput, base), [deferredInput, base]);
  const values = useMemo(
    () => (result.ok ? COMMON_BASES.map((item) => ({ base: item, value: result.value.toString(item) })) : []),
    [result],
  );
  const copy = values.map((item) => `${item.base}: ${item.value}`).join('\n');

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={copy} label="Copy all" /><ShareButton title="Number base conversion" text={copy || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <Field label="Number" htmlFor="base-input" hint={pending ? 'Converting…' : !result.ok && input ? result.error : 'Prefixes 0x, 0b and 0o are accepted and ignored in favour of the selected base.'}>
              <Input id="base-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="255" inputMode="text" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono" />
            </Field>
            <Field label="Input base" htmlFor="base-select">
              <Select id="base-select" value={base} onChange={(event) => setBase(Number(event.target.value))}>
                {Array.from({ length: 35 }, (_, index) => index + 2).map((item) => <option key={item} value={item}>{item}</option>)}
              </Select>
            </Field>
          </div>
          <div className="mt-2"><PasteButton onPaste={setInput} label="Paste number" /></div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Converted values" actions={pending ? <Badge tone="info">Converting…</Badge> : null}>
          {!input ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Enter a number to see it in every common base.</p> : pending && !result.ok ? (
            <div role="status" className="flex min-h-36 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">Converting…</div>
          ) : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          ) : (
            <div className="space-y-2">
              {values.map((item) => (
                <div key={item.base} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-3">
                  <span className="w-16 shrink-0 text-xs font-semibold text-muted-foreground">Base {item.base}</span>
                  <code className="min-w-0 flex-1 font-mono text-sm break-all select-all">{item.value}</code>
                  <CopyButton value={item.value} iconOnly label={`Copy base ${item.base}`} variant="ghost" />
                </div>
              ))}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
