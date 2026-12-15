'use client';

import { useState } from 'react';
import meta from './meta';
import { DEFAULT_SLUG_OPTIONS, toSlug, type SlugOptions } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Field } from '@/components/ui/label';

export default function SlugGeneratorTool() {
  const [text, setText] = useState('');
  const [options, setOptions] = useState<SlugOptions>(DEFAULT_SLUG_OPTIONS);
  const slug = toSlug(text, options);
  const update = <K extends keyof SlugOptions>(key: K, value: SlugOptions[K]) => setOptions((current) => ({ ...current, [key]: value }));

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={slug} label="Copy slug" />
          <DownloadButton data={slug || null} filename="slug.txt" label="Download" />
          <ShareButton title="Generated slug" text={slug || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Title or text" htmlFor="slug-input">
            <Textarea id="slug-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="My great blog post title" rows={5} />
          </Field>
          <div className="mt-2"><PasteButton onPaste={setText} label="Paste title" /></div>
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Separator" htmlFor="slug-separator">
                <Select id="slug-separator" value={options.separator} onChange={(event) => update('separator', event.target.value as SlugOptions['separator'])}>
                  <option value="-">Hyphen (my-post)</option>
                  <option value="_">Underscore (my_post)</option>
                </Select>
              </Field>
              <Field label="Maximum length" htmlFor="slug-length">
                <Select id="slug-length" value={options.maxLength} onChange={(event) => update('maxLength', Number(event.target.value))}>
                  {[40, 60, 80, 100, 120, 200].map((length) => <option key={length} value={length}>{length} characters</option>)}
                </Select>
              </Field>
            </div>
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div><p className="text-sm font-semibold">Lowercase</p><p className="text-xs text-muted-foreground">URLs are conventionally lowercase.</p></div>
              <Switch checked={options.lowercase} onCheckedChange={(v) => update('lowercase', v)} aria-label="Lowercase slug" />
            </div>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Slug" actions={slug ? <CopyButton value={slug} iconOnly label="Copy slug" variant="ghost" /> : null}>
          {slug ? (
            <div className="rounded-xl border border-border bg-background/60 p-4">
              <code className="block font-mono text-lg leading-relaxed break-all text-foreground select-all">/{slug}</code>
              <p className="mt-2 text-xs text-muted-foreground">{slug.length} characters</p>
            </div>
          ) : <EmptyState>Type a title to generate a URL slug.</EmptyState>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
