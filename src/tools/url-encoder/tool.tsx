'use client';

import { useState } from 'react';
import meta from './meta';
import { transformUrl, type UrlMode } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';

export default function UrlEncoderTool() {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<UrlMode>('encode');
  const [componentOnly, setComponentOnly] = useState(true);
  const result = transformUrl(input, mode, componentOnly);

  return (
    <ToolShell
      meta={meta}
      actions={<><CopyButton value={result.ok ? result.output : ''} label="Copy" /><ShareButton title="URL result" text={result.ok ? result.output : undefined} label="Share" /></>}
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Segmented ariaLabel="URL mode" value={mode} onChange={setMode} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }, { value: 'parse', label: 'Parse' }]} />
          {mode !== 'parse' ? (
            <div className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div><p className="text-sm font-semibold">Component only</p><p className="text-xs text-muted-foreground">Leave : / ? # &amp; unescaped when off.</p></div>
              <Switch checked={componentOnly} onCheckedChange={setComponentOnly} aria-label="Encode component only" />
            </div>
          ) : null}
          <div className="mt-3">
            <Field label={mode === 'parse' ? 'URL' : mode === 'encode' ? 'Text or URL to encode' : 'Encoded text to decode'} htmlFor="url-input">
              <Textarea id="url-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder={mode === 'parse' ? 'https://example.com/path?q=1' : 'Hello world & more'} rows={5} autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono" />
            </Field>
            <div className="mt-2"><PasteButton onPaste={setInput} label="Paste" /></div>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result">
          {!input.trim() ? <EmptyState>Encoded, decoded or parsed URL details appear here.</EmptyState> : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          ) : result.parts ? (
            <div className="space-y-2">
              {[['Protocol', result.parts.protocol], ['Host', result.parts.hostname], ['Port', result.parts.port || 'default'], ['Path', result.parts.pathname], ['Fragment', result.parts.hash || 'none'], ['Username', result.parts.username || 'none']].map(([label, value]) => (
                <div key={label} className="flex flex-col gap-0.5 rounded-xl border border-border bg-background/60 p-3 sm:flex-row sm:justify-between"><span className="text-xs text-muted-foreground">{label}</span><span className="font-mono text-sm break-all">{value}</span></div>
              ))}
              <div className="rounded-xl border border-border bg-background/60 p-3">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Query parameters ({result.parts.params.length})</p>
                {result.parts.params.length === 0 ? <p className="text-sm text-muted-foreground">None</p> : (
                  <ul className="space-y-1">{result.parts.params.map((param, index) => <li key={`${param.key}-${index}`} className="flex gap-2 font-mono text-sm break-all"><span className="text-primary">{param.key}</span><span>=</span><span>{param.value}</span></li>)}</ul>
                )}
              </div>
            </div>
          ) : (
            <pre className="max-h-[24rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm break-all whitespace-pre-wrap">{result.output}</pre>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
