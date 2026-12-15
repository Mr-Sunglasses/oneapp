import { describe, expect, it } from 'vitest';
import { SAMPLE_CERTIFICATE_PEM, SAMPLE_CSR_PEM } from './fixtures';
import {
  decodeCertificateInput,
  detectPemType,
  extractPemBlock,
  formatAttributeName,
  formatExtendedKeyUsages,
  formatFingerprint,
  formatKeyUsages,
  formatPublicKey,
  formatSerialHex,
  formatSignatureAlgorithm,
  formatUtcDateTime,
  normalizeSans,
  serialToDecimal,
  validityStatus,
} from './logic';

const NOW = new Date('2027-01-01T00:00:00.000Z');

describe('certificate decoder helpers', () => {
  it('detects PEM types and extracts the block', () => {
    expect(detectPemType(SAMPLE_CERTIFICATE_PEM)).toBe('certificate');
    expect(detectPemType(SAMPLE_CSR_PEM)).toBe('csr');
    expect(detectPemType('-----BEGIN TRUSTED CERTIFICATE-----\nAA==\n-----END TRUSTED CERTIFICATE-----')).toBe('certificate');
    expect(detectPemType('-----BEGIN NEW CERTIFICATE REQUEST-----\nAA==\n-----END NEW CERTIFICATE REQUEST-----')).toBe('csr');
    expect(detectPemType('nothing here')).toBeNull();

    const block = extractPemBlock(`Some notes\n${SAMPLE_CERTIFICATE_PEM}\nmore text`);
    expect(block?.type).toBe('certificate');
    expect(block?.text.startsWith('-----BEGIN CERTIFICATE-----')).toBe(true);
    expect(extractPemBlock('nothing here')).toBeNull();
  });

  it('formats fingerprints, dates, serials and validity windows', () => {
    expect(formatFingerprint(new Uint8Array([0x00, 0x01, 0xff]))).toBe('00:01:FF');
    expect(formatFingerprint(new Uint8Array([0xab, 0xcd]).buffer)).toBe('AB:CD');
    expect(formatUtcDateTime('2026-12-15T05:51:59.000Z')).toBe('2026-12-15 05:51:59 UTC');
    expect(formatUtcDateTime('not a date')).toBe('—');

    expect(formatSerialHex('66563116beb91053824ce084f763eda20d17665f')).toBe('66:56:31:16:BE:B9:10:53:82:4C:E0:84:F7:63:ED:A2:0D:17:66:5F');
    expect(formatSerialHex('abc')).toBe('0A:BC');
    expect(formatSerialHex('')).toBe('');
    expect(serialToDecimal('ff')).toBe('255');
    expect(serialToDecimal('0100')).toBe('256');
    expect(serialToDecimal('zz')).toBe('');

    const valid = validityStatus('2026-01-01T00:00:00Z', '2026-01-31T00:00:00Z', new Date('2026-01-10T00:00:00Z'));
    expect(valid).toEqual({ status: 'valid', daysRemaining: 21 });
    const expired = validityStatus('2025-01-01T00:00:00Z', '2025-01-10T00:00:00Z', new Date('2025-01-20T00:00:00Z'));
    expect(expired).toEqual({ status: 'expired', daysRemaining: -10 });
    const future = validityStatus('2026-02-01T00:00:00Z', '2026-03-01T00:00:00Z', new Date('2026-01-01T00:00:00Z'));
    expect(future).toEqual({ status: 'not-yet-valid', daysRemaining: 31 });
  });

  it('normalises names, key usages and algorithm labels', () => {
    expect(normalizeSans([{ type: 'dns', value: 'a.test' }, { type: 'ip', value: '192.0.2.1' }, { type: 'custom', value: 'x' }])).toEqual([
      { type: 'DNS', value: 'a.test' },
      { type: 'IP', value: '192.0.2.1' },
      { type: 'custom', value: 'x' },
    ]);
    expect(formatKeyUsages(0)).toEqual([]);
    expect(formatKeyUsages(1 | 4 | 32)).toEqual(['Digital signature', 'Key encipherment', 'Certificate signing']);
    expect(formatExtendedKeyUsages(['1.3.6.1.5.5.7.3.1', '1.3.6.1.5.5.7.3.2', '1.2.3.4'])).toEqual([
      'TLS server authentication',
      'TLS client authentication',
      '1.2.3.4',
    ]);
    expect(formatSignatureAlgorithm({ name: 'RSASSA-PKCS1-v1_5', hash: { name: 'SHA-256' } })).toBe('RSASSA-PKCS1-v1_5 with SHA-256');
    expect(formatSignatureAlgorithm({ name: 'Ed25519' })).toBe('Ed25519');
    expect(formatSignatureAlgorithm({})).toBe('Unknown');
    expect(formatPublicKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048 })).toEqual({ algorithm: 'RSA', size: '2048 bits' });
    expect(formatPublicKey({ name: 'ECDSA', namedCurve: 'P-384' })).toEqual({ algorithm: 'ECDSA', size: 'P-384' });
    expect(formatPublicKey({ name: 'Ed25519' })).toEqual({ algorithm: 'Ed25519', size: '256-bit' });
    expect(formatAttributeName('1.2.840.113549.1.9.14')).toBe('Extension request');
    expect(formatAttributeName('1.2.3.4')).toBe('1.2.3.4');
  });
});

