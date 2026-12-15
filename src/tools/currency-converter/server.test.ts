import { beforeEach, describe, expect, it } from 'vitest';
import { SafeFetchError, type SafeFetchOptions, type SafeFetchResult } from '@/lib/server/safe-fetch';
import {
  CURRENCY_MAX_BYTES,
  CURRENCY_MAX_REDIRECTS,
  CURRENCY_TIMEOUT_MS,
  ECB_RATES_URL,
  RATES_TTL_MS,
  currencyConvertSchema,
  getRates,
  parseEcbRatesXml,
  performConversion,
  resetCurrencyCacheForTests,
  type CurrencyFetcher,
} from './server';

import { RATES_UNAVAILABLE_ERROR } from './logic';
import currencyServer from './server';

function ratesXml(cubes: Array<[string, string]>, time = '2026-12-15'): string {
  const entries = cubes.map(([currency, rate]) => `<Cube currency="${currency}" rate="${rate}"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
  <gesmes:subject>Reference rates</gesmes:subject>
  <gesmes:Sender><gesmes:name>European Central Bank</gesmes:name></gesmes:Sender>
  <Cube>
    <Cube time="${time}">${entries}</Cube>
  </Cube>
</gesmes:Envelope>`;
}

function xmlResult(xml: string, overrides: Partial<SafeFetchResult> = {}): SafeFetchResult {
  return {
    status: 200,
    headers: { 'content-type': 'application/xml' },
    body: new TextEncoder().encode(xml),
    finalUrl: ECB_RATES_URL,
    redirects: [],
    hops: [{ url: ECB_RATES_URL, status: 200 }],
    ...overrides,
  };
}

beforeEach(() => {
  resetCurrencyCacheForTests();
});

describe('ECB rates XML parsing', () => {
  it('parses the date and rates with EUR implicit as 1', () => {
    const parsed = parseEcbRatesXml(ratesXml([['USD', '1.25'], ['JPY', '200.5'], ['GBP', '0.8']]));
    expect(parsed).toEqual({
      date: '2026-12-15',
      rates: { EUR: 1, USD: 1.25, JPY: 200.5, GBP: 0.8 },
    });
  });

  it('rejects malformed or incomplete documents', () => {
    expect(() => parseEcbRatesXml('')).toThrow();
    expect(() => parseEcbRatesXml('not xml')).toThrow();
    expect(() => parseEcbRatesXml('<Cube><Cube time="2026-12-15"></Cube></Cube>')).toThrow();
    expect(() => parseEcbRatesXml('<Cube><Cube></Cube></Cube>')).toThrow();
    expect(() => parseEcbRatesXml(ratesXml([], '2026-12-15'))).toThrow();
    expect(() => parseEcbRatesXml(ratesXml([['USD', '1.25']], '2026-02-30'))).toThrow();
    expect(() => parseEcbRatesXml(ratesXml([['USD', '0']]))).toThrow();
    expect(() => parseEcbRatesXml(ratesXml([['USD', '-1']]))).toThrow();
    expect(() => parseEcbRatesXml(ratesXml([['USD', 'abc']]))).toThrow();
    expect(() => parseEcbRatesXml(ratesXml([['usd', '1.2']]))).toThrow();
  });
});

describe('currency converter server logic', () => {
  it('fetches ECB rates with safeFetch options and converts', async () => {
    let calls = 0;
    let seenUrl = '';
    let seenOptions: SafeFetchOptions | undefined;
    const controller = new AbortController();
    const fetcher: CurrencyFetcher = async (url, options) => {
      calls += 1;
      seenUrl = url;
      seenOptions = options;
      return xmlResult(ratesXml([['USD', '1.25'], ['JPY', '200.5']]));
    };

    const result = await performConversion(
      { amount: 100, from: 'USD', to: 'EUR' },
      {
        fetcher,
        now: () => 1_000_000,
        allowPrivateTargets: true,
        signal: controller.signal,
      },
    );

    expect(calls).toBe(1);
    expect(seenUrl).toBe(ECB_RATES_URL);
    expect(seenOptions).toMatchObject({
      allowPrivateTargets: true,
      maxRedirects: CURRENCY_MAX_REDIRECTS,
      maxBytes: CURRENCY_MAX_BYTES,
      timeoutMs: CURRENCY_TIMEOUT_MS,
      method: 'GET',
    });
    expect(seenOptions?.signal).toBeUndefined();
    expect(result).toEqual({
      ok: true,
      amount: 100,
      from: 'USD',
      to: 'EUR',
      converted: 80,
      rate: 0.8,
      rateDate: '2026-12-15',
      source: 'European Central Bank',
    });
    expect(result).not.toHaveProperty('stale');

    const cross = await performConversion({ amount: 1000, from: 'JPY', to: 'USD' }, { fetcher, now: () => 1_000_000 });
    expect(cross.ok).toBe(true);
    if (cross.ok) {
      expect(cross.converted).toBeCloseTo((1000 / 200.5) * 1.25, 8);
      expect(cross.rate).toBeCloseTo(1.25 / 200.5, 10);
    }
    expect(calls).toBe(1);
  });

  it('reuses the cache within the TTL and refetches after it expires', async () => {
    let now = 1_000_000;
    let calls = 0;
    const fetcher: CurrencyFetcher = async () => {
      calls += 1;
      const usd = calls === 1 ? '1.25' : '1.5';
      const time = calls === 1 ? '2026-12-15' : '2026-12-16';
      return xmlResult(ratesXml([['USD', usd]], time));
    };

    const first = await performConversion({ amount: 100, from: 'USD', to: 'EUR' }, { fetcher, now: () => now });
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.converted).toBe(80);
    expect(calls).toBe(1);

    now += RATES_TTL_MS - 1;
    const cached = await performConversion({ amount: 100, from: 'USD', to: 'EUR' }, { fetcher, now: () => now });
    expect(calls).toBe(1);
    expect(cached.ok).toBe(true);
    if (cached.ok) {
      expect(cached.converted).toBe(80);
      expect(cached.rateDate).toBe('2026-12-15');
      expect(cached).not.toHaveProperty('stale');
    }

    now += 1;
    const refreshed = await performConversion({ amount: 100, from: 'USD', to: 'EUR' }, { fetcher, now: () => now });
    expect(calls).toBe(2);
    expect(refreshed.ok).toBe(true);
    if (refreshed.ok) {
      expect(refreshed.converted).toBeCloseTo(100 / 1.5, 10);
      expect(refreshed.rateDate).toBe('2026-12-16');
      expect(refreshed).not.toHaveProperty('stale');
    }
  });

  it('serves stale cached rates when a refresh fails', async () => {
    let now = 5_000_000;
    let calls = 0;
    let mode: 'ok' | 'throw' | 'http' | 'invalid' = 'ok';
    const fetcher: CurrencyFetcher = async () => {
      calls += 1;
      if (mode === 'throw') throw new SafeFetchError('Blocked address: 10.0.0.5', 'blocked-address');
      if (mode === 'http') return xmlResult('Service Unavailable', { status: 503 });
      if (mode === 'invalid') return xmlResult('<broken>');
      return xmlResult(ratesXml([['USD', '1.25']]));
    };

    const first = await performConversion({ amount: 100, from: 'USD', to: 'EUR' }, { fetcher, now: () => now });
    expect(first.ok).toBe(true);
    expect(calls).toBe(1);

    now += RATES_TTL_MS;
    for (const nextMode of ['throw', 'http', 'invalid'] as const) {
      mode = nextMode;
      const stale = await performConversion({ amount: 100, from: 'USD', to: 'EUR' }, { fetcher, now: () => now });
      expect(stale.ok).toBe(true);
      if (stale.ok) {
        expect(stale.stale).toBe(true);
        expect(stale.converted).toBe(80);
        expect(stale.rateDate).toBe('2026-12-15');
      }
      expect(JSON.stringify(stale)).not.toContain('10.0.0.5');
    }
    expect(calls).toBe(4);
  });

  it('returns a safe failure without cache on HTTP, network and parse errors', async () => {
    const failingCases: Array<() => Promise<SafeFetchResult>> = [
      async () => xmlResult('nope', { status: 503 }),
      async () => {
        throw new SafeFetchError('Blocked address: 10.0.0.5', 'blocked-address');
      },
      async () => xmlResult('<broken>'),
      async () => xmlResult(ratesXml([], '2026-12-15')),
    ];

    for (const fetcher of failingCases) {
      resetCurrencyCacheForTests();
      const result = await performConversion(
        { amount: 100, from: 'USD', to: 'EUR' },
        { fetcher, now: () => 1_000_000, allowPrivateTargets: false },
      );
      expect(result).toEqual({ ok: false, error: RATES_UNAVAILABLE_ERROR });
      expect(JSON.stringify(result)).not.toContain('10.0.0.5');
      expect(JSON.stringify(result)).not.toContain('nope');
    }
  });

  it('returns a safe failure when a requested currency is missing from the rates', async () => {
    const fetcher: CurrencyFetcher = async () => xmlResult(ratesXml([['USD', '1.25']]));
    const result = await performConversion(
      { amount: 100, from: 'USD', to: 'RON' },
      { fetcher, now: () => 1_000_000 },
    );
    expect(result).toEqual({ ok: false, error: RATES_UNAVAILABLE_ERROR });
  });

  it('dedupes concurrent fetches with an in-flight promise', async () => {
    let calls = 0;
    let resolveFetch: ((result: SafeFetchResult) => void) | undefined;
    const fetcher: CurrencyFetcher = () => {
      calls += 1;
      return new Promise<SafeFetchResult>((resolve) => {
        resolveFetch = resolve;
      });
    };

    const first = performConversion({ amount: 100, from: 'USD', to: 'EUR' }, { fetcher, now: () => 1_000_000 });
    const second = performConversion({ amount: 200, from: 'USD', to: 'EUR' }, { fetcher, now: () => 1_000_000 });
    expect(calls).toBe(1);
    resolveFetch?.(xmlResult(ratesXml([['USD', '2']])));
    const [firstResult, secondResult] = await Promise.all([first, second]);

    expect(calls).toBe(1);
    expect(firstResult.ok).toBe(true);
    expect(secondResult.ok).toBe(true);
    if (firstResult.ok) expect(firstResult.converted).toBe(50);
    if (secondResult.ok) expect(secondResult.converted).toBe(100);
  });

  it('does not bind the shared in-flight fetch to one caller signal', async () => {
    let calls = 0;
    let resolveFetch: ((result: SafeFetchResult) => void) | undefined;
    const fetcher: CurrencyFetcher = async (_url, options) => {
      calls += 1;
      expect(options.signal).toBeUndefined();
      return new Promise<SafeFetchResult>((resolve) => {
        resolveFetch = resolve;
      });
    };
    const controller = new AbortController();
    const first = getRates({ fetcher, now: () => 1_000_000, signal: controller.signal });
    const second = getRates({ fetcher, now: () => 1_000_000 });
    expect(calls).toBe(1);

    controller.abort();
    expect(await first).toEqual({ ok: false });
    resolveFetch?.(xmlResult(ratesXml([['USD', '2']])));
    const secondResult = await second;
    expect(secondResult.ok).toBe(true);
    if (secondResult.ok) expect(secondResult.rates.rates.USD).toBe(2);
    expect(calls).toBe(1);

    const cached = await getRates({ fetcher, now: () => 1_000_000 });
    expect(cached.ok).toBe(true);
    expect(calls).toBe(1);
  });

  it('resets the module cache for tests', async () => {
    let calls = 0;
    const fetcher: CurrencyFetcher = async () => {
      calls += 1;
      return xmlResult(ratesXml([['USD', '1.25']]));
    };
    const now = () => 1_000_000;
    await getRates({ fetcher, now });
    await getRates({ fetcher, now });
    expect(calls).toBe(1);
    resetCurrencyCacheForTests();
    await getRates({ fetcher, now });
    expect(calls).toBe(2);
  });

  it('validates the convert schema and wires the server action', () => {
    expect(currencyConvertSchema.safeParse({ amount: 100, from: 'USD', to: 'EUR' }).success).toBe(true);
    expect(currencyConvertSchema.safeParse({ amount: 0, from: 'EUR', to: 'JPY' }).success).toBe(true);
    expect(currencyConvertSchema.safeParse({ amount: -1, from: 'USD', to: 'EUR' }).success).toBe(false);
    expect(currencyConvertSchema.safeParse({ amount: 1e16, from: 'USD', to: 'EUR' }).success).toBe(false);
    expect(currencyConvertSchema.safeParse({ amount: Number.NaN, from: 'USD', to: 'EUR' }).success).toBe(false);
    expect(currencyConvertSchema.safeParse({ amount: '100', from: 'USD', to: 'EUR' }).success).toBe(false);
    expect(currencyConvertSchema.safeParse({ amount: 100, from: 'usd', to: 'EUR' }).success).toBe(false);
    expect(currencyConvertSchema.safeParse({ amount: 100, from: 'USD', to: 'XYZ' }).success).toBe(false);
    expect(currencyConvertSchema.safeParse({ from: 'USD', to: 'EUR' }).success).toBe(false);

    expect(Object.keys(currencyServer)).toEqual(['convert']);
    expect(currencyServer.convert?.schema).toBe(currencyConvertSchema);
    expect(typeof currencyServer.convert?.handler).toBe('function');
  });
});
