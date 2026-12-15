'use client';

import bwipjs from 'bwip-js/browser';
import { LoaderCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  BARCODE_FORMATS,
  BARCODE_FORMAT_LIST,
  barcodeErrorMessage,
  barcodeOptions,
  barcodeOutputName,
  validateBarcode,
  type BarcodeBackground,
  type BarcodeFormatId,
} from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

export default function BarcodeGeneratorTool() {
  const prefill = usePastedInput();
  const [text, setText] = useState('');
  const [format, setFormat] = useState<BarcodeFormatId>('code128');
  const [scale, setScale] = useState(2);
  const [height, setHeight] = useState(12);
  const [includeText, setIncludeText] = useState(true);
  const [background, setBackground] = useState<BarcodeBackground>('white');
  const [svg, setSvg] = useState('');
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (prefill !== null) setText(prefill);
  }, [prefill]);

  const formatInfo = BARCODE_FORMATS[format];

  const settings = useMemo(
    () => ({ format, text, scale, height, includeText, background }),
    [format, text, scale, height, includeText, background],
  );
  const debounced = useDebouncedValue(settings, 120);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    if (!debounced.text.trim()) {
      setError(null);
      setSvg('');
      setPngBlob(null);
      const context = canvas.getContext('2d');
      context?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const check = validateBarcode(debounced.format, debounced.text);
    if (!check.ok) {
      setError(check.error);
      setSvg('');
      setPngBlob(null);
      return;
    }
    try {
      const options = barcodeOptions({ ...debounced, text: check.text });
      bwipjs.toCanvas(canvas, options);
      const nextSvg = bwipjs.toSVG(options);
      setError(null);
      setSvg(nextSvg);
      canvas.toBlob((blob) => {
        if (!cancelled) setPngBlob(blob);
      }, 'image/png');
    } catch (caught) {
      setError(barcodeErrorMessage(caught));
      setSvg('');
      setPngBlob(null);
    }
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  const hasInput = text.trim().length > 0;
  const visible = hasInput && !error && svg.length > 0;

  const nameText = useMemo(() => {
    const check = validateBarcode(format, text);
    return check.ok ? check.text : text;
  }, [format, text]);
  const pngName = useMemo(() => barcodeOutputName(format, nameText, 'png'), [format, nameText]);
  const svgName = useMemo(() => barcodeOutputName(format, nameText, 'svg'), [format, nameText]);
  const pngFile = useMemo(
    () => (pngBlob ? new File([pngBlob], pngName, { type: 'image/png' }) : null),
    [pngBlob, pngName],
  );

  const numericFormat = format === 'ean13' || format === 'ean8' || format === 'upca';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={text.trim()} label="Copy" />
          <DownloadButton data={pngBlob} filename={pngName} mime="image/png" label="PNG" />
          <ShareButton
            title={`${formatInfo.label} barcode`}
            text={text.trim() || undefined}
            file={pngFile}
            filename={pngName}
            label="Share"
            disabled={!pngBlob}
          />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Barcode</h2>
          <Field label="Format" htmlFor="barcode-format">
            <Select
              id="barcode-format"
              value={format}
              onChange={(event) => setFormat(event.target.value as BarcodeFormatId)}
            >
              {BARCODE_FORMAT_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Content" htmlFor="barcode-text" hint={formatInfo.hint} className="mt-4">
            <Input
              id="barcode-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={formatInfo.placeholder}
              inputMode={numericFormat ? 'numeric' : 'text'}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{formatInfo.description}</p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Scale" htmlFor="barcode-scale" hint="Larger scales make a bigger, sharper image.">
              <Select
                id="barcode-scale"
                value={scale}
                onChange={(event) => setScale(Number(event.target.value))}
              >
                {[1, 2, 3, 4].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Background" htmlFor="barcode-background">
              <Select
                id="barcode-background"
                value={background}
                onChange={(event) => setBackground(event.target.value as BarcodeBackground)}
              >
                <option value="white">White</option>
                <option value="transparent">Transparent</option>
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <label htmlFor="barcode-height" className="flex items-center justify-between text-sm font-semibold">
                <span>Height</span>
                <span className="rounded-lg bg-muted px-2 py-0.5 text-sm tabular-nums">{height} mm</span>
              </label>
              <input
                id="barcode-height"
                type="range"
                min={4}
                max={40}
                step={1}
                value={height}
                onChange={(event) => setHeight(Number(event.target.value))}
                className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
              />
            </div>
            <div className="flex min-h-11 items-center justify-between gap-3 sm:col-span-2">
              <div className="min-w-0">
                <label htmlFor="barcode-include-text" className="block text-sm font-semibold">
                  Show text under barcode
                </label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {formatInfo.is2d
                    ? 'Human-readable text is not used by 2D barcodes.'
                    : 'Prints the value below the bars for linear barcodes.'}
                </p>
              </div>
              <Switch
                id="barcode-include-text"
                checked={formatInfo.is2d ? false : includeText}
                onCheckedChange={setIncludeText}
                disabled={formatInfo.is2d}
                aria-label="Show text under barcode"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Barcode"
          actions={
            <DownloadButton
              data={svg || null}
              filename={svgName}
              mime="image/svg+xml"
              label="SVG"
              variant="ghost"
            />
          }
        >
          <div
            className={
              visible
                ? `flex justify-center overflow-hidden rounded-xl border border-border p-3 ${
                    background === 'white' ? 'bg-white' : 'bg-muted/40'
                  }`
                : 'hidden'
            }
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`${formatInfo.label} barcode preview`}
              className="block h-auto max-w-full"
            />
          </div>

          {!hasInput ? (
            <EmptyState>Enter a number or some text on the left to generate a barcode.</EmptyState>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : !svg ? (
            <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
              <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
              Generating…
            </div>
          ) : (
            <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
              {formatInfo.label} · scan with a barcode reader or phone camera. PNG and SVG stay on this device.
            </p>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
