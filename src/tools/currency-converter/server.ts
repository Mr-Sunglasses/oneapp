import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { safeFetch, type SafeFetchOptions, type SafeFetchResult } from '@/lib/server/safe-fetch';
import type { ServerToolContext, ServerToolModule } from '../_server';
import {
  convertAmount,
  ECB_CURRENCIES,
  MAX_AMOUNT,
  normalizeCurrency,
  RATES_SOURCE,
  RATES_UNAVAILABLE_ERROR,
  type CurrencyCode,
  type CurrencyConvertResponse,
} from './logic';

export const ECB_RATES_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
export const RATES_TTL_MS = 12 * 60 * 60 * 1000;
export const CURRENCY_MAX_BYTES = 256 * 1024;
export const CURRENCY_TIMEOUT_MS = 8000;
export const CURRENCY_MAX_REDIRECTS = 3;

export type CurrencyFetcher = (url: string, options: SafeFetchOptions) => Promise<SafeFetchResult>;

export type EcbRates = {
  date: string;
  /** Units per 1 EUR, including EUR: 1. */
  rates: Record<string, number>;
};

export type CurrencyConvertInput = {
  amount: number;
  from: CurrencyCode;
  to: CurrencyCode;
};

export const currencyConvertSchema = z.object({
  amount: z
    .number({ error: 'Enter an amount to convert.' })
    .finite()
    .min(0, 'Enter zero or a positive amount.')
    .max(MAX_AMOUNT, 'Enter an amount up to 1,000,000,000,000,000.'),
  from: z.enum(ECB_CURRENCIES, { error: 'Choose a supported currency.' }),
  to: z.enum(ECB_CURRENCIES, { error: 'Choose a supported currency.' }),
});

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseAttributeValue: false,
  parseTagValue: false,
  processEntities: false,
  trimValues: true,
});

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function findDatedCube(node: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findDatedCube(item);
      if (found) return found;
    }
    return null;
  }
  const record = asRecord(node);
  if (!record) return null;
  if (typeof record['@_time'] === 'string') return record;
  for (const value of Object.values(record)) {
    const found = findDatedCube(value);
    if (found) return found;
  }
  return null;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Parse the ECB daily reference rates XML into a date and a rates map.
 * Throws on malformed or incomplete documents; callers turn that into a safe
 * upstream error.
 */
export function parseEcbRatesXml(xml: string): EcbRates {
  if (typeof xml !== 'string' || !xml.trim()) throw new Error('Empty rates XML');
  let parsed: unknown;
  try {
    parsed = xmlParser.parse(xml);
  } catch {
    throw new Error('Invalid rates XML');
  }
  const timeCube = findDatedCube(parsed);
  if (!timeCube) throw new Error('Missing rates date');
  const date = String(timeCube['@_time']).trim();
  if (!isValidDate(date)) throw new Error('Invalid rates date');

  const rawEntries = timeCube.Cube;
  const entries = rawEntries === undefined ? [] : Array.isArray(rawEntries) ? rawEntries : [rawEntries];
  const rates: Record<string, number> = { EUR: 1 };
  let count = 0;
  for (const entry of entries) {
    const record = asRecord(entry);
    if (!record) throw new Error('Invalid rate entry');
    const rawCurrency = record['@_currency'];
    const rawRate = record['@_rate'];
    if (typeof rawCurrency !== 'string' || !/^[A-Z]{3}$/.test(rawCurrency)) {
      throw new Error('Invalid rate currency');
    }
    if (typeof rawRate !== 'string' && typeof rawRate !== 'number') {
      throw new Error('Invalid rate value');
    }
    const value = Number(String(rawRate).trim());
    if (!Number.isFinite(value) || value <= 0) throw new Error('Invalid rate value');
    if (rawCurrency !== 'EUR') {
      rates[rawCurrency] = value;
      count += 1;
    }
  }
  if (count === 0) throw new Error('No rates found');
  return { date, rates };
}

type RatesCacheEntry = { rates: EcbRates; fetchedAt: number };

const ratesCache = new Map<string, RatesCacheEntry>();
const inFlightRates = new Map<string, Promise<RatesCacheEntry | null>>();

