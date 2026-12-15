import { describe, expect, it } from 'vitest';
import {
  clampNumber,
  formatPageNumber,
  LARGE_PDF_BYTES,
  MAX_TILE_PLACEMENTS,
  pageNumberLabels,
  pageNumberPlacement,
  parsePageRange,
  resolvePageSelection,
  sanitizeBaseName,
  sanitizeWinAnsi,
  stampedPdfName,
  validatePdfFile,
  WATERMARK_COLORS,
  watermarkPlacements,
} from './logic';

describe('PDF page numbers and watermark logic', () => {
  it('validates PDF files and warns above 20 MB', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 10 }).ok).toBe(false);
    const large = validatePdfFile({ name: 'big.pdf', type: 'application/pdf', size: LARGE_PDF_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
    expect(validatePdfFile({ name: 'huge.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'empty.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
  });

  it('parses and clamps page ranges', () => {
    expect(parsePageRange('1-3, 5', 10)).toEqual({ ok: true, pages: [1, 2, 3, 5] });
    expect(parsePageRange('9-20', 10)).toEqual({ ok: true, pages: [9, 10] });
    expect(parsePageRange('2 \u2014 4', 10)).toEqual({ ok: true, pages: [2, 3, 4] });
    expect(parsePageRange('3, 1, 3', 5)).toEqual({ ok: true, pages: [3, 1] });
    expect(parsePageRange('11', 10).ok).toBe(false);
    expect(parsePageRange('4-2', 10).ok).toBe(false);
    expect(parsePageRange('', 10).ok).toBe(false);
    expect(resolvePageSelection('all', '', 3)).toEqual({ ok: true, pages: [1, 2, 3] });
    expect(resolvePageSelection('custom', '2', 3)).toEqual({ ok: true, pages: [2] });
  });

  it('counts labels across the selected pages with a start offset', () => {
    expect(pageNumberLabels(3, 1)).toEqual([
      { number: 1, total: 3 },
      { number: 2, total: 3 },
      { number: 3, total: 3 },
    ]);
    expect(pageNumberLabels(4, 5)).toEqual([
      { number: 5, total: 8 },
      { number: 6, total: 8 },
      { number: 7, total: 8 },
      { number: 8, total: 8 },
    ]);
    expect(pageNumberLabels(0, 1)).toEqual([]);
    expect(pageNumberLabels(2, Number.NaN)).toEqual([
      { number: 1, total: 2 },
      { number: 2, total: 2 },
    ]);
    expect(formatPageNumber('Page {n} of {total}', 2, 9)).toBe('Page 2 of 9');
    expect(formatPageNumber('{n}/{n} ({total})', 1, 1)).toBe('1/1 (1)');
    expect(formatPageNumber('', 4, 8)).toBe('4');
    expect(formatPageNumber('Draft {other}', 4, 8)).toBe('Draft {other}');
  });

  it('places page numbers in all four corners and centres', () => {
    const base = { pageWidth: 600, pageHeight: 800, textWidth: 100, fontSize: 12, margin: 20 };
    expect(pageNumberPlacement({ ...base, position: 'bottom-center' })).toEqual({ x: 250, y: 20 });
    expect(pageNumberPlacement({ ...base, position: 'bottom-right' })).toEqual({ x: 480, y: 20 });
    expect(pageNumberPlacement({ ...base, position: 'top-center' })).toEqual({ x: 250, y: 768 });
    expect(pageNumberPlacement({ ...base, position: 'top-right' })).toEqual({ x: 480, y: 768 });
    const tiny = pageNumberPlacement({
      pageWidth: 40,
      pageHeight: 40,
      textWidth: 80,
      fontSize: 12,
      margin: 20,
      position: 'top-right',
    });
    expect(tiny.x).toBeGreaterThanOrEqual(0);
    expect(tiny.y).toBeGreaterThanOrEqual(0);
  });

  it('clamps values and maps watermark colours', () => {
    expect(clampNumber(5, 10, 20, 12)).toBe(10);
    expect(clampNumber(25, 10, 20, 12)).toBe(20);
    expect(clampNumber(Number.NaN, 10, 20, 12)).toBe(12);
    expect(WATERMARK_COLORS.dark).toEqual({ r: 0.2, g: 0.2, b: 0.2 });
    expect(WATERMARK_COLORS.red.r).toBeGreaterThan(0.5);
    expect(WATERMARK_COLORS['light-gray'].r).toBeGreaterThan(WATERMARK_COLORS.dark.r);
  });

  it('centres a rotated watermark using PDF coordinates', () => {
    const [horizontal] = watermarkPlacements({
      pageWidth: 600,
      pageHeight: 800,
      textWidth: 200,
      fontSize: 40,
      angle: 0,
      mode: 'single',
    });
    expect(horizontal).toEqual({ x: 200, y: 380 });

    const [diagonal] = watermarkPlacements({
      pageWidth: 600,
      pageHeight: 800,
      textWidth: 200,
      fontSize: 40,
      angle: -45,
      mode: 'single',
    });
    const offset = (200 / 2 + 40 / 2) * Math.SQRT1_2;
    expect(diagonal!.x).toBeCloseTo(300 - offset, 6);
    expect(diagonal!.y).toBeCloseTo(400 + offset - 40 * Math.SQRT1_2, 6);

    const [upward] = watermarkPlacements({
      pageWidth: 600,
      pageHeight: 800,
      textWidth: 200,
      fontSize: 40,
      angle: 90,
      mode: 'single',
    });
    expect(upward!.x).toBeCloseTo(300 + 20, 6);
    expect(upward!.y).toBeCloseTo(400 - 100, 6);
  });

  it('tiles watermarks across portrait and landscape pages within a cap', () => {
    const portrait = watermarkPlacements({
      pageWidth: 600,
      pageHeight: 800,
      textWidth: 160,
      fontSize: 48,
      angle: -45,
      mode: 'tile',
    });
    const landscape = watermarkPlacements({
      pageWidth: 800,
      pageHeight: 600,
      textWidth: 160,
      fontSize: 48,
      angle: -45,
      mode: 'tile',
    });
    expect(portrait.length).toBeGreaterThan(4);
    expect(landscape.length).toBeGreaterThan(4);
    expect(portrait.length).toBeLessThanOrEqual(MAX_TILE_PLACEMENTS);
    expect(landscape.length).toBeLessThanOrEqual(MAX_TILE_PLACEMENTS);
    for (const placement of portrait) {
      expect(Number.isFinite(placement.x)).toBe(true);
      expect(Number.isFinite(placement.y)).toBe(true);
    }
    expect(portrait.length).not.toBe(landscape.length);
  });

  it('sanitises text for the standard Helvetica font', () => {
    expect(sanitizeWinAnsi('Café — “quote” € 10')).toBe('Café — “quote” € 10');
    expect(sanitizeWinAnsi('Draft\ncopy\t2')).toBe('Draft copy 2');
    expect(sanitizeWinAnsi('日本')).toBe('??');
    expect(sanitizeWinAnsi('ok 😀')).toBe('ok ?');
    expect(sanitizeWinAnsi('a\u0000b')).toBe('a?b');
  });

  it('names the stamped output safely', () => {
    expect(sanitizeBaseName('Report Final.PDF')).toBe('Report-Final');
    expect(sanitizeBaseName('   ')).toBe('document');
    expect(stampedPdfName('Report Final.pdf')).toBe('Report-Final-stamped.pdf');
  });
});
