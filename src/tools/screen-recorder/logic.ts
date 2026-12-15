import { formatBytes } from '@/lib/utils';

export const SCREEN_MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
] as const;

export const MAX_SCREEN_RECORDING_MS = 60 * 60 * 1000;

export function chooseScreenMimeType(isSupported: (mimeType: string) => boolean): string | null {
  for (const candidate of SCREEN_MIME_CANDIDATES) {
    if (isSupported(candidate)) return candidate;
  }
  return null;
}

export function baseMimeType(mimeType: string): string {
  return (mimeType.split(';')[0] ?? '').trim().toLowerCase();
}

/** File extension for a recorded screen video MIME type. */
export function extensionForMime(mimeType: string): string {
  const base = baseMimeType(mimeType);
  if (base.includes('mp4')) return 'mp4';
  if (base.includes('webm')) return 'webm';
  return 'webm';
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatTimestamp(date: Date): string {
  if (Number.isNaN(date.getTime())) return 'recording';
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}-${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
}

export function recordingFilename(prefix: string, mimeType: string, date = new Date()): string {
  const stamp = formatTimestamp(date);
  const base = stamp === 'recording' ? prefix : `${prefix}-${stamp}`;
  return `${base}.${extensionForMime(mimeType)}`;
}

export function screenRecordingFilename(mimeType: string, date = new Date()): string {
  return recordingFilename('screen-recording', mimeType, date);
}

/** Elapsed display: MM:SS, or HH:MM:SS after an hour. */
export function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  return hours > 0 ? `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}` : `${pad2(minutes)}:${pad2(seconds)}`;
}

export type RecordingClock = {
  running: boolean;
  startedAt: number | null;
  accumulatedMs: number;
};

export function createRecordingClock(): RecordingClock {
  return { running: false, startedAt: null, accumulatedMs: 0 };
}

export function recordingElapsed(clock: RecordingClock, now: number): number {
  if (!clock.running || clock.startedAt === null || !Number.isFinite(now)) {
    return Math.max(0, clock.accumulatedMs);
  }
  return Math.max(0, clock.accumulatedMs + Math.max(0, now - clock.startedAt));
}

export function startRecordingClock(clock: RecordingClock, now: number): RecordingClock {
  if (clock.running) return clock;
  return { running: true, startedAt: now, accumulatedMs: Math.max(0, clock.accumulatedMs) };
}

export function pauseRecordingClock(clock: RecordingClock, now: number): RecordingClock {
  if (!clock.running || clock.startedAt === null) return clock;
  return { running: false, startedAt: null, accumulatedMs: recordingElapsed(clock, now) };
}

export function resumeRecordingClock(clock: RecordingClock, now: number): RecordingClock {
  if (clock.running) return clock;
  return { running: true, startedAt: now, accumulatedMs: Math.max(0, clock.accumulatedMs) };
}

export function stopRecordingClock(clock: RecordingClock, now: number): RecordingClock {
  return { running: false, startedAt: null, accumulatedMs: recordingElapsed(clock, now) };
}

export function formatRecordingSize(bytes: number): string {
  return formatBytes(bytes);
}

export type ScreenSupportInput = {
  mounted: boolean;
  secureContext: boolean;
  isDesktop: boolean;
  hasDisplayMedia: boolean;
  hasMediaRecorder: boolean;
};

export type ScreenSupportStatus = 'checking' | 'ready' | 'desktop-only' | 'insecure' | 'unsupported';

export function screenSupportStatus(input: ScreenSupportInput): ScreenSupportStatus {
  if (!input.mounted) return 'checking';
  if (!input.isDesktop) return 'desktop-only';
  if (!input.secureContext) return 'insecure';
  if (!input.hasDisplayMedia || !input.hasMediaRecorder) return 'unsupported';
  return 'ready';
}

/** Some browsers reject getDisplayMedia when audio is requested; retry video-only for these. */
export function shouldRetryScreenVideoOnly(name: string | undefined): boolean {
  return name === 'OverconstrainedError' || name === 'TypeError' || name === 'NotSupportedError';
}

export function errorName(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === 'string' ? name : undefined;
  }
  return undefined;
}

export function describeScreenError(name: string | undefined): string {
  switch (name) {
    case 'NotAllowedError':
    case 'AbortError':
      return 'Screen sharing was cancelled. Choose a screen or window to record when you are ready.';
    case 'NotFoundError':
      return 'No screen or window was available to record.';
    case 'NotReadableError':
      return 'The screen could not be captured. Close other screen recorders and try again.';
    case 'SecurityError':
      return 'Screen recording is blocked in this context. Make sure the page is open over HTTPS.';
    case 'TypeError':
    case 'NotSupportedError':
      return 'This browser does not support screen recording.';
    default:
      return 'Could not start screen recording. Check your browser permissions and try again.';
  }
}
