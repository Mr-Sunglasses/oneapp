import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { ServerToolModule } from '../_server';
import { createShortLink, ShortCodeTakenError } from '@/lib/server/server-storage';
import {
  SHORT_CODE_ALPHABET,
  SHORT_CODE_LENGTH,
  SHORT_EXPIRY_DAYS,
  validateShortenUrl,
} from './logic';

export const SHORT_CODE_MAX_ATTEMPTS = 5;

const expiryDaysSchema = z.union([
  z.literal(SHORT_EXPIRY_DAYS[0]),
  z.literal(SHORT_EXPIRY_DAYS[1]),
  z.literal(SHORT_EXPIRY_DAYS[2]),
]);

export const shortenUrlSchema = z.object({
  url: z
    .string()
    .min(1)
    .max(2048)
    .superRefine((value, context) => {
      const result = validateShortenUrl(value);
      if (!result.ok) context.addIssue({ code: 'custom', message: result.error });
    }),
  expiresInDays: expiryDaysSchema.default(30),
});

export type ShortenUrlInput = z.infer<typeof shortenUrlSchema>;

export type ShortenUrlResult =
  | { ok: true; code: string; expiresAt: number }
  | { ok: false; error: string };

export type ByteSource = (size: number) => Uint8Array;

/**
 * Pick unbiased base62 characters using rejection sampling over random bytes.
 * Bytes at or above 248 are discarded so every character has equal odds.
 */
export function generateShortCode(
  length: number = SHORT_CODE_LENGTH,
  source: ByteSource = randomBytes,
): string {
  if (!Number.isInteger(length) || length < 1 || length > 64) {
    throw new Error('Invalid short code length');
  }
  const alphabetLength = SHORT_CODE_ALPHABET.length;
  const limit = 256 - (256 % alphabetLength);
  let code = '';
  let attempts = 0;
  while (code.length < length) {
    attempts += 1;
    if (attempts > 128) throw new Error('Could not generate a short code');
    const bytes = source(Math.max(16, length * 2));
    for (const byte of bytes) {
      if (byte >= limit) continue;
      code += SHORT_CODE_ALPHABET[byte % alphabetLength];
      if (code.length === length) break;
    }
  }
  return code;
}

export function createShortLinkWithRetry(
  dataDir: string,
  input: { target: string; expiresAt: number; createdAt?: number },
  generate: () => string = () => generateShortCode(),
  maxAttempts: number = SHORT_CODE_MAX_ATTEMPTS,
): ShortenUrlResult {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = generate();
    try {
      createShortLink(dataDir, { ...input, code });
      return { ok: true, code, expiresAt: input.expiresAt };
    } catch (error) {
      if (error instanceof ShortCodeTakenError) continue;
      return { ok: false, error: 'Short link storage is unavailable. Try again shortly.' };
    }
  }
  return { ok: false, error: 'Could not generate a unique short link. Try again.' };
}

const create = {
  schema: shortenUrlSchema,
  async handler(
    input: ShortenUrlInput,
    { config }: { config: { dataDir: string } },
  ): Promise<ShortenUrlResult> {
    const validation = validateShortenUrl(input.url);
    if (!validation.ok) return { ok: false, error: validation.error };
    const now = Date.now();
    const expiresAt = now + input.expiresInDays * 24 * 60 * 60 * 1000;
    return createShortLinkWithRetry(config.dataDir, {
      target: validation.url,
      createdAt: now,
      expiresAt,
    });
  },
};

const serverModule: ServerToolModule = { create };
export default serverModule;
