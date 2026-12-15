'use client';

import { useState } from 'react';
import meta from './meta';
import { transformEntities } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';

export default function HtmlEntitiesTool() {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('');
  const output = transformEntities(input, mode);

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={output} label="Copy" /><DownloadButton data={output || null} filename="entities.txt" label="Download" /><ShareButton title="HTML entities" text={output || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Segmented ariaLabel="HTML entity mode" value={mode} onChange={setMode} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }]} />
          <div className="mt-3">
            <Field label={mode === 'encode' ? 'Text to encode' : 'Entities to decode'} htmlFor="entities-input">
              <Textarea id="entities-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder={mode === 'encode' ? '<p>Hello & goodbye</p>' : '&lt;p&gt;Hello &amp; goodbye&lt;/p&gt;'} rows={9} className="font-mono" />
            </Field>
            <div className="mt-2"><PasteButton onPaste={setInput} label="Paste" /></div>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Result" actions={output ? <CopyButton value={output} iconOnly label="Copy output" variant="ghost" /> : null}>
          {output ? <pre className="max-h-[30rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">{output}</pre> : <EmptyState>Escaped or decoded HTML appears here.</EmptyState>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
