export const MAX_SVG_BYTES = 5 * 1024 * 1024;
export const LARGE_SVG_BYTES = 1024 * 1024;
export const MAX_OUTPUT_DIMENSION = 8192;
export const MAX_OUTPUT_PIXELS = 50_000_000;

export type SvgOutputFormat = 'png' | 'jpeg';

export type SvgOutputFormatInfo = {
  id: SvgOutputFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
};

export const SVG_OUTPUT_FORMATS: Record<SvgOutputFormat, SvgOutputFormatInfo> = {
  png: { id: 'png', label: 'PNG', mime: 'image/png', extension: 'png', lossy: false },
  jpeg: { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg', extension: 'jpg', lossy: true },
};

export const SVG_OUTPUT_FORMAT_LIST: SvgOutputFormatInfo[] = [SVG_OUTPUT_FORMATS.png, SVG_OUTPUT_FORMATS.jpeg];

export type SvgIntrinsicSize = { width: number; height: number };

export type OutputSize = {
  width: number;
  height: number;
  scale: number;
  capped: boolean;
  cappedBy: 'dimension' | 'pixels' | null;
};

export type OutputSizeOptions = {
  width?: number | null;
  height?: number | null;
  maintainAspect?: boolean;
  maxDimension?: number;
  maxPixels?: number;
};

function positive(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

function parseLength(value: string | null): number | null {
  if (!value) return null;
  const match = value.trim().match(/^([0-9]*\.?[0-9]+)\s*(px)?$/i);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function svgOpeningTag(svg: string): string {
  return svg.match(/<svg\b[^>]*>/i)?.[0] ?? '';
}

function svgAttribute(svg: string, name: string): string | null {
  const opening = svgOpeningTag(svg);
  const match = opening.match(new RegExp(`\\b${name}\\s*=\\s*(["'])([^"']*)\\1`, 'i'));
  return match ? match[2]! : null;
}

function parseViewBox(svg: string): SvgIntrinsicSize | null {
  const raw = svgAttribute(svg, 'viewBox');
  if (!raw) return null;
  const parts = raw.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return null;
  const width = parts[2]!;
  const height = parts[3]!;
  return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * Read the drawing size from width/height, then viewBox, then the SVG default
 * (300 × 150). Percentages and other units fall back to the viewBox.
 */
export function parseSvgIntrinsicSize(svg: string): SvgIntrinsicSize {
  const viewBox = parseViewBox(svg);
  const width = parseLength(svgAttribute(svg, 'width'));
  const height = parseLength(svgAttribute(svg, 'height'));

  if (width !== null && height !== null) return { width, height };
  if (width !== null && viewBox) return { width, height: (width * viewBox.height) / viewBox.width };
  if (height !== null && viewBox) return { width: (height * viewBox.width) / viewBox.height, height };
  if (viewBox) return viewBox;
  return { width: 300, height: 150 };
}

export function computeOutputSize(intrinsic: SvgIntrinsicSize, options: OutputSizeOptions = {}): OutputSize {
  const baseWidth = positive(intrinsic.width) ?? 300;
  const baseHeight = positive(intrinsic.height) ?? 150;
  const desiredWidth = positive(options.width);
  const desiredHeight = positive(options.height);
  const maintainAspect = options.maintainAspect !== false;

  let width = desiredWidth ?? baseWidth;
  let height = desiredHeight ?? baseHeight;
  if (maintainAspect) {
    if (desiredWidth !== null) height = (width * baseHeight) / baseWidth;
    else if (desiredHeight !== null) width = (height * baseWidth) / baseHeight;
  }

  const maxDimension = positive(options.maxDimension) ?? MAX_OUTPUT_DIMENSION;
  const maxPixels = positive(options.maxPixels) ?? MAX_OUTPUT_PIXELS;

  let scale = 1;
  let cappedBy: OutputSize['cappedBy'] = null;
  if (width > maxDimension || height > maxDimension) {
    scale = Math.min(maxDimension / width, maxDimension / height);
    cappedBy = 'dimension';
  }
  if (width * height * scale * scale > maxPixels) {
    const pixelScale = Math.sqrt(maxPixels / (width * height));
    if (pixelScale < scale) {
      scale = pixelScale;
      cappedBy = 'pixels';
    }
  }

  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
    scale,
    capped: cappedBy !== null,
    cappedBy,
  };
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 90;
  return Math.min(100, Math.max(1, Math.round(quality)));
}

export function normalizeHexColor(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return '#ffffff';
}

/** `null` means transparent. JPEG always needs a colour, and PNG can be either. */
export function resolveBackground(format: SvgOutputFormat, transparent: boolean, color: string): string | null {
  if (format === 'jpeg') return normalizeHexColor(color);
  return transparent ? null : normalizeHexColor(color);
}

export function svgOutputFilename(originalName: string, format: SvgOutputFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '').trim();
  const safeBase = base && base !== '.' ? base : 'image';
  return `${safeBase}.${SVG_OUTPUT_FORMATS[format].extension}`;
}

export type SvgValidation = { ok: true; bytes: number; warning?: string } | { ok: false; error: string };

export function validateSvgText(input: string): SvgValidation {
  if (!input.trim()) return { ok: false, error: 'Paste SVG markup or choose a .svg file first.' };
  const bytes = new TextEncoder().encode(input).byteLength;
  if (bytes > MAX_SVG_BYTES) {
    return { ok: false, error: 'That SVG is larger than 5 MB. Resize or simplify it first.' };
  }
  if (/<html[\s>]/i.test(input)) {
    return { ok: false, error: 'That looks like an HTML page. Paste the SVG markup starting with <svg …>.' };
  }
  if (!/<svg[\s>]/i.test(input)) {
    return { ok: false, error: 'No <svg> element was found. Paste SVG markup or choose a .svg file.' };
  }
  if (bytes > LARGE_SVG_BYTES) {
    return { ok: true, bytes, warning: 'This is a large SVG. Rendering may take a few seconds on a phone.' };
  }
  return { ok: true, bytes };
}

/** External images, fonts and styles may be blocked by the browser or missing from the file. */
export function hasExternalReferences(svg: string): boolean {
  return (
    /(?:href|xlink:href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(svg) ||
    /url\(\s*["']?\s*(?:https?:)?\/\//i.test(svg) ||
    /@import\s+(?:url\()?["']?https?:/i.test(svg)
  );
}

export function formatDimensions(width: number, height: number): string {
  return `${Math.max(0, Math.round(width))} × ${Math.max(0, Math.round(height))} px`;
}
