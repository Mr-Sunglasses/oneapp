import { describe, expect, it } from 'vitest';
import {
  CODE_LANGUAGE_INFO,
  CODE_LANGUAGE_LIST,
  CODE_LANGUAGES,
  DEFAULT_CODE_FORMAT_OPTIONS,
  describePrettierError,
  isCodeLanguage,
  isPrintWidth,
  LARGE_CODE_BYTES,
  MAX_CODE_BYTES,
  normalizePrintWidth,
  normalizeTabWidth,
  outputFilename,
  PRETTIER_PLUGIN_IDS,
  validateCodeInput,
  utf8ByteLength,
} from './logic';

describe('code-formatter logic', () => {
  it('lists languages with parser/plugin mappings and download metadata', () => {
    expect(CODE_LANGUAGES).toEqual(['javascript', 'typescript', 'json', 'css', 'html', 'markdown']);
    expect(CODE_LANGUAGE_LIST.map((item) => item.id)).toEqual([...CODE_LANGUAGES]);
    expect(isCodeLanguage('typescript')).toBe(true);
    expect(isCodeLanguage('rust')).toBe(false);

    expect(CODE_LANGUAGE_INFO.javascript).toMatchObject({ parser: 'babel', plugins: ['babel', 'estree'], extension: 'js' });
    expect(CODE_LANGUAGE_INFO.typescript).toMatchObject({ parser: 'typescript', plugins: ['typescript', 'estree'], extension: 'ts' });
    expect(CODE_LANGUAGE_INFO.json).toMatchObject({ parser: 'json', plugins: ['babel', 'estree'], extension: 'json' });
    expect(CODE_LANGUAGE_INFO.css).toMatchObject({ parser: 'css', plugins: ['postcss'], extension: 'css' });
    expect(CODE_LANGUAGE_INFO.html).toMatchObject({ parser: 'html', plugins: expect.arrayContaining(['html']), extension: 'html' });
    expect(CODE_LANGUAGE_INFO.markdown).toMatchObject({ parser: 'markdown', plugins: expect.arrayContaining(['markdown']), extension: 'md' });

    for (const language of CODE_LANGUAGES) {
      const info = CODE_LANGUAGE_INFO[language];
      expect(info.label.length).toBeGreaterThan(2);
      expect(info.plugins.length).toBeGreaterThan(0);
      expect(info.plugins.every((id) => PRETTIER_PLUGIN_IDS.includes(id))).toBe(true);
      expect(info.mime.length).toBeGreaterThan(3);
      expect(info.sample.trim().length).toBeGreaterThan(5);
    }
  });

  it('builds output filenames per language', () => {
    expect(outputFilename('javascript')).toBe('formatted.js');
    expect(outputFilename('typescript')).toBe('formatted.ts');
    expect(outputFilename('json')).toBe('formatted.json');
    expect(outputFilename('css')).toBe('formatted.css');
    expect(outputFilename('html')).toBe('formatted.html');
    expect(outputFilename('markdown')).toBe('formatted.md');
  });

  it('normalises option values', () => {
    expect(DEFAULT_CODE_FORMAT_OPTIONS).toEqual({ tabWidth: 2, printWidth: 80 });
    expect(normalizeTabWidth(4)).toBe(4);
    expect(normalizeTabWidth(3)).toBe(2);
    expect(normalizeTabWidth(Number.NaN)).toBe(2);
    expect(normalizePrintWidth(120)).toBe(120);
    expect(normalizePrintWidth(100)).toBe(100);
    expect(normalizePrintWidth(60)).toBe(80);
    expect(isPrintWidth(80)).toBe(true);
    expect(isPrintWidth(90)).toBe(false);
  });

  it('validates empty, normal, large and oversized input', () => {
    expect(validateCodeInput('   \n')).toEqual({ ok: false, error: 'Paste or type some code first.' });

    const normal = validateCodeInput('const x = 1;');
    expect(normal.ok).toBe(true);
    if (normal.ok) {
      expect(normal.bytes).toBe(12);
      expect(normal.warning).toBeUndefined();
    }

    const large = validateCodeInput('a'.repeat(LARGE_CODE_BYTES + 1));
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large file');

    const oversized = validateCodeInput('a'.repeat(MAX_CODE_BYTES + 1));
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) expect(oversized.error).toContain('500 KB limit');
  });

  it('counts UTF-8 bytes rather than UTF-16 code units', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('🙂')).toBe(4);
  });

  it('describes prettier errors with a bounded, readable message', () => {
    expect(describePrettierError(new Error('Unexpected token (1:7)\n> 1 | const ='))).toBe('Unexpected token (1:7)\n> 1 | const =');
    expect(describePrettierError(new Error('SyntaxError: bad syntax'))).toBe('bad syntax');
    expect(describePrettierError('plain string')).toBe('plain string');
    expect(describePrettierError(undefined)).toBe('Could not format this code. Check the syntax and try again.');
    expect(describePrettierError(new Error('x'.repeat(5000)))).toHaveLength(1500);
  });
});
