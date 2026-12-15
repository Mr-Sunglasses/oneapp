import { unzipSync, zipSync, type Unzipped, type Zippable } from 'fflate';

export type ZipInputFileLike = { name: string; type: string; size: number; lastModified?: number };

export const MAX_ZIP_FILES = 100;
export const MAX_ZIP_TOTAL_BYTES = 100 * 1024 * 1024;
export const LARGE_ZIP_BYTES = 20 * 1024 * 1024;
export const MAX_ARCHIVE_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 1000;
export const MAX_EXTRACTED_ENTRY_BYTES = 100 * 1024 * 1024;
export const MAX_EXTRACTED_TOTAL_BYTES = 200 * 1024 * 1024;
export const DEFAULT_ARCHIVE_NAME = 'archive.zip';

export type CompressionLevel = 0 | 1 | 6 | 9;
export const DEFAULT_COMPRESSION_LEVEL: CompressionLevel = 6;
export const COMPRESSION_LEVELS: Array<{ value: CompressionLevel; label: string }> = [
  { value: 0, label: 'Store (no compression)' },
  { value: 1, label: 'Fast' },
  { value: 6, label: 'Normal (recommended)' },
  { value: 9, label: 'Maximum (slowest)' },
];

export function formatLimitBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    const kb = bytes / 1024;
    return `${Number.isInteger(kb) ? kb : kb.toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

export function validateZipInputFile(
  file: ZipInputFileLike,
): { ok: true; warning?: string } | { ok: false; error: string } {
  if (file.size > MAX_ZIP_TOTAL_BYTES) {
    return { ok: false, error: `${file.name} is larger than the 100 MB archive limit.` };
  }
  if (file.size > LARGE_ZIP_BYTES) {
    return {
      ok: true,
      warning: `${file.name} is large; creating the ZIP may take a while and use a lot of memory on a phone.`,
    };
  }
  return { ok: true };
}

export type ZipItem = {
  id: string;
  name: string;
  size: number;
  type: string;
  lastModified?: number;
  /** Original File object (when available), used for identity-based deduplication. */
  source?: object;
};

export function totalZipBytes(items: Array<{ size: number }>): number {
  return items.reduce((sum, item) => sum + item.size, 0);
}

function isSameZipFile(item: ZipItem, file: ZipInputFileLike): boolean {
  // Identity is authoritative: distinct File objects are distinct files, even
  // when name and size happen to match (two different report.pdf uploads).
  if (item.source !== undefined) return item.source === file;
  // Identity is unavailable for items created from bare metadata; only then
  // fall back to name+size+lastModified, and never to name+size alone.
  if (item.lastModified === undefined || file.lastModified === undefined) return false;
  return item.name === file.name && item.size === file.size && item.lastModified === file.lastModified;
}

/**
 * Append new files, skipping only true re-selections of the same file object
 * and respecting count/size caps. Distinct files with the same name and size
 * are kept; duplicate archive entry names are handled when the ZIP is built.
 */
export function addZipItems(
  existing: ZipItem[],
  incoming: Array<{ id: string; file: ZipInputFileLike }>,
): { items: ZipItem[]; errors: string[]; warnings: string[] } {
  const items = [...existing];
  const errors: string[] = [];
  const warnings: string[] = [];
  let total = totalZipBytes(items);

  for (const { id, file } of incoming) {
    if (items.length >= MAX_ZIP_FILES) {
      errors.push(`You can add up to ${MAX_ZIP_FILES} files to one ZIP.`);
      break;
    }
    const check = validateZipInputFile(file);
    if (!check.ok) {
      errors.push(check.error);
      continue;
    }
    if (items.some((item) => isSameZipFile(item, file))) {
      warnings.push(`${file.name} is already in the list, so it was skipped.`);
      continue;
    }
    if (total + file.size > MAX_ZIP_TOTAL_BYTES) {
      errors.push('The selected files are larger than the 100 MB combined limit.');
      break;
    }
    if (check.warning) warnings.push(check.warning);
    const item: ZipItem = { id, name: file.name, size: file.size, type: file.type, source: file };
    if (file.lastModified !== undefined) item.lastModified = file.lastModified;
    items.push(item);
    total += file.size;
  }

  return { items, errors, warnings };
}

export function removeZipItem<T extends ZipItem>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

export function moveZipItem<T extends ZipItem>(items: T[], id: string, direction: -1 | 1): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  next[index] = items[target]!;
  next[target] = items[index]!;
  return next;
}

/** Reduce a name to a safe base filename for an entry we create. */
export function sanitizeZipEntryName(name: string): string {
  const base =
    name
      .replace(/\\/g, '/')
      .split('/')
      .filter((part) => part.length > 0)
      .pop() ?? '';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/^\.+$/, '')
    .trim()
    .slice(0, 180);
  return cleaned || 'file';
}

/** Pick a unique entry name (case-insensitive) inside one archive. */
export function uniqueZipEntryName(desired: string, used: Set<string>): string {
  const base = sanitizeZipEntryName(desired);
  const key = (value: string) => value.toLowerCase();
  if (!used.has(key(base))) {
    used.add(key(base));
    return base;
  }
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const extension = dot > 0 ? base.slice(dot) : '';
  let index = 2;
  let candidate = `${stem} (${index})${extension}`;
  while (used.has(key(candidate))) {
    index += 1;
    candidate = `${stem} (${index})${extension}`;
  }
  used.add(key(candidate));
  return candidate;
}

export type ArchiveEntryInput = { name: string; data: Uint8Array };
export type ArchiveEntryInfo = { name: string; size: number };

export function createZipArchive(
  entries: ArchiveEntryInput[],
  level: CompressionLevel = DEFAULT_COMPRESSION_LEVEL,
): { bytes: Uint8Array<ArrayBuffer>; entries: ArchiveEntryInfo[] } {
  const used = new Set<string>();
  const zippable: Zippable = {};
  const manifest: ArchiveEntryInfo[] = [];
  for (const entry of entries) {
    const name = uniqueZipEntryName(entry.name, used);
    zippable[name] = [entry.data, { level }];
    manifest.push({ name, size: entry.data.byteLength });
  }
  const bytes = zipSync(zippable, { level });
  return { bytes, entries: manifest };
}

export function validateZipArchive(
  file: ZipInputFileLike,
): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksZip = /\.zip$/i.test(file.name) || /(?:zip|compressed)/i.test(file.type);
  if (!looksZip) return { ok: false, error: `${file.name} is not a ZIP file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_ARCHIVE_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 100 MB.` };
  if (file.size > LARGE_ZIP_BYTES) {
    return {
      ok: true,
      warning: `${file.name} is large; extracting may take a while and use a lot of memory on a phone.`,
    };
  }
  return { ok: true };
}

export type ExtractLimits = {
  maxEntries: number;
  maxEntryBytes: number;
  maxTotalBytes: number;
};

export const DEFAULT_EXTRACT_LIMITS: ExtractLimits = {
  maxEntries: MAX_ZIP_ENTRIES,
  maxEntryBytes: MAX_EXTRACTED_ENTRY_BYTES,
  maxTotalBytes: MAX_EXTRACTED_TOTAL_BYTES,
};

type GuardFileInfo = { name: string; originalSize: number };

export type ExtractGuard = {
  filter: (info: GuardFileInfo) => boolean;
  state: () => { entries: number; totalBytes: number; directories: number; error: string | null };
};

/** Bounds the entries and decompressed bytes fflate is allowed to expand. */
export function createExtractGuard(limits: ExtractLimits = DEFAULT_EXTRACT_LIMITS): ExtractGuard {
  let entries = 0;
  let totalBytes = 0;
  let directories = 0;
  let error: string | null = null;
  return {
    filter(info) {
      if (error) return false;
      if (info.name.endsWith('/')) {
        directories += 1;
        return false;
      }
      entries += 1;
      if (entries > limits.maxEntries) {
        error = `This ZIP contains more than ${limits.maxEntries.toLocaleString('en-US')} files.`;
        return false;
      }
      if (info.originalSize > limits.maxEntryBytes) {
        error = `A file inside is larger than the ${formatLimitBytes(limits.maxEntryBytes)} limit.`;
        return false;
      }
      totalBytes += info.originalSize;
      if (totalBytes > limits.maxTotalBytes) {
        error = `The files inside are larger than the ${formatLimitBytes(limits.maxTotalBytes)} combined limit.`;
        return false;
      }
      return true;
    },
    state: () => ({ entries, totalBytes, directories, error }),
  };
}

/** Sanitise an archive path for display and downloads (strip roots, resolve `..`, drop control chars). */
export function sanitizeExtractedPath(name: string): string {
  const parts = name.replace(/\\/g, '/').split('/');
  const output: string[] = [];
  for (const raw of parts) {
    const part = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!part || part === '.') continue;
    if (part === '..') {
      output.pop();
      continue;
    }
    output.push(part);
  }
  return output.length > 0 ? output.join('/') : 'file';
}

export function baseName(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || 'file';
}

export type ExtractedZipFile = {
  path: string;
  name: string;
  size: number;
  data: Uint8Array<ArrayBuffer>;
};

export type ExtractZipResult =
  | { ok: true; files: ExtractedZipFile[]; totalBytes: number; directories: number }
  | { ok: false; error: string };

export function extractZipArchive(
  data: Uint8Array,
  limits: ExtractLimits = DEFAULT_EXTRACT_LIMITS,
): ExtractZipResult {
  if (data.byteLength === 0) return { ok: false, error: 'The ZIP file is empty.' };
  const guard = createExtractGuard(limits);
  let unzipped: Unzipped;
  try {
    unzipped = unzipSync(data, { filter: (info) => guard.filter(info) });
  } catch {
    return {
      ok: false,
      error: 'Not a valid ZIP archive. It may be damaged or use an unsupported compression method.',
    };
  }
  const stats = guard.state();
  if (stats.error) return { ok: false, error: stats.error };

  const files: ExtractedZipFile[] = [];
  let totalBytes = 0;
  for (const [originalName, entryData] of Object.entries(unzipped)) {
    if (originalName.endsWith('/')) continue;
    const path = sanitizeExtractedPath(originalName);
    files.push({ path, name: baseName(path), size: entryData.byteLength, data: entryData });
    totalBytes += entryData.byteLength;
  }
  if (totalBytes > limits.maxTotalBytes) {
    return {
      ok: false,
      error: `The files inside are larger than the ${formatLimitBytes(limits.maxTotalBytes)} combined limit.`,
    };
  }
  return { ok: true, files, totalBytes, directories: stats.directories };
}

export type FileKind = 'text' | 'image' | 'audio' | 'video' | 'pdf' | 'archive' | 'other';

export const FILE_KIND_LABELS: Record<FileKind, string> = {
  text: 'Text',
  image: 'Image',
  audio: 'Audio',
  video: 'Video',
  pdf: 'PDF',
  archive: 'Archive',
  other: 'File',
};

const MIME_BY_EXTENSION: Record<string, string> = {
  txt: 'text/plain',
  text: 'text/plain',
  log: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  csv: 'text/csv',
  tsv: 'text/tab-separated-values',
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  mjs: 'text/javascript',
  cjs: 'text/javascript',
  ts: 'text/plain',
  tsx: 'text/plain',
  jsx: 'text/plain',
  json: 'application/json',
  xml: 'application/xml',
  yaml: 'application/yaml',
  yml: 'application/yaml',
  toml: 'application/toml',
  ini: 'text/plain',
  sh: 'text/x-shellscript',
  sql: 'application/sql',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  aac: 'audio/aac',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  zip: 'application/zip',
  gz: 'application/gzip',
  tar: 'application/x-tar',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  wasm: 'application/wasm',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  epub: 'application/epub+zip',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
};

export function fileExtension(name: string): string {
  const base = name.replace(/\\/g, '/').split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function guessMimeType(filename: string): string {
  return MIME_BY_EXTENSION[fileExtension(filename)] ?? 'application/octet-stream';
}

export function guessFileKind(filename: string): FileKind {
  const mime = guessMimeType(filename);
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'application/zip' || mime === 'application/gzip' || mime === 'application/x-tar') return 'archive';
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/yaml' ||
    mime === 'application/toml' ||
    mime === 'application/sql'
  ) {
    return 'text';
  }
  return 'other';
}
