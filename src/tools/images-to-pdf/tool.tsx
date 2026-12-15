'use client';

import * as Comlink from 'comlink';
import { ArrowDown, ArrowUp, FileText, ImagePlus, Images, LoaderCircle, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  MAX_IMAGE_FILES,
  addImageItems,
  imagesPdfName,
  moveImageItem,
  removeImageItem,
  totalImageBytes,
  type ImageItem,
  type OrientationOption,
  type PageSizeOption,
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
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';

type ImageWorkerApi = {
  convert(
    inputs: Array<{ name: string; type: string; data: ArrayBuffer }>,
    options: { pageSize: PageSizeOption; orientation: OrientationOption; margin: number; quality: number; reencode: boolean },
    onProgress: (fraction: number) => void,
  ): Promise<{ data: ArrayBuffer; errors: string[]; pages: number }>;
};

type StoredItem = ImageItem & { file: File };

let sequence = 0;

const ORIENTATION_OPTIONS: Array<{ value: OrientationOption; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
];

export default function ImagesToPdfTool() {
  const [items, setItems] = useState<StoredItem[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeOption>('auto');
  const [orientation, setOrientation] = useState<OrientationOption>('auto');
  const [margin, setMargin] = useState('12');
  const [quality, setQuality] = useState('0.85');
  const [reencode, setReencode] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number; errors: string[] } | null>(null);
  const filesMapRef = useRef(new Map<string, File>());
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<ImageWorkerApi> | null>(null);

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

  const onFiles = (files: File[]) => {
    const incoming = files.map((file) => {
      sequence += 1;
      const id = `image-${Date.now()}-${sequence}`;
      filesMapRef.current.set(id, file);
      return { id, file };
    });
    const merged = addImageItems(
      items.map(({ id, name, size, type }) => ({ id, name, size, type })),
      incoming,
    );
    const keptIds = new Set(merged.items.map((item) => item.id));
    for (const id of [...filesMapRef.current.keys()]) {
      if (incoming.some((entry) => entry.id === id) && !keptIds.has(id)) filesMapRef.current.delete(id);
    }
    setItems(
      merged.items
        .map((item) => ({ ...item, file: filesMapRef.current.get(item.id)! }))
        .filter((item) => item.file),
    );
    setErrors(merged.errors);
    setWarnings(merged.warnings);
    setError(null);
    setResult(null);
  };

  const removeItem = (id: string) => {
    filesMapRef.current.delete(id);
    setItems((current) => removeImageItem(current, id));
    setResult(null);
    setError(null);
  };

  const moveItem = (id: string, direction: -1 | 1) => {
    setItems((current) => {
      const next = moveImageItem(current, id, direction);
      return next.map((item) => ({ ...item, file: filesMapRef.current.get(item.id) ?? item.file }));
    });
    setResult(null);
  };

  const convert = async () => {
    if (items.length === 0 || busy) return;
    setBusy(true);
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      const payload = await Promise.all(
        items.map(async (item) => {
          const file = filesMapRef.current.get(item.id) ?? item.file;
          return { name: item.name, type: item.type, data: await file.arrayBuffer() };
        }),
      );
      const buffers = payload.map((entry) => entry.data);
      const output = await getApi().convert(
        Comlink.transfer(payload, buffers),
        { pageSize, orientation, margin: Number(margin), quality: Number(quality), reencode },
        Comlink.proxy((fraction: number) => setProgress(fraction)),
      );
      setResult({
        blob: new Blob([output.data], { type: 'application/pdf' }),
        name: imagesPdfName(),
        pages: output.pages,
        errors: output.errors,
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message.toLowerCase() : '';
      setError(
        message.includes('convert')
          ? 'None of those images could be converted. Try PNG or JPEG, or check that the files are not damaged.'
          : 'Could not create the PDF. One image may be damaged or use an unsupported format.',
      );
    } finally {
      setBusy(false);
    }
  };

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: 'application/pdf' }) : null),
    [result],
  );

  const clearOutput = () => {
    setResult(null);
    setError(null);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'images.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="Images PDF" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void convert()} disabled={items.length === 0 || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Images className="size-4" aria-hidden="true" />}
            {busy ? 'Creating…' : 'Create PDF'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Images</h2>
          <FileDropzone
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif,.png,.jpg,.jpeg,.webp,.avif,.gif"
            multiple
            onFiles={onFiles}
            title="Choose images"
            hint={`Up to ${MAX_IMAGE_FILES} images / 80 MB total, 25 MB each. Tap the arrows to change the page order.`}
            icon={<ImagePlus className="size-5" />}
            compact
          />
          {errors.length > 0 || warnings.length > 0 ? (
            <div className="mt-3 space-y-2">
              {errors.map((message, index) => (
                <p key={`error-${index}`} role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {message}
                </p>
              ))}
              {warnings.map((message, index) => (
                <p key={`warning-${index}`} role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {message}
                </p>
              ))}
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Page order</h2>
            <span className="text-xs text-muted-foreground">
              {items.length} image{items.length === 1 ? '' : 's'} · {formatBytes(totalImageBytes(items))}
            </span>
          </div>
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              No images selected yet.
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
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Page options</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Page size" htmlFor="images-page-size">
              <Select
                id="images-page-size"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(event.target.value as PageSizeOption);
                  clearOutput();
                }}
              >
                <option value="auto">Auto (fit image)</option>
                <option value="a4">A4</option>
                <option value="letter">Letter</option>
              </Select>
            </Field>
            <Field label="Margin" htmlFor="images-margin">
              <Select
                id="images-margin"
                value={margin}
                onChange={(event) => {
                  setMargin(event.target.value);
                  clearOutput();
                }}
              >
                <option value="0">None (0 pt)</option>
                <option value="12">Small (12 pt)</option>
                <option value="24">Wide (24 pt)</option>
              </Select>
            </Field>
          </div>

          <div className="mt-3">
            <p className="mb-1.5 text-sm font-semibold text-foreground">Orientation</p>
            <Segmented
              options={ORIENTATION_OPTIONS}
              value={orientation}
              onChange={(value) => {
                setOrientation(value);
                clearOutput();
              }}
              ariaLabel="Page orientation"
            />
          </div>

          <div className="mt-3">
            <Field label="JPEG quality" htmlFor="images-quality" hint="Used when an image is converted, for example WebP, AVIF or GIF.">
              <Select
                id="images-quality"
                value={quality}
                onChange={(event) => {
                  setQuality(event.target.value);
                  clearOutput();
                }}
              >
                <option value="0.7">Smaller file (70%)</option>
                <option value="0.85">Balanced (85%)</option>
                <option value="0.95">Best quality (95%)</option>
              </Select>
            </Field>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Convert every image to JPEG</p>
              <p className="text-xs leading-relaxed text-muted-foreground">Makes smaller files for photos. Also straightens phone photos that rely on EXIF rotation. Transparency becomes white.</p>
            </div>
            <Switch
              checked={reencode}
              onCheckedChange={(value) => {
                setReencode(value);
                clearOutput();
              }}
              aria-label="Convert every image to JPEG"
            />
          </div>

          <Button size="wide" className="mt-3 w-full" onClick={() => void convert()} disabled={items.length === 0 || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Images className="size-4" aria-hidden="true" />}
            {busy ? `Creating… ${Math.round(progress * 100)}%` : items.length === 0 ? 'Add images first' : `Create PDF from ${items.length} image${items.length === 1 ? '' : 's'}`}
          </Button>
          {items.length > 0 && !busy && !result ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Images are converted on this device; nothing is uploaded.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="PDF" actions={result ? <Badge tone="success">Ready</Badge> : null}>
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Drawing pages in a background worker… {Math.round(progress * 100)}%
            </div>
          ) : !result ? (
            <EmptyState>Add images, put them in order and set the page options. The finished PDF can be downloaded or shared here.</EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <FileText className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">Your PDF is ready</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {result.pages} page{result.pages === 1 ? '' : 's'} · {formatBytes(result.blob.size)}
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>
              {result.errors.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-foreground">
                    {result.errors.length} image{result.errors.length === 1 ? '' : 's'} could not be added
                  </p>
                  {result.errors.map((message, index) => (
                    <p key={`${index}-${message}`} role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                      {message}
                    </p>
                  ))}
                </div>
              ) : null}
              <p className="text-xs leading-relaxed text-muted-foreground">
                The PDF is built on this device. WebP, AVIF and GIF are re-encoded; PNG and JPEG are embedded as they are unless you turn on JPEG conversion. Phone photos with EXIF rotation are straightened automatically.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
