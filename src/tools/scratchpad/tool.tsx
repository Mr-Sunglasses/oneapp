'use client';

import { Eraser, LoaderCircle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import { SCRATCHPAD_KEY, formatSavedAt, scratchpadStats } from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

export default function ScratchpadTool() {
  const [text, setText] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [lastSaved, setLastSaved] = useState('');
  const [storageError, setStorageError] = useState(false);
  const debounced = useDebouncedValue(text, 450);
  const textRef = useRef('');
  const lastSavedRef = useRef('');
  const hydratedRef = useRef(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SCRATCHPAD_KEY);
      const storedAt = Number(window.localStorage.getItem(`${SCRATCHPAD_KEY}:at`)) || null;
      if (stored !== null) {
        textRef.current = stored;
        lastSavedRef.current = stored;
        setText(stored);
        setLastSaved(stored);
        setSavedAt(storedAt);
      }
    } catch {
      // Storage may be unavailable.
      setStorageError(true);
    }
    hydratedRef.current = true;
    setHydrated(true);
  }, []);

  const persist = useCallback((value: string, updateState = true) => {
    if (!hydratedRef.current || value === lastSavedRef.current) return;
    try {
      window.localStorage.setItem(SCRATCHPAD_KEY, value);
      const stamp = Date.now();
      window.localStorage.setItem(`${SCRATCHPAD_KEY}:at`, String(stamp));
      lastSavedRef.current = value;
      if (updateState) {
        setLastSaved(value);
        setSavedAt(stamp);
        setStorageError(false);
      }
    } catch {
      // Ignore quota/private-mode failures but surface that the note is not persisted.
      if (updateState) setStorageError(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || debounced !== text) return;
    persist(debounced);
  }, [debounced, hydrated, persist, text]);

  useEffect(() => {
    const flush = () => persist(textRef.current, false);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', handleVisibility);
      flush();
    };
  }, [persist]);

  const updateText = (value: string) => {
    textRef.current = value;
    setText(value);
  };

  const stats = scratchpadStats(text);
  const saved = hydrated && savedAt !== null && debounced === text && debounced === lastSaved && !storageError;
  const freshEmpty = !text && lastSaved === '' && savedAt === null;
  const statusText = storageError
    ? 'Not saved — browser storage is unavailable'
    : saved
      ? formatSavedAt(savedAt)
      : freshEmpty
        ? 'Not saved yet'
        : 'Saving…';
  const badgeText = storageError ? 'Not saved' : saved ? 'Saved locally' : freshEmpty ? 'Not saved yet' : 'Saving';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={text} label="Copy note" />
          <DownloadButton data={text || null} filename="scratchpad.txt" label="Download" />
          <ShareButton title="Scratchpad" text={text || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="Your note" htmlFor="scratchpad-text" hint="Autosaves in this browser after a short pause. Export it if it matters; clearing site data removes it.">
            <Textarea id="scratchpad-text" value={text} onChange={(event) => updateText(event.target.value)} placeholder="Start typing…" rows={16} className="min-h-[22rem]" />
          </Field>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={() => updateText('')} disabled={!text}><Eraser className="size-4" aria-hidden="true" /> Clear note</Button>
            <span className="text-xs text-muted-foreground">{statusText}</span>
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Note details" actions={<Badge tone={saved && hydrated ? 'success' : 'warning'}>{hydrated ? badgeText : <LoaderCircle className="size-3.5 animate-spin" />}</Badge>}>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[['Characters', stats.characters], ['Words', stats.words], ['Lines', stats.lines]].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-border bg-background/60 p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">This note is stored under <code className="rounded bg-muted px-1 py-0.5">oneapp:v1:scratchpad</code> in this browser only. It is not synced or uploaded.</p>
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
