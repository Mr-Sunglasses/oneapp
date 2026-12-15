import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  cleanupExpired,
  createFileDrop,
  createPaste,
  createShortLink,
  deleteFileDrop,
  deletePaste,
  deleteShortLink,
  fileDropFilePath,
  fileDropTotalBytes,
  readFileDrop,
  readFileDropContent,
  readPaste,
  readShortLink,
  resolveShortLink,
  resetServerStorageForTests,
  ShortCodeTakenError,
} from '@/lib/server/server-storage';

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'oneapp-storage-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  resetServerStorageForTests();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('server storage pastes', () => {
  it('creates, reads and deletes pastes', () => {
    const dir = tempDir();
    const createdAt = 1_000;
    const created = createPaste(dir, {
      id: '123e4567-e89b-42d3-a456-426614174000',
      ciphertext: 'iv.cipher',
      createdAt,
      expiresAt: createdAt + 5000,
    });
    expect(created).toEqual({
      id: '123e4567-e89b-42d3-a456-426614174000',
      ciphertext: 'iv.cipher',
      createdAt,
      expiresAt: 6000,
    });
    expect(readPaste(dir, created.id, 2000)).toEqual(created);
    expect(readPaste(dir, 'missing', 2000)).toBeNull();

    expect(deletePaste(dir, created.id)).toBe(true);
    expect(deletePaste(dir, created.id)).toBe(false);
    expect(readPaste(dir, created.id, 2000)).toBeNull();
  });

  it('expires pastes on read and during cleanup', () => {
    const dir = tempDir();
    createPaste(dir, { id: 'expired-read', ciphertext: 'x.y', createdAt: 1000, expiresAt: 2000 });
    expect(readPaste(dir, 'expired-read', 1999)).not.toBeNull();
    expect(readPaste(dir, 'expired-read', 2000)).toBeNull();

    createPaste(dir, { id: 'expired-sweep', ciphertext: 'x.y', createdAt: 1000, expiresAt: 2000 });
    const counts = cleanupExpired(dir, 2000);
    expect(counts.pastes).toBe(1);
    expect(readPaste(dir, 'expired-sweep', 1999)).toBeNull();
    expect(cleanupExpired(dir, 2000)).toEqual({ pastes: 0, shortLinks: 0, fileDrops: 0 });
  });
});

describe('server storage short links', () => {
  it('creates unique codes, reads them and increments hits on resolve', () => {
    const dir = tempDir();
    const base = Date.now();
    const created = createShortLink(dir, {
      code: 'Ab12Cd3',
      target: 'https://example.com/a',
      createdAt: base,
      expiresAt: base + 5000,
    });
    expect(created).toEqual({
      code: 'Ab12Cd3',
      target: 'https://example.com/a',
      createdAt: base,
      expiresAt: base + 5000,
      hits: 0,
    });
    expect(readShortLink(dir, 'Ab12Cd3', base + 1000)?.hits).toBe(0);

    const resolved = resolveShortLink(dir, 'Ab12Cd3', base + 1000);
    expect(resolved?.hits).toBe(1);
    expect(resolveShortLink(dir, 'Ab12Cd3', base + 1000)?.hits).toBe(2);
    expect(readShortLink(dir, 'Ab12Cd3', base + 1000)?.hits).toBe(2);
    expect(readShortLink(dir, 'missing', base + 1000)).toBeNull();

    expect(() =>
      createShortLink(dir, { code: 'Ab12Cd3', target: 'https://example.com/b', expiresAt: base + 9000 }),
    ).toThrow(ShortCodeTakenError);
  });

  it('ignores and deletes expired short links', () => {
    const dir = tempDir();
    createShortLink(dir, { code: 'Old1234', target: 'https://example.com/', createdAt: 1000, expiresAt: 2000 });
    expect(resolveShortLink(dir, 'Old1234', 2000)).toBeNull();
    expect(readShortLink(dir, 'Old1234', 1500)).toBeNull();

    createShortLink(dir, { code: 'Old5678', target: 'https://example.com/', createdAt: 1000, expiresAt: 2000 });
    expect(cleanupExpired(dir, 2000).shortLinks).toBe(1);
    expect(deleteShortLink(dir, 'Old5678')).toBe(false);
    createShortLink(dir, { code: 'New1234', target: 'https://example.com/', createdAt: 1000, expiresAt: 9000 });
    expect(deleteShortLink(dir, 'New1234')).toBe(true);
  });
});

