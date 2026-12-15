import { describe, expect, it } from 'vitest';
import {
  MAX_ORGANIZE_PAGES,
  createEntries,
  isUnchanged,
  movePage,
  normalizeRotation,
  organizedPdfName,
  removePage,
  rotatePage,
  validateEntries,
  validatePageCount,
  validatePdfFile,
} from './logic';

describe('organize PDF logic', () => {
  it('validates PDF files and page counts', () => {
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 10 })).toEqual({ ok: true });
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 10 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 0 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 51 * 1024 * 1024 }).ok).toBe(false);
    expect(validatePageCount(10)).toBeNull();
    expect(validatePageCount(MAX_ORGANIZE_PAGES)).toBeNull();
    expect(validatePageCount(MAX_ORGANIZE_PAGES + 1)).toContain(String(MAX_ORGANIZE_PAGES));
    expect(validatePageCount(0)).toContain('no pages');
  });

  it('creates a page list and normalizes rotations', () => {
    expect(createEntries(3)).toEqual([
      { page: 1, rotation: 0 },
      { page: 2, rotation: 0 },
      { page: 3, rotation: 0 },
    ]);
    expect(createEntries(-2)).toEqual([]);
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(90)).toBe(90);
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(45)).toBe(90);
  });

  it('moves pages up and down without losing entries', () => {
    const entries = createEntries(3);
    expect(movePage(entries, 1, 1).map((entry) => entry.page)).toEqual([2, 1, 3]);
    expect(movePage(entries, 3, -1).map((entry) => entry.page)).toEqual([1, 3, 2]);
    expect(movePage(entries, 2, -1).map((entry) => entry.page)).toEqual([2, 1, 3]);
    expect(movePage(entries, 1, -1)).toBe(entries);
    expect(movePage(entries, 3, 1)).toBe(entries);
    expect(movePage(entries, 99, 1)).toBe(entries);
  });

  it('removes pages and resets by rebuilding the list', () => {
    const entries = createEntries(4);
    expect(removePage(entries, 2).map((entry) => entry.page)).toEqual([1, 3, 4]);
    expect(removePage(entries, 99)).toBe(entries);
    expect(createEntries(4).map((entry) => entry.page)).toEqual([1, 2, 3, 4]);
    expect(validateEntries([])).toContain('at least one page');
    expect(validateEntries(entries)).toBeNull();
  });

  it('tracks page rotation state and detects unchanged lists', () => {
    const entries = createEntries(3);
    const rotated = rotatePage(entries, 1);
    expect(rotated[0]!.rotation).toBe(90);
    expect(rotatePage(rotated, 1)[0]!.rotation).toBe(180);
    expect(rotatePage(rotatePage(rotatePage(rotated, 1), 1), 1)[0]!.rotation).toBe(0);
    expect(rotatePage(entries, 99)).toBe(entries);
    expect(isUnchanged(entries, 3)).toBe(true);
    expect(isUnchanged(rotated, 3)).toBe(false);
    expect(isUnchanged(movePage(entries, 1, 1), 3)).toBe(false);
    expect(isUnchanged(removePage(entries, 1), 3)).toBe(false);
  });

  it('names the output after the source file', () => {
    expect(organizedPdfName('My report.pdf')).toBe('My report-organized.pdf');
    expect(organizedPdfName('/tmp/a:b.pdf')).toBe('a-b-organized.pdf');
    expect(organizedPdfName('')).toBe('document-organized.pdf');
  });
});
