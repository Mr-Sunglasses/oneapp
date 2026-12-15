import { describe, expect, it } from 'vitest';
import {
  STRIP_DATE,
  emptyMetadataFields,
  formatKeywords,
  formatMetadataDate,
  hasMetadata,
  metadataChanges,
  normalizeFields,
  normalizeMetadataValue,
  outputPdfName,
  parseKeywords,
  stripPlan,
  validatePdfFile,
} from './logic';

const fields = (overrides: Partial<ReturnType<typeof emptyMetadataFields>> = {}) => ({
  ...emptyMetadataFields(),
  ...overrides,
});

describe('PDF metadata logic', () => {
  it('validates PDF files', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 10 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
    const large = validatePdfFile({ name: 'big.pdf', type: 'application/pdf', size: 21 * 1024 * 1024 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
  });

  it('normalizes values and parses keywords', () => {
    expect(normalizeMetadataValue('  Annual   report  ')).toBe('Annual report');
    expect(normalizeMetadataValue('x'.repeat(600))).toHaveLength(500);
    expect(parseKeywords('pdf, tools; PDF\nreport,, ')).toEqual(['pdf', 'tools', 'report']);
    expect(formatKeywords('pdf,tools; PDF, report')).toBe('pdf, tools, report');
    expect(normalizeFields(fields({ title: '  A  ', keywords: 'b, A; a' }))).toEqual(
      fields({ title: 'A', keywords: 'b, A' }),
    );
    expect(hasMetadata(fields())).toBe(false);
    expect(hasMetadata(fields({ author: '' }))).toBe(false);
    expect(hasMetadata(fields({ author: 'Ada' }))).toBe(true);
    expect(emptyMetadataFields()).toEqual({ title: '', author: '', subject: '', keywords: '', creator: '', producer: '' });
  });

  it('formats dates in a stable UTC format', () => {
    expect(formatMetadataDate(new Date(Date.UTC(2026, 11, 15, 9, 5)))).toBe('2026-12-15 09:05 UTC');
    expect(formatMetadataDate(new Date(0))).toBe('1970-01-01 00:00 UTC');
    expect(formatMetadataDate(null)).toBe('Not set');
    expect(formatMetadataDate(new Date(Number.NaN))).toBe('Not set');
  });

  it('builds a readable change list', () => {
    const before = fields({ title: 'Old', author: 'Ada', keywords: 'one,two' });
    const after = fields({ title: 'New', author: 'Ada', keywords: 'one, two' });
    expect(metadataChanges(before, after)).toEqual([
      { field: 'title', label: 'Title', before: 'Old', after: 'New', cleared: false },
    ]);

    const cleared = metadataChanges(fields({ title: 'Old', author: 'Ada' }), fields());
    expect(cleared.map((change) => change.label)).toEqual(['Title', 'Author']);
    expect(cleared.every((change) => change.cleared)).toBe(true);
    expect(cleared[0]!.after).toBe('Cleared');
    expect(metadataChanges(fields(), fields())).toEqual([]);
  });

  it('plans a privacy strip with empty fields and neutral dates', () => {
    const plan = stripPlan();
    expect(plan.fields).toEqual(emptyMetadataFields());
    expect(plan.creationDate.getTime()).toBe(STRIP_DATE.getTime());
    expect(plan.modificationDate.getTime()).toBe(0);
    // A fresh Date each time so a caller cannot accidentally mutate shared state.
    expect(plan.creationDate).not.toBe(STRIP_DATE);
  });

  it('names the output file', () => {
    expect(outputPdfName('My report.pdf', false)).toBe('My report-metadata.pdf');
    expect(outputPdfName('My report.pdf', true)).toBe('My report-metadata-stripped.pdf');
    expect(outputPdfName('/tmp/a:b.pdf', false)).toBe('a-b-metadata.pdf');
    expect(outputPdfName('', true)).toBe('document-metadata-stripped.pdf');
  });
});
