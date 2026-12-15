export const MIN_DB = -100;
export const LEVEL_FLOOR_DB = -60;
export const SIGNAL_THRESHOLD_PERCENT = 12;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Root-mean-square amplitude of time-domain samples in [-1, 1]. */
export function computeRms(samples: ArrayLike<number>): number {
  if (!samples || samples.length === 0) return 0;
  let sumSquares = 0;
  let count = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    if (!Number.isFinite(value)) continue;
    const clamped = clamp(value, -1, 1);
    sumSquares += clamped * clamped;
    count += 1;
  }
  if (count === 0) return 0;
  return Math.min(1, Math.sqrt(sumSquares / count));
}

/** Peak absolute amplitude of time-domain samples in [-1, 1]. */
export function computePeak(samples: ArrayLike<number>): number {
  if (!samples || samples.length === 0) return 0;
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    if (!Number.isFinite(value)) continue;
    peak = Math.max(peak, Math.abs(value));
  }
  return Math.min(1, peak);
}

/** Convert a linear amplitude (0..1) to decibels, clamped to [MIN_DB, 0]. */
export function amplitudeToDb(amplitude: number): number {
  if (!Number.isFinite(amplitude)) return MIN_DB;
  const value = Math.min(1, Math.abs(amplitude));
  if (value <= 0) return MIN_DB;
  return Math.max(MIN_DB, 20 * Math.log10(value));
}

/** Map decibels to a 0..100 meter percentage, with `floorDb` at 0% and 0 dB at 100%. */
export function dbToPercent(db: number, floorDb = LEVEL_FLOOR_DB): number {
  if (!Number.isFinite(db)) return 0;
  const floor = Math.min(-1, floorDb);
  if (db <= floor) return 0;
  if (db >= 0) return 100;
  return Math.round(((db - floor) / -floor) * 100);
}

export function isSignalDetected(percent: number, thresholdPercent = SIGNAL_THRESHOLD_PERCENT): boolean {
  return Number.isFinite(percent) && percent >= thresholdPercent;
}

export type AudioLevel = {
  rms: number;
  peak: number;
  db: number;
  peakDb: number;
  percent: number;
  signalDetected: boolean;
};

export function computeAudioLevel(
  samples: ArrayLike<number>,
  options: { floorDb?: number; thresholdPercent?: number } = {},
): AudioLevel {
  const rms = computeRms(samples);
  const peak = computePeak(samples);
  const db = amplitudeToDb(rms);
  const peakDb = amplitudeToDb(peak);
  const floorDb = options.floorDb ?? LEVEL_FLOOR_DB;
  const thresholdPercent = options.thresholdPercent ?? SIGNAL_THRESHOLD_PERCENT;
  const percent = dbToPercent(db, floorDb);
  return {
    rms,
    peak,
    db,
    peakDb,
    percent,
    signalDetected: isSignalDetected(percent, thresholdPercent),
  };
}

export type MediaDeviceLike = {
  deviceId: string;
  kind: string;
  label: string;
};

export type DeviceOption = {
  value: string;
  label: string;
};

/** Build labelled <select> options for cameras or microphones, with fallback names. */
export function buildDeviceOptions(
  devices: readonly MediaDeviceLike[],
  kind: 'videoinput' | 'audioinput',
): DeviceOption[] {
  const noun = kind === 'videoinput' ? 'Camera' : 'Microphone';
  return devices
    .filter((device) => device.kind === kind && device.deviceId)
    .map((device, index) => ({
      value: device.deviceId,
      label: device.label.trim() || `${noun} ${index + 1}`,
    }));
}

export function formatResolution(settings: { width?: number; height?: number }): string {
  const { width, height } = settings;
  if (!width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 'Resolution unavailable';
  }
  return `${Math.round(width)} × ${Math.round(height)}`;
}

export function formatFrameRate(frameRate?: number): string {
  if (!frameRate || !Number.isFinite(frameRate) || frameRate <= 0) return 'Frame rate unavailable';
  const rounded = Math.round(frameRate * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} fps`;
}

export function formatVideoTrackInfo(settings: { width?: number; height?: number; frameRate?: number }): string {
  const parts: string[] = [];
  if (
    typeof settings.width === 'number' &&
    typeof settings.height === 'number' &&
    settings.width > 0 &&
    settings.height > 0
  ) {
    parts.push(formatResolution(settings));
  }
  if (typeof settings.frameRate === 'number' && Number.isFinite(settings.frameRate) && settings.frameRate > 0) {
    parts.push(formatFrameRate(settings.frameRate));
  }
  return parts.length > 0 ? parts.join(' · ') : 'Stream details unavailable';
}

export type StoppableStream = {
  getTracks(): Array<{ stop(): void }>;
};

export function stopMediaStream(stream: StoppableStream | null | undefined): void {
  if (!stream) return;
  try {
    for (const track of stream.getTracks()) track.stop();
  } catch {
    // Ignore streams that are already torn down.
  }
}

export function errorName(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === 'string' ? name : undefined;
  }
  return undefined;
}

export function describeDeviceError(name: string | undefined, kind: 'camera' | 'microphone'): string {
  const label = kind === 'camera' ? 'Camera' : 'Microphone';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `${label} permission was denied. Allow ${kind} access in your browser settings and try again.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return kind === 'camera' ? 'No camera was found on this device.' : 'No microphone was found on this device.';
    case 'NotReadableError':
    case 'TrackStartError':
      return `The ${kind} is busy or unavailable. Close other apps using it and try again.`;
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return `The selected ${kind} is no longer available. Choose another device and try again.`;
    default:
      return `Could not start the ${kind}. Check your browser permissions and try again.`;
  }
}
