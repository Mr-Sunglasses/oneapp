import { checkTextInputSize, MAX_LINE_TOOLS_BYTES } from '@/lib/input-caps';

export { MAX_LINE_TOOLS_BYTES };

export type LineToolsValidation = { ok: true } | { ok: false; error: string };

export function validateLineToolsInput(text: string): LineToolsValidation {
  const check = checkTextInputSize(text, MAX_LINE_TOOLS_BYTES, 'This text');
  return check.ok ? { ok: true } : { ok: false, error: check.error };
}

export type LineAction = 'sort-asc' | 'sort-desc' | 'dedupe' | 'reverse' | 'trim' | 'remove-empty' | 'number';
export type LineToolsOptions = {
  dedupe: boolean;
  trim: boolean;
  removeEmpty: boolean;
  sort: 'none' | 'asc' | 'desc';
  reverse: boolean;
  number: boolean;
  caseInsensitive: boolean;
};

export const DEFAULT_LINE_OPTIONS: LineToolsOptions = {
  dedupe: false,
  trim: false,
  removeEmpty: false,
  sort: 'none',
  reverse: false,
  number: true,
  caseInsensitive: false,
};

export function applyLineTools(text: string, options: LineToolsOptions): string {
  if (!text) return '';
  if (!validateLineToolsInput(text).ok) return '';
  const normalized = text.replace(/\r\n?/g, '\n');
  // A final newline terminates the last line rather than starting a new blank one.
  const body = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
  let lines = body.split('\n');
  if (options.trim) lines = lines.map((line) => line.trim());
  if (options.removeEmpty) lines = lines.filter((line) => line.trim() !== '');
  if (options.dedupe) {
    const seen = new Set<string>();
    lines = lines.filter((line) => {
      const key = options.caseInsensitive ? line.toLocaleLowerCase() : line;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  if (options.sort !== 'none') {
    lines.sort((a, b) => {
      const left = options.caseInsensitive ? a.toLocaleLowerCase() : a;
      const right = options.caseInsensitive ? b.toLocaleLowerCase() : b;
      return left.localeCompare(right, undefined, { numeric: true, sensitivity: options.caseInsensitive ? 'base' : 'variant' }) * (options.sort === 'desc' ? -1 : 1);
    });
  }
  if (options.reverse) lines.reverse();
  if (options.number) {
    const width = String(lines.length).length;
    lines = lines.map((line, index) => `${String(index + 1).padStart(width, ' ')}. ${line}`);
  }
  return lines.join('\n');
}
