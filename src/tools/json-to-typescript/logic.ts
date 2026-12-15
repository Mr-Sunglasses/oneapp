import JsonToTS from 'json-to-ts';
import { parse as parseJsonc, printParseErrorCode, type ParseError } from 'jsonc-parser';

export type JsonToTsOptions = {
  rootName?: string;
  useTypeAlias?: boolean;
};

export type JsonToTsSuccess = {
  ok: true;
  output: string;
  rootName: string;
};

export type JsonToTsFailure = {
  ok: false;
  error: string;
  line?: number;
  column?: number;
};

export type JsonToTsResult = JsonToTsSuccess | JsonToTsFailure;

const UNSUPPORTED_ROOT_ERROR = 'TypeScript output needs a JSON object or an array of objects at the top level.';

function locationFromOffset(input: string, offset: number): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(offset, input.length));
  const before = input.slice(0, safeOffset);
  const lines = before.split('\n');
  return { line: lines.length, column: (lines[lines.length - 1]?.length ?? 0) + 1 };
}

function describeParseError(error: ParseError): string {
  switch (error.error) {
    case 3:
      return 'Property names must be double-quoted strings.';
    case 4:
      return 'Expected a value (string, number, object, array, true, false or null).';
    case 5:
      return 'Expected a colon after the property name.';
    case 6:
      return 'Expected a comma or a closing bracket.';
    case 7:
      return 'Expected a closing brace } — the object is not closed.';
    case 8:
      return 'Expected a closing bracket ] — the array is not closed.';
    case 9:
      return 'Unexpected content after the end of the JSON value.';
    case 12:
    case 13:
      return 'Unexpected end of input.';
    default:
      return `Invalid JSON (${printParseErrorCode(error.error)}).`;
  }
}

function parseJsonInput(input: string): { ok: true; value: unknown } | JsonToTsFailure {
  try {
    return { ok: true, value: JSON.parse(input) as unknown };
  } catch {
    const errors: ParseError[] = [];
    parseJsonc(input, errors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
    const first = errors[0];
    if (!first) return { ok: false, error: 'Invalid JSON.' };
    return {
      ok: false,
      error: describeParseError(first),
      ...locationFromOffset(input, first.offset),
    };
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSupportedRoot(value: unknown): boolean {
  if (isPlainObject(value)) return true;
  return Array.isArray(value) && value.length > 0 && value.every((item) => isPlainObject(item));
}

/** Turn a user-supplied label into a valid TypeScript identifier, falling back to Root. */
export function sanitizeRootName(input?: string): string {
  const trimmed = (input ?? '').trim();
  if (!trimmed) return 'Root';
  const words = trimmed.replace(/[^A-Za-z0-9_$]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'Root';
  const candidate = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('');
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(candidate)) return 'Root';
  return candidate;
}

export function jsonToTypescript(input: string, options: JsonToTsOptions = {}): JsonToTsResult {
  if (!input.trim()) return { ok: false, error: 'Paste or type some JSON first.' };
  const parsed = parseJsonInput(input);
  if (!parsed.ok) return parsed;
  if (!isSupportedRoot(parsed.value)) return { ok: false, error: UNSUPPORTED_ROOT_ERROR };

  const rootName = sanitizeRootName(options.rootName);
  try {
    const declarations = JsonToTS(parsed.value, {
      rootName,
      useTypeAlias: Boolean(options.useTypeAlias),
    });
    const output = declarations.join('\n\n');
    if (!output.trim()) return { ok: false, error: 'Could not generate TypeScript types from that JSON.' };
    return { ok: true, output, rootName };
  } catch (error) {
    if (error instanceof Error && /Only \(Object\) and \(Array of Object\)/i.test(error.message)) {
      return { ok: false, error: UNSUPPORTED_ROOT_ERROR };
    }
    return { ok: false, error: 'Could not generate TypeScript types from that JSON.' };
  }
}
