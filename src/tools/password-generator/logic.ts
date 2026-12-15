import { PASSPHRASE_WORDS } from './words';

export type RandomSource = (values: Uint32Array) => Uint32Array;

const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
const AMBIGUOUS = /[il1Lo0O|`'"]/g;

function secureRandom(values: Uint32Array): Uint32Array {
  return crypto.getRandomValues(values);
}

export type PasswordOptions = {
  length: number;
  lowercase: boolean;
  uppercase: boolean;
  digits: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
};

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 20,
  lowercase: true,
  uppercase: true,
  digits: true,
  symbols: true,
  excludeAmbiguous: false,
};

export type GenerationResult = { ok: true; value: string; entropyBits: number; poolSize: number } | { ok: false; error: string };

/** Uniform integer in [0, max) using rejection sampling (no modulo bias). */
export function randomInt(max: number, random: RandomSource = secureRandom): number {
  if (!Number.isInteger(max) || max <= 0 || max > 0x100000000) throw new Error('max must be a positive 32-bit integer');
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  for (let attempts = 0; attempts < 1000; attempts += 1) {
    random(buffer);
    const value = buffer[0]!;
    if (value < limit) return value % max;
  }
  throw new Error('Random source did not produce an acceptable value');
}

export function shuffle<T>(items: T[], random: RandomSource = secureRandom): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1, random);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function clean(chars: string, excludeAmbiguous: boolean): string {
  return excludeAmbiguous ? chars.replace(AMBIGUOUS, '') : chars;
}

export function generatePassword(options: PasswordOptions, random: RandomSource = secureRandom): GenerationResult {
  const length = Math.round(options.length);
  if (!Number.isFinite(length) || length < 4 || length > 256) {
    return { ok: false, error: 'Choose a length between 4 and 256 characters.' };
  }
  const sets: string[] = [];
  if (options.lowercase) sets.push(clean(LOWER, options.excludeAmbiguous));
  if (options.uppercase) sets.push(clean(UPPER, options.excludeAmbiguous));
  if (options.digits) sets.push(clean(DIGITS, options.excludeAmbiguous));
  if (options.symbols) sets.push(clean(SYMBOLS, options.excludeAmbiguous));
  if (sets.length === 0 || sets.some((set) => set.length === 0)) {
    return { ok: false, error: 'Select at least one character type.' };
  }
  if (length < sets.length) {
    return { ok: false, error: `Use at least ${sets.length} characters to include every selected type.` };
  }
  const pool = sets.join('');
  const characters: string[] = sets.map((set) => set[randomInt(set.length, random)]!);
  while (characters.length < length) {
    characters.push(pool[randomInt(pool.length, random)]!);
  }
  const value = shuffle(characters, random).join('');
  return { ok: true, value, entropyBits: length * Math.log2(pool.length), poolSize: pool.length };
}

export type PassphraseOptions = {
  words: number;
  separator: string;
  capitalize: boolean;
  includeNumber: boolean;
};

export const DEFAULT_PASSPHRASE_OPTIONS: PassphraseOptions = {
  words: 5,
  separator: '-',
  capitalize: false,
  includeNumber: false,
};

export function generatePassphrase(
  options: PassphraseOptions,
  random: RandomSource = secureRandom,
  wordList: readonly string[] = PASSPHRASE_WORDS,
): GenerationResult {
  const count = Math.round(options.words);
  if (!Number.isFinite(count) || count < 2 || count > 12) {
    return { ok: false, error: 'Choose between 2 and 12 words.' };
  }
  if (wordList.length < 2) return { ok: false, error: 'Word list is empty.' };
  const separator = options.separator.slice(0, 3);
  const chosen = Array.from({ length: count }, () => {
    const word = wordList[randomInt(wordList.length, random)]!;
    return options.capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
  if (options.includeNumber) chosen.push(String(randomInt(10, random)));
  const value = chosen.join(separator);
  const entropyBits = count * Math.log2(wordList.length) + (options.includeNumber ? Math.log2(10) : 0);
  return { ok: true, value, entropyBits, poolSize: wordList.length };
}

export function strengthFromEntropy(bits: number): { label: string; level: 1 | 2 | 3 | 4; tone: 'danger' | 'warning' | 'info' | 'success' } {
  if (bits < 45) return { label: 'Weak', level: 1, tone: 'danger' };
  if (bits < 65) return { label: 'Fair', level: 2, tone: 'warning' };
  if (bits < 90) return { label: 'Good', level: 3, tone: 'info' };
  return { label: 'Strong', level: 4, tone: 'success' };
}
