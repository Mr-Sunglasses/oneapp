import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ServerToolContext } from '../_server';
import serverModule, {
  createPasteSchema,
  pasteBodyLimitBytes,
  readPasteSchema,
  type CreatePasteResult,
  type ReadPasteResult,
} from './server';
import { checkPastePayloadSize } from './logic';
import { createPaste, resetServerStorageForTests } from '@/lib/server/server-storage';

const tempDirs: string[] = [];

function tempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'oneapp-paste-'));
  tempDirs.push(dir);
  return dir;
}

function config(dataDir: string, pasteMaxBytes = 256 * 1024): ServerToolContext {
  return { config: { dataDir, pasteMaxBytes }, ip: 'unknown' } as unknown as ServerToolContext;
}

afterEach(() => {
  resetServerStorageForTests();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('encrypted pastebin server handler', () => {
  it('validates create and read schemas', () => {
    expect(createPasteSchema.safeParse({ payload: 'abc.def', expiresInHours: 24 }).success).toBe(true);
    expect(createPasteSchema.safeParse({ payload: 'abc.def', expiresInHours: 1 }).success).toBe(true);
    expect(createPasteSchema.safeParse({ payload: 'abc.def', expiresInHours: 168 }).success).toBe(true);
    expect(createPasteSchema.safeParse({ payload: 'abc.def', expiresInHours: 2 }).success).toBe(false);
    expect(createPasteSchema.safeParse({ payload: '', expiresInHours: 24 }).success).toBe(false);
    expect(readPasteSchema.safeParse({ id: '123' }).success).toBe(true);
    expect(readPasteSchema.safeParse({ id: '' }).success).toBe(false);
  });

  it('stores opaque ciphertext and reads it back before expiry', async () => {
    const dataDir = tempDataDir();
    const createResult = (await serverModule.create.handler(
      { payload: 'ivpart.cipherpart', expiresInHours: 24 },
      config(dataDir),
    )) as CreatePasteResult;
    expect(createResult.ok).toBe(true);
    if (!createResult.ok) return;
    expect(createResult.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(createResult.expiresAt).toBeGreaterThan(Date.now());

    const readResult = (await serverModule.read.handler({ id: createResult.id }, config(dataDir))) as ReadPasteResult;
    expect(readResult.ok).toBe(true);
    if (!readResult.ok) return;
    expect(readResult.payload).toBe('ivpart.cipherpart');
    expect(readResult.expiresAt).toBe(createResult.expiresAt);
    expect(readResult.createdAt).toBeLessThanOrEqual(Date.now());
  });

  it('returns the safe not-found response for unknown, invalid and expired ids', async () => {
    const dataDir = tempDataDir();
    const unknown = (await serverModule.read.handler(
      { id: '123e4567-e89b-42d3-a456-426614174000' },
      config(dataDir),
    )) as ReadPasteResult;
    expect(unknown).toEqual({ ok: false, error: 'This paste does not exist or has expired.' });

    const invalid = (await serverModule.read.handler({ id: 'not-a-uuid' }, config(dataDir))) as ReadPasteResult;
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.error).toContain('does not exist or has expired');

    createPaste(dataDir, {
      id: '123e4567-e89b-42d3-a456-426614174001',
      ciphertext: 'old.payload',
      createdAt: Date.now() - 2000,
      expiresAt: Date.now() - 1000,
    });
    const expired = (await serverModule.read.handler(
      { id: '123e4567-e89b-42d3-a456-426614174001' },
      config(dataDir),
    )) as ReadPasteResult;
    expect(expired.ok).toBe(false);
  });

  it('rejects payloads over the configured limit and handles storage failures', async () => {
    const dataDir = tempDataDir();
    const tooLarge = (await serverModule.create.handler(
      { payload: 'x'.repeat(200), expiresInHours: 1 },
      config(dataDir, 100),
    )) as CreatePasteResult;
    expect(tooLarge.ok).toBe(false);
    const clientError = checkPastePayloadSize('x'.repeat(200), 100);
    expect(clientError.ok).toBe(false);
    if (!tooLarge.ok && !clientError.ok) expect(tooLarge.error).toBe(clientError.error);

    const atLimit = (await serverModule.create.handler(
      { payload: 'x'.repeat(100), expiresInHours: 1 },
      config(dataDir, 100),
    )) as CreatePasteResult;
    expect(atLimit.ok).toBe(true);

    const blockingFile = join(tempDataDir(), 'not-a-directory');
    writeFileSync(blockingFile, 'x');
    const failed = (await serverModule.create.handler(
      { payload: 'abc.def', expiresInHours: 1 },
      config(blockingFile),
    )) as CreatePasteResult;
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.error).toContain('unavailable');
  });

  it('caps create request bodies to cover the maximum configurable paste size', () => {
    expect(serverModule.create.maxBodyBytes).toBe(pasteBodyLimitBytes);
    expect(pasteBodyLimitBytes).toBe(14 * 1024 * 1024);
    expect(pasteBodyLimitBytes).toBeGreaterThanOrEqual((10 * 1024 * 1024 * 4) / 3);
  });
});
