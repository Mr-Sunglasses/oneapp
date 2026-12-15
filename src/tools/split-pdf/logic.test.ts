import { describe, expect, it } from 'vitest';
import {
  MAX_SPLIT_OUTPUTS,
  basePdfName,
  buildSplitPlan,
  chunkPages,
  pagesLabel,
  parsePageRanges,
  splitOutputName,
  validatePdfFile,
  zipFileName,
} from './logic';

describe('split PDF logic', () => {
  it('validates PDF file type and size', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'A.PDF', type: '', size: 100 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.png', type: 'image/png', size: 100 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
    const large = validatePdfFile({ name: 'big.pdf', type: 'application/pdf', size: 21 * 1024 * 1024 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
  });

  it('parses ranges, dedupes and keeps the requested order', () => {
    expect(parsePageRanges('1-3, 5, 8-10', 10)).toEqual({ ok: true, pages: [1, 2, 3, 5, 8, 9, 10] });
    expect(parsePageRanges('3, 1, 3-4', 5)).toEqual({ ok: true, pages: [3, 1, 4] });
    expect(parsePageRanges(' 2 – 4 ', 5)).toEqual({ ok: true, pages: [2, 3, 4] });
    expect(parsePageRanges('7', 7)).toEqual({ ok: true, pages: [7] });
  });

  it('reports range errors clearly', () => {
    const error = (input: string, pages = 10) => {
      const result = parsePageRanges(input, pages);
      expect(result.ok).toBe(false);
      return result.ok ? '' : result.error;
    };
    expect(error('')).toContain('at least one page');
    expect(error('1,,3')).toContain('empty item');
    expect(error('1-x')).toContain('not a page number');
    expect(error('0-2')).toContain('start at 1');
    expect(error('8-12')).toContain('out of range');
    expect(error('5-3')).toContain('backwards');
    expect(error('1-2', 0)).toContain('no pages');
    expect(parsePageRanges('1-5', 3).ok).toBe(false);
  });

  it('chunks pages and rejects invalid chunk sizes', () => {
    expect(chunkPages(5, 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkPages(3, 5)).toEqual([[1, 2, 3]]);
    expect(chunkPages(0, 2)).toEqual([]);
    expect(chunkPages(5, 0)).toEqual([]);
    expect(chunkPages(5, 1.5)).toEqual([]);
  });

  it('builds safe, descriptive output names', () => {
    expect(basePdfName('My report.pdf')).toBe('My report');
    expect(basePdfName('/tmp/a:b?.pdf')).toBe('a-b');
    expect(basePdfName('.pdf')).toBe('document');
    expect(pagesLabel([1])).toBe('p1');
    expect(pagesLabel([1, 2, 3])).toBe('p1-3');
    expect(pagesLabel([1, 3, 4, 7])).toBe('p1_p3-4_p7');
    expect(splitOutputName('Book.pdf', [2, 3])).toBe('Book-p2-3.pdf');
    const many = Array.from({ length: 120 }, (_, index) => index * 2 + 1);
    expect(splitOutputName('Book.pdf', many).length).toBeLessThanOrEqual(100);
    expect(zipFileName(new Date(2026, 11, 15, 9, 5))).toBe('split-20261215-0905.zip');
  });

  it('plans range, every-N and per-page splits', () => {
    const range = buildSplitPlan({ mode: 'ranges', rangesInput: '1-2, 4', chunkSize: 2, pageCount: 5, sourceName: 'doc.pdf' });
    expect(range).toEqual({ ok: true, outputs: [{ pages: [1, 2, 4], name: 'doc-p1-2_p4.pdf' }] });

    const every = buildSplitPlan({ mode: 'every', rangesInput: '', chunkSize: 2, pageCount: 5, sourceName: 'doc.pdf' });
    expect(every.ok).toBe(true);
    if (every.ok) {
      expect(every.outputs.map((output) => output.name)).toEqual(['doc-p1-2.pdf', 'doc-p3-4.pdf', 'doc-p5.pdf']);
      expect(every.outputs[2]!.pages).toEqual([5]);
    }

    const each = buildSplitPlan({ mode: 'each', rangesInput: '', chunkSize: 2, pageCount: 3, sourceName: 'doc.pdf' });
    expect(each.ok).toBe(true);
    if (each.ok) expect(each.outputs).toHaveLength(3);
  });

  it('rejects empty plans, invalid chunk sizes and too many outputs', () => {
    expect(buildSplitPlan({ mode: 'ranges', rangesInput: '', chunkSize: 2, pageCount: 0, sourceName: 'x.pdf' }).ok).toBe(false);
    expect(buildSplitPlan({ mode: 'every', rangesInput: '', chunkSize: 0, pageCount: 5, sourceName: 'x.pdf' }).ok).toBe(false);

    const tooMany = buildSplitPlan({
      mode: 'each',
      rangesInput: '',
      chunkSize: 1,
      pageCount: MAX_SPLIT_OUTPUTS + 1,
      sourceName: 'x.pdf',
    });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.error).toContain(String(MAX_SPLIT_OUTPUTS));
  });
});