export type RatesOptions = {
  fetcher?: CurrencyFetcher;
  now?: () => number;
  allowPrivateTargets?: boolean;
  signal?: AbortSignal;
  sourceUrl?: string;
};

export type RatesLookupResult =
  | { ok: true; rates: EcbRates; stale: boolean }
  | { ok: false };

export function resetCurrencyCacheForTests(): void {
  ratesCache.clear();
  inFlightRates.clear();
}

/** Resolve with the shared promise unless this caller's own signal aborts first. */
function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T | null> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(null);
  return new Promise<T | null>((resolve) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      resolve(null);
    };
    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => finish(value),
      () => finish(null),
    );
  });
}

async function fetchRatesEntry(sourceUrl: string, options: RatesOptions): Promise<RatesCacheEntry | null> {
  if (options.signal?.aborted) return null;

  let promise = inFlightRates.get(sourceUrl);
  if (!promise) {
    const fetcher = options.fetcher ?? safeFetch;
    const now = options.now ?? Date.now;
    promise = (async (): Promise<RatesCacheEntry | null> => {
      try {
        const response = await fetcher(sourceUrl, {
          allowPrivateTargets: options.allowPrivateTargets ?? false,
          maxRedirects: CURRENCY_MAX_REDIRECTS,
          maxBytes: CURRENCY_MAX_BYTES,
          timeoutMs: CURRENCY_TIMEOUT_MS,
          method: 'GET',
        });
        if (response.status < 200 || response.status >= 300) return null;
        const xml = new TextDecoder().decode(response.body);
        const rates = parseEcbRatesXml(xml);
        const entry: RatesCacheEntry = { rates, fetchedAt: now() };
        ratesCache.set(sourceUrl, entry);
        return entry;
      } catch {
        return null;
      }
    })();

    const shared = promise;
    inFlightRates.set(sourceUrl, shared);
    const cleanup = () => {
      if (inFlightRates.get(sourceUrl) === shared) inFlightRates.delete(sourceUrl);
    };
    shared.then(cleanup, cleanup);
  }

  return raceWithSignal(promise, options.signal);
}

/**
 * Return daily ECB rates from the module cache when fresh, otherwise fetch
 * once (deduplicating concurrent requests). If the refresh fails, an older
 * cached copy is returned marked stale; without any cache, fail safely.
 */
export async function getRates(options: RatesOptions = {}): Promise<RatesLookupResult> {
  const sourceUrl = options.sourceUrl ?? ECB_RATES_URL;
  const now = options.now ?? Date.now;
  const cached = ratesCache.get(sourceUrl);
  if (cached && now() - cached.fetchedAt < RATES_TTL_MS) {
    return { ok: true, rates: cached.rates, stale: false };
  }

  const fresh = await fetchRatesEntry(sourceUrl, options);
  if (fresh) return { ok: true, rates: fresh.rates, stale: false };

  const fallback = ratesCache.get(sourceUrl);
  if (fallback) return { ok: true, rates: fallback.rates, stale: true };
  return { ok: false };
}

export async function performConversion(
  input: CurrencyConvertInput,
  options: RatesOptions = {},
): Promise<CurrencyConvertResponse> {
  const from = normalizeCurrency(input.from);
  const to = normalizeCurrency(input.to);
  if (!from || !to) return { ok: false, error: 'Choose a supported currency.' };

  const ratesResult = await getRates(options);
  if (!ratesResult.ok) return { ok: false, error: RATES_UNAVAILABLE_ERROR };

  const conversion = convertAmount(input.amount, from, to, ratesResult.rates.rates);
  if (!conversion.ok) return { ok: false, error: conversion.error };

  const success = {
    ok: true as const,
    amount: input.amount,
    from,
    to,
    converted: conversion.converted,
    rate: conversion.rate,
    rateDate: ratesResult.rates.date,
    source: RATES_SOURCE,
  };
  return ratesResult.stale ? { ...success, stale: true } : success;
}

const convert = {
  schema: currencyConvertSchema,
  async handler(input: CurrencyConvertInput, { config, signal }: ServerToolContext): Promise<CurrencyConvertResponse> {
    return performConversion(input, {
      allowPrivateTargets: config.allowPrivateTargets,
      signal,
    });
  },
};

const serverModule: ServerToolModule = { convert };
export default serverModule;
