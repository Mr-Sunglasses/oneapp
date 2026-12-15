import * as OTPAuth from 'otpauth';

export type TotpOptions = { secret: string; digits: number; period: number; algorithm: 'SHA1' | 'SHA256' | 'SHA512' };

export function normalizeBase32(secret: string): string {
  return secret.toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
}

export function isValidBase32(secret: string): boolean {
  const value = normalizeBase32(secret);
  return value.length >= 8 && /^[A-Z2-7]+$/.test(value);
}

export function generateTotp(options: TotpOptions, timestamp = Date.now()): { ok: true; code: string; remaining: number; period: number } | { ok: false; error: string } {
  if (!isValidBase32(options.secret)) return { ok: false, error: 'Enter a Base32 secret (letters A–Z and digits 2–7, at least 8 characters).' };
  if (![6, 7, 8].includes(options.digits)) return { ok: false, error: 'Digits must be 6, 7 or 8.' };
  if (!Number.isInteger(options.period) || options.period < 10 || options.period > 120) return { ok: false, error: 'Period must be 10–120 seconds.' };
  try {
    const totp = new OTPAuth.TOTP({ algorithm: options.algorithm, digits: options.digits, period: options.period, secret: OTPAuth.Secret.fromBase32(normalizeBase32(options.secret)) });
    const seconds = Math.floor(timestamp / 1000);
    const code = totp.generate({ timestamp: seconds * 1000 });
    return { ok: true, code, remaining: options.period - (seconds % options.period), period: options.period };
  } catch {
    return { ok: false, error: 'Could not generate a code from that secret.' };
  }
}
