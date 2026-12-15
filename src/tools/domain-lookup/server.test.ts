import { describe, expect, it } from 'vitest';
import { performDomainLookup, type RdapFetcher, type RdapFetchOptions } from './server';

const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

function fetcherReturning(status: number, body: unknown): RdapFetcher {
  return async () => ({ status, body: encode(body) });
}

describe('domain lookup handler', () => {
  it('requests rdap.org with bounded limits and parses a successful response', async () => {
    let seenUrl = '';
    let seenOptions: RdapFetchOptions | undefined;
    const fetcher: RdapFetcher = async (url, options) => {
      seenUrl = url;
      seenOptions = options;
      return {
        status: 200,
        body: encode({
          ldhName: 'EXAMPLE.COM',
          status: ['active'],
          events: [{ eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' }],
          nameservers: [{ ldhName: 'A.IANA-SERVERS.NET' }],
          entities: [
            {
              handle: '376',
              roles: ['registrar'],
              vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]],
            },
          ],
        }),
      };
    };

    const response = await performDomainLookup('  Example.COM ', fetcher, { allowPrivateTargets: false });
    expect(seenUrl).toBe('https://rdap.org/domain/example.com');
    expect(seenOptions).toEqual({
      allowPrivateTargets: false,
      maxRedirects: 5,
      maxBytes: 512 * 1024,
      timeoutMs: 8000,
      signal: undefined,
    });
    expect(response.found).toBe(true);
    if (response.found) {
      expect(response.data.name).toBe('example.com');
      expect(response.data.registrar?.name).toBe('Example Registrar');
      expect(response.data.nameservers).toEqual(['a.iana-servers.net']);
    }
    expect(response.elapsedMs).toBeGreaterThanOrEqual(0);
  });

  it('reports a missing domain on 404 without leaking details', async () => {
    const response = await performDomainLookup('missing.example', fetcherReturning(404, { errorCode: 404, title: 'Not Found' }));
    expect(response.found).toBe(false);
    if (!response.found) {
      expect(response.name).toBe('missing.example');
      expect(response.message).toContain('No RDAP data');
      expect(response.message).not.toContain('errorCode');
    }
  });

  it('rejects invalid domain input before making a request', async () => {
    let called = false;
    const fetcher: RdapFetcher = async () => {
      called = true;
      return { status: 200, body: encode({}) };
    };
    await expect(performDomainLookup('https://example.com/path', fetcher)).rejects.toThrow(/domain name/i);
    expect(called).toBe(false);
  });

  it('maps upstream failures, timeouts and blocked addresses to safe messages', async () => {
    const failing = await performDomainLookup('example.com', async () => {
      throw Object.assign(new Error('connect ECONNREFUSED 10.0.0.5'), { code: 'network' });
    });
    expect(failing.found).toBe(false);
    if (!failing.found) expect(failing.message).not.toContain('10.0.0.5');

    const blocked = await performDomainLookup('example.com', async () => {
      throw Object.assign(new Error('Blocked address: 127.0.0.1'), { code: 'blocked-address' });
    });
    expect(blocked.found).toBe(false);
    if (!blocked.found) {
      expect(blocked.message).toContain('blocked');
      expect(blocked.message).not.toContain('127.0.0.1');
    }

    const timeout = await performDomainLookup('example.com', async () => {
      throw Object.assign(new Error('Request timed out'), { code: 'timeout' });
    });
    expect(timeout.found).toBe(false);
    if (!timeout.found) expect(timeout.message).toContain('did not answer in time');
  });

  it('handles HTTP errors, non-JSON bodies and unexpected JSON shapes', async () => {
    const httpError = await performDomainLookup('example.com', fetcherReturning(503, {}));
    expect(httpError.found).toBe(false);
    if (!httpError.found) expect(httpError.message).toContain('HTTP 503');

    const notJson = await performDomainLookup('example.com', async () => ({
      status: 200,
      body: new TextEncoder().encode('<html>not json</html>'),
    }));
    expect(notJson.found).toBe(false);
    if (!notJson.found) expect(notJson.message).toContain('not valid JSON');

    const unexpected = await performDomainLookup('example.com', fetcherReturning(200, { errorCode: 500 }));
    expect(unexpected.found).toBe(false);
    if (!unexpected.found) expect(unexpected.message).toContain('did not return domain registration data');
  });
});
