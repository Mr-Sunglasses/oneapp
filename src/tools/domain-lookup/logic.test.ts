import { describe, expect, it } from 'vitest';
import {
  formatDomainLookup,
  formatRdapStatus,
  normalizeDomain,
  parseRdapDomain,
  parseRdapEntities,
  parseRdapEvents,
  parseVcardName,
  toIsoDate,
} from './logic';

const SAMPLE_RDAP = {
  objectClassName: 'domain',
  handle: 'EXAMPLE.COM',
  ldhName: 'EXAMPLE.COM',
  status: ['client delete prohibited', 'client transfer prohibited'],
  events: [
    { eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' },
    { eventAction: 'expiration', eventDate: '2025-08-13T04:00:00Z' },
    { eventAction: 'last changed', eventDate: '2024-08-14T07:01:34Z' },
    { eventAction: 'last update of RDAP database', eventDate: '2024-09-10T00:00:00Z' },
    { eventAction: 'registration', eventDate: '2000-01-01T00:00:00Z' },
  ],
  nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }, { ldhName: 'B.IANA-SERVERS.NET' }],
  entities: [
    {
      handle: '376',
      roles: ['registrar'],
      vcardArray: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['fn', {}, 'text', 'RESERVED-Internet Assigned Numbers Authority'],
        ],
      ],
    },
    {
      handle: 'ABC123',
      roles: ['registrant'],
      vcardArray: ['vcard', [['fn', {}, 'text', 'Example Owner']]],
    },
  ],
};

describe('domain lookup logic', () => {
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

  it('parses the compact domain data from a registry RDAP response', () => {
    const data = parseRdapDomain(SAMPLE_RDAP, 'fallback.example');
    expect(data).not.toBeNull();
    expect(data?.name).toBe('example.com');
    expect(data?.statuses).toEqual(['client delete prohibited', 'client transfer prohibited']);
    expect(data?.nameservers).toEqual(['a.iana-servers.net', 'b.iana-servers.net']);
    expect(data?.registrar).toEqual({
      handle: '376',
      roles: ['registrar'],
      name: 'RESERVED-Internet Assigned Numbers Authority',
    });
    expect(data?.lastChanged).toBe('2024-08-14T07:01:34.000Z');
    expect(data?.events.map((event) => event.label)).toEqual([
      'Registered',
      'Expires',
      'Last changed',
      'RDAP database updated',
    ]);
    expect(data?.entities).toHaveLength(2);
  });

  it('rejects payloads without a domain name', () => {
    expect(parseRdapDomain({ errorCode: 404 }, 'example.com')).toBeNull();
    expect(parseRdapDomain(null, 'example.com')).toBeNull();
    expect(parseRdapDomain([], 'example.com')).toBeNull();
  });

  it('keeps only well-formed, first-seen events and canonical ISO dates', () => {
    const events = parseRdapEvents([
      { eventAction: 'registration', eventDate: 'not a date' },
      { eventAction: 'Transfer', eventDate: '2023-01-02' },
      { eventAction: 'transfer', eventDate: '2024-01-01' },
      { eventAction: 'custom action', eventDate: '2024-02-03T04:05:06Z' },
      { nope: true },
    ]);
    expect(events).toEqual([
      { action: 'transfer', label: 'Transfer', date: '2023-01-02T00:00:00.000Z' },
      { action: 'custom action', label: 'Custom action', date: '2024-02-03T04:05:06.000Z' },
    ]);
    expect(toIsoDate('2024-01-01')).toBe('2024-01-01T00:00:00.000Z');
    expect(toIsoDate(42)).toBeUndefined();
    expect(toIsoDate('nope')).toBeUndefined();
  });

  it('extracts vCard names and tolerates missing vCards', () => {
    expect(parseVcardName(['vcard', [['fn', {}, 'text', 'Acme Registrar']]])).toBe('Acme Registrar');
    expect(parseVcardName(['vcard', [['version', {}, 'text', '4.0']]])).toBeUndefined();
    expect(parseVcardName('nope')).toBeUndefined();
    expect(parseRdapEntities([{ handle: 'X', roles: ['registrar', 7] }])).toEqual([
      { handle: 'X', roles: ['registrar'] },
    ]);
  });

  it('normalises status labels for display', () => {
    expect(formatRdapStatus('client-transfer-prohibited')).toBe('Client transfer prohibited');
    expect(formatRdapStatus('active')).toBe('Active');
    expect(formatRdapStatus('')).toBe('');
  });

  it('formats a copyable summary for found and missing domains', () => {
    const data = parseRdapDomain(SAMPLE_RDAP, 'example.com');
    expect(data).not.toBeNull();
    const text = formatDomainLookup({ found: true, data: data!, elapsedMs: 42 });
    expect(text).toContain('Domain lookup (RDAP) for example.com');
    expect(text).toContain('Status: Client delete prohibited, Client transfer prohibited');
    expect(text).toContain('Registered: 1995-08-14');
    expect(text).toContain('Registrar: RESERVED-Internet Assigned Numbers Authority (376)');
    expect(text).toContain('Nameservers: a.iana-servers.net, b.iana-servers.net');
    expect(text).toContain('(42 ms)');

    expect(formatDomainLookup({ found: false, name: 'example.com', message: 'No RDAP data.', elapsedMs: 1 })).toBe(
      'Domain lookup for example.com\nNo RDAP data.',
    );
  });
});
