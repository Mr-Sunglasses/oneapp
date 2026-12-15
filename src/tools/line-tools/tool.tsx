'use client';

import { useMemo, useState } from 'react';
import meta from './meta';
import { applyLineTools, DEFAULT_LINE_OPTIONS, validateLineToolsInput, type LineToolsOptions } from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { TEXT_DEBOUNCE_MS } from '@/lib/input-caps';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Field } from '@/components/ui/label';

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
      <span className="text-sm font-semibold">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

export default function LineToolsTool() {
  const [text, setText] = useState('');
  const [options, setOptions] = useState<LineToolsOptions>(DEFAULT_LINE_OPTIONS);
  const debouncedText = useDebouncedValue(text, TEXT_DEBOUNCE_MS);
  const updating = text !== debouncedText;
  const validation = useMemo(() => validateLineToolsInput(debouncedText), [debouncedText]);
  const output = useMemo(
    () => (validation.ok ? applyLineTools(debouncedText, options) : ''),
    [validation.ok, debouncedText, options],
  );
  const update = <K extends keyof LineToolsOptions>(key: K, value: LineToolsOptions[K]) => setOptions((current) => ({ ...current, [key]: value }));

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy" />
          <DownloadButton data={output || null} filename="lines.txt" label="Download" />
          <ShareButton title="Processed lines" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Lines" htmlFor="lines-input">
            <Textarea id="lines-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="One item per line…" rows={10} className="font-mono" />
          </Field>
          <div className="mt-2"><PasteButton onPaste={setText} label="Paste lines" /></div>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-3">
            <Field label="Sort" htmlFor="lines-sort">
              <Select id="lines-sort" value={options.sort} onChange={(event) => update('sort', event.target.value as LineToolsOptions['sort'])}>
                <option value="none">No sorting</option>
                <option value="asc">A → Z</option>
                <option value="desc">Z → A</option>
              </Select>
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Toggle label="Remove duplicates" checked={options.dedupe} onChange={(v) => update('dedupe', v)} />
              <Toggle label="Trim spaces" checked={options.trim} onChange={(v) => update('trim', v)} />
              <Toggle label="Remove empty lines" checked={options.removeEmpty} onChange={(v) => update('removeEmpty', v)} />
              <Toggle label="Reverse order" checked={options.reverse} onChange={(v) => update('reverse', v)} />
              <Toggle label="Number lines" checked={options.number} onChange={(v) => update('number', v)} />
              <Toggle label="Ignore case" checked={options.caseInsensitive} onChange={(v) => update('caseInsensitive', v)} />
            </div>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result" actions={updating ? <Badge tone="info">Updating…</Badge> : null}>
          {!validation.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {validation.error}
            </div>
          ) : output ? (
            <pre className="max-h-[32rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm leading-relaxed whitespace-pre">{output}</pre>
          ) : (
            <EmptyState>Processed lines appear here.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
