'use client';

import * as Comlink from 'comlink';
import { FileText, LoaderCircle, Stamp, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  MARGIN,
  PAGE_NUMBER_FONT_SIZE,
  PAGE_NUMBER_POSITIONS,
  WATERMARK_COLOR_OPTIONS,
  WATERMARK_FONT_SIZE,
  WATERMARK_OPACITY,
  resolvePageSelection,
  stampedPdfName,
  validatePdfFile,
  type PageNumberPosition,
  type WatermarkColor,
  type WatermarkMode,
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
import { Field, Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Segmented } from '@/components/ui/segmented';

type StampWorkerApi = {
  inspect(data: ArrayBuffer): Promise<{ pageCount: number }>;
  stamp(
    data: ArrayBuffer,
    options: {
      pageNumbers: number[];
      numbers: {
        enabled: boolean;
        template: string;
        position: PageNumberPosition;
        startNumber: number;
        fontSize: number;
        margin: number;
      };
      watermark: {
        enabled: boolean;
        text: string;
        opacity: number;
        fontSize: number;
        color: WatermarkColor;
        angle: number;
        mode: WatermarkMode;
      };
    },
  ): Promise<ArrayBuffer>;
};

type RangeMode = 'all' | 'custom';

function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (/password|encrypt/i.test(message)) {
    return 'This PDF is password-protected. Unlock it first, then try again.';
  }
  if (/valid pdf|damaged/i.test(message)) {
    return 'This file is not a valid PDF or is damaged.';
  }
  return message || 'Could not add page numbers to this PDF.';
}

export default function PdfPageNumbersWatermarkTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<RangeMode>('all');
  const [rangeInput, setRangeInput] = useState('');

  const [numbersEnabled, setNumbersEnabled] = useState(true);
  const [numberTemplate, setNumberTemplate] = useState('Page {n} of {total}');
  const [numberPosition, setNumberPosition] = useState<PageNumberPosition>('bottom-center');
  const [numberStart, setNumberStart] = useState(1);
  const [numberFontSize, setNumberFontSize] = useState(12);
  const [numberMargin, setNumberMargin] = useState(24);

  const [watermarkEnabled, setWatermarkEnabled] = useState(false);
  const [watermarkText, setWatermarkText] = useState('DRAFT');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.15);
  const [watermarkFontSize, setWatermarkFontSize] = useState(48);
  const [watermarkColor, setWatermarkColor] = useState<WatermarkColor>('dark');
  const [watermarkAngle, setWatermarkAngle] = useState(-45);
  const [watermarkMode, setWatermarkMode] = useState<WatermarkMode>('single');

  const [result, setResult] = useState<{
    blob: Blob;
    name: string;
    numbers: boolean;
    watermark: boolean;
    pages: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const apiRef = useRef<Comlink.Remote<StampWorkerApi> | null>(null);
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
      apiRef.current = Comlink.wrap<StampWorkerApi>(worker);
    }
    return apiRef.current;
  }, []);

  const loadFile = useCallback((next: File) => {
    requestRef.current += 1;
    const check = validatePdfFile(next);
    setResult(null);
    setError(null);
    setPageCount(null);
    setInspecting(false);
    setMode('all');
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

  // Read the page count in the worker so encrypted files are reported early.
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

  const stamp = async () => {
    if (!file || !pageCount || busy) return;
    if (!numbersEnabled && !watermarkEnabled) {
      setError('Turn on page numbers or a watermark first.');
      return;
    }
    if (numbersEnabled && !numberTemplate.trim()) {
      setError('Enter a page number format, for example "Page {n} of {total}".');
      return;
    }
    if (watermarkEnabled && !watermarkText.trim()) {
      setError('Enter the watermark text.');
      return;
    }
    const selection = resolvePageSelection(mode, rangeInput, pageCount);
    if (!selection.ok) {
      setError(selection.error);
      return;
    }

    const request = requestRef.current;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const buffer = await file.arrayBuffer();
      if (request !== requestRef.current) return;
      const stamped = await getApi().stamp(Comlink.transfer(buffer, [buffer]), {
        pageNumbers: selection.pages,
        numbers: {
          enabled: numbersEnabled,
          template: numberTemplate.trim() || '{n}',
          position: numberPosition,
          startNumber: numberStart,
          fontSize: numberFontSize,
          margin: numberMargin,
        },
        watermark: {
          enabled: watermarkEnabled,
          text: watermarkText,
          opacity: watermarkOpacity,
          fontSize: watermarkFontSize,
          color: watermarkColor,
          angle: watermarkAngle,
          mode: watermarkMode,
        },
      });
      if (request !== requestRef.current) return;
      setResult({
        blob: new Blob([stamped], { type: 'application/pdf' }),
        name: stampedPdfName(file.name),
        numbers: numbersEnabled,
        watermark: watermarkEnabled,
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
  const rangeOptions: { value: RangeMode; label: string }[] = [
    { value: 'all', label: 'All pages' },
    { value: 'custom', label: 'Custom range' },
  ];
  const watermarkModeOptions: { value: WatermarkMode; label: string }[] = [
    { value: 'single', label: 'One in the centre' },
    { value: 'tile', label: 'Tiled across the page' },
  ];
  const angleOptions = [-45, 0, 45].map((value) => ({
    value: String(value),
    label: value === -45 ? 'Diagonal (-45°)' : value === 0 ? 'Horizontal' : 'Up (45°)',
  }));

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? 'stamped.pdf'} mime="application/pdf" label="Download" />
          <ShareButton title="Stamped PDF" file={outputFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void stamp()} disabled={!ready || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Stamp className="size-4" aria-hidden="true" />}
            {busy ? 'Stamping…' : 'Add to PDF'}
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
            hint="PDF up to 50 MB. Everything is processed on this device."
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
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Page numbers</h2>
          <div className="flex min-h-11 items-center justify-between gap-3">
            <Label htmlFor="watermark-numbers-enabled">Add page numbers</Label>
            <Switch
              id="watermark-numbers-enabled"
              checked={numbersEnabled}
              onCheckedChange={setNumbersEnabled}
              aria-label="Add page numbers"
            />
          </div>
          {numbersEnabled ? (
            <div className="mt-3 space-y-3">
              <Field label="Format" htmlFor="watermark-number-template" hint="Use {n} for the current number and {total} for the last number.">
                <Input
                  id="watermark-number-template"
                  value={numberTemplate}
                  onChange={(event) => setNumberTemplate(event.target.value)}
                  placeholder="Page {n} of {total}"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </Field>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <Field label="Position" htmlFor="watermark-number-position">
                  <Select
                    id="watermark-number-position"
                    value={numberPosition}
                    onChange={(event) => setNumberPosition(event.target.value as PageNumberPosition)}
                  >
                    {PAGE_NUMBER_POSITIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Start at" htmlFor="watermark-number-start">
                  <Input
                    id="watermark-number-start"
                    type="number"
                    min={1}
                    max={9999}
                    value={numberStart}
                    onChange={(event) => setNumberStart(Math.max(1, Number(event.target.value) || 1))}
                    inputMode="numeric"
                  />
                </Field>
                <Field label={`Font size · ${numberFontSize} pt`} htmlFor="watermark-number-size">
                  <input
                    id="watermark-number-size"
                    type="range"
                    min={PAGE_NUMBER_FONT_SIZE.min}
                    max={PAGE_NUMBER_FONT_SIZE.max}
                    value={numberFontSize}
                    onChange={(event) => setNumberFontSize(Number(event.target.value))}
                    className="h-11 w-full cursor-pointer accent-[var(--primary)]"
                  />
                </Field>
                <Field label={`Margin · ${numberMargin} pt`} htmlFor="watermark-number-margin">
                  <input
                    id="watermark-number-margin"
                    type="range"
                    min={MARGIN.min}
                    max={MARGIN.max}
                    value={numberMargin}
                    onChange={(event) => setNumberMargin(Number(event.target.value))}
                    className="h-11 w-full cursor-pointer accent-[var(--primary)]"
                  />
                </Field>
              </div>
            </div>
          ) : null}

          <div className="mt-5 border-t border-border pt-4">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <Label htmlFor="watermark-enabled">Add a watermark</Label>
              <Switch
                id="watermark-enabled"
                checked={watermarkEnabled}
                onCheckedChange={setWatermarkEnabled}
                aria-label="Add a watermark"
              />
            </div>
            {watermarkEnabled ? (
              <div className="mt-3 space-y-3">
                <Field label="Watermark text" htmlFor="watermark-text">
                  <Input
                    id="watermark-text"
                    value={watermarkText}
                    onChange={(event) => setWatermarkText(event.target.value)}
                    maxLength={80}
                    placeholder="DRAFT"
                    autoCapitalize="off"
                    autoCorrect="off"
                  />
                </Field>
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  <Field label="Colour" htmlFor="watermark-color">
                    <Select
                      id="watermark-color"
                      value={watermarkColor}
                      onChange={(event) => setWatermarkColor(event.target.value as WatermarkColor)}
                    >
                      {WATERMARK_COLOR_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Angle" htmlFor="watermark-angle">
                    <Select
                      id="watermark-angle"
                      value={String(watermarkAngle)}
                      onChange={(event) => setWatermarkAngle(Number(event.target.value))}
                    >
                      {angleOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-foreground">Placement</p>
                  <Segmented
                    options={watermarkModeOptions}
                    value={watermarkMode}
                    onChange={setWatermarkMode}
                    ariaLabel="Watermark placement"
                  />
                </div>
                <Field label={`Opacity · ${Math.round(watermarkOpacity * 100)}%`} htmlFor="watermark-opacity">
                  <input
                    id="watermark-opacity"
                    type="range"
                    min={Math.round(WATERMARK_OPACITY.min * 100)}
                    max={Math.round(WATERMARK_OPACITY.max * 100)}
                    step={5}
                    value={Math.round(watermarkOpacity * 100)}
                    onChange={(event) => setWatermarkOpacity(Number(event.target.value) / 100)}
                    className="h-11 w-full cursor-pointer accent-[var(--primary)]"
                  />
                </Field>
                <Field label={`Font size · ${watermarkFontSize} pt`} htmlFor="watermark-size">
                  <input
                    id="watermark-size"
                    type="range"
                    min={WATERMARK_FONT_SIZE.min}
                    max={WATERMARK_FONT_SIZE.max}
                    step={2}
                    value={watermarkFontSize}
                    onChange={(event) => setWatermarkFontSize(Number(event.target.value))}
                    className="h-11 w-full cursor-pointer accent-[var(--primary)]"
                  />
                </Field>
              </div>
            ) : null}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Pages to change</h2>
          <div className="space-y-3">
            <Segmented options={rangeOptions} value={mode} onChange={setMode} ariaLabel="Pages to change" />
            {mode === 'custom' ? (
              <Field label="Page range" htmlFor="watermark-range" hint="Use commas and dashes, for example 1-3, 5.">
                <Input
                  id="watermark-range"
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
          <Button size="wide" className="mt-4 w-full" onClick={() => void stamp()} disabled={!ready || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Stamp className="size-4" aria-hidden="true" />}
            {busy
              ? 'Stamping…'
              : inspecting
                ? 'Opening PDF…'
                : !ready
                  ? 'Choose a PDF to start'
                  : numbersEnabled && watermarkEnabled
                    ? 'Add numbers and watermark'
                    : numbersEnabled
                      ? 'Add page numbers'
                      : watermarkEnabled
                        ? 'Add watermark'
                        : 'Turn on an option first'}
          </Button>
          {ready && !busy && !result ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Page numbers and watermarks are added on this device.</p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Stamped PDF" actions={result ? <Badge tone="success">Ready</Badge> : null}>
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Drawing page numbers and watermarks in a background worker…
            </div>
          ) : !result ? (
            <EmptyState>
              Choose a PDF, set page numbers or a watermark, then press the button. The modified PDF can be downloaded
              or shared here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  <Stamp className="size-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">Your stamped PDF is ready</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatBytes(result.blob.size)} · {result.pages} page{result.pages === 1 ? '' : 's'} ·{' '}
                    {result.numbers ? 'page numbers' : ''}
                    {result.numbers && result.watermark ? ' + ' : ''}
                    {result.watermark ? 'watermark' : ''}
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The file was modified on this device; nothing was uploaded. The built-in Helvetica font cannot draw
                every script or emoji, so unsupported characters are replaced with &quot;?&quot;. Pages with a
                non-zero PDF rotation are stamped in the page&apos;s own coordinate space.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
