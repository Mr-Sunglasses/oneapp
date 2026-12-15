import { describe, expect, it } from 'vitest';
import {
  describeEmailDnsError,
  estimateKeyBytes,
  formatEmailDnsResponse,
  isMissingDnsError,
  joinTxtChunks,
  normalizeDomain,
  parseDkim,
  parseDmarc,
  parseSpf,
  summarizeChecks,
  type EmailDnsResponse,
} from './logic';

const RESPONSE: EmailDnsResponse = {
  domain: 'example.com',
  selector: 'default',
  elapsedMs: 18,
  mx: { status: 'pass', records: [{ exchange: 'mail.example.com', priority: 10 }] },
  spf: { status: 'pass', records: ['v=spf1 include:_spf.example.com -all'], all: '-all', issues: [] },
  dmarc: { status: 'pass', record: 'v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com', policy: 'quarantine', rua: ['mailto:dmarc@example.com'], issues: [] },
  dkim: { status: 'pass', selector: 'default', record: 'v=DKIM1; k=rsa; p=AAAA', keyType: 'rsa', keyBytes: 3, issues: [] },
  summary: { pass: 4, issue: 0, missing: 0, error: 0, skipped: 0 },
};

describe('email DNS check logic', () => {
  it('normalises domains and rejects URLs, ports and IPs', () => {
    expect(normalizeDomain('  Example.COM. ')).toEqual({ ok: true, name: 'example.com' });
    expect(normalizeDomain('münich.example')).toEqual({ ok: true, name: 'xn--mnich-kva.example' });
    expect(normalizeDomain('https://example.com').ok).toBe(false);
    expect(normalizeDomain('example.com:25').ok).toBe(false);
    expect(normalizeDomain('user@example.com').ok).toBe(false);
    expect(normalizeDomain('127.0.0.1').ok).toBe(false);
    expect(normalizeDomain('localhost').ok).toBe(false);
    expect(normalizeDomain('').ok).toBe(false);
  });

  it('joins TXT chunks into full records', () => {
    expect(joinTxtChunks([['v=spf1 ', 'include:_spf.example.com ', '-all'], ['hello']])).toEqual([
      'v=spf1 include:_spf.example.com -all',
      'hello',
    ]);
    expect(joinTxtChunks([])).toEqual([]);
  });

  it('parses SPF records and flags basic problems', () => {
    const good = parseSpf('v=spf1 include:_spf.example.com ~all');
    expect(good.valid).toBe(true);
    expect(good.all).toBe('~all');
    expect(good.issues).toEqual([]);

    const noAll = parseSpf('v=spf1 mx include:_spf.example.com');
    expect(noAll.valid).toBe(true);
    expect(noAll.all).toBeUndefined();
    expect(noAll.issues.join(' ')).toContain('no all mechanism');

    const invalid = parseSpf('spf1 -all');
    expect(invalid.valid).toBe(false);
    expect(invalid.issues.join(' ')).toContain('v=spf1');

    const empty = parseSpf('v=spf1');
    expect(empty.issues.join(' ')).toContain('no mechanisms');
  });

  it('parses DMARC tags, policy and reporting addresses', () => {
    const parsed = parseDmarc('v=DMARC1; p=quarantine; sp=reject; rua=mailto:a@example.com, mailto:b@example.com; pct=50');
    expect(parsed.valid).toBe(true);
    expect(parsed.policy).toBe('quarantine');
    expect(parsed.subdomainPolicy).toBe('reject');
    expect(parsed.rua).toEqual(['mailto:a@example.com', 'mailto:b@example.com']);
    expect(parsed.pct).toBe(50);
    expect(parsed.issues).toEqual([]);

    const invalidPolicy = parseDmarc('v=DMARC1; p=bogus');
    expect(invalidPolicy.valid).toBe(true);
    expect(invalidPolicy.policy).toBeUndefined();
    expect(invalidPolicy.issues.join(' ')).toContain('p= policy');

    const missingVersion = parseDmarc('p=reject');
    expect(missingVersion.valid).toBe(false);
    expect(missingVersion.issues.join(' ')).toContain('v=DMARC1');

    const badPct = parseDmarc('v=DMARC1; p=none; pct=150');
    expect(badPct.pct).toBeUndefined();
    expect(badPct.issues.join(' ')).toContain('pct=');
  });

  it('parses DKIM tags and estimates the key block size', () => {
    const parsed = parseDkim('v=DKIM1; k=rsa; p=AAAA');
    expect(parsed.valid).toBe(true);
    expect(parsed.keyType).toBe('rsa');
    expect(parsed.keyBytes).toBe(3);
    expect(parsed.issues).toEqual([]);

    const noKey = parseDkim('v=DKIM1; k=rsa');
    expect(noKey.valid).toBe(false);
    expect(noKey.issues.join(' ')).toContain('p=');

    const badVersion = parseDkim('v=DKIM2; p=AAAA');
    expect(badVersion.valid).toBe(false);
    expect(badVersion.issues.join(' ')).toContain('DKIM1');

    expect(estimateKeyBytes('AAAA')).toBe(3);
    expect(estimateKeyBytes('AA==')).toBe(1);
    expect(estimateKeyBytes('  AAAA\n')).toBe(3);
    expect(estimateKeyBytes('not base64!')).toBeUndefined();
    expect(estimateKeyBytes('')).toBeUndefined();
    expect(estimateKeyBytes('A===')).toBeUndefined();
    expect(estimateKeyBytes('AA=A')).toBeUndefined();
    expect(estimateKeyBytes('=')).toBeUndefined();

    const started = performance.now();
    expect(estimateKeyBytes(`${'A'.repeat(100_000)}===`)).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('maps resolver failures and summarises statuses', () => {
    expect(isMissingDnsError('ENOTFOUND')).toBe(true);
    expect(isMissingDnsError('ENODATA')).toBe(true);
    expect(isMissingDnsError('SERVFAIL')).toBe(false);
    expect(describeEmailDnsError('SERVFAIL')).toContain('SERVFAIL');
    expect(describeEmailDnsError('ETIMEOUT')).toContain('did not answer');
    expect(describeEmailDnsError('ODD_CODE')).toBe('The DNS query failed.');
    expect(summarizeChecks([RESPONSE.mx, RESPONSE.spf, { status: 'skipped' }])).toEqual({
      pass: 2,
      issue: 0,
      missing: 0,
      error: 0,
      skipped: 1,
    });
  });

  it('formats a copyable summary', () => {
    const text = formatEmailDnsResponse(RESPONSE);
    expect(text).toContain('Email DNS check for example.com');
    expect(text).toContain('MX: Pass');
    expect(text).toContain('  10 mail.example.com');
    expect(text).toContain('SPF: Pass');
    expect(text).toContain('DMARC: Pass');
    expect(text).toContain('DKIM: Pass');
    expect(text).toContain('Key block: ~3 bytes');
    expect(text).toContain('Summary: 4 pass');
    expect(text).toContain('(18 ms)');
  });
});
