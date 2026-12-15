'use client';

import * as Comlink from 'comlink';
import { ArrowDown, ArrowUp, FileText, LoaderCircle, Merge, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  addPdfItems,
  mergedPdfName,
  movePdfItem,
  removePdfItem,
  totalPdfBytes,
  type PdfItem,
} from './logic';
import { readSharedInput } from '@/lib/client/share-in';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type PdfWorkerApi = {
  merge(files: Array<{ name: string; data: ArrayBuffer }>, onProgress: (fraction: number) => void): Promise<ArrayBuffer>;
};

type StoredItem = PdfItem & { file: File };
let sequence = 0;

export default function MergePdfTool() {
  const { config } = useShell();
  const [items, setItems] = useState<StoredItem[]>([]);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const sharedLoadedRef = useRef(false);
  const filesMapRef = useRef(new Map<string, File>());
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<PdfWorkerApi> | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    return () => {
      apiRef.current?.[Comlink.releaseProxy]?.();
      workerRef.current?.terminate();
      workerRef.current = null;
      apiRef.current = null;
    };
  }, []);

  const getApi = useCallback(() => {
    if (!apiRef.current) {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      workerRef.current = worker;
      apiRef.current = Comlink.wrap<PdfWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const onFiles = (files: File[]) => {
    requestRef.current += 1;
    const incoming = files.map((file) => {
      sequence += 1;
      const id = `pdf-${Date.now()}-${sequence}`;
      filesMapRef.current.set(id, file);
      return { id, file };
    });
    const merged = addPdfItems(
      items.map(({ id, name, size, type }) => ({ id, name, size, type })),
      incoming,
    );
    const keptIds = new Set(merged.items.map((item) => item.id));
    for (const id of [...filesMapRef.current.keys()]) {
      if (incoming.some((entry) => entry.id === id) && !keptIds.has(id)) filesMapRef.current.delete(id);
    }
    setItems(merged.items.map((item) => ({ ...item, file: filesMapRef.current.get(item.id)! })).filter((item) => item.file));
    setErrors(merged.errors);
    setWarnings(merged.warnings);
    setError(null);
    setResult(null);
  };

  const chooseManualFiles = (files: File[]) => {
    setShareNote(null);
    onFiles(files);
  };

  useEffect(() => {
    if (sharedLoadedRef.current) return;
    sharedLoadedRef.current = true;
    const id = new URLSearchParams(window.location.search).get(SHARE_QUERY_KEY);
    if (!id) return;
    if (!isValidShareId(id)) {
      setShareNote({ kind: 'error', text: 'The shared PDF link is not valid. Choose PDFs instead.' });
      return;
    }
    readSharedInput(id, config.basePath)
      .then((shared) => {
        const pdfs = shared ? shared.files.filter((item) => shareFileKind(item) === 'pdf') : [];
        if (pdfs.length === 0) {
          setShareNote({
            kind: 'error',
            text: shared
              ? 'The shared files did not include a PDF. Choose PDFs instead.'
              : 'The shared PDFs are no longer available. Choose PDFs instead.',
          });
          return;
        }
        onFiles(pdfs);
        setShareNote({
          kind: 'info',
          text:
            pdfs.length === 1
              ? `Loaded ${pdfs[0]!.name} from the share sheet. Add one more PDF to merge.`
              : `Loaded ${pdfs.length} PDFs from the share sheet.`,
        });
      })
      .catch(() => {
        setShareNote({ kind: 'error', text: 'The shared PDFs are no longer available. Choose PDFs instead.' });
      });
    // Only load a share-in prefill once when the tool mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeItem = (id: string) => {
    requestRef.current += 1;
    filesMapRef.current.delete(id);
    setItems((current) => removePdfItem(current, id));
    setResult(null);
    setError(null);
  };

  const moveItem = (id: string, direction: -1 | 1) => {
    requestRef.current += 1;
    setItems((current) => {
      const next = movePdfItem(current, id, direction);
      return next.map((item) => ({ ...item, file: filesMapRef.current.get(item.id) ?? item.file }));
    });
    setResult(null);
  };

  const mergePdfs = async () => {
    if (items.length < 2 || busy) return;
    const request = requestRef.current;
    setBusy(true);
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      const payload = await Promise.all(
        items.map(async (item) => {
          const file = filesMapRef.current.get(item.id) ?? item.file;
          return { name: item.name, data: await file.arrayBuffer() };
        }),
      );
      if (request !== requestRef.current) return;
      const buffers = payload.map((entry) => entry.data);
      const merged = await getApi().merge(
        Comlink.transfer(payload, buffers),
        Comlink.proxy((fraction: number) => {
          if (request === requestRef.current) setProgress(fraction);
        }),
      );
      if (request !== requestRef.current) return;
      const blob = new Blob([merged], { type: 'application/pdf' });
      setResult({ blob, name: mergedPdfName() });
    } catch (caught) {
      if (request !== requestRef.current) return;
      const message = caught instanceof Error ? caught.message.toLowerCase() : '';
      setError(
        message.includes('encrypt') || message.includes('password')
          ? 'One of the PDFs is password-protected. Unlock it first, then try again.'
          : 'Could not merge those PDFs. One file may be damaged or not a real PDF.',
      );
    } finally {
      setBusy(false);
    }
  };

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: 'application/pdf' }) : null),
    [result],
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'merged.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="Merged PDF" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void mergePdfs()} disabled={items.length < 2 || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Merge className="size-4" aria-hidden="true" />}
            {busy ? 'Merging…' : 'Merge PDFs'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">PDF files</h2>
          <FileDropzone
            accept="application/pdf,.pdf"
            multiple
            onFiles={chooseManualFiles}
            title="Choose PDFs to merge"
            hint="Select two or more. Tap the arrows to change the page order. Up to 30 files / 80 MB."
            icon={<FileText className="size-5" />}
            compact
          />
          {shareNote ? (
            <p
              role="status"
              className={
                shareNote.kind === 'error'
                  ? 'mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive'
                  : 'mt-3 rounded-xl border border-primary/30 bg-primary/8 px-3 py-2 text-sm text-foreground'
              }
            >
              {shareNote.text}
            </p>
          ) : null}
          {errors.length > 0 || warnings.length > 0 ? (
            <div className="mt-3 space-y-2">
              {errors.map((message) => (
                <p key={message} role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {message}
                </p>
              ))}
              {warnings.map((message) => (
                <p key={message} role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {message}
                </p>
              ))}
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Order</h2>
            <span className="text-xs text-muted-foreground">{items.length} files · {formatBytes(totalPdfBytes(items))}</span>
          </div>
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              No PDFs selected yet.
            </p>
          ) : (
            <ol className="space-y-2">
              {items.map((item, index) => (
                <li key={item.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold" title={item.name}>{item.name}</span>
                    <span className="text-xs text-muted-foreground">{formatBytes(item.size)}</span>
                  </span>
                  <div className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => moveItem(item.id, -1)}
                      disabled={index === 0 || busy}
                      aria-label={`Move ${item.name} up`}
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => moveItem(item.id, 1)}
                      disabled={index === items.length - 1 || busy}
                      aria-label={`Move ${item.name} down`}
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeItem(item.id)}
                      disabled={busy}
                      aria-label={`Remove ${item.name}`}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <Button size="wide" className="mt-3 w-full" onClick={() => void mergePdfs()} disabled={items.length < 2 || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Merge className="size-4" aria-hidden="true" />}
            {busy ? `Merging… ${Math.round(progress * 100)}%` : items.length < 2 ? 'Add at least two PDFs' : `Merge ${items.length} PDFs`}
          </Button>
          {items.length > 0 && !busy && !result ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Merging happens on this device; nothing is uploaded.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Merged PDF"
          actions={result ? <Badge tone="success">Ready</Badge> : null}
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Combining pages in a background worker… {Math.round(progress * 100)}%
            </div>
          ) : !result ? (
            <EmptyState>Add PDFs, put them in order, then press Merge. The combined PDF can be downloaded or shared here.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">Your merged PDF is ready</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {items.length} PDFs combined · {formatBytes(result.blob.size)} · preview is in your PDF viewer after download
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The merged file is built on this device. Nothing was uploaded. If a source PDF is password-protected, unlock it first and merge again.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
