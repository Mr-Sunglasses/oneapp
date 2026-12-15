export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILES = 30;
export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_TOTAL_PDF_BYTES = 80 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;

export function validatePdfFile(file: PdfFileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  if (file.size > LARGE_PDF_BYTES) {
    return { ok: true, warning: `${file.name} is large; merging may take a while and use a lot of memory on a phone.` };
  }
  return { ok: true };
}

export type PdfItem = {
  id: string;
  name: string;
  size: number;
  type: string;
};

/** Append new files, skipping duplicates by name+size and respecting caps. */
export function addPdfItems(
  existing: PdfItem[],
  incoming: Array<{ id: string; file: PdfFileLike }>,
): { items: PdfItem[]; errors: string[]; warnings: string[] } {
  const items = [...existing];
  const errors: string[] = [];
  const warnings: string[] = [];
  let total = totalPdfBytes(items);

  for (const { id, file } of incoming) {
    if (items.length >= MAX_PDF_FILES) {
      errors.push(`You can merge up to ${MAX_PDF_FILES} PDFs at once.`);
      break;
    }
    const check = validatePdfFile(file);
    if (!check.ok) {
      errors.push(check.error);
      continue;
    }
    if (items.some((item) => item.name === file.name && item.size === file.size)) {
      continue;
    }
    if (total + file.size > MAX_TOTAL_PDF_BYTES) {
      errors.push('The selected PDFs are larger than the 80 MB combined limit.');
      break;
    }
    if (check.warning) warnings.push(check.warning);
    items.push({ id, name: file.name, size: file.size, type: file.type });
    total += file.size;
  }
  return { items, errors, warnings };
}

export function removePdfItem<T extends PdfItem>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

export function movePdfItem<T extends PdfItem>(items: T[], id: string, direction: -1 | 1): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  next[index] = items[target]!;
  next[target] = items[index]!;
  return next;
}

export function totalPdfBytes(items: Array<{ size: number }>): number {
  return items.reduce((sum, item) => sum + item.size, 0);
}

export function mergedPdfName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `merged-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.pdf`;
}
