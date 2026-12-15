export type ResizeFormat = 'jpeg' | 'webp' | 'png';
export type ResizeMode = 'fit' | 'percent';
export type Size = { width: number; height: number };

export type ResizeFormatInfo = {
  id: ResizeFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
  note: string;
};

export const RESIZE_FORMATS: Record<ResizeFormat, ResizeFormatInfo> = {
  jpeg: {
    id: 'jpeg',
    label: 'JPEG',
    mime: 'image/jpeg',
    extension: 'jpg',
    lossy: true,
    note: 'Smallest for photos. Transparency becomes white.',
  },
  webp: {
    id: 'webp',
    label: 'WebP',
    mime: 'image/webp',
    extension: 'webp',
    lossy: true,
    note: 'Small files and transparency. A good default for the web.',
  },
  png: {
    id: 'png',
    label: 'PNG',
    mime: 'image/png',
    extension: 'png',
    lossy: false,
    note: 'Lossless and sharp for graphics. Quality is ignored.',
  },
};

export const RESIZE_FORMAT_LIST: ResizeFormatInfo[] = [RESIZE_FORMATS.jpeg, RESIZE_FORMATS.webp, RESIZE_FORMATS.png];

/** Keep batches small enough that a phone can finish them without running out of memory. */
export const MAX_BATCH_FILES = 30;
export const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 12 * 1024 * 1024;

export const DEFAULT_MAX_DIMENSION = 1920;
export const MIN_DIMENSION = 16;
export const MAX_DIMENSION = 12_000;
export const DEFAULT_QUALITY = 80;
export const DEFAULT_PERCENT = 50;
export const MIN_PERCENT = 10;
export const MAX_PERCENT = 200;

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
    return { ok: true, warning: 'This is a large image. Processing may take a few seconds and use a lot of memory on a phone.' };
  }
  return { ok: true };
}

/** Batch-level caps. Per-file type and size checks are included for convenience. */
export function validateBatch(files: FileLike[]): { ok: true; warning?: string } | { ok: false; error: string } {
  if (files.length === 0) return { ok: false, error: 'Choose at least one image.' };
  if (files.length > MAX_BATCH_FILES) {
    return { ok: false, error: `Resize up to ${MAX_BATCH_FILES} images at a time (you picked ${files.length}).` };
  }
  const total = files.reduce((sum, file) => sum + Math.max(0, file.size), 0);
  if (total > MAX_TOTAL_BYTES) {
    return { ok: false, error: 'This batch is larger than 80 MB in total. Split it into smaller batches.' };
  }
  for (const file of files) {
    const check = validateImageFile(file);
    if (!check.ok) return { ok: false, error: `${file.name || 'That file'}: ${check.error}` };
  }
  if (files.length > 10) {
    return { ok: true, warning: 'Big batches take a while on a phone. Keep this tab open until the progress bar finishes.' };
  }
  const warning = files.find((file) => file.size > LARGE_IMAGE_BYTES) ? 'One or more images are large, so processing may be slow on a phone.' : undefined;
  return warning ? { ok: true, warning } : { ok: true };
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return DEFAULT_QUALITY;
  return Math.min(95, Math.max(30, Math.round(quality)));
}

export function clampDimension(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MAX_DIMENSION;
  return Math.min(MAX_DIMENSION, Math.max(MIN_DIMENSION, Math.round(value)));
}

export function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return DEFAULT_PERCENT;
  return Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, Math.round(percent)));
}

/** Empty or malformed dimension fields fall back to the default instead of producing 0 px. */
export function parseDimension(value: string, fallback = DEFAULT_MAX_DIMENSION): number {
  const trimmed = value.trim();
  if (!trimmed) return clampDimension(fallback);
  const parsed = Number(trimmed.replace(',', '.'));
  return clampDimension(Number.isFinite(parsed) ? parsed : fallback);
}

export type TargetOptions = {
  mode: ResizeMode;
  maxWidth: number;
  maxHeight: number;
  percent: number;
  allowUpscale: boolean;
};

/** Fit inside the box while preserving aspect ratio. Never upscales unless asked. */
export function computeTargetSize(source: Size, options: TargetOptions): Size {
  const width = Math.max(0, Math.round(source.width));
  const height = Math.max(0, Math.round(source.height));
  if (width === 0 || height === 0) return { width: 0, height: 0 };

  const scale =
    options.mode === 'percent'
      ? clampPercent(options.percent) / 100
      : Math.min(clampDimension(options.maxWidth) / width, clampDimension(options.maxHeight) / height);
  const bounded = options.allowUpscale ? scale : Math.min(1, scale);
  return {
    width: Math.max(1, Math.round(width * bounded)),
    height: Math.max(1, Math.round(height * bounded)),
  };
}

export function resizedName(originalName: string, format: ResizeFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}-resized.${RESIZE_FORMATS[format].extension}`;
}

/** Reserve a unique filename so a ZIP cannot contain duplicate entries. */
export function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let counter = 2;
  let candidate = `${base}-${counter}${extension}`;
  while (used.has(candidate)) {
    counter += 1;
    candidate = `${base}-${counter}${extension}`;
  }
  used.add(candidate);
  return candidate;
}

export function dedupeNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => uniqueName(name, used));
}

export function zipFileName(): string {
  return 'resized-images.zip';
}
