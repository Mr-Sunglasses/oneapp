'use client';

import * as Comlink from 'comlink';
import { LoaderCircle, ShieldCheck, ShieldX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  digestsMatch,
  formatChecksumLine,
  HASH_ALGORITHMS,
  HASH_ALGORITHM_HELP,
  type HashAlgorithm,
} from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { comlinkWorkerClient, useWorkerJob } from '@/lib/client/use-worker-job';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

type HashWorkerApi = {
  hashText(text: string, algorithm: HashAlgorithm, hmacKey?: string): Promise<string>;
  hashFile(
    file: File,
    algorithm: HashAlgorithm,
    hmacKey: string | undefined,
    onProgress: (fraction: number) => void,
  ): Promise<string>;
};

export default function HashGeneratorTool() {
  const [mode, setMode] = useState<'text' | 'file'>('text');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [algorithm, setAlgorithm] = useState<HashAlgorithm>('SHA-256');
  const [useHmac, setUseHmac] = useState(false);
  const [hmacKey, setHmacKey] = useState('');
  const [expected, setExpected] = useState('');
  const [digest, setDigest] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const job = useWorkerJob<HashWorkerApi>(() =>
    comlinkWorkerClient(new Worker(new URL('./worker.ts', import.meta.url))),
  );

  const debouncedText = useDebouncedValue(text, 180);
  const debouncedKey = useDebouncedValue(hmacKey, 180);
  const hmac = useHmac && debouncedKey.length > 0 ? debouncedKey : undefined;

  useEffect(() => {
    if (mode !== 'text') return;
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    setProgress(0);
    job
      .run((api) => api.hashText(debouncedText, algorithm, hmac))
      .then((outcome) => {
        if (request !== requestRef.current || outcome.status === 'cancelled') return;
        if (outcome.status === 'error') {
          setDigest('');
          setError('Hashing failed in the background worker. Try reloading the page.');
          return;
        }
        setDigest(outcome.value);
      })
      .finally(() => {
        if (request === requestRef.current) setBusy(false);
      });
  }, [mode, debouncedText, algorithm, hmac, job]);

  const hashSelectedFile = useCallback(
    (selected: File) => {
      const request = ++requestRef.current;
      setBusy(true);
      setError(null);
      setProgress(0);
      setDigest('');
      void job
        .run((api) =>
          api.hashFile(
            selected,
            algorithm,
            hmac,
            Comlink.proxy((fraction: number) => {
              if (request === requestRef.current) setProgress(fraction);
            }),
          ),
        )
        .then((outcome) => {
          if (request !== requestRef.current || outcome.status === 'cancelled') return;
          if (outcome.status === 'error') {
            setError('Could not read that file. Try selecting it again.');
            return;
          }
          setDigest(outcome.value);
        })
        .finally(() => {
          if (request === requestRef.current) setBusy(false);
        });
    },
    [algorithm, hmac, job],
  );

  useEffect(() => {
    if (mode !== 'file') return;
    if (!file) {
      requestRef.current += 1;
      job.cancel();
      setBusy(false);
      setProgress(0);
      setDigest('');
      return;
    }
    hashSelectedFile(file);
  }, [mode, file, hashSelectedFile, job]);

  const fileName = mode === 'file' ? file?.name ?? 'file' : 'text';
  const checksumLine = useMemo(
    () => (digest ? formatChecksumLine(algorithm, digest, fileName) : ''),
    [digest, algorithm, fileName],
  );
  const comparison = expected.trim() && digest ? digestsMatch(digest, expected) : null;
  const hmacRequestedWithoutKey = useHmac && hmacKey.length === 0;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={digest} label="Copy hash" />
          <DownloadButton data={checksumLine || null} filename={`${fileName}.${algorithm.toLowerCase().replace('-', '')}.txt`} label="Download" />
          <ShareButton title={`${algorithm} checksum`} text={checksumLine || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Input</h2>
          <Segmented
            ariaLabel="Hash input type"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'text', label: 'Text' },
              { value: 'file', label: 'File' },
            ]}
          />
          {mode === 'text' ? (
            <div className="mt-3">
              <Field label="Text to hash" htmlFor="hash-text" hint="Hashing is live. The text never leaves this device.">
                <Textarea
                  id="hash-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="Type or paste text…"
                  rows={6}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="min-h-36 font-mono"
                />
              </Field>
              <div className="mt-2">
                <PasteButton onPaste={(value) => setText(value)} label="Paste text" />
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              <FileDropzone
                onFiles={(files) => {
                  const next = files[0];
                  if (next) setFile(next);
                }}
                title={file ? file.name : 'Choose a file to checksum'}
                hint={file ? formatBytes(file.size) : 'Any file type, any size that fits in memory. It is read in chunks in a worker.'}
                icon={<LoaderCircle className={busy ? 'size-5 animate-spin' : 'hidden'} />}
                compact
              />
              {file ? (
                <Button variant="ghost" onClick={() => { requestRef.current += 1; job.cancel(); setFile(null); setDigest(''); setError(null); setBusy(false); setProgress(0); }}>
                  Remove file
                </Button>
              ) : null}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-3">
            <Field label="Algorithm" htmlFor="hash-algorithm" hint={HASH_ALGORITHM_HELP[algorithm]}>
              <Select id="hash-algorithm" value={algorithm} onChange={(event) => setAlgorithm(event.target.value as HashAlgorithm)}>
                {HASH_ALGORITHMS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div>
                <p className="text-sm font-semibold">HMAC with a secret key</p>
                <p className="text-xs text-muted-foreground">Keyed hash for webhooks and signatures.</p>
              </div>
              <Switch checked={useHmac} onCheckedChange={setUseHmac} aria-label="Use HMAC with a secret key" />
            </div>
            {useHmac ? (
              <Field
                label="HMAC key"
                htmlFor="hash-hmac-key"
                hint={hmacRequestedWithoutKey ? 'Enter a key to compute an HMAC (currently showing a plain hash).' : 'The key stays in memory and is never stored.'}
              >
                <Input
                  id="hash-hmac-key"
                  type="password"
                  value={hmacKey}
                  onChange={(event) => setHmacKey(event.target.value)}
                  placeholder="Secret key"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </Field>
            ) : null}
            <Field label="Compare with expected digest (optional)" htmlFor="hash-expected" hint="Paste a checksum, with or without a filename after it.">
              <Input
                id="hash-expected"
                value={expected}
                onChange={(event) => setExpected(event.target.value)}
                placeholder="e.g. 9f86d081884c7d659a2feaa0c55ad015…"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="font-mono"
              />
            </Field>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Digest"
          actions={
            <>
              <Badge tone="primary">{useHmac && hmac ? `HMAC-${algorithm}` : algorithm}</Badge>
              {comparison === true ? (
                <Badge tone="success">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Matches
                </Badge>
              ) : comparison === false ? (
                <Badge tone="danger">
                  <ShieldX className="size-3.5" aria-hidden="true" />
                  Does not match
                </Badge>
              ) : null}
            </>
          }
        >
          {mode === 'file' && !file ? (
            <EmptyState>Choose a file to calculate its checksum on this device.</EmptyState>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-background/70 p-4">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{mode === 'file' ? file?.name : 'Text input'}</span>
                  {busy ? (
                    <span className="inline-flex items-center gap-1.5">
                      <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      {mode === 'file' ? `${Math.round(progress * 100)}%` : 'Hashing…'}
                    </span>
                  ) : (
                    <span>{digest.length * 4} bits</span>
                  )}
                </div>
                {digest ? (
                  <code className="block font-mono text-[15px] leading-relaxed break-all text-foreground select-all sm:text-base">{digest}</code>
                ) : (
                  <div className="h-12 animate-pulse rounded-lg bg-muted" aria-label="Calculating digest" />
                )}
                {mode === 'file' && busy ? (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                ) : null}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {useHmac && !hmac ? 'Enter an HMAC key to switch from a plain hash to a keyed hash. ' : ''}
                Computed locally in a Web Worker. File checksums can be verified with <code className="rounded bg-muted px-1 py-0.5">sha256sum -c</code> or a
                similar command.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
