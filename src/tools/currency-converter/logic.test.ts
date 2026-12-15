import { describe, expect, it } from 'vitest';
import {
  CURRENCY_LABELS,
  CURRENCY_OPTIONS,
  ECB_CURRENCIES,
  MAX_AMOUNT,
  RATES_UNAVAILABLE_ERROR,
  convertAmount,
  formatAmount,
  formatConversionRate,
  formatConversionSummary,
  formatRate,
  isCurrencyCode,
  normalizeCurrency,
  parseAmountInput,
} from './logic';

const RATES = { EUR: 1, USD: 1.25, JPY: 200, GBP: 0.8 };

describe('currency converter logic', () => {
  it('exposes supported ECB currencies with labels, euro first and sorted', () => {
    expect(ECB_CURRENCIES[0]).toBe('EUR');
    expect(ECB_CURRENCIES).toHaveLength(31);
    expect(isCurrencyCode('USD')).toBe(true);
    expect(isCurrencyCode('XYZ')).toBe(false);
    expect(normalizeCurrency(' usd ')).toBe('USD');
    expect(normalizeCurrency('nope')).toBeNull();
    expect(CURRENCY_OPTIONS).toHaveLength(ECB_CURRENCIES.length);
    expect(CURRENCY_OPTIONS[0]).toEqual({ code: 'EUR', label: 'Euro' });
    expect(new Set(CURRENCY_OPTIONS.map((option) => option.code)).size).toBe(ECB_CURRENCIES.length);
    for (const option of CURRENCY_OPTIONS) {
      expect(option.label).toBe(CURRENCY_LABELS[option.code]);
      expect(option.label.length).toBeGreaterThan(2);
    }
    const nonEuroCodes = CURRENCY_OPTIONS.filter((option) => option.code !== 'EUR').map((option) => option.code);
    expect(nonEuroCodes).toEqual([...nonEuroCodes].sort((left, right) => left.localeCompare(right)));
  });

  it('parses amount input with bounds and friendly errors', () => {
    expect(parseAmountInput('100')).toEqual({ ok: true, value: 100 });
    expect(parseAmountInput(' 12.50 ')).toEqual({ ok: true, value: 12.5 });
    expect(parseAmountInput('0')).toEqual({ ok: true, value: 0 });
    expect(parseAmountInput(String(MAX_AMOUNT))).toEqual({ ok: true, value: MAX_AMOUNT });
    expect(parseAmountInput('')).toEqual({ ok: false, error: 'Enter an amount to convert.' });
    expect(parseAmountInput('abc').ok).toBe(false);
    expect(parseAmountInput('-1').ok).toBe(false);
    expect(parseAmountInput(String(MAX_AMOUNT + 1)).ok).toBe(false);
  });

  it('converts between currencies with EUR as the base rate', () => {
    const usdToEur = convertAmount(100, 'USD', 'EUR', RATES);
    expect(usdToEur.ok).toBe(true);
    if (usdToEur.ok) {
      expect(usdToEur.converted).toBeCloseTo(80, 10);
      expect(usdToEur.rate).toBeCloseTo(0.8, 10);
    }

    const eurToUsd = convertAmount(100, 'EUR', 'USD', RATES);
    expect(eurToUsd.ok).toBe(true);
    if (eurToUsd.ok) {
      expect(eurToUsd.converted).toBeCloseTo(125, 10);
      expect(eurToUsd.rate).toBeCloseTo(1.25, 10);
    }

    const usdToJpy = convertAmount(10, 'usd', 'jpy', RATES);
    expect(usdToJpy.ok).toBe(true);
    if (usdToJpy.ok) {
      expect(usdToJpy.converted).toBeCloseTo(1600, 10);
      expect(usdToJpy.rate).toBeCloseTo(160, 10);
    }

    const zero = convertAmount(0, 'GBP', 'JPY', RATES);
    expect(zero.ok).toBe(true);
    if (zero.ok) expect(zero.converted).toBe(0);

    const same = convertAmount(42, 'EUR', 'EUR', RATES);
    expect(same.ok).toBe(true);
    if (same.ok) {
      expect(same.converted).toBe(42);
      expect(same.rate).toBe(1);
    }
  });

  it('rejects invalid amounts, unsupported currencies and missing rates safely', () => {
    expect(convertAmount(-1, 'USD', 'EUR', RATES).ok).toBe(false);
    expect(convertAmount(Number.NaN, 'USD', 'EUR', RATES).ok).toBe(false);
    expect(convertAmount(Number.POSITIVE_INFINITY, 'USD', 'EUR', RATES).ok).toBe(false);
    expect(convertAmount(MAX_AMOUNT + 1, 'USD', 'EUR', RATES).ok).toBe(false);

    const badCurrency = convertAmount(10, 'USD', 'XYZ', RATES);
    expect(badCurrency).toEqual({ ok: false, error: 'Choose a supported currency.' });

    const missingRate = convertAmount(10, 'USD', 'RON', RATES);
    expect(missingRate).toEqual({ ok: false, error: RATES_UNAVAILABLE_ERROR });

    const badRate = convertAmount(10, 'USD', 'EUR', { EUR: 1, USD: 0 });
    expect(badRate).toEqual({ ok: false, error: RATES_UNAVAILABLE_ERROR });
  });

  it('formats amounts, rates and the copy summary', () => {
    expect(formatAmount(100, 'USD')).toBe('100.00 USD');
    expect(formatAmount(1234.5, 'EUR')).toBe('1,234.50 EUR');
    expect(formatAmount(0.1234, 'GBP')).toBe('0.1234 GBP');
    expect(formatAmount(Number.NaN, 'USD')).toBe('—');

    expect(formatRate(0.92)).toBe('0.92');
    expect(formatRate(1.1735)).toBe('1.1735');
    expect(formatRate(0.0055)).toBe('0.0055');
    expect(formatRate(0.00001234)).toBe('0.000012');

    const result = {
      ok: true as const,
      amount: 100,
      from: 'USD' as const,
      to: 'EUR' as const,
      converted: 80,
      rate: 0.8,
      rateDate: '2026-12-15',
      source: 'European Central Bank' as const,
    };
    expect(formatConversionRate(result)).toBe('1 USD = 0.8 EUR');
    const summary = formatConversionSummary(result);
    expect(summary).toContain('100.00 USD = 80.00 EUR');
    expect(summary).toContain('1 USD = 0.8 EUR');
    expect(summary).toContain('Rate date: 2026-12-15');
    expect(summary).toContain('Source: European Central Bank');
    expect(formatConversionSummary({ ...result, stale: true })).toContain('(cached/stale rates)');
  });
});
