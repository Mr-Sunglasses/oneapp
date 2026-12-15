'use client';

import * as Comlink from 'comlink';
import { Camera, ImagePlus, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  formatReduction,
  IMAGE_FORMATS,
  IMAGE_FORMAT_LIST,
  imageOutputName,
  validateImageFile,
  type ImageFormat,
} from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { readSharedInput } from '@/lib/client/share-in';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { Segmented } from '@/components/ui/segmented';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type ConvertResult = { buffer: ArrayBuffer; mime: string; width: number; height: number };
type ImageWorkerApi = {
  convert(file: File, options: { format: ImageFormat; quality: number; wasmBase: string }): Promise<ConvertResult>;
};

export default function ImageConverterTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<ImageFormat>('webp');
  const [quality, setQuality] = useState(82);
  const [result, setResult] = useState<(ConvertResult & { blob: Blob; name: string; format: ImageFormat }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [shareNote, setShareNote] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const sharedLoadedRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<ImageWorkerApi> | null>(null);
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
      apiRef.current = Comlink.wrap<ImageWorkerApi>(worker);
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
    setError(null);
    setResult(null);
    setWarning(check.warning ?? null);
  }, []);

  const chooseManualFiles = useCallback(
    (files: File[]) => {
      setShareNote(null);
      chooseFiles(files);
    },
    [chooseFiles],
  );

  useEffect(() => {
    if (sharedLoadedRef.current) return;
    sharedLoadedRef.current = true;
    const id = new URLSearchParams(window.location.search).get(SHARE_QUERY_KEY);
    if (!id) return;
    if (!isValidShareId(id)) {
      setShareNote({ kind: 'error', text: 'The shared image link is not valid. Choose an image instead.' });
      return;
    }
    readSharedInput(id, config.basePath)
      .then((shared) => {
        const images = shared ? shared.files.filter((item) => shareFileKind(item) === 'image') : [];
        if (images.length === 0) {
          setShareNote({
            kind: 'error',
            text: shared
              ? 'The shared files did not include an image. Choose an image instead.'
              : 'The shared image is no longer available. Choose an image instead.',
          });
          return;
        }
        chooseFiles(images);
        setShareNote({
          kind: 'info',
          text:
            images.length > 1
              ? `Loaded ${images[0]!.name} from the share sheet. The converter handles one image at a time.`
              : `Loaded ${images[0]!.name} from the share sheet.`,
        });
      })
      .catch(() => {
        setShareNote({ kind: 'error', text: 'The shared image is no longer available. Choose an image instead.' });
      });
  }, [chooseFiles, config.basePath]);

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
      .convert(file, {
        format: debouncedFormat,
        quality: debouncedQuality,
        wasmBase: `${config.basePath}/wasm`,
      })
      .then((converted) => {
        if (request !== requestRef.current) return;
        const blob = new Blob([converted.buffer], { type: converted.mime });
        setResult({
          ...converted,
          blob,
          name: imageOutputName(file.name, debouncedFormat),
          format: debouncedFormat,
        });
      })
      .catch((caught) => {
        if (request !== requestRef.current) return;
        setResult(null);
        const reason = caught instanceof Error ? caught.message : '';
        setError(
          reason.includes('Could not load')
            ? 'The AVIF encoder could not be loaded. Try another format or reload the page.'
            : reason.includes('Image is too large')
              ? reason
              : 'This image could not be decoded in the browser. Try a PNG, JPEG or WebP version of it.',
        );
      })
      .finally(() => {
        if (request === requestRef.current) setBusy(false);
      });
  }, [file, debouncedFormat, debouncedQuality, nonce, config.basePath, getApi]);

  const formatInfo = IMAGE_FORMATS[format];
  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );
  const reduction = result && file ? formatReduction(file.size, result.blob.size) : null;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'converted'} mime={result?.mime} label="Download" />
          <ShareButton title="Converted image" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => setNonce((n) => n + 1)} disabled={!file || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? 'Converting…' : 'Convert again'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Image</h2>
          <FileDropzone
            accept="image/*"
            onFiles={chooseManualFiles}
            title={file ? file.name : 'Choose an image or take a photo'}
            hint={file ? `${formatBytes(file.size)} · choose another to replace it` : 'PNG, JPEG, WebP, AVIF, GIF or anything your browser can decode. Up to 25 MB.'}
            icon={<ImagePlus className="size-5" />}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring outline-none">
              <Camera className="size-4" aria-hidden="true" />
              Take photo
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(event) => {
                  chooseManualFiles(Array.from(event.target.files ?? []));
                  event.target.value = '';
                }}
              />
            </label>
            {file ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFile(null);
                  setResult(null);
                  setError(null);
                  setWarning(null);
                  setShareNote(null);
                }}
              >
                Remove image
              </Button>
            ) : null}
          </div>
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
          {warning ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {warning}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <p className="mb-1.5 text-sm font-semibold">Output format</p>
          <Segmented
            ariaLabel="Output image format"
            value={format}
            onChange={setFormat}
            options={IMAGE_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{formatInfo.note}</p>
          <div className="mt-4">
            <label htmlFor="image-quality" className="flex items-center justify-between text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{formatInfo.lossy ? quality : 'Lossless'}</span>
            </label>
            <input
              id="image-quality"
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              disabled={!formatInfo.lossy}
              onChange={(event) => setQuality(Number(event.target.value))}
              className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Smaller file</span>
              <span>Better quality</span>
            </div>
          </div>
          {file && originalUrl ? (
            <div className="mt-4 overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={originalUrl} alt="Original image preview" className="mx-auto max-h-48 w-auto max-w-full rounded-lg object-contain" />
              <p className="mt-1.5 truncate text-center text-xs text-muted-foreground">{file.name}</p>
            </div>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Converted image"
          actions={
            result ? (
              <>
                <Badge tone="primary">{IMAGE_FORMATS[result.format].label}</Badge>
                {reduction ? <Badge tone={reduction.saved ? 'success' : 'neutral'}>{reduction.label}</Badge> : null}
              </>
            ) : null
          }
        >
          {!file ? (
            <EmptyState>Choose an image on the left. The converted file appears here with its new size.</EmptyState>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : !result ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Converting in a background worker…
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                {outputUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={outputUrl} alt="Converted image preview" className="max-h-72 w-auto max-w-full rounded-lg object-contain" />
                ) : null}
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Output file</dt>
                  <dd className="mt-0.5 truncate font-semibold" title={result.name}>{result.name}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Size</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(result.blob.size)}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Dimensions</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{result.width} × {result.height}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Original</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(file.size)}</dd>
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
