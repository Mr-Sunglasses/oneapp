import { describe, expect, it } from 'vitest';
import {
  buildContentDisposition,
  buildFileDropUrl,
  checkFileSize,
  FILE_DROP_EXPIRY_OPTIONS,
  fileDropApiError,
  isFileDropExpiryHours,
  isValidFileDropId,
  parseFileDropExpiryHours,
  sanitizeFilename,
  sanitizeMime,
} from './logic';

const SAMPLE_ID = '123e4567-e89b-42d3-a456-426614174000';

describe('file drop logic', () => {
  it('sanitizes filenames safely', () => {
    expect(sanitizeFilename('report.pdf')).toBe('report.pdf');
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('C:\\Users\\me\\photo.png')).toBe('photo.png');
    expect(sanitizeFilename('bad\r\nname\u0000.txt')).toBe('badname.txt');
    expect(sanitizeFilename('   ')).toBe('file');
    expect(sanitizeFilename('')).toBe('file');
    expect(sanitizeFilename('.')).toBe('file');
    expect(sanitizeFilename('..')).toBe('file');
    expect(sanitizeFilename(null)).toBe('file');
    expect(sanitizeFilename('a'.repeat(200))).toHaveLength(120);
    expect(sanitizeFilename('résumé 2026.pdf')).toBe('résumé 2026.pdf');
  });

  it('sanitizes MIME types with a safe fallback', () => {
    expect(sanitizeMime('image/png')).toBe('image/png');
    expect(sanitizeMime(' Text/Plain ')).toBe('text/plain');
    expect(sanitizeMime('application/octet-stream')).toBe('application/octet-stream');
    expect(sanitizeMime('')).toBe('application/octet-stream');
    expect(sanitizeMime('not a mime')).toBe('application/octet-stream');
    expect(sanitizeMime('text/plain\r\nX-Evil: 1')).toBe('application/octet-stream');
    expect(sanitizeMime(undefined)).toBe('application/octet-stream');
  });

  it('checks file sizes', () => {
    expect(checkFileSize(1, 10)).toEqual({ ok: true });
    expect(checkFileSize(10, 10)).toEqual({ ok: true });
    expect(checkFileSize(0, 10)).toMatchObject({ ok: false, status: 400 });
    expect(checkFileSize(-1, 10)).toMatchObject({ ok: false, status: 400 });
    expect(checkFileSize(Number.NaN, 10)).toMatchObject({ ok: false, status: 400 });
    const tooBig = checkFileSize(11, 10);
    expect(tooBig).toMatchObject({ ok: false, status: 413 });
    if (!tooBig.ok) expect(tooBig.error).toBe('File is larger than this instance allows.');
  });

  it('parses expiry hours and validates ids', () => {
    expect(FILE_DROP_EXPIRY_OPTIONS.map((option) => option.label)).toEqual(['1 hour', '1 day', '7 days']);
    expect(isFileDropExpiryHours(1)).toBe(true);
    expect(isFileDropExpiryHours(24)).toBe(true);
    expect(isFileDropExpiryHours(168)).toBe(true);
    expect(isFileDropExpiryHours(48)).toBe(false);
    expect(parseFileDropExpiryHours('1')).toBe(1);
    expect(parseFileDropExpiryHours('24')).toBe(24);
    expect(parseFileDropExpiryHours('168')).toBe(168);
    expect(parseFileDropExpiryHours('999')).toBe(24);
    expect(parseFileDropExpiryHours('')).toBe(24);
    expect(parseFileDropExpiryHours(null)).toBe(24);
    expect(parseFileDropExpiryHours(7, 1)).toBe(1);

    expect(isValidFileDropId(SAMPLE_ID)).toBe(true);
    expect(isValidFileDropId(SAMPLE_ID.toUpperCase())).toBe(true);
    expect(isValidFileDropId('not-a-uuid')).toBe(false);
    expect(isValidFileDropId('../escape')).toBe(false);
    expect(isValidFileDropId(42)).toBe(false);
  });

  it('builds safe attachment headers', () => {
    expect(buildContentDisposition('report.pdf')).toBe(
      `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
    );
    const unicode = buildContentDisposition('résumé 2026 (final).pdf');
    expect(unicode).toBe(
      `attachment; filename="r_sum_ 2026 (final).pdf"; filename*=UTF-8''r%C3%A9sum%C3%A9%202026%20%28final%29.pdf`,
    );
    const injected = buildContentDisposition('evil"\r\nX-Test: 1.txt');
    expect(injected).not.toMatch(/[\r\n]/);
    expect(injected).toContain('attachment; filename="');
  });

  it('builds download paths and maps API errors', () => {
    expect(buildFileDropUrl('', SAMPLE_ID)).toBe(`/f/${SAMPLE_ID}`);
    expect(buildFileDropUrl('/oneapp/', SAMPLE_ID)).toBe(`/oneapp/f/${SAMPLE_ID}`);

    expect(fileDropApiError(401)).toContain('Sign in');
    expect(fileDropApiError(403)).toContain('Cross-site');
    expect(fileDropApiError(404)).toContain('disabled');
    expect(fileDropApiError(413)).toContain('larger');
    expect(fileDropApiError(429, 'Slow down')).toBe('Slow down');
    expect(fileDropApiError(400, 'Choose a file to upload.')).toBe('Choose a file to upload.');
    expect(fileDropApiError(500, 'The file could not be stored. Try again shortly.')).toContain('stored');
  });
});
