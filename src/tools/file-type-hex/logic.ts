import { fileTypeFromBuffer } from 'file-type';

export const HEX_PREVIEW_BYTES = 64 * 1024;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const BYTES_PER_ROW = 16;
export const TEXT_RATIO_THRESHOLD = 0.9;

export type HexFileLike = { name: string; size: number };

export function validateHexFile(file: HexFileLike): { ok: true; truncated: boolean } | { ok: false; error: string } {
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  return { ok: true, truncated: file.size > HEX_PREVIEW_BYTES };
}

export function previewLength(fileSize: number): number {
  if (!Number.isFinite(fileSize) || fileSize <= 0) return 0;
  return Math.min(Math.floor(fileSize), HEX_PREVIEW_BYTES);
}

export function isPrintableAscii(byte: number): boolean {
  return byte >= 0x20 && byte <= 0x7e;
}

export function asciiChar(byte: number): string {
  return isPrintableAscii(byte) ? String.fromCharCode(byte) : '.';
}

export function hexByte(byte: number): string {
  return (byte & 0xff).toString(16).padStart(2, '0').toUpperCase();
}

export function formatOffset(offset: number): string {
  return offset.toString(16).padStart(8, '0').toUpperCase();
}

export type HexDumpRow = {
  offset: number;
  offsetLabel: string;
  hex: string;
  ascii: string;
};

export function formatHexDump(bytes: Uint8Array): HexDumpRow[] {
  const rows: HexDumpRow[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += BYTES_PER_ROW) {
    const end = Math.min(offset + BYTES_PER_ROW, bytes.byteLength);
    const chunk: number[] = [];
    for (let index = offset; index < end; index += 1) chunk.push(bytes[index]!);
    const first = chunk.slice(0, 8).map(hexByte).join(' ');
    const second = chunk.slice(8, 16).map(hexByte).join(' ');
    const hex = second ? `${first}  ${second}` : first;
    const ascii = chunk.map(asciiChar).join('');
    rows.push({ offset, offsetLabel: formatOffset(offset), hex, ascii });
  }
  return rows;
}

/** 8 offset hex digits, two groups of 8 bytes, then the ASCII column. */
export function formatHexRowsText(rows: HexDumpRow[]): string {
  return rows.map((row) => `${row.offsetLabel}  ${row.hex.padEnd(48)}  ${row.ascii}`).join('\n');
}

export function formatHexText(bytes: Uint8Array): string {
  return formatHexRowsText(formatHexDump(bytes));
}

export function formatPlainHex(bytes: Uint8Array): string {
  let output = '';
  for (let index = 0; index < bytes.byteLength; index += 1) output += hexByte(bytes[index]!);
  return output;
}

export type DetectedFileType = { ext: string; mime: string };

export async function detectFileType(bytes: Uint8Array): Promise<DetectedFileType | null> {
  if (bytes.byteLength === 0) return null;
  try {
    const result = await fileTypeFromBuffer(bytes);
    return result ? { ext: result.ext, mime: result.mime } : null;
  } catch {
    return null;
  }
}

/** Heuristic: valid-ish UTF-8 with very few control characters and no NUL bytes. */
export function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0) return false;
  for (let index = 0; index < bytes.byteLength; index += 1) {
    if (bytes[index] === 0) return false;
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  if (text.length === 0) return false;
  let acceptable = 0;
  let total = 0;
  for (const char of text) {
    total += 1;
    const code = char.codePointAt(0)!;
    if (code === 0xfffd) continue;
    if (code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20 && code !== 0x7f)) acceptable += 1;
  }
  return total > 0 && acceptable / total >= TEXT_RATIO_THRESHOLD;
}

export type TypeKind = 'empty' | 'magic' | 'text' | 'unknown';

export type TypeSummary = {
  kind: TypeKind;
  label: string;
  ext: string | null;
  mime: string | null;
  note: string;
};

export function summarizeFileType(bytes: Uint8Array, detected: DetectedFileType | null): TypeSummary {
  if (bytes.byteLength === 0) {
    return {
      kind: 'empty',
      label: 'Empty file',
      ext: null,
      mime: null,
      note: 'The file has 0 bytes, so there is nothing to identify or dump.',
    };
  }
  if (detected) {
    return {
      kind: 'magic',
      label: 'Detected from magic bytes',
      ext: `.${detected.ext}`,
      mime: detected.mime,
      note: 'Identified from the signature bytes at the start of the file, not just from its extension.',
    };
  }
  if (looksLikeText(bytes)) {
    return {
      kind: 'text',
      label: 'Likely plain text',
      ext: null,
      mime: null,
      note: 'No known file signature matched. The content decodes as UTF-8 text with few control characters.',
    };
  }
  return {
    kind: 'unknown',
    label: 'Unknown file type',
    ext: null,
    mime: null,
    note: 'No known file signature matched and the content does not look like UTF-8 text.',
  };
}
