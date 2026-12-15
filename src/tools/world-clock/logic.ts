import { tzOffset } from '@date-fns/tz';

export type WorldClockZone = {
  zone: string;
  city: string;
};

export const WORLD_CLOCK_ZONES: readonly WorldClockZone[] = [
  { zone: 'UTC', city: 'UTC' },
  { zone: 'Europe/London', city: 'London' },
  { zone: 'Europe/Berlin', city: 'Berlin' },
  { zone: 'Europe/Paris', city: 'Paris' },
  { zone: 'Europe/Madrid', city: 'Madrid' },
  { zone: 'Europe/Moscow', city: 'Moscow' },
  { zone: 'America/New_York', city: 'New York' },
  { zone: 'America/Chicago', city: 'Chicago' },
  { zone: 'America/Denver', city: 'Denver' },
  { zone: 'America/Los_Angeles', city: 'Los Angeles' },
  { zone: 'America/Sao_Paulo', city: 'São Paulo' },
  { zone: 'Africa/Lagos', city: 'Lagos' },
  { zone: 'Africa/Cairo', city: 'Cairo' },
  { zone: 'Africa/Johannesburg', city: 'Johannesburg' },
  { zone: 'Asia/Dubai', city: 'Dubai' },
  { zone: 'Asia/Kolkata', city: 'Kolkata' },
  { zone: 'Asia/Singapore', city: 'Singapore' },
  { zone: 'Asia/Shanghai', city: 'Shanghai' },
  { zone: 'Asia/Tokyo', city: 'Tokyo' },
  { zone: 'Asia/Seoul', city: 'Seoul' },
  { zone: 'Australia/Perth', city: 'Perth' },
  { zone: 'Australia/Sydney', city: 'Sydney' },
  { zone: 'Pacific/Auckland', city: 'Auckland' },
];

export const DEFAULT_WORLD_CLOCK_ZONES = [
  'UTC',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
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

export function resolveLocalTimeZone(fallback = 'UTC'): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && isValidTimeZone(zone)) return zone;
  } catch {
    // Intl unavailable or restricted.
  }
  return isValidTimeZone(fallback) ? fallback : 'UTC';
}

export function worldClockLabel(timeZone: string): string {
  const match = WORLD_CLOCK_ZONES.find((item) => item.zone === timeZone);
  if (match) return match.city;
  const last = timeZone.split('/').pop();
  return last ? last.replace(/_/g, ' ') : timeZone;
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

export function dayDifference(fromIsoDate: string, toIsoDate: string): number {
  const from = Date.parse(`${fromIsoDate}T00:00:00Z`);
  const to = Date.parse(`${toIsoDate}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

export function formatDayDelta(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return 'Same day';
  const rounded = Math.trunc(delta);
  if (Math.abs(rounded) === 1) return `${rounded > 0 ? '+' : '-'}1 day`;
  return rounded > 0 ? `+${rounded} days` : `${rounded} days`;
}

export type ZoneDateTime = {
  timeZone: string;
  /** ISO calendar date in the zone, YYYY-MM-DD. */
  date: string;
  /** 24-hour time, HH:mm:ss. */
  time: string;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
  /** Human date label such as "Thu, 15 Jan 2026". */
  dateLabel: string;
  offsetMinutes: number;
  offsetLabel: string;
};

function weekdayForIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) return '';
  return WEEKDAYS[date.getUTCDay()] ?? '';
}

/** Format an instant in a specific IANA time zone, independent of the host zone. */
export function zoneDateTime(instant: Date, timeZone: string): ZoneDateTime | null {
  if (!(instant instanceof Date) || Number.isNaN(instant.getTime())) return null;
  if (!isValidTimeZone(timeZone)) return null;
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(instant);
    const read = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? '';
    const year = Number(read('year'));
    const month = Number(read('month'));
    const day = Number(read('day'));
    const hour = Number(read('hour')) % 24;
    const minute = Number(read('minute'));
    const second = Number(read('second'));
    if (
      ![year, month, day, hour, minute, second].every(Number.isFinite) ||
      month < 1 ||
      month > 12
    ) {
      return null;
    }

    const date = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
    const weekday = weekdayForIsoDate(date);
    const monthName = MONTHS[month - 1] ?? '';
    const offsetMinutes = tzOffset(timeZone, instant);
    return {
      timeZone,
      date,
      time: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
      hour,
      minute,
      second,
      weekday,
      dateLabel: `${weekday}, ${day} ${monthName} ${year}`,
      offsetMinutes,
      offsetLabel: formatOffset(offsetMinutes),
    };
  } catch {
    return null;
  }
}

export type WorldClockRow = ZoneDateTime & {
  label: string;
  dayDelta: number;
};

export type WorldClockState = {
  local: WorldClockRow;
  zones: WorldClockRow[];
};

/** Build local + selected zone rows with day deltas relative to the local date. */
export function buildWorldClock(now: Date, localZone: string, zones: string[]): WorldClockState | null {
  const localBase = zoneDateTime(now, localZone);
  if (!localBase) return null;
  const local: WorldClockRow = { ...localBase, label: 'Local', dayDelta: 0 };
  const rows: WorldClockRow[] = [];
  for (const zone of zones) {
    if (zone === localZone) continue;
    const data = zoneDateTime(now, zone);
    if (!data) continue;
    rows.push({
      ...data,
      label: worldClockLabel(zone),
      dayDelta: dayDifference(localBase.date, data.date),
    });
  }
  return { local, zones: rows };
}

export function defaultWorldClockZones(localZone: string): string[] {
  return DEFAULT_WORLD_CLOCK_ZONES.filter((zone) => zone !== localZone);
}

export function addClockZone(zones: string[], zone: string): string[] {
  if (!isValidTimeZone(zone) || zones.includes(zone)) return zones;
  return [...zones, zone];
}

export function removeClockZone(zones: string[], zone: string): string[] {
  if (!zones.includes(zone)) return zones;
  return zones.filter((item) => item !== zone);
}

export function availableClockZones(currentZones: string[], localZone: string): WorldClockZone[] {
  return WORLD_CLOCK_ZONES.filter(
    (item) => item.zone !== localZone && !currentZones.includes(item.zone),
  );
}
