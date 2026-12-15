'use client';

import { ArrowDownUp, Eraser } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { transformBase64, type Base64Variant } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';

export default function Base64TextTool() {
  const prefill = usePastedInput();
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [variant, setVariant] = useState<Base64Variant>('standard');
  const [input, setInput] = useState('');

  useEffect(() => {
    if (prefill !== null) {
      // A pasted JWT or Base64-looking string is most useful decoded straight away.
      if (/^[A-Za-z0-9+/_=-]{8,}$/.test(prefill.trim()) && !/\s/.test(prefill.trim())) setMode('decode');
      setInput(prefill);
    }
  }, [prefill]);

  const debouncedInput = useDebouncedValue(input, 100);
  const result = useMemo(() => transformBase64(debouncedInput, mode, variant), [debouncedInput, mode, variant]);
  const output = result.ok ? result.output : '';

  const swapSides = () => {
    if (!output) return;
    setInput(output);
    setMode((current) => (current === 'encode' ? 'decode' : 'encode'));
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy" />
          <DownloadButton data={output || null} filename={mode === 'encode' ? 'encoded.txt' : 'decoded.txt'} label="Download" />
          <ShareButton title="Base64 result" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Mode</h2>
          <Segmented
            ariaLabel="Base64 mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'encode', label: 'Text → Base64' },
              { value: 'decode', label: 'Base64 → Text' },
            ]}
          />
          <div className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
            <div>
              <p className="text-sm font-semibold">URL-safe alphabet</p>
              <p className="text-xs text-muted-foreground">Uses - and _ and drops padding.</p>
            </div>
            <Switch
              checked={variant === 'url'}
              onCheckedChange={(checked) => setVariant(checked ? 'url' : 'standard')}
              disabled={mode === 'decode'}
              aria-label="Use URL-safe Base64"
            />
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <Field
            label={mode === 'encode' ? 'Text to encode' : 'Base64 to decode'}
            htmlFor="base64-input"
            hint={
              mode === 'encode'
                ? 'Any UTF-8 text, including emoji and line breaks.'
                : 'Standard and URL-safe Base64 are both accepted. Whitespace is ignored.'
            }
          >
            <Textarea
              id="base64-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={mode === 'encode' ? 'Type or paste text…' : 'Paste Base64 here…'}
              rows={7}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-h-40 font-mono text-base"
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            <PasteButton onPaste={(value) => setInput(value)} label="Paste" />
            <Button variant="outline" onClick={swapSides} disabled={!output}>
              <ArrowDownUp className="size-4" aria-hidden="true" />
              Use output as input
            </Button>
            <Button variant="ghost" onClick={() => setInput('')} disabled={!input}>
              <Eraser className="size-4" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={mode === 'encode' ? 'Base64 output' : 'Decoded text'}
          actions={output ? <CopyButton value={output} iconOnly label="Copy output" variant="ghost" /> : null}
        >
          {!input ? (
            <EmptyState>{mode === 'encode' ? 'Encoded Base64 appears here.' : 'Decoded text appears here.'}</EmptyState>
          ) : result.ok ? (
            <pre className="max-h-[28rem] min-w-0 overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-sm leading-relaxed break-all whitespace-pre-wrap text-foreground">
              {result.output || ' '}
            </pre>
          ) : (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {result.error}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
