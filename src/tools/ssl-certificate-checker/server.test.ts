import { describe, expect, it } from 'vitest';
import {
  performCertificateCheck,
  sslCheckSchema,
  type LookupLike,
  type TlsConnectionResult,
  type TlsConnector,
  type TlsConnectorOptions,
} from './server';

const NOW = Date.parse('2026-01-01T00:00:00Z');

const PEER: TlsConnectionResult = {
  authorized: true,
  subject: { CN: 'example.com', O: 'Example Inc' },
  issuer: { CN: 'R11', O: "Let's Encrypt" },
  validFrom: '2025-12-01T00:00:00Z',
  validTo: '2026-03-01T00:00:00Z',
  serialNumber: '03:AB:CD',
  fingerprint256: 'AA:BB:CC',
  subjectAltNames: ['example.com'],
  protocol: 'TLSv1.3',
  cipher: 'TLS_AES_128_GCM_SHA256',
  chainLength: 2,
};

const publicLookup: LookupLike = async () => [{ address: '93.184.216.34', family: 4 }];

function connectorReturning(peer: TlsConnectionResult = PEER): { connector: TlsConnector; calls: Array<{ address: string; options: TlsConnectorOptions }> } {
  const calls: Array<{ address: string; options: TlsConnectorOptions }> = [];
  const connector: TlsConnector = async (address, options) => {
    calls.push({ address, options });
    return peer;
  };
  return { connector, calls };
}

describe('SSL certificate checker handler', () => {
  it('resolves the host, connects to the validated address and reports the certificate', async () => {
    const { connector, calls } = connectorReturning();
    const signal = new AbortController().signal;
    const response = await performCertificateCheck(' Example.COM ', connector, {
      lookup: publicLookup,
      now: NOW,
      signal,
      timeoutMs: 5000,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.address).toBe('93.184.216.34');
    expect(calls[0]?.options).toMatchObject({ host: 'example.com', timeoutMs: 5000, signal });
    expect(response.ok).toBe(true);
    if (response.ok) {
      expect(response.host).toBe('example.com');
      expect(response.status).toBe('valid');
      expect(response.certificate.issuerOrganization).toBe("Let's Encrypt");
      expect(response.certificate.subjectAltNames).toEqual(['example.com']);
      expect(response.elapsedMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('blocks private and reserved addresses before opening a socket', async () => {
    const { connector, calls } = connectorReturning();
    const response = await performCertificateCheck('internal.example', connector, {
      lookup: async () => [{ address: '10.1.2.3', family: 4 }],
      now: NOW,
    });
    expect(calls).toHaveLength(0);
    expect(response.ok).toBe(false);
    if (!response.ok) {
      expect(response.message).toContain('private or reserved');
      expect(response.message).not.toContain('10.1.2.3');
    }
  });

  it('blocks when any resolved address is private, not only the first one', async () => {
    const { connector, calls } = connectorReturning();
    const response = await performCertificateCheck('mixed.example', connector, {
      lookup: async () => [
        { address: '93.184.216.34', family: 4 },
        { address: '192.168.1.10', family: 4 },
      ],
      now: NOW,
    });
    expect(calls).toHaveLength(0);
    expect(response.ok).toBe(false);
  });

  it('allows private targets only when explicitly configured', async () => {
    const { connector, calls } = connectorReturning();
    const response = await performCertificateCheck('internal.example', connector, {
      lookup: async () => [{ address: '10.1.2.3', family: 4 }],
      allowPrivateTargets: true,
      now: NOW,
    });
    expect(calls).toHaveLength(1);
    expect(response.ok).toBe(true);
  });

  it('reports resolution failures without leaking details', async () => {
    const { connector, calls } = connectorReturning();
    const response = await performCertificateCheck('missing.example', connector, {
      lookup: async () => {
        throw Object.assign(new Error('getaddrinfo ENOTFOUND 10.0.0.9'), { code: 'ENOTFOUND' });
      },
      now: NOW,
    });
    expect(calls).toHaveLength(0);
    expect(response.ok).toBe(false);
    if (!response.ok) {
      expect(response.message).toBe('The hostname could not be resolved.');
      expect(JSON.stringify(response)).not.toContain('10.0.0.9');
    }

    const empty = await performCertificateCheck('empty.example', connector, {
      lookup: async () => [],
      now: NOW,
    });
    expect(empty.ok).toBe(false);
  });

  it('maps connector errors to safe, specific messages', async () => {
    const timeout = await performCertificateCheck('example.com', async () => {
      throw Object.assign(new Error('connect ETIMEDOUT'), { code: 'ETIMEDOUT' });
    }, { lookup: publicLookup, now: NOW });
    expect(timeout.ok).toBe(false);
    if (!timeout.ok) expect(timeout.message).toContain('TLS handshake in time');

    const refused = await performCertificateCheck('example.com', async () => {
      throw Object.assign(new Error('connect ECONNREFUSED 1.2.3.4:443'), { code: 'ECONNREFUSED' });
    }, { lookup: publicLookup, now: NOW });
    expect(refused.ok).toBe(false);
    if (!refused.ok) {
      expect(refused.message).toContain('refused');
      expect(refused.message).not.toContain('1.2.3.4');
    }
  });

  it('rejects invalid hostnames before resolving', async () => {
    const { connector, calls } = connectorReturning();
    await expect(
      performCertificateCheck('https://example.com:8443/status', connector, { lookup: publicLookup, now: NOW }),
    ).rejects.toThrow(/hostname/i);
    expect(calls).toHaveLength(0);
  });

  it('validates input with the shared schema', () => {
    expect(sslCheckSchema.safeParse({ host: 'example.com' }).success).toBe(true);
    expect(sslCheckSchema.safeParse({ host: 'https://example.com' }).success).toBe(false);
    expect(sslCheckSchema.safeParse({ host: 'example.com:443' }).success).toBe(false);
    expect(sslCheckSchema.safeParse({ host: '' }).success).toBe(false);
  });
});
