export type AudioFormat = 'wav' | 'mp3' | 'ogg' | 'flac';
export type AudioCodecName = 'mp3' | 'opus' | 'flac';

export type AudioFormatInfo = {
  id: AudioFormat;
  label: string;
  extension: string;
  mime: string;
  codec: AudioCodecName | null;
  note: string;
};

export const AUDIO_FORMATS: Record<AudioFormat, AudioFormatInfo> = {
  wav: {
    id: 'wav',
    label: 'WAV',
    extension: 'wav',
    mime: 'audio/wav',
    codec: null,
    note: '16-bit PCM. Lossless and works in every browser — no WebCodecs needed.',
  },
  mp3: {
    id: 'mp3',
    label: 'MP3',
    extension: 'mp3',
    mime: 'audio/mpeg',
    codec: 'mp3',
    note: 'Small files that play nearly everywhere. Encoding depends on your browser.',
  },
  ogg: {
    id: 'ogg',
    label: 'OGG',
    extension: 'ogg',
    mime: 'audio/ogg',
    codec: 'opus',
    note: 'Opus audio in an Ogg container. Small files; encoding depends on your browser.',
  },
  flac: {
    id: 'flac',
    label: 'FLAC',
    extension: 'flac',
    mime: 'audio/flac',
    codec: 'flac',
    note: 'Lossless compression, larger than MP3. Encoding depends on your browser.',
  },
};

export const AUDIO_FORMAT_LIST: AudioFormatInfo[] = [
  AUDIO_FORMATS.wav,
  AUDIO_FORMATS.mp3,
  AUDIO_FORMATS.ogg,
  AUDIO_FORMATS.flac,
];

export const AUDIO_ACCEPT = 'audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.opus,.webm';
export const SUPPORTED_AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'weba', 'webm'];

export const MAX_AUDIO_BYTES = 100 * 1024 * 1024;
export const LARGE_AUDIO_BYTES = 30 * 1024 * 1024;
/**
 * 30 minutes of stereo 48 kHz Float32 PCM is about 690 MB once decoded. A
 * phone-friendly cap must stay well below what would exhaust a mobile tab;
 * longer files are rejected before decodeAudioData when the container
 * reports its duration.
 */
export const MAX_AUDIO_DURATION_SECONDS = 30 * 60;
export const WAVEFORM_BUCKETS = 200;

export type FileLike = { name: string; type: string; size: number };

function extensionOf(name: string): string {
  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot + 1) : '';
}

export function audioFileSizeError(size: number): string | null {
  if (!Number.isFinite(size) || size <= 0) return null;
  if (size > MAX_AUDIO_BYTES) return 'That audio file is larger than 100 MB. Trim or compress it first.';
  return null;
}

export function audioDurationLimitMessage(maxSeconds = MAX_AUDIO_DURATION_SECONDS): string {
  if (maxSeconds > 0 && maxSeconds % 3600 === 0) {
    const hours = maxSeconds / 3600;
    return `This audio is longer than ${hours} ${hours === 1 ? 'hour' : 'hours'}. Trim it first or choose a shorter file.`;
  }
  const minutes = Math.max(1, Math.round(maxSeconds / 60));
  return `This audio is longer than ${minutes} minutes. Trim it first or choose a shorter file.`;
}

/** Returns a user-facing error when a duration is invalid or over the cap. */
export function validateAudioDuration(
  duration: number,
  maxSeconds = MAX_AUDIO_DURATION_SECONDS,
): string | null {
  if (!Number.isFinite(duration) || duration <= 0) return 'This audio file is empty or has no playable duration.';
  if (duration > maxSeconds) return audioDurationLimitMessage(maxSeconds);
  return null;
}

export function validateAudioFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const extension = extensionOf(file.name);
  const looksLikeAudio =
    file.type.startsWith('audio/') ||
    (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(extension);
  if (!looksLikeAudio) {
    return { ok: false, error: 'Choose an audio file (MP3, WAV, OGG, M4A, AAC or FLAC).' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  const sizeError = audioFileSizeError(file.size);
  if (sizeError) return { ok: false, error: sizeError };
  if (file.size > LARGE_AUDIO_BYTES) {
    return {
      ok: true,
      warning: 'This is a large audio file. Decoding may take a few seconds and use a lot of memory on a phone.',
    };
  }
  return { ok: true };
}

/** Parses a decimal number of seconds typed by the user. Returns null when invalid. */
export function parseTimeInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Floors a duration to hundredths so an editable end value never exceeds the real duration. */
export function editableDuration(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.floor(duration * 100 + 1e-9) / 100;
}

/** Formats seconds for a number input, flooring to avoid rounding past the clip end. */
export function formatSecondsInput(seconds: number, decimals = 2): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0';
  const factor = 10 ** decimals;
  const rounded = Math.floor(seconds * factor + 1e-9) / factor;
  return String(rounded);
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds + 1e-6);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export type TrimRangeResult = { ok: true; start: number; end: number } | { ok: false; error: string };

export function resolveTrimRange(startText: string, endText: string, duration: number): TrimRangeResult {
  if (!Number.isFinite(duration) || duration <= 0) {
    return { ok: false, error: 'The audio duration is not available.' };
  }
  const start = parseTimeInput(startText);
  if (start === null) return { ok: false, error: 'Enter a start time in seconds.' };
  if (start < 0) return { ok: false, error: 'Start time cannot be negative.' };
  const end = parseTimeInput(endText);
  if (end === null) return { ok: false, error: 'Enter an end time in seconds.' };
  if (end < 0) return { ok: false, error: 'End time cannot be negative.' };
  if (start >= duration) {
    return { ok: false, error: `Start time must be before the end of the audio (${formatClock(duration)}).` };
  }
  if (end <= start) return { ok: false, error: 'End time must be after the start time.' };
  if (end > duration + 1e-6) {
    return { ok: false, error: `End time cannot be longer than the audio (${formatClock(duration)}).` };
  }
  return { ok: true, start, end: Math.min(end, duration) };
}

export function stripExtension(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').trim();
  return base || 'audio';
}

export function audioOutputName(originalName: string, format: AudioFormat): string {
  return `${stripExtension(originalName)}.${AUDIO_FORMATS[format].extension}`;
}

export function isAudioFormatAvailable(
  format: AudioFormat,
  capabilities: Partial<Record<AudioFormat, boolean>>,
): boolean {
  if (format === 'wav') return true;
  return capabilities[format] === true;
}

export function channelLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '—';
  if (count === 1) return 'Mono';
  if (count === 2) return 'Stereo';
  return `${count} channels`;
}

