'use client';

import * as Comlink from 'comlink';
import { FlipHorizontal2, FlipVertical2, ImagePlus, LoaderCircle, RotateCcw, RotateCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactCrop, { type Crop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import meta from './meta';
import {
  ASPECT_PRESETS,
  ASPECTS,
  centerCropPercent,
  clampQuality,
  CROP_FORMATS,
  CROP_FORMAT_LIST,
  croppedName,
  percentCropToPixels,
  rotateBy,
  validateImageFile,
  type AspectPreset,
  type CropFormat,
  type FlipState,
  type PixelRect,
  type Rotation,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { Segmented } from '@/components/ui/segmented';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type PreviewResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  transformedWidth: number;
  transformedHeight: number;
};
type ExportResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
};
type CropWorkerApi = {
  preview(
    file: File,
    options: { rotation: Rotation; flipHorizontal: boolean; flipVertical: boolean },
  ): Promise<PreviewResult>;
  exportImage(
    file: File,
    options: {
      rotation: Rotation;
      flipHorizontal: boolean;
      flipVertical: boolean;
      crop: PixelRect;
      format: CropFormat;
      quality: number;
    },
  ): Promise<ExportResult>;
};

type PreviewState = {
  blob: Blob;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
};

type ReadyResult = { blob: Blob; mime: string; width: number; height: number; name: string; format: CropFormat };

const FULL_CROP: Crop = { unit: '%', x: 0, y: 0, width: 100, height: 100 };

export default function ImageCropRotateTool() {
  const [file, setFile] = useState<File | null>(null);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [flip, setFlip] = useState<FlipState>({ horizontal: false, vertical: false });
  const [aspect, setAspect] = useState<AspectPreset>('free');
  const [crop, setCrop] = useState<Crop>(FULL_CROP);
  const [format, setFormat] = useState<CropFormat>('png');
  const [quality, setQuality] = useState(88);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [result, setResult] = useState<ReadyResult | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<CropWorkerApi> | null>(null);
  const previewRequestRef = useRef(0);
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
      apiRef.current = Comlink.wrap<CropWorkerApi>(worker);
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
    exportRequestRef.current += 1;
    setFile(next);
    setRotation(0);
    setFlip({ horizontal: false, vertical: false });
    setAspect('free');
    setCrop({ ...FULL_CROP });
    setPreview(null);
    setResult(null);
    setApplying(false);
    setError(null);
    setWarning(check.warning ?? null);
  }, []);

  const removeImage = () => {
    exportRequestRef.current += 1;
    previewRequestRef.current += 1;
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setWarning(null);
    setPreparing(false);
    setApplying(false);
  };

  useEffect(() => {
    if (!preview) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(preview.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [preview]);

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
    if (!file) return;
    const request = ++previewRequestRef.current;
    setPreparing(true);
    setResult(null);
    setError(null);
    getApi()
      .preview(file, { rotation, flipHorizontal: flip.horizontal, flipVertical: flip.vertical })
      .then((res) => {
        if (request !== previewRequestRef.current) return;
        const blob = new Blob([res.buffer], { type: res.mime });
        setPreview({
          blob,
          width: res.transformedWidth,
          height: res.transformedHeight,
          originalWidth: res.originalWidth,
          originalHeight: res.originalHeight,
        });
      })
      .catch((caught) => {
        if (request !== previewRequestRef.current) return;
        setPreview(null);
        const reason = caught instanceof Error ? caught.message : '';
        setError(
          reason.includes('too large') || reason.includes('could not be decoded')
            ? reason
            : 'This image could not be prepared in the browser. Try another image.',
        );
      })
      .finally(() => {
        if (request === previewRequestRef.current) setPreparing(false);
      });
  }, [file, rotation, flip.horizontal, flip.vertical, getApi]);

  const cropPixels = preview ? percentCropToPixels(crop, preview.width, preview.height) : null;

  // Reset the selection whenever the image preview or the aspect preset changes,
  // so the crop box always matches the transformed image.
  useEffect(() => {
    if (!preview) return;
    setCrop({ unit: '%', ...centerCropPercent(ASPECTS[aspect], preview.width, preview.height) });
  }, [aspect, preview]);

  const changeAspect = (next: AspectPreset) => {
    setAspect(next);
  };

  const rotate = (direction: 'left' | 'right') => {
    exportRequestRef.current += 1;
    setApplying(false);
    setRotation((current) => rotateBy(current, direction));
  };

  const toggleFlip = (key: keyof FlipState) => {
    exportRequestRef.current += 1;
    setApplying(false);
    setFlip((current) => ({ ...current, [key]: !current[key] }));
  };

  const resetAll = () => {
    exportRequestRef.current += 1;
    setRotation(0);
    setFlip({ horizontal: false, vertical: false });
    setAspect('free');
    setCrop({ ...FULL_CROP });
    setResult(null);
    setApplying(false);
    setError(null);
  };

  const applyCrop = async () => {
    if (!file || !preview || !cropPixels) return;
    if (cropPixels.width < 2 || cropPixels.height < 2) {
      setError('Choose a larger crop area.');
      return;
    }
    const request = ++exportRequestRef.current;
    setApplying(true);
    setError(null);
    try {
      const exported = await getApi().exportImage(file, {
        rotation,
        flipHorizontal: flip.horizontal,
        flipVertical: flip.vertical,
        crop: cropPixels,
        format,
        quality: clampQuality(quality),
      });
      if (request !== exportRequestRef.current) return;
      const blob = new Blob([exported.buffer], { type: exported.mime });
      setResult({
        blob,
        mime: exported.mime,
        width: exported.width,
        height: exported.height,
        name: croppedName(file.name, format),
        format,
      });
    } catch (caught) {
      if (request !== exportRequestRef.current) return;
      setResult(null);
      const reason = caught instanceof Error ? caught.message : '';
      setError(
        reason.includes('too large') ||
          reason.includes('could not be decoded') ||
          reason.includes('could not encode')
          ? reason
          : 'This image could not be cropped in the browser. Try a smaller image or another format.',
      );
    } finally {
      if (request === exportRequestRef.current) setApplying(false);
    }
  };

  const formatInfo = CROP_FORMATS[format];
  const aspectValue = ASPECTS[aspect] ?? undefined;
  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'cropped'} mime={result?.mime} label="Download" />
          <ShareButton title="Cropped image" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={resetAll} disabled={!file}>
            Reset
          </Button>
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

          {file && previewUrl ? (
            <div className="mt-4 min-w-0">
              <div className="flex min-w-0 justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-3 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                <ReactCrop
                  crop={crop}
                  onChange={(_, percentCrop) => setCrop(percentCrop)}
                  aspect={aspectValue}
                  keepSelection
                  minWidth={8}
                  minHeight={8}
                  ruleOfThirds
                  className="max-w-full"
                  style={{ maxHeight: '55vh' }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewUrl}
                    alt="Image to crop, rotate or flip"
                    className="max-h-[55vh] w-auto max-w-full object-contain"
                    draggable={false}
                  />
                </ReactCrop>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span role="status" className="flex items-center gap-1.5">
                  {preparing ? (
                    <>
                      <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                      Updating preview…
                    </>
                  ) : cropPixels && preview ? (
                    <>
                      Crop area {cropPixels.width} × {cropPixels.height} px · image {preview.width} × {preview.height} px
                    </>
                  ) : null}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                Drag the crop box or its corner handles. On a phone you can drag with one finger; the photo is never
                uploaded.
              </p>
            </div>
          ) : file && preparing ? (
            <div className="mt-4 flex min-h-44 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Preparing the preview in a background worker…
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Transform</h2>
          <p className="mb-1.5 text-sm font-semibold">Aspect ratio</p>
          <Segmented ariaLabel="Crop aspect ratio" value={aspect} onChange={changeAspect} options={ASPECT_PRESETS} />

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-auto min-h-11 w-full flex-col gap-1 px-2 py-2 text-xs"
              onClick={() => rotate('left')}
              disabled={!file}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Rotate left
            </Button>
            <Button
              variant="outline"
              className="h-auto min-h-11 w-full flex-col gap-1 px-2 py-2 text-xs"
              onClick={() => rotate('right')}
              disabled={!file}
            >
              <RotateCw className="size-4" aria-hidden="true" />
              Rotate right
            </Button>
            <Button
              variant={flip.horizontal ? 'default' : 'outline'}
              aria-pressed={flip.horizontal}
              className="h-auto min-h-11 w-full flex-col gap-1 px-2 py-2 text-xs"
              onClick={() => toggleFlip('horizontal')}
              disabled={!file}
            >
              <FlipHorizontal2 className="size-4" aria-hidden="true" />
              Flip horizontal
            </Button>
            <Button
              variant={flip.vertical ? 'default' : 'outline'}
              aria-pressed={flip.vertical}
              className="h-auto min-h-11 w-full flex-col gap-1 px-2 py-2 text-xs"
              onClick={() => toggleFlip('vertical')}
              disabled={!file}
            >
              <FlipVertical2 className="size-4" aria-hidden="true" />
              Flip vertical
            </Button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Rotate in 90° steps and flip the image before choosing the crop. The crop box always follows the transformed
            preview.
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Output</h2>
          <p className="mb-1.5 text-sm font-semibold">File format</p>
          <Segmented
            ariaLabel="Output image format"
            value={format}
            onChange={setFormat}
            options={CROP_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{formatInfo.note}</p>
          <div className="mt-4">
            <label htmlFor="crop-quality" className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">
                {formatInfo.lossy ? quality : 'Lossless'}
              </span>
            </label>
            <input
              id="crop-quality"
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
            <Button className="w-full" onClick={() => void applyCrop()} disabled={!file || !preview || preparing || applying}>
              {applying ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {applying ? 'Applying…' : 'Apply crop'}
            </Button>
          </div>
          <p className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            The crop is rendered from the original full-resolution image in a background worker, up to 50 megapixels.
            Very large photos may take a moment on a phone.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Cropped image"
          actions={
            result ? (
              <>
                <Badge tone="primary">{CROP_FORMATS[result.format].label}</Badge>
                <Badge tone="success">{result.width} × {result.height}</Badge>
              </>
            ) : null
          }
        >
          {!file ? (
            <EmptyState>Choose an image on the left to start cropping, rotating and flipping.</EmptyState>
          ) : !result ? (
            <EmptyState>
              Adjust the crop box on the left, then press <span className="font-semibold text-foreground">Apply crop</span> to
              see the finished image here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                {outputUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={outputUrl} alt="Cropped image preview" className="max-h-72 w-auto max-w-full rounded-lg object-contain" />
                ) : null}
              </div>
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
                  <dt className="text-xs text-muted-foreground">Source image</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {preview ? `${preview.originalWidth} × ${preview.originalHeight}` : formatBytes(file.size)}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
