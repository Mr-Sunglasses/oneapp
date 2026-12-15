import { describe, expect, it } from 'vitest';
import {
  buildShortLink,
  isHttpUrl,
  isShortExpiryDays,
  isValidShortCode,
  SHORT_EXPIRY_OPTIONS,
  shortenApiError,
  validateShortenUrl,
} from './logic';

describe('url shortener logic', () => {
  it('accepts http and https URLs and normalizes them', () => {
    expect(validateShortenUrl('https://example.com/path?q=1#top')).toEqual({
      ok: true,
      url: 'https://example.com/path?q=1#top',
    });
    expect(validateShortenUrl('  http://example.com  ')).toEqual({ ok: true, url: 'http://example.com/' });
    expect(validateShortenUrl('https://EXAMPLE.com/Path')).toEqual({ ok: true, url: 'https://example.com/Path' });
  });

  it('rejects empty, malformed, too long, credentials and non-http URLs', () => {
    expect(validateShortenUrl('').ok).toBe(false);
    expect(validateShortenUrl('   ').ok).toBe(false);
    expect(validateShortenUrl('example.com').ok).toBe(false);
    expect(validateShortenUrl('https://example.com/' + 'a'.repeat(2048)).ok).toBe(false);
    expect(validateShortenUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateShortenUrl('ftp://example.com/file').ok).toBe(false);
    expect(validateShortenUrl('mailto:test@example.com').ok).toBe(false);
    expect(validateShortenUrl('https://user:secret@example.com/').ok).toBe(false);
    expect(validateShortenUrl('https://user@example.com/').ok).toBe(false);
    const control = validateShortenUrl('https://example.com/\u0000');
    expect(control.ok).toBe(false);
    if (!control.ok) expect(control.error).toContain('not allowed');
  });

  it('checks http URLs for redirects', () => {
    expect(isHttpUrl('https://example.com/x')).toBe(true);
    expect(isHttpUrl('http://example.com')).toBe(true);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('https://user:pass@example.com')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
  });

  it('validates short codes and expiry options', () => {
    expect(isValidShortCode('Ab12Cd3')).toBe(true);
    expect(isValidShortCode('abcd')).toBe(true);
    expect(isValidShortCode('a'.repeat(16))).toBe(true);
    expect(isValidShortCode('abc')).toBe(false);
    expect(isValidShortCode('a'.repeat(17))).toBe(false);
    expect(isValidShortCode('abc-def')).toBe(false);
    expect(isValidShortCode('abc_def')).toBe(false);
    expect(isValidShortCode('')).toBe(false);
    expect(isValidShortCode(123)).toBe(false);

    expect(SHORT_EXPIRY_OPTIONS.map((option) => option.days)).toEqual([7, 30, 90]);
    expect(SHORT_EXPIRY_OPTIONS.map((option) => option.label)).toEqual(['7 days', '30 days', '90 days']);
    expect(isShortExpiryDays(7)).toBe(true);
    expect(isShortExpiryDays(30)).toBe(true);
    expect(isShortExpiryDays(90)).toBe(true);
    expect(isShortExpiryDays(1)).toBe(false);
    expect(isShortExpiryDays('30')).toBe(false);
  });

  it('builds short link paths with and without a base path', () => {
    expect(buildShortLink('', 'Ab12Cd3')).toBe('/s/Ab12Cd3');
    expect(buildShortLink('/oneapp/', 'Ab12Cd3')).toBe('/oneapp/s/Ab12Cd3');
  });

  it('maps API statuses to safe messages', () => {
    expect(shortenApiError(401)).toContain('Sign in');
    expect(shortenApiError(404)).toContain('disabled');
    expect(shortenApiError(413)).toContain('too large');
    expect(shortenApiError(429, 'Slow down')).toBe('Slow down');
    expect(shortenApiError(400, 'url: bad')).toBe('url: bad');
    expect(shortenApiError(503)).toContain('server');
  });
});
