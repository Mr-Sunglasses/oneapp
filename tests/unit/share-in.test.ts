import { describe, expect, it } from 'vitest';
import {
  SHARE_FILE_ACCEPT,
  SHARE_MAX_FILES,
  SHARE_MAX_IMAGE_BYTES,
  SHARE_MAX_PDF_BYTES,
  SHARE_MAX_TOTAL_BYTES,
  checkSharedFile,
  isValidShareId,
  planSharedFiles,
  shareFileKind,
} from '@/lib/share-in';

describe('share-in validation rules', () => {
  it('accepts only UUID-shaped share ids', () => {
    expect(isValidShareId('123e4567-e89b-12d3-a456-426614174000')).toBe(true);
    expect(isValidShareId('123E4567-E89B-12D3-A456-426614174000')).toBe(true);
    expect(isValidShareId('oneapp-sharein-abc')).toBe(false);
    expect(isValidShareId('../other-cache')).toBe(false);
    expect(isValidShareId('')).toBe(false);
    expect(isValidShareId(null)).toBe(false);
    expect(isValidShareId(42)).toBe(false);
  });

  it('classifies images and PDFs', () => {
    expect(shareFileKind({ name: 'photo.jpg', type: 'image/jpeg' })).toBe('image');
    expect(shareFileKind({ name: 'scan', type: 'application/pdf' })).toBe('pdf');
    expect(shareFileKind({ name: 'notes.pdf', type: '' })).toBe('pdf');
    expect(shareFileKind({ name: 'notes.txt', type: 'text/plain' })).toBe('other');
    expect(shareFileKind({ name: 'archive.zip', type: 'application/zip' })).toBe('other');
  });

  it('enforces per-kind size and type limits', () => {
    expect(checkSharedFile({ name: 'a.png', type: 'image/png', size: 1024 })).toEqual({ ok: true, kind: 'image' });
    expect(checkSharedFile({ name: 'a.png', type: 'image/png', size: SHARE_MAX_IMAGE_BYTES })).toEqual({ ok: true, kind: 'image' });
    expect(checkSharedFile({ name: 'a.png', type: 'image/png', size: SHARE_MAX_IMAGE_BYTES + 1 })).toEqual({
      ok: false,
      reason: 'size',
    });
    expect(checkSharedFile({ name: 'a.pdf', type: 'application/pdf', size: SHARE_MAX_PDF_BYTES + 1 })).toEqual({
      ok: false,
      reason: 'size',
    });
    expect(checkSharedFile({ name: 'empty.png', type: 'image/png', size: 0 })).toEqual({ ok: false, reason: 'empty' });
    expect(checkSharedFile({ name: 'notes.txt', type: 'text/plain', size: 10 })).toEqual({ ok: false, reason: 'type' });
  });

  it('plans accepted files and reports rejected ones with reasons', () => {
    const plan = planSharedFiles([
      { name: 'photo.jpg', type: 'image/jpeg', size: 1000 },
      { name: 'notes.txt', type: 'text/plain', size: 10 },
      { name: 'empty.png', type: 'image/png', size: 0 },
      { name: 'scan.pdf', type: 'application/pdf', size: 2000 },
      { name: 'huge.png', type: 'image/png', size: SHARE_MAX_IMAGE_BYTES + 1 },
    ]);
    expect(plan.accepted).toEqual([
      { index: 0, kind: 'image' },
      { index: 3, kind: 'pdf' },
    ]);
    expect(plan.rejected).toEqual([
      { index: 1, name: 'notes.txt', reason: 'type' },
      { index: 2, name: 'empty.png', reason: 'empty' },
      { index: 4, name: 'huge.png', reason: 'size' },
    ]);
  });

  it('caps file count and combined size', () => {
    const many = Array.from({ length: SHARE_MAX_FILES + 2 }, (_, index) => ({
      name: `file-${index}.jpg`,
      type: 'image/jpeg',
      size: 1,
    }));
    const countPlan = planSharedFiles(many);
    expect(countPlan.accepted).toHaveLength(SHARE_MAX_FILES);
    expect(countPlan.rejected).toHaveLength(2);
    expect(countPlan.rejected.every((entry) => entry.reason === 'count')).toBe(true);

    const half = SHARE_MAX_TOTAL_BYTES / 2;
    const sizePlan = planSharedFiles([
      { name: 'a.pdf', type: 'application/pdf', size: half },
      { name: 'b.pdf', type: 'application/pdf', size: half },
      { name: 'c.pdf', type: 'application/pdf', size: 1024 },
    ]);
    expect(sizePlan.accepted).toHaveLength(2);
    expect(sizePlan.rejected).toEqual([{ index: 2, name: 'c.pdf', reason: 'total' }]);
  });

  it('exposes the accepted manifest MIME list', () => {
    expect(SHARE_FILE_ACCEPT).toEqual(
      expect.arrayContaining(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'application/pdf']),
    );
  });
});
