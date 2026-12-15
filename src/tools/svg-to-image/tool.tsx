'use client';

import { Eraser, ImageDown, LoaderCircle, Sparkles, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  clampQuality,
  computeOutputSize,
  formatDimensions,
  hasExternalReferences,
  MAX_SVG_BYTES,
  normalizeHexColor,
  parseSvgIntrinsicSize,
  resolveBackground,
  SVG_OUTPUT_FORMAT_LIST,
  SVG_OUTPUT_FORMATS,
  svgOutputFilename,
  validateSvgText,
  type SvgOutputFormat,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { formatBytes } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CodeEditor } from '@/components/tool/CodeEditor';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <rect x="20" y="20" width="200" height="200" rx="40" fill="#4f46e5"/>
  <path d="M70 130 L105 165 L175 85" fill="none" stroke="#ffffff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

type RenderResult = {
  blob: Blob;
  name: string;
  mime: string;
  width: number;
  height: number;
  format: SvgOutputFormat;
  quality: number;
  transparent: boolean;
  backgroundColor: string;
};

function numberValue(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not create the image.'));
      },
      mime,
      quality,
    );
  });
}

export default function SvgToImageTool() {
  const prefill = usePastedInput();
  const [input, setInput] = useState('');
  const [sourceName, setSourceName] = useState<string | null>(null);
  const [format, setFormat] = useState<SvgOutputFormat>('png');
  const [widthInput, setWidthInput] = useState('512');
  const [heightInput, setHeightInput] = useState('512');
  const [maintainAspect, setMaintainAspect] = useState(true);
  const [transparent, setTransparent] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState('#ffffff');
  const [quality, setQuality] = useState(90);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const renderToken = useRef(0);

  const clearOutput = () => {
    renderToken.current += 1;
    setResult(null);
    setError(null);
    setBusy(false);
  };

  const updateInput = (value: string) => {
    setInput(value);
    clearOutput();
  };

  useEffect(() => {
    if (prefill !== null) {
      setInput(prefill);
      setSourceName(null);
      setResult(null);
      setError(null);
    }
  }, [prefill]);

  const intrinsic = useMemo(() => parseSvgIntrinsicSize(input), [input]);
  const outputSize = useMemo(
    () =>
      computeOutputSize(intrinsic, {
        width: numberValue(widthInput),
        height: numberValue(heightInput),
        maintainAspect,
      }),
    [intrinsic, widthInput, heightInput, maintainAspect],
  );
  const validation = useMemo(() => (input.trim() ? validateSvgText(input) : null), [input]);
  const external = useMemo(() => (input.trim() ? hasExternalReferences(input) : false), [input]);

  useEffect(() => {
    if (!result) {
      setOutputUrl(null);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    setOutputUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result]);

  const outputName = svgOutputFilename(sourceName ?? 'image.svg', format);
  const resultFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: result.mime }) : null),
    [result],
  );
  const stale = Boolean(
    result &&
      (result.format !== format ||
        result.quality !== quality ||
        result.transparent !== transparent ||
        result.backgroundColor !== normalizeHexColor(backgroundColor) ||
        result.width !== outputSize.width ||
        result.height !== outputSize.height),
  );

  const chooseFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    if (next.size > MAX_SVG_BYTES) {
      setFileError('That SVG is larger than 5 MB. Simplify it first.');
      return;
    }
    try {
      const text = await next.text();
      const checked = validateSvgText(text);
      if (!checked.ok) {
        setFileError(checked.error);
        return;
      }
      setFileError(null);
      setInput(text);
      setSourceName(next.name);
      clearOutput();
    } catch {
      setFileError('The file could not be read.');
    }
  };

  const renderImage = async () => {
    const checked = validateSvgText(input);
    if (!checked.ok) {
      setError(checked.error);
      setResult(null);
      return;
    }
    const token = ++renderToken.current;
    setBusy(true);
    setError(null);
    const svgUrl = URL.createObjectURL(new Blob([input], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      image.decoding = 'async';
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(new Error('Timed out while rendering this SVG.'));
        }, 15_000);
        const finish = (callback: () => void) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          callback();
        };
        image.onload = () => finish(resolve);
        image.onerror = () => finish(() => reject(new Error('The browser could not render this SVG.')));
        image.src = svgUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = outputSize.width;
      canvas.height = outputSize.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable in this browser.');

      const background = resolveBackground(format, transparent, backgroundColor);
      if (background) {
        context.fillStyle = background;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const mime = SVG_OUTPUT_FORMATS[format].mime;
      const blob = await canvasToBlob(
        canvas,
        mime,
        format === 'jpeg' ? clampQuality(quality) / 100 : undefined,
      );
      if (token !== renderToken.current) return;
      setResult({
        blob,
        name: svgOutputFilename(sourceName ?? 'image.svg', format),
        mime,
        width: canvas.width,
        height: canvas.height,
        format,
        quality,
        transparent,
        backgroundColor: normalizeHexColor(backgroundColor),
      });
    } catch (caught) {
      if (token !== renderToken.current) return;
      setResult(null);
      const reason = caught instanceof Error ? caught.message : '';
      setError(
        reason.includes('Timed out')
          ? 'Rendering timed out. The SVG may reference a slow external image or font.'
          : 'The SVG could not be rendered. Check that it is valid, and note that externally linked images and fonts may be blocked or missing.',
      );
    } finally {
      URL.revokeObjectURL(svgUrl);
      if (token === renderToken.current) setBusy(false);
    }
  };

  const heightDisplay = maintainAspect ? String(Math.max(1, Math.round(outputSize.height))) : heightInput;
  const backgroundVisible = format === 'jpeg' || !transparent;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton data={result?.blob ?? null} filename={result?.name ?? outputName} mime={result?.mime} label="Download" />
          <ShareButton title="Rendered image" file={resultFile} filename={result?.name} label="Share" />
          <Button variant="secondary" onClick={() => void renderImage()} disabled={!input.trim() || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ImageDown className="size-4" aria-hidden="true" />}
            {busy ? 'Rendering…' : 'Render again'}
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Input SVG</h2>
            <div className="flex flex-wrap items-center gap-2">
              <PasteButton onPaste={(value) => { updateInput(value); setSourceName(null); }} label="Paste" />
              <Button
                variant="ghost"
                onClick={() => {
                  updateInput(SAMPLE);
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
                  updateInput('');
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
          <CodeEditor value={input} onChange={updateInput} language="text" ariaLabel="SVG input" minHeight={240} placeholder="Paste SVG markup…" />
          <div className="mt-3">
            <FileDropzone
              accept=".svg,image/svg+xml"
              onFiles={(files) => void chooseFiles(files)}
              title="Choose a .svg file"
              hint="Up to 5 MB. Rendered locally with an image element, never injected as HTML."
              compact
            />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl border border-border bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Natural size</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{formatDimensions(intrinsic.width, intrinsic.height)}</dd>
            </div>
            <div className="rounded-xl border border-border bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Output size</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">{formatDimensions(outputSize.width, outputSize.height)}</dd>
            </div>
          </dl>
          {validation?.ok && validation.warning ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {validation.warning}
            </p>
          ) : null}
          {external ? (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              This SVG references external images, fonts or styles. They may be blocked or missing in the rendered image.
            </p>
          ) : null}
          {fileError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Render options</h2>

          <p className="mb-1.5 text-sm font-semibold">Output format</p>
          <Segmented
            ariaLabel="Output image format"
            value={format}
            onChange={setFormat}
            options={SVG_OUTPUT_FORMAT_LIST.map((item) => ({ value: item.id, label: item.label }))}
          />
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {format === 'png' ? 'Lossless with optional transparency.' : 'Smaller files for photos and flat artwork. Transparency becomes the background colour.'}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Width (px)" htmlFor="svg-image-width" hint="Up to 8192 px and 50 megapixels.">
              <Input
                id="svg-image-width"
                type="number"
                inputMode="numeric"
                min={1}
                max={8192}
                value={widthInput}
                onChange={(event) => setWidthInput(event.target.value)}
                placeholder="512"
              />
            </Field>
            <Field
              label="Height (px)"
              htmlFor="svg-image-height"
              hint={maintainAspect ? 'Calculated from the width and the SVG aspect ratio.' : 'Stretch or squash the SVG.'}
            >
              <Input
                id="svg-image-height"
                type="number"
                inputMode="numeric"
                min={1}
                max={8192}
                value={heightDisplay}
                onChange={(event) => setHeightInput(event.target.value)}
                disabled={maintainAspect}
                placeholder="512"
              />
            </Field>
          </div>

          <div className="mt-3 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-background/50 px-3">
            <label htmlFor="svg-image-aspect" className="text-sm font-semibold">
              Keep aspect ratio
            </label>
            <Switch
              id="svg-image-aspect"
              checked={maintainAspect}
              onCheckedChange={(checked) => {
                if (!checked) setHeightInput(String(Math.max(1, Math.round(outputSize.height))));
                setMaintainAspect(checked);
              }}
              aria-label="Keep aspect ratio"
            />
          </div>

          <div className="mt-3 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-background/50 px-3">
            <div className="min-w-0">
              <label htmlFor="svg-image-transparent" className="text-sm font-semibold">
                Transparent background
              </label>
              <p className="text-xs text-muted-foreground">{format === 'jpeg' ? 'JPEG always fills the background.' : 'Only for PNG.'}</p>
            </div>
            <Switch
              id="svg-image-transparent"
              checked={format === 'png' && transparent}
              onCheckedChange={setTransparent}
              disabled={format === 'jpeg'}
              aria-label="Transparent background"
            />
          </div>

          {backgroundVisible ? (
            <div className="mt-3">
              <Field label="Background colour" htmlFor="svg-image-background">
                <input
                  id="svg-image-background"
                  type="color"
                  value={normalizeHexColor(backgroundColor)}
                  onChange={(event) => setBackgroundColor(event.target.value)}
                  className="h-11 w-full cursor-pointer rounded-xl border border-input bg-card p-1"
                />
              </Field>
            </div>
          ) : null}

          <div className="mt-4">
            <label htmlFor="svg-image-quality" className="flex items-center justify-between text-sm font-semibold">
              <span>JPEG quality</span>
              <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{format === 'jpeg' ? quality : '—'}</span>
            </label>
            <input
              id="svg-image-quality"
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              disabled={format !== 'jpeg'}
              onChange={(event) => setQuality(Number(event.target.value))}
              className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-40"
            />
          </div>

          {outputSize.capped ? (
            <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              Capped at {formatDimensions(outputSize.width, outputSize.height)} to stay inside the browser-safe limit of 8192
              px and 50 megapixels.
            </p>
          ) : null}

          <Button className="mt-4 w-full" onClick={() => void renderImage()} disabled={!input.trim() || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ImageDown className="size-4" aria-hidden="true" />}
            {busy ? 'Rendering…' : `Render ${SVG_OUTPUT_FORMATS[format].label}`}
          </Button>
          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Rendered image"
          actions={
            result ? (
              <>
                <Badge tone="primary">{SVG_OUTPUT_FORMATS[result.format].label}</Badge>
                <Badge>{formatDimensions(result.width, result.height)}</Badge>
                <Badge>{formatBytes(result.blob.size)}</Badge>
              </>
            ) : null
          }
        >
          {!result ? (
            busy ? (
              <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
                Rendering the SVG…
              </div>
            ) : (
              <EmptyState>Paste or choose an SVG, choose a size, then press Render. The PNG or JPEG appears here.</EmptyState>
            )
          ) : (
            <div className="min-w-0 space-y-3">
              <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:bg-[repeating-conic-gradient(#334155_0%_25%,#1e293b_0%_50%)]">
                {outputUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Local blob preview of the rendered PNG/JPEG.
                  <img src={outputUrl} alt="Rendered SVG preview" className="max-h-80 w-auto max-w-full object-contain" />
                ) : null}
              </div>

              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">File</dt>
                  <dd className="mt-0.5 truncate font-semibold" title={result.name}>{result.name}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Size</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatBytes(result.blob.size)}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Dimensions</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{formatDimensions(result.width, result.height)}</dd>
                </div>
                <div className="rounded-xl border border-border bg-background/60 p-3">
                  <dt className="text-xs text-muted-foreground">Background</dt>
                  <dd className="mt-0.5 font-semibold">
                    {resolveBackground(result.format, result.transparent, result.backgroundColor) ?? 'Transparent'}
                  </dd>
                </div>
              </dl>

              {stale ? (
                <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
                  Options changed. Render again to update the preview and download.
                </p>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <DownloadButton data={result.blob} filename={result.name} mime={result.mime} label={`Download ${SVG_OUTPUT_FORMATS[result.format].label}`} />
                <ShareButton title="Rendered image" file={resultFile} filename={result.name} label="Share" />
              </div>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
