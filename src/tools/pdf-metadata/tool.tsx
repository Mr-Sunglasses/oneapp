'use client';

import * as Comlink from 'comlink';
import { FileText, LoaderCircle, RotateCcw, Save, Tags, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  FIELD_DEFINITIONS,
  emptyMetadataFields,
  formatMetadataDate,
  hasMetadata,
  metadataChanges,
  normalizeFields,
  outputPdfName,
  stripPlan,
  validatePdfFile,
  type MetadataChange,
  type MetadataFields,
} from './logic';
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
import { Switch } from '@/components/ui/switch';

type MetadataInfo = MetadataFields & {
  pageCount: number;
  creationDate: Date | null;
  modificationDate: Date | null;
};

type PdfWorkerApi = {
  inspect(data: ArrayBuffer): Promise<MetadataInfo>;
  update(data: ArrayBuffer, fields: MetadataFields, stripAll: boolean): Promise<ArrayBuffer>;
};

type LoadedMetadata = {
  pageCount: number;
  fields: MetadataFields;
  creationDate: Date | null;
  modificationDate: Date | null;
};

type Result = {
  blob: Blob;
  name: string;
  size: number;
  changes: MetadataChange[];
  stripped: boolean;
};

function pdfErrorMessage(caught: unknown): string {
  const message = caught instanceof Error ? caught.message.toLowerCase() : '';
  if (message.includes('encrypt') || message.includes('password')) {
    return 'This PDF is password-protected. Unlock it first, then try again.';
  }
  return 'Could not read that PDF. It may be damaged or not a real PDF.';
}

function toFields(info: MetadataInfo): MetadataFields {
  return normalizeFields({
    title: info.title,
    author: info.author,
    subject: info.subject,
    keywords: info.keywords,
    creator: info.creator,
    producer: info.producer,
  });
}

