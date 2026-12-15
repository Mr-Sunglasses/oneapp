'use client';

import { RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import meta from './meta';
import { DEFAULT_LOREM_OPTIONS, generateLorem, loremWordCount } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';

function RangeField({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className="flex items-center justify-between text-sm font-semibold">
        <span>{label}</span><span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{value}</span>
      </label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]" />
    </div>
  );
}

export default function LoremIpsumTool() {
  const [options, setOptions] = useState(DEFAULT_LOREM_OPTIONS);
  const [seed, setSeed] = useState(42);
  const output = useMemo(() => generateLorem({ ...options, seed }), [options, seed]);
  const update = <K extends keyof typeof options>(key: K, value: (typeof options)[K]) => setOptions((current) => ({ ...current, [key]: value }));

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy" />
          <Button variant="secondary" onClick={() => setSeed((value) => value + 1)}><RefreshCw className="size-4" aria-hidden="true" /> Regenerate</Button>
          <DownloadButton data={output} filename="lorem.txt" label="Download" />
          <ShareButton title="Lorem ipsum" text={output} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-4">
            <RangeField id="lorem-paragraphs" label="Paragraphs" value={options.paragraphs} min={1} max={10} onChange={(v) => update('paragraphs', v)} />
            <RangeField id="lorem-sentences" label="Sentences per paragraph" value={options.sentencesPerParagraph} min={1} max={10} onChange={(v) => update('sentencesPerParagraph', v)} />
            <RangeField id="lorem-words" label="Words per sentence" value={options.wordsPerSentence} min={4} max={30} onChange={(v) => update('wordsPerSentence', v)} />
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div><p className="text-sm font-semibold">Start with “Lorem ipsum”</p><p className="text-xs text-muted-foreground">The traditional opening.</p></div>
              <Switch checked={options.startWithLorem} onCheckedChange={(v) => update('startWithLorem', v)} aria-label="Start with Lorem ipsum" />
            </div>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Generated text" actions={<Badge>{loremWordCount(output)} words</Badge>}>
          <pre role="region" aria-label="Generated placeholder text" tabIndex={0} className="max-h-[34rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 text-[15px] leading-7 whitespace-pre-wrap text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">{output}</pre>
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
