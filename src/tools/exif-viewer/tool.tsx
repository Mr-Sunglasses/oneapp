'use client';

import { Braces, Eraser, ImagePlus, LoaderCircle, ShieldOff, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  clampQuality,
  describeFileType,
  formatDimensions,
  formatSizeChange,
  LARGE_IMAGE_BYTES,
  normalizeExif,
  STRIP_FORMATS,
  strippedFilename,
  validateImageFile,
  type NormalizedMetadata,
  type StripFormat,
} from './logic';
import { assertBlobWithinPixelLimit, assertWithinPixelLimit } from '@/lib/image-dimensions';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type StripResult = {
  blob: Blob;
  name: string;
  format: StripFormat;
  mime: string;
  width: number;
  height: number;
  quality: number;
};

type ParseState = {
  loading: boolean;
  metadata: NormalizedMetadata | null;
  error: string | null;
};

const EMPTY_PARSE: ParseState = { loading: false, metadata: null, error: null };

function parseErrorText(error: unknown): string {
  if (error instanceof Error && error.message.includes('too large')) return error.message;
  return 'This image could not be decoded for re-encoding. HEIC and some camera RAW files can only be read, not redrawn, by this browser. Try a JPEG, PNG or WebP version.';
}

export default function ExifViewerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [format, setFormat] = useState<StripFormat>('jpeg');
  const [quality, setQuality] = useState(90);
  const [parseState, setParseState] = useState<ParseState>(EMPTY_PARSE);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<StripResult | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [stripping, setStripping] = useState(false);
  const [stripError, setStripError] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const stripToken = useRef(0);

  const chooseFiles = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    const check = validateImageFile(next);
    if (!check.ok) {
      setFileWarning(check.error);
      return;
    }
    stripToken.current += 1;
    setFile(next);
    setFileWarning(check.warning ?? null);
    setResult(null);
    setStripError(null);
    setStripping(false);
  }, []);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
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

  useEffect(() => {
    if (!file) {
      setParseState(EMPTY_PARSE);
      return;
    }
    let cancelled = false;
    setParseState({ loading: true, metadata: null, error: null });

    (async () => {
      let width: number | null = null;
      let height: number | null = null;
      try {
        await assertBlobWithinPixelLimit(file, 'inspect');
        const bitmap = await createImageBitmap(file);
        try {
          assertWithinPixelLimit(bitmap.width, bitmap.height, 'inspect');
          width = bitmap.width;
          height = bitmap.height;
        } finally {
          bitmap.close();
        }
      } catch (caught) {
        if (caught instanceof Error && caught.message.includes('too large')) {
          if (cancelled) return;
          setParseState({
            loading: false,
            metadata: normalizeExif(null, { width, height, type: file.type }),
            error: caught.message,
          });
          return;
        }
        // Some formats (HEIC on non-Apple browsers) can be read for metadata but not decoded.
      }

      let raw: Record<string, unknown> | null = null;
      let readError: string | null = null;
      try {
        const exifr = (await import('exifr')).default;
        const parsed = await exifr.parse(file, {
          tiff: true,
          exif: true,
          gps: true,
          interop: false,
          ifd1: false,
          xmp: false,
          icc: false,
          iptc: false,
          jfif: false,
          makerNote: false,
          translateKeys: true,
          translateValues: true,
          reviveValues: true,
          sanitize: false,
        });
        raw = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      } catch {
        readError = 'No EXIF block could be read from this file. It may already be stripped, or use a format this browser cannot inspect.';
      }

      if (cancelled) return;
      setParseState({
        loading: false,
        metadata: normalizeExif(raw, { width, height, type: file.type }),
        error: readError,
      });
    })().catch(() => {
      if (!cancelled) {
        setParseState({
          loading: false,
          metadata: normalizeExif(null, { width: null, height: null, type: file.type }),
          error: 'Metadata could not be read from this file.',
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [file]);

  const stripMetadata = useCallback(async () => {
    if (!file) return;
    const token = ++stripToken.current;
    setStripping(true);
    setStripError(null);
    try {
      await assertBlobWithinPixelLimit(file, 'remove metadata');
      const bitmap = await createImageBitmap(file);
      try {
        assertWithinPixelLimit(bitmap.width, bitmap.height, 'remove metadata');
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas is unavailable in this browser.');
        if (format === 'jpeg') {
          // JPEG has no alpha. White matches what most viewers show behind transparency.
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.imageSmoothingQuality = 'high';
        context.drawImage(bitmap, 0, 0);

        const mime = STRIP_FORMATS[format].mime;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (created) => {
              if (created) resolve(created);
              else reject(new Error('The browser could not create the new image.'));
            },
            mime,
            STRIP_FORMATS[format].lossy ? clampQuality(quality) / 100 : undefined,
          );
        });

        if (token !== stripToken.current) return;
        setResult({
          blob,
          name: strippedFilename(file.name, format),
          format,
          mime,
          width: bitmap.width,
          height: bitmap.height,
          quality,
        });
      } finally {
        bitmap.close();
      }
    } catch (caught) {
      if (token !== stripToken.current) return;
      setResult(null);
      setStripError(parseErrorText(caught));
    } finally {
      if (token === stripToken.current) setStripping(false);
    }
  }, [file, format, quality]);

  const resultFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );
  const sizeChange = result && file ? formatSizeChange(file.size, result.blob.size) : null;
  const stale = Boolean(result && (result.format !== format || result.quality !== quality));
  const gpsText = parseState.metadata?.gps?.coordinateText ?? '';
  const metadata = parseState.metadata;
  const totalEntries = metadata
    ? metadata.groups.reduce((total, group) => total + group.entries.length, 0) + metadata.rawEntries.length
    : 0;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'image-no-metadata'} mime={result?.mime} label="Download" />
          <ShareButton title="Image without metadata" file={resultFile} filename={result?.name} label="Share" />
          <CopyButton value={gpsText} label="Copy GPS" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Photo</h2>
          <FileDropzone
            accept="image/*"
            onFiles={chooseFiles}
            title={file ? file.name : 'Choose a photo'}
            hint={
              file
                ? `${formatBytes(file.size)} · ${describeFileType(file.type, file.name)} · choose another to replace it`
                : 'JPEG, PNG, WebP, HEIC and other image files. Up to 25 MB. Nothing is uploaded.'
            }
            icon={<ImagePlus className="size-5" />}
          />
          {file ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  stripToken.current += 1;
                  setFile(null);
                  setResult(null);
                  setStripError(null);
                  setFileWarning(null);
                  setStripping(false);
                }}
              >
                Remove photo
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
          {file && previewUrl ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-border bg-muted/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- Local blob preview; next/image cannot optimise a file the browser has not uploaded. */}
              <img src={previewUrl} alt="Selected photo preview" className="mx-auto max-h-56 w-auto max-w-full rounded-lg object-contain" />
            </div>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Remove metadata</h2>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-relaxed text-amber-900 dark:text-amber-200">
            <p className="flex items-start gap-2">
              <ShieldOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                Photos can contain GPS coordinates, camera serial numbers and timestamps. Removing metadata re-encodes the
                picture through your browser&apos;s canvas, which drops EXIF, GPS and most other embedded blocks.
              </span>
            </p>
            <p className="mt-2 text-xs">Read locally — this tool makes no network requests.</p>
          </div>

          <div className="mt-4">
            <p className="mb-1.5 text-sm font-semibold">Output format</p>
            <Segmented
              ariaLabel="Output image format"
              value={format}
              onChange={setFormat}
              options={[
                { value: 'jpeg', label: 'JPEG' },
                { value: 'webp', label: 'WebP' },
                { value: 'png', label: 'PNG' },
              ]}
            />
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {format === 'png'
                ? 'Lossless and keeps transparency. The new file is often larger than the original.'
                : format === 'webp'
                  ? 'Keeps transparency and is usually much smaller than JPEG or PNG.'
                  : 'Smallest file for photos. Transparent areas become white.'}
            </p>
          </div>

          <div className="mt-4">
            <label htmlFor="exif-quality" className="flex items-center justify-between text-sm font-semibold">
              <span>Quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">
                {format === 'png' ? 'Lossless' : quality}
              </span>
            </label>
            <input
              id="exif-quality"
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              disabled={format === 'png'}
              onChange={(event) => setQuality(Number(event.target.value))}
              className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Smaller file</span>
              <span>Better quality</span>
            </div>
          </div>

          <Button className="mt-4 w-full" onClick={() => void stripMetadata()} disabled={!file || stripping}>
            {stripping ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Eraser className="size-4" aria-hidden="true" />}
            {stripping ? 'Re-encoding…' : result ? 'Remove metadata again' : 'Remove metadata'}
          </Button>
          {file && file.size > LARGE_IMAGE_BYTES ? (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Large photos can take a few seconds to redraw on a phone.</p>
          ) : null}
          {stripError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {stripError}
            </p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Metadata"
          actions={
            metadata && totalEntries > 0 ? <Badge tone="primary">{totalEntries} fields</Badge> : null
          }
        >
          {!file ? (
            <EmptyState>Choose a photo to see its camera, exposure, date and GPS metadata — and to make a clean copy.</EmptyState>
          ) : parseState.loading ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Reading metadata…
            </div>
          ) : (
            <div className="min-w-0 space-y-3">
              {result ? (
                <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="success">Metadata removed</Badge>
                    <Badge>{STRIP_FORMATS[result.format].label}</Badge>
                    {sizeChange ? <Badge tone={sizeChange.saved ? 'success' : 'neutral'}>{sizeChange.label}</Badge> : null}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">New file</dt>
                      <dd className="truncate font-semibold" title={result.name}>{result.name}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Size</dt>
                      <dd className="font-semibold tabular-nums">
                        {formatBytes(result.blob.size)}
                        {file ? <span className="font-normal text-muted-foreground"> (was {formatBytes(file.size)})</span> : null}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Dimensions</dt>
                      <dd className="font-semibold tabular-nums">{formatDimensions(result.width, result.height)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Contains</dt>
                      <dd className="font-semibold">Pixels only</dd>
                    </div>
                  </dl>
                  {outputUrl ? (
                    <div className="mt-3 flex justify-center overflow-hidden rounded-lg border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:14px_14px] p-2 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                      {/* eslint-disable-next-line @next/next/no-img-element -- Local blob preview of the re-encoded file. */}
                      <img src={outputUrl} alt="Image with metadata removed" className="max-h-48 w-auto max-w-full rounded object-contain" />
                    </div>
                  ) : null}
                  {stale ? (
                    <p role="status" className="mt-2 text-xs text-amber-800 dark:text-amber-200">
                      Format or quality changed. Remove metadata again to update the download.
                    </p>
                  ) : null}
                </section>
              ) : null}

              {result ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The fields below describe the original file. The re-encoded download contains pixels only.
                </p>
              ) : null}

              {parseState.error ? (
                <p role="status" className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  {parseState.error}
                </p>
              ) : null}

              {metadata && !metadata.hasMetadata ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 text-sm">
                  <p className="font-semibold">No embedded EXIF or GPS metadata found.</p>
                  <p className="mt-0.5 text-muted-foreground">
                    This file is already clean, or its format does not store metadata. You can still re-encode it below.
                  </p>
                </div>
              ) : null}

              {metadata?.groups.map((group) => (
                <section key={group.id} className="min-w-0 rounded-xl border border-border bg-background/50 p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{group.title}</h3>
                    {group.id === 'gps' && metadata.gps ? (
                      <CopyButton value={metadata.gps.coordinateText} label="Copy" variant="ghost" />
                    ) : null}
                  </div>
                  <dl className="grid min-w-0 gap-2 sm:grid-cols-2">
                    {group.entries.map((entry) => (
                      <div key={entry.key} className="min-w-0 rounded-lg border border-border/70 bg-card p-2.5">
                        <dt className="text-xs text-muted-foreground">{entry.label}</dt>
                        <dd className="mt-0.5 text-sm font-medium break-words">{entry.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}

              {metadata && metadata.rawEntries.length > 0 ? (
                <details className="min-w-0 rounded-xl border border-border bg-background/50">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    <Braces className="size-4 text-muted-foreground" aria-hidden="true" />
                    All raw keys ({metadata.rawEntries.length})
                  </summary>
                  <dl className="grid min-w-0 gap-2 border-t border-border p-3 sm:grid-cols-2">
                    {metadata.rawEntries.map((entry) => (
                      <div key={entry.key} className="min-w-0 rounded-lg border border-border/70 bg-card p-2.5">
                        <dt className="text-xs text-muted-foreground">{entry.label}</dt>
                        <dd className="mt-0.5 text-sm font-medium break-words">{entry.value}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
