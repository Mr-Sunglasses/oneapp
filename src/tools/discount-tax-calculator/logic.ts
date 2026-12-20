export type Parsed = { ok: true; value: number } | { ok: false; error: string };

/** Parse a user-typed amount: accepts "12,50" (comma decimal) and "1,234.50" (thousands). */
export function parseAmount(input: string, label = 'an amount'): Parsed {
  const trimmed = input.trim().replace(/[\s\u00a0]/g, '');
  if (!trimmed) return { ok: false, error: `Enter ${label}.` };
  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const cleaned = commaCount === 1 && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return { ok: false, error: `Enter a valid number for ${label}.` };
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, error: `Enter a valid number for ${label}.` };
  return { ok: true, value };
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type DiscountInput = {
  price: number;
  /** Percent discounts applied one after another, e.g. 20 then 10 = 28% total. */
  discounts: number[];
  /** Optional sales tax added after the discount. */
  taxPercent: number;
};

export type DiscountResult =
  | {
      ok: true;
      steps: Array<{ percent: number; saved: number; priceAfter: number }>;
      discounted: number;
      saved: number;
      effectivePercent: number;
      tax: number;
      final: number;
    }
  | { ok: false; error: string };

export function calculateDiscount(input: DiscountInput): DiscountResult {
  if (!Number.isFinite(input.price) || input.price < 0) return { ok: false, error: 'Price must be zero or more.' };
  if (!Number.isFinite(input.taxPercent) || input.taxPercent < 0 || input.taxPercent > 100) return { ok: false, error: 'Tax must be between 0 and 100%.' };
  let current = input.price;
  const steps: Array<{ percent: number; saved: number; priceAfter: number }> = [];
  for (const percent of input.discounts) {
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) return { ok: false, error: 'Each discount must be between 0 and 100%.' };
    const saved = current * (percent / 100);
    current -= saved;
    steps.push({ percent, saved: round2(saved), priceAfter: round2(current) });
  }
  const discounted = current;
  const saved = input.price - discounted;
  const tax = discounted * (input.taxPercent / 100);
  return {
    ok: true,
    steps,
    discounted: round2(discounted),
    saved: round2(saved),
    effectivePercent: input.price > 0 ? Math.round((saved / input.price) * 10000) / 100 : 0,
    tax: round2(tax),
    final: round2(discounted + tax),
  };
}

export type TaxDirection = 'add' | 'remove';

export type TaxResult = { ok: true; net: number; tax: number; gross: number; splitHalf: number } | { ok: false; error: string };

/**
 * Add tax to a net (tax-exclusive) price, or remove it from a gross
 * (tax-inclusive) price. `splitHalf` is half the tax, for regimes that show
 * two equal parts on the bill (for example India's CGST + SGST).
 */
export function calculateTax(amount: number, taxPercent: number, direction: TaxDirection): TaxResult {
  if (!Number.isFinite(amount) || amount < 0) return { ok: false, error: 'Amount must be zero or more.' };
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) return { ok: false, error: 'Tax rate must be between 0 and 100%.' };
  const rate = taxPercent / 100;
  const net = direction === 'add' ? amount : amount / (1 + rate);
  const gross = direction === 'add' ? amount * (1 + rate) : amount;
  const tax = gross - net;
  return { ok: true, net: round2(net), tax: round2(tax), gross: round2(gross), splitHalf: round2(tax / 2) };
}

/** What original price gives this sale price after `percent` off? */
export function originalFromSale(salePrice: number, percent: number): Parsed {
  if (!Number.isFinite(salePrice) || salePrice < 0) return { ok: false, error: 'Sale price must be zero or more.' };
  if (!Number.isFinite(percent) || percent < 0 || percent >= 100) return { ok: false, error: 'Discount must be at least 0% and under 100%.' };
  return { ok: true, value: round2(salePrice / (1 - percent / 100)) };
}

export function formatMoney(value: number, currency = 'USD'): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return value.toFixed(2);
  }
}
