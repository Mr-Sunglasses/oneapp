import { describe, expect, it } from 'vitest';
import {
  buildPasteLink,
  checkPastePayloadSize,
  createPasteEncryption,
  decryptPaste,
  encryptPaste,
  generatePasteKey,
  isPasteExpiryHours,
  isValidPasteId,
  isValidPasteKey,
  PASTE_EXPIRY_OPTIONS,
  parsePasteLinkHash,
  pasteApiError,
  pasteExpiryLabel,
  payloadByteLength,
} from './logic';

const SAMPLE_ID = '123e4567-e89b-42d3-a456-426614174000';

describe('encrypted pastebin logic', () => {
  it('encrypts and decrypts text with a generated key', async () => {
    const created = await createPasteEncryption('hello secret paste\nline two');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.payload.split('.')).toHaveLength(2);
    expect(created.payload).not.toContain('hello');
    expect(isValidPasteKey(created.key)).toBe(true);
    expect(created.key).not.toMatch(/[+/=]/);
    const decrypted = await decryptPaste(created.payload, created.key);
    expect(decrypted).toEqual({ ok: true, text: 'hello secret paste\nline two' });
  });

  it('uses a random key and IV for every encryption', async () => {
    const first = await createPasteEncryption('same text');
    const second = await createPasteEncryption('same text');
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.key).not.toBe(second.key);
    expect(first.payload).not.toBe(second.payload);
  });

  it('rejects the wrong key, tampered payloads and invalid keys', async () => {
    const created = await createPasteEncryption('protect me');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const wrongKey = generatePasteKey();
    const wrong = await decryptPaste(created.payload, wrongKey);
    expect(wrong.ok).toBe(false);

    const [iv, cipher] = created.payload.split('.');
    const tamperedByte = cipher!.slice(0, -2) + (cipher!.endsWith('AA') ? 'AB' : 'AA');
    const tampered = await decryptPaste(`${iv}.${tamperedByte}`, created.key);
    expect(tampered.ok).toBe(false);

    expect((await decryptPaste('not-a-payload', created.key)).ok).toBe(false);
    expect((await decryptPaste(created.payload, 'short-key')).ok).toBe(false);
    expect((await encryptPaste('hello', 'short-key')).ok).toBe(false);
    expect((await encryptPaste('', generatePasteKey())).ok).toBe(false);
  });

  it('generates and validates keys and paste ids', () => {
    const key = generatePasteKey();
    expect(isValidPasteKey(key)).toBe(true);
    expect(isValidPasteKey('not valid!')).toBe(false);
    expect(isValidPasteKey('')).toBe(false);
    expect(isValidPasteId(SAMPLE_ID)).toBe(true);
    expect(isValidPasteId(SAMPLE_ID.toUpperCase())).toBe(true);
    expect(isValidPasteId('not-a-uuid')).toBe(false);
    expect(isValidPasteId(42)).toBe(false);
  });

  it('builds and strictly parses paste links', () => {
    const key = generatePasteKey();
    expect(buildPasteLink('', SAMPLE_ID, key)).toBe(`/t/encrypted-pastebin#${SAMPLE_ID}.${key}`);
    expect(buildPasteLink('/oneapp/', SAMPLE_ID, key)).toBe(`/oneapp/t/encrypted-pastebin#${SAMPLE_ID}.${key}`);

    expect(parsePasteLinkHash(`#${SAMPLE_ID}.${key}`)).toEqual({ ok: true, id: SAMPLE_ID, key });
    expect(parsePasteLinkHash(`#${SAMPLE_ID.toUpperCase()}.${key}`)).toEqual({ ok: true, id: SAMPLE_ID, key });

    expect(parsePasteLinkHash('').ok).toBe(false);
    expect(parsePasteLinkHash('#').ok).toBe(false);
    expect(parsePasteLinkHash(`#p=${SAMPLE_ID}.${key}`).ok).toBe(false);
    expect(parsePasteLinkHash(`#${SAMPLE_ID}.${key}.extra`).ok).toBe(false);
    expect(parsePasteLinkHash(`#bad-id.${key}`).ok).toBe(false);
    expect(parsePasteLinkHash(`#${SAMPLE_ID}.bad key`).ok).toBe(false);
    expect(parsePasteLinkHash(`#${SAMPLE_ID}.${key.slice(0, -1)}`).ok).toBe(false);
  });

  it('lists expiry options and validates payload size', () => {
    expect(PASTE_EXPIRY_OPTIONS.map((option) => option.label)).toEqual(['1 hour', '1 day', '7 days']);
    expect(PASTE_EXPIRY_OPTIONS.map((option) => option.hours)).toEqual([1, 24, 168]);
    expect(isPasteExpiryHours(1)).toBe(true);
    expect(isPasteExpiryHours(24)).toBe(true);
    expect(isPasteExpiryHours(168)).toBe(true);
    expect(isPasteExpiryHours(2)).toBe(false);
    expect(isPasteExpiryHours('24')).toBe(false);
    expect(pasteExpiryLabel(24)).toBe('1 day');

    expect(payloadByteLength('é')).toBe(2);
    expect(checkPastePayloadSize('hello', 5).ok).toBe(true);
    expect(checkPastePayloadSize('hello', 4).ok).toBe(false);
    expect(checkPastePayloadSize('é', 1).ok).toBe(false);
  });

  it('maps API statuses to safe messages', () => {
    expect(pasteApiError(401)).toContain('Sign in');
    expect(pasteApiError(404)).toContain('disabled');
    expect(pasteApiError(413)).toContain('too large');
    expect(pasteApiError(429, 'Slow down')).toBe('Slow down');
    expect(pasteApiError(502)).toContain('server');
  });
});
