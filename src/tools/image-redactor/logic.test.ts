import { describe, expect, it } from 'vitest';
import {
  blurDownscale,
  clampQuality,
  isUsableRect,
  MAX_IMAGE_BYTES,
  MAX_QUALITY,
  MIN_QUALITY,
  mosaicGrid,
  normalizeRect,
  pixelBlockSize,
  previewSize,
  rectFromPoints,
  REDACT_FORMATS,
  REDACT_FORMAT_LIST,
  REDACT_MODES,
  redactedName,
  sanitizeRects,
  scaleRectFromDisplay,
  validateImageFile,
} from './logic';

describe('image redactor logic', () => {
  it('lists redaction modes and output formats', () => {
    expect(REDACT_FORMAT_LIST.map((format) => format.id)).toEqual(['png', 'jpeg']);
    expect(REDACT_FORMATS.png).toMatchObject({ mime: 'image/png', extension: 'png', lossy: false });
    expect(REDACT_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
    expect(Object.keys(REDACT_MODES)).toEqual(['black', 'pixelate', 'blur']);
    expect(REDACT_MODES.black.label).toBe('Black bar');
  });

  it('validates images with the shared limits', () => {
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: 1024 })).toEqual({ ok: true });
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.gif', type: 'text/plain', size: 1024 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 0 }).ok).toBe(false);
  });

  it('normalises rectangles drawn in any direction', () => {
    expect(rectFromPoints(10, 10, 110, 60)).toEqual({ x: 10, y: 10, width: 100, height: 50 });
    expect(rectFromPoints(110, 60, 10, 10)).toEqual({ x: 10, y: 10, width: 100, height: 50 });
    expect(normalizeRect({ x: 100, y: 100, width: -40, height: -20 })).toEqual({
      x: 60,
      y: 80,
      width: 40,
      height: 20,
    });
    expect(normalizeRect({ x: Number.NaN, y: 0, width: Number.NaN, height: 10 })).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 10,
    });
  });

  it('clamps rectangles to the image and drops unusable boxes', () => {
    expect(scaleRectFromDisplay({ x: 50, y: 25, width: 100, height: 50 }, 500, 250, 2000, 1000)).toEqual({
      x: 200,
      y: 100,
      width: 400,
      height: 200,
    });
    expect(scaleRectFromDisplay({ x: 10, y: 10, width: 100, height: 100 }, 400, 400, 800, 1600)).toEqual({
      x: 20,
      y: 40,
      width: 200,
      height: 400,
    });
    expect(scaleRectFromDisplay({ x: 0, y: 0, width: 10, height: 10 }, 0, 400, 800, 1600)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    expect(sanitizeRects(
      [
        { x: 0, y: 0, width: 2, height: 2 },
        { x: 10, y: 10, width: 50, height: 20 },
        { x: -20, y: -20, width: 40, height: 40 },
      ],
      100,
      100,
    )).toEqual([
      { x: 10, y: 10, width: 50, height: 20 },
      { x: 0, y: 0, width: 40, height: 40 },
    ]);
    expect(isUsableRect({ x: 0, y: 0, width: 2, height: 2 })).toBe(false);
    expect(isUsableRect({ x: 0, y: 0, width: 5, height: 5 })).toBe(true);
  });

  it('computes mosaic blocks, blur downscale and preview size', () => {
    expect(mosaicGrid({ x: 0, y: 0, width: 100, height: 50 }, 10)).toEqual({ cols: 10, rows: 5 });
    expect(mosaicGrid({ x: 0, y: 0, width: 101, height: 51 }, 10)).toEqual({ cols: 11, rows: 6 });
    expect(mosaicGrid({ x: 0, y: 0, width: 20, height: 20 }, 0)).toEqual({ cols: 20, rows: 20 });
    expect(blurDownscale({ x: 0, y: 0, width: 101, height: 51 }, 10)).toEqual({ width: 10, height: 5 });
    expect(blurDownscale({ x: 0, y: 0, width: 4, height: 4 }, 10)).toEqual({ width: 1, height: 1 });
    expect(pixelBlockSize(4000, 3000)).toBe(40);
    expect(pixelBlockSize(200, 100)).toBe(6);
    expect(pixelBlockSize(0, 0)).toBe(6);
    expect(previewSize(3200, 1600, 1600)).toEqual({ width: 1600, height: 800 });
    expect(previewSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
    expect(previewSize(0, 600)).toEqual({ width: 0, height: 0 });
  });

  it('names redacted files and clamps quality', () => {
    expect(redactedName('screenshot.PNG', 'jpeg')).toBe('screenshot-redacted.jpg');
    expect(redactedName('document', 'png')).toBe('document-redacted.png');
    expect(redactedName('.hidden', 'png')).toBe('image-redacted.png');
    expect(clampQuality(MIN_QUALITY - 10)).toBe(MIN_QUALITY);
    expect(clampQuality(MAX_QUALITY + 10)).toBe(MAX_QUALITY);
    expect(clampQuality(Number.NaN)).toBe(88);
  });
});
