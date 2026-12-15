import { JSONPath } from 'jsonpath-plus';
import { parse as parseJsonc, printParseErrorCode, type ParseError } from 'jsonc-parser';

export type JsonPathSuccess = {
  ok: true;
  result: unknown[];
  output: string;
  count: number;
};

export type JsonPathFailure = {
  ok: false;
  error: string;
  line?: number;
  column?: number;
};

export type JsonPathResult = JsonPathSuccess | JsonPathFailure;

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

function parseJsonInput(input: string): { ok: true; value: unknown } | JsonPathFailure {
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

export function runJsonPath(jsonInput: string, path: string): JsonPathResult {
  if (!jsonInput.trim()) return { ok: false, error: 'Paste or type some JSON first.' };
  if (!path.trim()) return { ok: false, error: 'Enter a JSONPath expression, for example $.store.book[*].author.' };

  const parsed = parseJsonInput(jsonInput);
  if (!parsed.ok) return parsed;

  let raw: unknown;
  try {
    raw = JSONPath({
      path,
      json: parsed.value,
      wrap: true,
      // v11's "safe" evaluator uses its CSP-friendly SafeScript interpreter and
      // never calls eval/Function, so filters work without script execution.
      eval: 'safe',
      resultType: 'value',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSONPath expression.';
    return { ok: false, error: message || 'Invalid JSONPath expression.' };
  }

  const result = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  let output: string;
  try {
    output = JSON.stringify(result, null, 2) ?? '[]';
  } catch {
    return { ok: false, error: 'The matched value cannot be displayed as JSON.' };
  }
  return { ok: true, result, output, count: result.length };
}
