'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  formatCssVariables,
  formatHexList,
  generatePalette,
  PALETTE_TYPE_LABELS,
  PALETTE_TYPES,
  parseColor,
  toHex,
  type PaletteType,
  type Swatch,
} from './logic';
import { usePastedInput } from '@/lib/client/hooks';
import { copyText, cn } from '@/lib/utils';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

export default function PaletteGeneratorTool() {
  const prefill = usePastedInput();
  const [baseInput, setBaseInput] = useState('#5b4fe9');
  const [type, setType] = useState<PaletteType>('shades');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    if (prefill !== null) setBaseInput(prefill.trim());
  }, [prefill]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const color = useMemo(() => parseColor(baseInput), [baseInput]);
  const swatches = useMemo(() => (color ? generatePalette(color, type) : []), [color, type]);
  const hexList = useMemo(() => formatHexList(swatches), [swatches]);
  const css = useMemo(() => formatCssVariables(swatches, type), [swatches, type]);

  const onCopySwatch = async (swatch: Swatch) => {
    if (timer.current) clearTimeout(timer.current);
    try {
      await copyText(swatch.hex);
      if (!mountedRef.current) return;
      setCopiedKey(swatch.key);
      setCopyMessage(`Copied ${swatch.hex}`);
    } catch {
      if (!mountedRef.current) return;
      setCopiedKey(null);
      setCopyMessage('Copy failed');
    }
    if (!mountedRef.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      if (!mountedRef.current) return;
      setCopiedKey(null);
      setCopyMessage('');
    }, 1800);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={hexList} label="Copy hex list" />
          <DownloadButton data={css} filename={`palette-${type}.css`} mime="text/css;charset=utf-8" label="Download CSS" />
          <ShareButton title="Colour palette" text={hexList || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="min-w-0 rounded-xl border border-border bg-card p-4">
          <Field label="Base colour" htmlFor="palette-base">
            <div className="flex min-w-0 items-center gap-2">
              <Input
                id="palette-base"
                value={baseInput}
                onChange={(event) => setBaseInput(event.target.value)}
                placeholder="#5b4fe9"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="min-w-0 flex-1 font-mono"
              />
              <input
                type="color"
                value={color ? toHex(color) : '#5b4fe9'}
                onChange={(event) => setBaseInput(event.target.value)}
                aria-label="Pick a base colour"
                className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-border bg-card p-1"
              />
            </div>
          </Field>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">Enter HEX, RGB(A) or HSL(A).</p>
          {!color ? (
            <p role="alert" className="mt-2 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              Enter a valid HEX, RGB or HSL colour.
            </p>
          ) : null}

          <div className="mt-4">
            <h2 className="mb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">Palette type</h2>
            <div className="flex flex-wrap gap-2">
              {PALETTE_TYPES.map((item) => {
                const active = type === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setType(item)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border px-3 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary/40 bg-primary/10 text-primary'
                        : 'border-border bg-background/60 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {PALETTE_TYPE_LABELS[item]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Palette">
          {color ? (
            <div className="min-w-0 space-y-2">
              <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {swatches.map((swatch) => (
                  <button
                    key={swatch.key}
                    type="button"
                    onClick={() => onCopySwatch(swatch)}
                    aria-label={`Copy ${swatch.label} ${swatch.hex}`}
                    className="flex min-h-24 min-w-0 cursor-pointer flex-col justify-between rounded-xl border border-border p-3 text-left transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
                    style={{ backgroundColor: swatch.hex, color: swatch.textColor }}
                  >
                    <span className="text-xs font-semibold">{swatch.label}</span>
                    <span className="font-mono text-sm font-bold tracking-tight break-all">
                      {copiedKey === swatch.key ? 'Copied!' : swatch.hex}
                    </span>
                  </button>
                ))}
              </div>
              <p role="status" aria-live="polite" className="min-h-5 text-xs text-muted-foreground">
                {copyMessage}
              </p>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              A valid colour will show its palette here.
            </p>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
