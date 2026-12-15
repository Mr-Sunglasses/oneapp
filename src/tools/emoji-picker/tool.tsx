'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  addRecentEmoji,
  EMOJI_CATEGORIES,
  EMOJI_CATEGORY_LABELS,
  formatCodePoints,
  groupEmojisByCategory,
  searchEmojis,
  toHtmlEntities,
  type EmojiCategory,
  type EmojiItem,
} from './logic';
import { EMOJI_DATA } from './data';
import { usePastedInput } from '@/lib/client/hooks';
import { copyText, cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

const CATEGORY_OPTIONS: Array<{ value: EmojiCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  ...EMOJI_CATEGORIES.map((category) => ({ value: category, label: EMOJI_CATEGORY_LABELS[category] })),
];

export default function EmojiPickerTool() {
  const prefill = usePastedInput();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<EmojiCategory | 'all'>('all');
  const [recent, setRecent] = useState<string[]>([]);
  const [selected, setSelected] = useState<EmojiItem | null>(null);
  const [feedback, setFeedback] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (prefill !== null) setQuery(prefill.trim());
  }, [prefill]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const emojiByChar = useMemo(() => new Map(EMOJI_DATA.map((item) => [item.char, item])), []);

  const results = useMemo(() => searchEmojis(EMOJI_DATA, query, category), [query, category]);
  const groups = useMemo(() => groupEmojisByCategory(results), [results]);
  const recentItems = recent
    .map((char) => emojiByChar.get(char))
    .filter((item): item is EmojiItem => Boolean(item));

  const onPick = async (item: EmojiItem) => {
    setSelected(item);
    setRecent((current) => addRecentEmoji(current, item.char));
    if (timer.current) clearTimeout(timer.current);
    try {
      await copyText(item.char);
      setFeedback(`Copied ${item.char} ${item.name}`);
    } catch {
      setFeedback('Copy failed');
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      setFeedback('');
    }, 1800);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={selected?.char ?? ''} label="Copy emoji" />
          <DownloadButton data={selected?.char ?? null} filename="emoji.txt" label="Download" />
          <ShareButton title="Emoji" text={selected?.char || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="min-w-0 rounded-xl border border-border bg-card p-4">
          <Field label="Search emojis" htmlFor="emoji-search" hint="Search by name or keyword, e.g. “cat”, “happy” or “food”.">
            <Input
              id="emoji-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search emojis…"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>

          <div className="mt-3 min-w-0 max-w-full overflow-x-auto pb-1">
            <div className="flex w-max gap-1.5">
              {CATEGORY_OPTIONS.map((option) => {
                const active = category === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setCategory(option.value)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border bg-background/60 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {recentItems.length > 0 ? (
            <div className="mt-3 min-w-0">
              <h2 className="mb-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">Recently used</h2>
              <div className="flex flex-wrap gap-1.5">
                {recentItems.map((item) => (
                  <button
                    key={item.char}
                    type="button"
                    onClick={() => onPick(item)}
                    aria-label={`Copy ${item.name}`}
                    title={item.name}
                    className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-background/60 p-1 text-xl leading-none transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span aria-hidden="true">{item.char}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <p role="status" aria-live="polite" className="mt-2 min-h-5 text-xs font-medium text-muted-foreground">
            {feedback}
          </p>
        </section>

        <section className="min-w-0 rounded-xl border border-border bg-card p-4">
          {groups.length === 0 ? (
            <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No emojis match {query ? `“${query}”` : 'this filter'}.
            </p>
          ) : (
            <div className="space-y-5">
              {groups.map((group) => (
                <section key={group.category} aria-label={EMOJI_CATEGORY_LABELS[group.category]} className="min-w-0">
                  <h2 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                    {EMOJI_CATEGORY_LABELS[group.category]}
                  </h2>
                  <div className="grid min-w-0 grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-10">
                    {group.items.map((item) => {
                      const active = selected?.char === item.char;
                      return (
                        <button
                          key={item.char}
                          type="button"
                          onClick={() => onPick(item)}
                          aria-label={`Copy ${item.name}`}
                          aria-pressed={active}
                          title={item.name}
                          className={cn(
                            'flex min-h-12 min-w-11 cursor-pointer items-center justify-center rounded-xl border p-1 text-2xl leading-none transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95',
                            active
                              ? 'border-primary/50 bg-primary/10'
                              : 'border-transparent hover:border-border hover:bg-muted',
                          )}
                        >
                          <span aria-hidden="true">{item.char}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Selected emoji">
          {selected ? (
            <div className="min-w-0 space-y-3">
              <div className="flex min-w-0 items-center gap-4 rounded-xl border border-border bg-background/60 p-4">
                <span className="shrink-0 text-6xl leading-none" aria-hidden="true">
                  {selected.char}
                </span>
                <div className="min-w-0">
                  <p className="text-base font-semibold break-words">{selected.name}</p>
                  <p className="text-xs text-muted-foreground">{EMOJI_CATEGORY_LABELS[selected.category]}</p>
                </div>
              </div>
              {[
                ['Codepoints', formatCodePoints(selected.char)],
                ['HTML entities', toHtmlEntities(selected.char)],
              ].map(([label, value]) => (
                <div key={label} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-3">
                  <span className="w-24 shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
                  <code className="min-w-0 flex-1 font-mono text-sm break-all">{value}</code>
                  <CopyButton value={value} size="icon" iconOnly label={`Copy ${label}`} variant="ghost" />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>Tap an emoji to copy it and see its name, codepoints and HTML entities.</EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
