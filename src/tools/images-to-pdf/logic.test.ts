import { describe, expect, it } from 'vitest';
import {
  AUTO_LONG_SIDE,
  LARGE_IMAGE_BYTES,
  MAX_IMAGE_FILES,
  addImageItems,
  computeLayout,
  imagesPdfName,
  jpegExifOrientation,
  moveImageItem,
  normalizeMargin,
  removeImageItem,
  totalImageBytes,
  validateImageFile,
  type ImageItem,
} from './logic';

const img = (name: string, size = 1000, type = 'image/png') => ({ id: name, file: { name, type, size } });

function jpegWithExif(orientation: number, littleEndian = true): Uint8Array {
  const u16 = (value: number) => (littleEndian ? [value & 0xff, (value >> 8) & 0xff] : [(value >> 8) & 0xff, value & 0xff]);
  const u32 = (value: number) =>
    littleEndian
      ? [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff]
      : [(value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
  const tiff = [
    ...(littleEndian ? [0x49, 0x49, 0x2a, 0x00] : [0x4d, 0x4d, 0x00, 0x2a]),
    ...u32(8),
    ...u16(1),
    ...u16(0x0112),
    ...u16(3),
    ...u32(1),
    ...u16(orientation),
    ...u16(0),
    ...u32(0),
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const length = payload.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...payload, 0xff, 0xda, 0x00, 0x02]);
}

describe('images to PDF logic', () => {
  it('validates image types, size and large-file warnings', () => {
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 100 })).toEqual({ ok: true });
    expect(validateImageFile({ name: 'a.JPG', type: '', size: 100 })).toEqual({ ok: true });
    expect(validateImageFile({ name: 'a.webp', type: 'image/webp', size: 100 })).toEqual({ ok: true });
    expect(validateImageFile({ name: 'a.avif', type: 'image/avif', size: 100 })).toEqual({ ok: true });
    expect(validateImageFile({ name: 'a.gif', type: 'image/gif', size: 100 })).toEqual({ ok: true });
    expect(validateImageFile({ name: 'a.svg', type: 'image/svg+xml', size: 100 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.heic', type: 'image/heic', size: 100 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 100 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 0 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 26 * 1024 * 1024 }).ok).toBe(false);
    const large = validateImageFile({ name: 'big.png', type: 'image/png', size: LARGE_IMAGE_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
  });

  it('adds images, skips duplicates and enforces caps', () => {
    const result = addImageItems([], [
      img('a.png'),
      img('a.png'),
      { id: 'x', file: { name: 'notes.txt', type: 'text/plain', size: 5 } },
      img('b.jpg', 2000, 'image/jpeg'),
    ]);
    expect(result.items.map((item) => item.name)).toEqual(['a.png', 'b.jpg']);
    expect(result.errors).toHaveLength(1);
    expect(totalImageBytes(result.items)).toBe(3000);

    const tooMany = Array.from({ length: MAX_IMAGE_FILES + 2 }, (_, index) => img(`f${index}.png`));
    const capped = addImageItems([], tooMany);
    expect(capped.items).toHaveLength(MAX_IMAGE_FILES);
    expect(capped.errors[0]).toContain(String(MAX_IMAGE_FILES));

    const big = addImageItems([], [
      img('a.png', 24 * 1024 * 1024),
      img('b.png', 24 * 1024 * 1024),
      img('c.png', 24 * 1024 * 1024),
      img('d.png', 24 * 1024 * 1024),
    ]);
    expect(big.items).toHaveLength(3);
    expect(big.errors[0]).toContain('80 MB');
  });

  it('moves and removes images', () => {
    const items: ImageItem[] = [
      { id: '1', name: 'one.png', size: 10, type: 'image/png' },
      { id: '2', name: 'two.png', size: 20, type: 'image/png' },
      { id: '3', name: 'three.png', size: 30, type: 'image/png' },
    ];
    expect(moveImageItem(items, '1', 1).map((item) => item.id)).toEqual(['2', '1', '3']);
    expect(moveImageItem(items, '3', 1).map((item) => item.id)).toEqual(['1', '2', '3']);
    expect(moveImageItem(items, '1', -1)).toBe(items);
    expect(removeImageItem(items, '2').map((item) => item.id)).toEqual(['1', '3']);
    expect(removeImageItem(items, 'missing')).toHaveLength(3);
  });

  it('fits images inside A4 and Letter pages with margins', () => {
    const a4 = computeLayout(1000, 500, { pageSize: 'a4', orientation: 'portrait', margin: 0 });
    expect(a4.pageWidth).toBeCloseTo(595.28);
    expect(a4.pageHeight).toBeCloseTo(841.89);
    expect(a4.width).toBeCloseTo(595.28);
    expect(a4.height).toBeCloseTo(297.64);
    expect(a4.x).toBeCloseTo(0);
    expect(a4.y).toBeCloseTo((841.89 - 297.64) / 2);

    const a4Auto = computeLayout(1000, 500, { pageSize: 'a4', orientation: 'auto', margin: 0 });
    expect(a4Auto.pageWidth).toBeCloseTo(841.89);
    expect(a4Auto.pageHeight).toBeCloseTo(595.28);
    expect(a4Auto.width).toBeCloseTo(841.89);
    expect(a4Auto.height).toBeCloseTo(420.945);
    expect(a4Auto.y).toBeCloseTo((595.28 - 420.945) / 2);

    const letter = computeLayout(500, 1000, { pageSize: 'letter', orientation: 'portrait', margin: 12 });
    expect(letter.pageWidth).toBe(612);
    expect(letter.pageHeight).toBe(792);
    expect(letter.width).toBeCloseTo(384);
    expect(letter.height).toBeCloseTo(768);
    expect(letter.x).toBeCloseTo(114);
    expect(letter.y).toBe(12);
  });

  it('sizes auto pages from the image and respects orientation', () => {
    const wide = computeLayout(1000, 500, { pageSize: 'auto', orientation: 'auto', margin: 0 });
    expect(wide.pageWidth).toBeCloseTo(AUTO_LONG_SIDE);
    expect(wide.pageHeight).toBeCloseTo(396);
    expect(wide.width).toBeCloseTo(792);
    expect(wide.height).toBeCloseTo(396);
    expect(wide.x).toBe(0);
    expect(wide.y).toBe(0);

    const small = computeLayout(100, 200, { pageSize: 'auto', orientation: 'auto', margin: 0 });
    expect(small.pageWidth).toBe(100);
    expect(small.pageHeight).toBe(200);
    expect(small.width).toBe(100);
    expect(small.height).toBe(200);

    const padded = computeLayout(1000, 500, { pageSize: 'auto', orientation: 'auto', margin: 12 });
    expect(padded.pageWidth).toBeCloseTo(816);
    expect(padded.pageHeight).toBeCloseTo(420);
    expect(padded.x).toBe(12);
    expect(padded.y).toBe(12);
    expect(padded.width).toBeCloseTo(792);
    expect(padded.height).toBeCloseTo(396);

    const forcedLandscape = computeLayout(500, 1000, { pageSize: 'auto', orientation: 'landscape', margin: 12 });
    expect(forcedLandscape.pageWidth).toBeCloseTo(816);
    expect(forcedLandscape.pageHeight).toBeCloseTo(420);
    expect(forcedLandscape.width).toBeCloseTo(198);
    expect(forcedLandscape.height).toBeCloseTo(396);
    expect(forcedLandscape.x).toBeCloseTo((816 - 198) / 2);
    expect(forcedLandscape.y).toBe(12);
  });

  it('normalizes margins and rejects unusable dimensions', () => {
    expect(normalizeMargin(12)).toBe(12);
    expect(normalizeMargin(-4)).toBe(0);
    expect(normalizeMargin(Number.NaN)).toBe(0);
    expect(normalizeMargin(200)).toBe(48);
    expect(() => computeLayout(0, 100, { pageSize: 'a4', orientation: 'auto', margin: 0 })).toThrow();
    expect(() => computeLayout(100, Number.NaN, { pageSize: 'a4', orientation: 'auto', margin: 0 })).toThrow();
  });

  it('names the output PDF', () => {
    expect(imagesPdfName(new Date(2026, 11, 15, 9, 5))).toBe('images-20261215-0905.pdf');
  });

  it('reads EXIF orientation from JPEG headers', () => {
    expect(jpegExifOrientation(jpegWithExif(6))).toBe(6);
    expect(jpegExifOrientation(jpegWithExif(8, false))).toBe(8);
    expect(jpegExifOrientation(jpegWithExif(1))).toBe(1);
    expect(jpegExifOrientation(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(jpegExifOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00]))).toBeNull();
    expect(jpegExifOrientation(new Uint8Array(0))).toBeNull();
  });
});
