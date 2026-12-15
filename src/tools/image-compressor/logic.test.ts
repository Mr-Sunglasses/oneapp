import { describe, expect, it } from 'vitest';
import {
  clampQuality,
  COMPRESS_FORMATS,
  COMPRESS_FORMAT_LIST,
  compressedName,
  DEFAULT_QUALITY,
  formatSavings,
  LARGE_IMAGE_BYTES,
  MAX_IMAGE_BYTES,
  MAX_QUALITY,
  MIN_QUALITY,
  validateImageFile,
} from './logic';

describe('image compressor logic', () => {
  it('lists the supported output formats', () => {
    expect(COMPRESS_FORMAT_LIST.map((format) => format.id)).toEqual(['jpeg', 'webp', 'png']);
    expect(COMPRESS_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
    expect(COMPRESS_FORMATS.webp.mime).toBe('image/webp');
    expect(COMPRESS_FORMATS.png.lossy).toBe(false);
  });

  it('accepts images, warns about large ones and refuses oversized or non-images', () => {
    expect(validateImageFile({ name: 'photo.png', type: 'image/png', size: 1024 })).toEqual({ ok: true });
    const large = validateImageFile({ name: 'photo.jpg', type: 'image/jpeg', size: LARGE_IMAGE_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large image');
    expect(validateImageFile({ name: 'photo.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageFile({ name: 'scan.pdf', type: 'application/pdf', size: 10 }).ok).toBe(false);
    expect(validateImageFile({ name: 'empty.png', type: 'image/png', size: 0 }).ok).toBe(false);
  });

  it('derives a compressed filename with the right extension', () => {
    expect(compressedName('holiday.photo.JPEG', 'webp')).toBe('holiday.photo-compressed.webp');
    expect(compressedName('screenshot', 'png')).toBe('screenshot-compressed.png');
    expect(compressedName('.hidden', 'jpeg')).toBe('image-compressed.jpg');
    expect(compressedName('archive.tar.gz', 'jpeg')).toBe('archive.tar-compressed.jpg');
  });

  it('clamps quality to the supported range', () => {
    expect(clampQuality(MIN_QUALITY - 20)).toBe(MIN_QUALITY);
    expect(clampQuality(MAX_QUALITY + 20)).toBe(MAX_QUALITY);
    expect(clampQuality(64.4)).toBe(64);
    expect(clampQuality(Number.NaN)).toBe(DEFAULT_QUALITY);
    expect(clampQuality(Number.POSITIVE_INFINITY)).toBe(DEFAULT_QUALITY);
  });

  it('reports savings in bytes and percent, including when the output grows', () => {
    expect(formatSavings(1000, 400)).toEqual({ label: '60% smaller', saved: true, bytes: 600, percent: 60 });
    expect(formatSavings(1000, 2500)).toEqual({ label: '150% larger', saved: false, bytes: -1500, percent: 150 });
    expect(formatSavings(1000, 999)).toEqual({ label: 'Same size', saved: false, bytes: 1, percent: 0 });
    expect(formatSavings(0, 100)).toEqual({ label: '—', saved: false, bytes: 0, percent: 0 });
  });
});
