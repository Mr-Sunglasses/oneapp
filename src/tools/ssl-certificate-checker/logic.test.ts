import { describe, expect, it } from 'vitest';
import {
  CERTIFICATE_STATUS_LABELS,
  classifyCertificate,
  daysUntil,
  describeAuthorizationError,
  describeTlsError,
  evaluateCertificate,
  formatCertificateSummary,
  normalizeDomain,
  parseSubjectAltNames,
  type CertificatePeerInput,
} from './logic';

const NOW = Date.parse('2026-01-01T00:00:00Z');

const PEER: CertificatePeerInput = {
  authorized: true,
  subjectCommonName: 'example.com',
  subjectOrganization: 'Example Inc',
  issuerCommonName: 'R11',
  issuerOrganization: "Let's Encrypt",
  validFrom: '2025-12-01T00:00:00Z',
  validTo: '2026-03-01T00:00:00Z',
  serialNumber: '03:AB:CD',
  fingerprint256: 'AA:BB:CC',
  subjectAltNames: ['example.com', 'www.example.com'],
  protocol: 'TLSv1.3',
  cipher: 'TLS_AES_128_GCM_SHA256',
  chainLength: 2,
};

describe('SSL certificate checker logic', () => {
  it('normalises hostnames and rejects URLs, ports and IPs', () => {
    expect(normalizeDomain('  Example.COM. ')).toEqual({ ok: true, name: 'example.com' });
    expect(normalizeDomain('münich.example')).toEqual({ ok: true, name: 'xn--mnich-kva.example' });
    expect(normalizeDomain('https://example.com').ok).toBe(false);
    expect(normalizeDomain('example.com/path').ok).toBe(false);
    expect(normalizeDomain('example.com:443').ok).toBe(false);
    expect(normalizeDomain('user@example.com').ok).toBe(false);
    expect(normalizeDomain('127.0.0.1').ok).toBe(false);
    expect(normalizeDomain('::1').ok).toBe(false);
    expect(normalizeDomain('localhost').ok).toBe(false);
    expect(normalizeDomain('').ok).toBe(false);
  });

  it('computes whole days remaining and treats bad dates as unknown', () => {
    expect(daysUntil('2026-01-31T00:00:00Z', NOW)).toBe(30);
    expect(daysUntil('2025-12-31T00:00:00Z', NOW)).toBe(-1);
    expect(daysUntil('2026-01-01T12:00:00Z', NOW)).toBe(0);
    expect(daysUntil('not a date', NOW)).toBeNull();
    expect(daysUntil(undefined, NOW)).toBeNull();
  });

  it('classifies valid, expiring, expired and invalid certificates', () => {
    expect(classifyCertificate(90, true)).toBe('valid');
    expect(classifyCertificate(30, true)).toBe('expiring');
    expect(classifyCertificate(0, true)).toBe('expiring');
    expect(classifyCertificate(-1, true)).toBe('expired');
    expect(classifyCertificate(90, false)).toBe('invalid');
    expect(classifyCertificate(null, true)).toBe('invalid');
    expect(CERTIFICATE_STATUS_LABELS).toEqual({ valid: 'Valid', expiring: 'Expiring soon', expired: 'Expired', invalid: 'Invalid' });
  });

  it('parses SAN lists from the Node TLS string format', () => {
    expect(parseSubjectAltNames('DNS:example.com, DNS:www.example.com, IP Address:1.2.3.4')).toEqual([
      'example.com',
      'www.example.com',
      '1.2.3.4',
    ]);
    expect(parseSubjectAltNames(['DNS:example.com', 'DNS:example.com'])).toEqual(['example.com']);
    expect(parseSubjectAltNames(undefined)).toEqual([]);
  });

  it('maps verification and socket errors to safe text', () => {
    expect(describeAuthorizationError('DEPTH_ZERO_SELF_SIGNED_CERT')).toContain('self-signed');
    expect(describeAuthorizationError('CERT_HAS_EXPIRED')).toContain('expired');
    expect(describeAuthorizationError('ERR_TLS_CERT_ALTNAME_INVALID')).toContain('hostname');
    expect(describeAuthorizationError('UNABLE_TO_VERIFY_LEAF_SIGNATURE')).toContain('chain');
    expect(describeAuthorizationError(undefined)).toBeUndefined();
    expect(describeTlsError('ECONNREFUSED')).toContain('refused');
    expect(describeTlsError('ETIMEDOUT')).toContain('in time');
    expect(describeTlsError('SOMETHING_ODD')).toBe('Could not read a certificate from port 443.');
  });

  it('builds a report with ISO dates and days left', () => {
    const report = evaluateCertificate({ peer: PEER, now: NOW });
    expect(report.checkedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(report.status).toBe('valid');
    expect(report.certificate.validFrom).toBe('2025-12-01T00:00:00.000Z');
    expect(report.certificate.validTo).toBe('2026-03-01T00:00:00.000Z');
    expect(report.certificate.daysRemaining).toBe(59);
    expect(report.certificate.authorized).toBe(true);
    expect(report.certificate.authorizationError).toBeUndefined();
    expect(report.certificate.chainLength).toBe(2);
  });

  it('marks untrusted and expired certificates explicitly', () => {
    const selfSigned = evaluateCertificate({
      peer: { ...PEER, authorized: false, authorizationError: 'DEPTH_ZERO_SELF_SIGNED_CERT' },
      now: NOW,
    });
    expect(selfSigned.status).toBe('invalid');
    expect(selfSigned.certificate.authorizationError).toContain('self-signed');

    const expired = evaluateCertificate({ peer: { ...PEER, validTo: '2025-12-01T00:00:00Z' }, now: NOW });
    expect(expired.status).toBe('expired');
    expect(expired.certificate.daysRemaining).toBe(-31);
  });

  it('formats a copyable summary for success and failure', () => {
    const report = evaluateCertificate({ peer: PEER, now: NOW });
    const text = formatCertificateSummary({ ok: true, host: 'example.com', elapsedMs: 12, ...report });
    expect(text).toContain('SSL certificate check for example.com');
    expect(text).toContain('Status: Valid');
    expect(text).toContain('Issuer: Let\'s Encrypt — R11');
    expect(text).toContain('Valid to: 2026-03-01 (59 days left)');
    expect(text).toContain('Names: example.com, www.example.com');
    expect(text).toContain('TLS: TLSv1.3 / TLS_AES_128_GCM_SHA256');

    expect(formatCertificateSummary({ ok: false, host: 'example.com', message: 'Could not connect.', elapsedMs: 3 })).toBe(
      'SSL certificate check for example.com\nCould not connect.',
    );
  });
});
