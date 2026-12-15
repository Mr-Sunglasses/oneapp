'use client';

import { Eraser } from 'lucide-react';
import { useMemo, useState } from 'react';
import meta from './meta';
import { CASE_STYLE_LABELS, CASE_STYLES, convertCase, validateCaseConverterInput, type CaseStyle } from './logic';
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
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

export default function CaseConverterTool() {
  const [text, setText] = useState('');
  const [style, setStyle] = useState<CaseStyle>('camel');
  const debouncedText = useDebouncedValue(text, TEXT_DEBOUNCE_MS);
  const updating = text !== debouncedText;
  const validation = useMemo(() => validateCaseConverterInput(debouncedText), [debouncedText]);
  const output = useMemo(
    () => (validation.ok ? convertCase(debouncedText, style) : ''),
    [validation.ok, debouncedText, style],
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy" />
          <DownloadButton data={output || null} filename="converted.txt" label="Download" />
          <ShareButton title="Converted text" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Your text" htmlFor="case-input">
            <Textarea id="case-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="Paste or type text…" rows={9} />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            <PasteButton onPaste={setText} label="Paste text" />
            <Button variant="ghost" onClick={() => setText('')} disabled={!text}>
              <Eraser className="size-4" aria-hidden="true" /> Clear
            </Button>
          </div>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Target style" htmlFor="case-style">
            <Select id="case-style" value={style} onChange={(event) => setStyle(event.target.value as CaseStyle)}>
              {CASE_STYLES.map((item) => (
                <option key={item} value={item}>{CASE_STYLE_LABELS[item]}</option>
              ))}
            </Select>
          </Field>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel
          title="Converted text"
          actions={
            <>
              {updating ? <Badge tone="info">Converting…</Badge> : null}
              {output ? <CopyButton value={output} iconOnly label="Copy output" variant="ghost" /> : null}
            </>
          }
        >
          {!validation.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {validation.error}
            </div>
          ) : output ? (
            <pre className="max-h-[30rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">{output}</pre>
          ) : (
            <EmptyState>Converted text appears here as you type.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
