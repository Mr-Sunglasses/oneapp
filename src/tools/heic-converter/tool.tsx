'use client';

import { ImageDown, LoaderCircle, TriangleAlert } from 'lucide-react';
import type { LibheifDecoder as LibheifDecoderInstance } from '@keeratita/heic-converter';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  buildHeicOptions,
  formatReduction,
  HEIC_FORMATS,
  HEIC_FORMAT_LIST,
  heicErrorCode,
  heicErrorMessage,
  heicOutputName,
  MAX_DIMENSION,
  validateHeicFile,
  type HeicFormat,
} from './logic';
import { assertBlobWithinPixelLimit } from '@/lib/image-dimensions';
import { useDebouncedValue } from '@/lib/client/hooks';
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
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

type ConvertedPhoto = {
  blob: Blob;
  mime: string;
  name: string;
  format: HeicFormat;
  width: number;
  height: number;
};

export default function HeicConverterTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<HeicFormat>('jpeg');
  const [quality, setQuality] = useState(90);
  const [maxWidth, setMaxWidth] = useState('');
  const [maxHeight, setMaxHeight] = useState('');
  const [result, setResult] = useState<ConvertedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requestRef = useRef(0);

  const chooseFiles = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    const check = validateHeicFile(next);
    if (!check.ok) {
      setFile(null);
      setResult(null);
      setError(check.error);
      setWarning(null);
      return;
    }
    setFile(next);
    setResult(null);
    setError(null);
    setWarning(check.warning ?? null);
  }, []);

  const removeFile = () => {
    setFile(null);
    setResult(null);
    setError(null);
    setWarning(null);
  };

  useEffect(() => {
    if (!result) {
      setOutputUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    setOutputUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const settings = useMemo(
    () => ({ format, quality, maxWidth, maxHeight }),
    [format, quality, maxWidth, maxHeight],
  );
  const debounced = useDebouncedValue(settings, 200);

  useEffect(() => {
    const request = ++requestRef.current;
    let cancelled = false;
    const controller = new AbortController();
    let decoder: LibheifDecoderInstance | null = null;
    let decoderFreed = false;
    const releaseDecoder = () => {
      if (!decoder || decoderFreed) return;
      decoderFreed = true;
      try {
        decoder.free();
      } catch {
        // The decoder is already gone; nothing else to release.
      }
    };
    if (!file) {
      setBusy(false);
      setProgress(0);
      return;
    }
    setBusy(true);
    setProgress(0);
    setError(null);
    setResult(null);

    const stopped = () => cancelled || controller.signal.aborted || request !== requestRef.current;

    (async () => {
      try {
        // HEIF/AVIF headers expose ispe dimensions; reject bombs before libheif allocates pixels.
        await assertBlobWithinPixelLimit(file, 'convert');
        if (stopped()) return;
        const { convertHeic, LibheifDecoder } = await import('@keeratita/heic-converter');
        if (stopped()) return;
        decoder = new LibheifDecoder({
          locateFile: () => `${config.basePath}/heic/heic-decoder.wasm`,
        });
        const options = buildHeicOptions(debounced);
        const blob = await convertHeic(file, {
          ...options,
          decoder,
          signal: controller.signal,
          onProgress: (percent) => {
            if (!stopped()) {
              setProgress(Math.min(100, Math.max(0, Math.round(percent))));
            }
          },
        });
        if (stopped()) return;
        let width = 0;
        let height = 0;
        try {
          if (typeof createImageBitmap === 'function') {
            const bitmap = await createImageBitmap(blob);
            width = bitmap.width;
            height = bitmap.height;
            bitmap.close();
          }
        } catch {
          // Dimensions are a nice-to-have; the preview and download still work.
        }
        if (stopped()) return;
        const info = HEIC_FORMATS[debounced.format];
        setResult({
          blob,
          mime: info.mime,
          name: heicOutputName(file.name, debounced.format),
          format: debounced.format,
          width,
          height,
        });
      } catch (caught) {
        if (stopped()) return;
        setResult(null);
        setError(
          caught instanceof Error && caught.message.includes('too large')
            ? caught.message
            : heicErrorMessage(heicErrorCode(caught)),
        );
      } finally {
        releaseDecoder();
        if (!stopped()) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      releaseDecoder();
    };
  }, [file, debounced, nonce, config.basePath]);

  const formatInfo = HEIC_FORMATS[format];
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
          <DownloadButton
            data={result?.blob ?? null}
            filename={result?.name ?? 'photo.jpg'}
            mime={result?.mime}
            label="Download"
          />
          <ShareButton title="Converted photo" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => setNonce((value) => value + 1)} disabled={!file || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? 'Converting…' : 'Convert again'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">HEIC photo</h2>
          <FileDropzone
            accept=".heic,.heif,image/heic,image/heif"
            onFiles={chooseFiles}
            title={file ? file.name : 'Choose a HEIC photo'}
            hint={
              file
                ? `${formatBytes(file.size)} · choose another to replace it`
                : 'HEIC or HEIF photos from an iPhone or Android camera. Up to 25 MB. Decoded on your device.'
            }
            icon={<ImageDown className="size-5" />}
          />
          {file ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 truncate text-xs text-muted-foreground">
                {file.name} · {formatBytes(file.size)}
              </p>
              <Button variant="ghost" onClick={removeFile}>
                Remove photo
              </Button>
            </div>
          ) : null}
          {warning ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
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
            options={HEIC_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{formatInfo.note}</p>

          <div className="mt-4">
            <label htmlFor="heic-quality" className="flex items-center justify-between text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">
                {formatInfo.lossy ? quality : 'Lossless'}
              </span>
            </label>
            <input
              id="heic-quality"
              type="range"
              min={1}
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

          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Max width (px)" htmlFor="heic-max-width">
              <Input
                id="heic-max-width"
                type="text"
                inputMode="numeric"
                value={maxWidth}
                maxLength={5}
                placeholder="Original"
                onChange={(event) => setMaxWidth(event.target.value.replace(/[^\d]/g, ''))}
                aria-describedby="heic-resize-hint"
              />
            </Field>
            <Field label="Max height (px)" htmlFor="heic-max-height">
              <Input
                id="heic-max-height"
                type="text"
                inputMode="numeric"
                value={maxHeight}
                maxLength={5}
                placeholder="Original"
                onChange={(event) => setMaxHeight(event.target.value.replace(/[^\d]/g, ''))}
                aria-describedby="heic-resize-hint"
              />
            </Field>
          </div>
          <p id="heic-resize-hint" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Leave both blank to keep the original size. Images are never upscaled; the largest size is {MAX_DIMENSION}px.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Converted photo"
          actions={
            result ? (
              <>
                <Badge tone="primary">{HEIC_FORMATS[result.format].label}</Badge>
                {reduction ? <Badge tone={reduction.saved ? 'success' : 'neutral'}>{reduction.label}</Badge> : null}
              </>
            ) : null
          }
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : !file ? (
            <EmptyState>
              Choose a HEIC photo on the left. The JPG, PNG or WebP copy appears here — ready to save or share.
            </EmptyState>
          ) : !result ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              <span role="status">Converting HEIC photo…</span>
              <div
                className="h-2 w-full max-w-56 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="Conversion progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs tabular-nums">{progress}%</span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
                {outputUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={outputUrl}
                    alt={`Converted ${HEIC_FORMATS[result.format].label} preview`}
                    className="max-h-72 w-auto max-w-full rounded-lg object-contain"
                  />
                ) : null}
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Output file</dt>
                  <dd className="mt-0.5 truncate font-semibold" title={result.name}>
                    {result.name}
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Size</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(result.blob.size)}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Dimensions</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {result.width > 0 && result.height > 0 ? `${result.width} × ${result.height}` : '—'}
                  </dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Original</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(file.size)}</dd>
                </div>
              </dl>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
