export type Dimension = 'mass' | 'volume' | 'count';

export type UnitDef = { id: string; label: string; dimension: Dimension; /** Size in the dimension's base unit (g, ml, item). */ factor: number };

export const UNITS: UnitDef[] = [
  { id: 'g', label: 'g', dimension: 'mass', factor: 1 },
  { id: 'kg', label: 'kg', dimension: 'mass', factor: 1000 },
  { id: 'oz', label: 'oz', dimension: 'mass', factor: 28.349523125 },
  { id: 'lb', label: 'lb', dimension: 'mass', factor: 453.59237 },
  { id: 'ml', label: 'ml', dimension: 'volume', factor: 1 },
  { id: 'l', label: 'L', dimension: 'volume', factor: 1000 },
  { id: 'floz', label: 'fl oz (US)', dimension: 'volume', factor: 29.5735295625 },
  { id: 'gal', label: 'gal (US)', dimension: 'volume', factor: 3785.411784 },
  { id: 'item', label: 'items', dimension: 'count', factor: 1 },
];

const UNIT_BY_ID = new Map(UNITS.map((unit) => [unit.id, unit]));

export function getUnit(id: string): UnitDef | undefined {
  return UNIT_BY_ID.get(id);
}

/** The reference quantity unit prices are shown "per". */
export type Reference = { id: string; label: string; dimension: Dimension; base: number };

export const REFERENCES: Reference[] = [
  { id: '100g', label: '100 g', dimension: 'mass', base: 100 },
  { id: 'kg', label: 'kg', dimension: 'mass', base: 1000 },
  { id: 'oz', label: 'oz', dimension: 'mass', base: 28.349523125 },
  { id: 'lb', label: 'lb', dimension: 'mass', base: 453.59237 },
  { id: '100ml', label: '100 ml', dimension: 'volume', base: 100 },
  { id: 'l', label: 'L', dimension: 'volume', base: 1000 },
  { id: 'floz', label: 'fl oz', dimension: 'volume', base: 29.5735295625 },
  { id: 'item', label: 'item', dimension: 'count', base: 1 },
];

export function referencesFor(dimension: Dimension): Reference[] {
  return REFERENCES.filter((ref) => ref.dimension === dimension);
}

export function defaultReference(dimension: Dimension): Reference {
  const id = dimension === 'mass' ? 'kg' : dimension === 'volume' ? 'l' : 'item';
  return REFERENCES.find((ref) => ref.id === id)!;
}

export type Item = { label: string; price: number; quantity: number; unitId: string; packs: number };

export type RankedItem = {
  index: number;
  label: string;
  total: number;
  /** Price per the chosen reference quantity. */
  unitPrice: number;
  /** 0 for the cheapest; e.g. 12.5 means 12.5% more per unit than the cheapest. */
  percentMore: number;
  best: boolean;
};

export type CompareResult =
  | { ok: true; dimension: Dimension; ranked: RankedItem[]; savingsPerReference: number }
  | { ok: false; error: string };

export function validateItem(item: Item, position: number): string | null {
  const name = item.label.trim() || `Option ${position}`;
  if (!Number.isFinite(item.price) || item.price < 0) return `${name}: price must be zero or more.`;
  if (!Number.isFinite(item.quantity) || item.quantity <= 0) return `${name}: size must be more than zero.`;
  if (!Number.isFinite(item.packs) || item.packs < 1 || !Number.isInteger(item.packs)) return `${name}: pack count must be a whole number of 1 or more.`;
  if (!getUnit(item.unitId)) return `${name}: pick a unit.`;
  return null;
}

/**
 * Rank items by price per reference quantity. Every item must use the same
 * kind of unit (all weights, all volumes or all counts).
 */
export function compareItems(items: Item[], referenceId?: string): CompareResult {
  if (items.length < 2) return { ok: false, error: 'Add at least two options to compare.' };
  for (const [i, item] of items.entries()) {
    const error = validateItem(item, i + 1);
    if (error) return { ok: false, error };
  }
  const dimension = getUnit(items[0]!.unitId)!.dimension;
  if (items.some((item) => getUnit(item.unitId)!.dimension !== dimension)) {
    return { ok: false, error: 'Mixed units: compare weights with weights, volumes with volumes, or counts with counts.' };
  }
  const reference = REFERENCES.find((ref) => ref.id === referenceId && ref.dimension === dimension) ?? defaultReference(dimension);
  const priced = items.map((item, index) => {
    const baseQuantity = item.quantity * getUnit(item.unitId)!.factor * item.packs;
    return { index, label: item.label.trim() || `Option ${index + 1}`, total: item.price, unitPrice: (item.price / baseQuantity) * reference.base };
  });
  const cheapest = Math.min(...priced.map((item) => item.unitPrice));
  const priciest = Math.max(...priced.map((item) => item.unitPrice));
  const ranked = priced
    .map((item) => ({
      ...item,
      percentMore: cheapest > 0 ? ((item.unitPrice - cheapest) / cheapest) * 100 : item.unitPrice > 0 ? Infinity : 0,
      best: Math.abs(item.unitPrice - cheapest) < 1e-9,
    }))
    .sort((a, b) => a.unitPrice - b.unitPrice || a.index - b.index);
  return { ok: true, dimension, ranked, savingsPerReference: priciest - cheapest };
}

/** Unit prices are often fractions of a cent, so show up to 4 significant decimals for small values. */
export function formatUnitPrice(value: number, currency = 'USD'): string {
  if (!Number.isFinite(value)) return '—';
  const digits = value !== 0 && Math.abs(value) < 1 ? 4 : 2;
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: digits }).format(value);
  } catch {
    return value.toFixed(digits);
  }
}
