'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import meta from './meta';
import { generateGradient, gradientDeclaration, type GradientStop, type GradientType } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';

let sequence = 2;
const INITIAL: GradientStop[] = [
  { id: 'a', color: '#5b4fe9', position: 0 },
  { id: 'b', color: '#22c1e8', position: 100 },
];

export default function GradientGeneratorTool() {
  const [type, setType] = useState<GradientType>('linear');
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState(INITIAL);
  const css = generateGradient(type, angle, stops);
  const declaration = gradientDeclaration(css);

  const updateStop = (id: string, patch: Partial<GradientStop>) => setStops((current) => current.map((stop) => (stop.id === id ? { ...stop, ...patch } : stop)));
  const addStop = () => {
    sequence += 1;
    setStops((current) => [...current, { id: `stop-${sequence}`, color: '#ffffff', position: 50 }]);
  };

  return (
    <ToolShell
      meta={meta}
      actions={<><CopyButton value={declaration} label="Copy CSS" /><DownloadButton data={declaration || null} filename="gradient.css" label="Download" /><ShareButton title="CSS gradient" text={declaration || undefined} label="Share" /></>}
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Gradient</h2>
          <Segmented ariaLabel="Gradient type" value={type} onChange={setType} options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }]} />
          {type === 'linear' ? (
            <div className="mt-4">
              <label htmlFor="gradient-angle" className="flex items-center justify-between text-sm font-semibold"><span>Angle</span><span className="rounded-lg bg-muted px-2 py-0.5 tabular-nums">{angle}°</span></label>
              <input id="gradient-angle" type="range" min={0} max={360} value={angle} onChange={(event) => setAngle(Number(event.target.value))} className="mt-1 h-11 w-full cursor-pointer accent-[var(--primary)]" />
            </div>
          ) : null}
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Colour stops</h2><Button variant="outline" onClick={addStop} disabled={stops.length >= 8}><Plus className="size-4" aria-hidden="true" /> Add</Button></div>
          <div className="space-y-2">
            {stops.map((stop) => (
              <div key={stop.id} className="min-w-0 space-y-1.5 rounded-xl border border-border bg-background/60 p-2">
                <div className="flex min-w-0 items-center gap-2">
                  <input type="color" value={stop.color} onChange={(event) => updateStop(stop.id, { color: event.target.value })} aria-label="Stop colour" className="size-11 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
                  <input value={stop.color} onChange={(event) => updateStop(stop.id, { color: event.target.value })} aria-label="Stop colour value" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-card px-2 font-mono text-sm" />
                  <Button variant="ghost" size="icon" onClick={() => setStops((current) => current.filter((item) => item.id !== stop.id))} disabled={stops.length <= 2} aria-label="Remove colour stop"><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <input type="range" min={0} max={100} value={stop.position} onChange={(event) => updateStop(stop.id, { position: Number(event.target.value) })} aria-label="Stop position" className="h-11 min-w-0 flex-1 accent-[var(--primary)]" />
                  <span className="w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{stop.position}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Preview">
          <div className="h-56 rounded-xl border border-border" style={{ background: css || '#e5e7eb' }} />
          <pre className="mt-3 overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">{declaration || 'Add at least two valid colours.'}</pre>
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