describe('certificate decoder parsing', () => {
  it('decodes a self-signed certificate', async () => {
    const result = await decodeCertificateInput(SAMPLE_CERTIFICATE_PEM, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok || result.details.kind !== 'certificate') throw new Error('expected a certificate');
    const details = result.details;

    expect(details.subject).toBe('C=US, O=OneApp Test, CN=example.test');
    expect(details.issuer).toBe('C=US, O=OneApp Test, CN=example.test');
    expect(details.version).toBe('v3');
    expect(details.notBefore).toBe('2026-12-15T05:51:59.000Z');
    expect(details.notAfter).toBe('2036-12-12T05:51:59.000Z');
    expect(details.validity.status).toBe('valid');
    expect(details.validity.daysRemaining).toBe(Math.floor((Date.parse(details.notAfter) - NOW.getTime()) / 86_400_000));
    expect(details.serialNumber.hex).toBe('66:56:31:16:BE:B9:10:53:82:4C:E0:84:F7:63:ED:A2:0D:17:66:5F');
    expect(details.serialNumber.decimal).toBe(BigInt('0x66563116beb91053824ce084f763eda20d17665f').toString(10));
    expect(details.signatureAlgorithm).toBe('RSASSA-PKCS1-v1_5 with SHA-256');
    expect(details.publicKey).toEqual({ algorithm: 'RSA', size: '2048 bits' });
    expect(details.sans).toEqual([
      { type: 'DNS', value: 'example.test' },
      { type: 'DNS', value: 'www.example.test' },
      { type: 'IP', value: '203.0.113.10' },
      { type: 'Email', value: 'admin@example.test' },
      { type: 'URI', value: 'https://example.test/' },
    ]);
    expect(details.keyUsage).toEqual(['Digital signature', 'Key encipherment']);
    expect(details.extendedKeyUsage).toEqual(['TLS server authentication', 'TLS client authentication']);
    expect(details.basicConstraints).toEqual({ ca: false, pathLength: null });
    expect(details.selfSigned).toBe(true);
    expect(details.signatureValid).toBe(true);
    expect(details.subjectKeyIdentifier).toMatch(/^[0-9a-f]+$/i);
    expect(details.authorityKeyIdentifier).toMatch(/^[0-9a-f]+$/i);
    expect(details.fingerprints.sha256).toBe('E1:42:2C:89:B3:C7:76:47:D8:66:FA:55:D1:81:A2:6A:FE:17:2E:48:31:A9:7F:3A:9D:11:89:3A:1E:4D:E0:F9');
    expect(details.fingerprints.sha1).toBe('81:49:EA:51:B0:35:A3:4F:CC:53:E0:75:01:39:15:75:08:40:1D:BA');
  });

  it('decodes a CSR with SANs and attributes', async () => {
    const result = await decodeCertificateInput(SAMPLE_CSR_PEM);
    expect(result.ok).toBe(true);
    if (!result.ok || result.details.kind !== 'csr') throw new Error('expected a CSR');
    const details = result.details;

    expect(details.subject).toBe('C=DE, O=OneApp CSR, CN=csr.example.test');
    expect(details.signatureAlgorithm).toBe('RSASSA-PKCS1-v1_5 with SHA-256');
    expect(details.publicKey).toEqual({ algorithm: 'RSA', size: '2048 bits' });
    expect(details.sans).toEqual([
      { type: 'DNS', value: 'csr.example.test' },
      { type: 'IP', value: '198.51.100.7' },
    ]);
    expect(details.attributes).toEqual([{ oid: '1.2.840.113549.1.9.14', name: 'Extension request' }]);
    expect(details.signatureValid).toBe(true);
    expect(details.fingerprints.sha256).toBe('97:36:A3:0B:83:B5:EE:9A:5B:D3:E7:27:DE:A2:8F:E4:90:00:5B:09:6C:EE:DA:9B:E0:D5:2D:E4:3F:C4:B6:25');
  });

  it('accepts raw Base64 DER and surrounding text', async () => {
    const base64 = SAMPLE_CERTIFICATE_PEM.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const raw = await decodeCertificateInput(base64, NOW);
    expect(raw.ok).toBe(true);
    if (raw.ok) expect(raw.details.kind).toBe('certificate');

    const csrBase64 = SAMPLE_CSR_PEM.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const rawCsr = await decodeCertificateInput(csrBase64, NOW);
    expect(rawCsr.ok).toBe(true);
    if (rawCsr.ok) expect(rawCsr.details.kind).toBe('csr');

    const surrounded = await decodeCertificateInput(`Certificate from the proxy:\n\n${SAMPLE_CSR_PEM}\n`, NOW);
    expect(surrounded.ok).toBe(true);
    if (surrounded.ok) expect(surrounded.details.kind).toBe('csr');

    const legacyCsr = await decodeCertificateInput(SAMPLE_CSR_PEM.replace('CERTIFICATE REQUEST', 'NEW CERTIFICATE REQUEST'), NOW);
    expect(legacyCsr.ok).toBe(true);
    if (legacyCsr.ok) expect(legacyCsr.details.kind).toBe('csr');

    const trusted = SAMPLE_CERTIFICATE_PEM.replace('-----BEGIN CERTIFICATE-----', '-----BEGIN TRUSTED CERTIFICATE-----').replace(
      '-----END CERTIFICATE-----',
      '-----END TRUSTED CERTIFICATE-----',
    );
    const trustedResult = await decodeCertificateInput(trusted, NOW);
    expect(trustedResult.ok).toBe(true);
  });

  it('reports clear errors for invalid input', async () => {
    expect((await decodeCertificateInput('')).ok).toBe(false);
    const notPem = await decodeCertificateInput('hello world');
    expect(notPem.ok).toBe(false);
    if (!notPem.ok) expect(notPem.error).toContain('not a PEM block');

    const truncated = await decodeCertificateInput('-----BEGIN CERTIFICATE-----\nAAA=\n-----END CERTIFICATE-----');
    expect(truncated.ok).toBe(false);
    if (!truncated.ok) expect(truncated.error).toContain('Could not parse');

    const tooSmall = await decodeCertificateInput('-----BEGIN CERTIFICATE REQUEST-----\nAAAA\n-----END CERTIFICATE REQUEST-----');
    expect(tooSmall.ok).toBe(false);
  });
});
