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
      warning: `${file.name} is large; adding page numbers may take a while on a phone.`,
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

  if (pages.length === 0) return { ok: false, error: 'Enter at least one page.' };
  return { ok: true, pages };
}

export function resolvePageSelection(
  mode: 'all' | 'custom',
  custom: string,
  totalPages: number,
): PageRangeResult {
  if (!Number.isFinite(totalPages) || totalPages < 1) {
    return { ok: false, error: 'This PDF has no pages.' };
  }
  if (mode === 'all') {
    return { ok: true, pages: Array.from({ length: totalPages }, (_, index) => index + 1) };
  }
  return parsePageRange(custom, totalPages);
}

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export const PAGE_NUMBER_FONT_SIZE = { min: 8, max: 72 };
export const WATERMARK_FONT_SIZE = { min: 10, max: 120 };
export const WATERMARK_OPACITY = { min: 0.05, max: 0.5 };
export const WATERMARK_ANGLE = { min: -90, max: 90 };
export const MARGIN = { min: 8, max: 80 };

export type PageNumberPosition = 'bottom-center' | 'bottom-right' | 'top-center' | 'top-right';

export const PAGE_NUMBER_POSITIONS: Array<{ value: PageNumberPosition; label: string }> = [
  { value: 'bottom-center', label: 'Bottom centre' },
  { value: 'bottom-right', label: 'Bottom right' },
  { value: 'top-center', label: 'Top centre' },
  { value: 'top-right', label: 'Top right' },
];

export type PageNumberSettings = {
  enabled: boolean;
  template: string;
  position: PageNumberPosition;
  startNumber: number;
  fontSize: number;
  margin: number;
};

export type WatermarkSettings = {
  enabled: boolean;
  text: string;
  opacity: number;
  fontSize: number;
  color: WatermarkColor;
  angle: number;
  mode: WatermarkMode;
};

export type PageNumberLabel = { number: number; total: number };

/**
 * Numbers are counted across the selected pages, not the PDF page indices:
 * starting at 1 on page 5 of a document still prints "1".
 */
export function pageNumberLabels(count: number, startNumber: number): PageNumberLabel[] {
  const start = Number.isFinite(startNumber) ? Math.max(1, Math.trunc(startNumber)) : 1;
  const pages = Math.max(0, Math.trunc(count));
  const total = start + Math.max(0, pages - 1);
  return Array.from({ length: pages }, (_, index) => ({ number: start + index, total }));
}

export function formatPageNumber(template: string, number: number, total: number): string {
  const source = template.trim() ? template : '{n}';
  return source.replace(/\{n\}/g, String(number)).replace(/\{total\}/g, String(total));
}

export type PageNumberPlacementOptions = {
  pageWidth: number;
  pageHeight: number;
  textWidth: number;
  fontSize: number;
  margin: number;
  position: PageNumberPosition;
};

