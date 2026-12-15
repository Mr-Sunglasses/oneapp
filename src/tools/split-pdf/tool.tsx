'use client';

import * as Comlink from 'comlink';
import { Download, FileText, LoaderCircle, Scissors, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import meta from './meta';
import {
  MAX_SPLIT_OUTPUTS,
  buildSplitPlan,
  validatePdfFile,
  zipFileName,
  type SplitMode,
  type SplitOutput,
} from './logic';
import { downloadBlob } from '@/lib/client/share';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';

type PdfWorkerApi = {
  inspect(data: ArrayBuffer): Promise<{ pageCount: number }>;
  split(
    data: ArrayBuffer,
    plan: SplitOutput[],
    keepMetadata: boolean,
    onProgress: (fraction: number) => void,
  ): Promise<Array<{ name: string; data: ArrayBuffer }>>;
};

type ResultFile = { name: string; bytes: Uint8Array<ArrayBuffer>; blob: Blob };

const MODE_OPTIONS: Array<{ value: SplitMode; label: string }> = [
  { value: 'ranges', label: 'Ranges' },
  { value: 'every', label: 'Every N' },
  { value: 'each', label: 'Each page' },
];

function pdfErrorMessage(caught: unknown): string {
  const message = caught instanceof Error ? caught.message.toLowerCase() : '';
  if (message.includes('encrypt') || message.includes('password')) {
    return 'This PDF is password-protected. Unlock it first, then try again.';
  }
  return 'Could not read that PDF. It may be damaged or not a real PDF.';
}

export default function SplitPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [mode, setMode] = useState<SplitMode>('ranges');
  const [rangesInput, setRangesInput] = useState('');
  const [chunkSize, setChunkSize] = useState('2');
  const [keepMetadata, setKeepMetadata] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResultFile[] | null>(null);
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

  const plan = useMemo(
    () =>
      buildSplitPlan({
        mode,
        rangesInput,
        chunkSize: Number(chunkSize),
        pageCount: pageCount ?? 0,
        sourceName: file?.name ?? 'document.pdf',
      }),
    [mode, rangesInput, chunkSize, pageCount, file],
  );

  const onFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    const seq = ++inspectSeqRef.current;
    setFileError(null);
    setFileWarning(null);
    setError(null);
    setResult(null);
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
      setPageCount(info.pageCount);
      setRangesInput(`1-${info.pageCount}`);
      setChunkSize(String(Math.min(2, info.pageCount)));
    } catch (caught) {
      if (seq !== inspectSeqRef.current) return;
      setFile(null);
      setFileError(pdfErrorMessage(caught));
    } finally {
      if (seq === inspectSeqRef.current) setInspecting(false);
    }
  };

  const runSplit = async () => {
    if (!file || !plan.ok || busy) return;
    setBusy(true);
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      const data = await file.arrayBuffer();
      const outputs = await getApi().split(
        Comlink.transfer(data, [data]),
        plan.outputs,
        keepMetadata,
        Comlink.proxy((fraction: number) => setProgress(fraction)),
      );
      setResult(
        outputs.map((output) => {
          const bytes = new Uint8Array(output.data);
          return { name: output.name, bytes, blob: new Blob([bytes], { type: 'application/pdf' }) };
        }),
      );
    } catch (caught) {
      const message = caught instanceof Error ? caught.message.toLowerCase() : '';
      setError(
        message.includes('encrypt') || message.includes('password')
          ? 'This PDF is password-protected. Unlock it first, then split it again.'
          : 'Could not split that PDF. One file may be damaged, or the page selection no longer matches.',
      );
    } finally {
      setBusy(false);
    }
  };

  const downloadZip = () => {
    if (!result || result.length === 0) return;
    const entries: Record<string, Uint8Array<ArrayBuffer>> = {};
    for (const output of result) entries[output.name] = output.bytes;
    // PDFs are already compressed, so store-only keeps this quick on a phone.
    const zipped = zipSync(entries, { level: 0 });
    downloadBlob(new Blob([zipped], { type: 'application/zip' }), zipFileName());
  };

  const single = result?.length === 1 ? result[0]! : null;
  const outputFile = useMemo(
    () => (single ? new File([single.blob], single.name, { type: 'application/pdf' }) : null),
    [single],
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          {single ? (
            <DownloadButton data={single.blob} filename={single.name} mime="application/pdf" label="Download" />
          ) : null}
          <ShareButton title="Split PDF" file={outputFile} filename={single?.name} label="Share" />
          <Button variant="secondary" onClick={() => void runSplit()} disabled={!plan.ok || busy || !file}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Scissors className="size-4" aria-hidden="true" />}
            {busy ? 'Splitting…' : 'Split PDF'}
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
            title={file ? 'Choose a different PDF' : 'Choose a PDF to split'}
            hint="One PDF up to 50 MB. Pages are split on this device."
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
              Reading the page count…
            </p>
          ) : pageCount !== null ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {pageCount} page{pageCount === 1 ? '' : 's'} · up to {MAX_SPLIT_OUTPUTS} output files per split.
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

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">How to split</h2>
          <Segmented
            options={MODE_OPTIONS}
            value={mode}
            onChange={(value) => {
              setMode(value);
              setResult(null);
              setError(null);
            }}
            ariaLabel="Split mode"
          />

          <div className="mt-3 space-y-3">
            {mode === 'ranges' ? (
              <Field
                label="Pages to extract"
                htmlFor="split-ranges"
                hint={pageCount ? `Page numbers or ranges, like 1-3, 5, 8-10. This PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}.` : 'Choose a PDF first.'}
              >
                <Input
                  id="split-ranges"
                  value={rangesInput}
                  onChange={(event) => {
                    setRangesInput(event.target.value);
                    setResult(null);
                    setError(null);
                  }}
                  placeholder="1-3, 5, 8-10"
                  inputMode="numeric"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={!file || inspecting}
                  aria-invalid={plan.ok ? undefined : true}
                />
              </Field>
            ) : null}

            {mode === 'every' ? (
              <Field
                label="Pages per file"
                htmlFor="split-chunk"
                hint={pageCount ? `The last file may be shorter. This PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}.` : 'Choose a PDF first.'}
              >
                <Input
                  id="split-chunk"
                  type="number"
                  min={1}
                  max={pageCount ?? undefined}
                  step={1}
                  value={chunkSize}
                  onChange={(event) => {
                    setChunkSize(event.target.value);
                    setResult(null);
                    setError(null);
                  }}
                  inputMode="numeric"
                  disabled={!file || inspecting}
                  aria-invalid={plan.ok ? undefined : true}
                />
              </Field>
            ) : null}

            {mode === 'each' ? (
              <p className="text-sm text-muted-foreground">Each page becomes its own PDF. Download them one by one or all together as a zip.</p>
            ) : null}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Keep original metadata</p>
                <p className="text-xs leading-relaxed text-muted-foreground">Copies the title, author and dates. Turn off to mark the files as made with OneApp.</p>
              </div>
              <Switch
                checked={keepMetadata}
                onCheckedChange={(value) => {
                  setKeepMetadata(value);
                  setResult(null);
                  setError(null);
                }}
                aria-label="Keep original metadata"
              />
            </div>

            {file && pageCount !== null ? (
              plan.ok ? (
                <p role="status" className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-sm">
                  {plan.outputs.length === 1 ? 'This creates 1 PDF.' : `This creates ${plan.outputs.length} PDFs.`}
                  {plan.outputs.length > 1 ? ' You can download them individually or as a zip.' : ''}
                </p>
              ) : (
                <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {plan.error}
                </p>
              )
            ) : null}
          </div>

          <Button size="wide" className="mt-3 w-full" onClick={() => void runSplit()} disabled={!plan.ok || busy || !file}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Scissors className="size-4" aria-hidden="true" />}
            {busy ? `Splitting… ${Math.round(progress * 100)}%` : 'Split PDF'}
          </Button>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Split files" actions={result ? <Badge tone="success">Ready</Badge> : null}>
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Splitting pages in a background worker… {Math.round(progress * 100)}%
            </div>
          ) : !result ? (
            <EmptyState>Choose a PDF, pick a split mode, then press Split. The new PDFs can be downloaded or shared here.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-5 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">
                    {result.length === 1 ? 'Your PDF is ready' : `${result.length} PDFs are ready`}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatBytes(result.reduce((sum, output) => sum + output.bytes.byteLength, 0))} total · built on this device
                  </p>
                </div>
                {result.length > 1 ? (
                  <Button variant="default" onClick={downloadZip}>
                    <Download className="size-4" aria-hidden="true" />
                    Download all (.zip)
                  </Button>
                ) : (
                  <DownloadButton data={single?.blob} filename={single?.name ?? 'split.pdf'} mime="application/pdf" variant="default" label="Download PDF" />
                )}
              </div>

              <ul className="max-h-[24rem] space-y-2 overflow-y-auto overscroll-contain pr-1">
                {result.map((output) => (
                  <li key={output.name} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold" title={output.name}>{output.name}</span>
                      <span className="text-xs text-muted-foreground">{formatBytes(output.bytes.byteLength)}</span>
                    </span>
                    <DownloadButton data={output.blob} filename={output.name} mime="application/pdf" iconOnly label={`Download ${output.name}`} />
                  </li>
                ))}
              </ul>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Everything is processed on this device; nothing is uploaded. Password-protected PDFs must be unlocked before splitting.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
