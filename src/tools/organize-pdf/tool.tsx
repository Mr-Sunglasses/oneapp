'use client';

import * as Comlink from 'comlink';
import { ArrowDown, ArrowUp, FileText, LayoutList, LoaderCircle, RotateCcw, RotateCw, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  MAX_ORGANIZE_PAGES,
  WARN_ORGANIZE_PAGES,
  createEntries,
  isUnchanged,
  movePage,
  organizedPdfName,
  removePage,
  rotatePage,
  validatePageCount,
  validatePdfFile,
  type PageEntry,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';

type PdfWorkerApi = {
  inspect(data: ArrayBuffer): Promise<{ pageCount: number }>;
  organize(
    data: ArrayBuffer,
    entries: PageEntry[],
    keepMetadata: boolean,
    onProgress: (fraction: number) => void,
  ): Promise<ArrayBuffer>;
};

function pdfErrorMessage(caught: unknown): string {
  const message = caught instanceof Error ? caught.message.toLowerCase() : '';
  if (message.includes('encrypt') || message.includes('password')) {
    return 'This PDF is password-protected. Unlock it first, then try again.';
  }
  return 'Could not read that PDF. It may be damaged or not a real PDF.';
}

export default function OrganizePdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [entries, setEntries] = useState<PageEntry[]>([]);
  const [keepMetadata, setKeepMetadata] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; pageCount: number } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<PdfWorkerApi> | null>(null);
  const inspectSeqRef = useRef(0);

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

  const onFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    const seq = ++inspectSeqRef.current;
    setFileError(null);
    setFileWarning(null);
    setError(null);
    setResult(null);
    setEntries([]);
    setPageCount(null);
    const check = validatePdfFile(next);
    if (!check.ok) {
      setFile(null);
      setFileError(check.error);
      return;
    }
    setFile(next);
    if (check.warning) setFileWarning(check.warning);
    setInspecting(true);
    try {
      const data = await next.arrayBuffer();
      const info = await getApi().inspect(Comlink.transfer(data, [data]));
      if (seq !== inspectSeqRef.current) return;
      const countError = validatePageCount(info.pageCount);
      if (countError) {
        setFile(null);
        setFileError(countError);
        return;
      }
      setPageCount(info.pageCount);
      setEntries(createEntries(info.pageCount));
    } catch (caught) {
      if (seq !== inspectSeqRef.current) return;
      setFile(null);
      setFileError(pdfErrorMessage(caught));
    } finally {
      if (seq === inspectSeqRef.current) setInspecting(false);
    }
  };

  const modified = pageCount !== null && !isUnchanged(entries, pageCount);
  const removed = pageCount !== null ? pageCount - entries.length : 0;

  const editEntries = (update: (current: PageEntry[]) => PageEntry[]) => {
    setEntries(update);
    setResult(null);
    setError(null);
  };

  const runOrganize = async () => {
    if (!file || entries.length === 0 || busy) return;
    const request = inspectSeqRef.current;
    setBusy(true);
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      const data = await file.arrayBuffer();
      if (request !== inspectSeqRef.current) return;
      const output = await getApi().organize(
        Comlink.transfer(data, [data]),
        entries,
        keepMetadata,
        Comlink.proxy((fraction: number) => {
          if (request === inspectSeqRef.current) setProgress(fraction);
        }),
      );
      if (request !== inspectSeqRef.current) return;
      setResult({ blob: new Blob([output], { type: 'application/pdf' }), name: organizedPdfName(file.name), pageCount: entries.length });
    } catch (caught) {
      if (request !== inspectSeqRef.current) return;
      setError(pdfErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: 'application/pdf' }) : null),
    [result],
  );

  const canApply = Boolean(file) && entries.length > 0 && modified && !busy;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'organized.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="Organized PDF" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void runOrganize()} disabled={!canApply}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <LayoutList className="size-4" aria-hidden="true" />}
            {busy ? 'Saving…' : 'Save PDF'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">PDF file</h2>
          <FileDropzone
            accept="application/pdf,.pdf"
            onFiles={(files) => void onFiles(files)}
            title={file ? 'Choose a different PDF' : 'Choose a PDF to organize'}
            hint={`One PDF up to 50 MB and ${MAX_ORGANIZE_PAGES} pages. Pages never leave this device.`}
            icon={<FileText className="size-5" />}
            compact
          />
          {file ? (
            <p className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
              <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-semibold" title={file.name}>{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(file.size)}</span>
            </p>
          ) : null}
          {inspecting ? (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Reading the page list…
            </p>
          ) : pageCount !== null ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {pageCount} page{pageCount === 1 ? '' : 's'}
              {pageCount > WARN_ORGANIZE_PAGES ? ' · long lists can be slow to scroll on older phones' : ''}
            </p>
          ) : null}
          {fileError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}
          {fileWarning ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {fileWarning}
            </p>
          ) : null}
        </section>

        {pageCount !== null ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Pages</h2>
              <span className="text-xs text-muted-foreground">
                {entries.length} of {pageCount} pages
                {removed > 0 ? ` · ${removed} removed` : ''}
              </span>
            </div>

            {entries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
                <p>No pages left. Reset the list to bring every page back.</p>
                <Button variant="outline" className="mt-3" onClick={() => editEntries(() => createEntries(pageCount))}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reset pages
                </Button>
              </div>
            ) : (
              <ol className="max-h-[26rem] space-y-2 overflow-y-auto overscroll-contain pr-1">
                {entries.map((entry, index) => (
                  <li key={entry.page} className="rounded-xl border border-border bg-background/60 p-1.5 pl-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary tabular-nums">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                        Page {entry.page}
                        {entry.rotation ? <span className="ml-1.5 text-xs font-medium text-primary">{entry.rotation}°</span> : null}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => editEntries((current) => removePage(current, entry.page))}
                        disabled={busy}
                        aria-label={`Remove page ${entry.page}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                    <div className="mt-0.5 flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => editEntries((current) => rotatePage(current, entry.page))}
                        disabled={busy}
                        aria-label={`Rotate page ${entry.page} 90 degrees clockwise`}
                        title={`Rotate page ${entry.page}`}
                      >
                        <RotateCw className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => editEntries((current) => movePage(current, entry.page, -1))}
                        disabled={index === 0 || busy}
                        aria-label={`Move page ${entry.page} up`}
                      >
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => editEntries((current) => movePage(current, entry.page, 1))}
                        disabled={index === entries.length - 1 || busy}
                        aria-label={`Move page ${entry.page} down`}
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => editEntries(() => createEntries(pageCount))}
                disabled={busy || isUnchanged(entries, pageCount)}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset
              </Button>
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
                Move, rotate and remove pages. Deleted pages leave the new PDF; Reset brings the list back.
              </p>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Keep original metadata</p>
                <p className="text-xs leading-relaxed text-muted-foreground">Copies the title, author and dates. Turn off to mark the file as made with OneApp.</p>
              </div>
              <Switch checked={keepMetadata} onCheckedChange={(value) => { setKeepMetadata(value); setResult(null); }} aria-label="Keep original metadata" />
            </div>

            <Button size="wide" className="mt-3 w-full" onClick={() => void runOrganize()} disabled={!canApply}>
              {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <LayoutList className="size-4" aria-hidden="true" />}
              {busy ? `Saving… ${Math.round(progress * 100)}%` : 'Save organized PDF'}
            </Button>
          </section>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Organized PDF"
          actions={
            <>
              {result ? <Badge tone="success">Ready</Badge> : null}
              {modified && !result ? <Badge tone="warning">Unsaved changes</Badge> : null}
            </>
          }
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Copying pages in a background worker… {Math.round(progress * 100)}%
            </div>
          ) : !result ? (
            <EmptyState>Choose a PDF, rearrange or rotate its pages, then press Save. The new PDF can be downloaded or shared here.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">Your organized PDF is ready</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {result.pageCount} page{result.pageCount === 1 ? '' : 's'} · {formatBytes(result.blob.size)}
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Everything happens on this device; nothing is uploaded. Password-protected PDFs must be unlocked first.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
