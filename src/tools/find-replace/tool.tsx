'use client';

import { useMemo, useState } from 'react';
import meta from './meta';
import { replaceText } from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

export default function FindReplaceTool() {
  const [text, setText] = useState('');
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [regex, setRegex] = useState(false);
  const [flags, setFlags] = useState('gi');
  const debounced = useDebouncedValue(text, 120);
  const result = useMemo(() => replaceText(debounced, find, { regex, flags, replacement }), [debounced, find, regex, flags, replacement]);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={result.output} label="Copy" disabled={!result.ok} />
          <DownloadButton data={result.ok ? result.output : null} filename="replaced.txt" label="Download" />
          <ShareButton title="Replaced text" text={result.ok ? result.output : undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Text" htmlFor="find-text">
            <Textarea id="find-text" value={text} onChange={(event) => setText(event.target.value)} placeholder="Paste or type the text to edit…" rows={8} />
          </Field>
          <div className="mt-2"><PasteButton onPaste={setText} label="Paste text" /></div>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Find and replace</h2>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Find" htmlFor="find-pattern"><Input id="find-pattern" value={find} onChange={(event) => setFind(event.target.value)} placeholder="search text" className="font-mono" /></Field>
              <Field label="Replace with" htmlFor="find-replacement"><Input id="find-replacement" value={replacement} onChange={(event) => setReplacement(event.target.value)} placeholder="replacement" className="font-mono" /></Field>
            </div>
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div><p className="text-sm font-semibold">Regular expression</p><p className="text-xs text-muted-foreground">Use $1 or $&lt;name&gt; in the replacement.</p></div>
              <Switch checked={regex} onCheckedChange={setRegex} aria-label="Use regular expression" />
            </div>
            {regex ? <Field label="Flags" htmlFor="find-flags" hint="g = all, i = ignore case, m = multiline, s = dot matches newlines, u = unicode."><Input id="find-flags" value={flags} onChange={(event) => setFlags(event.target.value)} placeholder="gi" className="font-mono" /></Field> : null}
            <Button variant="ghost" onClick={() => { setFind(''); setReplacement(''); }}>Clear pattern</Button>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result" actions={result.ok ? <Badge tone={result.count > 0 ? 'success' : 'neutral'}>{result.count} replaced</Badge> : <Badge tone="danger">Invalid</Badge>}>
          {!text ? <EmptyState>Enter text, then a search phrase to replace.</EmptyState> : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          ) : (
            <pre className="max-h-[30rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap break-words">{result.output}</pre>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
