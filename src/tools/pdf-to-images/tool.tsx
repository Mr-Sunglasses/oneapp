'use client';

import { Download, FileImage, FileText, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import meta from './meta';
import {
  DPI_PRESETS,
  IMAGE_FORMATS,
  checkPageLimit,
  computeRenderSize,
  imageFileName,
  imagesZipName,
  resolvePageSelection,
  scaleForDpi,
  validatePdfFile,
  type ImageFormat,
  type RenderSize,
} from './logic';
import { readSharedInput } from '@/lib/client/share-in';
import { downloadBlob } from '@/lib/client/share';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';

type PageImage = {
  pageNumber: number;
  width: number;
  height: number;
  scale: number;
  clamped: boolean;
  blob: Blob;
  url: string;
  name: string;
  mime: string;
};

type RangeMode = 'all' | 'custom';
type PdfJs = typeof import('pdfjs-dist');

function canvasToBlob(canvas: HTMLCanvasElement, format: ImageFormat, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this page as an image.'));
      },
      IMAGE_FORMATS[format].mime,
      format === 'jpeg' ? quality / 100 : undefined,
    );
  });
}

function isCancelledError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'RenderingCancelledException' || /cancel/i.test(error.message))
  );
}

export default function PdfToImagesTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<RangeMode>('all');
  const [rangeInput, setRangeInput] = useState('');
  const [format, setFormat] = useState<ImageFormat>('png');
  const [dpi, setDpi] = useState<number>(150);
  const [quality, setQuality] = useState(85);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<PageImage[]>([]);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [shareNote, setShareNote] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const loadingTaskRef = useRef<import('pdfjs-dist').PDFDocumentLoadingTask | null>(null);
  const docRef = useRef<import('pdfjs-dist').PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<import('pdfjs-dist').RenderTask | null>(null);
  const renderTokenRef = useRef(0);
  const urlsRef = useRef<string[]>([]);
  const sharedLoadedRef = useRef(false);

  const clearResults = useCallback(() => {
    renderTokenRef.current += 1;
    renderTaskRef.current?.cancel();
    renderTaskRef.current = null;
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
    setResults([]);
    setRendering(false);
    setProgress(0);
    setRenderError(null);
  }, []);

  const clearFile = useCallback(() => {
    clearResults();
    setFile(null);
    setFileWarning(null);
    setPageCount(null);
    setLoadError(null);
    setLoadingDoc(false);
    setMode('all');
    setRangeInput('');
  }, [clearResults]);

  const loadFile = useCallback(
    (next: File) => {
      setShareNote(null);
      clearResults();
      setLoadError(null);
      setPageCount(null);
      setLoadingDoc(false);
      setMode('all');
      setRangeInput('');
      const check = validatePdfFile(next);
      if (!check.ok) {
        setFile(null);
        setFileWarning(null);
        setLoadError(check.error);
        return;
      }
      setFile(next);
      setFileWarning(check.warning ?? null);
      setLoadError(null);
    },
    [clearResults],
  );

  const chooseManualFiles = useCallback(
    (files: File[]) => {
      const next = files[0];
      if (!next) return;
      loadFile(next);
    },
    [loadFile],
  );

  // Load the PDF with PDF.js (dynamic import so Node/SSR never evaluates it).
  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setLoadingDoc(true);

    const open = async () => {
      let pdfjs: PdfJs | null = null;
      let task: import('pdfjs-dist').PDFDocumentLoadingTask | null = null;
      try {
        pdfjs = await import('pdfjs-dist');
        if (cancelled) return;
        // The public worker is copied from pdfjs-dist; basePath keeps sub-path
        // deployments working. PDF.js 6 needs the worker URL set before loading.
        pdfjs.GlobalWorkerOptions.workerSrc = `${config.basePath}/pdfjs/pdf.worker.min.mjs`;
        const data = new Uint8Array(await file.arrayBuffer());
        if (cancelled) return;
        // No WASM assets are published, so use the JavaScript image decoders.
        task = pdfjs.getDocument({ data, useWasm: false });
        loadingTaskRef.current = task;
        const doc = await task.promise;
        if (cancelled) return;
        docRef.current = doc;
        setPageCount(doc.numPages);
      } catch (error) {
        if (cancelled) return;
        if (pdfjs && error instanceof pdfjs.PasswordException) {
          setLoadError('This PDF is password-protected. Unlock or remove the password first, then try again.');
        } else {
          setLoadError('Could not open this PDF. The file may be damaged or not a real PDF.');
        }
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    };
    void open();

    return () => {
      cancelled = true;
      renderTokenRef.current += 1;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      const task = loadingTaskRef.current;
      loadingTaskRef.current = null;
      docRef.current = null;
      if (task) void task.destroy().catch(() => undefined);
    };
  }, [file, config.basePath]);

  useEffect(() => {
    return () => {
      renderTokenRef.current += 1;
      renderTaskRef.current?.cancel();
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
      urlsRef.current = [];
      const task = loadingTaskRef.current;
      loadingTaskRef.current = null;
      docRef.current = null;
      if (task) void task.destroy().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (sharedLoadedRef.current) return;
    sharedLoadedRef.current = true;
    const id = new URLSearchParams(window.location.search).get(SHARE_QUERY_KEY);
    if (!id) return;
    if (!isValidShareId(id)) {
      setShareNote({ kind: 'error', text: 'The shared PDF link is not valid. Choose a PDF instead.' });
      return;
    }
    readSharedInput(id, config.basePath)
      .then((shared) => {
        const pdfs = shared ? shared.files.filter((item) => shareFileKind(item) === 'pdf') : [];
        if (pdfs.length === 0) {
          setShareNote({
            kind: 'error',
            text: shared
              ? 'The shared files did not include a PDF. Choose a PDF instead.'
              : 'The shared PDF is no longer available. Choose a PDF instead.',
          });
          return;
        }
        loadFile(pdfs[0]!);
        setShareNote({ kind: 'info', text: `Loaded ${pdfs[0]!.name} from the share sheet.` });
      })
      .catch(() => {
        setShareNote({ kind: 'error', text: 'The shared PDF is no longer available. Choose a PDF instead.' });
      });
    // Only load a share-in prefill once when the tool mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const render = async () => {
    const doc = docRef.current;
    if (!doc || rendering || loadingDoc) return;
    const selection = resolvePageSelection(mode, rangeInput, doc.numPages);
    if (!selection.ok) {
      setRenderError(selection.error);
      return;
    }
    const limit = checkPageLimit(selection.pages);
    if (!limit.ok) {
      setRenderError(limit.error);
      return;
    }

    clearResults();
    const token = renderTokenRef.current + 1;
    renderTokenRef.current = token;
    setRendering(true);
    setProgress(0);
    setRenderError(null);

    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = `${config.basePath}/pdfjs/pdf.worker.min.mjs`;
      const total = selection.pages.length;
      const produced: PageImage[] = [];
      const mime = IMAGE_FORMATS[format].mime;

      for (let index = 0; index < selection.pages.length; index += 1) {
        if (renderTokenRef.current !== token) return;
        const pageNumber = selection.pages[index]!;
        const page = await doc.getPage(pageNumber);
        if (renderTokenRef.current !== token) {
          page.cleanup();
          return;
        }
        const baseViewport = page.getViewport({ scale: 1 });
        const size: RenderSize = computeRenderSize(baseViewport.width, baseViewport.height, scaleForDpi(dpi));
        const viewport = page.getViewport({ scale: size.scale });
        const canvas = window.document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const context = canvas.getContext('2d', { alpha: format === 'png' });
        if (!context) throw new Error('This browser could not create a drawing canvas.');
        if (format === 'jpeg') {
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, size.width, size.height);
        }

        // PDF.js 6 renders into the canvas element itself; canvasContext is legacy.
        const task = page.render({ canvas, viewport });
        renderTaskRef.current = task;
        try {
          await task.promise;
        } finally {
          if (renderTaskRef.current === task) renderTaskRef.current = null;
          page.cleanup();
        }
        if (renderTokenRef.current !== token) return;

        const blob = await canvasToBlob(canvas, format, quality);
        if (renderTokenRef.current !== token) return;
        const url = URL.createObjectURL(blob);
        urlsRef.current.push(url);
        produced.push({
          pageNumber,
          width: size.width,
          height: size.height,
          scale: size.scale,
          clamped: size.clamped,
          blob,
          url,
          name: imageFileName(file?.name ?? 'document.pdf', pageNumber, format, doc.numPages),
          mime,
        });
        setResults([...produced]);
        setProgress((index + 1) / total);
      }
    } catch (error) {
      if (renderTokenRef.current !== token || isCancelledError(error)) return;
      const message =
        error instanceof Error && /canvas|memory|encode/i.test(error.message)
          ? 'A page was too large for this device to render. Try a lower resolution or fewer pages.'
          : 'Could not turn these pages into images. Try a lower resolution, a different format or fewer pages.';
      setRenderError(message);
    } finally {
      if (renderTokenRef.current === token) setRendering(false);
    }
  };

  const downloadZip = async () => {
    if (results.length === 0 || zipBusy) return;
    setZipBusy(true);
    setRenderError(null);
    try {
      const { zipSync } = await import('fflate');
      const entries: Record<string, Uint8Array> = {};
      for (const result of results) {
        entries[result.name] = new Uint8Array(await result.blob.arrayBuffer());
      }
      // Images are already compressed, so storing them without deflate is faster.
      const zipped = zipSync(entries, { level: 0 });
      const buffer = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
      const blob = new Blob([buffer], { type: 'application/zip' });
      downloadBlob(blob, imagesZipName(file?.name ?? 'document.pdf'));
    } catch {
      setRenderError('Could not build the ZIP file. Download the images individually instead.');
    } finally {
      setZipBusy(false);
    }
  };

  const resolutionOptions = DPI_PRESETS.map((value) => ({ value: String(value), label: `${value} DPI` }));
  const formatOptions: { value: ImageFormat; label: string }[] = [
    { value: 'png', label: 'PNG' },
    { value: 'jpeg', label: 'JPEG' },
  ];
  const rangeOptions: { value: RangeMode; label: string }[] = [
    { value: 'all', label: 'All pages' },
    { value: 'custom', label: 'Custom range' },
  ];
  const anyClamped = results.some((result) => result.clamped);
  const readyToRender = Boolean(file && pageCount && !loadingDoc && !loadError);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <Button variant="secondary" onClick={() => void downloadZip()} disabled={results.length === 0 || zipBusy || rendering}>
            {zipBusy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            {zipBusy ? 'Zipping…' : 'Download all (.zip)'}
          </Button>
          <Button onClick={() => void render()} disabled={!readyToRender || rendering}>
            {rendering ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileImage className="size-4" aria-hidden="true" />
            )}
            {rendering ? `Rendering… ${Math.round(progress * 100)}%` : 'Convert to images'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">PDF file</h2>
          <FileDropzone
            accept="application/pdf,.pdf"
            onFiles={chooseManualFiles}
            title={file ? 'Choose a different PDF' : 'Choose a PDF'}
            hint="PDF up to 50 MB. Pages are rendered on this device and never uploaded."
            icon={<FileText className="size-5" />}
            compact
          />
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
          {file ? (
            <div className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold" title={file.name}>
                  {file.name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatBytes(file.size)}
                  {pageCount ? ` · ${pageCount} page${pageCount === 1 ? '' : 's'}` : loadingDoc ? ' · opening…' : ''}
                </span>
              </span>
              <Button variant="ghost" size="icon" onClick={clearFile} aria-label={`Remove ${file.name}`} className="text-muted-foreground hover:text-destructive">
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
          {fileWarning ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {fileWarning}
            </p>
          ) : null}
          {loadError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {loadError}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-foreground">Pages</p>
              <Segmented options={rangeOptions} value={mode} onChange={setMode} ariaLabel="Pages to export" />
              {mode === 'custom' ? (
                <Field label="Page range" htmlFor="pdf-to-images-range" hint="Use commas and dashes, for example 1-3, 5.">
                  <Input
                    id="pdf-to-images-range"
                    value={rangeInput}
                    onChange={(event) => setRangeInput(event.target.value)}
                    placeholder={pageCount ? `1-${Math.min(pageCount, 3)}` : '1-3, 5'}
                    inputMode="numeric"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </Field>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-foreground">Resolution</p>
              <Segmented
                options={resolutionOptions}
                value={String(dpi)}
                onChange={(value) => setDpi(Number(value))}
                ariaLabel="Resolution in DPI"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Higher DPI gives sharper images but larger files. Very large pages are capped automatically for phones.
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-foreground">Image format</p>
              <Segmented options={formatOptions} value={format} onChange={setFormat} ariaLabel="Image format" />
            </div>

            {format === 'jpeg' ? (
              <Field label={`JPEG quality · ${quality}%`} htmlFor="pdf-to-images-quality">
                <input
                  id="pdf-to-images-quality"
                  type="range"
                  min={40}
                  max={100}
                  step={5}
                  value={quality}
                  onChange={(event) => setQuality(Number(event.target.value))}
                  className="h-11 w-full cursor-pointer accent-[var(--primary)]"
                />
              </Field>
            ) : null}
          </div>

          <Button size="wide" className="mt-4 w-full" onClick={() => void render()} disabled={!readyToRender || rendering}>
            {rendering ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileImage className="size-4" aria-hidden="true" />
            )}
            {rendering
              ? `Rendering… ${Math.round(progress * 100)}%`
              : loadingDoc
                ? 'Opening PDF…'
                : !readyToRender
                  ? 'Choose a PDF to start'
                  : mode === 'all' && pageCount
                    ? `Render ${pageCount} page${pageCount === 1 ? '' : 's'}`
                    : 'Render selected pages'}
          </Button>
          {readyToRender && !rendering && results.length === 0 ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Rendering happens on this device; nothing is uploaded.
            </p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Images"
          actions={results.length > 0 ? <Badge tone="success">{results.length} ready</Badge> : null}
        >
          {renderError ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {renderError}
            </div>
          ) : rendering ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              <p>Rendering pages… {Math.round(progress * 100)}%</p>
              <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            </div>
          ) : results.length === 0 ? (
            <EmptyState>
              Choose a PDF, pick a page range and resolution, then convert. Each page appears here with a preview, a
              download button and an option to download everything as a ZIP.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {anyClamped ? (
                <p role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  Some pages were rendered smaller than requested to stay within phone-safe canvas limits.
                </p>
              ) : null}
              <ul className="space-y-2">
                {results.map((result) => (
                  <li
                    key={`${result.pageNumber}-${result.name}`}
                    className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-background/60 p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={result.url}
                          alt={`Preview of page ${result.pageNumber}`}
                          className="max-h-full max-w-full object-contain"
                          loading="lazy"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">Page {result.pageNumber}</span>
                        <span className="block text-xs text-muted-foreground">
                          {result.width} × {result.height} px · {formatBytes(result.blob.size)}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground" title={result.name}>
                          {result.name}
                        </span>
                      </span>
                    </div>
                    <div className="flex shrink-0 sm:ml-auto">
                      <DownloadButton
                        data={result.blob}
                        filename={result.name}
                        mime={result.mime}
                        label="Download"
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="w-full sm:w-auto" onClick={() => void downloadZip()} disabled={zipBusy}>
                  {zipBusy ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="size-4" aria-hidden="true" />
                  )}
                  {zipBusy ? 'Zipping…' : `Download all (${results.length}) as ZIP`}
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Images were rendered on this device. Nothing was uploaded. If a page renders blank, try a lower
                resolution or a different format.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