/** Coordinates use the PDF convention: origin bottom-left, y grows upwards. */
export function pageNumberPlacement({
  pageWidth,
  pageHeight,
  textWidth,
  fontSize,
  margin,
  position,
}: PageNumberPlacementOptions): { x: number; y: number } {
  const m = clampNumber(margin, MARGIN.min, MARGIN.max, 24);
  const size = clampNumber(fontSize, PAGE_NUMBER_FONT_SIZE.min, PAGE_NUMBER_FONT_SIZE.max, 12);
  const width = Math.max(1, pageWidth);
  const height = Math.max(1, pageHeight);
  const text = Math.max(0, textWidth);

  const bottomY = m;
  const topY = height - m - size;
  const centerX = (width - text) / 2;
  const rightX = width - m - text;

  let x = centerX;
  let y = bottomY;
  if (position === 'bottom-center') {
    x = centerX;
    y = bottomY;
  } else if (position === 'bottom-right') {
    x = rightX;
    y = bottomY;
  } else if (position === 'top-center') {
    x = centerX;
    y = topY;
  } else {
    x = rightX;
    y = topY;
  }
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

export type WatermarkColor = 'dark' | 'red' | 'light-gray';

export const WATERMARK_COLORS: Record<WatermarkColor, { r: number; g: number; b: number }> = {
  dark: { r: 0.2, g: 0.2, b: 0.2 },
  red: { r: 0.85, g: 0.1, b: 0.1 },
  'light-gray': { r: 0.65, g: 0.65, b: 0.65 },
};

export const WATERMARK_COLOR_OPTIONS: Array<{ value: WatermarkColor; label: string }> = [
  { value: 'dark', label: 'Dark grey' },
  { value: 'red', label: 'Red' },
  { value: 'light-gray', label: 'Light grey' },
];

export type WatermarkMode = 'single' | 'tile';
export type WatermarkPlacement = { x: number; y: number };

/** Cap the number of copies so a huge page cannot freeze an old phone. */
export const MAX_TILE_PLACEMENTS = 200;

function rotatedOrigin(
  centerX: number,
  centerY: number,
  textWidth: number,
  textHeight: number,
  angleDegrees: number,
): WatermarkPlacement {
  const radians = (angleDegrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: centerX - (cos * textWidth) / 2 + (sin * textHeight) / 2,
    y: centerY - (sin * textWidth) / 2 - (cos * textHeight) / 2,
  };
}

export type WatermarkPlacementOptions = {
  pageWidth: number;
  pageHeight: number;
  textWidth: number;
  fontSize: number;
  angle: number;
  mode: WatermarkMode;
};

/**
 * pdf-lib rotates text around its drawing origin, so a centred watermark needs
 * the origin shifted by the rotated half-box. Tiled mode repeats that centred
 * placement on a grid that extends past the page edge to avoid bald corners.
 */
export function watermarkPlacements({
  pageWidth,
  pageHeight,
  textWidth,
  fontSize,
  angle,
  mode,
}: WatermarkPlacementOptions): WatermarkPlacement[] {
  const width = Math.max(1, pageWidth);
  const height = Math.max(1, pageHeight);
  const text = Math.max(1, textWidth);
  const size = clampNumber(fontSize, WATERMARK_FONT_SIZE.min, WATERMARK_FONT_SIZE.max, 48);
  const rotation = clampNumber(angle, WATERMARK_ANGLE.min, WATERMARK_ANGLE.max, -45);

  if (mode === 'single') {
    return [rotatedOrigin(width / 2, height / 2, text, size, rotation)];
  }

  const stepX = Math.max(text * 0.9, 90);
  const stepY = Math.max(size * 4, 90);
  const placements: WatermarkPlacement[] = [];
  for (let centerY = -stepY / 2; centerY <= height + stepY / 2; centerY += stepY) {
    for (let centerX = -stepX / 2; centerX <= width + stepX / 2; centerX += stepX) {
      if (placements.length >= MAX_TILE_PLACEMENTS) return placements;
      placements.push(rotatedOrigin(centerX, centerY, text, size, rotation));
    }
  }
  return placements;
}

const WIN_ANSI_EXTRA = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039,
  0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122,
  0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

/**
 * The built-in Helvetica font uses WinAnsi encoding. Replace anything outside
 * it (CJK, emoji, most symbols) with `?` rather than failing the whole save.
 */
export function sanitizeWinAnsi(text: string, replacement = '?'): string {
  let output = '';
  for (const character of Array.from(text)) {
    if (character === '\n' || character === '\r' || character === '\t') {
      output += ' ';
      continue;
    }
    const code = character.codePointAt(0) ?? 0;
    const allowed =
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      WIN_ANSI_EXTRA.has(code);
    output += allowed ? character : replacement;
  }
  return output;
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

export function stampedPdfName(pdfName: string): string {
  return `${sanitizeBaseName(pdfName)}-stamped.pdf`;
}
