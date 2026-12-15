'use client';

import { useState } from 'react';
import meta from './meta';
import { cleanHiddenCharacters, hiddenCharacterSummary, inspectCharacters, MAX_DISPLAYED_CHARACTERS } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export default function HiddenCharacterInspectorTool() {
  const [text, setText] = useState('');
  const rows = inspectCharacters(text);
  const displayedRows = rows.slice(0, MAX_DISPLAYED_CHARACTERS);
  const truncatedRows = rows.length > displayedRows.length;
  const summary = hiddenCharacterSummary(text);
  const cleaned = cleanHiddenCharacters(text);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={cleaned} label="Copy cleaned" />
          <CopyButton value={text} label="Copy original" variant="secondary" />
          <ShareButton title="Hidden character report" text={rows.filter((row) => row.invisible).map((row) => `${row.index + 1}: ${row.hex} ${row.name}`).join('\n') || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Text to inspect" htmlFor="hidden-input" hint="Invisible characters are highlighted. Every character is listed on the right with its code point.">
            <Textarea id="hidden-input" value={text} onChange={(event) => setText(event.target.value)} placeholder="Paste text that looks right but behaves oddly…" rows={12} className="font-mono" />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2"><PasteButton onPaste={setText} label="Paste text" /><CopyButton value={cleaned} label="Copy cleaned" /></div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel
          title="Characters"
          actions={text ? <><Badge>{summary.total} chars</Badge><Badge tone={summary.suspicious ? 'warning' : 'success'}>{summary.suspicious} hidden</Badge></> : null}
        >
          {!text ? <EmptyState>Paste text to reveal hidden characters.</EmptyState> : (
            <>
              {truncatedRows ? (
                <p role="status" className="mb-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                  Showing the first {MAX_DISPLAYED_CHARACTERS.toLocaleString('en-US')} of {rows.length.toLocaleString('en-US')} characters. The summary counts and cleanup still cover the full text.
                </p>
              ) : null}
              <div className="max-h-[32rem] overflow-auto rounded-xl border border-border">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="sticky top-0 bg-muted">
                    <tr><th className="px-2 py-2 font-semibold">#</th><th className="px-2 py-2 font-semibold">Code</th><th className="px-2 py-2 font-semibold">Char</th><th className="px-2 py-2 font-semibold">Name</th></tr>
                  </thead>
                  <tbody>
                    {displayedRows.map((row) => (
                      <tr key={row.index} className={cn('border-t border-border', row.suspicious && 'bg-amber-500/10')}>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground tabular-nums">{row.index + 1}</td>
                        <td className="px-2 py-1.5 font-mono text-xs">{row.hex}</td>
                        <td className="px-2 py-1.5"><span className="inline-flex min-w-8 justify-center rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{row.invisible ? '·' : row.char}</span></td>
                        <td className="px-2 py-1.5 text-xs">{row.name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
