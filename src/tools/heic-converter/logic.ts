export type HeicFormat = 'jpeg' | 'png' | 'webp';

export type HeicFormatInfo = {
  id: HeicFormat;
  label: string;
  mime: string;
  extension: string;
  lossy: boolean;
  note: string;
};

export const HEIC_FORMATS: Record<HeicFormat, HeicFormatInfo> = {
  jpeg: {
    id: 'jpeg',
    label: 'JPEG',
    mime: 'image/jpeg',
    extension: 'jpg',
    lossy: true,
    note: 'Small files that open everywhere. Transparent areas become white.',
  },
  png: {
    id: 'png',
    label: 'PNG',
    mime: 'image/png',
    extension: 'png',
    lossy: false,
    note: 'Lossless quality and larger files. Good for editing or screenshots.',
  },
  webp: {
    id: 'webp',
    label: 'WebP',
    mime: 'image/webp',
    extension: 'webp',
    lossy: true,
    note: 'Small files with high quality. Supported by all current browsers.',
  },
};

export const HEIC_FORMAT_LIST: HeicFormatInfo[] = [HEIC_FORMATS.jpeg, HEIC_FORMATS.png, HEIC_FORMATS.webp];

/** Phone-safe defaults. Beyond the cap we refuse instead of crashing the tab. */
export const MAX_HEIC_BYTES = 25 * 1024 * 1024;
export const LARGE_HEIC_BYTES = 12 * 1024 * 1024;
export const MAX_DIMENSION = 20000;

export type FileLike = { name: string; type: string; size: number };

export function isHeicFile(file: FileLike): boolean {
  if (/\.(heic|heif)$/i.test(file.name)) return true;
  return /^image\/hei[cf]/i.test(file.type);
}

export function validateHeicFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!isHeicFile(file)) {
    return { ok: false, error: 'Choose a HEIC or HEIF photo (from an iPhone or Android camera).' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_HEIC_BYTES) {
    return { ok: false, error: 'That photo is larger than 25 MB. Resize it first — phones can run out of memory.' };
  }
  if (file.size > LARGE_HEIC_BYTES) {
    return {
      ok: true,
      warning: 'This is a large photo. Converting may take a few seconds and use a lot of memory on a phone.',
    };
  }
  return { ok: true };
}

export function heicOutputName(originalName: string, format: HeicFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'photo';
  return `${base}.${HEIC_FORMATS[format].extension}`;
}

export const DEFAULT_QUALITY = 90;

export function clampQualityPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_QUALITY;
  return Math.min(100, Math.max(1, Math.round(value)));
}

/** The converter expects quality between 0.0 and 1.0. */
export function qualityToUnit(value: number): number {
  return clampQualityPercent(value) / 100;
}

export function normalizeDimension(value: string | number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  const trimmed = typeof value === 'string' ? value.trim() : value;
  if (trimmed === '') return undefined;
  const numeric = typeof trimmed === 'number' ? trimmed : Number(trimmed);
  if (!Number.isFinite(numeric) || numeric < 1) return undefined;
  return Math.min(MAX_DIMENSION, Math.max(1, Math.round(numeric)));
}

export type HeicSettings = {
  format: HeicFormat;
  quality: number;
  maxWidth?: string | number | null;
  maxHeight?: string | number | null;
};

export type HeicConvertOptions = {
  to: HeicFormat;
  quality: number;
  maxWidth?: number;
  maxHeight?: number;
  applyOrientation: true;
};

export function buildHeicOptions(settings: HeicSettings): HeicConvertOptions {
  const options: HeicConvertOptions = {
    to: settings.format,
    quality: qualityToUnit(settings.quality),
    applyOrientation: true,
  };
  const maxWidth = normalizeDimension(settings.maxWidth);
  const maxHeight = normalizeDimension(settings.maxHeight);
  if (maxWidth !== undefined) options.maxWidth = maxWidth;
  if (maxHeight !== undefined) options.maxHeight = maxHeight;
  return options;
}

export function formatReduction(originalBytes: number, outputBytes: number): { label: string; saved: boolean } {
  if (originalBytes <= 0) return { label: '—', saved: false };
  const change = ((outputBytes - originalBytes) / originalBytes) * 100;
  if (Math.abs(change) < 0.5) return { label: 'Same size', saved: false };
  if (change < 0) return { label: `${Math.abs(change).toFixed(0)}% smaller`, saved: true };
  return { label: `${change.toFixed(0)}% larger`, saved: false };
}

const HEIC_ERROR_MESSAGES: Record<string, string> = {
  invalid_input: 'That file is not a valid HEIC image.',
  invalid_quality: 'The quality setting is out of range.',
  invalid_resize: 'Enter a valid maximum width or height, or leave both blank for the original size.',
  invalid_format: 'Choose JPEG, PNG or WebP as the output format.',
  decode_failed: 'This photo could not be decoded. It may be damaged or not a real HEIC image.',
  decoder_init_failed: 'The HEIC decoder could not be loaded. Reload the page and try again.',
  render_encode_failed: 'The photo was decoded but could not be saved in that format. Try JPEG or PNG.',
  format_unsupported: 'Your browser cannot create that output format. Try JPEG or PNG.',
  unsupported_environment: 'This browser cannot convert HEIC images here. Try an up-to-date Chrome, Firefox or Safari.',
  aborted: 'The conversion was cancelled.',
};

export const HEIC_ERROR_FALLBACK =
  'This HEIC photo could not be converted. It may be damaged or in an unsupported variation.';

export function heicErrorCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return undefined;
}

export function heicErrorMessage(code: string | null | undefined): string {
  if (code && HEIC_ERROR_MESSAGES[code]) return HEIC_ERROR_MESSAGES[code];
  return HEIC_ERROR_FALLBACK;
}
