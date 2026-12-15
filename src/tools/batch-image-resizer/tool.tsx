'use client';

import * as Comlink from 'comlink';
import { Archive, CheckCircle2, Images, LoaderCircle, TriangleAlert, X, XCircle } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { zipSync } from 'fflate';
import meta from './meta';
import {
  clampPercent,
  clampQuality,
  DEFAULT_PERCENT,
  dedupeNames,
  MAX_BATCH_FILES,
  MAX_TOTAL_BYTES,
  parseDimension,
  RESIZE_FORMATS,
  RESIZE_FORMAT_LIST,
  resizedName,
  uniqueName,
  validateBatch,
  validateImageFile,
  zipFileName,
  type ResizeFormat,
  type ResizeMode,
} from './logic';
import { downloadBlob } from '@/lib/client/share';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { Segmented } from '@/components/ui/segmented';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

type ResizeResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
};
type ResizerWorkerApi = {
  resize(
    file: File,
    options: {
      mode: ResizeMode;
      maxWidth: number;
      maxHeight: number;
      percent: number;
      allowUpscale: boolean;
      format: ResizeFormat;
      quality: number;
    },
  ): Promise<ResizeResult>;
};

type ItemStatus = 'pending' | 'working' | 'done' | 'error';

type ItemResult = {
  blob: Blob;
  name: string;
  mime: string;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
};

type BatchItem = {
  id: string;
  file: File;
  status: ItemStatus;
  result?: ItemResult;
  error?: string;
};

