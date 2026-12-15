'use client';

import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { previewDocument, renderMarkdown } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';

const SAMPLE = '# OneApp\n\nWrite **Markdown** here and see the safe preview.\n\n- Works on phones\n- GFM tables and code\n- Sandboxed preview\n\n> Nothing leaves your device.';

export default function MarkdownEditorTool() {
  const [source, setSource] = useState(SAMPLE);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const rendered = useMemo(() => (hydrated ? renderMarkdown(source) : { html: '', safe: false }), [hydrated, source]);
  const documentHtml = useMemo(() => previewDocument(rendered.html), [rendered.html]);

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={source} label="Copy Markdown" /><DownloadButton data={rendered.html} filename="document.html" mime="text/html" label="Export HTML" /><PasteButton onPaste={setSource} label="Paste" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Markdown" htmlFor="markdown-input"><Textarea id="markdown-input" value={source} onChange={(event) => setSource(event.target.value)} rows={20} className="min-h-[26rem] font-mono text-sm" spellCheck={false} /></Field>
          <div className="mt-2 flex flex-wrap gap-2"><button type="button" onClick={() => setSource(SAMPLE)} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-primary hover:bg-primary/8">Load sample</button><button type="button" onClick={() => setSource('')} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-muted">Clear</button></div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Preview">
          {hydrated ? (
            <>
              <iframe title="Markdown preview" sandbox="" srcDoc={documentHtml} className="h-[32rem] w-full rounded-xl border border-border bg-white" />
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">HTML is sanitised with DOMPurify and rendered in a sandboxed iframe with scripts disabled.</p>
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">The safe preview will appear once the editor loads.</p>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
