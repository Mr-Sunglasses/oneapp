import 'server-only';
import { existsSync, mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { log } from '@/lib/server/log';

export type StoredPaste = {
  id: string;
  ciphertext: string;
  createdAt: number;
  expiresAt: number;
};

export type StoredShortLink = {
  code: string;
  target: string;
  createdAt: number;
  expiresAt: number;
  hits: number;
};

export type StoredFileDrop = {
  id: string;
  filename: string;
  mime: string;
  size: number;
  createdAt: number;
  expiresAt: number;
};

export type CleanupCounts = {
  pastes: number;
  shortLinks: number;
  fileDrops: number;
};

type StorageEntry = {
  db: DatabaseSync;
  dir: string;
};

type StorageGlobals = {
  entries: Map<string, StorageEntry>;
  sweepTimer: ReturnType<typeof setInterval> | null;
};

const globalStore = globalThis as typeof globalThis & {
  __oneappServerStorage?: StorageGlobals;
};

function state(): StorageGlobals {
  if (!globalStore.__oneappServerStorage) {
    globalStore.__oneappServerStorage = { entries: new Map(), sweepTimer: null };
  }
  return globalStore.__oneappServerStorage;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS pastes (
  id TEXT PRIMARY KEY,
  ciphertext TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS short_links (
  code TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS file_drops (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pastes_expires_at ON pastes(expires_at);
CREATE INDEX IF NOT EXISTS idx_short_links_expires_at ON short_links(expires_at);
CREATE INDEX IF NOT EXISTS idx_file_drops_expires_at ON file_drops(expires_at);
`;

const SWEEP_INTERVAL_MS = 60 * 60 * 1000;
const SAFE_FILE_ID_RE = /^[A-Za-z0-9-]+$/;

function normalizeDataDir(dataDir: string): string {
  const trimmed = (dataDir ?? '').trim();
  return resolve(/* turbopackIgnore: true */ trimmed || '/data');
}

function safeUnlink(path: string): void {
  try {
    unlinkSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      log('warn', 'storage file cleanup failed', {
        reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
      });
    }
  }
}

function fileDropsDirFor(normalizedDir: string): string {
  return join(normalizedDir, 'file-drops');
}

function fileDropPathFor(normalizedDir: string, id: string): string {
  if (!SAFE_FILE_ID_RE.test(id)) throw new Error('Invalid file drop id');
  return join(fileDropsDirFor(normalizedDir), id);
}

function changesFrom(result: unknown): number {
  if (!result || typeof result !== 'object' || !('changes' in result)) return 0;
  return Number((result as { changes?: number | bigint }).changes ?? 0);
}

function cleanupWithDb(db: DatabaseSync, normalizedDir: string, now: number): CleanupCounts {
  const expiredDrops = db
    .prepare('SELECT id FROM file_drops WHERE expires_at <= ?')
    .all(now) as Array<{ id: string }>;
  const fileDropResult = db.prepare('DELETE FROM file_drops WHERE expires_at <= ?').run(now);
  for (const row of expiredDrops) {
    safeUnlink(fileDropPathFor(normalizedDir, row.id));
  }
  const pasteResult = db.prepare('DELETE FROM pastes WHERE expires_at <= ?').run(now);
  const shortLinkResult = db.prepare('DELETE FROM short_links WHERE expires_at <= ?').run(now);
  return {
    pastes: changesFrom(pasteResult),
    shortLinks: changesFrom(shortLinkResult),
    fileDrops: changesFrom(fileDropResult),
  };
}

function sweepAll(now: number): void {
  const store = state();
  const sweptDirs = new Set<string>();
  for (const entry of store.entries.values()) {
    sweptDirs.add(entry.dir);
    try {
      cleanupWithDb(entry.db, entry.dir, now);
    } catch (error) {
      log('warn', 'storage expiry sweep failed', {
        reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
      });
    }
  }
  // Also clean a configured data directory that exists from a previous run
  // but has not been opened yet in this process. Never create it from the sweep.
  const defaultDir = normalizeDataDir(process.env.DATA_DIR ?? '');
  if (sweptDirs.has(defaultDir)) return;
  try {
    if (existsSync(join(defaultDir, 'oneapp.sqlite'))) cleanupExpired(defaultDir, now);
  } catch (error) {
    log('warn', 'storage expiry sweep failed', {
      reason: error instanceof Error ? error.message.slice(0, 120) : 'unknown',
    });
  }
}

function ensureSweepTimer(): void {
  const store = state();
  if (store.sweepTimer) return;
  const timer = setInterval(() => {
    sweepAll(Date.now());
  }, SWEEP_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();
  store.sweepTimer = timer;
}

function getDatabase(dataDir: string): { db: DatabaseSync; dir: string } {
  const dir = normalizeDataDir(dataDir);
  const dbPath = join(dir, 'oneapp.sqlite');
  const store = state();
  const existing = store.entries.get(dbPath);
  if (existing) return existing;

  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    db.exec(SCHEMA_SQL);
  } catch (error) {
    try {
      db.close();
    } catch {
      // Ignore close failures while reporting the original error.
    }
    throw error;
  }
  const entry: StorageEntry = { db, dir };
  store.entries.set(dbPath, entry);
  ensureSweepTimer();
  return entry;
}

/**
 * Delete expired pastes, short links and file drop metadata, including the
 * stored files of expired drops. Safe to call at any time.
 */
export function cleanupExpired(dataDir: string, now: number = Date.now()): CleanupCounts {
  const { db, dir } = getDatabase(dataDir);
  return cleanupWithDb(db, dir, now);
}

// ---------------------------------------------------------------------------
// Pastes
// ---------------------------------------------------------------------------

export function createPaste(
  dataDir: string,
  input: { id: string; ciphertext: string; expiresAt: number; createdAt?: number },
): StoredPaste {
  const { db, dir } = getDatabase(dataDir);
  const createdAt = input.createdAt ?? Date.now();
  cleanupWithDb(db, dir, createdAt);
  db.prepare('INSERT INTO pastes (id, ciphertext, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    input.id,
    input.ciphertext,
    createdAt,
    input.expiresAt,
  );
  return { id: input.id, ciphertext: input.ciphertext, createdAt, expiresAt: input.expiresAt };
}

export function readPaste(dataDir: string, id: string, now: number = Date.now()): StoredPaste | null {
  const { db, dir } = getDatabase(dataDir);
  cleanupWithDb(db, dir, now);
  const row = db
    .prepare('SELECT id, ciphertext, created_at, expires_at FROM pastes WHERE id = ?')
    .get(id) as { id: string; ciphertext: string; created_at: number; expires_at: number } | undefined;
  if (!row) return null;
  if (Number(row.expires_at) <= now) {
    db.prepare('DELETE FROM pastes WHERE id = ?').run(id);
    return null;
  }
  return {
    id: row.id,
    ciphertext: row.ciphertext,
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
  };
}

export function deletePaste(dataDir: string, id: string): boolean {
  const { db } = getDatabase(dataDir);
  const result = db.prepare('DELETE FROM pastes WHERE id = ?').run(id);
  return changesFrom(result) > 0;
}

// ---------------------------------------------------------------------------
// Short links
// ---------------------------------------------------------------------------

export class ShortCodeTakenError extends Error {
  constructor() {
    super('Short link code is already in use');
    this.name = 'ShortCodeTakenError';
  }
}

export function createShortLink(
  dataDir: string,
  input: { code: string; target: string; expiresAt: number; createdAt?: number },
): StoredShortLink {
  const { db, dir } = getDatabase(dataDir);
  const createdAt = input.createdAt ?? Date.now();
  cleanupWithDb(db, dir, createdAt);
  try {
    db.prepare('INSERT INTO short_links (code, target, created_at, expires_at, hits) VALUES (?, ?, ?, ?, 0)').run(
      input.code,
      input.target,
      createdAt,
      input.expiresAt,
    );
  } catch (error) {
    if (error instanceof Error && /unique|constraint/i.test(error.message)) {
      throw new ShortCodeTakenError();
    }
    throw error;
  }
  return { code: input.code, target: input.target, createdAt, expiresAt: input.expiresAt, hits: 0 };
}

export function readShortLink(dataDir: string, code: string, now: number = Date.now()): StoredShortLink | null {
  const { db, dir } = getDatabase(dataDir);
  cleanupWithDb(db, dir, now);
  const row = db
    .prepare('SELECT code, target, created_at, expires_at, hits FROM short_links WHERE code = ?')
    .get(code) as { code: string; target: string; created_at: number; expires_at: number; hits: number } | undefined;
  if (!row) return null;
  if (Number(row.expires_at) <= now) {
    db.prepare('DELETE FROM short_links WHERE code = ?').run(code);
    return null;
  }
  return {
    code: row.code,
    target: row.target,
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    hits: Number(row.hits),
  };
}

/** Look up an unexpired short link, increment its hit counter and return it. */
export function resolveShortLink(dataDir: string, code: string, now: number = Date.now()): StoredShortLink | null {
  const { db, dir } = getDatabase(dataDir);
  cleanupWithDb(db, dir, now);
  const row = db
    .prepare('SELECT code, target, created_at, expires_at, hits FROM short_links WHERE code = ?')
    .get(code) as { code: string; target: string; created_at: number; expires_at: number; hits: number } | undefined;
  if (!row) return null;
  if (Number(row.expires_at) <= now) {
    db.prepare('DELETE FROM short_links WHERE code = ?').run(code);
    return null;
  }
  db.prepare('UPDATE short_links SET hits = hits + 1 WHERE code = ?').run(code);
  return {
    code: row.code,
    target: row.target,
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    hits: Number(row.hits) + 1,
  };
}

export function deleteShortLink(dataDir: string, code: string): boolean {
  const { db } = getDatabase(dataDir);
  const result = db.prepare('DELETE FROM short_links WHERE code = ?').run(code);
  return changesFrom(result) > 0;
}

// ---------------------------------------------------------------------------
// File drops
// ---------------------------------------------------------------------------

export function createFileDrop(
  dataDir: string,
  input: {
    id: string;
    filename: string;
    mime: string;
    size: number;
    bytes: Uint8Array;
    expiresAt: number;
    createdAt?: number;
  },
): StoredFileDrop {
  const { db, dir } = getDatabase(dataDir);
  const createdAt = input.createdAt ?? Date.now();
  cleanupWithDb(db, dir, createdAt);

  const existing = db.prepare('SELECT 1 AS found FROM file_drops WHERE id = ?').get(input.id);
  if (existing) throw new Error('File drop already exists');

  const dropsDir = fileDropsDirFor(dir);
  mkdirSync(dropsDir, { recursive: true });
  const filePath = fileDropPathFor(dir, input.id);
  writeFileSync(filePath, input.bytes);
  try {
    db.prepare(
      'INSERT INTO file_drops (id, filename, mime, size, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(input.id, input.filename, input.mime, input.size, createdAt, input.expiresAt);
  } catch (error) {
    safeUnlink(filePath);
    throw error;
  }
  return {
    id: input.id,
    filename: input.filename,
    mime: input.mime,
    size: input.size,
    createdAt,
    expiresAt: input.expiresAt,
  };
}

/** Total bytes of all unexpired stored file drops. Expired rows are cleaned first. */
export function fileDropTotalBytes(dataDir: string, now: number = Date.now()): number {
  const { db, dir } = getDatabase(dataDir);
  cleanupWithDb(db, dir, now);
  const row = db
    .prepare('SELECT COALESCE(SUM(size), 0) AS total FROM file_drops WHERE expires_at > ?')
    .get(now) as { total: number | bigint } | undefined;
  return Number(row?.total ?? 0) || 0;
}

export function readFileDrop(dataDir: string, id: string, now: number = Date.now()): StoredFileDrop | null {
  const { db, dir } = getDatabase(dataDir);
  cleanupWithDb(db, dir, now);
  const row = db
    .prepare('SELECT id, filename, mime, size, created_at, expires_at FROM file_drops WHERE id = ?')
    .get(id) as
    | { id: string; filename: string; mime: string; size: number; created_at: number; expires_at: number }
    | undefined;
  if (!row) return null;
  if (Number(row.expires_at) <= now) {
    db.prepare('DELETE FROM file_drops WHERE id = ?').run(id);
    safeUnlink(fileDropPathFor(dir, id));
    return null;
  }
  return {
    id: row.id,
    filename: row.filename,
    mime: row.mime,
    size: Number(row.size),
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
  };
}

export function fileDropFilePath(dataDir: string, id: string): string {
  return fileDropPathFor(normalizeDataDir(dataDir), id);
}

/** Look up a file drop and verify its file exists, returning metadata and path for streaming. */
export function readFileDropFile(
  dataDir: string,
  id: string,
  now: number = Date.now(),
): { meta: StoredFileDrop; path: string } | null {
  const meta = readFileDrop(dataDir, id, now);
  if (!meta) return null;
  const path = fileDropFilePath(dataDir, id);
  try {
    statSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      deleteFileDrop(dataDir, id);
      return null;
    }
    throw error;
  }
  return { meta, path };
}

export function readFileDropContent(
  dataDir: string,
  id: string,
  now: number = Date.now(),
): { meta: StoredFileDrop; data: Buffer } | null {
  const meta = readFileDrop(dataDir, id, now);
  if (!meta) return null;
  try {
    const data = readFileSync(fileDropFilePath(dataDir, id));
    return { meta, data };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      deleteFileDrop(dataDir, id);
      return null;
    }
    throw error;
  }
}

export function deleteFileDrop(dataDir: string, id: string): boolean {
  const { db, dir } = getDatabase(dataDir);
  const result = db.prepare('DELETE FROM file_drops WHERE id = ?').run(id);
  const deleted = changesFrom(result) > 0;
  if (deleted) safeUnlink(fileDropPathFor(dir, id));
  return deleted;
}

// Start the hourly sweep once at module load; it is unref'd and safe to run
// even when DATA_DIR is not available (failures are logged, never thrown).
ensureSweepTimer();

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/** Close all cached connections and stop the sweep timer. For tests only. */
export function resetServerStorageForTests(): void {
  const store = state();
  for (const entry of store.entries.values()) {
    try {
      entry.db.close();
    } catch {
      // Ignore already-closed handles.
    }
  }
  store.entries.clear();
  if (store.sweepTimer) {
    clearInterval(store.sweepTimer);
    store.sweepTimer = null;
  }
}
