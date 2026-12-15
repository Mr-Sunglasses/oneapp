export type ImageFileLike = { name: string; type: string; size: number };

export const MAX_IMAGE_FILES = 30;
export const MAX_IMAGE_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_TOTAL_IMAGE_BYTES = 80 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 10 * 1024 * 1024;

const IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif']);
const IMAGE_EXTENSION = /\.(png|jpe?g|webp|avif|gif)$/i;

export function validateImageFile(file: ImageFileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!IMAGE_MIME_TYPES.has(file.type) && !IMAGE_EXTENSION.test(file.name)) {
    return { ok: false, error: `${file.name} is not a PNG, JPEG, WebP, AVIF or GIF image.` };
  }
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_IMAGE_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 25 MB.` };
  if (file.size > LARGE_IMAGE_BYTES) {
    return { ok: true, warning: `${file.name} is large; converting may take a while and use a lot of memory on a phone.` };
  }
  return { ok: true };
}

export type ImageItem = {
  id: string;
  name: string;
  size: number;
  type: string;
};

/** Append new images, skipping duplicates by name+size and respecting caps. */
export function addImageItems(
  existing: ImageItem[],
  incoming: Array<{ id: string; file: ImageFileLike }>,
): { items: ImageItem[]; errors: string[]; warnings: string[] } {
  const items = [...existing];
  const errors: string[] = [];
  const warnings: string[] = [];
  let total = totalImageBytes(items);

  for (const { id, file } of incoming) {
    if (items.length >= MAX_IMAGE_FILES) {
      errors.push(`You can combine up to ${MAX_IMAGE_FILES} images at once.`);
      break;
    }
    const check = validateImageFile(file);
    if (!check.ok) {
      errors.push(check.error);
      continue;
    }
    if (items.some((item) => item.name === file.name && item.size === file.size)) {
      continue;
    }
    if (total + file.size > MAX_TOTAL_IMAGE_BYTES) {
      errors.push('The selected images are larger than the 80 MB combined limit.');
      break;
    }
    if (check.warning) warnings.push(check.warning);
    items.push({ id, name: file.name, size: file.size, type: file.type });
    total += file.size;
  }
  return { items, errors, warnings };
}

export function removeImageItem<T extends ImageItem>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

export function moveImageItem<T extends ImageItem>(items: T[], id: string, direction: -1 | 1): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  next[index] = items[target]!;
  next[target] = items[index]!;
  return next;
}

export function totalImageBytes(items: Array<{ size: number }>): number {
  return items.reduce((sum, item) => sum + item.size, 0);
}

export type PageSizeOption = 'auto' | 'a4' | 'letter';
export type OrientationOption = 'auto' | 'portrait' | 'landscape';

export type LayoutOptions = {
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  margin: number;
};

export type ImageLayout = {
  pageWidth: number;
  pageHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  margin: number;
};

export const PAGE_SIZES = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
} as const;

export const MARGIN_OPTIONS = [0, 12, 24] as const;

/** Long side of an auto-sized page, close to A4/Letter without giant pages from phone photos. */
export const AUTO_LONG_SIDE = 792;

export function normalizeMargin(margin: number): number {
  if (!Number.isFinite(margin)) return 0;
  return Math.min(48, Math.max(0, Math.round(margin)));
}

/**
 * Fit one image inside a page box, preserving its aspect ratio and centering it.
 * `auto` page size follows the image (capped at a sensible 792 pt long side);
 * explicit page sizes letterbox the image instead of cropping it.
 */
export function computeLayout(imageWidth: number, imageHeight: number, options: LayoutOptions): ImageLayout {
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth <= 0 || imageHeight <= 0) {
    throw new Error('Image has no usable dimensions.');
  }
  const margin = normalizeMargin(options.margin);
  let pageWidth: number;
  let pageHeight: number;

  if (options.pageSize === 'auto') {
    const shrink = Math.min(1, AUTO_LONG_SIDE / Math.max(imageWidth, imageHeight));
    pageWidth = imageWidth * shrink + margin * 2;
    pageHeight = imageHeight * shrink + margin * 2;
    if (options.orientation === 'portrait' && pageWidth > pageHeight) [pageWidth, pageHeight] = [pageHeight, pageWidth];
    if (options.orientation === 'landscape' && pageHeight > pageWidth) [pageWidth, pageHeight] = [pageHeight, pageWidth];
  } else {
    const base = PAGE_SIZES[options.pageSize];
    const longSide = Math.max(base.width, base.height);
    const shortSide = Math.min(base.width, base.height);
    const portrait = options.orientation === 'portrait' || (options.orientation === 'auto' && imageHeight >= imageWidth);
    pageWidth = portrait ? shortSide : longSide;
    pageHeight = portrait ? longSide : shortSide;
  }

  const boxWidth = Math.max(1, pageWidth - margin * 2);
  const boxHeight = Math.max(1, pageHeight - margin * 2);
  const scale = Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
    margin,
  };
}

export function imagesPdfName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `images-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.pdf`;
}

function parseTiffOrientation(bytes: Uint8Array, start: number, end: number): number | null {
  if (start + 8 > end) return null;
  const little = bytes[start] === 0x49 && bytes[start + 1] === 0x49;
  const big = bytes[start] === 0x4d && bytes[start + 1] === 0x4d;
  if (!little && !big) return null;
  const u16 = (offset: number) => {
    if (offset + 2 > end) return null;
    return little ? bytes[offset]! | (bytes[offset + 1]! << 8) : (bytes[offset]! << 8) | bytes[offset + 1]!;
  };
  const u32 = (offset: number) => {
    const a = u16(offset);
    const b = u16(offset + 2);
    if (a === null || b === null) return null;
    return little ? (a | (b << 16)) >>> 0 : ((a << 16) | b) >>> 0;
  };
  const ifdOffset = u32(start + 4);
  if (ifdOffset === null) return null;
  const count = u16(start + ifdOffset);
  if (count === null) return null;
  for (let index = 0; index < count; index += 1) {
    const entry = start + ifdOffset + 2 + index * 12;
    if (entry + 12 > end) return null;
    if (u16(entry) !== 0x0112) continue;
    const value = u16(entry + 8);
    return value !== null && value >= 1 && value <= 8 ? value : null;
  }
  return null;
}

/**
 * Read the EXIF orientation from a JPEG header. 1 means upright; 3/6/8 are the
 * rotations phone cameras commonly write. Returns null when there is no EXIF block.
 */
export function jpegExifOrientation(bytes: Uint8Array): number | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1]!;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) return null;
    const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
    if (length < 2 || offset + 2 + length > bytes.length) return null;
    const payloadStart = offset + 4;
    const payloadEnd = offset + 2 + length;
    if (
      marker === 0xe1 &&
      payloadStart + 6 <= payloadEnd &&
      bytes[payloadStart] === 0x45 &&
      bytes[payloadStart + 1] === 0x78 &&
      bytes[payloadStart + 2] === 0x69 &&
      bytes[payloadStart + 3] === 0x66
    ) {
      return parseTiffOrientation(bytes, payloadStart + 6, payloadEnd);
    }
    offset = payloadEnd;
  }
  return null;
}

