import { describe, expect, it } from 'vitest';
import {
  buildIco,
  effectivePadding,
  FAVICON_ICO_NAME,
  FAVICON_ICO_SIZES,
  FAVICON_SNIPPET_NAME,
  FAVICON_SPECS,
  FAVICON_ZIP_NAME,
  faviconSnippet,
  faviconZipFilenames,
  fitImage,
  formatReduction,
  getFaviconSpecs,
  LARGE_IMAGE_BYTES,
  MASKABLE_SPEC,
  MAX_IMAGE_BYTES,
  normalizeHexColor,
  resolveIconBackground,
  validateImageFile,
} from './logic';

describe('favicon-generator logic', () => {
  it('lists the standard icon sizes with unique filenames', () => {
    expect(FAVICON_SPECS.map((spec) => spec.size)).toEqual([16, 32, 48, 180, 192, 512]);
    expect(FAVICON_SPECS.map((spec) => spec.filename)).toEqual([
      'favicon-16x16.png',
      'favicon-32x32.png',
      'favicon-48x48.png',
      'apple-touch-icon.png',
      'icon-192.png',
      'icon-512.png',
    ]);
    expect(new Set(FAVICON_SPECS.map((spec) => spec.filename)).size).toBe(FAVICON_SPECS.length);
    expect(FAVICON_ICO_SIZES).toEqual([16, 32, 48]);
    expect(FAVICON_ZIP_NAME).toBe('favicons.zip');
  });

  it('adds the optional maskable icon without replacing the standard ones', () => {
    const withMaskable = getFaviconSpecs({ maskable: true });
    expect(withMaskable).toHaveLength(FAVICON_SPECS.length + 1);
    expect(withMaskable.at(-1)).toEqual(MASKABLE_SPEC);
    expect(withMaskable.at(-1)?.size).toBe(512);
    expect(withMaskable.filter((spec) => spec.filename === 'maskable-512.png')).toHaveLength(1);
    expect(getFaviconSpecs()).toEqual(FAVICON_SPECS);
    expect(getFaviconSpecs({ maskable: false })).toHaveLength(FAVICON_SPECS.length);
  });

  it('plans the zip contents including the ICO file and snippet', () => {
    expect(faviconZipFilenames()).toEqual([
      ...FAVICON_SPECS.map((spec) => spec.filename),
      FAVICON_ICO_NAME,
      FAVICON_SNIPPET_NAME,
    ]);
    expect(faviconZipFilenames({ maskable: true })).toContain('maskable-512.png');
    expect(FAVICON_ICO_NAME).toBe('favicon.ico');
    expect(FAVICON_SNIPPET_NAME).toBe('snippet.html');
  });

  it('fits landscape and portrait images into a square with contain', () => {
    expect(fitImage(1000, 500, 512, 'contain')).toEqual({ dx: 0, dy: 128, dw: 512, dh: 256, scale: 0.512 });
    const portrait = fitImage(300, 600, 180, 'contain');
    expect(portrait.dx).toBeCloseTo(45, 6);
    expect(portrait.dy).toBeCloseTo(0, 6);
    expect(portrait.dw).toBeCloseTo(90, 6);
    expect(portrait.dh).toBeCloseTo(180, 6);
  });

  it('covers the square and centres overflow for cover', () => {
    const cover = fitImage(1000, 500, 512, 'cover');
    expect(cover.scale).toBeCloseTo(1.024, 6);
    expect(cover.dw).toBeCloseTo(1024, 6);
    expect(cover.dh).toBeCloseTo(512, 6);
    expect(cover.dx).toBeCloseTo(-256, 6);
    expect(cover.dy).toBeCloseTo(0, 6);
  });

  it('applies padding to the available area and clamps it', () => {
    const padded = fitImage(1000, 500, 512, 'contain', 10);
    expect(padded.scale).toBeCloseTo(0.4096, 6);
    expect(padded.dw).toBeCloseTo(409.6, 6);
    expect(padded.dh).toBeCloseTo(204.8, 6);
    expect(padded.dx).toBeCloseTo(51.2, 6);
    expect(padded.dy).toBeCloseTo(153.6, 6);
    expect(fitImage(100, 100, 512, 'contain', 99).dw).toBeCloseTo(512 * 0.1, 6);
    expect(fitImage(0, 0, 512, 'contain')).toEqual({ dx: 0, dy: 0, dw: 512, dh: 512, scale: 1 });
    expect(effectivePadding(0, 'maskable')).toBe(10);
    expect(effectivePadding(20, 'maskable')).toBe(20);
    expect(effectivePadding(20, 'favicon')).toBe(20);
  });

  it('normalizes colours and backgrounds', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor(' #123456 ')).toBe('#123456');
    expect(normalizeHexColor('white')).toBe('#ffffff');
    expect(normalizeHexColor('#12')).toBe('#ffffff');
    expect(resolveIconBackground(true, '#123456')).toBeNull();
    expect(resolveIconBackground(false, '#123456')).toBe('#123456');
    expect(resolveIconBackground(true, '#abc', 'maskable')).toBe('#aabbcc');
    expect(resolveIconBackground(false, 'not-a-colour')).toBe('#ffffff');
  });

  it('builds the copyable HTML link snippet', () => {
    const snippet = faviconSnippet();
    expect(snippet).toContain('<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">');
    expect(snippet).toContain('sizes="32x32"');
    expect(snippet).toContain('sizes="48x48"');
    expect(snippet).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">');
    expect(snippet).toContain('<link rel="manifest" href="/site.webmanifest">');
    expect(snippet.split('\n')).toHaveLength(5);
  });

  it('packs PNG payloads into a valid ICO container', () => {
    const png16 = Uint8Array.of(1, 2, 3);
    const png32 = Uint8Array.of(4, 5);
    const png48 = Uint8Array.of(6, 7, 8, 9);
    const ico = buildIco([
      { size: 48, data: png48 },
      { size: 16, data: png16 },
      { size: 32, data: png32 },
    ]);
    const view = new DataView(ico.buffer);

    expect(ico.byteLength).toBe(6 + 3 * 16 + 3 + 2 + 4);
    expect(view.getUint16(0, true)).toBe(0);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(3);

    expect(ico[6]).toBe(16);
    expect(ico[7]).toBe(16);
    expect(ico[10]).toBe(1);
    expect(view.getUint16(6 + 4, true)).toBe(1);
    expect(view.getUint16(6 + 6, true)).toBe(32);
    expect(view.getUint32(6 + 8, true)).toBe(3);
    expect(view.getUint32(6 + 12, true)).toBe(54);

    expect(ico[22]).toBe(32);
    expect(view.getUint32(22 + 12, true)).toBe(57);
    expect(ico[38]).toBe(48);
    expect(view.getUint32(38 + 8, true)).toBe(4);
    expect(view.getUint32(38 + 12, true)).toBe(59);

    expect(Array.from(ico.slice(54, 57))).toEqual([1, 2, 3]);
    expect(Array.from(ico.slice(57, 59))).toEqual([4, 5]);
    expect(Array.from(ico.slice(59, 63))).toEqual([6, 7, 8, 9]);
  });

  it('ignores empty ICO payloads', () => {
    const ico = buildIco([{ size: 16, data: new Uint8Array() }]);
    expect(ico.byteLength).toBe(6);
    expect(new DataView(ico.buffer).getUint16(4, true)).toBe(0);
  });

  it('validates image files and reports size changes', () => {
    expect(validateImageFile({ name: 'icon.png', type: 'image/png', size: 1024 })).toEqual({ ok: true });
    const large = validateImageFile({ name: 'icon.jpg', type: 'image/jpeg', size: LARGE_IMAGE_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large image');
    expect(validateImageFile({ name: 'icon.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageFile({ name: 'notes.txt', type: 'text/plain', size: 10 }).ok).toBe(false);
    expect(validateImageFile({ name: 'icon.png', type: 'image/png', size: 0 }).ok).toBe(false);
    expect(formatReduction(1000, 400)).toEqual({ label: '60% smaller', saved: true });
    expect(formatReduction(0, 400)).toEqual({ label: '—', saved: false });
  });
});
