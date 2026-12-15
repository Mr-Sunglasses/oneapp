import { MAX_NUMBER_BASE_DIGITS } from '@/lib/input-caps';

export { MAX_NUMBER_BASE_DIGITS };

export type BaseResult = { ok: true; value: bigint; formatted: string } | { ok: false; error: string };

const BASE_PREFIXES: Partial<Record<number, string>> = { 2: '0b', 8: '0o', 16: '0x' };

export function parseInBase(input: string, base: number): BaseResult {
  if (base < 2 || base > 36 || !Number.isInteger(base)) return { ok: false, error: 'Base must be an integer from 2 to 36.' };
  let value = input.trim().replace(/[\s_]/g, '');
  const negative = value.startsWith('-');
  if (negative) value = value.slice(1);
  const prefix = BASE_PREFIXES[base];
  if (prefix && value.toLowerCase().startsWith(prefix)) value = value.slice(prefix.length);
  const digits = value;
  if (!digits) return { ok: false, error: 'Enter a number.' };
  if (digits.length > MAX_NUMBER_BASE_DIGITS) {
    return {
      ok: false,
      error: `That number has more than ${MAX_NUMBER_BASE_DIGITS.toLocaleString('en-US')} digits. Enter a shorter number.`,
    };
  }
  const valid = '0123456789abcdefghijklmnopqrstuvwxyz'.slice(0, base);
  if ([...digits.toLowerCase()].some((char) => !valid.includes(char))) {
    return { ok: false, error: `That is not a valid base ${base} number.` };
  }
  const baseBig = BigInt(base);
  let total = 0n;
  for (const char of digits.toLowerCase()) total = total * baseBig + BigInt(valid.indexOf(char));
  const signed = negative ? -total : total;
  return { ok: true, value: signed, formatted: signed.toString(base) };
}

export function formatInBase(value: bigint, base: number): string {
  return value.toString(base);
}

export const COMMON_BASES = [2, 8, 10, 16, 36] as const;
