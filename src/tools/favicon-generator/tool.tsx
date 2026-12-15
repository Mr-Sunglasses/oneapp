'use client';

import { FileArchive, ImagePlus, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  buildIco,
  effectivePadding,
  FAVICON_ICO_NAME,
  FAVICON_ICO_SIZES,
  FAVICON_SNIPPET_NAME,
  FAVICON_ZIP_NAME,
  faviconSnippet,
  fitImage,
  getFaviconSpecs,
  LARGE_IMAGE_BYTES,
  normalizeHexColor,
  resolveIconBackground,
  validateImageFile,
  type FaviconSpec,
  type FitMode,
} from './logic';
import { assertBlobWithinPixelLimit, assertWithinPixelLimit } from '@/lib/image-dimensions';
import { formatBytes } from '@/lib/utils';
import { downloadBlob } from '@/lib/client/share';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Field } from '@/components/ui/label';

type GeneratedIcon = { spec: FaviconSpec; blob: Blob; url: string };

function drawIcon(
  bitmap: ImageBitmap,
  spec: FaviconSpec,
  options: { fit: FitMode; padding: number; transparent: boolean; backgroundColor: string },
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = spec.size;
  canvas.height = spec.size;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('Canvas is unavailable in this browser.'));

  const background = resolveIconBackground(options.transparent, options.backgroundColor, spec.purpose);
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, spec.size, spec.size);
  }

  const rect = fitImage(bitmap.width, bitmap.height, spec.size, options.fit, effectivePadding(options.padding, spec.purpose));
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, rect.dx, rect.dy, rect.dw, rect.dh);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The browser could not create this icon.'));
    }, 'image/png');
  });
}

