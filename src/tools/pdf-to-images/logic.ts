export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_PAGE_IMAGES = 50;

/** Phones run out of canvas memory well before a desktop does. */
export const MAX_CANVAS_DIMENSION = 4096;
export const MAX_CANVAS_PIXELS = 50_000_000;

export type ImageFormat = 'png' | 'jpeg';

export const IMAGE_FORMATS: Record<ImageFormat, { mime: string; extension: string; label: string }> = {
  png: { mime: 'image/png', extension: 'png', label: 'PNG' },
  jpeg: { mime: 'image/jpeg', extension: 'jpg', label: 'JPEG' },
};

export const DPI_PRESETS = [72, 150, 300] as const;
export type DpiPreset = (typeof DPI_PRESETS)[number];

export function validatePdfFile(
  file: PdfFileLike,
): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  if (file.size > LARGE_PDF_BYTES) {
    return {
      ok: true,
      warning: `${file.name} is large; rendering pages may take a while and use a lot of memory on a phone.`,
    };
  }
  return { ok: true };
}

export type PageRangeResult = { ok: true; pages: number[] } | { ok: false; error: string };

/**
 * Parse user input such as `1-3, 5` into unique 1-based page numbers.
 * The end of a range is clamped to the document; a start past the end is an error.
 */
export function parsePageRange(input: string, totalPages: number): PageRangeResult {
  if (!Number.isFinite(totalPages) || totalPages < 1) {
    return { ok: false, error: 'This PDF has no pages to export.' };
  }
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter page numbers, for example 1-3 or 2, 4.' };

  const tokens = trimmed.replace(/\s*[-\u2013\u2014]\s*/g, '-').split(/[\s,;]+/).filter(Boolean);
  const pages: number[] = [];

  for (const token of tokens) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(token);
    if (!match) return { ok: false, error: `"${token}" is not a page number or range.` };
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < 1) {
      return { ok: false, error: 'Page numbers must be 1 or higher.' };
    }
    if (start > end) return { ok: false, error: `The range ${start}-${end} is backwards.` };
    if (start > totalPages) {
      return {
        ok: false,
        error: `Page ${start} is outside this PDF (${totalPages} page${totalPages === 1 ? '' : 's'}).`,
      };
    }
    const last = Math.min(end, totalPages);
    for (let page = start; page <= last; page += 1) {
      if (!pages.includes(page)) pages.push(page);
    }
  }

  if (pages.length === 0) return { ok: false, error: 'Enter at least one page to export.' };
  return { ok: true, pages };
}

export function resolvePageSelection(
  mode: 'all' | 'custom',
  custom: string,
  totalPages: number,
): PageRangeResult {
  if (!Number.isFinite(totalPages) || totalPages < 1) {
    return { ok: false, error: 'This PDF has no pages to export.' };
  }
  if (mode === 'all') {
    return { ok: true, pages: Array.from({ length: totalPages }, (_, index) => index + 1) };
  }
  return parsePageRange(custom, totalPages);
}

export function checkPageLimit(pages: number[]): { ok: true } | { ok: false; error: string } {
  if (pages.length > MAX_PAGE_IMAGES) {
    return {
      ok: false,
      error: `Select up to ${MAX_PAGE_IMAGES} pages at a time so a phone does not run out of memory.`,
    };
  }
  return { ok: true };
}

/** PDF points are 1/72 inch, so a 150 DPI export renders at 150/72 of page size. */
export function scaleForDpi(dpi: number): number {
  const safeDpi = Number.isFinite(dpi) ? Math.min(600, Math.max(36, dpi)) : 150;
  return safeDpi / 72;
}

export type RenderSize = {
  width: number;
  height: number;
  scale: number;
  /** True when the requested scale was reduced to stay inside the canvas caps. */
  clamped: boolean;
};

export function computeRenderSize(pageWidth: number, pageHeight: number, requestedScale: number): RenderSize {
  const width = Number.isFinite(pageWidth) && pageWidth > 0 ? pageWidth : 1;
  const height = Number.isFinite(pageHeight) && pageHeight > 0 ? pageHeight : 1;
  const requested = Number.isFinite(requestedScale) && requestedScale > 0 ? requestedScale : 1;

  const maxByDimension = Math.min(MAX_CANVAS_DIMENSION / width, MAX_CANVAS_DIMENSION / height);
  const maxByPixels = Math.sqrt(MAX_CANVAS_PIXELS / (width * height));
  const scale = Math.min(requested, maxByDimension, maxByPixels);

  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
    scale,
    clamped: scale < requested - 1e-9,
  };
}

/** Keep download names predictable and safe on every platform. */
export function sanitizeBaseName(name: string): string {
  const base = name
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 60);
  return base || 'document';
}

export function imageFileName(
  pdfName: string,
  pageNumber: number,
  format: ImageFormat,
  totalPages?: number,
): string {
  const digits = Math.max(2, String(Math.max(1, totalPages ?? pageNumber)).length);
  return `${sanitizeBaseName(pdfName)}-page-${String(pageNumber).padStart(digits, '0')}.${IMAGE_FORMATS[format].extension}`;
}

export function imagesZipName(pdfName: string): string {
  return `${sanitizeBaseName(pdfName)}-images.zip`;
}
