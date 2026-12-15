import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { ServerToolModule } from '../_server';
import { createPaste, readPaste } from '@/lib/server/server-storage';
import { checkPastePayloadSize, isValidPasteId, PASTE_EXPIRY_HOURS } from './logic';

// maxBodyBytes is static per action: cover the largest allowed PASTE_MAX_BYTES
// (10 MiB plaintext) after base64url encryption expansion (~4/3) plus JSON overhead.
export const pasteBodyLimitBytes = 14 * 1024 * 1024;

const expirySchema = z.union([
  z.literal(PASTE_EXPIRY_HOURS[0]),
  z.literal(PASTE_EXPIRY_HOURS[1]),
  z.literal(PASTE_EXPIRY_HOURS[2]),
]);

export const createPasteSchema = z.object({
  payload: z.string().min(1),
  expiresInHours: expirySchema,
});

export const readPasteSchema = z.object({
  id: z.string().min(1).max(128),
});

export type CreatePasteInput = z.infer<typeof createPasteSchema>;
export type ReadPasteInput = z.infer<typeof readPasteSchema>;

export type CreatePasteResult =
  | { ok: true; id: string; expiresAt: number }
  | { ok: false; error: string };

export type ReadPasteResult =
  | { ok: true; payload: string; expiresAt: number; createdAt: number }
  | { ok: false; error: string };

const NOT_FOUND_MESSAGE = 'This paste does not exist or has expired.';

const create = {
  schema: createPasteSchema,
  maxBodyBytes: pasteBodyLimitBytes,
  async handler(input: CreatePasteInput, { config }: { config: { dataDir: string; pasteMaxBytes: number } }): Promise<CreatePasteResult> {
    const sizeCheck = checkPastePayloadSize(input.payload, config.pasteMaxBytes);
    if (!sizeCheck.ok) return { ok: false, error: sizeCheck.error };
    const id = randomUUID();
    const now = Date.now();
    const expiresAt = now + input.expiresInHours * 60 * 60 * 1000;
    try {
      createPaste(config.dataDir, { id, ciphertext: input.payload, createdAt: now, expiresAt });
    } catch {
      return { ok: false, error: 'Paste storage is unavailable. Try again shortly.' };
    }
    return { ok: true, id, expiresAt };
  },
};

const read = {
  schema: readPasteSchema,
  async handler(input: ReadPasteInput, { config }: { config: { dataDir: string } }): Promise<ReadPasteResult> {
    if (!isValidPasteId(input.id)) return { ok: false, error: NOT_FOUND_MESSAGE };
    try {
      const paste = readPaste(config.dataDir, input.id);
      if (!paste) return { ok: false, error: NOT_FOUND_MESSAGE };
      return { ok: true, payload: paste.ciphertext, expiresAt: paste.expiresAt, createdAt: paste.createdAt };
    } catch {
      return { ok: false, error: 'Paste storage is unavailable. Try again shortly.' };
    }
  },
};

const serverModule: ServerToolModule = { create, read };
export default serverModule;
