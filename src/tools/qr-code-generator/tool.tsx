'use client';

import { LoaderCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import { buildQrSvg, svgToPngBlob, type QrEcc } from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Field } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';

const PNG_SIZES = [256, 512, 1024, 2048];

export default function QrCodeGeneratorTool() {
  const prefill = usePastedInput();
  const [text, setText] = useState('');
  const [ecc, setEcc] = useState<QrEcc>('medium');
  const [border, setBorder] = useState(2);
  const [pngSize, setPngSize] = useState(1024);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState(false);

  useEffect(() => {
    if (prefill !== null) setText(prefill);
  }, [prefill]);

  const debouncedText = useDebouncedValue(text, 120);
  const debouncedBorder = useDebouncedValue(border, 80);
  const qr = useMemo(
    () => (debouncedText ? buildQrSvg(debouncedText, { ecc, border: debouncedBorder }) : null),
    [debouncedText, ecc, debouncedBorder],
  );

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    setRenderError(false);
    if (!qr || !qr.ok) {
      setPngBlob(null);
      setPreviewUrl(null);
      return;
    }
    setRendering(true);
    svgToPngBlob(qr.svg, pngSize)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPngBlob(blob);
        setPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setPngBlob(null);
          setPreviewUrl(null);
          setRenderError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [qr, pngSize]);

  const svg = qr?.ok ? qr.svg : '';
  const pngFile = pngBlob ? new File([pngBlob], 'qr-code.png', { type: 'image/png' }) : null;
  const filenameBase = useMemo(() => {
    try {
      const url = new URL(debouncedText);
      const host = url.hostname.replace(/^www\./, '').replace(/[^a-z0-9.-]/gi, '');
      return host ? `qr-${host}` : 'qr-code';
    } catch {
      return 'qr-code';
    }
  }, [debouncedText]);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={text} label="Copy" />
          <DownloadButton data={pngBlob} filename={`${filenameBase}.png`} mime="image/png" label="PNG" />
          <ShareButton title="QR code" text={text ? `QR code for ${text}` : undefined} file={pngFile} filename="qr-code.png" label="Share" />
        </>
      }
    >
          <div className="min-w-0 space-y-4">
            <section className="rounded-xl border border-border bg-card p-4">
              <Field label="Link or text" htmlFor="qr-text" hint="Links, plain text or a short contact card. Everything stays on this device.">
                <Textarea
                  id="qr-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="https://example.com"
                  inputMode="url"
                  enterKeyHint="done"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  rows={4}
                  className="min-h-28"
                />
              </Field>
              <div className="mt-2 flex items-center justify-between gap-2">
                <PasteButton onPaste={(value) => setText(value)} label="Paste link or text" />
                <span className="text-xs text-muted-foreground">{new TextEncoder().encode(text).length} bytes</span>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Options</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Error correction" htmlFor="qr-ecc" hint="Higher levels survive more damage but make the code denser.">
                  <Select id="qr-ecc" value={ecc} onChange={(event) => setEcc(event.target.value as QrEcc)}>
                    <option value="low">Low · 7%</option>
                    <option value="medium">Medium · 15%</option>
                    <option value="quartile">Quartile · 25%</option>
                    <option value="high">High · 30%</option>
                  </Select>
                </Field>
                <Field label="Download size" htmlFor="qr-size">
                  <Select id="qr-size" value={pngSize} onChange={(event) => setPngSize(Number(event.target.value))}>
                    {PNG_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size} × {size} px
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-4">
                <label htmlFor="qr-border" className="flex items-center justify-between text-sm font-semibold">
                  <span>Quiet zone</span>
                  <span className="text-muted-foreground">{border} modules</span>
                </label>
                <input
                  id="qr-border"
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={border}
                  onChange={(event) => setBorder(Number(event.target.value))}
                  className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]"
                />
              </div>
            </section>
          </div>

          <div className="min-w-0 space-y-4">
            <OutputPanel
              title="QR code"
              actions={
                svg ? (
                  <DownloadButton
                    data={svg}
                    filename={`${filenameBase}.svg`}
                    mime="image/svg+xml"
                    label="SVG"
                    iconOnly
                    variant="ghost"
                  />
                ) : null
              }
            >
              {!text ? (
                <EmptyState>Your QR code appears here as soon as you type or paste something.</EmptyState>
              ) : qr && !qr.ok ? (
                <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm text-destructive">
                  {qr.error}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="relative flex aspect-square w-full max-w-[19rem] items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-3">
                    {previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previewUrl} alt="Generated QR code" width={pngSize} height={pngSize} className="size-full object-contain" />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-sm text-slate-500">
                        {rendering ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : null}
                        {renderError ? 'Preview unavailable — SVG download still works.' : 'Rendering…'}
                      </div>
                    )}
                  </div>
                  <p className="text-center text-xs leading-relaxed text-muted-foreground">
                    {qr?.ok ? `${qr.modules} × ${qr.modules} modules` : ''} · scan with any phone camera
                  </p>
                </div>
              )}
            </OutputPanel>
          </div>
    </ToolShell>
  );
}
