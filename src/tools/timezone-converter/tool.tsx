'use client';

import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  buildMeetingPlanner,
  convertDateTime,
  defaultTargetZones,
  formatCalendarDate,
  resolveLocalTimeZone,
  timeZoneLabel,
  zoneOptions,
  type ZoneTime,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const MAX_TARGET_ZONES = 4;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function dayDeltaLabel(delta: number): string {
  const magnitude = Math.abs(delta);
  return `${delta > 0 ? '+' : '-'}${magnitude} day${magnitude === 1 ? '' : 's'}`;
}

function TargetTimeRow({ target }: { target: ZoneTime }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold break-words text-foreground">{timeZoneLabel(target.timeZone)}</p>
          <p className="text-xs break-all text-muted-foreground">{target.timeZone}</p>
        </div>
        {target.dayDelta !== 0 ? (
          <Badge tone={target.dayDelta > 0 ? 'info' : 'warning'}>{dayDeltaLabel(target.dayDelta)}</Badge>
        ) : null}
      </div>
      <p className="mt-2 font-mono text-2xl font-extrabold tracking-tight tabular-nums text-foreground">{target.time}</p>
      <p className="text-sm text-muted-foreground">
        {formatCalendarDate(target.date)} · {target.offsetLabel}
      </p>
    </div>
  );
}

