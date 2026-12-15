import { describe, expect, it } from 'vitest';
import {
  buildQpdfInvocation,
  hasPdfHeader,
  LARGE_PDF_BYTES,
  outputPdfName,
  qpdfErrorMessage,
  validatePdfFile,
  validateProtectPassword,
  validateUnlockPassword,
} from './logic';

const pdf = (name: string, size = 1000, type = 'application/pdf') => ({ name, type, size });
const ascii = (text: string) => new TextEncoder().encode(text);

describe('pdf-protect logic', () => {
  it('builds qpdf encrypt and decrypt arguments', () => {
    expect(buildQpdfInvocation({ mode: 'protect', password: 'user-pass', ownerPassword: 'owner-pass' })).toEqual({
      inputName: 'input.pdf',
      outputName: 'output.pdf',
      args: ['--encrypt', 'user-pass', 'owner-pass', '256', '--', 'input.pdf', 'output.pdf'],
    });

    expect(buildQpdfInvocation({ mode: 'protect', password: 'same-pass' }).args).toEqual([
      '--encrypt',
      'same-pass',
      'same-pass',
      '256',
      '--',
      'input.pdf',
      'output.pdf',
    ]);

    expect(buildQpdfInvocation({ mode: 'protect', password: 'pw', ownerPassword: '' }).args.slice(1, 4)).toEqual([
      'pw',
      'pw',
      '256',
    ]);

    expect(buildQpdfInvocation({ mode: 'unlock', password: 'secret' })).toEqual({
      inputName: 'input.pdf',
      outputName: 'output.pdf',
      args: ['--password=secret', '--decrypt', '--', 'input.pdf', 'output.pdf'],
    });
  });

  it('validates file type, size and large-file warnings', () => {
    expect(validatePdfFile(pdf('report.pdf'))).toEqual({ ok: true });
    expect(validatePdfFile(pdf('REPORT.PDF', 100, ''))).toEqual({ ok: true });
    expect(validatePdfFile(pdf('notes.txt', 100, 'text/plain')).ok).toBe(false);
    expect(validatePdfFile(pdf('empty.pdf', 0)).ok).toBe(false);
    const large = validatePdfFile(pdf('big.pdf', LARGE_PDF_BYTES + 1));
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
    expect(validatePdfFile(pdf('huge.pdf', 51 * 1024 * 1024)).ok).toBe(false);
  });

  it('validates protect and unlock passwords', () => {
    expect(validateProtectPassword('', '').ok).toBe(false);
    expect(validateProtectPassword('secret', 'other').ok).toBe(false);
    expect(validateProtectPassword('abc', 'abc')).toMatchObject({ ok: true });
    const short = validateProtectPassword('abc', 'abc');
    if (short.ok) expect(short.warning).toContain('Short');
    expect(validateProtectPassword('long-enough', 'long-enough')).toEqual({ ok: true });
    expect(validateProtectPassword('line\nbreak', 'line\nbreak').ok).toBe(false);
    expect(validateProtectPassword('secret', 'secret', 'bad\nowner').ok).toBe(false);
    expect(validateUnlockPassword('')).toMatchObject({ ok: false });
    expect(validateUnlockPassword('known-password')).toEqual({ ok: true });
    expect(validateUnlockPassword('bad\0value').ok).toBe(false);
  });

  it('recognises a PDF header within the first 1024 bytes', () => {
    expect(hasPdfHeader(ascii('%PDF-1.7\n'))).toBe(true);
    expect(hasPdfHeader(new Uint8Array([...new Array(100).fill(0x20), ...ascii('%PDF-1.4')]))).toBe(true);
    expect(hasPdfHeader(new Uint8Array([...new Array(1024).fill(0x20), ...ascii('%PDF-1.4')]))).toBe(false);
    expect(hasPdfHeader(ascii('not a pdf'))).toBe(false);
    expect(hasPdfHeader(new Uint8Array())).toBe(false);
  });

  it('names protected and unlocked copies safely', () => {
    expect(outputPdfName('report.pdf', 'protect')).toBe('protected-report.pdf');
    expect(outputPdfName('notes.PDF', 'unlock')).toBe('unlocked-notes.pdf');
    expect(outputPdfName('folder/My Report.pdf', 'protect')).toBe('protected-My Report.pdf');
    expect(outputPdfName('photo', 'unlock')).toBe('unlocked-photo.pdf');
    expect(outputPdfName('...pdf', 'protect')).toBe('protected-document.pdf');
  });

  it('maps qpdf-run failures to clear messages', () => {
    expect(qpdfErrorMessage('unlock', { code: 'QPDF_INIT_FAILED', message: 'Web Worker is unavailable' })).toContain(
      'start the PDF engine',
    );
    expect(qpdfErrorMessage('protect', { code: 'QPDF_TIMEOUT' })).toContain('timed out');
    expect(
      qpdfErrorMessage('unlock', { code: 'QPDF_EXEC_FAILED', stderr: ['qpdf: input.pdf: invalid password'] }),
    ).toContain('Incorrect password');
    expect(
      qpdfErrorMessage('protect', { code: 'QPDF_EXEC_FAILED', stderr: ['qpdf: input.pdf: invalid password'] }),
    ).toContain('already password-protected');
    expect(
      qpdfErrorMessage('unlock', { code: 'QPDF_EXEC_FAILED', stderr: ["qpdf: input.pdf: can't find PDF header"] }),
    ).toContain('damaged or not a real PDF');
    expect(qpdfErrorMessage('protect', { code: 'QPDF_OUTPUT_MISSING' })).toContain('did not produce an output file');
    expect(qpdfErrorMessage('unlock', new Error('boom'))).toContain('Could not unlock');
    expect(qpdfErrorMessage('protect', new Error('boom'))).toContain('Could not protect');
  });
});
