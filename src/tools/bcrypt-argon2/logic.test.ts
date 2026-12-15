import { describe, expect, it } from 'vitest';
import { argon2id, argon2Verify, bcrypt, bcryptVerify } from 'hash-wasm';
import {
  ALGORITHM_HELP,
  ARGON2_LIMITS,
  BCRYPT_DEFAULT_COST,
  BCRYPT_MAX_BYTES,
  BCRYPT_MAX_COST,
  BCRYPT_MIN_COST,
  DEFAULT_ARGON2_OPTIONS,
  MAX_PASSWORD_CHARS,
  PASSWORD_ALGORITHMS,
  clampBcryptCost,
  detectEncodedHash,
  formatArgon2Memory,
  generateSalt,
  normalizeArgon2Options,
  parseArgon2Hash,
  parseBcryptHash,
  summarizeEncodedHash,
  summarizeOptions,
  utf8ByteLength,
  validatePassword,
  validateVerifyRequest,
} from './logic';

const KNOWN_BCRYPT = '$2a$04$/uaF/uaF/uaF/uaF/uaF/u6TEgyYmJd3P9pjrLThYbp3Es11Sf7Pe';
const KNOWN_ARGON2 = '$argon2id$v=19$m=1024,t=1,p=1$BwcHBwcHBwcHBwcHBwcHBw$s996ZGmpJ08IgYqaC7m8GA';

