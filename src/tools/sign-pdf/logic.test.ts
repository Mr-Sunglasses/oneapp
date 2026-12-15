import { describe, expect, it } from 'vitest';
import {
  countInkPixels,
  decodePngDataUrl,
  hasSignatureInk,
  LARGE_PDF_BYTES,
  parsePageRange,
  resolveSignaturePages,
  sanitizeBaseName,
  signaturePlacement,
  signedPdfName,
  validatePdfFile,
} from './logic';

const ONE_PIXEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('sign PDF logic', () => {
  it('validates PDF files and warns above 20 MB', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.PDF', type: '', size: 10 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 10 }).ok).toBe(false);
    const large = validatePdfFile({ name: 'big.pdf', type: 'application/pdf', size: LARGE_PDF_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
    expect(validatePdfFile({ name: 'huge.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'empty.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
  });

  it('resolves last, all and custom signature pages', () => {
    expect(resolveSignaturePages('last', '', 7)).toEqual({ ok: true, pages: [7] });
    expect(resolveSignaturePages('all', '', 3)).toEqual({ ok: true, pages: [1, 2, 3] });
    expect(resolveSignaturePages('custom', '2-4, 6', 8)).toEqual({ ok: true, pages: [2, 3, 4, 6] });
    expect(resolveSignaturePages('custom', '9-12', 10)).toEqual({ ok: true, pages: [9, 10] });
    expect(resolveSignaturePages('custom', '', 10).ok).toBe(false);
    expect(resolveSignaturePages('last', '', 0).ok).toBe(false);
    expect(parsePageRange('11', 10).ok).toBe(false);
    expect(parsePageRange('3-1', 10).ok).toBe(false);
  });

  it('places a signature with PDF bottom-left coordinates on portrait pages', () => {
    const base = {
      pageWidth: 595,
      pageHeight: 842,
      imageWidth: 800,
      imageHeight: 300,
      widthPercent: 25,
    };
    const bottomRight = signaturePlacement({ ...base, position: 'bottom-right' });
    expect(bottomRight.width).toBeCloseTo(148.75, 5);
    expect(bottomRight.height).toBeCloseTo(55.78125, 5);
    expect(bottomRight.x).toBeCloseTo(410.55, 5);
    expect(bottomRight.y).toBeCloseTo(35.7, 5);
    expect(bottomRight.width / bottomRight.height).toBeCloseTo(800 / 300, 6);

    const topLeft = signaturePlacement({ ...base, position: 'top-left' });
    expect(topLeft.x).toBeCloseTo(35.7, 5);
    expect(topLeft.y).toBeCloseTo(750.51875, 5);
    expect(topLeft.y).toBeGreaterThan(bottomRight.y);

    const center = signaturePlacement({ ...base, position: 'center' });
    expect(center.x).toBeCloseTo(223.125, 5);
    expect(center.y).toBeCloseTo(393.109375, 5);

    const topRight = signaturePlacement({ ...base, position: 'top-right' });
    const bottomLeft = signaturePlacement({ ...base, position: 'bottom-left' });
    expect(topRight.x).toBeCloseTo(bottomRight.x, 5);
    expect(bottomLeft.x).toBeCloseTo(topLeft.x, 5);
  });

  it('keeps aspect ratio on landscape pages and clamps size and tall images', () => {
    const landscape = signaturePlacement({
      pageWidth: 842,
      pageHeight: 595,
      imageWidth: 800,
      imageHeight: 300,
      widthPercent: 25,
      position: 'bottom-right',
    });
    expect(landscape.width).toBeCloseTo(210.5, 5);
    expect(landscape.height).toBeCloseTo(78.9375, 5);
    expect(landscape.x).toBeCloseTo(595.8, 5);
    expect(landscape.y).toBeCloseTo(35.7, 5);

    const narrow = signaturePlacement({
      pageWidth: 595,
      pageHeight: 842,
      imageWidth: 800,
      imageHeight: 300,
      widthPercent: 5,
      position: 'center',
    });
    expect(narrow.width).toBeCloseTo(59.5, 5);
    const wide = signaturePlacement({
      pageWidth: 595,
      pageHeight: 842,
      imageWidth: 800,
      imageHeight: 300,
      widthPercent: 100,
      position: 'center',
    });
    expect(wide.width).toBeCloseTo(357, 5);

    const tall = signaturePlacement({
      pageWidth: 595,
      pageHeight: 842,
      imageWidth: 400,
      imageHeight: 1600,
      widthPercent: 25,
      position: 'center',
    });
    expect(tall.height).toBeCloseTo(421, 5);
    expect(tall.width).toBeCloseTo(105.25, 5);
    expect(tall.width / tall.height).toBeCloseTo(0.25, 6);
  });

  it('detects blank and inked signature pads', () => {
    const blank = new Uint8Array(1200);
    expect(hasSignatureInk(blank)).toBe(false);
    expect(countInkPixels(blank)).toBe(0);

    const inked = new Uint8Array(1200);
    for (let index = 0; index < 60; index += 1) inked[index] = 255;
    expect(countInkPixels(inked)).toBe(60);
    expect(hasSignatureInk(inked)).toBe(true);
    expect(hasSignatureInk(inked, 61)).toBe(false);

    const faint = new Uint8Array(1200);
    faint.fill(10);
    expect(hasSignatureInk(faint)).toBe(false);
    expect(countInkPixels(new Uint8Array([0, 15, 16, 17, 255]))).toBe(2);
  });

  it('decodes PNG data URLs and rejects other image data', () => {
    const decoded = decodePngDataUrl(`data:image/png;base64,${ONE_PIXEL_PNG}`);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(Array.from(decoded.bytes.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    }
    expect(decodePngDataUrl('data:image/jpeg;base64,abc').ok).toBe(false);
    expect(decodePngDataUrl('not a data url').ok).toBe(false);
    expect(decodePngDataUrl('data:image/png;base64,aGVsbG8=').ok).toBe(false);
  });

  it('names the signed output safely', () => {
    expect(sanitizeBaseName('Contract Final.PDF')).toBe('Contract-Final');
    expect(sanitizeBaseName('   ')).toBe('document');
    expect(signedPdfName('Contract Final.pdf')).toBe('Contract-Final-signed.pdf');
  });
});
