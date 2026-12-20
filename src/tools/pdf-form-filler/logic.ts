export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_FIELDS = 1000;

export type FieldKind = 'text' | 'checkbox' | 'dropdown' | 'optionlist' | 'radio' | 'signature' | 'button';
export type FieldValue = string | boolean | string[];

export type FormField = {
  name: string;
  /** Last part of the dotted field name, used as a readable label. */
  label: string;
  kind: FieldKind;
  value: FieldValue;
  options: string[];
  readOnly: boolean;
  required: boolean;
  multiline: boolean;
  maxLength: number | null;
  multiselect: boolean;
  /** A dropdown that also accepts typed values. */
  editable: boolean;
  /** 1-based page of the field's first widget, if known. */
  page: number | null;
};

export type InspectResult = { pageCount: number; fields: FormField[]; hasXfa: boolean; truncated: boolean };

export function validatePdfFile(file: { name: string; type: string; size: number }): { ok: true } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  return { ok: true };
}

/** "form1[0].page1[0].firstName[0]" → "firstName"; "Applicant.Name" → "Name". */
export function fieldLabel(name: string): string {
  const last = name.split('.').filter(Boolean).pop() ?? name;
  const cleaned = last.replace(/\[\d+\]$/g, '').replace(/[_]+/g, ' ').trim();
  return cleaned || name;
}

export function isFillable(field: FormField): boolean {
  return !field.readOnly && field.kind !== 'signature' && field.kind !== 'button';
}

export function valuesEqual(a: FieldValue, b: FieldValue): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const sortedB = [...b].sort();
    return [...a].sort().every((value, i) => value === sortedB[i]);
  }
  return a === b;
}

/** Only fields the user actually changed are written, so untouched fields keep their original look. */
export function changedValues(fields: FormField[], values: Record<string, FieldValue>): Record<string, FieldValue> {
  const changes: Record<string, FieldValue> = {};
  for (const field of fields) {
    if (!isFillable(field) || !(field.name in values)) continue;
    const next = values[field.name]!;
    if (!valuesEqual(field.value, next)) changes[field.name] = next;
  }
  return changes;
}

/** Required fields that are still empty. */
export function missingRequired(fields: FormField[], values: Record<string, FieldValue>): string[] {
  return fields
    .filter((field) => field.required && isFillable(field))
    .filter((field) => {
      const value = values[field.name] ?? field.value;
      if (typeof value === 'boolean') return field.kind === 'checkbox' ? false : !value;
      if (Array.isArray(value)) return value.length === 0;
      return value.trim() === '';
    })
    .map((field) => field.label);
}

export function filledCount(fields: FormField[], values: Record<string, FieldValue>): number {
  return fields.filter(isFillable).filter((field) => {
    const value = values[field.name] ?? field.value;
    if (typeof value === 'boolean') return value;
    if (Array.isArray(value)) return value.length > 0;
    return value.trim() !== '';
  }).length;
}

export function groupByPage(fields: FormField[]): Array<{ page: number | null; fields: FormField[] }> {
  const groups = new Map<number | null, FormField[]>();
  for (const field of fields) {
    const list = groups.get(field.page) ?? [];
    list.push(field);
    groups.set(field.page, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER))
    .map(([page, list]) => ({ page, fields: list }));
}

export function outputPdfName(sourceName: string, flattened: boolean): string {
  const base = (sourceName.split(/[\\/]/).pop() ?? sourceName).replace(/\.pdf$/i, '').replace(/[^\w .-]+/g, '-').trim().slice(0, 60) || 'form';
  return `${base}-${flattened ? 'filled-locked' : 'filled'}.pdf`;
}

// Characters Helvetica (WinAnsi encoding) can draw besides printable ASCII and Latin-1.
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

function isWinAnsi(char: string): boolean {
  const code = char.codePointAt(0)!;
  return code === 0x0a || code === 0x0d || code === 0x09 || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(char);
}

/** Distinct characters the standard PDF font cannot draw (it would show "?" instead). */
export function unsupportedCharacters(text: string): string[] {
  return [...new Set(Array.from(text).filter((char) => !isWinAnsi(char)))];
}
