'use client';

import { useState } from 'react';
import meta from './meta';
import { DEFAULT_META, generateMetaTags, type MetaInput } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Field } from '@/components/ui/label';

export default function MetaTagGeneratorTool() {
  const [input, setInput] = useState<MetaInput>(DEFAULT_META);
  const output = generateMetaTags(input);
  const update = <K extends keyof MetaInput>(key: K, value: MetaInput[K]) => setInput((current) => ({ ...current, [key]: value }));

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={output} label="Copy tags" /><DownloadButton data={output} filename="meta-tags.html" mime="text/html" label="Download" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="space-y-3">
            <Field label="Page title" htmlFor="meta-title"><Input id="meta-title" value={input.title} onChange={(event) => update('title', event.target.value)} /></Field>
            <Field label="Description" htmlFor="meta-description"><Textarea id="meta-description" value={input.description} onChange={(event) => update('description', event.target.value)} rows={3} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Canonical URL" htmlFor="meta-url"><Input id="meta-url" value={input.url} onChange={(event) => update('url', event.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
              <Field label="Site name" htmlFor="meta-site"><Input id="meta-site" value={input.siteName} onChange={(event) => update('siteName', event.target.value)} /></Field>
              <Field label="Social image URL" htmlFor="meta-image"><Input id="meta-image" value={input.image} onChange={(event) => update('image', event.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
              <Field label="Twitter/X handle" htmlFor="meta-twitter"><Input id="meta-twitter" value={input.twitterHandle} onChange={(event) => update('twitterHandle', event.target.value)} placeholder="@handle" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
              <Field label="Open Graph type" htmlFor="meta-type"><Select id="meta-type" value={input.type} onChange={(event) => update('type', event.target.value as MetaInput['type'])}><option value="website">website</option><option value="article">article</option><option value="product">product</option></Select></Field>
              <div className="flex min-h-11 items-center justify-between gap-3 self-end rounded-xl border border-border px-3 py-2"><span className="text-sm font-semibold">Hide from search engines</span><Switch checked={input.noIndex} onCheckedChange={(v) => update('noIndex', v)} aria-label="Hide from search engines" /></div>
            </div>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Generated tags">
          <pre role="region" aria-label="Generated meta tags" tabIndex={0} className="max-h-[34rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">{output}</pre>
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
