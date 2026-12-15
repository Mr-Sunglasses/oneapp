import { describe, expect, it } from 'vitest';
import {
  addPdfItems,
  LARGE_PDF_BYTES,
  MAX_PDF_FILES,
  mergedPdfName,
  movePdfItem,
  removePdfItem,
  totalPdfBytes,
  validatePdfFile,
  type PdfItem,
} from './logic';

const pdf = (name: string, size = 1000) => ({ id: name, file: { name, type: 'application/pdf', size } });

describe('merge PDF logic', () => {
  it('validates file type, size and warnings', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.PDF', type: '', size: 100 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 100 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
    const large = validatePdfFile({ name: 'big.pdf', type: 'application/pdf', size: LARGE_PDF_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
    expect(validatePdfFile({ name: 'huge.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
  });

  it('adds files, skips duplicate selections and reports invalid input', () => {
    const first = pdf('a.pdf');
    const result = addPdfItems([], [
      first,
      { id: 'duplicate-id', file: first.file },
      { id: 'x', file: { name: 'notes.txt', type: 'text/plain', size: 5 } },
      pdf('b.pdf', 2000),
    ]);
    expect(result.items.map((item) => item.name)).toEqual(['a.pdf', 'b.pdf']);
    expect(result.errors).toHaveLength(1);
    expect(result.warnings.some((warning) => warning.includes('already in the list'))).toBe(true);
    expect(totalPdfBytes(result.items)).toBe(3000);
  });

  it('keeps distinct PDFs with the same name and size, and skips only re-selected File objects', () => {
    const first = { name: 'report.pdf', type: 'application/pdf', size: 4, lastModified: 1000 };
    const second = { name: 'report.pdf', type: 'application/pdf', size: 4, lastModified: 1000 };
    const both = addPdfItems([], [
      { id: '1', file: first },
      { id: '2', file: second },
    ]);
    expect(both.items.map((item) => item.id)).toEqual(['1', '2']);
    expect(both.warnings).toEqual([]);

    const reselected = addPdfItems(both.items, [{ id: '3', file: first }]);
    expect(reselected.items.map((item) => item.id)).toEqual(['1', '2']);
    expect(reselected.warnings[0]).toContain('already in the list');
  });

  it('uses name+size+lastModified only when file identity is unavailable', () => {
    const existing: PdfItem[] = [
      { id: '1', name: 'a.pdf', size: 10, type: 'application/pdf', lastModified: 500 },
    ];
    const byMetadata = addPdfItems(existing, [
      { id: '2', file: { name: 'a.pdf', type: 'application/pdf', size: 10, lastModified: 500 } },
    ]);
    expect(byMetadata.items).toHaveLength(1);
    expect(byMetadata.warnings[0]).toContain('already in the list');

    const noMetadata = addPdfItems(
      [{ id: '1', name: 'a.pdf', size: 10, type: 'application/pdf' }],
      [{ id: '2', file: { name: 'a.pdf', type: 'application/pdf', size: 10 } }],
    );
    expect(noMetadata.items).toHaveLength(2);
  });

  it('enforces file count and total size caps', () => {
    const tooMany = Array.from({ length: MAX_PDF_FILES + 2 }, (_, index) => pdf(`f${index}.pdf`));
    const countResult = addPdfItems([], tooMany);
    expect(countResult.items).toHaveLength(MAX_PDF_FILES);
    expect(countResult.errors[0]).toContain('up to 30');

    const big = addPdfItems([], [pdf('a.pdf', 45 * 1024 * 1024), pdf('b.pdf', 45 * 1024 * 1024)]);
    expect(big.items).toHaveLength(1);
    expect(big.errors[0]).toContain('80 MB');
  });

  it('moves, removes and names output', () => {
    const items: PdfItem[] = [
      { id: '1', name: 'one.pdf', size: 10, type: 'application/pdf' },
      { id: '2', name: 'two.pdf', size: 20, type: 'application/pdf' },
      { id: '3', name: 'three.pdf', size: 30, type: 'application/pdf' },
    ];
    expect(movePdfItem(items, '1', 1).map((item) => item.id)).toEqual(['2', '1', '3']);
    expect(movePdfItem(items, '3', 1).map((item) => item.id)).toEqual(['1', '2', '3']);
    expect(movePdfItem(items, '1', -1)).toBe(items);
    expect(removePdfItem(items, '2').map((item) => item.id)).toEqual(['1', '3']);
    expect(removePdfItem(items, 'missing')).toHaveLength(3);
    expect(mergedPdfName(new Date(2026, 11, 15, 9, 5))).toBe('merged-20261215-0905.pdf');
  });
});
