import { describe, expect, it } from 'vitest';
import serverModule, { emailDnsSchema, performEmailDnsCheck, type ResolverLike } from './server';

type FakeRecords = {
  mx?: Array<{ exchange: string; priority: number }>;
  rootTxt?: string[][];
  dmarcTxt?: string[][];
  dkimTxt?: string[][];
};

function fakeResolver(records: FakeRecords = {}, seen: string[] = []): ResolverLike {
  return {
    resolveMx: async (hostname) => {
      seen.push(`MX ${hostname}`);
      if (records.mx) return records.mx;
      return [{ exchange: 'mail.example.com', priority: 10 }];
    },
    resolveTxt: async (hostname) => {
      seen.push(`TXT ${hostname}`);
      if (hostname === 'example.com') {
        return records.rootTxt ?? [['v=spf1 ', 'include:_spf.example.com ', '-all']];
      }
      if (hostname === '_dmarc.example.com') {
        return records.dmarcTxt ?? [['v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com']];
      }
      if (hostname === 'default._domainkey.example.com') {
        return records.dkimTxt ?? [['v=DKIM1; k=rsa; p=AAAA']];
      }
      throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
    },
  };
}

describe('email DNS check handler', () => {
  it('runs MX, SPF, DMARC and DKIM checks and concatenates TXT chunks', async () => {
    const seen: string[] = [];
    const response = await performEmailDnsCheck('  Example.COM ', 'default', fakeResolver({}, seen));
    expect(response.domain).toBe('example.com');
    expect(response.selector).toBe('default');
    expect(response.mx.status).toBe('pass');
    expect(response.mx.records).toEqual([{ exchange: 'mail.example.com', priority: 10 }]);
    expect(response.spf.status).toBe('pass');
    expect(response.spf.records).toEqual(['v=spf1 include:_spf.example.com -all']);
    expect(response.spf.all).toBe('-all');
    expect(response.dmarc.status).toBe('pass');
    expect(response.dmarc.policy).toBe('quarantine');
    expect(response.dmarc.rua).toEqual(['mailto:dmarc@example.com']);
    expect(response.dkim.status).toBe('pass');
    expect(response.dkim.keyType).toBe('rsa');
    expect(response.dkim.keyBytes).toBe(3);
    expect(response.summary).toEqual({ pass: 4, issue: 0, missing: 0, error: 0, skipped: 0 });
    expect(response.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(seen).toContain('TXT default._domainkey.example.com');
  });

  it('skips DKIM when the selector is blank', async () => {
    const seen: string[] = [];
    const response = await performEmailDnsCheck('example.com', '   ', fakeResolver({}, seen));
    expect(response.selector).toBeNull();
    expect(response.dkim.status).toBe('skipped');
    expect(response.dkim.selector).toBeNull();
    expect(response.summary.skipped).toBe(1);
    expect(seen.some((entry) => entry.includes('_domainkey'))).toBe(false);
  });

  it('reports missing records without failing other checks', async () => {
    const response = await performEmailDnsCheck(
      'example.com',
      'default',
      fakeResolver({ rootTxt: [], dmarcTxt: [] }),
    );
    expect(response.mx.status).toBe('pass');
    expect(response.spf.status).toBe('missing');
    expect(response.dmarc.status).toBe('missing');
    expect(response.dkim.status).toBe('pass');
    expect(response.summary.missing).toBe(2);
  });

  it('flags invalid DMARC, SPF issues and missing DKIM keys', async () => {
    const resolver = fakeResolver({
      rootTxt: [['v=spf1 mx']],
      dmarcTxt: [['v=DMARC1; p=bogus; pct=999']],
      dkimTxt: [],
    });
    const response = await performEmailDnsCheck('example.com', 'selector9', resolver);
    expect(response.spf.status).toBe('issue');
    expect(response.spf.issues.join(' ')).toContain('no all mechanism');
    expect(response.dmarc.status).toBe('issue');
    expect(response.dmarc.issues.join(' ')).toContain('p= policy');
    expect(response.dkim.status).toBe('missing');
    expect(response.dkim.selector).toBe('selector9');
    expect(response.dkim.message).toContain('selector9._domainkey.example.com');
  });

  it('flags multiple SPF or DMARC records', async () => {
    const resolver = fakeResolver({
      rootTxt: [['v=spf1 -all'], ['v=spf1 ~all']],
      dmarcTxt: [['v=DMARC1; p=reject'], ['v=DMARC1; p=none']],
    });
    const response = await performEmailDnsCheck('example.com', null, resolver);
    expect(response.spf.status).toBe('issue');
    expect(response.spf.issues.join(' ')).toContain('More than one SPF');
    expect(response.dmarc.status).toBe('issue');
    expect(response.dmarc.issues.join(' ')).toContain('More than one DMARC');
  });

  it('maps DNS errors per check without leaking internals', async () => {
    const resolver: ResolverLike = {
      resolveMx: async () => {
        throw Object.assign(new Error('SERVFAIL internal 10.0.0.7'), { code: 'SERVFAIL' });
      },
      resolveTxt: async (hostname) => {
        if (hostname === 'example.com') throw Object.assign(new Error('timeout 10.0.0.8'), { code: 'ETIMEOUT' });
        if (hostname.startsWith('_dmarc')) throw Object.assign(new Error('refused'), { code: 'REFUSED' });
        throw Object.assign(new Error('no such name'), { code: 'ENOTFOUND' });
      },
    };
    const response = await performEmailDnsCheck('example.com', 'default', resolver);
    expect(response.mx.status).toBe('error');
    expect(response.mx.message).toContain('SERVFAIL');
    expect(response.spf.status).toBe('error');
    expect(response.spf.message).toContain('did not answer');
    expect(response.dmarc.status).toBe('error');
    expect(response.dmarc.message).toContain('refused');
    expect(response.dkim.status).toBe('missing');
    const serialized = JSON.stringify(response);
    expect(serialized).not.toContain('10.0.0.7');
    expect(serialized).not.toContain('10.0.0.8');
  });

  it('treats NXDOMAIN from MX as missing mail records', async () => {
    const resolver = fakeResolver();
    resolver.resolveMx = async () => {
      throw Object.assign(new Error('nxdomain'), { code: 'ENOTFOUND' });
    };
    const response = await performEmailDnsCheck('example.com', 'default', resolver);
    expect(response.mx.status).toBe('missing');
    expect(response.mx.message).toContain('MX');
  });

  it('rejects invalid domains and selectors through the schema', async () => {
    await expect(performEmailDnsCheck('https://example.com', null, fakeResolver())).rejects.toThrow(/domain name/i);
    expect(emailDnsSchema.safeParse({ domain: 'example.com' }).success).toBe(true);
    expect(emailDnsSchema.safeParse({ domain: 'example.com', selector: '' }).success).toBe(true);
    expect(emailDnsSchema.safeParse({ domain: 'example.com', selector: 'default' }).success).toBe(true);
    expect(emailDnsSchema.safeParse({ domain: 'example.com', selector: 'bad.selector' }).success).toBe(false);
    expect(emailDnsSchema.safeParse({ domain: 'example.com:25' }).success).toBe(false);
  });

  it('short-circuits when the signal is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      serverModule.check.handler(
        { domain: 'example.com' },
        { config: { dnsResolvers: [] }, ip: 'unknown', signal: controller.signal } as never,
      ),
    ).rejects.toThrow(/cancelled/);
  });
});
