import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFSignature,
  PDFTextField,
  StandardFonts,
  type PDFField,
} from '@cantoo/pdf-lib';
import { MAX_FIELDS, fieldLabel, unsupportedCharacters, type FieldKind, type FieldValue, type FormField, type InspectResult } from './logic';

function kindOf(field: PDFField): FieldKind {
  if (field instanceof PDFTextField) return 'text';
  if (field instanceof PDFCheckBox) return 'checkbox';
  if (field instanceof PDFDropdown) return 'dropdown';
  if (field instanceof PDFOptionList) return 'optionlist';
  if (field instanceof PDFRadioGroup) return 'radio';
  if (field instanceof PDFSignature) return 'signature';
  return 'button';
}

function safe<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

function pageOf(doc: PDFDocument, field: PDFField, pages: ReturnType<PDFDocument['getPages']>): number | null {
  return safe(() => {
    const widget = field.acroField.getWidgets()[0];
    if (!widget) return null;
    const ref = doc.context.getObjectRef(widget.dict);
    const page = ref ? doc.findPageForAnnotationRef(ref) : undefined;
    const index = page ? pages.indexOf(page) : -1;
    return index >= 0 ? index + 1 : null;
  }, null);
}

export function describeField(doc: PDFDocument, field: PDFField, pages: ReturnType<PDFDocument['getPages']>): FormField {
  const kind = kindOf(field);
  const name = field.getName();
  let value: FieldValue = '';
  let options: string[] = [];
  let multiline = false;
  let maxLength: number | null = null;
  let multiselect = false;
  let editable = false;
  if (field instanceof PDFTextField) {
    value = safe(() => field.getText() ?? '', '');
    multiline = safe(() => field.isMultiline(), false);
    maxLength = safe(() => field.getMaxLength() ?? null, null);
  } else if (field instanceof PDFCheckBox) {
    value = safe(() => field.isChecked(), false);
  } else if (field instanceof PDFDropdown) {
    options = safe(() => field.getOptions(), []);
    multiselect = safe(() => field.isMultiselect(), false);
    editable = safe(() => field.isEditable(), false);
    const selected = safe(() => field.getSelected(), [] as string[]);
    value = multiselect ? selected : (selected[0] ?? '');
  } else if (field instanceof PDFOptionList) {
    options = safe(() => field.getOptions(), []);
    multiselect = safe(() => field.isMultiselect(), false);
    const selected = safe(() => field.getSelected(), [] as string[]);
    value = multiselect ? selected : (selected[0] ?? '');
  } else if (field instanceof PDFRadioGroup) {
    options = safe(() => field.getOptions(), []);
    value = safe(() => field.getSelected() ?? '', '');
  }
  return {
    name,
    label: fieldLabel(name),
    kind,
    value,
    options,
    readOnly: safe(() => field.isReadOnly(), false),
    required: safe(() => field.isRequired(), false),
    multiline,
    maxLength,
    multiselect,
    editable,
    page: pageOf(doc, field, pages),
  };
}

export async function inspectForm(data: ArrayBuffer | Uint8Array): Promise<InspectResult> {
  const doc = await PDFDocument.load(data, { updateMetadata: false });
  const form = doc.getForm();
  const pages = doc.getPages();
  const all = form.getFields();
  return {
    pageCount: doc.getPageCount(),
    hasXfa: safe(() => form.hasXFA(), false),
    truncated: all.length > MAX_FIELDS,
    fields: all.slice(0, MAX_FIELDS).map((field) => describeField(doc, field, pages)),
  };
}

export class UnsupportedCharactersError extends Error {
  constructor(readonly fields: string[]) {
    super(`Unsupported characters in: ${fields.join(', ')}`);
    this.name = 'UnsupportedCharactersError';
  }
}

const asArray = (value: FieldValue): string[] => (Array.isArray(value) ? value : typeof value === 'string' && value ? [value] : []);

/**
 * Write `values` (only the changed fields) into the form and return the new
 * PDF bytes. Text is drawn with Helvetica, which covers Western European
 * characters; anything it cannot draw is reported up front, because the
 * font would otherwise silently show "?" in its place.
 */
export async function fillForm(data: ArrayBuffer | Uint8Array, values: Record<string, FieldValue>, flatten: boolean): Promise<Uint8Array> {
  const doc = await PDFDocument.load(data, { updateMetadata: false });
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const unsupported: string[] = [];
  for (const [name, value] of Object.entries(values)) {
    if (typeof value === 'string' && unsupportedCharacters(value).length > 0) unsupported.push(fieldLabel(name));
  }
  if (unsupported.length > 0) throw new UnsupportedCharactersError(unsupported);

  for (const [name, value] of Object.entries(values)) {
    const field = form.getFieldMaybe(name);
    if (!field || field.isReadOnly()) continue;
    if (field instanceof PDFTextField) {
      const text = typeof value === 'string' ? value : '';
      const max = field.getMaxLength();
      field.setText(max !== undefined ? text.slice(0, max) : text);
    } else if (field instanceof PDFCheckBox) {
      if (value === true) field.check();
      else field.uncheck();
    } else if (field instanceof PDFDropdown) {
      const picked = asArray(value);
      if (picked.length === 0) field.clear();
      else field.select(field.isMultiselect() ? picked : picked[0]!);
    } else if (field instanceof PDFOptionList) {
      const options = field.getOptions();
      const picked = asArray(value).filter((option) => options.includes(option));
      if (picked.length === 0) field.clear();
      else field.select(field.isMultiselect() ? picked : [picked[0]!]);
    } else if (field instanceof PDFRadioGroup) {
      const picked = typeof value === 'string' ? value : '';
      if (!picked) field.clear();
      else if (field.getOptions().includes(picked)) field.select(picked);
    }
  }

  // XFA data would override what we wrote in viewers such as Acrobat.
  if (safe(() => form.hasXFA(), false)) form.deleteXFA();
  form.updateFieldAppearances(font);
  if (flatten) form.flatten({ updateFieldAppearances: false });
  return doc.save({ useObjectStreams: true });
}
