import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  confidenceInfo,
  formatOcrText,
  isOcrImage,
  LARGE_OCR_BYTES,
  MAX_OCR_BYTES,
  ocrErrorMessage,
  ocrOutputName,
  ocrStats,
  ocrStatusLabel,
  progressToPercent,
  validateOcrFile,
} from './logic';

describe('ocr logic', () => {
  it('recognises images by MIME type or extension', () => {
    expect(isOcrImage({ name: 'scan.png', type: 'image/png', size: 10 })).toBe(true);
    expect(isOcrImage({ name: 'photo', type: 'image/jpeg', size: 10 })).toBe(true);
    expect(isOcrImage({ name: 'scan.bmp', type: '', size: 10 })).toBe(true);
    expect(isOcrImage({ name: 'notes.tiff', type: '', size: 10 })).toBe(true);
    expect(isOcrImage({ name: 'notes.txt', type: 'text/plain', size: 10 })).toBe(false);
    expect(isOcrImage({ name: 'photo.png.exe', type: '', size: 10 })).toBe(false);
  });

  it('validates size, warns on large images and refuses non-images', () => {
    expect(validateOcrFile({ name: 'a.png', type: 'image/png', size: 1024 })).toEqual({ ok: true });
    const large = validateOcrFile({ name: 'a.png', type: 'image/png', size: LARGE_OCR_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large image');
    expect(validateOcrFile({ name: 'a.png', type: 'image/png', size: MAX_OCR_BYTES + 1 }).ok).toBe(false);
    expect(validateOcrFile({ name: 'a.png', type: 'image/png', size: 0 }).ok).toBe(false);
    expect(validateOcrFile({ name: 'a.pdf', type: 'application/pdf', size: 100 }).ok).toBe(false);
  });

  it('names the extracted text file after the source image', () => {
    expect(ocrOutputName('receipt.JPG')).toBe('receipt.txt');
    expect(ocrOutputName('notes.scan.png')).toBe('notes.scan.txt');
    expect(ocrOutputName('scan')).toBe('scan.txt');
    expect(ocrOutputName('.png')).toBe('image.txt');
  });

  it('normalises and trims OCR text', () => {
    expect(formatOcrText('  Hello world  \r\nSecond line\t\r\n\r\n')).toBe('Hello world\nSecond line');
    expect(formatOcrText('line one\rline two')).toBe('line one\nline two');
    expect(formatOcrText('   \n\t ')).toBe('');
    expect(formatOcrText('a\n\nb')).toBe('a\n\nb');
  });

  it('clamps progress reports to 0..100', () => {
    expect(progressToPercent(-1)).toBe(0);
    expect(progressToPercent(0)).toBe(0);
    expect(progressToPercent(0.426)).toBe(43);
    expect(progressToPercent(0.5)).toBe(50);
    expect(progressToPercent(1)).toBe(100);
    expect(progressToPercent(2)).toBe(100);
    expect(progressToPercent(Number.NaN)).toBe(0);
  });

  it('turns Tesseract status messages into short labels', () => {
    expect(ocrStatusLabel('recognizing text')).toBe('Reading text…');
    expect(ocrStatusLabel('loading language traineddata')).toBe('Loading English model…');
    expect(ocrStatusLabel('loading tesseract core')).toBe('Loading OCR engine…');
    expect(ocrStatusLabel('initializing api')).toBe('Preparing OCR engine…');
    expect(ocrStatusLabel('something else')).toBe('Preparing OCR engine…');
  });

  it('classifies confidence and counts text', () => {
    expect(confidenceInfo(95)).toEqual({ label: 'High confidence', tone: 'success' });
    expect(confidenceInfo(85)).toEqual({ label: 'High confidence', tone: 'success' });
    expect(confidenceInfo(70)).toEqual({ label: 'Medium confidence', tone: 'warning' });
    expect(confidenceInfo(60).tone).toBe('warning');
    expect(confidenceInfo(12)).toEqual({ label: 'Low confidence', tone: 'danger' });
    expect(confidenceInfo(null)).toEqual({ label: 'Confidence unknown', tone: 'neutral' });
    expect(confidenceInfo(Number.NaN).tone).toBe('neutral');

    expect(ocrStats('')).toEqual({ characters: 0, words: 0, lines: 0 });
    expect(ocrStats('Hello world\nsecond line')).toEqual({ characters: 23, words: 4, lines: 2 });
  });

  it('maps OCR failures to friendly messages', () => {
    expect(ocrErrorMessage(new Error('Failed to load worker script'))).toContain('OCR engine could not be loaded');
    expect(ocrErrorMessage(new Error('Error processing image, could not decode'))).toContain('image could not be read');
    expect(ocrErrorMessage(new Error('unexpected failure'))).toContain('could not be extracted');
    expect(ocrErrorMessage(null)).toContain('could not be extracted');
  });

  it('ships the self-hosted Tesseract worker, core and English model', () => {
    const dir = join(process.cwd(), 'public', 'ocr');
    expect(existsSync(join(dir, 'worker.min.js'))).toBe(true);
    expect(existsSync(join(dir, 'eng.traineddata.gz'))).toBe(true);
    for (const core of [
      'tesseract-core-lstm.wasm.js',
      'tesseract-core-simd-lstm.wasm.js',
      'tesseract-core-relaxedsimd-lstm.wasm.js',
    ]) {
      expect(existsSync(join(dir, 'core', core)), core).toBe(true);
    }
  });
});
