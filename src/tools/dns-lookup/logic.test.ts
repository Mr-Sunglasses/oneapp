import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DNS_TYPES,
  describeDnsError,
  DNS_RECORD_TYPES,
  formatDnsResponse,
  normalizeDomain,
  sortRecordTypes,
} from './logic';

describe('DNS lookup logic', () => {
  it('normalises valid domains, including unicode and a trailing dot', () => {
    expect(normalizeDomain('  Example.COM. ')).toEqual({ ok: true, name: 'example.com' });
    expect(normalizeDomain('münich.example')).toEqual({ ok: true, name: 'xn--mnich-kva.example' });
    expect(normalizeDomain('sub-domain.example.co.uk')).toEqual({ ok: true, name: 'sub-domain.example.co.uk' });
  });

  it('rejects URLs, IPs, emails and malformed labels', () => {
    expect(normalizeDomain('').ok).toBe(false);
    expect(normalizeDomain('https://example.com').ok).toBe(false);
    expect(normalizeDomain('example.com/path').ok).toBe(false);
    expect(normalizeDomain('user@example.com').ok).toBe(false);
    expect(normalizeDomain('example.com:8080').ok).toBe(false);
    expect(normalizeDomain('127.0.0.1').ok).toBe(false);
    expect(normalizeDomain('::1').ok).toBe(false);
    expect(normalizeDomain('localhost').ok).toBe(false);
    expect(normalizeDomain('-bad.example').ok).toBe(false);
    expect(normalizeDomain('bad-.example').ok).toBe(false);
    expect(normalizeDomain('bad..example').ok).toBe(false);
    expect(normalizeDomain(`${'a'.repeat(64)}.example`).ok).toBe(false);
  });

  it('sorts and deduplicates record types in canonical order', () => {
    expect(sortRecordTypes(['TXT', 'A', 'TXT'])).toEqual(['A', 'TXT']);
    expect(DEFAULT_DNS_TYPES).toEqual(['A', 'AAAA', 'MX', 'TXT', 'NS']);
    expect(DNS_RECORD_TYPES).toHaveLength(9);
  });

  it('formats every record type for copy and share', () => {
    const text = formatDnsResponse({
      name: 'example.com',
      elapsedMs: 12,
      results: {
        A: ['93.184.216.34'],
        AAAA: ['2606:2800:220:1:248:1893:25c8:1946'],
        MX: [{ exchange: 'mail.example.com', priority: 10 }],
        TXT: [['v=spf1 ', '-all']],
        NS: ['a.iana-servers.net'],
        CNAME: ['example.com'],
        SOA: { nsname: 'ns.example.com', hostmaster: 'hostmaster.example.com', serial: 1, refresh: 2, retry: 3, expire: 4, minttl: 5 },
        CAA: [{ critical: 0, issue: 'letsencrypt.org' }],
        SRV: [{ name: 'srv.example.com', port: 443, priority: 10, weight: 5 }],
      },
      errors: { AAAA: 'No records of this type.' },
    });
    expect(text).toContain('A:\n  93.184.216.34');
    expect(text).toContain('MX:\n  10 mail.example.com');
    expect(text).toContain('TXT:\n  v=spf1 -all');
    expect(text).toContain('SOA:\n  ns.example.com hostmaster.example.com serial=1');
    expect(text).toContain('CAA:\n  0 issue=letsencrypt.org');
    expect(text).toContain('SRV:\n  10 5 443 srv.example.com');
    expect(text).toContain('AAAA: No records of this type.');
    expect(text).toContain('(12 ms)');
  });

  it('maps resolver error codes to safe messages', () => {
    expect(describeDnsError('ENOTFOUND')).toContain('NXDOMAIN');
    expect(describeDnsError('ENODATA')).toContain('No records');
    expect(describeDnsError('ETIMEOUT')).toContain('did not answer');
    expect(describeDnsError('SERVFAIL')).toContain('SERVFAIL');
    expect(describeDnsError('SOMETHING_INTERNAL')).toBe('No records returned.');
  });
});
