export const FILE_DROP_EXPIRY_HOURS = [1, 24, 168] as const;
export type FileDropExpiryHours = (typeof FILE_DROP_EXPIRY_HOURS)[number];

export const FILE_DROP_EXPIRY_OPTIONS: ReadonlyArray<{ hours: FileDropExpiryHours; label: string }> = [
  { hours: 1, label: '1 hour' },
  { hours: 24, label: '1 day' },
  { hours: 168, label: '7 days' },
];

export const FILE_DROP_MAX_FILENAME_LENGTH = 120;
export const DEFAULT_FILE_DROP_FILENAME = 'file';
export const DEFAULT_FILE_DROP_MIME = 'application/octet-stream';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIME_RE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/;

export function isValidFileDropId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isFileDropExpiryHours(value: unknown): value is FileDropExpiryHours {
  return typeof value === 'number' && (FILE_DROP_EXPIRY_HOURS as readonly number[]).includes(value);
}

/** Parse an expiry value from a form field, falling back to one day. */
export function parseFileDropExpiryHours(value: unknown, fallback: FileDropExpiryHours = 24): FileDropExpiryHours {
  const numeric =
    typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return isFileDropExpiryHours(numeric) ? numeric : fallback;
}

/** Remove path pieces, control characters and excess length from an uploaded filename. */
export function sanitizeFilename(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_FILE_DROP_FILENAME;
  let name = input.replace(/\\/g, '/');
  name = name.split('/').pop() ?? '';
  name = name.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (name.length > FILE_DROP_MAX_FILENAME_LENGTH) {
    name = name.slice(0, FILE_DROP_MAX_FILENAME_LENGTH).trim();
  }
  if (!name || name === '.' || name === '..') return DEFAULT_FILE_DROP_FILENAME;
  return name;
}

export function sanitizeMime(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_FILE_DROP_MIME;
  const mime = input.trim().toLowerCase();
  if (!MIME_RE.test(mime)) return DEFAULT_FILE_DROP_MIME;
  return mime;
}

export function checkFileSize(
  size: number,
  maxBytes: number,
): { ok: true } | { ok: false; status: 400 | 413; error: string } {
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, status: 400, error: 'Choose a non-empty file to upload.' };
  }
  if (size > maxBytes) {
    return { ok: false, status: 413, error: 'File is larger than this instance allows.' };
  }
  return { ok: true };
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (character) => {
    return `%${character.charCodeAt(0).toString(16).toUpperCase()}`;
  });
}

/** Attachment header with an ASCII fallback and RFC 5987 filename* for Unicode. */
export function buildContentDisposition(filename: string): string {
  const safe = sanitizeFilename(filename);
  const asciiFallback =
    safe
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\]/g, '_')
      .trim() || DEFAULT_FILE_DROP_FILENAME;
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeRfc5987(safe)}`;
}

export function buildFileDropUrl(basePath: string, id: string): string {
  const prefix = basePath.replace(/\/+$/, '');
  return `${prefix}/f/${id}`;
}

export function fileDropApiError(status: number, serverError?: string): string {
  if (status === 401) return 'Sign in to use server tools on this instance.';
  if (status === 403) return 'Cross-site request rejected.';
  if (status === 404) return 'File drop is disabled on this instance.';
  if (status === 413) return 'File is larger than this instance allows.';
  if (status === 429) return serverError || 'Too many requests. Wait a moment and try again.';
  if (status === 507) return 'This instance is out of file drop storage. Try again later.';
  if (status === 400) return serverError || 'Choose a file and try again.';
  if (status >= 500) return serverError || 'The server could not store the file. Try again shortly.';
  return serverError || 'Could not upload the file. Try again shortly.';
}
