import { describe, expect, it } from 'vitest';
import { buildQrSvg, MAX_QR_INPUT_BYTES } from './logic';

describe('buildQrSvg', () => {
  it('returns a square matrix with a quiet zone', () => {
    const result = buildQrSvg('https://example.com', { ecc: 'medium', border: 2 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 25 core modules (QR version 2) + two quiet-zone modules on each side.
    expect(result.modules).toBe(29);
    expect(result.svg).toContain('viewBox="0 0 29 29"');
    expect(result.svg).toContain('fill="#ffffff"');
    expect(result.svg).toContain('<path d="M');
  });

  it('changes the module count with error correction', () => {
    const low = buildQrSvg('https://example.com/a/longer/path', { ecc: 'low', border: 1 });
    const high = buildQrSvg('https://example.com/a/longer/path', { ecc: 'high', border: 1 });
    expect(low.ok && high.ok).toBe(true);
    if (!low.ok || !high.ok) return;
    expect(high.modules).toBeGreaterThan(low.modules);
  });

  it('handles unicode text', () => {
    const result = buildQrSvg('https://example.com/über-🚀', { ecc: 'quartile', border: 2 });
    expect(result.ok).toBe(true);
  });

  it('rejects empty and oversized input', () => {
    expect(buildQrSvg('')).toEqual({ ok: false, error: expect.stringContaining('Enter') });
    const tooLong = 'a'.repeat(MAX_QR_INPUT_BYTES + 1);
    const result = buildQrSvg(tooLong);
    expect(result.ok).toBe(false);
  });

  it('escapes text in the accessible label', () => {
    const result = buildQrSvg('<hello & "world">', { ecc: 'low', border: 1 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.svg).toContain('&#60;hello &#38; &#34;world&#34;&#62;');
  });
});
