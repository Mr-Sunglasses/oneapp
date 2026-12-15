import { describe, expect, it } from 'vitest';
import {
  clampDimension,
  clampPercent,
  clampQuality,
  computeTargetSize,
  dedupeNames,
  DEFAULT_MAX_DIMENSION,
  DEFAULT_PERCENT,
  MAX_BATCH_FILES,
  MAX_TOTAL_BYTES,
  parseDimension,
  RESIZE_FORMATS,
  RESIZE_FORMAT_LIST,
  resizedName,
  uniqueName,
  validateBatch,
  validateImageFile,
  zipFileName,
} from './logic';

const fit = { mode: 'fit' as const, maxWidth: 1000, maxHeight: 1000, percent: 50, allowUpscale: false };

describe('batch image resizer logic', () => {
  it('lists output formats with MIME types', () => {
    expect(RESIZE_FORMAT_LIST.map((format) => format.id)).toEqual(['jpeg', 'webp', 'png']);
    expect(RESIZE_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
    expect(RESIZE_FORMATS.png.lossy).toBe(false);
  });

  it('fits images inside the box while preserving aspect ratio', () => {
    expect(computeTargetSize({ width: 4000, height: 2000 }, fit)).toEqual({ width: 1000, height: 500 });
    expect(computeTargetSize({ width: 2000, height: 4000 }, fit)).toEqual({ width: 500, height: 1000 });
    expect(computeTargetSize({ width: 800, height: 600 }, fit)).toEqual({ width: 800, height: 600 });
    expect(
      computeTargetSize({ width: 4000, height: 3000 }, { ...fit, maxWidth: 1200, maxHeight: 500 }),
    ).toEqual({ width: 667, height: 500 });
  });

  it('never upscales unless explicitly allowed', () => {
    expect(computeTargetSize({ width: 300, height: 200 }, fit)).toEqual({ width: 300, height: 200 });
    expect(computeTargetSize({ width: 300, height: 200 }, { ...fit, allowUpscale: true })).toEqual({ width: 1000, height: 667 });
    expect(computeTargetSize({ width: 0, height: 200 }, fit)).toEqual({ width: 0, height: 0 });
  });

  it('handles percentage resizing with clamping', () => {
    expect(computeTargetSize({ width: 1000, height: 500 }, { ...fit, mode: 'percent', percent: 50 })).toEqual({ width: 500, height: 250 });
    expect(computeTargetSize({ width: 1000, height: 500 }, { ...fit, mode: 'percent', percent: 10 })).toEqual({ width: 100, height: 50 });
    expect(computeTargetSize({ width: 1000, height: 500 }, { ...fit, mode: 'percent', percent: 400 })).toEqual({ width: 1000, height: 500 });
    expect(computeTargetSize({ width: 1000, height: 500 }, { ...fit, mode: 'percent', percent: 400, allowUpscale: true })).toEqual({ width: 2000, height: 1000 });
  });

  it('clamps quality, dimensions, percentages and parses empty fields', () => {
    expect(clampQuality(10)).toBe(30);
    expect(clampQuality(200)).toBe(95);
    expect(clampQuality(Number.NaN)).toBe(80);
    expect(clampDimension(1)).toBe(16);
    expect(clampDimension(50_000)).toBe(12_000);
    expect(clampPercent(-5)).toBe(10);
    expect(clampPercent(999)).toBe(200);
    expect(clampPercent(Number.NaN)).toBe(DEFAULT_PERCENT);
    expect(parseDimension('')).toBe(DEFAULT_MAX_DIMENSION);
    expect(parseDimension('1440')).toBe(1440);
    expect(parseDimension('abc')).toBe(DEFAULT_MAX_DIMENSION);
  });

  it('validates single files and batch caps', () => {
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 2048 }).ok).toBe(true);
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 2048 }).ok).toBe(false);
    expect(validateBatch([]).ok).toBe(false);
    expect(validateBatch(
      Array.from({ length: MAX_BATCH_FILES + 1 }, (_, index) => ({ name: `${index}.png`, type: 'image/png', size: 100 })),
    ).ok).toBe(false);
    expect(validateBatch([{ name: 'big.png', type: 'image/png', size: MAX_TOTAL_BYTES + 1 }]).ok).toBe(false);
    expect(validateBatch([{ name: 'ok.png', type: 'image/png', size: 1024 }])).toEqual({ ok: true });
  });

  it('creates resized filenames and dedupes ZIP entries', () => {
    expect(resizedName('holiday.photo.JPG', 'webp')).toBe('holiday.photo-resized.webp');
    expect(resizedName('screenshot', 'png')).toBe('screenshot-resized.png');
    expect(resizedName('.hidden', 'jpeg')).toBe('image-resized.jpg');
    expect(dedupeNames(['a.jpg', 'a.jpg', 'a-2.jpg'])).toEqual(['a.jpg', 'a-2.jpg', 'a-2-2.jpg']);
    const used = new Set<string>();
    expect(uniqueName('photo.webp', used)).toBe('photo.webp');
    expect(uniqueName('photo.webp', used)).toBe('photo-2.webp');
    expect(zipFileName()).toBe('resized-images.zip');
  });
});
