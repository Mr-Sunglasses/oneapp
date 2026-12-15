export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_ORGANIZE_PAGES = 300;
export const WARN_ORGANIZE_PAGES = 200;

export function validatePdfFile(file: PdfFileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  if (file.size > LARGE_PDF_BYTES) {
    return { ok: true, warning: `${file.name} is large; organizing may take a while and use a lot of memory on a phone.` };
  }
  return { ok: true };
}

export function validatePageCount(pageCount: number): string | null {
  if (!Number.isInteger(pageCount) || pageCount < 1) return 'This PDF has no pages to organize.';
  if (pageCount > MAX_ORGANIZE_PAGES) {
    return `This PDF has ${pageCount} pages. Organizing is limited to ${MAX_ORGANIZE_PAGES} pages so phones stay responsive.`;
  }
  return null;
}

/** One visible slot in the page list: an original 1-based page number plus extra clockwise rotation. */
export type PageEntry = { page: number; rotation: number };

export function normalizeRotation(angle: number): number {
  const snapped = Math.round(angle / 90) * 90;
  return ((snapped % 360) + 360) % 360;
}

export function createEntries(pageCount: number): PageEntry[] {
  const count = Math.max(0, Math.floor(pageCount));
  return Array.from({ length: count }, (_, index) => ({ page: index + 1, rotation: 0 }));
}

export function rotatePage(entries: PageEntry[], page: number, delta = 90): PageEntry[] {
  const index = entries.findIndex((entry) => entry.page === page);
  if (index < 0) return entries;
  return entries.map((entry, entryIndex) =>
    entryIndex === index ? { ...entry, rotation: normalizeRotation(entry.rotation + delta) } : entry,
  );
}

export function movePage(entries: PageEntry[], page: number, direction: -1 | 1): PageEntry[] {
  const index = entries.findIndex((entry) => entry.page === page);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= entries.length) return entries;
  const next = [...entries];
  next[index] = entries[target]!;
  next[target] = entries[index]!;
  return next;
}

export function removePage(entries: PageEntry[], page: number): PageEntry[] {
  if (!entries.some((entry) => entry.page === page)) return entries;
  return entries.filter((entry) => entry.page !== page);
}

export function validateEntries(entries: PageEntry[]): string | null {
  if (entries.length === 0) return 'Keep at least one page in the PDF.';
  return null;
}

/** True only when every page is present, in the original order and unrotated. */
export function isUnchanged(entries: PageEntry[], originalCount: number): boolean {
  if (entries.length !== originalCount) return false;
  return entries.every((entry, index) => entry.page === index + 1 && entry.rotation === 0);
}

export function basePdfName(name: string): string {
  const withoutPath = name.split(/[\\/]/).pop() ?? name;
  const withoutExtension = withoutPath.replace(/\.pdf$/i, '');
  const safe = withoutExtension
    .replace(/[^\w .-]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60);
  return safe || 'document';
}

export function organizedPdfName(sourceName: string): string {
  return `${basePdfName(sourceName)}-organized.pdf`;
}
