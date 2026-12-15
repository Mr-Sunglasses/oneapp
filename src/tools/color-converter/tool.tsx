'use client';

import { useState } from 'react';
import meta from './meta';
import { parseColor, rgbToHsl, toHex, toHslString, toRgbString } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

export default function ColorConverterTool() {
  const [input, setInput] = useState('#5b4fe9');
  const color = parseColor(input);
  const hex = color ? toHex(color, true) : '';
  const rows = color ? [
    ['HEX', hex],
    ['RGB', toRgbString(color)],
    ['HSL', toHslString(color)],
    ['RGB channels', `${color.r}, ${color.g}, ${color.b}`],
    ['HSL channels', (() => { const hsl = rgbToHsl(color); return `${hsl.h}°, ${hsl.s}%, ${hsl.l}%`; })()],
    ['Alpha', String(color.a)],
  ] : [];
  const copy = rows.map(([label, value]) => `${label}: ${value}`).join('\n');

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={copy} label="Copy all" /><ShareButton title="Colour values" text={copy || undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-end gap-3">
            <Field label="Colour" htmlFor="color-input" className="flex-1" hint="HEX, RGB(A) or HSL(A).">
              <Input id="color-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="#5b4fe9" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono" />
            </Field>
            <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-card p-1" aria-label="Pick a colour">
              <input type="color" value={color ? toHex(color) : '#000000'} onChange={(event) => setInput(event.target.value)} className="size-11 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
            </label>
          </div>
          {!color ? <p role="alert" className="mt-2 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">Enter a valid HEX, RGB or HSL colour.</p> : null}
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Colour values" actions={color ? <Badge tone="primary">{hex}</Badge> : null}>
          {color ? (
            <div className="space-y-3">
              <div className="h-28 rounded-xl border border-border" style={{ backgroundColor: toHex(color) }} />
              {rows.map(([label, value]) => (
                <div key={label} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 p-3">
                  <span className="w-24 shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
                  <code className="min-w-0 flex-1 font-mono text-sm break-all">{value}</code>
                  <CopyButton value={value} iconOnly label={`Copy ${label}`} variant="ghost" />
                </div>
              ))}
            </div>
          ) : <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">A valid colour will show its conversions here.</p>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
