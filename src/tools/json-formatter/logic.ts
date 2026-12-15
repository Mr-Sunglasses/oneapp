import { parse as parseJsonc, printParseErrorCode, type ParseError } from 'jsonc-parser';

export type JsonFormatOptions = {
  indent: 2 | 4;
  sortKeys: boolean;
};

export type JsonSuccess = {
  ok: true;
  output: string;
  minified: string;
  value: unknown;
  bytes: number;
  lines: number;
};

export type JsonFailure = { ok: false; error: string; line?: number; column?: number; tooDeep?: boolean };

export type JsonResult = JsonSuccess | JsonFailure;

/** Deeply nested JSON can overflow the call stack in sortValue or JSON.stringify. */
export const MAX_JSON_DEPTH = 500;
const TOO_DEEP_ERROR = `This JSON is nested more than ${MAX_JSON_DEPTH} levels deep. Flatten it before formatting.`;
const STACK_OVERFLOW_ERROR = 'This JSON is nested too deeply to format safely. Simplify the structure and try again.';

function exceedsJsonDepth(value: unknown, limit = MAX_JSON_DEPTH): boolean {
  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.value === null || typeof current.value !== 'object') continue;
    if (current.depth >= limit) return true;
    for (const child of Object.values(current.value as Record<string, unknown>)) {
      stack.push({ value: child, depth: current.depth + 1 });
    }
  }
  return false;
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    // A null-prototype object keeps keys such as "__proto__" as ordinary own
    // properties instead of mutating the prototype or dropping them.
    const sorted: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value as Record<string, unknown>).sort((a, b) => a.localeCompare(b))) {
      sorted[key] = sortValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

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

export function parseJson(input: string): { ok: true; value: unknown } | JsonFailure {
  if (!input.trim()) return { ok: false, error: 'Paste or type some JSON first.' };
  try {
    return { ok: true, value: JSON.parse(input) as unknown };
  } catch (error) {
    if (error instanceof RangeError) return { ok: false, error: STACK_OVERFLOW_ERROR, tooDeep: true };
    // JSON.parse error messages differ between engines and sometimes omit the
    // position. A strict jsonc-parser pass gives a reliable offset and code.
    try {
      const errors: ParseError[] = [];
      parseJsonc(input, errors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
      const first = errors[0];
      if (!first) return { ok: false, error: 'Invalid JSON.' };
      return {
        ok: false,
        error: describeParseError(first),
        ...locationFromOffset(input, first.offset),
      };
    } catch (fallbackError) {
      if (fallbackError instanceof RangeError) return { ok: false, error: STACK_OVERFLOW_ERROR, tooDeep: true };
      return { ok: false, error: 'Invalid JSON.' };
    }
  }
}

function prepareValue(input: string, sortKeys: boolean): { ok: true; value: unknown } | JsonFailure {
  const parsed = parseJson(input);
  if (!parsed.ok) return parsed;
  if (exceedsJsonDepth(parsed.value)) return { ok: false, error: TOO_DEEP_ERROR, tooDeep: true };
  try {
    return { ok: true, value: sortKeys ? sortValue(parsed.value) : parsed.value };
  } catch (error) {
    if (error instanceof RangeError) return { ok: false, error: STACK_OVERFLOW_ERROR, tooDeep: true };
    throw error;
  }
}

export function formatJson(input: string, options: JsonFormatOptions = { indent: 2, sortKeys: false }): JsonResult {
  const prepared = prepareValue(input, options.sortKeys);
  if (!prepared.ok) return prepared;
  const value = prepared.value;
  try {
    const output = JSON.stringify(value, null, options.indent);
    const minified = JSON.stringify(value);
    if (output === undefined || minified === undefined) {
      return { ok: false, error: 'That value cannot be represented as JSON.' };
    }
    return {
      ok: true,
      output,
      minified,
      value,
      bytes: new TextEncoder().encode(output).length,
      lines: output.split('\n').length,
    };
  } catch (error) {
    if (error instanceof RangeError) return { ok: false, error: STACK_OVERFLOW_ERROR, tooDeep: true };
    return { ok: false, error: 'That value cannot be represented as JSON.' };
  }
}

export function minifyJson(input: string, sortKeys = false): JsonResult {
  const prepared = prepareValue(input, sortKeys);
  if (!prepared.ok) return prepared;
  const value = prepared.value;
  try {
    const output = JSON.stringify(value);
    if (output === undefined) return { ok: false, error: 'That value cannot be represented as JSON.' };
    return {
      ok: true,
      output,
      minified: output,
      value,
      bytes: new TextEncoder().encode(output).length,
      lines: output.split('\n').length,
    };
  } catch (error) {
    if (error instanceof RangeError) return { ok: false, error: STACK_OVERFLOW_ERROR, tooDeep: true };
    return { ok: false, error: 'That value cannot be represented as JSON.' };
  }
}
