import { describe, expect, it } from 'vitest';
import { PDFDocument } from '@cantoo/pdf-lib';
import { UnsupportedCharactersError, fillForm, inspectForm } from './form';
import { changedValues, fieldLabel, filledCount, groupByPage, missingRequired, outputPdfName, validatePdfFile, type FormField } from './logic';

async function makeForm(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page1 = doc.addPage([600, 800]);
  const page2 = doc.addPage([600, 800]);
  const form = doc.getForm();
  const name = form.createTextField('applicant.fullName');
  name.addToPage(page1, { x: 50, y: 700, width: 300, height: 24 });
  name.enableRequired();
  const zip = form.createTextField('zip');
  zip.setMaxLength(5);
  zip.addToPage(page1, { x: 50, y: 650, width: 100, height: 24 });
  const agree = form.createCheckBox('agree');
  agree.addToPage(page2, { x: 50, y: 700, width: 20, height: 20 });
  const country = form.createDropdown('country');
  country.addOptions(['India', 'Germany', 'Brazil']);
  country.addToPage(page2, { x: 50, y: 600, width: 200, height: 24 });
  const size = form.createRadioGroup('size');
  size.addOptionToPage('S', page2, { x: 50, y: 500, width: 15, height: 15 });
  size.addOptionToPage('L', page2, { x: 80, y: 500, width: 15, height: 15 });
  const locked = form.createTextField('officeUse');
  locked.setText('internal');
  locked.enableReadOnly();
  locked.addToPage(page2, { x: 50, y: 400, width: 200, height: 24 });
  return doc.save();
}

describe('pdf form filler: reading', () => {
  it('lists fields with kinds, options, pages and flags', async () => {
    const info = await inspectForm(await makeForm());
    expect(info.pageCount).toBe(2);
    expect(info.hasXfa).toBe(false);
    const byName = Object.fromEntries(info.fields.map((f) => [f.name, f]));
    expect(byName['applicant.fullName']).toMatchObject({ kind: 'text', label: 'fullName', required: true, page: 1, value: '' });
    expect(byName.zip).toMatchObject({ kind: 'text', maxLength: 5 });
    expect(byName.agree).toMatchObject({ kind: 'checkbox', value: false, page: 2 });
    expect(byName.country).toMatchObject({ kind: 'dropdown', options: ['India', 'Germany', 'Brazil'], value: '' });
    expect(byName.size).toMatchObject({ kind: 'radio', options: ['S', 'L'] });
    expect(byName.officeUse).toMatchObject({ readOnly: true, value: 'internal' });
  });
});

describe('pdf form filler: writing', () => {
  it('fills every field type and reads the values back', async () => {
    const out = await fillForm(await makeForm(), { 'applicant.fullName': 'Zoë Müller', zip: '1234567', agree: true, country: 'Germany', size: 'L', officeUse: 'hacked' }, false);
    const info = await inspectForm(out);
    const byName = Object.fromEntries(info.fields.map((f) => [f.name, f.value]));
    expect(byName).toMatchObject({ 'applicant.fullName': 'Zoë Müller', zip: '12345', agree: true, country: 'Germany', size: 'L', officeUse: 'internal' });
  });

  it('flattens so no fields remain', async () => {
    const out = await fillForm(await makeForm(), { 'applicant.fullName': 'Ana' }, true);
    expect((await inspectForm(out)).fields).toHaveLength(0);
  });

  it('reports characters the standard font cannot draw', async () => {
    await expect(fillForm(await makeForm(), { 'applicant.fullName': 'नमस्ते' }, false)).rejects.toBeInstanceOf(UnsupportedCharactersError);
    await expect(fillForm(await makeForm(), { 'applicant.fullName': '日本' }, false)).rejects.toMatchObject({ fields: ['fullName'] });
  });

  it('can clear values and ignores unknown options', async () => {
    const filled = await fillForm(await makeForm(), { agree: true, size: 'S', country: 'India' }, false);
    const cleared = await fillForm(filled, { agree: false, size: '', country: '' }, false);
    const byName = Object.fromEntries((await inspectForm(cleared)).fields.map((f) => [f.name, f.value]));
    expect(byName).toMatchObject({ agree: false, size: '', country: '' });
    const ignored = await fillForm(await makeForm(), { size: 'XXL', missing: 'x' }, false);
    expect((await inspectForm(ignored)).fields.find((f) => f.name === 'size')?.value).toBe('');
  });
});

describe('pdf form filler: helpers', () => {
  const field = (patch: Partial<FormField>): FormField => ({
    name: 'f', label: 'f', kind: 'text', value: '', options: [], readOnly: false, required: false, multiline: false, maxLength: null, multiselect: false, editable: false, page: 1, ...patch,
  });

  it('makes readable labels', () => {
    expect(fieldLabel('form1[0].page1[0].first_name[0]')).toBe('first name');
    expect(fieldLabel('Applicant.Name')).toBe('Name');
    expect(fieldLabel('Plain')).toBe('Plain');
  });

  it('sends only changed, fillable fields', () => {
    const fields = [field({ name: 'a', value: 'x' }), field({ name: 'b', value: 'y' }), field({ name: 'c', readOnly: true }), field({ name: 'd', kind: 'optionlist', value: ['1', '2'], multiselect: true })];
    expect(changedValues(fields, { a: 'x', b: 'z', c: 'nope', d: ['2', '1'] })).toEqual({ b: 'z' });
  });

  it('finds missing required fields and counts filled ones', () => {
    const fields = [field({ name: 'a', label: 'Name', required: true }), field({ name: 'b', kind: 'checkbox', value: false, required: true }), field({ name: 'c', value: 'set' })];
    expect(missingRequired(fields, {})).toEqual(['Name']);
    expect(missingRequired(fields, { a: 'Ana' })).toEqual([]);
    expect(filledCount(fields, { a: 'Ana', b: true })).toBe(3);
  });

  it('groups by page with unknown pages last', () => {
    const groups = groupByPage([field({ name: 'x', page: null }), field({ name: 'y', page: 2 }), field({ name: 'z', page: 1 })]);
    expect(groups.map((g) => g.page)).toEqual([1, 2, null]);
  });

  it('validates files and names the output', () => {
    expect(validatePdfFile({ name: 'a.txt', type: 'text/plain', size: 10 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: '', size: 0 }).ok).toBe(false);
    expect(validatePdfFile({ name: 'a.pdf', type: 'application/pdf', size: 10 }).ok).toBe(true);
    expect(outputPdfName('Tax Form 2026.pdf', false)).toBe('Tax Form 2026-filled.pdf');
    expect(outputPdfName('x.pdf', true)).toBe('x-filled-locked.pdf');
  });
});

describe('pdf form filler: character support', () => {
  it('accepts Western European text and flags the rest', async () => {
    const { unsupportedCharacters } = await import('./logic');
    expect(unsupportedCharacters('Zoë Müller, café — “quoted” €5\nline two')).toEqual([]);
    expect(unsupportedCharacters('Łódź')).toEqual(['Ł', 'ź']);
    expect(unsupportedCharacters('日本日')).toEqual(['日', '本']);
    expect(unsupportedCharacters('😀')).toEqual(['😀']);
  });
});
