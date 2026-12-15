import { describe, expect, it } from 'vitest';
import { formatBytes } from '@/lib/utils';
import {
  asciiChar,
  detectFileType,
  formatHexDump,
  formatHexRowsText,
  formatHexText,
  formatOffset,
  formatPlainHex,
  HEX_PREVIEW_BYTES,
  hexByte,
  isPrintableAscii,
  looksLikeText,
  MAX_FILE_BYTES,
  previewLength,
  summarizeFileType,
  validateHexFile,
} from './logic';

const enc = (text: string) => new TextEncoder().encode(text);
const pngSignature = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

describe('file-type-hex logic', () => {
  it('formats hex bytes, offsets and ASCII mapping', () => {
    expect(hexByte(0)).toBe('00');
    expect(hexByte(0xab)).toBe('AB');
    expect(hexByte(0x1ff)).toBe('FF');
    expect(formatOffset(0)).toBe('00000000');
    expect(formatOffset(16)).toBe('00000010');
    expect(formatOffset(0x1234)).toBe('00001234');
    expect(isPrintableAscii(0x20)).toBe(true);
    expect(isPrintableAscii(0x7e)).toBe(true);
    expect(isPrintableAscii(0x1f)).toBe(false);
    expect(isPrintableAscii(0x7f)).toBe(false);
    expect(asciiChar(0x41)).toBe('A');
    expect(asciiChar(0x20)).toBe(' ');
    expect(asciiChar(0x00)).toBe('.');
    expect(asciiChar(0x7f)).toBe('.');
    expect(asciiChar(0xc3)).toBe('.');
  });

  it('formats hex dump rows with offsets, 8+8 grouping and ASCII', () => {
    expect(formatHexDump(new Uint8Array())).toEqual([]);

    const bytes = new Uint8Array(20);
    for (let index = 0; index < 20; index += 1) bytes[index] = index;
    const rows = formatHexDump(bytes);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      offset: 0,
      offsetLabel: '00000000',
      hex: '00 01 02 03 04 05 06 07  08 09 0A 0B 0C 0D 0E 0F',
      ascii: '................',
    });
    expect(rows[1]).toEqual({
      offset: 16,
      offsetLabel: '00000010',
      hex: '10 11 12 13',
      ascii: '....',
    });

    const text = enc('Hello, PDF!');
    const textRows = formatHexDump(text);
    expect(textRows[0]!.offsetLabel).toBe('00000000');
    expect(textRows[0]!.hex).toBe('48 65 6C 6C 6F 2C 20 50  44 46 21');
    expect(textRows[0]!.ascii).toBe('Hello, PDF!');
  });

  it('formats copyable text dumps and plain hex', () => {
    const bytes = enc('ABC');
    expect(formatPlainHex(bytes)).toBe('414243');
    expect(formatPlainHex(new Uint8Array())).toBe('');
    const rows = formatHexDump(bytes);
    const line = formatHexRowsText(rows);
    expect(line).toBe(`00000000  ${'41 42 43'.padEnd(48)}  ABC`);
    expect(formatHexText(enc('0123456789ABCDEFGHIJ'))).toContain('00000010');
  });

  it('caps preview reading and validates file size', () => {
    expect(HEX_PREVIEW_BYTES).toBe(65536);
    expect(previewLength(0)).toBe(0);
    expect(previewLength(100)).toBe(100);
    expect(previewLength(HEX_PREVIEW_BYTES)).toBe(HEX_PREVIEW_BYTES);
    expect(previewLength(HEX_PREVIEW_BYTES + 500)).toBe(HEX_PREVIEW_BYTES);
    expect(previewLength(-10)).toBe(0);

    expect(validateHexFile({ name: 'small.bin', size: 10 })).toEqual({ ok: true, truncated: false });
    expect(validateHexFile({ name: 'empty.bin', size: 0 })).toEqual({ ok: true, truncated: false });
    expect(validateHexFile({ name: 'exact.bin', size: HEX_PREVIEW_BYTES })).toEqual({ ok: true, truncated: false });
    expect(validateHexFile({ name: 'big.bin', size: HEX_PREVIEW_BYTES + 1 })).toEqual({ ok: true, truncated: true });
    expect(validateHexFile({ name: 'huge.bin', size: MAX_FILE_BYTES + 1 }).ok).toBe(false);
  });

  it('detects real file types from magic bytes', async () => {
    await expect(detectFileType(pngSignature)).resolves.toEqual({ ext: 'png', mime: 'image/png' });
    await expect(detectFileType(enc('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n'))).resolves.toEqual({
      ext: 'pdf',
      mime: 'application/pdf',
    });
    await expect(detectFileType(enc('just some plain text'))).resolves.toBeNull();
    await expect(detectFileType(new Uint8Array())).resolves.toBeNull();
  });

  it('uses a UTF-8 text heuristic when no magic matches', () => {
    expect(looksLikeText(enc('Hello world\nThis is text.'))).toBe(true);
    expect(looksLikeText(enc('héllo — UTF-8 ✓'))).toBe(true);
    expect(looksLikeText(new Uint8Array())).toBe(false);
    expect(looksLikeText(enc('binary\0data'))).toBe(false);
    expect(looksLikeText(pngSignature)).toBe(false);
    expect(looksLikeText(new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08]))).toBe(false);
  });

  it('summarises empty, detected, text and unknown files', async () => {
    expect(summarizeFileType(new Uint8Array(), null)).toMatchObject({
      kind: 'empty',
      label: 'Empty file',
      ext: null,
      mime: null,
    });

    const png = await detectFileType(pngSignature);
    const magicSummary = summarizeFileType(pngSignature, png);
    expect(magicSummary).toMatchObject({
      kind: 'magic',
      label: 'Detected from magic bytes',
      ext: '.png',
      mime: 'image/png',
    });
    expect(magicSummary.note).toContain('signature');

    const textSummary = summarizeFileType(enc('plain words'), null);
    expect(textSummary).toMatchObject({ kind: 'text', label: 'Likely plain text', ext: null, mime: null });
    expect(textSummary.note).toContain('UTF-8');

    const unknownSummary = summarizeFileType(new Uint8Array([1, 2, 3, 0, 4]), null);
    expect(unknownSummary).toMatchObject({ kind: 'unknown', label: 'Unknown file type', ext: null, mime: null });
  });

  it('formats byte sizes for the UI', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(HEX_PREVIEW_BYTES)).toBe('64.0 KB');
  });
});
