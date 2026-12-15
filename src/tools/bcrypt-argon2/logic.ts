export const PASSWORD_ALGORITHMS = ['bcrypt', 'argon2id', 'argon2i', 'argon2d'] as const;
export type PasswordAlgorithm = (typeof PASSWORD_ALGORITHMS)[number];

export const ALGORITHM_LABELS: Record<PasswordAlgorithm, string> = {
  bcrypt: 'bcrypt',
  argon2id: 'Argon2id',
  argon2i: 'Argon2i',
  argon2d: 'Argon2d',
};

export const ALGORITHM_HELP: Record<PasswordAlgorithm, string> = {
  bcrypt: 'Mature and widely supported. Slower than Argon2 at the same memory budget.',
  argon2id: 'Recommended default: resistant to both GPU and side-channel attacks.',
  argon2i: 'Data-independent Argon2 variant, designed for side-channel resistance.',
  argon2d: 'Data-dependent Argon2 variant; strongest against GPU cracking, weaker against side channels.',
};

/** bcrypt only reads the first 72 bytes of a password. */
export const BCRYPT_MAX_BYTES = 72;
export const BCRYPT_MIN_COST = 4;
export const BCRYPT_MAX_COST = 14;
/** Verification trusts the pasted hash, so cap its cost to keep the worker responsive. */
export const BCRYPT_VERIFY_MAX_COST = 15;
export const BCRYPT_DEFAULT_COST = 12;
/** Hard cap on the plaintext so a paste cannot freeze the page or the worker. */
export const MAX_PASSWORD_CHARS = 1024;
export const SALT_BYTES = 16;

export type Argon2Options = {
  memoryKiB: number;
  iterations: number;
  parallelism: number;
  hashLength: number;
};

export const ARGON2_MEMORY_PRESETS = [19456, 32768, 65536, 131072] as const;
export const ARGON2_ITERATION_PRESETS = [1, 2, 3, 4, 5] as const;
export const ARGON2_PARALLELISM_PRESETS = [1, 2, 3, 4] as const;
export const ARGON2_HASH_LENGTH_PRESETS = [16, 24, 32, 64] as const;

export const DEFAULT_ARGON2_OPTIONS: Argon2Options = {
  memoryKiB: 32768,
  iterations: 3,
  parallelism: 1,
  hashLength: 32,
};

export const ARGON2_LIMITS = {
  memoryKiB: { min: 8192, max: 262144 },
  iterations: { min: 1, max: 10 },
  parallelism: { min: 1, max: 4 },
  hashLength: { min: 16, max: 64 },
} as const;

