export type VideoAction = 'video' | 'audio' | 'gif';
export type VideoOutputFormat = 'mp4' | 'webm';
export type GifFps = 5 | 10 | 15;

export type VideoFormatInfo = {
  id: VideoOutputFormat;
  label: string;
  extension: string;
  mime: string;
  note: string;
};

export const VIDEO_OUTPUT_FORMATS: Record<VideoOutputFormat, VideoFormatInfo> = {
  mp4: {
    id: 'mp4',
    label: 'MP4',
    extension: 'mp4',
    mime: 'video/mp4',
    note: 'Plays almost everywhere. Compatible tracks are copied without re-encoding.',
  },
  webm: {
    id: 'webm',
    label: 'WebM',
    extension: 'webm',
    mime: 'video/webm',
    note: 'Open web format. Usually re-encodes to VP9/Opus, so it is slower and needs WebCodecs.',
  },
};

export const VIDEO_OUTPUT_FORMAT_LIST: VideoFormatInfo[] = [VIDEO_OUTPUT_FORMATS.mp4, VIDEO_OUTPUT_FORMATS.webm];

export const VIDEO_ACCEPT = 'video/*,.mp4,.m4v,.mov,.webm,.mkv';
export const SUPPORTED_VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'webm', 'mkv'] as const;

/** Large files are streamed from disk, but the output still has to fit in memory. */
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
export const LARGE_VIDEO_BYTES = 100 * 1024 * 1024;

export const GIF_FPS_OPTIONS: GifFps[] = [5, 10, 15];
export const MAX_GIF_DURATION_SECONDS = 10;
export const MAX_GIF_FRAMES = 150;
export const MAX_GIF_WIDTH = 480;
export const GIF_MIME = 'image/gif';
export const WAV_MIME = 'audio/wav';

export type FileLike = { name: string; type: string; size: number };

function extensionOf(name: string): string {
  const lower = name.toLowerCase();
  const dot = lower.lastIndexOf('.');
  return dot >= 0 ? lower.slice(dot + 1) : '';
}

export function validateVideoFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const extension = extensionOf(file.name);
  const looksLikeVideo =
    file.type.startsWith('video/') ||
    (SUPPORTED_VIDEO_EXTENSIONS as readonly string[]).includes(extension);
  if (!looksLikeVideo) {
    return { ok: false, error: 'Choose a video file (MP4, WebM, MOV or MKV).' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_VIDEO_BYTES) {
    return { ok: false, error: 'That video is larger than 500 MB. Trim or compress it first — large files can run out of memory.' };
  }
  if (file.size > LARGE_VIDEO_BYTES) {
    return {
      ok: true,
      warning: 'This is a large video. Processing may take a while and use a lot of memory on a phone.',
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
    return { ok: false, error: 'The clip duration is not available.' };
  }
  const start = parseTimeInput(startText);
  if (start === null) return { ok: false, error: 'Enter a start time in seconds.' };
  if (start < 0) return { ok: false, error: 'Start time cannot be negative.' };
  const end = parseTimeInput(endText);
  if (end === null) return { ok: false, error: 'Enter an end time in seconds.' };
  if (end < 0) return { ok: false, error: 'End time cannot be negative.' };
  if (start >= duration) {
    return { ok: false, error: `Start time must be before the end of the clip (${formatClock(duration)}).` };
  }
  if (end <= start) return { ok: false, error: 'End time must be after the start time.' };
  if (end > duration + 1e-6) {
    return { ok: false, error: `End time cannot be longer than the clip (${formatClock(duration)}).` };
  }
  return { ok: true, start, end: Math.min(end, duration) };
}

export function stripExtension(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').trim();
  return base || 'video';
}

export function outputName(originalName: string, action: VideoAction, format: VideoOutputFormat): string {
  const base = stripExtension(originalName);
  if (action === 'audio') return `${base}.wav`;
  if (action === 'gif') return `${base}.gif`;
  return `${base}.${VIDEO_OUTPUT_FORMATS[format].extension}`;
}

/** Scales a video down to fit the GIF width cap while preserving aspect ratio. */
export function gifDimensions(
  width: number,
  height: number,
  maxWidth = MAX_GIF_WIDTH,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const targetWidth = Math.max(1, Math.min(Math.round(width), Math.max(1, Math.round(maxWidth))));
  const scale = targetWidth / width;
  return {
    width: targetWidth,
    height: Math.max(1, Math.round(height * scale)),
  };
}

export type GifFramePlan =
  | { ok: true; duration: number; frameCount: number; delayMs: number }
  | { ok: false; error: string };

export function gifFramePlan(start: number, end: number, fps: number): GifFramePlan {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0) {
    return { ok: false, error: 'Choose a valid trim range first.' };
  }
  if (!Number.isFinite(fps) || fps <= 0) {
    return { ok: false, error: 'Choose a valid frame rate.' };
  }
  const duration = end - start;
  if (!(duration > 0)) return { ok: false, error: 'End time must be after the start time.' };
  if (duration > MAX_GIF_DURATION_SECONDS + 1e-6) {
    return {
      ok: false,
      error: `GIF export is limited to ${MAX_GIF_DURATION_SECONDS} seconds. Shorten the trim range to continue.`,
    };
  }
  const frameCount = Math.max(1, Math.floor(duration * fps + 1e-6));
  if (frameCount > MAX_GIF_FRAMES) {
    return {
      ok: false,
      error: `GIF export is limited to ${MAX_GIF_FRAMES} frames at this frame rate. Shorten the trim range or lower the frame rate.`,
    };
  }
  return { ok: true, duration, frameCount, delayMs: Math.round(1000 / fps) };
}

export function gifFrameTimestamps(start: number, frameCount: number, fps: number): number[] {
  if (!Number.isFinite(start) || !Number.isFinite(fps) || fps <= 0) return [];
  if (!Number.isFinite(frameCount) || frameCount <= 0) return [];
  const count = Math.min(MAX_GIF_FRAMES, Math.floor(frameCount));
  return Array.from({ length: count }, (_, index) => start + index / fps);
}
