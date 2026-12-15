'use client';

import * as Comlink from 'comlink';
import { ImagePlus, LoaderCircle, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import meta from './meta';
import {
  clampQuality,
  isUsableRect,
  pixelBlockSize,
  previewSize,
  rectFromPoints,
  REDACT_FORMATS,
  REDACT_FORMAT_LIST,
  REDACT_MODES,
  REDACT_MODE_LIST,
  redactedName,
  sanitizeRects,
  validateImageFile,
  type RedactFormat,
  type RedactMode,
  type Rect,
} from './logic';
import { assertBlobWithinPixelLimit, assertWithinPixelLimit } from '@/lib/image-dimensions';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { Segmented } from '@/components/ui/segmented';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type RedactResult = { buffer: ArrayBuffer; mime: string; width: number; height: number };
type RedactorWorkerApi = {
  redact(
    file: File,
    options: {
      rects: Rect[];
      mode: RedactMode;
      blockSize: number;
      format: RedactFormat;
      quality: number;
    },
  ): Promise<RedactResult>;
};

type ReadyResult = { blob: Blob; mime: string; width: number; height: number; name: string; format: RedactFormat };
type Size = { width: number; height: number };
type Point = { x: number; y: number };

export default function ImageRedactorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [preview, setPreview] = useState<Size | null>(null);
  const [rects, setRects] = useState<Rect[]>([]);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [mode, setMode] = useState<RedactMode>('black');
  const [format, setFormat] = useState<RedactFormat>('png');
  const [quality, setQuality] = useState(88);
  const [result, setResult] = useState<ReadyResult | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [appliedSignature, setAppliedSignature] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startRef = useRef<Point | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<RedactorWorkerApi> | null>(null);
  const exportRequestRef = useRef(0);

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
      apiRef.current = Comlink.wrap<RedactorWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let current: ImageBitmap | null = null;
    setBitmap(null);
    setPreview(null);
    setRects([]);
    setDraft(null);
    setResult(null);
    setAppliedSignature(null);
    setApplying(false);
    setError(null);
    setWarning(null);
    startRef.current = null;
    if (!file) {
      setLoading(false);
      return;
    }
    setLoading(true);
    exportRequestRef.current += 1;
    (async () => {
      try {
        await assertBlobWithinPixelLimit(file, 'redact');
        const image = await createImageBitmap(file);
        if (cancelled) {
          image.close();
          return;
        }
        try {
          assertWithinPixelLimit(image.width, image.height, 'redact');
        } catch (caught) {
          image.close();
          throw caught;
        }
        current = image;
        setBitmap(image);
        setPreview(previewSize(image.width, image.height));
        setLoading(false);
      } catch (caught) {
        if (cancelled) return;
        const reason = caught instanceof Error ? caught.message : '';
        setError(
          reason.includes('too large')
            ? reason
            : 'This image could not be decoded in the browser. Try a PNG, JPEG or WebP version of it.',
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      current?.close();
    };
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !bitmap || !preview) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, preview.width, preview.height);
    context.drawImage(bitmap, 0, 0, preview.width, preview.height);

    const scaleX = preview.width / bitmap.width;
    const scaleY = preview.height / bitmap.height;
    const lineWidth = Math.max(1, Math.round(preview.width / 400));
    const drawRect = (rect: Rect, dashed: boolean) => {
      const x = rect.x * scaleX;
      const y = rect.y * scaleY;
      const width = rect.width * scaleX;
      const height = rect.height * scaleY;
      if (width < 1 || height < 1) return;
      context.fillStyle = mode === 'black' ? 'rgba(0, 0, 0, 0.62)' : 'rgba(239, 68, 68, 0.38)';
      context.fillRect(x, y, width, height);
      context.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      context.lineWidth = lineWidth;
      context.setLineDash(dashed ? [lineWidth * 2, lineWidth * 1.5] : []);
      context.strokeRect(x, y, width, height);
    };

    for (const rect of rects) drawRect(rect, false);
    if (draft) drawRect(draft, true);
    context.setLineDash([]);
  }, [bitmap, preview, rects, draft, mode]);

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
    setWarning(check.warning ?? null);
  }, []);

  const removeImage = () => {
    exportRequestRef.current += 1;
    setFile(null);
    setLoading(false);
    setApplying(false);
  };

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const naturalWidth = bitmap?.width ?? 0;
    const naturalHeight = bitmap?.height ?? 0;
    if (bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.min(naturalWidth, Math.max(0, ((event.clientX - bounds.left) / bounds.width) * naturalWidth)),
      y: Math.min(naturalHeight, Math.max(0, ((event.clientY - bounds.top) / bounds.height) * naturalHeight)),
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!bitmap || applying) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    startRef.current = point;
    setDraft({ x: point.x, y: point.y, width: 0, height: 0 });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = startRef.current;
    if (!start) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    setDraft(rectFromPoints(start.x, start.y, point.x, point.y));
  };

  const finishGesture = (event: ReactPointerEvent<HTMLCanvasElement>, keep: boolean) => {
    const start = startRef.current;
    startRef.current = null;
    setDraft(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!keep || !start) return;
    const point = pointFromEvent(event);
    const rect = rectFromPoints(start.x, start.y, point.x, point.y);
    if (!isUsableRect(rect)) return;
    setRects((current) => [...current, rect]);
    setError(null);
  };

  const undo = () => {
    setRects((current) => current.slice(0, -1));
  };

  const clearRects = () => {
    setRects([]);
    setDraft(null);
    startRef.current = null;
  };

  const currentSignature = JSON.stringify({ rects, mode, format, quality });
  const stale = result !== null && appliedSignature !== null && appliedSignature !== currentSignature;

  const applyRedaction = async () => {
    if (!file || !bitmap) return;
    const usable = sanitizeRects(rects, bitmap.width, bitmap.height);
    if (usable.length === 0) {
      setError('Draw at least one box over the private details first.');
      return;
    }
    const request = ++exportRequestRef.current;
    const signature = currentSignature;
    setApplying(true);
    setError(null);
    try {
      const redacted = await getApi().redact(file, {
        rects: usable,
        mode,
        blockSize: pixelBlockSize(bitmap.width, bitmap.height),
        format,
        quality: clampQuality(quality),
      });
      if (request !== exportRequestRef.current) return;
      const blob = new Blob([redacted.buffer], { type: redacted.mime });
      setResult({
        blob,
        mime: redacted.mime,
        width: redacted.width,
        height: redacted.height,
        name: redactedName(file.name, format),
        format,
      });
      setAppliedSignature(signature);
    } catch (caught) {
      if (request !== exportRequestRef.current) return;
      setResult(null);
      const reason = caught instanceof Error ? caught.message : '';
      setError(
        reason.includes('too large') ||
          reason.includes('could not be decoded') ||
          reason.includes('could not encode') ||
          reason.includes('at least one')
          ? reason
          : 'This image could not be redacted in the browser. Try a smaller image or another format.',
      );
    } finally {
      if (request === exportRequestRef.current) setApplying(false);
    }
  };

  const formatInfo = REDACT_FORMATS[format];
  const modeInfo = REDACT_MODES[mode];
  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'redacted'} mime={result?.mime} label="Download" />
          <ShareButton title="Redacted image" file={outputFile} filename={result?.name} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Image</h2>
          <FileDropzone
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
            onFiles={chooseFiles}
            compact={Boolean(file)}
            title={file ? file.name : 'Choose an image'}
            hint={file ? `${formatBytes(file.size)} · choose another to replace it` : 'PNG, JPEG, WebP, AVIF or GIF. Up to 25 MB.'}
            icon={<ImagePlus className="size-5" />}
          />
          {file ? (
            <div className="mt-2">
              <Button variant="ghost" onClick={removeImage}>
                Remove image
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
          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {file && bitmap && preview ? (
            <div className="mt-4 min-w-0">
              <div className="overflow-hidden rounded-xl border border-border bg-muted/30 p-1">
                <canvas
                  ref={canvasRef}
                  width={preview.width}
                  height={preview.height}
                  className="block h-auto w-full max-w-full touch-none rounded-lg bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] select-none dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]"
                  aria-label="Photo preview. Drag across the image to draw a redaction box."
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={(event) => finishGesture(event, true)}
                  onPointerCancel={(event) => finishGesture(event, false)}
                >
                  Your browser does not support the interactive preview.
                </canvas>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Drag across the photo to draw a box over anything private. Works with touch, pen and mouse. On a phone,
                swiping on the photo draws instead of scrolling the page.
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground" role="status">
                  {rects.length} {rects.length === 1 ? 'box' : 'boxes'} drawn
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={undo} disabled={rects.length === 0 || applying}>
                    <Undo2 className="size-4" aria-hidden="true" />
                    Undo
                  </Button>
                  <Button variant="outline" onClick={clearRects} disabled={rects.length === 0 || applying}>
                    <Trash2 className="size-4" aria-hidden="true" />
                    Clear
                  </Button>
                </div>
              </div>
            </div>
          ) : file && loading ? (
            <div className="mt-4 flex min-h-44 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Preparing the preview…
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Redaction</h2>
          <p className="mb-1.5 text-sm font-semibold">Style</p>
          <Segmented
            ariaLabel="Redaction style"
            value={mode}
            onChange={setMode}
            options={REDACT_MODE_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{modeInfo.note}</p>

          <p className="mt-4 mb-1.5 text-sm font-semibold">Output format</p>
          <Segmented
            ariaLabel="Output image format"
            value={format}
            onChange={setFormat}
            options={REDACT_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />

          <div className="mt-4">
            <label htmlFor="redact-quality" className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">
                {formatInfo.lossy ? quality : 'Lossless'}
              </span>
            </label>
            <input
              id="redact-quality"
              type="range"
              min={30}
              max={95}
              step={1}
              value={quality}
              disabled={!formatInfo.lossy}
              onChange={(event) => setQuality(clampQuality(Number(event.target.value)))}
              className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
            />
          </div>

          <div className="mt-4">
            <Button
              className="w-full"
              onClick={() => void applyRedaction()}
              disabled={!file || !bitmap || rects.length === 0 || applying}
            >
              {applying ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {applying ? 'Applying…' : 'Apply redactions'}
            </Button>
          </div>

          <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Always check the result before sharing. Blur and pixelation are approximate, and low-resolution images may
            still reveal details. Use solid black bars for anything sensitive.
          </p>
          <p className="mt-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Redactions are flattened into a new image in a background worker, in the original resolution. The original
            file is never modified and nothing is uploaded.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Redacted image"
          actions={
            result ? (
              <>
                <Badge tone="primary">{REDACT_FORMATS[result.format].label}</Badge>
                <Badge tone={stale ? 'warning' : 'success'}>{stale ? 'Changes not applied' : `${result.width} × ${result.height}`}</Badge>
              </>
            ) : null
          }
        >
          {!file ? (
            <EmptyState>Choose an image on the left, then drag boxes over the details you want to hide.</EmptyState>
          ) : !result ? (
            <EmptyState>
              Draw one or more boxes on the photo, then press{' '}
              <span className="font-semibold text-foreground">Apply redactions</span> to see the cleaned image here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                {outputUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={outputUrl} alt="Redacted image preview" className="max-h-72 w-auto max-w-full rounded-lg object-contain" />
                ) : null}
              </div>
              {stale ? (
                <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  You changed the boxes or options. Press Apply redactions again to update this file.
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
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Size</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(result.blob.size)}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Boxes drawn</dt>
                  <dd className="mt-0.5 font-semibold">{rects.length}</dd>
                </div>
              </dl>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
