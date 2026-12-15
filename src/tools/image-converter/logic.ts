export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'avif';

export type ImageFormatInfo = {
  id: ImageFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
  note: string;
};

export const IMAGE_FORMATS: Record<ImageFormat, ImageFormatInfo> = {
  png: { id: 'png', label: 'PNG', mime: 'image/png', extension: 'png', lossy: false, note: 'Lossless, supports transparency. Good for screenshots and graphics.' },
  jpeg: { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg', extension: 'jpg', lossy: true, note: 'Small photos, no transparency. Transparent areas become white.' },
  webp: { id: 'webp', label: 'WebP', mime: 'image/webp', extension: 'webp', lossy: true, note: 'Small files with transparency. Supported by all current browsers.' },
  avif: { id: 'avif', label: 'AVIF', mime: 'image/avif', extension: 'avif', lossy: true, note: 'Best compression, slower to encode — especially on phones.' },
};

export const IMAGE_FORMAT_LIST: ImageFormatInfo[] = [IMAGE_FORMATS.png, IMAGE_FORMATS.jpeg, IMAGE_FORMATS.webp, IMAGE_FORMATS.avif];

/** Phone-safe defaults. Beyond the cap we refuse instead of crashing the tab. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 12 * 1024 * 1024;

export type FileLike = { name: string; type: string; size: number };

export function validateImageFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Choose an image file (PNG, JPEG, WebP, AVIF, GIF, SVG or HEIC if your browser can open it).' };
  }
  // SVG input is allowed only when the browser can rasterise it via createImageBitmap;
  // the worker reports a clear error otherwise.
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'That image is larger than 25 MB. Resize or crop it first — phones can run out of memory.' };
  }
  if (file.size > LARGE_IMAGE_BYTES) {
    return { ok: true, warning: 'This is a large image. Processing may take a few seconds and use a lot of memory on a phone.' };
  }
  return { ok: true };
}

export function imageOutputName(originalName: string, format: ImageFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${IMAGE_FORMATS[format].extension}`;
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 80;
  return Math.min(100, Math.max(1, Math.round(quality)));
}

export function formatReduction(originalBytes: number, outputBytes: number): { label: string; saved: boolean } {
  if (originalBytes <= 0) return { label: '—', saved: false };
  const change = ((outputBytes - originalBytes) / originalBytes) * 100;
  if (Math.abs(change) < 0.5) return { label: 'Same size', saved: false };
  if (change < 0) return { label: `${Math.abs(change).toFixed(0)}% smaller`, saved: true };
  return { label: `${change.toFixed(0)}% larger`, saved: false };
}