export function isPasswordAlgorithm(value: string): value is PasswordAlgorithm {
  return (PASSWORD_ALGORITHMS as readonly string[]).includes(value);
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

export function clampBcryptCost(value: unknown): number {
  return clampInteger(value, BCRYPT_MIN_COST, BCRYPT_MAX_COST, BCRYPT_DEFAULT_COST);
}

export function normalizeArgon2Options(value: Partial<Argon2Options> | undefined): Argon2Options {
  const source = value ?? {};
  const memoryKiB = clampInteger(source.memoryKiB, ARGON2_LIMITS.memoryKiB.min, ARGON2_LIMITS.memoryKiB.max, DEFAULT_ARGON2_OPTIONS.memoryKiB);
  const parallelism = clampInteger(source.parallelism, ARGON2_LIMITS.parallelism.min, ARGON2_LIMITS.parallelism.max, DEFAULT_ARGON2_OPTIONS.parallelism);
  return {
    // hash-wasm requires at least 8 KiB per lane.
    memoryKiB: Math.max(memoryKiB, 8 * parallelism),
    iterations: clampInteger(source.iterations, ARGON2_LIMITS.iterations.min, ARGON2_LIMITS.iterations.max, DEFAULT_ARGON2_OPTIONS.iterations),
    parallelism,
    hashLength: clampInteger(source.hashLength, ARGON2_LIMITS.hashLength.min, ARGON2_LIMITS.hashLength.max, DEFAULT_ARGON2_OPTIONS.hashLength),
  };
}

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function formatArgon2Memory(memoryKiB: number): string {
  if (!Number.isFinite(memoryKiB) || memoryKiB <= 0) return '—';
  if (memoryKiB % 1024 === 0) return `${memoryKiB / 1024} MiB`;
  return `${memoryKiB} KiB`;
}

export function summarizeOptions(algorithm: PasswordAlgorithm, bcryptCost: number, argon2: Argon2Options): string {
  if (algorithm === 'bcrypt') return `bcrypt · cost ${clampBcryptCost(bcryptCost)}`;
  const options = normalizeArgon2Options(argon2);
  return `${ALGORITHM_LABELS[algorithm]} · m=${formatArgon2Memory(options.memoryKiB)}, t=${options.iterations}, p=${options.parallelism}, ${options.hashLength}-byte output`;
}

export type PasswordValidation = { ok: true } | { ok: false; error: string };

export function validatePassword(password: string, algorithm: PasswordAlgorithm): PasswordValidation {
  if (password.length === 0) return { ok: false, error: 'Enter a password to hash.' };
  if (password.length > MAX_PASSWORD_CHARS) {
    return { ok: false, error: `Passwords are limited to ${MAX_PASSWORD_CHARS} characters in this tool.` };
  }
  if (algorithm === 'bcrypt') {
    const bytes = utf8ByteLength(password);
    if (bytes > BCRYPT_MAX_BYTES) {
      return {
        ok: false,
        error: `bcrypt only uses the first ${BCRYPT_MAX_BYTES} bytes; this password is ${bytes} bytes. Shorten it or choose Argon2.`,
      };
    }
  }
  return { ok: true };
}

export type BcryptHashInfo = {
  kind: 'bcrypt';
  cost: number;
  prefix: string;
};

export type Argon2HashInfo = {
  kind: 'argon2';
  variant: 'argon2id' | 'argon2i' | 'argon2d';
  version: number;
  memoryKiB: number;
  iterations: number;
  parallelism: number;
};

export type EncodedHashInfo = BcryptHashInfo | Argon2HashInfo;

const BCRYPT_PATTERN = /^\$2([abxy])\$(\d{2})\$[./A-Za-z0-9]{53}$/;
const ARGON2_PATTERN = /^\$argon2(id|i|d)\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/;

export function parseBcryptHash(hash: string): BcryptHashInfo | null {
  const match = BCRYPT_PATTERN.exec(hash.trim());
  if (!match) return null;
  const cost = Number(match[2]);
  if (!Number.isInteger(cost) || cost < BCRYPT_MIN_COST || cost > 31) return null;
  return { kind: 'bcrypt', cost, prefix: `$2${match[1]}$` };
}

export function parseArgon2Hash(hash: string): Argon2HashInfo | null {
  const match = ARGON2_PATTERN.exec(hash.trim());
  if (!match) return null;
  const version = Number(match[2]);
  const memoryKiB = Number(match[3]);
  const iterations = Number(match[4]);
  const parallelism = Number(match[5]);
  if (![version, memoryKiB, iterations, parallelism].every((value) => Number.isInteger(value) && value > 0)) return null;
  if (version !== 19) return null;
  if (memoryKiB < 8 * parallelism) return null;
  return {
    kind: 'argon2',
    variant: `argon2${match[1]}` as Argon2HashInfo['variant'],
    version,
    memoryKiB,
    iterations,
    parallelism,
  };
}

export function detectEncodedHash(hash: string): EncodedHashInfo | null {
  return parseBcryptHash(hash) ?? parseArgon2Hash(hash);
}

export function validateEncodedHashLimits(info: EncodedHashInfo): PasswordValidation {
  if (info.kind === 'bcrypt') {
    if (info.cost > BCRYPT_VERIFY_MAX_COST) {
      return {
        ok: false,
        error: `This bcrypt hash uses cost ${info.cost}. Verification is limited to cost ${BCRYPT_VERIFY_MAX_COST} or lower.`,
      };
    }
    return { ok: true };
  }
  if (info.memoryKiB > ARGON2_LIMITS.memoryKiB.max) {
    return {
      ok: false,
      error: `This Argon2 hash requests ${formatArgon2Memory(info.memoryKiB)} of memory. Verification is limited to ${formatArgon2Memory(ARGON2_LIMITS.memoryKiB.max)}.`,
    };
  }
  if (info.iterations > ARGON2_LIMITS.iterations.max) {
    return {
      ok: false,
      error: `This Argon2 hash requests ${info.iterations} iterations. Verification is limited to ${ARGON2_LIMITS.iterations.max} or fewer.`,
    };
  }
  if (info.parallelism > ARGON2_LIMITS.parallelism.max) {
    return {
      ok: false,
      error: `This Argon2 hash requests ${info.parallelism} lanes. Verification is limited to ${ARGON2_LIMITS.parallelism.max} or fewer.`,
    };
  }
  return { ok: true };
}

export function summarizeEncodedHash(hash: string): string | null {
  const info = detectEncodedHash(hash);
  if (!info) return null;
  if (info.kind === 'bcrypt') return `bcrypt · cost ${info.cost} · ${info.prefix}`;
  return `${ALGORITHM_LABELS[info.variant]} · v=${info.version}, m=${formatArgon2Memory(info.memoryKiB)}, t=${info.iterations}, p=${info.parallelism}`;
}

export type VerifyValidation = { ok: true; info: EncodedHashInfo } | { ok: false; error: string };

export function validateVerifyRequest(password: string, hash: string): VerifyValidation {
  const trimmed = hash.trim();
  if (trimmed.length === 0) return { ok: false, error: 'Paste the encoded hash to verify against.' };
  if (password.length === 0) return { ok: false, error: 'Enter the password to check.' };
  if (password.length > MAX_PASSWORD_CHARS) {
    return { ok: false, error: `Passwords are limited to ${MAX_PASSWORD_CHARS} characters in this tool.` };
  }
  if (trimmed.startsWith('$argon2')) {
    const info = parseArgon2Hash(trimmed);
    if (!info) {
      return { ok: false, error: 'That is not a valid Argon2 PHC hash. Expected $argon2id$v=19$m=…,t=…,p=…$salt$hash.' };
    }
    const limits = validateEncodedHashLimits(info);
    if (!limits.ok) return limits;
    return { ok: true, info };
  }
  if (trimmed.startsWith('$2')) {
    const info = parseBcryptHash(trimmed);
    if (!info) {
      return { ok: false, error: 'That is not a valid bcrypt hash. Expected 60 characters such as $2b$12$…' };
    }
    const limits = validateEncodedHashLimits(info);
    if (!limits.ok) return limits;
    if (utf8ByteLength(password) > BCRYPT_MAX_BYTES) {
      return { ok: false, error: `bcrypt only reads the first ${BCRYPT_MAX_BYTES} bytes; this password is longer, so it cannot match.` };
    }
    return { ok: true, info };
  }
  return { ok: false, error: 'Unsupported hash format. This tool verifies bcrypt ($2b$…) and Argon2 PHC ($argon2id$…) strings.' };
}

export function generateSalt(length: number = SALT_BYTES): Uint8Array<ArrayBuffer> {
  const salt = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(salt);
  return salt;
}

export type PasswordHashRequest = {
  algorithm: PasswordAlgorithm;
  password: string;
  bcryptCost: number;
  argon2: Argon2Options;
};

export type PasswordVerifyRequest = {
  password: string;
  hash: string;
};

export type PasswordWorkerApi = {
  hash(request: PasswordHashRequest): Promise<string>;
  verify(request: PasswordVerifyRequest): Promise<boolean>;
};
