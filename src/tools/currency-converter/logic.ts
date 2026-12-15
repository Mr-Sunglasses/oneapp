export const ECB_CURRENCIES = [
  'EUR',
  'USD',
  'JPY',
  'BGN',
  'CZK',
  'DKK',
  'GBP',
  'HUF',
  'PLN',
  'RON',
  'SEK',
  'CHF',
  'ISK',
  'NOK',
  'TRY',
  'AUD',
  'BRL',
  'CAD',
  'CNY',
  'HKD',
  'IDR',
  'ILS',
  'INR',
  'KRW',
  'MXN',
  'MYR',
  'NZD',
  'PHP',
  'SGD',
  'THB',
  'ZAR',
] as const;

export type CurrencyCode = (typeof ECB_CURRENCIES)[number];

export const CURRENCY_LABELS: Record<CurrencyCode, string> = {
  EUR: 'Euro',
  USD: 'US dollar',
  JPY: 'Japanese yen',
  BGN: 'Bulgarian lev',
  CZK: 'Czech koruna',
  DKK: 'Danish krone',
  GBP: 'British pound',
  HUF: 'Hungarian forint',
  PLN: 'Polish złoty',
  RON: 'Romanian leu',
  SEK: 'Swedish krona',
  CHF: 'Swiss franc',
  ISK: 'Icelandic króna',
  NOK: 'Norwegian krone',
  TRY: 'Turkish lira',
  AUD: 'Australian dollar',
  BRL: 'Brazilian real',
  CAD: 'Canadian dollar',
  CNY: 'Chinese yuan',
  HKD: 'Hong Kong dollar',
  IDR: 'Indonesian rupiah',
  ILS: 'Israeli new shekel',
  INR: 'Indian rupee',
  KRW: 'South Korean won',
  MXN: 'Mexican peso',
  MYR: 'Malaysian ringgit',
  NZD: 'New Zealand dollar',
  PHP: 'Philippine peso',
  SGD: 'Singapore dollar',
  THB: 'Thai baht',
  ZAR: 'South African rand',
};

/** UI order: euro first, then alphabetical by currency code. */
export const CURRENCY_OPTIONS: ReadonlyArray<{ code: CurrencyCode; label: string }> = [...ECB_CURRENCIES]
  .sort((left, right) => {
    if (left === 'EUR') return -1;
    if (right === 'EUR') return 1;
    return left.localeCompare(right);
  })
  .map((code) => ({ code, label: CURRENCY_LABELS[code] }));

export const DEFAULT_AMOUNT = 100;
export const DEFAULT_FROM: CurrencyCode = 'USD';
export const DEFAULT_TO: CurrencyCode = 'EUR';
export const MAX_AMOUNT = 1e15;
export const RATES_SOURCE = 'European Central Bank' as const;
export const RATES_UNAVAILABLE_ERROR = 'Exchange rates are temporarily unavailable. Try again later.';

export type ExchangeRates = Record<string, number>;

export type CurrencyConvertSuccess = {
  ok: true;
  amount: number;
  from: CurrencyCode;
  to: CurrencyCode;
  converted: number;
  rate: number;
  rateDate: string;
  source: typeof RATES_SOURCE;
  stale?: boolean;
};

export type CurrencyConvertFailure = {
  ok: false;
  error: string;
};

export type CurrencyConvertResponse = CurrencyConvertSuccess | CurrencyConvertFailure;

export function isCurrencyCode(value: string): value is CurrencyCode {
  return (ECB_CURRENCIES as readonly string[]).includes(value);
}

/** Normalise a three-letter currency code, returning null when unsupported. */
export function normalizeCurrency(input: string): CurrencyCode | null {
  const code = input.trim().toUpperCase();
  return isCurrencyCode(code) ? code : null;
}

export type AmountParseResult = { ok: true; value: number } | { ok: false; error: string };

export function parseAmountInput(input: string): AmountParseResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter an amount to convert.' };
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a valid number.' };
  if (value < 0) return { ok: false, error: 'Enter zero or a positive amount.' };
  if (value > MAX_AMOUNT) return { ok: false, error: 'Enter an amount up to 1,000,000,000,000,000.' };
  return { ok: true, value };
}

export type ConversionResult =
  | { ok: true; converted: number; rate: number }
  | { ok: false; error: string };

function rateFor(currency: CurrencyCode, rates: ExchangeRates): number | null {
  if (currency === 'EUR') return 1;
  const value = rates[currency];
  if (value === undefined || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

/**
 * Convert between two supported currencies. Rates are units per 1 EUR, so
 * amount / rate(from) * rate(to) gives the converted amount.
 */
export function convertAmount(
  amount: number,
  from: string,
  to: string,
  rates: ExchangeRates,
): ConversionResult {
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
    return { ok: false, error: 'Enter an amount between 0 and 1,000,000,000,000,000.' };
  }
  const fromCode = normalizeCurrency(from);
  const toCode = normalizeCurrency(to);
  if (!fromCode || !toCode) {
    return { ok: false, error: 'Choose a supported currency.' };
  }
  const fromRate = rateFor(fromCode, rates);
  const toRate = rateFor(toCode, rates);
  if (fromRate === null || toRate === null) {
    return { ok: false, error: RATES_UNAVAILABLE_ERROR };
  }
  const rate = toRate / fromRate;
  const converted = (amount / fromRate) * toRate;
  if (!Number.isFinite(rate) || !Number.isFinite(converted)) {
    return { ok: false, error: RATES_UNAVAILABLE_ERROR };
  }
  return { ok: true, converted, rate };
}

function fractionDigitsForAmount(value: number): number {
  const abs = Math.abs(value);
  if (abs > 0 && abs < 1) return 4;
  return 2;
}

/** Format an amount in a currency with grouping and magnitude-aware decimals. */
export function formatAmount(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  const digits = fractionDigitsForAmount(value);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
  return `${formatted} ${currency}`;
}

/** Format a unit rate, showing extra precision for very small values. */
export function formatRate(rate: number): string {
  if (!Number.isFinite(rate)) return '—';
  const abs = Math.abs(rate);
  const maximumFractionDigits = abs > 0 && abs < 0.01 ? 6 : 4;
  return new Intl.NumberFormat('en-US', { maximumFractionDigits }).format(rate);
}

export function formatConversionRate(result: Pick<CurrencyConvertSuccess, 'from' | 'to' | 'rate'>): string {
  return `1 ${result.from} = ${formatRate(result.rate)} ${result.to}`;
}

export function formatConversionSummary(result: CurrencyConvertSuccess): string {
  return [
    `${formatAmount(result.amount, result.from)} = ${formatAmount(result.converted, result.to)}`,
    formatConversionRate(result),
    `Rate date: ${result.rateDate}`,
    `Source: ${result.source}${result.stale ? ' (cached/stale rates)' : ''}`,
  ].join('\n');
}
