export type DataUnit = 'B' | 'KB' | 'MB' | 'GB' | 'TB' | 'KiB' | 'MiB' | 'GiB' | 'TiB';
export type SpeedUnit = 'Mbps' | 'MB/s';

const FACTORS: Record<DataUnit, number> = {
  B: 1,
  KB: 1e3,
  MB: 1e6,
  GB: 1e9,
  TB: 1e12,
  KiB: 1024,
  MiB: 1024 ** 2,
  GiB: 1024 ** 3,
  TiB: 1024 ** 4,
};

export const DATA_UNITS = Object.keys(FACTORS) as DataUnit[];

export type DataResult = { ok: true; bytes: number; transferSeconds: number | null; rows: Array<{ unit: DataUnit; value: number }> } | { ok: false; error: string };

/**
 * Parse a user-entered non-negative decimal number. Empty or malformed values
 * return null instead of silently becoming 0; one decimal comma is accepted.
 */
export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

export function formatDataValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value);
}

export function toBytes(value: number, unit: DataUnit): number {
  return value * FACTORS[unit];
}

export function calculateDataSize(value: number, unit: DataUnit, speed?: number, speedUnit: SpeedUnit = 'Mbps'): DataResult {
  if (!Number.isFinite(value) || value < 0) return { ok: false, error: 'Enter a data size of zero or more.' };
  const bytes = toBytes(value, unit);
  let transferSeconds: number | null = null;
  if (speed !== undefined && Number.isFinite(speed) && speed > 0) {
    const bytesPerSecond = speedUnit === 'Mbps' ? (speed * 1_000_000) / 8 : speed * 1_000_000;
    transferSeconds = bytes / bytesPerSecond;
  } else if (speed !== undefined && Number.isFinite(speed) && speed < 0) {
    return { ok: false, error: 'Speed must be greater than zero.' };
  }
  return {
    ok: true,
    bytes,
    transferSeconds,
    rows: DATA_UNITS.map((item) => ({ unit: item, value: bytes / FACTORS[item] })),
  };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 1) return `${(seconds * 1000).toFixed(0)} ms`;
  if (seconds < 60) {
    const digits = seconds < 10 ? 2 : 1;
    const rounded = Number(seconds.toFixed(digits));
    if (rounded < 60) return `${rounded.toFixed(digits)} s`;
  }
  const totalSeconds = Math.round(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const rest = totalSeconds % 60;
  if (minutes < 60) return `${minutes} min ${rest} s`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}
