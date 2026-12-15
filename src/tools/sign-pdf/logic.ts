export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;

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
      warning: `${file.name} is large; signing may take a while and use a lot of memory on a phone.`,
    };
  }
  return { ok: true };
}

export type PageRangeResult = { ok: true; pages: number[] } | { ok: false; error: string };

/** Parse `1-3, 5` into unique 1-based page numbers, clamping range ends to the document. */
export function parsePageRange(input: string, totalPages: number): PageRangeResult {
  if (!Number.isFinite(totalPages) || totalPages < 1) {
    return { ok: false, error: 'This PDF has no pages.' };
  }
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter a page number, for example 2 or 1-3.' };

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

  if (pages.length === 0) return { ok: false, error: 'Enter at least one page.' };
  return { ok: true, pages };
}

export type SignaturePageMode = 'last' | 'all' | 'custom';

export function resolveSignaturePages(
  mode: SignaturePageMode,
  custom: string,
  totalPages: number,
): PageRangeResult {
  if (!Number.isFinite(totalPages) || totalPages < 1) {
    return { ok: false, error: 'This PDF has no pages.' };
  }
  if (mode === 'last') return { ok: true, pages: [totalPages] };
  if (mode === 'all') {
    return { ok: true, pages: Array.from({ length: totalPages }, (_, index) => index + 1) };
  }
  return parsePageRange(custom, totalPages);
}

export type SignaturePosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'center';

export const SIGNATURE_POSITIONS: Array<{ value: SignaturePosition; label: string }> = [
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'bottom-left', label: 'Bottom left' },
  { value: 'top-right', label: 'Top right' },
  { value: 'top-left', label: 'Top left' },
  { value: 'center', label: 'Centre' },
];

export const SIGNATURE_WIDTH_PERCENT = { min: 10, max: 60 };
export const SIGNATURE_MARGIN_RATIO = 0.06;

export type SignaturePlacementOptions = {
  pageWidth: number;
  pageHeight: number;
  imageWidth: number;
  imageHeight: number;
  widthPercent: number;
  position: SignaturePosition;
  marginRatio?: number;
};

/**
 * Convert a placement preset and width percentage into PDF page coordinates
 * (origin bottom-left, y grows upwards), keeping the signature's aspect ratio.
 */
export function signaturePlacement({
  pageWidth,
  pageHeight,
  imageWidth,
  imageHeight,
  widthPercent,
  position,
  marginRatio = SIGNATURE_MARGIN_RATIO,
}: SignaturePlacementOptions): { x: number; y: number; width: number; height: number } {
  const pageW = Number.isFinite(pageWidth) && pageWidth > 0 ? pageWidth : 1;
  const pageH = Number.isFinite(pageHeight) && pageHeight > 0 ? pageHeight : 1;
  const percent = Number.isFinite(widthPercent)
    ? Math.min(SIGNATURE_WIDTH_PERCENT.max, Math.max(SIGNATURE_WIDTH_PERCENT.min, widthPercent))
    : 25;
  const ratio =
    Number.isFinite(imageHeight) && Number.isFinite(imageWidth) && imageWidth > 0 && imageHeight > 0
      ? imageHeight / imageWidth
      : 0.4;

  let width = (pageW * percent) / 100;
  let height = width * ratio;
  const maxHeight = pageH * 0.5;
  if (height > maxHeight) {
    height = maxHeight;
    width = shiftWidth(height, ratio);
  }
  if (width > pageW) width = pageW;

  const safeRatio = Number.isFinite(marginRatio) ? Math.min(0.12, Math.max(0.02, marginRatio)) : SIGNATURE_MARGIN_RATIO;
  const margin = Math.min(pageW, pageH) * safeRatio;
  const rightX = pageW - margin - width;
  const leftX = margin;
  const bottomY = margin;
  const topY = pageH - margin - height;

  let x = leftX;
  let y = bottomY;
  if (position === 'bottom-right') {
    x = rightX;
    y = bottomY;
  } else if (position === 'bottom-left') {
    x = leftX;
    y = bottomY;
  } else if (position === 'top-right') {
    x = rightX;
    y = topY;
  } else if (position === 'top-left') {
    x = leftX;
    y = topY;
  } else {
    x = (pageW - width) / 2;
    y = (pageH - height) / 2;
  }

  return {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width: Math.max(1, width),
    height: Math.max(1, height),
  };
}

function shiftWidth(height: number, ratio: number): number {
  return ratio > 0 ? height / ratio : height;
}

/** Count pixels with meaningful alpha in an ImageData alpha channel. */
export function countInkPixels(alpha: ArrayLike<number>, threshold = 16): number {
  let count = 0;
  for (let index = 0; index < alpha.length; index += 1) {
    if ((alpha[index] ?? 0) > threshold) count += 1;
  }
  return count;
}

export const MIN_SIGNATURE_INK_PIXELS = 40;

export function hasSignatureInk(alpha: ArrayLike<number>, minPixels = MIN_SIGNATURE_INK_PIXELS): boolean {
  return countInkPixels(alpha) >= minPixels;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type PngDataUrlResult = { ok: true; bytes: Uint8Array } | { ok: false; error: string };

/** Decode the canvas `toDataURL('image/png')` output without using fetch. */
export function decodePngDataUrl(dataUrl: string): PngDataUrlResult {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) return { ok: false, error: 'The signature must be a PNG image.' };
  try {
    const binary = atob(match[1]!.replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    if (bytes.length < PNG_SIGNATURE.length || PNG_SIGNATURE.some((value, index) => bytes[index] !== value)) {
      return { ok: false, error: 'The signature image is not a valid PNG.' };
    }
    return { ok: true, bytes };
  } catch {
    return { ok: false, error: 'The signature image could not be read.' };
  }
}

export function sanitizeBaseName(name: string): string {
  const base = name
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 60);
  return base || 'document';
}

export function signedPdfName(pdfName: string): string {
  return `${sanitizeBaseName(pdfName)}-signed.pdf`;
}

export type SignaturePayload = {
  pageNumbers: number[];
  imageWidth: number;
  imageHeight: number;
  widthPercent: number;
  position: SignaturePosition;
};
