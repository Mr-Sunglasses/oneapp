export type RedactMode = 'black' | 'pixelate' | 'blur';
export type RedactFormat = 'png' | 'jpeg';
export type Rect = { x: number; y: number; width: number; height: number };

export type RedactModeInfo = {
  id: RedactMode;
  label: string;
  note: string;
};

export const REDACT_MODES: Record<RedactMode, RedactModeInfo> = {
  black: {
    id: 'black',
    label: 'Black bar',
    note: 'Fully opaque black rectangles. The safest choice when in doubt.',
  },
  pixelate: {
    id: 'pixelate',
    label: 'Pixelate',
    note: 'Replaces the area with large blocks. Small text can still be guessed at low resolution.',
  },
  blur: {
    id: 'blur',
    label: 'Blur',
    note: 'Softens the area with a downscale-and-upscale approximation. Use black bars for secrets.',
  },
};

export const REDACT_MODE_LIST: RedactModeInfo[] = [REDACT_MODES.black, REDACT_MODES.pixelate, REDACT_MODES.blur];

export type RedactFormatInfo = {
  id: RedactFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
};

export const REDACT_FORMATS: Record<RedactFormat, RedactFormatInfo> = {
  png: { id: 'png', label: 'PNG', mime: 'image/png', extension: 'png', lossy: false },
  jpeg: { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg', extension: 'jpg', lossy: true },
};

export const REDACT_FORMAT_LIST: RedactFormatInfo[] = [REDACT_FORMATS.png, REDACT_FORMATS.jpeg];

export const DEFAULT_QUALITY = 88;
export const MIN_QUALITY = 30;
export const MAX_QUALITY = 95;
export const MIN_RECT_SIZE = 4;

/** Phone-safe defaults. Beyond the cap we refuse instead of crashing the tab. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 12 * 1024 * 1024;
export { MAX_DECODED_PIXELS } from '@/lib/image-dimensions';
export const MAX_PREVIEW_DIMENSION = 1600;

export type FileLike = { name: string; type: string; size: number };

export function validateImageFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Choose an image file (PNG, JPEG, WebP, AVIF or GIF).' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'That image is larger than 25 MB. Resize or crop it first — phones can run out of memory.' };
  }
  if (file.size > LARGE_IMAGE_BYTES) {
    return { ok: true, warning: 'This is a large image. Editing may take a few seconds and use a lot of memory on a phone.' };
  }
  return { ok: true };
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return DEFAULT_QUALITY;
  return Math.min(MAX_QUALITY, Math.max(MIN_QUALITY, Math.round(quality)));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** Turn a rectangle with negative width/height into a normalised one. */
export function normalizeRect(rect: Rect): Rect {
  const x = finiteOr(rect.x, 0);
  const y = finiteOr(rect.y, 0);
  const width = finiteOr(rect.width, 0);
  const height = finiteOr(rect.height, 0);
  return {
    x: Math.round(width < 0 ? x + width : x),
    y: Math.round(height < 0 ? y + height : y),
    width: Math.round(Math.abs(width)),
    height: Math.round(Math.abs(height)),
  };
}

export function rectFromPoints(x1: number, y1: number, x2: number, y2: number): Rect {
  return normalizeRect({
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  });
}

/** Clamp a rectangle to the image bounds, never returning a zero-sized box. */
export function clampRect(rect: Rect, width: number, height: number): Rect {
  const imageWidth = Math.max(1, Math.round(finiteOr(width, 1)));
  const imageHeight = Math.max(1, Math.round(finiteOr(height, 1)));
  const normalized = normalizeRect(rect);
  const clampedWidth = Math.min(imageWidth, Math.max(1, normalized.width));
  const clampedHeight = Math.min(imageHeight, Math.max(1, normalized.height));
  return {
    x: Math.min(Math.max(0, normalized.x), imageWidth - clampedWidth),
    y: Math.min(Math.max(0, normalized.y), imageHeight - clampedHeight),
    width: clampedWidth,
    height: clampedHeight,
  };
}

/** Preview pixels are scaled; map a rectangle back to the natural image size. */
export function scaleRectFromDisplay(
  rect: Rect,
  displayWidth: number,
  displayHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): Rect {
  const safeDisplayWidth = finiteOr(displayWidth, 0);
  const safeDisplayHeight = finiteOr(displayHeight, 0);
  const safeNaturalWidth = Math.max(0, finiteOr(naturalWidth, 0));
  const safeNaturalHeight = Math.max(0, finiteOr(naturalHeight, 0));
  if (safeDisplayWidth <= 0 || safeDisplayHeight <= 0 || safeNaturalWidth <= 0 || safeNaturalHeight <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const normalized = normalizeRect(rect);
  return clampRect(
    {
      x: (normalized.x / safeDisplayWidth) * safeNaturalWidth,
      y: (normalized.y / safeDisplayHeight) * safeNaturalHeight,
      width: (normalized.width / safeDisplayWidth) * safeNaturalWidth,
      height: (normalized.height / safeDisplayHeight) * safeNaturalHeight,
    },
    safeNaturalWidth,
    safeNaturalHeight,
  );
}

export function isUsableRect(rect: Rect, minSize = MIN_RECT_SIZE): boolean {
  return rect.width >= minSize && rect.height >= minSize;
}

export function sanitizeRects(rects: Rect[], width: number, height: number): Rect[] {
  const result: Rect[] = [];
  for (const rect of rects) {
    const clamped = clampRect(rect, width, height);
    if (isUsableRect(clamped)) result.push(clamped);
  }
  return result;
}

/** A block size that stays visible without turning small images into one big block. */
export function pixelBlockSize(width: number, height: number): number {
  const shortest = Math.min(Math.max(0, finiteOr(width, 0)), Math.max(0, finiteOr(height, 0)));
  return Math.min(40, Math.max(6, Math.round(shortest / 50)));
}

export function mosaicGrid(rect: Rect, blockSize: number): { cols: number; rows: number } {
  const block = Math.max(1, Math.round(finiteOr(blockSize, 1)));
  return {
    cols: Math.max(1, Math.ceil(Math.max(1, rect.width) / block)),
    rows: Math.max(1, Math.ceil(Math.max(1, rect.height) / block)),
  };
}

/** Downscale size used for the blur approximation. */
export function blurDownscale(rect: Rect, factor = 10): { width: number; height: number } {
  const divisor = Math.max(2, Math.round(finiteOr(factor, 10)));
  return {
    width: Math.max(1, Math.round(Math.max(1, rect.width) / divisor)),
    height: Math.max(1, Math.round(Math.max(1, rect.height) / divisor)),
  };
}

export function previewSize(width: number, height: number, maxDimension = MAX_PREVIEW_DIMENSION): { width: number; height: number } {
  const safeWidth = Math.max(0, finiteOr(width, 0));
  const safeHeight = Math.max(0, finiteOr(height, 0));
  if (safeWidth === 0 || safeHeight === 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxDimension / Math.max(safeWidth, safeHeight));
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

export function redactedName(originalName: string, format: RedactFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}-redacted.${REDACT_FORMATS[format].extension}`;
}
