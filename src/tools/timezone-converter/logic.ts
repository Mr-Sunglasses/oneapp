import { TZDate, tzOffset } from '@date-fns/tz';

/** Curated IANA zones that cover most common meeting-planning needs. */
export const CURATED_TIME_ZONES: readonly string[] = [
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

const TIME_ZONE_LABELS: Record<string, string> = {
  UTC: 'UTC',
  'Europe/London': 'London',
  'Europe/Berlin': 'Berlin',
  'Europe/Paris': 'Paris',
  'America/New_York': 'New York',
  'America/Chicago': 'Chicago',
  'America/Los_Angeles': 'Los Angeles',
  'Asia/Kolkata': 'Kolkata',
  'Asia/Singapore': 'Singapore',
  'Asia/Tokyo': 'Tokyo',
  'Australia/Sydney': 'Sydney',
  'Pacific/Auckland': 'Auckland',
};

const DEFAULT_TARGETS = [
  'Europe/London',
  'America/New_York',
  'Asia/Tokyo',
  'America/Los_Angeles',
  'Europe/Berlin',
];

const PREFERRED_TARGET_COUNT = 3;

export function timeZoneLabel(timeZone: string): string {
  return TIME_ZONE_LABELS[timeZone] ?? timeZone.replace(/_/g, ' ');
}

export function formatTimeZoneOptionLabel(timeZone: string): string {
  const label = TIME_ZONE_LABELS[timeZone];
  if (!label || label === timeZone) return timeZone;
  return `${label} (${timeZone})`;
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** Resolve the browser/device time zone, falling back to UTC when unavailable. */
export function resolveLocalTimeZone(fallback = 'UTC'): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && isValidTimeZone(zone)) return zone;
  } catch {
    // Intl unavailable or restricted.
  }
  return isValidTimeZone(fallback) ? fallback : 'UTC';
}

/** Curated zones plus the browser zone when it is not already covered. */
export function zoneOptions(browserZone?: string): Array<{ value: string; label: string }> {
  const zones: string[] = [...CURATED_TIME_ZONES];
  if (browserZone && isValidTimeZone(browserZone) && !zones.includes(browserZone)) {
    zones.push(browserZone);
  }
  return zones.map((zone) => ({ value: zone, label: formatTimeZoneOptionLabel(zone) }));
}

export function defaultTargetZones(sourceZone: string, count = PREFERRED_TARGET_COUNT): string[] {
  const chosen: string[] = [];
  for (const zone of DEFAULT_TARGETS) {
    if (zone !== sourceZone && !chosen.includes(zone)) chosen.push(zone);
    if (chosen.length >= count) return chosen;
  }
  for (const zone of CURATED_TIME_ZONES) {
    if (zone !== sourceZone && !chosen.includes(zone)) chosen.push(zone);
    if (chosen.length >= count) break;
  }
  return chosen;
}

export type DateParts = { year: number; month: number; day: number };
export type TimeParts = { hour: number; minute: number };

export function parseDateInput(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 100 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(0);
  probe.setUTCFullYear(year, month, 0);
  const daysInMonth = probe.getUTCDate();
  if (day > daysInMonth) return null;
  return { year, month, day };
}

export function parseTimeInput(value: string): TimeParts | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Convert a wall-clock date/time in an IANA time zone to a real instant.
 * DST gaps are normalized forward by TZDate (e.g. 02:30 on a spring-forward
 * night becomes 03:30); ambiguous fall-back times pick the earlier offset.
 */
export function wallClockToInstant(dateInput: string, timeInput: string, timeZone: string): Date | null {
  const date = parseDateInput(dateInput);
  const time = parseTimeInput(timeInput);
  if (!date || !time || !isValidTimeZone(timeZone)) return null;
  try {
    const zoned = new TZDate(date.year, date.month - 1, date.day, time.hour, time.minute, timeZone);
    const milliseconds = zoned.getTime();
    if (!Number.isFinite(milliseconds)) return null;
    return new Date(milliseconds);
  } catch {
    return null;
  }
}

export function formatOffset(offsetMinutes: number): string {
  if (!Number.isFinite(offsetMinutes)) return 'GMT';
  const rounded = Math.round(offsetMinutes);
  const sign = rounded < 0 ? '-' : '+';
  const absolute = Math.abs(rounded);
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  return `GMT${sign}${pad2(hours)}:${pad2(minutes)}`;
}

export type ZoneTime = {
  timeZone: string;
  /** Local calendar date in YYYY-MM-DD. */
  date: string;
  /** Local time in HH:MM (24-hour). */
  time: string;
  /** Short English weekday, e.g. "Wed". */
  weekday: string;
  offsetMinutes: number;
  offsetLabel: string;
  /** Difference in calendar days compared with the source date (0, +1, -1). */
  dayDelta: number;
};

