import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildHeicOptions,
  clampQualityPercent,
  formatReduction,
  HEIC_ERROR_FALLBACK,
  HEIC_FORMATS,
  HEIC_FORMAT_LIST,
  heicErrorCode,
  heicErrorMessage,
  heicOutputName,
  isHeicFile,
  LARGE_HEIC_BYTES,
  MAX_DIMENSION,
  MAX_HEIC_BYTES,
  normalizeDimension,
  qualityToUnit,
  validateHeicFile,
} from './logic';

describe('heic-converter logic', () => {
  it('lists output formats with MIME types and extensions', () => {
    expect(HEIC_FORMAT_LIST.map((format) => format.id)).toEqual(['jpeg', 'png', 'webp']);
    expect(HEIC_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
    expect(HEIC_FORMATS.png).toMatchObject({ mime: 'image/png', extension: 'png', lossy: false });
    expect(HEIC_FORMATS.webp.mime).toBe('image/webp');
  });

  it('recognises HEIC/HEIF files by extension or MIME type', () => {
    expect(isHeicFile({ name: 'IMG_0001.HEIC', type: '', size: 10 })).toBe(true);
    expect(isHeicFile({ name: 'photo.heif', type: '', size: 10 })).toBe(true);
    expect(isHeicFile({ name: 'blob', type: 'image/heic', size: 10 })).toBe(true);
    expect(isHeicFile({ name: 'blob', type: 'image/heif', size: 10 })).toBe(true);
    expect(isHeicFile({ name: 'photo.jpg', type: 'image/jpeg', size: 10 })).toBe(false);
    expect(isHeicFile({ name: 'photo.heic.jpg', type: 'image/jpeg', size: 10 })).toBe(false);
  });

  it('validates size, warns on large photos and refuses other files', () => {
    expect(validateHeicFile({ name: 'a.heic', type: 'image/heic', size: 1024 })).toEqual({ ok: true });
    const large = validateHeicFile({ name: 'a.heic', type: '', size: LARGE_HEIC_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large photo');
    expect(validateHeicFile({ name: 'a.heic', type: '', size: MAX_HEIC_BYTES + 1 }).ok).toBe(false);
    expect(validateHeicFile({ name: 'a.heic', type: '', size: 0 }).ok).toBe(false);
    expect(validateHeicFile({ name: 'a.png', type: 'image/png', size: 100 }).ok).toBe(false);
  });

  it('renames output files for the chosen format', () => {
    expect(heicOutputName('IMG_1234.HEIC', 'jpeg')).toBe('IMG_1234.jpg');
    expect(heicOutputName('holiday.photo.heif', 'png')).toBe('holiday.photo.png');
    expect(heicOutputName('photo', 'webp')).toBe('photo.webp');
    expect(heicOutputName('.heic', 'jpeg')).toBe('photo.jpg');
  });

  it('clamps quality and converts it to the 0..1 range', () => {
    expect(clampQualityPercent(0)).toBe(1);
    expect(clampQualityPercent(101)).toBe(100);
    expect(clampQualityPercent(89.6)).toBe(90);
    expect(clampQualityPercent(Number.NaN)).toBe(90);
    expect(qualityToUnit(90)).toBeCloseTo(0.9);
    expect(qualityToUnit(0)).toBeCloseTo(0.01);
    expect(qualityToUnit(500)).toBe(1);
  });

  it('normalises optional resize dimensions', () => {
    expect(normalizeDimension('')).toBeUndefined();
    expect(normalizeDimension('   ')).toBeUndefined();
    expect(normalizeDimension(null)).toBeUndefined();
    expect(normalizeDimension(undefined)).toBeUndefined();
    expect(normalizeDimension('0')).toBeUndefined();
    expect(normalizeDimension('-20')).toBeUndefined();
    expect(normalizeDimension('abc')).toBeUndefined();
    expect(normalizeDimension('1200')).toBe(1200);
    expect(normalizeDimension(640.4)).toBe(640);
    expect(normalizeDimension('99999')).toBe(MAX_DIMENSION);
  });

  it('builds converter options with orientation handling', () => {
    expect(buildHeicOptions({ format: 'jpeg', quality: 90 })).toEqual({
      to: 'jpeg',
      quality: 0.9,
      applyOrientation: true,
    });
    expect(buildHeicOptions({ format: 'png', quality: 150, maxWidth: '1200', maxHeight: '' })).toEqual({
      to: 'png',
      quality: 1,
      maxWidth: 1200,
      applyOrientation: true,
    });
    expect(buildHeicOptions({ format: 'webp', quality: 0, maxWidth: 'abc', maxHeight: '800' })).toEqual({
      to: 'webp',
      quality: 0.01,
      maxHeight: 800,
      applyOrientation: true,
    });
  });

  it('reports output size reduction', () => {
    expect(formatReduction(1000, 400)).toEqual({ label: '60% smaller', saved: true });
    expect(formatReduction(1000, 2000)).toEqual({ label: '100% larger', saved: false });
    expect(formatReduction(1000, 1001)).toEqual({ label: 'Same size', saved: false });
    expect(formatReduction(0, 100)).toEqual({ label: '—', saved: false });
  });

  it('maps HeicConverterError codes to friendly messages', () => {
    expect(heicErrorMessage('decode_failed')).toContain('could not be decoded');
    expect(heicErrorMessage('decoder_init_failed')).toContain('decoder could not be loaded');
    expect(heicErrorMessage('format_unsupported')).toContain('output format');
    expect(heicErrorMessage('invalid_input')).toContain('not a valid HEIC');
    expect(heicErrorMessage('aborted')).toContain('cancelled');
    expect(heicErrorMessage('something_new')).toBe(HEIC_ERROR_FALLBACK);
    expect(heicErrorMessage(undefined)).toBe(HEIC_ERROR_FALLBACK);
    expect(heicErrorCode({ code: 'decode_failed' })).toBe('decode_failed');
    expect(heicErrorCode(new Error('nope'))).toBeUndefined();
    expect(heicErrorCode(null)).toBeUndefined();
  });

  it('ships the self-hosted decoder WASM', () => {
    expect(existsSync(join(process.cwd(), 'public', 'heic', 'heic-decoder.wasm'))).toBe(true);
  });
});
