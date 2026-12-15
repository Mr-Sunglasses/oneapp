'use client';

import * as Comlink from 'comlink';
import { Camera, ImagePlus, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  clampQuality,
  COMPRESS_FORMATS,
  COMPRESS_FORMAT_LIST,
  compressedName,
  formatSavings,
  MAX_QUALITY,
  MIN_QUALITY,
  validateImageFile,
  type CompressFormat,
} from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { Segmented } from '@/components/ui/segmented';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type CompressResult = { buffer: ArrayBuffer; mime: string; width: number; height: number };
type CompressorWorkerApi = {
  compress(file: File, options: { format: CompressFormat; quality: number }): Promise<CompressResult>;
};

type ReadyResult = { blob: Blob; mime: string; width: number; height: number; name: string; format: CompressFormat };

export default function ImageCompressorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<CompressFormat>('webp');
  const [quality, setQuality] = useState(78);
  const [result, setResult] = useState<ReadyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<CompressorWorkerApi> | null>(null);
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
      apiRef.current = Comlink.wrap<CompressorWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const chooseFiles = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    const check = validateImageFile(next);
    if (!check.ok) {
      setError(check.error);
      setWarning(null);
      return;
    }
    setFile(next);
    setResult(null);
    setError(null);
    setWarning(check.warning ?? null);
  }, []);

  useEffect(() => {
    if (!file) {
      setOriginalUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setOriginalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!result) {
      setOutputUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    setOutputUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const debouncedQuality = useDebouncedValue(quality, 250);
  const debouncedFormat = useDebouncedValue(format, 60);

  useEffect(() => {
    if (!file) return;
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    getApi()
      .compress(file, { format: debouncedFormat, quality: debouncedQuality })
      .then((compressed) => {
        if (request !== requestRef.current) return;
        const blob = new Blob([compressed.buffer], { type: compressed.mime });
        setResult({
          blob,
          mime: compressed.mime,
          width: compressed.width,
          height: compressed.height,
          name: compressedName(file.name, debouncedFormat),
          format: debouncedFormat,
        });
      })
      .catch((caught) => {
        if (request !== requestRef.current) return;
        setResult(null);
        const reason = caught instanceof Error ? caught.message : '';
        setError(
          reason.includes('too large') || reason.includes('could not be decoded')
            ? reason
            : 'This image could not be compressed in the browser. Try another image or output format.',
        );
      })
      .finally(() => {
        if (request === requestRef.current) setBusy(false);
      });
  }, [file, debouncedFormat, debouncedQuality, getApi]);

  const formatInfo = COMPRESS_FORMATS[format];
  const savings = result && file ? formatSavings(file.size, result.blob.size) : null;
  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );

  const removeImage = () => {
    requestRef.current += 1;
    setFile(null);
    setResult(null);
    setBusy(false);
    setError(null);
    setWarning(null);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'compressed'} mime={result?.mime} label="Download" />
          <ShareButton title="Compressed image" file={outputFile} filename={result?.name} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Image</h2>
          <FileDropzone
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
            onFiles={chooseFiles}
            title={file ? file.name : 'Choose an image or take a photo'}
            hint={
              file
                ? `${formatBytes(file.size)} · choose another to replace it`
                : 'PNG, JPEG, WebP, AVIF or GIF. Up to 25 MB.'
            }
            icon={<ImagePlus className="size-5" />}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring outline-none">
              <Camera className="size-4" aria-hidden="true" />
              Take photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
                capture="environment"
                className="sr-only"
                onChange={(event) => {
                  chooseFiles(Array.from(event.target.files ?? []));
                  event.target.value = '';
                }}
              />
            </label>
            {file ? (
              <Button variant="ghost" onClick={removeImage}>
                Remove image
              </Button>
            ) : null}
          </div>
          {warning ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {warning}
            </p>
          ) : null}
          {!file && error ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Compression</h2>
          <p className="mb-1.5 text-sm font-semibold">Output format</p>
          <Segmented
            ariaLabel="Output image format"
            value={format}
            onChange={setFormat}
            options={COMPRESS_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{formatInfo.note}</p>
          <div className="mt-4">
            <label htmlFor="compress-quality" className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">
                {formatInfo.lossy ? quality : 'Lossless'}
              </span>
            </label>
            <input
              id="compress-quality"
              type="range"
              min={MIN_QUALITY}
              max={MAX_QUALITY}
              step={1}
              value={quality}
              disabled={!formatInfo.lossy}
              onChange={(event) => setQuality(clampQuality(Number(event.target.value)))}
              className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Smaller file</span>
              <span>Better quality</span>
            </div>
          </div>
          <p className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            The image is re-encoded once at this quality. Use WebP for the biggest savings, or PNG when you need a
            pixel-perfect copy.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Compressed image"
          actions={
            result ? (
              <>
                <Badge tone="primary">{COMPRESS_FORMATS[result.format].label}</Badge>
                {savings ? <Badge tone={savings.saved ? 'success' : 'warning'}>{savings.label}</Badge> : null}
              </>
            ) : null
          }
        >
          {!file ? (
            <EmptyState>Choose an image on the left. Its compressed size and a preview appear here.</EmptyState>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : !result ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Compressing in a background worker…
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <figure className="min-w-0">
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40 p-1.5">
                    {originalUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={originalUrl} alt="Original image" className="max-h-full w-auto max-w-full object-contain" />
                    ) : null}
                  </div>
                  <figcaption className="mt-1 truncate text-center text-xs text-muted-foreground">
                    Original · {formatBytes(file.size)}
                  </figcaption>
                </figure>
                <figure className="min-w-0">
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40 p-1.5">
                    {outputUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={outputUrl} alt="Compressed image" className="max-h-full w-auto max-w-full object-contain" />
                    ) : null}
                  </div>
                  <figcaption className="mt-1 truncate text-center text-xs text-muted-foreground">
                    Compressed · {formatBytes(result.blob.size)}
                  </figcaption>
                </figure>
              </div>

              {savings ? (
                <p
                  className={
                    savings.saved
                      ? 'rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200'
                      : savings.bytes < 0
                        ? 'rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200'
                        : 'rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground'
                  }
                  role="status"
                >
                  {savings.bytes > 0
                    ? `Saved ${formatBytes(savings.bytes)} (${savings.percent}%).`
                    : savings.bytes < 0
                      ? `This file is ${formatBytes(Math.abs(savings.bytes))} larger than the original. Try WebP or a lower quality.`
                      : 'This output is about the same size as the original.'}
                </p>
              ) : null}

              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Output file</dt>
                  <dd className="mt-0.5 truncate font-semibold" title={result.name}>{result.name}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Dimensions</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{result.width} × {result.height}</dd>
                </div>
              </dl>

              {busy ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  Updating for new options…
                </p>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
