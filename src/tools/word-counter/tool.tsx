'use client';

import { Eraser } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { analyzeText, formatDuration, formatStats, validateWordCounterInput } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { TEXT_DEBOUNCE_MS } from '@/lib/input-caps';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { PasteButton } from '@/components/tool/PasteButton';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

const STAT_CARDS: Array<{ key: keyof ReturnType<typeof analyzeText>; label: string; hint: string }> = [
  { key: 'characters', label: 'Characters', hint: 'Including spaces' },
  { key: 'charactersNoSpaces', label: 'No spaces', hint: 'Characters only' },
  { key: 'sentences', label: 'Sentences', hint: 'By punctuation' },
  { key: 'paragraphs', label: 'Paragraphs', hint: 'Blank-line separated' },
  { key: 'lines', label: 'Lines', hint: 'Line breaks' },
];

export default function WordCounterTool() {
  const prefill = usePastedInput();
  const [text, setText] = useState('');

  useEffect(() => {
    if (prefill !== null) setText(prefill);
  }, [prefill]);

  const debouncedText = useDebouncedValue(text, TEXT_DEBOUNCE_MS);
  const updating = text !== debouncedText;
  const validation = useMemo(() => validateWordCounterInput(debouncedText), [debouncedText]);
  const stats = useMemo(
    () => analyzeText(validation.ok ? debouncedText : ''),
    [validation.ok, debouncedText],
  );
  const statsText = useMemo(() => formatStats(stats), [stats]);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={text} label="Copy text" />
          <CopyButton value={statsText} label="Copy stats" variant="secondary" />
          <ShareButton title="Text statistics" text={statsText} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Your text" htmlFor="counter-text" hint="Typed, pasted or dictated text is counted as you go. Nothing is sent anywhere.">
            <Textarea
              id="counter-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Start typing or paste text here…"
              rows={12}
              className="min-h-[18rem]"
            />
          </Field>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PasteButton onPaste={(value) => setText((current) => (current ? `${current}\n${value}` : value))} label="Paste text" />
            <Button variant="ghost" onClick={() => setText('')} disabled={!text}>
              <Eraser className="size-4" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Counts" actions={updating ? <Badge tone="info">Updating…</Badge> : null}>
          {!validation.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {validation.error}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 rounded-xl bg-primary/8 p-4">
                <p className="text-xs font-bold tracking-wider text-primary uppercase">Words</p>
                <p className="mt-1 text-4xl font-extrabold tracking-tight text-foreground tabular-nums">
                  {stats.words.toLocaleString('en-US')}
                </p>
              </div>
              {STAT_CARDS.map((card) => (
                <div key={card.key} className="rounded-xl border border-border bg-background/60 p-3.5">
                  <p className="text-xs font-semibold text-muted-foreground">{card.label}</p>
                  <p className="mt-0.5 text-2xl font-bold text-foreground tabular-nums">
                    {stats[card.key].toLocaleString('en-US')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{card.hint}</p>
                </div>
              ))}
              <div className="col-span-2 grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/60 p-3.5">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Reading time</p>
                  <p className="mt-0.5 text-lg font-bold text-foreground">{formatDuration(stats.readingSeconds)}</p>
                  <p className="text-[11px] text-muted-foreground">At 200 words / min</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Speaking time</p>
                  <p className="mt-0.5 text-lg font-bold text-foreground">{formatDuration(stats.speakingSeconds)}</p>
                  <p className="text-[11px] text-muted-foreground">At 130 words / min</p>
                </div>
              </div>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
