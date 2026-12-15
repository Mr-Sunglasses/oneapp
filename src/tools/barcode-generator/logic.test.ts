import { describe, expect, it } from 'vitest';
import bwipjs from 'bwip-js/node';
import {
  BARCODE_FORMATS,
  BARCODE_FORMAT_LIST,
  barcodeErrorMessage,
  barcodeOptions,
  barcodeOutputName,
  clampHeight,
  clampScale,
  gtinCheckDigit,
  MAX_LINEAR_BARCODE_CHARS,
  validateBarcode,
} from './logic';

describe('barcode-generator logic', () => {
  it('exposes format metadata with valid bwip-js bcid names', () => {
    expect(BARCODE_FORMAT_LIST.map((format) => format.id)).toEqual([
      'ean13',
      'ean8',
      'upca',
      'code128',
      'code39',
      'datamatrix',
      'pdf417',
    ]);
    expect(BARCODE_FORMATS.ean13.bcid).toBe('ean13');
    expect(BARCODE_FORMATS.datamatrix.bcid).toBe('datamatrix');
    expect(BARCODE_FORMATS.pdf417.is2d).toBe(true);
    expect(BARCODE_FORMATS.code128.is2d).toBe(false);
    const known = new Set(bwipjs.symbolList.map((symbol) => symbol.bcid));
    for (const format of BARCODE_FORMAT_LIST) {
      expect(known.has(format.bcid), format.bcid).toBe(true);
    }
  });

  it('calculates GS1 check digits', () => {
    expect(gtinCheckDigit('590123412345')).toBe(7);
    expect(gtinCheckDigit('9638507')).toBe(4);
    expect(gtinCheckDigit('03600029145')).toBe(2);
  });

  it('validates and normalises EAN/UPC digits', () => {
    expect(validateBarcode('ean13', '590123412345')).toEqual({ ok: true, text: '5901234123457' });
    expect(validateBarcode('ean13', '5901234123457')).toEqual({ ok: true, text: '5901234123457' });
    expect(validateBarcode('ean13', '590 1234-12345')).toEqual({ ok: true, text: '5901234123457' });
    expect(validateBarcode('ean13', '5901234123450')).toMatchObject({ ok: false });
    expect(validateBarcode('ean13', '59012341234')).toMatchObject({ ok: false });
    expect(validateBarcode('ean13', '59012341234a')).toMatchObject({ ok: false });
    expect(validateBarcode('ean13', '')).toMatchObject({ ok: false });

    expect(validateBarcode('ean8', '9638507')).toEqual({ ok: true, text: '96385074' });
    expect(validateBarcode('ean8', '96385074')).toEqual({ ok: true, text: '96385074' });
    expect(validateBarcode('ean8', '96385075').ok).toBe(false);
    expect(validateBarcode('ean8', '963850').ok).toBe(false);

    expect(validateBarcode('upca', '03600029145')).toEqual({ ok: true, text: '036000291452' });
    expect(validateBarcode('upca', '036000291452')).toEqual({ ok: true, text: '036000291452' });
    expect(validateBarcode('upca', '036000291450').ok).toBe(false);
  });

  it('validates text formats and normalises Code 39 uppercase', () => {
    expect(validateBarcode('code128', '  INV-2026-001  ')).toEqual({ ok: true, text: 'INV-2026-001' });
    expect(validateBarcode('code128', '').ok).toBe(false);
    expect(validateBarcode('code128', 'café').ok).toBe(false);

    expect(validateBarcode('code39', 'abc-123')).toEqual({ ok: true, text: 'ABC-123' });
    expect(validateBarcode('code39', 'abc_123').ok).toBe(false);
    expect(validateBarcode('code39', '').ok).toBe(false);

    expect(validateBarcode('code128', 'x'.repeat(MAX_LINEAR_BARCODE_CHARS)).ok).toBe(true);
    expect(validateBarcode('code128', 'x'.repeat(MAX_LINEAR_BARCODE_CHARS + 1)).ok).toBe(false);
    expect(validateBarcode('code39', 'x'.repeat(MAX_LINEAR_BARCODE_CHARS)).ok).toBe(true);
    expect(validateBarcode('code39', 'x'.repeat(MAX_LINEAR_BARCODE_CHARS + 1)).ok).toBe(false);

    expect(validateBarcode('datamatrix', ' Hello 123 ')).toEqual({ ok: true, text: 'Hello 123' });
    expect(validateBarcode('datamatrix', 'x'.repeat(2001)).ok).toBe(false);
    expect(validateBarcode('pdf417', 'Boarding pass 24A')).toEqual({ ok: true, text: 'Boarding pass 24A' });
    expect(validateBarcode('pdf417', 'x'.repeat(1801)).ok).toBe(false);
  });

  it('maps options, clamps scale and height and omits text options for 2D codes', () => {
    expect(clampScale(0)).toBe(1);
    expect(clampScale(9)).toBe(4);
    expect(clampScale(2.6)).toBe(3);
    expect(clampScale(Number.NaN)).toBe(2);
    expect(clampHeight(1)).toBe(4);
    expect(clampHeight(100)).toBe(40);
    expect(clampHeight(Number.NaN)).toBe(12);

    const linear = barcodeOptions({
      format: 'ean13',
      text: '5901234123457',
      scale: 3,
      height: 18,
      includeText: true,
      background: 'white',
    });
    expect(linear).toEqual({
      bcid: 'ean13',
      text: '5901234123457',
      scale: 3,
      height: 18,
      includetext: true,
      guardwhitespace: true,
      backgroundcolor: 'FFFFFF',
      barcolor: '000000',
      textcolor: '000000',
    });

    const matrix = barcodeOptions({
      format: 'datamatrix',
      text: 'Hello',
      scale: 99,
      height: 0,
      includeText: true,
      background: 'transparent',
    });
    expect(matrix).toEqual({
      bcid: 'datamatrix',
      text: 'Hello',
      scale: 4,
      height: 4,
      barcolor: '000000',
      textcolor: '000000',
    });
    expect(matrix).not.toHaveProperty('includetext');
    expect(matrix).not.toHaveProperty('backgroundcolor');
  });

  it('writes safe filenames', () => {
    expect(barcodeOutputName('ean13', '5901234123457', 'png')).toBe('ean13-5901234123457.png');
    expect(barcodeOutputName('code128', 'Hello world / 42', 'svg')).toBe('code128-hello-world-42.svg');
    expect(barcodeOutputName('datamatrix', '   ', 'png')).toBe('datamatrix-code.png');
  });

  it('explains encoding errors in plain language', () => {
    expect(barcodeErrorMessage(new Error('Error: bwipp.ean13badCheckDigit#6915: Incorrect EAN-13 check digit provided'))).toContain(
      'check digit',
    );
    expect(barcodeErrorMessage(new Error('bwipp.code39badCharacter#10257: bad'))).toContain('Code 39');
    expect(barcodeErrorMessage(new Error('bwipp: unrecognized option'))).toContain('not supported');
    expect(barcodeErrorMessage(new Error('Error: bwipp.something: value too long'))).toBe('value too long');
    expect(barcodeErrorMessage(null)).toContain('could not be encoded');
  });

  it('generates SVG with bwip-js for every supported format', () => {
    const samples: Array<[keyof typeof BARCODE_FORMATS, string]> = [
      ['ean13', '590123412345'],
      ['ean8', '9638507'],
      ['upca', '03600029145'],
      ['code128', 'INV-2026-001'],
      ['code39', 'abc-123'],
      ['datamatrix', 'Hello 123'],
      ['pdf417', 'Boarding pass 24A'],
    ];
    for (const [format, raw] of samples) {
      const check = validateBarcode(format, raw);
      expect(check.ok, format).toBe(true);
      if (!check.ok) continue;
      const options = barcodeOptions({
        format,
        text: check.text,
        scale: 2,
        height: 12,
        includeText: true,
        background: 'white',
      });
      const svg = bwipjs.toSVG(options);
      expect(svg.startsWith('<svg'), format).toBe(true);
    }
  });
});
