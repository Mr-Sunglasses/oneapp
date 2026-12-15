'use client';

import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import meta from './meta';
import {
  addClockZone,
  availableClockZones,
  buildWorldClock,
  defaultWorldClockZones,
  formatDayDelta,
  removeClockZone,
  resolveLocalTimeZone,
  type WorldClockRow,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

function ClockRow({
  row,
  local = false,
  onRemove,
}: {
  row: WorldClockRow;
  local?: boolean;
  onRemove?: () => void;
}) {
  const deltaTone = row.dayDelta > 0 ? 'info' : row.dayDelta < 0 ? 'warning' : 'neutral';
  return (
    <div className="flex min-w-0 items-start gap-2 rounded-xl border border-border bg-background/60 p-3">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <p className="min-w-0 text-sm font-semibold break-words text-foreground">{row.label}</p>
          {local ? <Badge tone="primary">Local</Badge> : null}
          {!local ? <Badge tone={deltaTone}>{formatDayDelta(row.dayDelta)}</Badge> : null}
        </div>
        <p className="mt-0.5 font-mono text-xs break-all text-muted-foreground">{row.timeZone}</p>
        <p className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
          {row.time}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {row.dateLabel} · {row.offsetLabel}
        </p>
      </div>
      {onRemove ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remove ${row.label}`}
          onClick={onRemove}
          className="-mt-1 -mr-1 shrink-0"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

export default function WorldClockTool() {
  const [localZone, setLocalZone] = useState<string | null>(null);
  const [zones, setZones] = useState<string[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const [selectedZone, setSelectedZone] = useState('');

  useEffect(() => {
    const zone = resolveLocalTimeZone();
    setLocalZone(zone);
    setZones(defaultWorldClockZones(zone));
    setNow(Date.now());

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    const schedule = () => {
      const delay = 1000 - (Date.now() % 1000) + 10;
      timer = setTimeout(() => {
        if (cancelled) return;
        setNow(Date.now());
        schedule();
      }, delay);
    };
    schedule();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const loading = localZone === null || now === null;
  const clock = localZone !== null && now !== null ? buildWorldClock(new Date(now), localZone, zones) : null;
  const options = localZone !== null ? availableClockZones(zones, localZone) : [];
  const selectValue = options.some((item) => item.zone === selectedZone)
    ? selectedZone
    : (options[0]?.zone ?? '');

  const handleAdd = () => {
    if (!selectValue) return;
    setZones((previous) => addClockZone(previous, selectValue));
    setSelectedZone('');
  };

  const handleRemove = (zone: string) => {
    setZones((previous) => removeClockZone(previous, zone));
  };

  const summary = clock
    ? [clock.local, ...clock.zones]
        .map((row) => {
          const relative = row.dayDelta === 0 ? '' : ` (${formatDayDelta(row.dayDelta)})`;
          return `${row.label} (${row.timeZone}): ${row.time}, ${row.dateLabel}, ${row.offsetLabel}${relative}`;
        })
        .join('\n')
    : '';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy all" />
          <DownloadButton data={summary || null} filename="world-clock.txt" label="Download" />
          <ShareButton title="World clock" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Add a time zone</h2>
          <div className="flex items-end gap-2">
            <Field label="City or zone" htmlFor="world-clock-add" className="min-w-0 flex-1">
              <Select
                id="world-clock-add"
                value={selectValue}
                onChange={(event) => setSelectedZone(event.target.value)}
                disabled={loading || options.length === 0}
              >
                {options.length === 0 ? (
                  <option value="">{loading ? 'Loading time zones…' : 'All curated zones added'}</option>
                ) : (
                  options.map((item) => (
                    <option key={item.zone} value={item.zone}>
                      {item.city} ({item.zone})
                    </option>
                  ))
                )}
              </Select>
            </Field>
            <Button
              onClick={handleAdd}
              disabled={loading || !selectValue || options.length === 0}
              className="shrink-0"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add
            </Button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Your device’s local time zone is shown first. Add as many places as you like and remove them with the
            button on each clock. Times update every second.
          </p>
        </section>

        {!loading && clock ? (
          <section className="rounded-xl border border-border bg-card p-4" aria-label="Local time zone">
            <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">Your time zone</p>
            <p className="mt-1 font-mono text-sm font-semibold break-all text-foreground">{clock.local.timeZone}</p>
            <p className="mt-1 text-xs text-muted-foreground">{clock.local.offsetLabel}</p>
          </section>
        ) : null}
      </div>

      <div className="min-w-0">
        <OutputPanel title="Clocks">
          {loading ? (
            <EmptyState>Loading clocks…</EmptyState>
          ) : !clock ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              Clocks could not be loaded. Check that your browser supports time zones.
            </div>
          ) : (
            <div className="space-y-2">
              <ClockRow row={clock.local} local />
              {clock.zones.map((row) => (
                <ClockRow key={row.timeZone} row={row} onRemove={() => handleRemove(row.timeZone)} />
              ))}
              {clock.zones.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
                  Add a city above to see its time next to yours.
                </p>
              ) : null}
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