export function formatInZone(instant: Date, timeZone: string): ZoneTime | null {
  if (Number.isNaN(instant.getTime()) || !isValidTimeZone(timeZone)) return null;
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(instant);
    const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
    const year = read('year');
    const month = read('month');
    const day = read('day');
    const hour = read('hour');
    const minute = read('minute');
    if (!year || !month || !day || !hour || !minute) return null;
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(instant);
    const offsetMinutes = tzOffset(timeZone, instant);
    return {
      timeZone,
      date: `${year}-${month}-${day}`,
      time: `${hour}:${minute}`,
      weekday,
      offsetMinutes,
      offsetLabel: formatOffset(offsetMinutes),
      dayDelta: 0,
    };
  } catch {
    return null;
  }
}

export function dayDifference(fromIsoDate: string, toIsoDate: string): number {
  const from = Date.parse(`${fromIsoDate}T00:00:00Z`);
  const to = Date.parse(`${toIsoDate}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function formatCalendarDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export type DateTimeInput = { date: string; time: string; sourceZone: string };

export type ConvertResult =
  | { ok: true; instant: Date; source: ZoneTime; targets: ZoneTime[] }
  | { ok: false; error: string };

export function convertDateTime(input: DateTimeInput, targetZones: string[]): ConvertResult {
  const date = parseDateInput(input.date);
  if (!date) {
    return {
      ok: false,
      error: input.date.trim() ? 'Enter a valid date in YYYY-MM-DD format.' : 'Pick a date.',
    };
  }
  const time = parseTimeInput(input.time);
  if (!time) {
    return {
      ok: false,
      error: input.time.trim() ? 'Enter a valid time in HH:MM format.' : 'Pick a time.',
    };
  }
  if (!isValidTimeZone(input.sourceZone)) return { ok: false, error: 'Choose a valid source time zone.' };
  const invalidTarget = targetZones.find((zone) => !isValidTimeZone(zone));
  if (invalidTarget) return { ok: false, error: `Unknown time zone: ${invalidTarget}` };

  const instant = wallClockToInstant(input.date, input.time, input.sourceZone);
  if (!instant) return { ok: false, error: 'That date and time could not be converted.' };
  const sourceBase = formatInZone(instant, input.sourceZone);
  if (!sourceBase) return { ok: false, error: 'That date and time could not be converted.' };
  const source: ZoneTime = { ...sourceBase, dayDelta: 0 };
  const targets: ZoneTime[] = [];
  for (const zone of targetZones) {
    const formatted = formatInZone(instant, zone);
    if (!formatted) return { ok: false, error: `Unknown time zone: ${zone}` };
    targets.push({ ...formatted, dayDelta: dayDifference(source.date, formatted.date) });
  }
  return { ok: true, instant, source, targets };
}

export const WORK_START_HOUR = 9;
export const WORK_END_HOUR = 17;

export function isWorkingHour(hour: number, start = WORK_START_HOUR, end = WORK_END_HOUR): boolean {
  return Number.isFinite(hour) && hour >= start && hour < end;
}

export type PlannerCell = {
  sourceHour: number;
  hour: number;
  minute: number;
  dayDelta: number;
  working: boolean;
};

export type PlannerRow = {
  timeZone: string;
  label: string;
  cells: PlannerCell[];
};

export type PlannerResult =
  | { ok: true; sourceZone: string; date: string; hours: number[]; rows: PlannerRow[] }
  | { ok: false; error: string };

/**
 * Build a grid of local hours in each target zone for every hour (00–23) on the
 * selected date in the source zone. DST days may repeat or skip a source hour;
 * the cells still reflect the real instant produced for that source hour.
 */
export function buildMeetingPlanner(
  dateInput: string,
  sourceZone: string,
  targetZones: string[],
): PlannerResult {
  const date = parseDateInput(dateInput);
  if (!date) {
    return {
      ok: false,
      error: dateInput.trim() ? 'Enter a valid date in YYYY-MM-DD format.' : 'Pick a date.',
    };
  }
  if (!isValidTimeZone(sourceZone)) return { ok: false, error: 'Choose a valid source time zone.' };
  const invalidTarget = targetZones.find((zone) => !isValidTimeZone(zone));
  if (invalidTarget) return { ok: false, error: `Unknown time zone: ${invalidTarget}` };

  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const instants: Date[] = [];
  for (const hour of hours) {
    const instant = wallClockToInstant(dateInput, `${pad2(hour)}:00`, sourceZone);
    if (!instant) return { ok: false, error: 'That date could not be converted.' };
    instants.push(instant);
  }

  const rows: PlannerRow[] = targetZones.map((timeZone) => ({
    timeZone,
    label: timeZoneLabel(timeZone),
    cells: hours.map((sourceHour) => {
      const instant = instants[sourceHour];
      const formatted = instant ? formatInZone(instant, timeZone) : null;
      const hour = formatted ? Number(formatted.time.slice(0, 2)) : 0;
      const minute = formatted ? Number(formatted.time.slice(3, 5)) : 0;
      return {
        sourceHour,
        hour,
        minute,
        dayDelta: formatted ? dayDifference(dateInput.trim(), formatted.date) : 0,
        working: isWorkingHour(hour),
      };
    }),
  }));

  return { ok: true, sourceZone, date: dateInput.trim(), hours, rows };
}
