import Papa from 'papaparse';
import { checkTextInputSize, MAX_CSV_JSON_BYTES } from '@/lib/input-caps';

export { MAX_CSV_JSON_BYTES };

export type CsvResult = { ok: true; output: string; columns: string[]; rows: Array<Record<string, unknown>> } | { ok: false; error: string };
export const MAX_PREVIEW_ROWS = 100;

export function csvToJson(csv: string): CsvResult {
  if (!csv.trim()) return { ok: false, error: 'Paste some CSV first.' };
  const size = checkTextInputSize(csv, MAX_CSV_JSON_BYTES, 'This CSV');
  if (!size.ok) return { ok: false, error: size.error };
  const parsed = Papa.parse<Record<string, unknown>>(csv.trim(), { header: true, skipEmptyLines: 'greedy', dynamicTyping: false });
  const fatal = parsed.errors.find((error) => error.type === 'Delimiter' && parsed.data.length === 0);
  if (fatal) return { ok: false, error: fatal.message };
  if (parsed.data.length === 0) return { ok: false, error: 'No data rows were found. Check that the first line contains column headers.' };
  const columns = parsed.meta.fields ?? Object.keys(parsed.data[0] ?? {});
  return { ok: true, output: JSON.stringify(parsed.data, null, 2), columns, rows: parsed.data };
}

const FORMULA_START = /^[=+\-@\t\r]/;

function escapeFormulaCell(cell: string): string {
  return FORMULA_START.test(cell) ? `'${cell}` : cell;
}

export function jsonToCsv(json: string): CsvResult {
  if (!json.trim()) return { ok: false, error: 'Paste a JSON array of objects first.' };
  const size = checkTextInputSize(json, MAX_CSV_JSON_BYTES, 'This JSON');
  if (!size.ok) return { ok: false, error: size.error };
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }
  const rows = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : null;
  if (!rows) return { ok: false, error: 'JSON must be an array of objects (or a single object) to make CSV rows.' };
  if (rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) return { ok: false, error: 'Every array item must be an object with named fields.' };
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row as Record<string, unknown>)))];
  const normalized = (rows as Array<Record<string, unknown>>).map((row) =>
    Object.fromEntries(
      columns.map((column) => {
        const cell = row[column];
        const value = cell === null || cell === undefined ? '' : typeof cell === 'object' ? JSON.stringify(cell) : cell;
        return [column, typeof value === 'string' ? escapeFormulaCell(value) : value];
      }),
    ),
  );
  return { ok: true, output: Papa.unparse(normalized, { columns }), columns, rows: normalized };
}
