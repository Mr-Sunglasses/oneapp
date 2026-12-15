import { describe, expect, it } from 'vitest';
import {
  checkPageLimit,
  computeRenderSize,
  imageFileName,
  imagesZipName,
  LARGE_PDF_BYTES,
  MAX_CANVAS_DIMENSION,
  MAX_CANVAS_PIXELS,
  MAX_PAGE_IMAGES,
  parsePageRange,
  resolvePageSelection,
  sanitizeBaseName,
  scaleForDpi,
  validatePdfFile,
} from './logic';

describe('pdf-to-images logic', () => {
  it('validates PDF files and warns above 20 MB', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.PDF', type: '', size: 100 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 100 }).ok).toBe(false);

    const large = validatePdfFile({ name: 'big.pdf', type: 'application/pdf', size: LARGE_PDF_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');

    expect(validatePdfFile({ name: 'empty.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'huge.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
  });

  it('parses ranges with commas, spaces and unicode dashes', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual({ ok: true, pages: [1, 2, 3, 5] });
    expect(parsePageRange('1 \u2013 3 7', 10)).toEqual({ ok: true, pages: [1, 2, 3, 7] });
    expect(parsePageRange('3, 1-2, 3', 10)).toEqual({ ok: true, pages: [3, 1, 2] });
    expect(parsePageRange('9-12', 10)).toEqual({ ok: true, pages: [9, 10] });
    expect(parsePageRange('4', 4)).toEqual({ ok: true, pages: [4] });
  });

  it('rejects malformed ranges and starts past the document', () => {
    expect(parsePageRange('', 10).ok).toBe(false);
    expect(parsePageRange('abc', 10).ok).toBe(false);
    expect(parsePageRange('0-2', 10).ok).toBe(false);
    expect(parsePageRange('5-2', 10).ok).toBe(false);
    expect(parsePageRange('11', 10)).toEqual({
      ok: false,
      error: 'Page 11 is outside this PDF (10 pages).',
    });
    expect(parsePageRange('1', 0).ok).toBe(false);
    expect(parsePageRange('1.5', 10).ok).toBe(false);
  });

  it('resolves all pages and enforces the per-run image cap', () => {
    expect(resolvePageSelection('all', '', 3)).toEqual({ ok: true, pages: [1, 2, 3] });
    expect(resolvePageSelection('custom', '2-3', 3)).toEqual({ ok: true, pages: [2, 3] });
    expect(resolvePageSelection('all', '', 0).ok).toBe(false);
    expect(checkPageLimit(Array.from({ length: MAX_PAGE_IMAGES }, (_, index) => index + 1)).ok).toBe(true);
    expect(checkPageLimit(Array.from({ length: MAX_PAGE_IMAGES + 1 }, (_, index) => index + 1)).ok).toBe(false);
  });

  it('converts DPI to a PDF.js viewport scale', () => {
    expect(scaleForDpi(72)).toBe(1);
    expect(scaleForDpi(150)).toBeCloseTo(150 / 72, 10);
    expect(scaleForDpi(300)).toBeCloseTo(300 / 72, 10);
    expect(scaleForDpi(10)).toBe(0.5);
    expect(scaleForDpi(Number.NaN)).toBeCloseTo(150 / 72, 10);
  });

  it('clamps render sizes to the canvas dimension and pixel caps', () => {
    const letter = computeRenderSize(612, 792, 1);
    expect(letter).toEqual({ width: 612, height: 792, scale: 1, clamped: false });

    const highDpi = computeRenderSize(612, 792, scaleForDpi(300));
    expect(highDpi.clamped).toBe(false);
    expect(highDpi.width).toBe(2550);
    expect(highDpi.height).toBe(3300);

    const giant = computeRenderSize(2000, 3000, 4);
    expect(giant.clamped).toBe(true);
    expect(giant.width).toBeLessThanOrEqual(MAX_CANVAS_DIMENSION);
    expect(giant.height).toBeLessThanOrEqual(MAX_CANVAS_DIMENSION);
    expect(giant.width * giant.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);

    const hugePage = computeRenderSize(10000, 10000, 2);
    expect(hugePage.width).toBeLessThanOrEqual(MAX_CANVAS_DIMENSION);
    expect(hugePage.height).toBeLessThanOrEqual(MAX_CANVAS_DIMENSION);
    expect(hugePage.width * hugePage.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);

    const landscape = computeRenderSize(2000, 1000, 2);
    expect(landscape.width / landscape.height).toBeCloseTo(2, 5);
    expect(computeRenderSize(0, 0, 1)).toEqual({ width: 1, height: 1, scale: 1, clamped: false });
  });

  it('names per-page images and the ZIP safely', () => {
    expect(sanitizeBaseName('Report Final.PDF')).toBe('Report-Final');
    expect(sanitizeBaseName('a/b:c?.pdf')).toBe('a-b-c');
    expect(sanitizeBaseName('   ')).toBe('document');
    expect(imageFileName('Report Final.pdf', 3, 'png', 12)).toBe('Report-Final-page-03.png');
    expect(imageFileName('report.pdf', 7, 'jpeg', 100)).toBe('report-page-007.jpg');
    expect(imageFileName('report.pdf', 1, 'png')).toBe('report-page-01.png');
    expect(imagesZipName('Report Final.pdf')).toBe('Report-Final-images.zip');
  });
});
