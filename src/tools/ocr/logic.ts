export const MAX_OCR_BYTES = 25 * 1024 * 1024;
export const LARGE_OCR_BYTES = 12 * 1024 * 1024;

export const OCR_MODEL_NOTE =
  'English model only. The first run loads about 6 MB of model files from this site; your browser caches them for next time.';

export type FileLike = { name: string; type: string; size: number };

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i;

export function isOcrImage(file: FileLike): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name);
}

export function validateOcrFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!isOcrImage(file)) {
    return { ok: false, error: 'Choose an image file (PNG, JPEG, WebP or BMP).' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_OCR_BYTES) {
    return { ok: false, error: 'That image is larger than 25 MB. Resize or crop it first — phones can run out of memory.' };
  }
  if (file.size > LARGE_OCR_BYTES) {
    return {
      ok: true,
      warning: 'This is a large image. Reading the text may take a few seconds and use a lot of memory on a phone.',
    };
  }
  return { ok: true };
}

export function ocrOutputName(originalName: string): string {
  const base = originalName.replace(/\.[^.]+$/, '').trim() || 'image';
  return `${base}.txt`;
}

/** Tidy OCR output: normalise newlines, drop trailing spaces and trim the edges. */
export function formatOcrText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trim();
}

/** Tesseract reports 0..1 progress; the UI shows a clamped whole percentage. */
export function progressToPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(1, Math.max(0, value)) * 100);
}

export function ocrStatusLabel(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized.includes('recognizing text')) return 'Reading text…';
  if (normalized.includes('loading language') || normalized.includes('traineddata')) return 'Loading English model…';
  if (normalized.includes('loading tesseract') || normalized.includes('importing')) return 'Loading OCR engine…';
  if (normalized.includes('initializing')) return 'Preparing OCR engine…';
  return 'Preparing OCR engine…';
}

export type ConfidenceTone = 'success' | 'warning' | 'danger' | 'neutral';
export type ConfidenceInfo = { label: string; tone: ConfidenceTone };

export function confidenceInfo(confidence: number | null | undefined): ConfidenceInfo {
  if (confidence === null || confidence === undefined || !Number.isFinite(confidence)) {
    return { label: 'Confidence unknown', tone: 'neutral' };
  }
  if (confidence >= 85) return { label: 'High confidence', tone: 'success' };
  if (confidence >= 60) return { label: 'Medium confidence', tone: 'warning' };
  return { label: 'Low confidence', tone: 'danger' };
}

export function ocrStats(text: string): { characters: number; words: number; lines: number } {
  const trimmed = text.trim();
  if (!trimmed) return { characters: 0, words: 0, lines: 0 };
  return {
    characters: text.length,
    words: trimmed.split(/\s+/).length,
    lines: trimmed.split('\n').length,
  };
}

export function ocrErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/worker|importscripts|failed to load|network|fetch/i.test(raw)) {
    return 'The OCR engine could not be loaded. Check your connection and try again.';
  }
  if (/image|decode|unsupported|invalid|could not/i.test(raw)) {
    return 'This image could not be read. Try a PNG or JPEG version of it.';
  }
  return 'Text could not be extracted from this image. Try a clearer or smaller photo.';
}
