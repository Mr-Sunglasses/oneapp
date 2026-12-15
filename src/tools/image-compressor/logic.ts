export type CompressFormat = 'jpeg' | 'webp' | 'png';

export type CompressFormatInfo = {
  id: CompressFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
  note: string;
};

export const COMPRESS_FORMATS: Record<CompressFormat, CompressFormatInfo> = {
  jpeg: {
    id: 'jpeg',
    label: 'JPEG',
    mime: 'image/jpeg',
    extension: 'jpg',
    lossy: true,
    note: 'Smallest for photos. No transparency: see-through areas become white.',
  },
  webp: {
    id: 'webp',
    label: 'WebP',
    mime: 'image/webp',
    extension: 'webp',
    lossy: true,
    note: 'Usually the best size-to-quality ratio, with transparency kept.',
  },
  png: {
    id: 'png',
    label: 'PNG',
    mime: 'image/png',
    extension: 'png',
    lossy: false,
    note: 'Lossless, so the quality slider is ignored. Best for screenshots and graphics.',
  },
};

export const COMPRESS_FORMAT_LIST: CompressFormatInfo[] = [COMPRESS_FORMATS.jpeg, COMPRESS_FORMATS.webp, COMPRESS_FORMATS.png];

export const MIN_QUALITY = 30;
export const MAX_QUALITY = 95;
export const DEFAULT_QUALITY = 78;

/** Phone-safe defaults. Beyond the cap we refuse instead of crashing the tab. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 12 * 1024 * 1024;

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
    return { ok: true, warning: 'This is a large image. Compressing may take a few seconds and use a lot of memory on a phone.' };
  }
  return { ok: true };
}

export function compressedName(originalName: string, format: CompressFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}-compressed.${COMPRESS_FORMATS[format].extension}`;
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return DEFAULT_QUALITY;
  return Math.min(MAX_QUALITY, Math.max(MIN_QUALITY, Math.round(quality)));
}

export type Savings = { label: string; saved: boolean; bytes: number; percent: number };

/** Positive bytes/percent mean the output is smaller than the original. */
export function formatSavings(originalBytes: number, outputBytes: number): Savings {
  if (originalBytes <= 0 || outputBytes < 0) return { label: '—', saved: false, bytes: 0, percent: 0 };
  const bytes = originalBytes - outputBytes;
  const percent = Math.round((Math.abs(bytes) / originalBytes) * 100);
  if (percent === 0) return { label: 'Same size', saved: false, bytes, percent: 0 };
  return bytes > 0
    ? { label: `${percent}% smaller`, saved: true, bytes, percent }
    : { label: `${percent}% larger`, saved: false, bytes, percent };
}
