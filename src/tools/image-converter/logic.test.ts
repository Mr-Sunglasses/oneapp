import { describe, expect, it } from 'vitest';
import {
  clampQuality,
  formatReduction,
  imageOutputName,
  IMAGE_FORMATS,
  IMAGE_FORMAT_LIST,
  LARGE_IMAGE_BYTES,
  MAX_IMAGE_BYTES,
  validateImageFile,
} from './logic';

describe('image converter logic', () => {
  it('lists formats with MIME types and extensions', () => {
    expect(IMAGE_FORMAT_LIST.map((format) => format.id)).toEqual(['png', 'jpeg', 'webp', 'avif']);
    expect(IMAGE_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
    expect(IMAGE_FORMATS.png.lossy).toBe(false);
    expect(IMAGE_FORMATS.avif.mime).toBe('image/avif');
  });

  it('renames output files and handles names without extensions', () => {
    expect(imageOutputName('holiday.photo.JPG', 'webp')).toBe('holiday.photo.webp');
    expect(imageOutputName('screenshot', 'png')).toBe('screenshot.png');
    expect(imageOutputName('.hidden', 'avif')).toBe('image.avif');
  });

  it('accepts normal images, warns on large ones and refuses oversized or non-images', () => {
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 1024 })).toEqual({ ok: true });
    const large = validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: LARGE_IMAGE_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large image');
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 10 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 0 }).ok).toBe(false);
  });

  it('clamps quality and reports size reduction', () => {
    expect(clampQuality(0)).toBe(1);
    expect(clampQuality(101)).toBe(100);
    expect(clampQuality(79.6)).toBe(80);
    expect(clampQuality(Number.NaN)).toBe(80);
    expect(formatReduction(1000, 400)).toEqual({ label: '60% smaller', saved: true });
    expect(formatReduction(1000, 2000)).toEqual({ label: '100% larger', saved: false });
    expect(formatReduction(1000, 1001)).toEqual({ label: 'Same size', saved: false });
  });
});