export default function TimezoneConverterTool() {
  const [browserZone, setBrowserZone] = useState('UTC');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [sourceZone, setSourceZone] = useState('UTC');
  const [targetZones, setTargetZones] = useState<string[]>([]);

  useEffect(() => {
    const zone = resolveLocalTimeZone();
    const now = new Date();
    setBrowserZone(zone);
    setSourceZone(zone);
    setTargetZones(defaultTargetZones(zone));
    setDate(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`);
    setTime(`${pad2(now.getHours())}:${pad2(now.getMinutes())}`);
  }, []);

  const options = useMemo(() => zoneOptions(browserZone), [browserZone]);

  const conversion = useMemo(() => {
    if (!date || !time || targetZones.length === 0) return null;
    return convertDateTime({ date, time, sourceZone }, targetZones);
  }, [date, time, sourceZone, targetZones]);

  const planner = useMemo(() => {
    if (!date || targetZones.length === 0) return null;
    return buildMeetingPlanner(date, sourceZone, targetZones);
  }, [date, sourceZone, targetZones]);

  const summary = useMemo(() => {
    if (!conversion?.ok) return '';
    const lines = [
      `Source: ${formatCalendarDate(conversion.source.date)} ${conversion.source.time} ${timeZoneLabel(conversion.source.timeZone)} (${conversion.source.offsetLabel})`,
      '',
    ];
    for (const target of conversion.targets) {
      const delta = target.dayDelta !== 0 ? ` (${dayDeltaLabel(target.dayDelta)})` : '';
      lines.push(
        `${timeZoneLabel(target.timeZone)} (${target.timeZone}): ${formatCalendarDate(target.date)} ${target.time} (${target.offsetLabel})${delta}`,
      );
    }
    return lines.join('\n');
  }, [conversion]);

  const updateTargetZone = (index: number, value: string) => {
    setTargetZones((current) => current.map((zone, i) => (i === index ? value : zone)));
  };

  const removeTargetZone = (index: number) => {
    setTargetZones((current) => (current.length <= 1 ? current : current.filter((_, i) => i !== index)));
  };

  const addTargetZone = () => {
    if (targetZones.length >= MAX_TARGET_ZONES) return;
    const values = options.map((option) => option.value);
    const unused = values.find((zone) => !targetZones.includes(zone) && zone !== sourceZone) ??
      values.find((zone) => !targetZones.includes(zone));
    if (unused) setTargetZones((current) => [...current, unused]);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy times" />
          <ShareButton title="Time zone conversion" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Date and time</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date" htmlFor="tz-date">
              <Input id="tz-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label="Time" htmlFor="tz-time">
              <Input id="tz-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
            </Field>
          </div>
          <Field
            className="mt-3"
            label="From time zone"
            htmlFor="tz-source"
            hint="Defaults to your device’s time zone. Dates and times are interpreted as wall-clock time there."
          >
            <Select id="tz-source" value={sourceZone} onChange={(event) => setSourceZone(event.target.value)}>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold tracking-wide text-muted-foreground uppercase">Show in</h2>
            <Button variant="outline" onClick={addTargetZone} disabled={targetZones.length >= MAX_TARGET_ZONES || options.length === 0}>
              <Plus className="size-4" aria-hidden="true" />
              Add zone
            </Button>
          </div>
          <div className="space-y-3">
            {targetZones.map((zone, index) => (
              <div key={index} className="flex items-end gap-2">
                <Field className="min-w-0 flex-1" label={`Time zone ${index + 1}`} htmlFor={`tz-target-${index}`}>
                  <Select
                    id={`tz-target-${index}`}
                    value={zone}
                    onChange={(event) => updateTargetZone(index, event.target.value)}
                  >
                    {options.map((option) => (
                      <option
                        key={option.value}
                        value={option.value}
                        disabled={option.value !== zone && targetZones.includes(option.value)}
                      >
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove time zone ${index + 1}`}
                  onClick={() => removeTargetZone(index)}
                  disabled={targetZones.length <= 1}
                >
                  <X className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Compare up to {MAX_TARGET_ZONES} time zones at once. Remove a zone with the × button.
          </p>
        </section>
      </div>

      <div className="min-w-0 space-y-4">
        <OutputPanel title="Converted times">
          {conversion === null ? (
            <EmptyState>Pick a date and a time in the source zone to see the conversion.</EmptyState>
          ) : !conversion.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {conversion.error}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2">
                  <p className="text-sm font-bold break-words text-foreground">
                    {timeZoneLabel(conversion.source.timeZone)}
                  </p>
                  <Badge tone="primary">Source</Badge>
                </div>
                <p className="text-xs break-all text-muted-foreground">{conversion.source.timeZone}</p>
                <p className="mt-2 font-mono text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
                  {conversion.source.time}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatCalendarDate(conversion.source.date)} · {conversion.source.offsetLabel}
                </p>
              </div>
              {conversion.targets.map((target, index) => (
                <TargetTimeRow key={`${target.timeZone}-${index}`} target={target} />
              ))}
            </div>
          )}
        </OutputPanel>

        <OutputPanel title="Meeting planner">
          {planner === null ? (
            <EmptyState>Pick a date to plan a meeting across time zones.</EmptyState>
          ) : !planner.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {planner.error}
            </div>
          ) : planner.rows.length === 0 ? (
            <EmptyState>Add a time zone to compare working hours.</EmptyState>
          ) : (
            <>
              <div className="mb-3 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                <p>
                  Columns are hours on {formatCalendarDate(planner.date)} in{' '}
                  <strong className="font-semibold text-foreground">{timeZoneLabel(planner.sourceZone)}</strong>. Each cell
                  shows that hour in the row’s time zone.
                </p>
                <p className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-3 shrink-0 rounded-sm bg-emerald-500/25" aria-hidden="true" />
                  Working hours (09:00–17:00) are highlighted
                </p>
              </div>
              <div
                role="region"
                aria-label="Meeting planner grid"
                tabIndex={0}
                className="max-w-full overflow-x-auto rounded-xl border border-border"
              >
                <table className="border-collapse text-xs">
                  <caption className="sr-only">
                    Local hour in each selected time zone for each hour of the day in{' '}
                    {timeZoneLabel(planner.sourceZone)} on {planner.date}. Working hours are highlighted.
                  </caption>
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="sticky left-0 z-10 border-r border-b border-border bg-card px-2 py-2 text-left font-semibold text-muted-foreground"
                      >
                        Zone
                      </th>
                      {planner.hours.map((hour) => (
                        <th
                          key={hour}
                          scope="col"
                          className="min-w-11 border-b border-border px-1 py-2 text-center font-mono font-semibold text-muted-foreground"
                        >
                          {pad2(hour)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {planner.rows.map((row, rowIndex) => (
                      <tr key={`${row.timeZone}-${rowIndex}`}>
                        <th
                          scope="row"
                          className="sticky left-0 z-10 max-w-32 border-r border-border bg-card px-2 py-1.5 text-left font-semibold text-foreground"
                        >
                          <span className="block truncate" title={row.timeZone}>
                            {row.label}
                          </span>
                          <span className="block text-[10px] leading-tight font-normal text-muted-foreground">
                            {row.timeZone === planner.sourceZone ? 'Source' : row.timeZone}
                          </span>
                        </th>
                        {row.cells.map((cell) => (
                          <td
                            key={cell.sourceHour}
                            className={cn(
                              'min-w-11 border-t border-border px-1 py-1.5 text-center font-mono tabular-nums',
                              cell.working
                                ? 'bg-emerald-500/18 font-bold text-emerald-800 dark:text-emerald-200'
                                : 'text-muted-foreground',
                            )}
                          >
                            {pad2(cell.hour)}
                            {cell.dayDelta !== 0 ? (
                              <span className="block text-[10px] leading-tight font-semibold">
                                {cell.dayDelta > 0 ? '+1d' : '-1d'}
                              </span>
                            ) : null}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Scroll sideways inside the grid to see all 24 hours. On daylight-saving change days, skipped or repeated
                hours are adjusted automatically.
              </p>
            </>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