export default function PdfMetadataTool() {
  const [file, setFile] = useState<File | null>(null);
  const [original, setOriginal] = useState<LoadedMetadata | null>(null);
  const [fields, setFields] = useState<MetadataFields>(emptyMetadataFields());
  const [stripAll, setStripAll] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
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
    setError(null);
    setResult(null);
    setOriginal(null);
    setStripAll(false);
    const check = validatePdfFile(next);
    if (!check.ok) {
      setFile(null);
      setFileError(check.error);
      return;
    }
    setFile(next);
    setInspecting(true);
    try {
      const data = await next.arrayBuffer();
      const info = await getApi().inspect(Comlink.transfer(data, [data]));
      if (seq !== inspectSeqRef.current) return;
      const loaded: LoadedMetadata = {
        pageCount: info.pageCount,
        fields: toFields(info),
        creationDate: info.creationDate,
        modificationDate: info.modificationDate,
      };
      setOriginal(loaded);
      setFields(loaded.fields);
    } catch (caught) {
      if (seq !== inspectSeqRef.current) return;
      setFile(null);
      setFileError(pdfErrorMessage(caught));
    } finally {
      if (seq === inspectSeqRef.current) setInspecting(false);
    }
  };

  const targetFields = stripAll ? emptyMetadataFields() : normalizeFields(fields);
  const pendingChanges = original ? metadataChanges(original.fields, targetFields) : [];
  const canApply = Boolean(file) && Boolean(original) && !busy && (stripAll || pendingChanges.length > 0);

  const runUpdate = async () => {
    if (!file || !original || !canApply) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = await file.arrayBuffer();
      const output = await getApi().update(Comlink.transfer(data, [data]), targetFields, stripAll);
      setResult({
        blob: new Blob([output], { type: 'application/pdf' }),
        name: outputPdfName(file.name, stripAll),
        size: output.byteLength,
        changes: metadataChanges(original.fields, targetFields),
        stripped: stripAll,
      });
    } catch (caught) {
      setError(pdfErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const resetFields = () => {
    if (!original) return;
    setFields(original.fields);
    setStripAll(false);
    setResult(null);
    setError(null);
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
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'metadata.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="PDF metadata" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void runUpdate()} disabled={!canApply}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            {busy ? 'Saving…' : 'Apply'}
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
            title={file ? 'Choose a different PDF' : 'Choose a PDF'}
            hint="One PDF up to 50 MB. Metadata is read and written on this device."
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
              Reading document properties…
            </p>
          ) : null}
          {original ? (
            <dl className="mt-3 grid min-w-0 gap-2 text-sm sm:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">Pages</dt>
                <dd className="font-semibold tabular-nums">{original.pageCount}</dd>
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">Document metadata</dt>
                <dd className="font-semibold">
                  {hasMetadata(original.fields) || original.creationDate || original.modificationDate ? 'Present' : 'None found'}
                </dd>
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">Created</dt>
                <dd className="text-sm font-semibold">{formatMetadataDate(original.creationDate)}</dd>
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">Modified</dt>
                <dd className="text-sm font-semibold">{formatMetadataDate(original.modificationDate)}</dd>
              </div>
            </dl>
          ) : null}
          {fileError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}
        </section>

        {original ? (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Document properties</h2>

            <div className="grid gap-3 sm:grid-cols-2">
              {FIELD_DEFINITIONS.map(({ key, label, hint }) => (
                <Field
                  key={key}
                  label={label}
                  htmlFor={`pdf-meta-${key}`}
                  hint={hint ?? (stripAll ? 'Will be cleared.' : undefined)}
                  className={key === 'keywords' ? 'sm:col-span-2' : undefined}
                >
                  <Input
                    id={`pdf-meta-${key}`}
                    value={stripAll ? '' : fields[key]}
                    onChange={(event) => {
                      setFields((current) => ({ ...current, [key]: event.target.value }));
                      setResult(null);
                      setError(null);
                    }}
                    placeholder={stripAll ? 'Cleared when you apply' : `Add a ${label.toLowerCase()}…`}
                    disabled={stripAll || busy}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </Field>
              ))}
            </div>

            <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-border bg-background/60 p-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Tags className="size-4 text-primary" aria-hidden="true" />
                  Strip all metadata
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Clears the six properties above and resets both dates to 1 Jan 1970. Some PDFs also carry XMP metadata,
                  which this tool does not edit.
                </p>
              </div>
              <Switch
                checked={stripAll}
                onCheckedChange={(value) => {
                  setStripAll(value);
                  setResult(null);
                  setError(null);
                }}
                aria-label="Strip all metadata"
              />
            </div>

            {stripAll ? (
              <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                Applying now writes a cleaned copy. The original file stays as it is.
              </p>
            ) : pendingChanges.length > 0 ? (
              <p role="status" className="mt-3 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-sm">
                {pendingChanges.length} change{pendingChanges.length === 1 ? '' : 's'} not saved yet:{' '}
                {pendingChanges.map((change) => change.label).join(', ')}.
              </p>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Edit a field or turn on Strip all metadata to make a new copy.</p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" onClick={resetFields} disabled={busy || (stripAll === false && pendingChanges.length === 0)}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset
              </Button>
              <Button className="flex-1" onClick={() => void runUpdate()} disabled={!canApply}>
                {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
                {busy ? 'Saving…' : stripAll ? 'Strip and save' : 'Apply changes'}
              </Button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Stripping uses empty values and the Unix epoch (1 Jan 1970). Writers and readers may still show cached
              metadata until the file is reopened.
            </p>
          </section>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Before and after"
          actions={result ? <Badge tone="success">Ready</Badge> : null}
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Writing metadata in a background worker…
            </div>
          ) : !result ? (
            <EmptyState>Choose a PDF to see its title, author and dates. Edit the fields, then apply to save a copy.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">
                    {result.stripped ? 'Metadata stripped' : 'Metadata updated'}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {file ? `From ${file.name} · ` : ''}
                    {formatBytes(result.size)}
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>

              {result.changes.length > 0 ? (
                <ul className="space-y-2">
                  {result.changes.map((change) => (
                    <li key={change.field} className="rounded-xl border border-border bg-background/60 p-3 text-sm">
                      <p className="font-semibold text-foreground">{change.label}</p>
                      <p className="mt-0.5 break-words text-muted-foreground">
                        <span className="line-through">{change.before}</span>
                        <span aria-hidden="true"> → </span>
                        <span className={change.cleared ? 'font-medium text-amber-700 dark:text-amber-300' : 'font-medium text-foreground'}>
                          {change.after}
                        </span>
                      </p>
                    </li>
                  ))}
                  {result.stripped ? (
                    <li className="rounded-xl border border-border bg-background/60 p-3 text-sm">
                      <p className="font-semibold text-foreground">Dates</p>
                      <p className="mt-0.5 text-muted-foreground">
                        <span className="line-through">
                          {formatMetadataDate(original?.creationDate ?? null)} / {formatMetadataDate(original?.modificationDate ?? null)}
                        </span>
                        <span aria-hidden="true"> → </span>
                        <span className="font-medium text-foreground">{formatMetadataDate(stripPlan().creationDate)}</span>
                      </p>
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Dates were reset; no text fields needed clearing.</p>
              )}

              <p className="text-xs leading-relaxed text-muted-foreground">
                The original PDF was not changed. Everything happens on this device; nothing is uploaded.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
