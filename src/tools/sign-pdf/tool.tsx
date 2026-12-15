'use client';

import * as Comlink from 'comlink';
import { Eraser, FileText, ImagePlus, LoaderCircle, PenTool, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import meta from './meta';
import {
  SIGNATURE_POSITIONS,
  decodePngDataUrl,
  hasSignatureInk,
  resolveSignaturePages,
  signedPdfName,
  validatePdfFile,
  type SignaturePageMode,
  type SignaturePosition,
} from './logic';
import { readSharedInput } from '@/lib/client/share-in';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Segmented } from '@/components/ui/segmented';

type SignWorkerApi = {
  inspect(data: ArrayBuffer): Promise<{ pageCount: number }>;
  sign(
    data: ArrayBuffer,
    pngData: ArrayBuffer,
    options: { pageNumbers: number[]; widthPercent: number; position: SignaturePosition },
  ): Promise<ArrayBuffer>;
};

const SIGNATURE_MAX_BYTES = 2 * 1024 * 1024;

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/password|encrypt/i.test(message)) {
    return 'This PDF is password-protected. Unlock it first, then try again.';
  }
  if (/valid pdf|damaged/i.test(message)) {
    return 'This file is not a valid PDF or is damaged.';
  }
  return message || 'Could not sign this PDF.';
}