describe('bcrypt/Argon2 logic', () => {
  it('lists algorithms with explanations', () => {
    expect(PASSWORD_ALGORITHMS).toEqual(['bcrypt', 'argon2id', 'argon2i', 'argon2d']);
    expect(Object.values(ALGORITHM_HELP).every((text) => text.length > 20)).toBe(true);
  });

  it('clamps bcrypt cost to a safe range', () => {
    expect(clampBcryptCost(undefined)).toBe(BCRYPT_DEFAULT_COST);
    expect(clampBcryptCost('not a number')).toBe(BCRYPT_DEFAULT_COST);
    expect(clampBcryptCost(1)).toBe(BCRYPT_MIN_COST);
    expect(clampBcryptCost(99)).toBe(BCRYPT_MAX_COST);
    expect(clampBcryptCost(12.9)).toBe(12);
  });

  it('normalises Argon2 options and enforces the minimum memory per lane', () => {
    expect(normalizeArgon2Options(undefined)).toEqual(DEFAULT_ARGON2_OPTIONS);
    const clamped = normalizeArgon2Options({
      memoryKiB: 1,
      iterations: 500,
      parallelism: 4,
      hashLength: 2,
    });
    expect(clamped.memoryKiB).toBe(ARGON2_LIMITS.memoryKiB.min);
    expect(clamped.iterations).toBe(ARGON2_LIMITS.iterations.max);
    expect(clamped.parallelism).toBe(4);
    expect(clamped.hashLength).toBe(ARGON2_LIMITS.hashLength.min);
    expect(normalizeArgon2Options({ memoryKiB: 32768, parallelism: 2 }).memoryKiB).toBe(32768);
  });

  it('formats memory and parameter summaries', () => {
    expect(formatArgon2Memory(19456)).toBe('19 MiB');
    expect(formatArgon2Memory(1500)).toBe('1500 KiB');
    expect(formatArgon2Memory(0)).toBe('—');
    expect(summarizeOptions('bcrypt', 12, DEFAULT_ARGON2_OPTIONS)).toBe('bcrypt · cost 12');
    expect(summarizeOptions('argon2id', 12, DEFAULT_ARGON2_OPTIONS)).toContain('m=32 MiB, t=3, p=1, 32-byte output');
  });

  it('counts UTF-8 bytes and applies the bcrypt 72-byte rule', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('🔐')).toBe(4);
    expect(validatePassword('', 'bcrypt').ok).toBe(false);
    expect(validatePassword('a'.repeat(BCRYPT_MAX_BYTES), 'bcrypt').ok).toBe(true);
    const tooLong = validatePassword('a'.repeat(BCRYPT_MAX_BYTES + 1), 'bcrypt');
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error).toContain('72 bytes');
    expect(validatePassword('a'.repeat(MAX_PASSWORD_CHARS + 1), 'argon2id').ok).toBe(false);
    expect(validatePassword('é'.repeat(37), 'bcrypt').ok).toBe(false);
    expect(validatePassword('é'.repeat(37), 'argon2id').ok).toBe(true);
  });

  it('parses bcrypt and Argon2 PHC hashes', () => {
    const bcryptInfo = parseBcryptHash(KNOWN_BCRYPT);
    expect(bcryptInfo).toEqual({ kind: 'bcrypt', cost: 4, prefix: '$2a$' });
    expect(parseBcryptHash(KNOWN_BCRYPT.replace('$2a$04$', '$2z$04$'))).toBeNull();
    expect(parseBcryptHash(KNOWN_BCRYPT.replace('$04$', '$03$'))).toBeNull();
    expect(parseBcryptHash(KNOWN_BCRYPT.toUpperCase())).toBeNull();

    const argonInfo = parseArgon2Hash(KNOWN_ARGON2);
    expect(argonInfo).toEqual({
      kind: 'argon2',
      variant: 'argon2id',
      version: 19,
      memoryKiB: 1024,
      iterations: 1,
      parallelism: 1,
    });
    expect(parseArgon2Hash(KNOWN_ARGON2.replace('v=19', 'v=16'))).toBeNull();
    expect(parseArgon2Hash(KNOWN_ARGON2.replace('m=1024', 'm=4'))).toBeNull();

    expect(detectEncodedHash(KNOWN_BCRYPT)?.kind).toBe('bcrypt');
    expect(detectEncodedHash(KNOWN_ARGON2)?.kind).toBe('argon2');
    expect(detectEncodedHash('plaintext')).toBeNull();
    expect(summarizeEncodedHash(KNOWN_BCRYPT)).toBe('bcrypt · cost 4 · $2a$');
    expect(summarizeEncodedHash(KNOWN_ARGON2)).toContain('Argon2id · v=19, m=1 MiB, t=1, p=1');
  });

  it('validates verification requests', () => {
    expect(validateVerifyRequest('secret', KNOWN_BCRYPT)).toMatchObject({ ok: true });
    expect(validateVerifyRequest('secret', KNOWN_ARGON2)).toMatchObject({ ok: true });
    expect(validateVerifyRequest('', KNOWN_BCRYPT).ok).toBe(false);
    expect(validateVerifyRequest('secret', '   ').ok).toBe(false);
    expect(validateVerifyRequest('secret', '$2b$12$not-base64').ok).toBe(false);
    expect(validateVerifyRequest('secret', '$argon2id$v=19$m=1,t=1,p=1$bad$').ok).toBe(false);
    expect(validateVerifyRequest('secret', 'sha256:abc').ok).toBe(false);
    const longPassword = validateVerifyRequest('a'.repeat(BCRYPT_MAX_BYTES + 1), KNOWN_BCRYPT);
    expect(longPassword.ok).toBe(false);
    if (!longPassword.ok) expect(longPassword.error).toContain('72 bytes');
  });

  it('rejects verification hashes with excessive parameters', () => {
    const highCostBcrypt = KNOWN_BCRYPT.replace('$04$', '$31$');
    const bcryptResult = validateVerifyRequest('secret', highCostBcrypt);
    expect(bcryptResult.ok).toBe(false);
    if (!bcryptResult.ok) expect(bcryptResult.error).toContain('cost 15');

    const caseChecks = [
      KNOWN_ARGON2.replace('m=1024', 'm=4294967295'),
      KNOWN_ARGON2.replace('t=1', 't=11'),
      KNOWN_ARGON2.replace('p=1', 'p=5'),
    ];
    for (const hash of caseChecks) {
      const result = validateVerifyRequest('secret', hash);
      expect(result.ok, hash).toBe(false);
      if (!result.ok) expect(result.error).toContain('Verification is limited');
    }
  });

  it('generates a 16-byte salt', () => {
    const salt = generateSalt();
    expect(salt).toHaveLength(16);
    expect(salt.some((value) => value !== 0)).toBe(true);
    expect(generateSalt(8)).toHaveLength(8);
  });

  it('round-trips bcrypt through hash-wasm and the parser', async () => {
    const salt = new Uint8Array(16).fill(7);
    const encoded = await bcrypt({ password: 'correct horse', salt, costFactor: 4, outputType: 'encoded' });
    expect(encoded).toHaveLength(60);
    expect(parseBcryptHash(encoded)).toMatchObject({ kind: 'bcrypt', cost: 4 });
    expect(await bcryptVerify({ password: 'correct horse', hash: encoded })).toBe(true);
    expect(await bcryptVerify({ password: 'wrong', hash: encoded })).toBe(false);
  });

  it('round-trips Argon2id through hash-wasm and the parser', async () => {
    const salt = new Uint8Array(16).fill(7);
    const encoded = await argon2id({
      password: 'correct horse',
      salt,
      iterations: 1,
      parallelism: 1,
      memorySize: 1024,
      hashLength: 16,
      outputType: 'encoded',
    });
    expect(parseArgon2Hash(encoded)).toMatchObject({
      kind: 'argon2',
      variant: 'argon2id',
      version: 19,
      memoryKiB: 1024,
      iterations: 1,
      parallelism: 1,
    });
    expect(await argon2Verify({ password: 'correct horse', hash: encoded })).toBe(true);
    expect(await argon2Verify({ password: 'wrong', hash: encoded })).toBe(false);
    expect(await argon2Verify({ password: 'correct horse', hash: KNOWN_ARGON2 })).toBe(true);
  });
});
