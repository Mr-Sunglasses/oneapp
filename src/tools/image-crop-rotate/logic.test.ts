import { describe, expect, it } from 'vitest';
import {
  ASPECTS,
  centerCropPercent,
  clampCrop,
  clampQuality,
  clampRotation,
  CROP_FORMATS,
  CROP_FORMAT_LIST,
  croppedName,
  LARGE_IMAGE_BYTES,
  MAX_IMAGE_BYTES,
  MAX_QUALITY,
  MIN_QUALITY,
  percentCropToPixels,
  rotateBy,
  rotatedSize,
  validateImageFile,
} from './logic';

describe('crop and rotate logic', () => {
  it('lists PNG and JPEG outputs', () => {
    expect(CROP_FORMAT_LIST.map((format) => format.id)).toEqual(['png', 'jpeg']);
    expect(CROP_FORMATS.png).toMatchObject({ mime: 'image/png', extension: 'png', lossy: false });
    expect(CROP_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
  });

  it('validates images with the shared limits', () => {
    expect(validateImageFile({ name: 'a.webp', type: 'image/webp', size: 1000 })).toEqual({ ok: true });
    const large = validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: LARGE_IMAGE_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large image');
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageFile({ name: 'notes.txt', type: 'text/plain', size: 100 }).ok).toBe(false);
  });

  it('calculates rotated dimensions and rotation transitions', () => {
    expect(rotatedSize(1600, 900, 0)).toEqual({ width: 1600, height: 900 });
    expect(rotatedSize(1600, 900, 90)).toEqual({ width: 900, height: 1600 });
    expect(rotatedSize(1600, 900, 180)).toEqual({ width: 1600, height: 900 });
    expect(rotatedSize(1600, 900, 270)).toEqual({ width: 900, height: 1600 });
    expect(rotateBy(0, 'right')).toBe(90);
    expect(rotateBy(0, 'left')).toBe(270);
    expect(rotateBy(270, 'right')).toBe(0);
    expect(rotateBy(90, 'left')).toBe(0);
    expect(clampRotation(450)).toBe(90);
    expect(clampRotation(-90)).toBe(270);
  });

  it('builds centred aspect crops in percent', () => {
    expect(centerCropPercent(null, 1600, 900)).toEqual({ x: 0, y: 0, width: 100, height: 100 });
    const square = centerCropPercent(ASPECTS.square, 1600, 900);
    expect(square.y).toBe(0);
    expect(square.height).toBe(100);
    expect(square.width).toBeCloseTo(56.25, 5);
    expect(square.x).toBeCloseTo(21.875, 5);
    const portrait = centerCropPercent(ASPECTS['sixteen-nine'], 900, 1600);
    expect(portrait.x).toBe(0);
    expect(portrait.width).toBe(100);
    expect(portrait.height).toBeCloseTo(31.640625, 4);
    expect(portrait.y).toBeCloseTo(34.1796875, 4);
    expect(centerCropPercent(1, 0, 0)).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  it('converts percent crops to bounded pixel crops and clamps edges', () => {
    expect(percentCropToPixels({ x: 25, y: 10, width: 50, height: 80 }, 1000, 500)).toEqual({
      x: 250,
      y: 50,
      width: 500,
      height: 400,
    });
    expect(percentCropToPixels({ x: 110, y: -5, width: 50, height: 50 }, 1000, 500)).toEqual({
      x: 500,
      y: 0,
      width: 500,
      height: 250,
    });
    expect(clampCrop({ x: -20, y: 30, width: 5000, height: 10 }, 800, 600)).toEqual({
      x: 0,
      y: 30,
      width: 800,
      height: 10,
    });
    expect(clampCrop({ x: 10, y: 10, width: 0, height: -10 }, 800, 600)).toEqual({
      x: 10,
      y: 10,
      width: 1,
      height: 1,
    });
  });

  it('names cropped files and clamps quality', () => {
    expect(croppedName('holiday.photo.PNG', 'jpeg')).toBe('holiday.photo-cropped.jpg');
    expect(croppedName('portrait', 'png')).toBe('portrait-cropped.png');
    expect(croppedName('.hidden', 'png')).toBe('image-cropped.png');
    expect(clampQuality(MIN_QUALITY - 5)).toBe(MIN_QUALITY);
    expect(clampQuality(MAX_QUALITY + 5)).toBe(MAX_QUALITY);
    expect(clampQuality(Number.NaN)).toBe(88);
  });
});