export default function SignPdfTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<SignaturePageMode>('last');
  const [rangeInput, setRangeInput] = useState('');
  const [position, setPosition] = useState<SignaturePosition>('bottom-right');
  const [widthPercent, setWidthPercent] = useState(25);
  const [hasInk, setHasInk] = useState(false);
  const [result, setResult] = useState<{
    blob: Blob;
    name: string;
    position: SignaturePosition;
    widthPercent: number;
    pages: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<SignWorkerApi> | null>(null);
  const sharedLoadedRef = useRef(false);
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
      apiRef.current = Comlink.wrap<SignWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const hydrateCanvas = useCallback(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    context.lineWidth = 6;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#111827';
  }, []);

  useEffect(() => {
    hydrateCanvas();
  }, [hydrateCanvas]);

  const updateInk = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const alpha = new Uint8Array(data.length / 4);
    for (let index = 0; index < alpha.length; index += 1) alpha[index] = data[index * 4 + 3] ?? 0;
    setHasInk(hasSignatureInk(alpha));
  }, []);

  const clearSignature = useCallback(() => {
    requestRef.current += 1;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    drawingRef.current = false;
    lastPointRef.current = null;
    setHasInk(false);
    setResult(null);
    setError(null);
    hydrateCanvas();
  }, [hydrateCanvas]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    setResult(null);
    setError(null);
    const canvas = event.currentTarget;
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const point = pointFromEvent(event);
    lastPointRef.current = point;
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + 0.01, point.y + 0.01);
    context.stroke();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const last = lastPointRef.current;
    const point = pointFromEvent(event);
    const context = event.currentTarget.getContext('2d');
    if (!context) return;
    context.beginPath();
    if (last) context.moveTo(last.x, last.y);
    else context.moveTo(point.x, point.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPointRef.current = point;
  };

  const endStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // The pointer may already have been released by the browser.
    }
    updateInk();
  };

  const onSignatureImage = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    if (next.type !== 'image/png' && !/\.png$/i.test(next.name)) {
      setError('Choose a PNG with a transparent background for the signature.');
      return;
    }
    if (next.size > SIGNATURE_MAX_BYTES) {
      setError('Signature images must be 2 MB or smaller.');
      return;
    }
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    try {
      const bitmap = await createImageBitmap(next);
      const scale = Math.min(canvas.width / bitmap.width, canvas.height / bitmap.height) * 0.9;
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      bitmap.close();
      hydrateCanvas();
      updateInk();
      setResult(null);
      setError(null);
    } catch {
      setError('Could not read that PNG. Try a different signature image.');
    }
  };

  const loadFile = useCallback((next: File) => {
    requestRef.current += 1;
    const check = validatePdfFile(next);
    setResult(null);
    setError(null);
    setPageCount(null);
    setInspecting(false);
    setMode('last');
    setRangeInput('');
    if (!check.ok) {
      setFile(null);
      setFileWarning(null);
      setLoadError(check.error);
      return;
    }
    setFile(next);
    setFileWarning(check.warning ?? null);
    setLoadError(null);
  }, []);

  const chooseManualFiles = useCallback(
    (files: File[]) => {
      const next = files[0];
      if (!next) return;
      setShareNote(null);
      loadFile(next);
    },
    [loadFile],
  );

  const clearFile = () => {
    requestRef.current += 1;
    setFile(null);
    setFileWarning(null);
    setPageCount(null);
    setInspecting(false);
    setLoadError(null);
    setResult(null);
    setError(null);
  };

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setInspecting(true);
    setLoadError(null);
    (async () => {
      try {
        const buffer = await file.arrayBuffer();
        const info = await getApi().inspect(Comlink.transfer(buffer, [buffer]));
        if (!cancelled) setPageCount(info.pageCount);
      } catch (caught) {
        if (!cancelled) setLoadError(friendlyError(caught));
      } finally {
        if (!cancelled) setInspecting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, getApi]);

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

  const signPdf = async () => {
    if (!file || !pageCount || busy) return;
    if (!hasInk) {
      setError('Draw or upload a signature first.');
      return;
    }
    const selection = resolveSignaturePages(mode, rangeInput, pageCount);
    if (!selection.ok) {
      setError(selection.error);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      setError('The signature pad is not ready. Try again.');
      return;
    }

    let pngData: Uint8Array;
    try {
      const decoded = decodePngDataUrl(canvas.toDataURL('image/png'));
      if (!decoded.ok) {
        setError(decoded.error);
        return;
      }
      pngData = decoded.bytes;
    } catch {
      setError('Could not export the signature drawing.');
      return;
    }

    const request = requestRef.current;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const pdfBuffer = await file.arrayBuffer();
      if (request !== requestRef.current) return;
      const pngBuffer = pngData.buffer.slice(pngData.byteOffset, pngData.byteOffset + pngData.byteLength) as ArrayBuffer;
      const signed = await getApi().sign(Comlink.transfer(pdfBuffer, [pdfBuffer]), pngBuffer, {
        pageNumbers: selection.pages,
        widthPercent,
        position,
      });
      if (request !== requestRef.current) return;
      setResult({
        blob: new Blob([signed], { type: 'application/pdf' }),
        name: signedPdfName(file.name),
        position,
        widthPercent,
        pages: selection.pages.length,
      });
    } catch (caught) {
      if (request !== requestRef.current) return;
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  };

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: 'application/pdf' }) : null),
    [result],
  );
  const ready = Boolean(file && pageCount && !inspecting && !loadError);
  const pageModeOptions: { value: SignaturePageMode; label: string }[] = [
    { value: 'last', label: 'Last page' },
    { value: 'all', label: 'All pages' },
    { value: 'custom', label: 'Choose pages' },
  ];

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'signed.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="Signed PDF" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void signPdf()} disabled={!ready || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <PenTool className="size-4" aria-hidden="true" />}
            {busy ? 'Signing…' : 'Sign PDF'}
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
            hint="PDF up to 50 MB. Signing happens on this device."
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
                  {pageCount ? ` · ${pageCount} page${pageCount === 1 ? '' : 's'}` : inspecting ? ' · opening…' : ''}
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
          <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Your signature</h2>
            <Button variant="ghost" onClick={clearSignature} disabled={busy}>
              <Eraser className="size-4" aria-hidden="true" />
              Clear
            </Button>
          </div>
          <canvas
            ref={canvasRef}
            id="signature-pad"
            width={1000}
            height={320}
            tabIndex={0}
            role="img"
            aria-label="Signature drawing pad"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            className="block h-auto w-full touch-none rounded-xl border-2 border-dashed border-border bg-white outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Draw with a finger, stylus or mouse. The background stays transparent so the signature sits over the page.
          </p>
          <p
            role="status"
            className={
              hasInk
                ? 'mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300'
                : 'mt-1 text-xs text-amber-700 dark:text-amber-300'
            }
          >
            {hasInk ? 'Signature captured.' : 'The pad is empty — draw your signature or upload one.'}
          </p>
          <FileDropzone
            accept="image/png,.png"
            onFiles={(files) => void onSignatureImage(files)}
            title="Upload a PNG signature"
            hint="Optional. Use a transparent PNG, 2 MB or smaller."
            icon={<ImagePlus className="size-5" />}
            compact
            className="mt-3"
          />
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Placement</h2>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-foreground">Pages</p>
              <Segmented options={pageModeOptions} value={mode} onChange={setMode} ariaLabel="Pages to sign" />
              {mode === 'custom' ? (
                <Field label="Page range" htmlFor="sign-pdf-range" hint="Use commas and dashes, for example 1-3, 5.">
                  <Input
                    id="sign-pdf-range"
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
            <Field label="Position on the page" htmlFor="sign-pdf-position">
              <Select
                id="sign-pdf-position"
                value={position}
                onChange={(event) => setPosition(event.target.value as SignaturePosition)}
              >
                {SIGNATURE_POSITIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Width · ${widthPercent}% of the page`} htmlFor="sign-pdf-width">
              <input
                id="sign-pdf-width"
                type="range"
                min={15}
                max={50}
                step={1}
                value={widthPercent}
                onChange={(event) => setWidthPercent(Number(event.target.value))}
                className="h-11 w-full cursor-pointer accent-[var(--primary)]"
              />
            </Field>
            <p className="text-xs leading-relaxed text-muted-foreground">
              The signature keeps its shape and is placed inside the page margins. Its size is clamped so it never
              spills off the page.
            </p>
          </div>
          <Button size="wide" className="mt-4 w-full" onClick={() => void signPdf()} disabled={!ready || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <PenTool className="size-4" aria-hidden="true" />}
            {busy
              ? 'Signing…'
              : inspecting
                ? 'Opening PDF…'
                : !ready
                  ? 'Choose a PDF to start'
                  : !hasInk
                    ? 'Draw your signature first'
                    : mode === 'all' && pageCount
                      ? `Sign all ${pageCount} pages`
                      : 'Sign PDF'}
          </Button>
          {ready && !busy && !result ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">The signature is added on this device; nothing is uploaded.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Signed PDF" actions={result ? <Badge tone="success">Ready</Badge> : null}>
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Embedding the signature in a background worker…
            </div>
          ) : !result ? (
            <EmptyState>
              Choose a PDF, draw your signature, pick a page and position, then press Sign. The signed PDF can be
              downloaded or shared here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <PenTool className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">Your signed PDF is ready</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatBytes(result.blob.size)} · {result.pages} page{result.pages === 1 ? '' : 's'} ·{' '}
                    {result.position.replace('-', ' ')} · {result.widthPercent}% width
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The signature was embedded on this device. Nothing was uploaded. Pages with a non-zero PDF rotation are
                signed in the page&apos;s own coordinate space, so check those pages after downloading.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