describe('server storage file drops', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';

  it('stores file bytes on disk and lets callers read and delete them', () => {
    const dir = tempDir();
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    const meta = createFileDrop(dir, {
      id,
      filename: 'photo.png',
      mime: 'image/png',
      size: bytes.byteLength,
      bytes,
      createdAt: 1000,
      expiresAt: 5000,
    });
    expect(meta).toEqual({
      id,
      filename: 'photo.png',
      mime: 'image/png',
      size: 5,
      createdAt: 1000,
      expiresAt: 5000,
    });
    const path = fileDropFilePath(dir, id);
    expect(existsSync(path)).toBe(true);
    expect([...readFileSync(path)]).toEqual([1, 2, 3, 4, 5]);

    expect(readFileDrop(dir, id, 2000)).toEqual(meta);
    const content = readFileDropContent(dir, id, 2000);
    expect(content?.meta).toEqual(meta);
    expect([...(content?.data ?? [])]).toEqual([1, 2, 3, 4, 5]);

    expect(deleteFileDrop(dir, id)).toBe(true);
    expect(existsSync(path)).toBe(false);
    expect(deleteFileDrop(dir, id)).toBe(false);
    expect(readFileDrop(dir, id, 2000)).toBeNull();
  });

  it('expires file drops and removes their files during cleanup', () => {
    const dir = tempDir();
    createFileDrop(dir, {
      id,
      filename: 'old.txt',
      mime: 'text/plain',
      size: 2,
      bytes: new Uint8Array([65, 66]),
      createdAt: 1000,
      expiresAt: 2000,
    });
    const path = fileDropFilePath(dir, id);
    expect(existsSync(path)).toBe(true);
    expect(readFileDrop(dir, id, 2000)).toBeNull();
    expect(existsSync(path)).toBe(false);

    const secondId = '123e4567-e89b-42d3-a456-426614174001';
    createFileDrop(dir, {
      id: secondId,
      filename: 'sweep.txt',
      mime: 'text/plain',
      size: 2,
      bytes: new Uint8Array([65, 66]),
      createdAt: 1000,
      expiresAt: 2000,
    });
    const secondPath = fileDropFilePath(dir, secondId);
    const counts = cleanupExpired(dir, 2000);
    expect(counts.fileDrops).toBe(1);
    expect(existsSync(secondPath)).toBe(false);
    expect(readFileDrop(dir, secondId, 1500)).toBeNull();
  });

  it('sums only unexpired file drops after cleanup', () => {
    const dir = tempDir();
    expect(fileDropTotalBytes(dir, 1000)).toBe(0);
    createFileDrop(dir, {
      id,
      filename: 'a.bin',
      mime: 'application/octet-stream',
      size: 100,
      bytes: new Uint8Array(100),
      createdAt: 1000,
      expiresAt: 5000,
    });
    const secondId = '123e4567-e89b-42d3-a456-426614174003';
    createFileDrop(dir, {
      id: secondId,
      filename: 'b.bin',
      mime: 'application/octet-stream',
      size: 40,
      bytes: new Uint8Array(40),
      createdAt: 1000,
      expiresAt: 2000,
    });
    expect(fileDropTotalBytes(dir, 1500)).toBe(140);
    expect(fileDropTotalBytes(dir, 2000)).toBe(100);
    expect(existsSync(fileDropFilePath(dir, secondId))).toBe(false);
    expect(fileDropTotalBytes(dir, 5000)).toBe(0);
  });

  it('rejects unsafe file drop ids and duplicate drop ids', () => {
    const dir = tempDir();
    expect(() => fileDropFilePath(dir, '../escape')).toThrow();
    expect(() => fileDropFilePath(dir, 'a/b')).toThrow();
    const input = {
      id,
      filename: 'a.txt',
      mime: 'text/plain',
      size: 1,
      bytes: new Uint8Array([1]),
      createdAt: 1000,
      expiresAt: 5000,
    };
    createFileDrop(dir, input);
    expect(() => createFileDrop(dir, input)).toThrow();
  });
});

describe('server storage isolation and cleanup', () => {
  it('keeps databases isolated per data directory and creates nested dirs', () => {
    const root = tempDir();
    const first = join(root, 'first', 'data');
    const second = join(root, 'second');
    createPaste(first, { id: 'same-id', ciphertext: 'one.two', createdAt: 1000, expiresAt: 5000 });
    createPaste(second, { id: 'same-id', ciphertext: 'three.four', createdAt: 1000, expiresAt: 5000 });
    expect(readPaste(first, 'same-id', 2000)?.ciphertext).toBe('one.two');
    expect(readPaste(second, 'same-id', 2000)?.ciphertext).toBe('three.four');
    expect(existsSync(join(first, 'oneapp.sqlite'))).toBe(true);

    deletePaste(first, 'same-id');
    expect(readPaste(second, 'same-id', 2000)?.ciphertext).toBe('three.four');
  });

  it('reports combined cleanup counts across expired records', () => {
    const dir = tempDir();
    createPaste(dir, { id: 'p', ciphertext: 'a.b', createdAt: 1000, expiresAt: 1500 });
    createShortLink(dir, { code: 'Code123', target: 'https://example.com', createdAt: 1000, expiresAt: 1500 });
    createFileDrop(dir, {
      id: '123e4567-e89b-42d3-a456-426614174002',
      filename: 'x.bin',
      mime: 'application/octet-stream',
      size: 1,
      bytes: new Uint8Array([1]),
      createdAt: 1000,
      expiresAt: 1500,
    });
    expect(cleanupExpired(dir, 1500)).toEqual({ pastes: 1, shortLinks: 1, fileDrops: 1 });
    expect(cleanupExpired(dir, 1500)).toEqual({ pastes: 0, shortLinks: 0, fileDrops: 0 });
  });
});