export default function FaviconGeneratorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [fit, setFit] = useState<FitMode>('contain');
  const [padding, setPadding] = useState(0);
  const [transparent, setTransparent] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [maskable, setMaskable] = useState(false);
  const [generated, setGenerated] = useState<GeneratedIcon[]>([]);
  const [icoBlob, setIcoBlob] = useState<Blob | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  const chooseFiles = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    const check = validateImageFile(next);
    if (!check.ok) {
      setFileWarning(check.error);
      return;
    }
    setFile(next);
    setFileWarning(check.warning ?? null);
    setGenerationError(null);
    setZipError(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setBitmap(null);
    setDecodeError(null);
    if (!file) return;
    (async () => {
      try {
        await assertBlobWithinPixelLimit(file, 'generate icons');
        const created = await createImageBitmap(file);
        if (cancelled) {
          created.close();
          return;
        }
        try {
          assertWithinPixelLimit(created.width, created.height, 'generate icons');
        } catch (caught) {
          created.close();
          throw caught;
        }
        setBitmap(created);
      } catch (caught) {
        if (cancelled) return;
        setBitmap(null);
        const reason = caught instanceof Error ? caught.message : '';
        setDecodeError(
          reason.includes('too large')
            ? reason
            : 'This image could not be decoded by the browser. Try a PNG, JPEG, WebP or SVG file.',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file]);

  useEffect(() => {
    return () => {
      bitmap?.close();
    };
  }, [bitmap]);

  useEffect(() => {
    if (!bitmap) {
      setGenerated([]);
      setIcoBlob(null);
      setGenerating(false);
      setGenerationError(null);
      return;
    }
    let cancelled = false;
    const urls: string[] = [];
    setGenerating(true);
    setGenerationError(null);

    (async () => {
      const specs = getFaviconSpecs({ maskable });
      const icons: GeneratedIcon[] = [];
      const icoImages: Array<{ size: number; data: Uint8Array }> = [];

      for (const spec of specs) {
        const blob = await drawIcon(bitmap, spec, { fit, padding, transparent, backgroundColor });
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        icons.push({ spec, blob, url });
        if ((FAVICON_ICO_SIZES as readonly number[]).includes(spec.size)) {
          icoImages.push({ size: spec.size, data: new Uint8Array(await blob.arrayBuffer()) });
        }
      }

      if (cancelled) return;
      const icoBytes = buildIco(icoImages);
      setGenerated(icons);
      setIcoBlob(icoBytes.byteLength > 6 ? new Blob([icoBytes.buffer as ArrayBuffer], { type: 'image/x-icon' }) : null);
      setGenerating(false);
    })().catch(() => {
      if (cancelled) return;
      setGenerated([]);
      setIcoBlob(null);
      setGenerating(false);
      setGenerationError('One of the icons could not be created. Try another image.');
    });

    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [bitmap, fit, padding, transparent, backgroundColor, maskable]);

  const snippet = useMemo(() => faviconSnippet(), []);
  const largestIcon = generated.reduce<GeneratedIcon | null>(
    (largest, item) => (!largest || item.spec.size > largest.spec.size ? item : largest),
    null,
  );

  const downloadZip = async () => {
    if (generated.length === 0) return;
    setZipBusy(true);
    setZipError(null);
    try {
      const { zipSync, strToU8 } = await import('fflate');
      const entries: Record<string, Uint8Array> = {};
      for (const item of generated) {
        entries[item.spec.filename] = new Uint8Array(await item.blob.arrayBuffer());
      }
      if (icoBlob) entries[FAVICON_ICO_NAME] = new Uint8Array(await icoBlob.arrayBuffer());
      entries[FAVICON_SNIPPET_NAME] = strToU8(faviconSnippet());
      const zipped = zipSync(entries, { level: 6 });
      downloadBlob(new Blob([zipped], { type: 'application/zip' }), FAVICON_ZIP_NAME);
    } catch {
      setZipError('The zip file could not be created. Try downloading the icons individually.');
    } finally {
      setZipBusy(false);
    }
  };

  const backgroundIsVisible = !transparent || maskable;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <Button onClick={() => void downloadZip()} disabled={generated.length === 0 || zipBusy}>
            {zipBusy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <FileArchive className="size-4" aria-hidden="true" />}
            {zipBusy ? 'Zipping…' : 'Download all (.zip)'}
          </Button>
          <DownloadButton data={icoBlob} filename={FAVICON_ICO_NAME} mime="image/x-icon" label="Download .ico" />
          <CopyButton value={snippet} label="Copy HTML" />
          <DownloadButton data={largestIcon?.blob ?? null} filename={largestIcon?.spec.filename ?? 'icon.png'} mime="image/png" label="Download 512 px" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Image</h2>
          <FileDropzone
            accept="image/*"
            onFiles={chooseFiles}
            title={file ? file.name : 'Choose a square image or logo'}
            hint={
              file
                ? `${formatBytes(file.size)} · ${bitmap ? `${bitmap.width} × ${bitmap.height} px` : 'decoding…'} · choose another to replace it`
                : 'PNG, JPEG, WebP or SVG. Up to 25 MB. A square image with transparent edges works best.'
            }
            icon={<ImagePlus className="size-5" />}
          />
          {file ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setFile(null);
                  setFileWarning(null);
                  setGenerationError(null);
                  setZipError(null);
                }}
              >
                Remove image
              </Button>
            </div>
          ) : null}
          {fileWarning ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {fileWarning}
            </p>
          ) : null}
          {decodeError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {decodeError}
            </p>
          ) : null}
          {file && file.size > LARGE_IMAGE_BYTES ? (
            <p role="status" className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Large images generate more slowly on a phone.
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>

          <p className="mb-1.5 text-sm font-semibold">How to fit a non-square image</p>
          <Segmented
            ariaLabel="Image fit"
            value={fit}
            onChange={setFit}
            options={[
              { value: 'contain', label: 'Contain' },
              { value: 'cover', label: 'Cover' },
            ]}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Contain keeps the whole image and adds space around it. Cover fills the square and crops the edges.
          </p>

          <div className="mt-4">
            <label htmlFor="favicon-padding" className="flex items-center justify-between text-sm font-semibold">
              <span>Padding</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{padding}%</span>
            </label>
            <input
              id="favicon-padding"
              type="range"
              min={0}
              max={25}
              step={1}
              value={padding}
              onChange={(event) => setPadding(Number(event.target.value))}
              className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Space around the artwork. Maskable icons always keep at least 10% for the Android safe zone.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="favicon-transparent" className="text-sm font-semibold">
              Transparent background
            </label>
            <Switch
              id="favicon-transparent"
              checked={transparent}
              onCheckedChange={setTransparent}
              aria-label="Transparent background"
            />
          </div>

          {backgroundIsVisible ? (
            <div className="mt-3">
              <Field
                label="Background colour"
                htmlFor="favicon-background"
                hint={maskable ? 'Maskable icons need an opaque background.' : 'Used behind the artwork.'}
              >
                <input
                  id="favicon-background"
                  type="color"
                  value={normalizeHexColor(backgroundColor)}
                  onChange={(event) => setBackgroundColor(event.target.value)}
                  className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card p-1"
                />
              </Field>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/50 p-3">
            <div className="min-w-0">
              <label htmlFor="favicon-maskable" className="text-sm font-semibold">
                Add maskable 512 px icon
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">Extra file for Android adaptive icons.</p>
            </div>
            <Switch id="favicon-maskable" checked={maskable} onCheckedChange={setMaskable} aria-label="Add maskable icon" />
          </div>

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Everything is rendered on your device. The zip contains the PNG icons, {FAVICON_ICO_NAME} (16, 32 and 48 px
            PNGs) and a copy of the HTML snippet.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Icons"
          actions={
            <>
              {generated.length > 0 ? <Badge tone="primary">{generated.length} files</Badge> : null}
              {generated.length > 0 ? <CopyButton value={snippet} label="Copy HTML" variant="ghost" /> : null}
            </>
          }
        >
          {!file ? (
            <EmptyState>Choose an image to generate favicons, Apple touch icons and PWA icons — all in one zip.</EmptyState>
          ) : generating ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Generating icons…
            </div>
          ) : generationError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {generationError}
            </div>
          ) : generated.length === 0 ? (
            <EmptyState>No icons could be generated. Try another image.</EmptyState>
          ) : (
            <div className="min-w-0 space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {generated.map((item) => (
                  <div key={item.spec.id} className="min-w-0 rounded-xl border border-border bg-background/50 p-2">
                    <div className="flex h-20 items-center justify-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:12px_12px] dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                      {/* eslint-disable-next-line @next/next/no-img-element -- Local blob preview of a generated icon. */}
                      <img
                        src={item.url}
                        alt={`${item.spec.size} × ${item.spec.size} icon preview`}
                        width={item.spec.size}
                        height={item.spec.size}
                        className="max-h-16 max-w-full object-contain"
                      />
                    </div>
                    <p className="mt-1.5 truncate text-xs font-semibold" title={item.spec.filename}>{item.spec.filename}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.spec.size} × {item.spec.size} · {item.spec.label}
                    </p>
                    <div className="mt-1 flex justify-end">
                      <DownloadButton
                        data={item.blob}
                        filename={item.spec.filename}
                        mime="image/png"
                        iconOnly
                        variant="ghost"
                        label={`Download ${item.spec.filename}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {zipError ? (
                <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
                  {zipError}
                </p>
              ) : null}

              <section className="rounded-xl border border-border bg-background/50 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">HTML link tags</h3>
                  <CopyButton value={snippet} label="Copy" variant="ghost" />
                </div>
                <pre
                  tabIndex={0}
                  aria-label="Favicon HTML link snippet"
                  className="max-w-full overflow-x-auto rounded-lg bg-muted/60 p-3 font-mono text-xs leading-relaxed whitespace-pre"
                >
                  {snippet}
                </pre>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  Use a site.webmanifest for the 192 px and 512 px icons.
                </p>
              </section>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
