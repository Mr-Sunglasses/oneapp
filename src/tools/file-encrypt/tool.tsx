'use client';

import { File as FileIcon, FileLock2, LoaderCircle, Lock, LockOpen, TriangleAlert, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  EXTENSION,
  decryptFile,
  decryptedFallbackName,
  encryptFile,
  encryptedName,
  looksEncrypted,
  passphraseProblem,
  validateFileSize,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';

type Mode = 'encrypt' | 'decrypt';
type Result = { blob: Blob; name: string; mode: Mode };

export default function FileEncryptTool() {
  const [mode, setMode] = useState<Mode>('encrypt');
  const [file, setFile] = useState<File | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const reset = () => {
    abortRef.current?.abort();
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const onFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    reset();
    const size = validateFileSize(next.size);
    if (!size.ok) {
      setFile(null);
      setError(size.error);
      return;
    }
    setWarning(size.warning ?? null);
    setFile(next);
    // Switch mode automatically when someone drops an encrypted file.
    const head = new Uint8Array(await next.slice(0, 5).arrayBuffer());
    setMode(looksEncrypted(head) ? 'decrypt' : 'encrypt');
  };

  const problem = mode === 'encrypt' ? passphraseProblem(passphrase, confirm) : passphrase ? null : 'Enter the passphrase.';
  const canRun = Boolean(file) && !busy && !problem;

  const run = async () => {
    if (!file || !canRun) return;
    reset();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    const onProgress = (done: number, total: number) => setProgress(Math.round((done / total) * 100));
    try {
      if (mode === 'encrypt') {
        const out = await encryptFile(file, { name: file.name, type: file.type, size: file.size }, passphrase, { onProgress, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (out.ok) setResult({ blob: out.value, name: encryptedName(file.name), mode });
        else setError(out.error);
      } else {
        const out = await decryptFile(file, passphrase, { onProgress, signal: controller.signal });
        if (controller.signal.aborted) return;
        if (out.ok) setResult({ blob: out.value.blob, name: out.value.meta.name === 'decrypted' ? decryptedFallbackName(file.name) : out.value.meta.name, mode });
        else setError(out.error);
      }
    } catch {
      if (!controller.signal.aborted) setError('Something went wrong. The browser may have run out of memory for this file.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setProgress(0);
  };

  const outputFile = useMemo(() => (result ? new File([result.blob], result.name, { type: result.blob.type || 'application/octet-stream' }) : null), [result]);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'file'} label="Download" />
          <ShareButton title={result?.name ?? 'File'} file={outputFile} filename={result?.name} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <Segmented<Mode>
          ariaLabel="Mode"
          value={mode}
          onChange={(value) => { setMode(value); reset(); }}
          options={[{ value: 'encrypt', label: 'Encrypt' }, { value: 'decrypt', label: 'Decrypt' }]}
        />
        <section className="rounded-xl border border-border bg-card p-4">
          <FileDropzone
            accept={mode === 'decrypt' ? `${EXTENSION},application/octet-stream` : undefined}
            onFiles={(files) => void onFiles(files)}
            title={file ? 'Choose a different file' : mode === 'encrypt' ? 'Choose a file to encrypt' : `Choose an encrypted ${EXTENSION} file`}
            hint="Up to 500 MB. The file never leaves this device."
            icon={<FileLock2 className="size-5" />}
            compact
          />
          {file ? (
            <p className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
              <FileIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-semibold" title={file.name}>{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(file.size)}</span>
            </p>
          ) : null}
          {warning ? <p role="status" className="mt-2 text-xs text-amber-800 dark:text-amber-200">{warning}</p> : null}

          <form className="mt-4 space-y-3" onSubmit={(event) => { event.preventDefault(); void run(); }}>
            <Field label="Passphrase" htmlFor="fe-pass" hint={mode === 'encrypt' ? 'At least 8 characters. There is no way to recover the file if you forget it.' : undefined}>
              <Input id="fe-pass" type="password" value={passphrase} onChange={(event) => { setPassphrase(event.target.value); setResult(null); }} autoComplete={mode === 'encrypt' ? 'new-password' : 'off'} />
            </Field>
            {mode === 'encrypt' ? (
              <Field label="Confirm passphrase" htmlFor="fe-confirm">
                <Input id="fe-confirm" type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" />
              </Field>
            ) : null}
            {file && problem && (passphrase || confirm) ? <p className="text-xs text-muted-foreground">{problem}</p> : null}
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={!canRun}>
                {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : mode === 'encrypt' ? <Lock className="size-4" aria-hidden="true" /> : <LockOpen className="size-4" aria-hidden="true" />}
                {busy ? `${mode === 'encrypt' ? 'Encrypting' : 'Decrypting'}… ${progress}%` : mode === 'encrypt' ? 'Encrypt file' : 'Decrypt file'}
              </Button>
              {busy ? (
                <Button variant="outline" onClick={cancel}>
                  <X className="size-4" aria-hidden="true" />
                  Cancel
                </Button>
              ) : null}
            </div>
          </form>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Result">
          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {error}
            </div>
          ) : result ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                {result.mode === 'encrypt' ? <Lock className="size-6" aria-hidden="true" /> : <LockOpen className="size-6" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <p className="text-base font-bold">{result.mode === 'encrypt' ? 'File encrypted' : 'File decrypted'}</p>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{formatBytes(result.blob.size)}</p>
              </div>
              <DownloadButton data={result.blob} filename={result.name} variant="default" label={`Download ${result.mode === 'encrypt' ? 'encrypted' : 'decrypted'} file`} />
              {result.mode === 'encrypt' ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Send the passphrase separately, never in the same message as the file. The recipient can decrypt it here.
                </p>
              ) : null}
            </div>
          ) : (
            <EmptyState>
              Choose a file and a passphrase. Encryption uses AES-256-GCM with a PBKDF2-SHA-256 key (600,000 iterations), and the file name is encrypted too.
            </EmptyState>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
