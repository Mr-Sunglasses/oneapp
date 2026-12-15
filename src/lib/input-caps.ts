/**
 * Shared input limits for tools that run synchronous text processing.
 *
 * Each cap keeps a large paste from turning into unbounded main-thread work.
 * Tools should validate through `checkTextInputSize` (or a thin per-tool
 * wrapper around it) and show the returned message instead of running their
 * transformation.
 */
export const MAX_NUMBER_BASE_DIGITS = 10_000;
export const MAX_DIFF_BYTES = 500 * 1024;
export const MAX_MARKDOWN_BYTES = 1024 * 1024;
export const MAX_SQL_BYTES = 500 * 1024;
export const MAX_CASE_CONVERTER_BYTES = 1024 * 1024;
export const MAX_LINE_TOOLS_BYTES = 1024 * 1024;
export const MAX_FIND_REPLACE_BYTES = 1024 * 1024;
export const MAX_WORD_COUNTER_BYTES = 1024 * 1024;
export const MAX_DATA_CONVERTER_BYTES = 1024 * 1024;
export const MAX_CSV_JSON_BYTES = 1024 * 1024;

/** Shared delay for debouncing a text transformation while the user types. */
export const TEXT_DEBOUNCE_MS = 200;

export function formatByteLimit(bytes: number): string {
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

/** UTF-8 byte length without allocating a copy of large strings. */
export function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export type TextInputValidation =
  | { ok: true; bytes: number }
  | { ok: false; bytes: number; error: string };

export function checkTextInputSize(
  value: string,
  maxBytes: number,
  label = 'This text',
): TextInputValidation {
  // UTF-8 bytes are never fewer than UTF-16 code units, so an oversized paste
  // can be rejected without scanning the whole string again for its exact size.
  if (value.length > maxBytes) {
    return {
      ok: false,
      bytes: value.length,
      error: `${label} is over the ${formatByteLimit(maxBytes)} limit. Shorten it or split it into smaller parts.`,
    };
  }
  const bytes = utf8ByteLength(value);
  if (bytes > maxBytes) {
    const approx = bytes >= 1024 ? Math.ceil(bytes / 1024) * 1024 : bytes;
    return {
      ok: false,
      bytes,
      error: `${label} is about ${formatByteLimit(approx)}, which is over the ${formatByteLimit(maxBytes)} limit. Shorten it or split it into smaller parts.`,
    };
  }
  return { ok: true, bytes };
}