function fileKey(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export default function BatchImageResizerTool() {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [mode, setMode] = useState<ResizeMode>('fit');
  const [maxWidth, setMaxWidth] = useState('1920');
  const [maxHeight, setMaxHeight] = useState('1920');
  const [percent, setPercent] = useState(DEFAULT_PERCENT);
  const [allowUpscale, setAllowUpscale] = useState(false);
  const [format, setFormat] = useState<ResizeFormat>('webp');
  const [quality, setQuality] = useState(80);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [lastRunKey, setLastRunKey] = useState<string | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<ResizerWorkerApi> | null>(null);
  const idRef = useRef(0);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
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
      apiRef.current = Comlink.wrap<ResizerWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const settingsKey = useMemo(
    () => JSON.stringify({ mode, maxWidth, maxHeight, percent, allowUpscale, format, quality }),
    [mode, maxWidth, maxHeight, percent, allowUpscale, format, quality],
  );

  const chooseFiles = useCallback(
    (incoming: File[]) => {
      if (running) {
        setError('Wait for the current batch to finish before adding more images.');
        return;
      }
      if (incoming.length === 0) return;
      setZipError(null);
      const seen = new Set(items.map((item) => fileKey(item.file)));
      const accepted: File[] = [];
      const problems: string[] = [];
      let large = false;
      for (const file of incoming) {
        const key = fileKey(file);
        if (seen.has(key)) continue;
        const check = validateImageFile(file);
        if (!check.ok) {
          problems.push(`${file.name || 'A file'}: ${check.error}`);
          continue;
        }
        if (check.warning) large = true;
        seen.add(key);
        accepted.push(file);
      }
      if (accepted.length === 0) {
        if (problems.length > 0) setError(problems.join(' '));
        return;
      }
      const combined = [...items.map((item) => item.file), ...accepted];
      const batch = validateBatch(combined);
      if (!batch.ok) {
        setError(batch.error);
        return;
      }
      setItems((current) => [
        ...current,
        ...accepted.map((file) => ({
          id: `item-${(idRef.current += 1)}`,
          file,
          status: 'pending' as const,
        })),
      ]);
      setError(problems.length > 0 ? problems.join(' ') : null);
      setWarning(batch.warning ?? (large ? 'One or more images are large, so processing may be slow on a phone.' : null));
    },
    [items, running],
  );

  const removeItem = (id: string) => {
    if (running) return;
    setItems((current) => current.filter((item) => item.id !== id));
    setZipError(null);
  };

  const clearAll = () => {
    if (running) return;
    setItems([]);
    setError(null);
    setWarning(null);
    setZipError(null);
    setProgress({ done: 0, total: 0 });
    setLastRunKey(null);
  };

  const runBatch = async () => {
    if (running || items.length === 0) return;
    const snapshot = items.map((item) => ({ id: item.id, file: item.file }));
    const options = {
      mode,
      maxWidth: parseDimension(maxWidth),
      maxHeight: parseDimension(maxHeight),
      percent: clampPercent(percent),
      allowUpscale,
      format,
      quality: clampQuality(quality),
    };
    const runKey = settingsKey;
    setRunning(true);
    setError(null);
    setZipError(null);
    setLastRunKey(runKey);
    setProgress({ done: 0, total: snapshot.length });
    setItems((current) =>
      current.map((item) => ({ ...item, status: 'pending' as const, result: undefined, error: undefined })),
    );

    const used = new Set<string>();
    let done = 0;
    for (const entry of snapshot) {
      if (cancelledRef.current) return;
      setItems((current) =>
        current.map((item) => (item.id === entry.id ? { ...item, status: 'working' as const } : item)),
      );
      try {
        const res = await getApi().resize(entry.file, options);
        if (cancelledRef.current) return;
        const blob = new Blob([res.buffer], { type: res.mime });
        const name = uniqueName(resizedName(entry.file.name, options.format), used);
        setItems((current) =>
          current.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  status: 'done' as const,
                  result: {
                    blob,
                    name,
                    mime: res.mime,
                    width: res.width,
                    height: res.height,
                    sourceWidth: res.sourceWidth,
                    sourceHeight: res.sourceHeight,
                  },
                  error: undefined,
                }
              : item,
          ),
        );
      } catch (caught) {
        if (cancelledRef.current) return;
        const reason = caught instanceof Error ? caught.message : '';
        setItems((current) =>
          current.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  status: 'error' as const,
                  result: undefined,
                  error:
                    reason.includes('too large') || reason.includes('could not be decoded')
                      ? reason
                      : 'This image could not be resized. It may be damaged or in an unsupported format.',
                }
              : item,
          ),
        );
      }
      done += 1;
      if (cancelledRef.current) return;
      setProgress({ done, total: snapshot.length });
    }
    if (cancelledRef.current) return;
    setRunning(false);
  };

  const doneItems = useMemo(
    () => items.filter((item): item is BatchItem & { result: ItemResult } => item.status === 'done' && Boolean(item.result)),
    [items],
  );
  const failedCount = items.filter((item) => item.status === 'error').length;
  const stale = lastRunKey !== null && lastRunKey !== settingsKey && !running;

  const downloadZip = async () => {
    if (doneItems.length < 2) return;
    try {
      setZipError(null);
      const names = dedupeNames(doneItems.map((item) => item.result.name));
      const entries: Record<string, Uint8Array> = {};
      for (let index = 0; index < doneItems.length; index += 1) {
        const item = doneItems[index]!;
        entries[names[index]!] = new Uint8Array(await item.result.blob.arrayBuffer());
      }
      // Images are already compressed; storing them keeps zipping fast on phones.
      const zipped = zipSync(entries, { level: 0 });
      downloadBlob(new Blob([new Uint8Array(zipped)], { type: 'application/zip' }), zipFileName());
    } catch {
      setZipError('Could not build the ZIP file. Try downloading the images individually.');
    }
  };

  const formatInfo = RESIZE_FORMATS[format];
  const progressPercent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <ToolShell
      meta={meta}
      actions={
        doneItems.length > 1 ? (
          <Button variant="default" onClick={() => void downloadZip()}>
            <Archive className="size-4" aria-hidden="true" />
            Download all (.zip)
          </Button>
        ) : undefined
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Images</h2>
          <FileDropzone
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
            multiple
            onFiles={chooseFiles}
            title={items.length > 0 ? 'Add more images' : 'Choose images'}
            hint={`Pick one or more photos. Up to ${MAX_BATCH_FILES} images and ${formatBytes(MAX_TOTAL_BYTES, 0)} in total.`}
            icon={<Images className="size-5" />}
          />
          {items.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {items.length} {items.length === 1 ? 'image' : 'images'} · {formatBytes(items.reduce((sum, item) => sum + item.file.size, 0))}
              </p>
              <Button variant="ghost" onClick={clearAll} disabled={running}>
                Clear all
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
            <p
              role="alert"
              className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <p className="mb-1.5 text-sm font-semibold">Resize mode</p>
          <Segmented
            ariaLabel="Resize mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'fit', label: 'Fit box' },
              { value: 'percent', label: 'Percentage' },
            ]}
          />

          {mode === 'fit' ? (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Field label="Max width (px)" htmlFor="resize-max-width">
                <Input
                  id="resize-max-width"
                  type="number"
                  inputMode="numeric"
                  min={16}
                  max={12000}
                  value={maxWidth}
                  onChange={(event) => setMaxWidth(event.target.value)}
                  placeholder="1920"
                />
              </Field>
              <Field label="Max height (px)" htmlFor="resize-max-height">
                <Input
                  id="resize-max-height"
                  type="number"
                  inputMode="numeric"
                  min={16}
                  max={12000}
                  value={maxHeight}
                  onChange={(event) => setMaxHeight(event.target.value)}
                  placeholder="1920"
                />
              </Field>
            </div>
          ) : (
            <div className="mt-4">
              <label htmlFor="resize-percent" className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span>Scale</span>
                <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{percent}%</span>
              </label>
              <input
                id="resize-percent"
                type="range"
                min={10}
                max={allowUpscale ? 200 : 100}
                step={5}
                value={percent}
                onChange={(event) => setPercent(clampPercent(Number(event.target.value)))}
                className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>10%</span>
                <span>{allowUpscale ? '200%' : '100%'}</span>
              </div>
            </div>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Sizes are clamped between 16 and 12,000 pixels. The aspect ratio is always preserved.
          </p>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3 py-2">
            <label htmlFor="resize-allow-upscale" className="min-w-0 cursor-pointer text-sm">
              <span className="block font-semibold">Allow upscaling</span>
              <span className="block text-xs leading-relaxed text-muted-foreground">
                Off by default: images smaller than the target stay at their original size.
              </span>
            </label>
            <Switch
              id="resize-allow-upscale"
              checked={allowUpscale}
              onCheckedChange={(checked) => {
                setAllowUpscale(checked);
                if (!checked) setPercent((current) => Math.min(current, 100));
              }}
              aria-label="Allow upscaling"
            />
          </div>

          <p className="mt-4 mb-1.5 text-sm font-semibold">Output format</p>
          <Segmented
            ariaLabel="Output image format"
            value={format}
            onChange={setFormat}
            options={RESIZE_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{formatInfo.note}</p>

          <div className="mt-4">
            <label htmlFor="resize-quality" className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">
                {formatInfo.lossy ? quality : 'Lossless'}
              </span>
            </label>
            <input
              id="resize-quality"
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

          <p className="mt-3 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Images are processed one at a time in a background worker so a phone does not run out of memory. A failed
            image does not stop the rest of the batch. Each image is capped at 50 megapixels.
          </p>

          <div className="mt-4">
            <Button className="w-full" onClick={() => void runBatch()} disabled={items.length === 0 || running}>
              {running ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {running
                ? `Resizing ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
                : doneItems.length > 0
                  ? 'Resize again'
                  : items.length > 0
                    ? `Resize ${items.length} ${items.length === 1 ? 'image' : 'images'}`
                    : 'Resize images'}
            </Button>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Resized images"
          actions={
            doneItems.length > 0 ? (
              <>
                <Badge tone="success">{doneItems.length} done</Badge>
                {failedCount > 0 ? <Badge tone="danger">{failedCount} failed</Badge> : null}
              </>
            ) : null
          }
        >
          {items.length === 0 ? (
            <EmptyState>
              Choose one or more images on the left. After resizing, each file appears here with its new size and a
              download button.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {running || (progress.total > 0 && progress.done === progress.total) ? (
                <div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="Resize progress"
                    aria-valuemin={0}
                    aria-valuemax={progress.total}
                    aria-valuenow={progress.done}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-200"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground" role="status">
                    {running
                      ? `Processing image ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
                      : `Finished ${progress.done} of ${progress.total} images.`}
                  </p>
                </div>
              ) : null}

              {stale ? (
                <p
                  role="status"
                  className="rounded-xl border border-primary/30 bg-primary/8 px-3 py-2 text-sm text-foreground"
                >
                  Options changed — resize again to update these files.
                </p>
              ) : null}

              {zipError ? (
                <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {zipError}
                </p>
              ) : null}

              <ul className="space-y-2">
                {items.map((item) => {
                  return (
                    <li key={item.id} className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold" title={item.file.name}>{item.file.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Original {formatBytes(item.file.size)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.status === 'done' && item.result ? (
                            <>
                              <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              <DownloadButton
                                data={item.result.blob}
                                filename={item.result.name}
                                mime={item.result.mime}
                                label={`Download ${item.result.name}`}
                                iconOnly
                                variant="outline"
                              />
                            </>
                          ) : item.status === 'error' ? (
                            <XCircle className="size-5 text-destructive" aria-hidden="true" />
                          ) : item.status === 'working' ? (
                            <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />
                          ) : (
                            <span className="text-xs text-muted-foreground">Ready</span>
                          )}
                          {item.status !== 'working' && !running ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => removeItem(item.id)}
                              aria-label={`Remove ${item.file.name}`}
                              className="text-muted-foreground"
                            >
                              <X className="size-4" aria-hidden="true" />
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      {item.status === 'done' && item.result ? (
                        <div className="mt-2 space-y-1">
                          <p className="text-xs font-medium tabular-nums text-foreground">
                            {item.result.sourceWidth} × {item.result.sourceHeight} → {item.result.width} × {item.result.height}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(item.file.size)} → {formatBytes(item.result.blob.size)} ·{' '}
                            <span className="break-all">{item.result.name}</span>
                          </p>
                        </div>
                      ) : null}

                      {item.status === 'pending' ? (
                        <p className="mt-1 text-xs text-muted-foreground">Not processed yet.</p>
                      ) : null}

                      {item.status === 'error' ? (
                        <p className="mt-1 text-xs text-destructive" role="alert">
                          {item.error ?? 'Could not resize this image.'}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
