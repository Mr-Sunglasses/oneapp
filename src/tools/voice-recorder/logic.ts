import { formatBytes } from '@/lib/utils';

export const VOICE_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
] as const;

export const MAX_RECORDING_MS = 60 * 60 * 1000;

export function chooseVoiceMimeType(isSupported: (mimeType: string) => boolean): string | null {
  for (const candidate of VOICE_MIME_CANDIDATES) {
    if (isSupported(candidate)) return candidate;
  }
  return null;
}

export function baseMimeType(mimeType: string): string {
  return (mimeType.split(';')[0] ?? '').trim().toLowerCase();
}

/** File extension for a recorded audio MIME type. */
export function extensionForMime(mimeType: string): string {
  const base = baseMimeType(mimeType);
  const subtype = base.includes('/') ? (base.split('/')[1] ?? '') : base;
  if (subtype === 'webm') return 'webm';
  if (subtype === 'mp4' || subtype === 'm4a' || subtype === 'x-m4a') return 'm4a';
  if (subtype === 'ogg' || subtype === 'oga') return 'ogg';
  if (subtype === 'wav' || subtype === 'x-wav' || subtype === 'wave') return 'wav';
  if (subtype === 'mpeg' || subtype === 'mp3') return 'mp3';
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

export function voiceRecordingFilename(mimeType: string, date = new Date()): string {
  return recordingFilename('voice-recording', mimeType, date);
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

export function errorName(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'name' in error) {
    const name = (error as { name?: unknown }).name;
    return typeof name === 'string' ? name : undefined;
  }
  return undefined;
}

export function describeVoiceError(name: string | undefined): string {
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone permission was denied. Allow microphone access in your browser settings and try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found on this device.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The microphone is busy or unavailable. Close other apps using it and try again.';
    case 'AbortError':
      return 'Starting the microphone was cancelled. Try again.';
    default:
      return 'Could not start the microphone. Check your browser permissions and try again.';
  }
}
