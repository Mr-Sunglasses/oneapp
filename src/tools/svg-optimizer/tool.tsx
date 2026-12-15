'use client';

import { Eraser, FileCode2, LoaderCircle, Sparkles, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  hasExternalReferences,
  MAX_SVG_BYTES,
  optimizeSvg,
  SVG_PRESET_LIST,
  SVG_PRESETS,
  SVG_PRECISIONS,
  validateSvgInput,
  type SvgOptimizeResult,
  type SvgPreset,
} from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <!-- Example icon -->
  <title>Rounded square</title>
  <rect x="20" y="20" width="200" height="200" rx="32" fill="#4f46e5"/>
  <circle cx="120" cy="120" r="56" fill="#ffffff" fill-opacity="0.9"/>
</svg>`;

let optimizerPromise: Promise<typeof import('svgo/browser')> | null = null;

function loadOptimizer() {
  if (!optimizerPromise) optimizerPromise = import('svgo/browser');
  return optimizerPromise;
}

export default function SvgOptimizerTool() {
  const prefill = usePastedInput();
  const [input, setInput] = useState('');
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [preset, setPreset] = useState<SvgPreset>('safe');
  const [precision, setPrecision] = useState(3);
  const [multipass, setMultipass] = useState(true);
  const [removeDimensions, setRemoveDimensions] = useState(false);
  const [result, setResult] = useState<SvgOptimizeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (prefill !== null) {
      setInput(prefill);
      setSourceName(null);
    }
  }, [prefill]);

  const debouncedInput = useDebouncedValue(input, 300);

  useEffect(() => {
    if (!debouncedInput.trim()) {
      setResult(null);
      setError(null);
      setBusy(false);
      return;
    }
    let cancelled = false;
    setBusy(true);
    setError(null);

    (async () => {
      const { optimize } = await loadOptimizer();
      if (cancelled) return;
      const optimized = optimizeSvg(
        debouncedInput,
        { preset, precision, multipass, removeDimensions },
        optimize,
      );
      if (cancelled) return;
      if (optimized.ok) {
        setResult(optimized);
        setError(null);
      } else {
        setResult(null);
        setError(optimized.error);
      }
    })()
      .catch(() => {
        if (!cancelled) {
          setResult(null);
          setError('The SVGO browser build could not be loaded. Reload the page and try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedInput, preset, precision, multipass, removeDimensions]);

  const output = result?.ok ? result.output : '';
  const external = output ? hasExternalReferences(output) : false;
  const working = busy || input !== debouncedInput;
  const status = !input.trim()
    ? { label: 'Waiting for SVG', tone: 'neutral' as const }
    : working
      ? { label: 'Optimising…', tone: 'info' as const }
      : error
        ? { label: 'Could not optimise', tone: 'danger' as const }
        : result?.ok
          ? { label: 'Optimised', tone: 'success' as const }
          : { label: 'Waiting for SVG', tone: 'neutral' as const };
  const outputName = useMemo(() => {
    if (!sourceName) return 'optimized.svg';
    const base = sourceName.replace(/\.[^.]+$/, '') || 'optimized';
    return `${base}.min.svg`;
  }, [sourceName]);

  useEffect(() => {
    if (!output || external) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(new Blob([output], { type: 'image/svg+xml' }));
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [output, external]);

  const chooseFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    if (next.size > MAX_SVG_BYTES) {
      setFileError('That SVG is larger than 5 MB. Optimise it with a desktop tool first.');
      return;
    }
    try {
      const text = await next.text();
      const validation = validateSvgInput(text);
      if (!validation.ok) {
        setFileError(validation.error);
        return;
      }
      setFileError(null);
      setSourceName(next.name);
      setInput(text);
    } catch {
      setFileError('The file could not be read.');
    }
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy SVG" />
          <DownloadButton data={output || null} filename={outputName} mime="image/svg+xml;charset=utf-8" label="Download" />
          <ShareButton title="Optimised SVG" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <FileCode2 className="size-4" aria-hidden="true" />
              Input SVG
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <PasteButton onPaste={(value) => { setInput(value); setSourceName(null); }} label="Paste" />
              <Button
                variant="ghost"
                onClick={() => {
                  setInput(SAMPLE);
                  setSourceName(null);
                }}
              >
                <Sparkles className="size-4" aria-hidden="true" />
                Example
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setInput('');
                  setSourceName(null);
                  setFileError(null);
                }}
                disabled={!input}
                aria-label="Clear SVG input"
              >
                <Eraser className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <CodeEditor value={input} onChange={setInput} language="text" ariaLabel="SVG input" minHeight={260} placeholder="Paste SVG markup…" />
          <div className="mt-3">
            <FileDropzone
              accept=".svg,image/svg+xml"
              onFiles={(files) => void chooseFiles(files)}
              title="Choose a .svg file"
              hint="Up to 5 MB. The file stays on this device."
              compact
            />
          </div>
          {fileError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <p className="mb-1.5 text-sm font-semibold">Preset</p>
          <Segmented
            ariaLabel="Optimisation preset"
            value={preset}
            onChange={setPreset}
            options={SVG_PRESET_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{SVG_PRESETS[preset].description}</p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Decimal precision" htmlFor="svg-precision" hint="Lower values shorten coordinates.">
              <Select
                id="svg-precision"
                value={String(precision)}
                onChange={(event) => setPrecision(Number(event.target.value))}
              >
                {SVG_PRECISIONS.map((item) => (
                  <option key={item} value={item}>
                    {item} digits
                  </option>
                ))}
              </Select>
            </Field>
            <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-background/50 px-3">
              <label htmlFor="svg-multipass" className="text-sm font-semibold">
                Multipass
              </label>
              <Switch id="svg-multipass" checked={multipass} onCheckedChange={setMultipass} aria-label="Multipass optimisation" />
            </div>
          </div>

          <div className="mt-3 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-background/50 px-3">
            <div className="min-w-0">
              <label htmlFor="svg-remove-dimensions" className="text-sm font-semibold">
                Remove width and height
              </label>
              <p className="text-xs leading-relaxed text-muted-foreground">Keeps viewBox so the SVG scales to its container.</p>
            </div>
            <Switch
              id="svg-remove-dimensions"
              checked={removeDimensions}
              onCheckedChange={setRemoveDimensions}
              aria-label="Remove width and height attributes"
            />
          </div>

          <p className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-3 py-2 text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
            The viewBox is always preserved, even if an optimiser plugin tried to remove it. Script elements are stripped too.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Optimised SVG"
          actions={
            <>
              <Badge tone={status.tone} aria-live="polite">
                {working ? <LoaderCircle className="size-3 animate-spin" aria-hidden="true" /> : null}
                {status.label}
              </Badge>
              {result?.ok ? <Badge>{formatBytes(result.afterBytes)}</Badge> : null}
              {result?.ok ? <Badge tone={result.reduction.saved ? 'success' : 'neutral'}>{result.reduction.label}</Badge> : null}
            </>
          }
        >
          {!input.trim() ? (
            <EmptyState>Paste or choose an SVG. The minified markup, byte size and reduction appear here.</EmptyState>
          ) : error && !working ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4">
              <p className="text-sm font-semibold text-destructive">Could not optimise this SVG</p>
              <p className="mt-1 max-w-full overflow-x-auto text-sm leading-relaxed break-words whitespace-pre-wrap text-destructive/90">
                {error}
              </p>
            </div>
          ) : !result?.ok ? (
            <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              Optimising in your browser…
            </div>
          ) : (
            <div className="min-w-0 space-y-3">
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Original</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(result.beforeBytes)}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Optimised</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(result.afterBytes)}</dd>
                </div>
              </dl>

              {result.warning ? (
                <p role="status" className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {result.warning}
                </p>
              ) : null}

              {result.viewBoxRestored ? (
                <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  The optimiser dropped the viewBox, so it was restored from your input.
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <CopyButton value={result.output} label="Copy SVG" />
                <DownloadButton data={result.output} filename={outputName} mime="image/svg+xml;charset=utf-8" label="Download .svg" />
              </div>

              {external ? (
                <p role="status" className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  Preview skipped: this SVG references external images, fonts or styles, which would try to leave your device.
                </p>
              ) : previewUrl ? (
                <div className="flex justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-3 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- SVG preview is rendered as an image, never injected as HTML, so scripts cannot run. */}
                  <img src={previewUrl} alt="Optimised SVG preview" className="max-h-56 max-w-full object-contain" />
                </div>
              ) : null}

              <CodeEditor value={result.output} readOnly language="text" ariaLabel="Optimised SVG output" minHeight={320} />
              {working ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  Updating for new input or options…
                </p>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
