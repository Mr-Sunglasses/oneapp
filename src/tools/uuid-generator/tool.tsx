'use client';

import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import meta from './meta';
import { generateIds, idKindLabel, NANOID_ALPHABETS, type IdKind } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

export default function UuidGeneratorTool() {
  const [kind, setKind] = useState<IdKind>('uuid4');
  const [count, setCount] = useState(5);
  const [nanoidSize, setNanoidSize] = useState(21);
  const [alphabetKey, setAlphabetKey] = useState('urlsafe');
  const [nonce, setNonce] = useState(0);
  const [ids, setIds] = useState<string[] | null>(null);

  useEffect(() => {
    setIds(
      generateIds({
        kind,
        count,
        nanoidSize,
        nanoidAlphabet: NANOID_ALPHABETS[alphabetKey]?.chars ?? NANOID_ALPHABETS.urlsafe!.chars,
      }),
    );
  }, [kind, count, nanoidSize, alphabetKey, nonce]);

  const joined = ids?.join('\n') ?? '';
  const title = idKindLabel(kind);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={joined} label="Copy all" />
          <Button variant="secondary" onClick={() => setNonce((n) => n + 1)}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Regenerate
          </Button>
          <DownloadButton data={joined || null} filename={`${kind}-ids.txt`} label="Download" />
          <ShareButton title={`${title} values`} text={joined || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Identifier type</h2>
          <Segmented
            ariaLabel="Identifier type"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'uuid4', label: 'UUID v4' },
              { value: 'uuid7', label: 'UUID v7' },
              { value: 'ulid', label: 'ULID' },
              { value: 'nanoid', label: 'NanoID' },
            ]}
          />
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {kind === 'uuid4'
              ? 'Random 128-bit identifier. The everyday default for database keys and APIs.'
              : kind === 'uuid7'
                ? 'Time-ordered UUID (RFC 9562). Sorts well in indexes while staying globally unique.'
                : kind === 'ulid'
                  ? '26-character Crockford Base32 identifier: 48-bit millisecond time plus 80 random bits.'
                  : 'Compact URL-friendly random ID. Pick the length and alphabet.'}
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="id-count" className="flex items-center justify-between text-sm font-semibold">
                <span>How many</span>
                <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{count}</span>
              </label>
              <input
                id="id-count"
                type="range"
                min={1}
                max={25}
                step={1}
                value={count}
                onChange={(event) => setCount(Number(event.target.value))}
                className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>1</span>
                <span>25</span>
              </div>
            </div>
            {kind === 'nanoid' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="nanoid-size" className="flex items-center justify-between text-sm font-semibold">
                    <span>Length</span>
                    <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{nanoidSize}</span>
                  </label>
                  <input
                    id="nanoid-size"
                    type="range"
                    min={6}
                    max={48}
                    step={1}
                    value={nanoidSize}
                    onChange={(event) => setNanoidSize(Number(event.target.value))}
                    className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
                  />
                </div>
                <Field label="Alphabet" htmlFor="nanoid-alphabet">
                  <Select id="nanoid-alphabet" value={alphabetKey} onChange={(event) => setAlphabetKey(event.target.value)}>
                    {Object.entries(NANOID_ALPHABETS).map(([key, entry]) => (
                      <option key={key} value={key}>
                        {entry.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={`${title} values`}
          actions={ids ? <CopyButton value={joined} iconOnly label="Copy all values" variant="ghost" /> : null}
        >
          {!ids ? (
            <div className="space-y-2" aria-label="Generating">
              {[0, 1, 2].map((row) => (
                <div key={row} className="h-12 animate-pulse rounded-xl bg-muted" />
              ))}
            </div>
          ) : ids.length === 0 ? (
            <EmptyState>Choose how many identifiers you need.</EmptyState>
          ) : (
            <ol className="space-y-1.5">
              {ids.map((id, index) => (
                <li key={`${index}-${id}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 py-1 pr-1 pl-3">
                  <span className="w-5 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums select-none">{index + 1}</span>
                  <code className="min-w-0 flex-1 py-2 font-mono text-[13px] leading-relaxed break-all text-foreground select-all sm:text-sm">{id}</code>
                  <CopyButton value={id} iconOnly variant="ghost" label={`Copy identifier ${index + 1}`} />
                </li>
              ))}
            </ol>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