export function formatSampleRate(sampleRate: number): string {
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) return '—';
  const khz = sampleRate / 1000;
  const text = Number.isInteger(khz) ? String(khz) : khz.toFixed(1).replace(/\.0$/, '');
  return `${text} kHz`;
}

/** Converts a trim range in seconds to clamped sample indices. */
export function trimToSampleRange(
  start: number,
  end: number,
  sampleRate: number,
  totalFrames: number,
): { startSample: number; endSample: number } {
  const safeFrames = Number.isFinite(totalFrames) && totalFrames > 0 ? Math.floor(totalFrames) : 0;
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 0;
  const safeStart = Number.isFinite(start) ? Math.max(0, start) : 0;
  const fallbackEnd = safeRate > 0 ? safeFrames / safeRate : 0;
  const safeEnd = Number.isFinite(end) ? Math.max(0, end) : fallbackEnd;
  const rawStart = Math.round(safeStart * safeRate);
  const rawEnd = Math.round(safeEnd * safeRate);
  const startSample = Math.min(safeFrames, Math.max(0, rawStart));
  const endSample = Math.min(safeFrames, Math.max(startSample, rawEnd));
  return { startSample, endSample };
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Encodes float channels as a 16-bit PCM RIFF/WAVE file, optionally slicing a
 * sample range. Interleaves channels and clamps out-of-range samples.
 */
export function encodeWav(
  channels: readonly Float32Array[],
  sampleRate: number,
  startSample = 0,
  endSample?: number,
): ArrayBuffer {
  if (channels.length === 0) throw new Error('No audio channels to encode.');
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('Invalid sample rate.');
  const channelCount = channels.length;
  const totalFrames = channels[0]!.length;
  const start = clampInt(startSample, 0, totalFrames);
  const end = clampInt(endSample ?? totalFrames, start, totalFrames);
  const frameCount = end - start;
  const bytesPerSample = 2;
  const blockAlign = channelCount * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const roundedRate = Math.round(sampleRate);
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, roundedRate, true);
  view.setUint32(28, roundedRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let frame = start; frame < end; frame++) {
    for (let channel = 0; channel < channelCount; channel++) {
      const source = channels[channel]!;
      const raw = frame < source.length ? source[frame]! : 0;
      const clamped = Math.max(-1, Math.min(1, Number.isFinite(raw) ? raw : 0));
      const sample = Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
      view.setInt16(offset, Math.max(-32768, Math.min(32767, sample)), true);
      offset += 2;
    }
  }
  return buffer;
}

/**
 * Downsamples channel sample data into peak amplitudes (0..1) for a waveform
 * preview. Each bucket stores the largest absolute sample across all channels.
 */
export function downsamplePeaks(channels: readonly ArrayLike<number>[], buckets: number): number[] {
  if (!Number.isFinite(buckets) || buckets <= 0) return [];
  const count = Math.floor(buckets);
  const peaks = new Array<number>(count).fill(0);
  let maxLength = 0;
  for (const channel of channels) {
    if (channel.length > maxLength) maxLength = channel.length;
  }
  if (maxLength === 0) return peaks;
  const framesPerBucket = maxLength / count;
  for (const channel of channels) {
    const length = channel.length;
    for (let bucket = 0; bucket < count; bucket++) {
      const start = Math.floor(bucket * framesPerBucket);
      const end = Math.min(length, Math.max(start + 1, Math.floor((bucket + 1) * framesPerBucket)));
      let peak = peaks[bucket] ?? 0;
      for (let index = start; index < end && index < length; index++) {
        const value = Math.abs(channel[index] ?? 0);
        if (value > peak) peak = value;
      }
      peaks[bucket] = Math.min(1, peak);
    }
  }
  return peaks;
}
