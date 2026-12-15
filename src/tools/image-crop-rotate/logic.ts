export type Rotation = 0 | 90 | 180 | 270;
export type FlipState = { horizontal: boolean; vertical: boolean };
export type Size = { width: number; height: number };
export type PixelRect = { x: number; y: number; width: number; height: number };
export type PercentRect = { x: number; y: number; width: number; height: number };
export type CropFormat = 'png' | 'jpeg';
export type AspectPreset = 'free' | 'square' | 'four-three' | 'sixteen-nine';

export const ASPECTS: Record<AspectPreset, number | null> = {
  free: null,
  square: 1,
  'four-three': 4 / 3,
  'sixteen-nine': 16 / 9,
};

export const ASPECT_PRESETS: Array<{ value: AspectPreset; label: string }> = [
  { value: 'free', label: 'Free' },
  { value: 'square', label: '1:1' },
  { value: 'four-three', label: '4:3' },
  { value: 'sixteen-nine', label: '16:9' },
];

export type CropFormatInfo = {
  id: CropFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
  note: string;
};

export const CROP_FORMATS: Record<CropFormat, CropFormatInfo> = {
  png: {
    id: 'png',
    label: 'PNG',
    mime: 'image/png',
    extension: 'png',
    lossy: false,
    note: 'Lossless output, ideal for screenshots and graphics. Quality is ignored.',
  },
  jpeg: {
    id: 'jpeg',
    label: 'JPEG',
    mime: 'image/jpeg',
    extension: 'jpg',
    lossy: true,
    note: 'Smaller file for photos. Transparency becomes white.',
  },
};

export const CROP_FORMAT_LIST: CropFormatInfo[] = [CROP_FORMATS.png, CROP_FORMATS.jpeg];

export const DEFAULT_QUALITY = 88;
export const MIN_QUALITY = 30;
export const MAX_QUALITY = 95;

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
    return { ok: true, warning: 'This is a large image. Editing may take a few seconds and use a lot of memory on a phone.' };
  }
  return { ok: true };
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return DEFAULT_QUALITY;
  return Math.min(MAX_QUALITY, Math.max(MIN_QUALITY, Math.round(quality)));
}

export function clampRotation(rotation: number): Rotation {
  const normalized = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  return normalized as Rotation;
}

/** Positive direction rotates clockwise (the "rotate right" button). */
export function rotateBy(current: Rotation, direction: 'left' | 'right'): Rotation {
  return clampRotation(current + (direction === 'right' ? 90 : 270));
}

export function rotatedSize(width: number, height: number, rotation: Rotation): Size {
  const safeWidth = Math.max(0, Math.round(Number.isFinite(width) ? width : 0));
  const safeHeight = Math.max(0, Math.round(Number.isFinite(height) ? height : 0));
  return clampRotation(rotation) === 90 || clampRotation(rotation) === 270
    ? { width: safeHeight, height: safeWidth }
    : { width: safeWidth, height: safeHeight };
}

/** The largest centred rectangle with the given aspect ratio, in percent. */
export function centerCropPercent(aspect: number | null, width: number, height: number): PercentRect {
  const safeWidth = Number.isFinite(width) ? width : 0;
  const safeHeight = Number.isFinite(height) ? height : 0;
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0 || safeWidth <= 0 || safeHeight <= 0) {
    return { x: 0, y: 0, width: 100, height: 100 };
  }
  const imageAspect = safeWidth / safeHeight;
  if (imageAspect > aspect) {
    const cropWidth = (aspect / imageAspect) * 100;
    return { x: (100 - cropWidth) / 2, y: 0, width: cropWidth, height: 100 };
  }
  const cropHeight = (imageAspect / aspect) * 100;
  return { x: 0, y: (100 - cropHeight) / 2, width: 100, height: cropHeight };
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function clampCrop(rect: PixelRect, imageWidth: number, imageHeight: number): PixelRect {
  const imageW = Math.max(1, Math.round(finiteOr(imageWidth, 1)));
  const imageH = Math.max(1, Math.round(finiteOr(imageHeight, 1)));
  const width = Math.min(imageW, Math.max(1, Math.round(finiteOr(rect.width, 1))));
  const height = Math.min(imageH, Math.max(1, Math.round(finiteOr(rect.height, 1))));
  const x = Math.min(Math.max(0, Math.round(finiteOr(rect.x, 0))), imageW - width);
  const y = Math.min(Math.max(0, Math.round(finiteOr(rect.y, 0))), imageH - height);
  return { x, y, width, height };
}

export function percentCropToPixels(crop: PercentRect, imageWidth: number, imageHeight: number): PixelRect {
  const width = Math.max(1, Math.round(finiteOr(imageWidth, 1)));
  const height = Math.max(1, Math.round(finiteOr(imageHeight, 1)));
  return clampCrop(
    {
      x: (finiteOr(crop.x, 0) / 100) * width,
      y: (finiteOr(crop.y, 0) / 100) * height,
      width: (finiteOr(crop.width, 100) / 100) * width,
      height: (finiteOr(crop.height, 100) / 100) * height,
    },
    width,
    height,
  );
}

export function croppedName(originalName: string, format: CropFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}-cropped.${CROP_FORMATS[format].extension}`;
}
