import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { formatBytes } from '@/lib/utils';
import {
  addZipItems,
  baseName,
  createExtractGuard,
  createZipArchive,
  DEFAULT_ARCHIVE_NAME,
  extractZipArchive,
  guessFileKind,
  guessMimeType,
  LARGE_ZIP_BYTES,
  MAX_ZIP_FILES,
  moveZipItem,
  removeZipItem,
  sanitizeExtractedPath,
  sanitizeZipEntryName,
  totalZipBytes,
  uniqueZipEntryName,
  validateZipArchive,
  validateZipInputFile,
  type ZipItem,
} from './logic';

const enc = (text: string) => new TextEncoder().encode(text);
const dec = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const input = (name: string, size = 100, type = '') => ({ id: name, file: { name, type, size } });

describe('zip-tool logic', () => {
  it('creates a ZIP archive and round-trips through fflate', () => {
    const entries = [
      { name: 'notes.txt', data: enc('hello zip') },
      { name: 'folder/photo.bin', data: new Uint8Array([1, 2, 3, 4]) },
    ];
    const built = createZipArchive(entries, 6);
    expect(built.entries).toEqual([
      { name: 'notes.txt', size: 9 },
      { name: 'photo.bin', size: 4 },
    ]);
    const unzipped = unzipSync(built.bytes);
    expect(Object.keys(unzipped).sort()).toEqual(['notes.txt', 'photo.bin']);
    expect(dec(unzipped['notes.txt']!)).toBe('hello zip');
    expect(Array.from(unzipped['photo.bin']!)).toEqual([1, 2, 3, 4]);
  });

  it('supports stored (level 0) archives', () => {
    const built = createZipArchive([{ name: 'a.txt', data: enc('stored') }], 0);
    expect(dec(unzipSync(built.bytes)['a.txt']!)).toBe('stored');
    expect(built.bytes.byteLength).toBeGreaterThan(0);
  });

  it('deduplicates entry names when two files share a name', () => {
    const used = new Set<string>();
    expect(uniqueZipEntryName('report.txt', used)).toBe('report.txt');
    expect(uniqueZipEntryName('report.txt', used)).toBe('report (2).txt');
    expect(uniqueZipEntryName('REPORT.TXT', used)).toBe('REPORT (3).TXT');
    expect(uniqueZipEntryName('noext', used)).toBe('noext');
    expect(uniqueZipEntryName('noext', used)).toBe('noext (2)');

    const built = createZipArchive([
      { name: 'same.txt', data: enc('one') },
      { name: 'same.txt', data: enc('two') },
    ]);
    expect(built.entries.map((entry) => entry.name)).toEqual(['same.txt', 'same (2).txt']);
    const unzipped = unzipSync(built.bytes);
    expect(dec(unzipped['same.txt']!)).toBe('one');
    expect(dec(unzipped['same (2).txt']!)).toBe('two');
  });

  it('sanitises entry names and paths for display', () => {
    expect(sanitizeZipEntryName('folder/sub/photo.png')).toBe('photo.png');
    expect(sanitizeZipEntryName('C:\\Users\\me\\doc.pdf')).toBe('doc.pdf');
    expect(sanitizeZipEntryName('/leading/slash.txt')).toBe('slash.txt');
    expect(sanitizeZipEntryName('bad\u0000name.txt')).toBe('badname.txt');
    expect(sanitizeZipEntryName('..')).toBe('file');
    expect(sanitizeZipEntryName('')).toBe('file');

    expect(sanitizeExtractedPath('/etc/passwd')).toBe('etc/passwd');
    expect(sanitizeExtractedPath('../../secret.txt')).toBe('secret.txt');
    expect(sanitizeExtractedPath('a/b/../c.txt')).toBe('a/c.txt');
    expect(sanitizeExtractedPath('a//b/./c.txt')).toBe('a/b/c.txt');
    expect(sanitizeExtractedPath('folder\\sub\\file.txt')).toBe('folder/sub/file.txt');
    expect(sanitizeExtractedPath('../..')).toBe('file');
    expect(baseName('folder/sub/file.txt')).toBe('file.txt');
    expect(baseName('plain.txt')).toBe('plain.txt');
  });

  it('validates input files and enforces create caps', () => {
    expect(validateZipInputFile({ name: 'a.txt', type: 'text/plain', size: 10 })).toEqual({ ok: true });
    expect(validateZipInputFile({ name: 'empty.txt', type: '', size: 0 })).toEqual({ ok: true });
    const large = validateZipInputFile({ name: 'big.bin', type: '', size: LARGE_ZIP_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
    expect(validateZipInputFile({ name: 'huge.bin', type: '', size: 101 * 1024 * 1024 }).ok).toBe(false);

    const first = input('a.txt');
    const added = addZipItems([], [first, { id: 'duplicate-id', file: first.file }, input('b.txt', 200)]);
    expect(added.items.map((item) => item.name)).toEqual(['a.txt', 'b.txt']);
    expect(added.warnings.some((warning) => warning.includes('already in the list'))).toBe(true);
    expect(totalZipBytes(added.items)).toBe(300);

    const tooMany = addZipItems([], Array.from({ length: MAX_ZIP_FILES + 2 }, (_, i) => input(`f${i}.txt`)));
    expect(tooMany.items).toHaveLength(MAX_ZIP_FILES);
    expect(tooMany.errors[0]).toContain('up to 100');

    const tooLarge = addZipItems([], [input('a.bin', 60 * 1024 * 1024), input('b.bin', 60 * 1024 * 1024)]);
    expect(tooLarge.items).toHaveLength(1);
    expect(tooLarge.errors[0]).toContain('100 MB');
  });

  it('keeps distinct files with the same name and size, and skips only re-selected File objects', () => {
    const first = { name: 'report.pdf', type: 'application/pdf', size: 4, lastModified: 1000 };
    const second = { name: 'report.pdf', type: 'application/pdf', size: 4, lastModified: 1000 };
    const both = addZipItems([], [
      { id: '1', file: first },
      { id: '2', file: second },
    ]);
    expect(both.items.map((item) => item.id)).toEqual(['1', '2']);
    expect(both.warnings).toEqual([]);

    // Re-selecting the exact same File object is still skipped, with a notice.
    const reselected = addZipItems(both.items, [{ id: '3', file: first }]);
    expect(reselected.items.map((item) => item.id)).toEqual(['1', '2']);
    expect(reselected.warnings[0]).toContain('already in the list');

    // Both files make it into the archive under unique entry names.
    const built = createZipArchive([
      { name: first.name, data: enc('one!') },
      { name: second.name, data: enc('two!') },
    ]);
    expect(built.entries.map((entry) => entry.name)).toEqual(['report.pdf', 'report (2).pdf']);
    const unzipped = unzipSync(built.bytes);
    expect(dec(unzipped['report.pdf']!)).toBe('one!');
    expect(dec(unzipped['report (2).pdf']!)).toBe('two!');
  });

  it('uses name+size+lastModified only when file identity is unavailable', () => {
    const existing: ZipItem[] = [
      { id: '1', name: 'a.txt', size: 10, type: 'text/plain', lastModified: 500 },
    ];
    const byMetadata = addZipItems(existing, [
      { id: '2', file: { name: 'a.txt', type: 'text/plain', size: 10, lastModified: 500 } },
    ]);
    expect(byMetadata.items).toHaveLength(1);
    expect(byMetadata.warnings[0]).toContain('already in the list');

    // Without lastModified, matching name+size alone must never drop a file.
    const noMetadata = addZipItems(
      [{ id: '1', name: 'a.txt', size: 10, type: 'text/plain' }],
      [{ id: '2', file: { name: 'a.txt', type: 'text/plain', size: 10 } }],
    );
    expect(noMetadata.items).toHaveLength(2);
  });

  it('moves and removes selected files', () => {
    const items: ZipItem[] = [
      { id: '1', name: 'one.txt', size: 10, type: 'text/plain' },
      { id: '2', name: 'two.txt', size: 20, type: 'text/plain' },
      { id: '3', name: 'three.txt', size: 30, type: 'text/plain' },
    ];
    expect(moveZipItem(items, '1', 1).map((item) => item.id)).toEqual(['2', '1', '3']);
    expect(moveZipItem(items, '3', 1).map((item) => item.id)).toEqual(['1', '2', '3']);
    expect(moveZipItem(items, '1', -1)).toBe(items);
    expect(removeZipItem(items, '2').map((item) => item.id)).toEqual(['1', '3']);
    expect(removeZipItem(items, 'missing')).toHaveLength(3);
  });

  it('validates ZIP archives before extraction', () => {
    expect(validateZipArchive({ name: 'a.zip', type: 'application/zip', size: 100 })).toEqual({ ok: true });
    expect(validateZipArchive({ name: 'a.ZIP', type: '', size: 100 })).toEqual({ ok: true });
    expect(validateZipArchive({ name: 'a.txt', type: 'text/plain', size: 100 }).ok).toBe(false);
    expect(validateZipArchive({ name: 'a.zip', type: 'application/zip', size: 0 }).ok).toBe(false);
    const large = validateZipArchive({ name: 'big.zip', type: 'application/zip', size: LARGE_ZIP_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large');
    expect(validateZipArchive({ name: 'huge.zip', type: 'application/zip', size: 101 * 1024 * 1024 }).ok).toBe(false);
  });

  it('extracts archives and sanitises traversal names for display', () => {
    // Build a hostile archive directly: createZipArchive always strips paths from names it writes.
    const hostile = zipSync({
      '../escape.txt': enc('safe display'),
      '/abs/path.txt': enc('absolute'),
      'folder/keep.txt': enc('nested'),
    });
    const result = extractZipArchive(hostile);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.files.map((file) => file.path)).toEqual(['escape.txt', 'abs/path.txt', 'folder/keep.txt']);
    expect(result.files.map((file) => file.name)).toEqual(['escape.txt', 'path.txt', 'keep.txt']);
    expect(dec(result.files[0]!.data)).toBe('safe display');
    expect(result.totalBytes).toBe(12 + 8 + 6);
  });

  it('handles an empty ZIP archive', () => {
    const empty = createZipArchive([]);
    const emptyResult = extractZipArchive(empty.bytes);
    expect(emptyResult).toEqual({ ok: true, files: [], totalBytes: 0, directories: 0 });
  });

  it('reports corrupt or non-ZIP input clearly', () => {
    expect(extractZipArchive(enc('definitely not a zip'))).toEqual({
      ok: false,
      error: 'Not a valid ZIP archive. It may be damaged or use an unsupported compression method.',
    });
    expect(extractZipArchive(new Uint8Array())).toEqual({ ok: false, error: 'The ZIP file is empty.' });
  });

  it('enforces extraction entry, single-file and total limits via the guard', () => {
    const built = createZipArchive([
      { name: 'a.txt', data: enc('12345') },
      { name: 'b.txt', data: enc('67890') },
      { name: 'c.txt', data: enc('abcde') },
    ]);

    const tooMany = extractZipArchive(built.bytes, { maxEntries: 2, maxEntryBytes: 100, maxTotalBytes: 100 });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.error).toContain('more than 2 files');

    const tooBig = extractZipArchive(built.bytes, { maxEntries: 10, maxEntryBytes: 4, maxTotalBytes: 100 });
    expect(tooBig.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.error).toContain('larger than the 4 B limit');

    const tooMuch = extractZipArchive(built.bytes, { maxEntries: 10, maxEntryBytes: 100, maxTotalBytes: 12 });
    expect(tooMuch.ok).toBe(false);
    if (!tooMuch.ok) expect(tooMuch.error).toContain('combined limit');

    const guard = createExtractGuard({ maxEntries: 1, maxEntryBytes: 10, maxTotalBytes: 10 });
    expect(guard.filter({ name: 'dir/', originalSize: 0 })).toBe(false);
    expect(guard.filter({ name: 'a.txt', originalSize: 5 })).toBe(true);
    expect(guard.filter({ name: 'b.txt', originalSize: 5 })).toBe(false);
    expect(guard.state()).toMatchObject({ directories: 1, entries: 2, error: expect.stringContaining('more than 1') });
  });

  it('guesses MIME types and file kinds from extensions', () => {
    expect(guessMimeType('notes.txt')).toBe('text/plain');
    expect(guessMimeType('photo.JPG')).toBe('image/jpeg');
    expect(guessMimeType('archive.tar.gz')).toBe('application/gzip');
    expect(guessMimeType('noextension')).toBe('application/octet-stream');
    expect(guessMimeType('.hidden')).toBe('application/octet-stream');
    expect(guessFileKind('photo.png')).toBe('image');
    expect(guessFileKind('song.mp3')).toBe('audio');
    expect(guessFileKind('clip.mp4')).toBe('video');
    expect(guessFileKind('doc.pdf')).toBe('pdf');
    expect(guessFileKind('bundle.zip')).toBe('archive');
    expect(guessFileKind('readme.md')).toBe('text');
    expect(guessFileKind('data.json')).toBe('text');
    expect(guessFileKind('mystery.bin')).toBe('other');
  });

  it('formats sizes and provides a default archive name', () => {
    expect(DEFAULT_ARCHIVE_NAME).toBe('archive.zip');
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
  });
});
