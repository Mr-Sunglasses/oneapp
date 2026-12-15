export const UNIT_CATEGORY_IDS = ['length', 'mass', 'temperature', 'area', 'volume', 'speed', 'time', 'data', 'pressure'] as const;
export type UnitCategoryId = (typeof UNIT_CATEGORY_IDS)[number];

export type UnitDef = {
  id: string;
  name: string;
  symbol: string;
  /** For linear units: how many base units one of this unit equals. */
  factor?: number;
  toBase?: (value: number) => number;
  fromBase?: (value: number) => number;
};

export type UnitCategoryDef = {
  id: UnitCategoryId;
  name: string;
  baseSymbol: string;
  defaultFrom: string;
  defaultTo: string;
  units: UnitDef[];
};

function linear(id: string, name: string, symbol: string, factor: number): UnitDef {
  return { id, name, symbol, factor };
}

const TEMPERATURE: UnitDef[] = [
  { id: 'celsius', name: 'Celsius', symbol: '°C', toBase: (v) => v, fromBase: (v) => v },
  { id: 'fahrenheit', name: 'Fahrenheit', symbol: '°F', toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (v * 9) / 5 + 32 },
  { id: 'kelvin', name: 'Kelvin', symbol: 'K', toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
];

export const UNIT_CATEGORIES: Record<UnitCategoryId, UnitCategoryDef> = {
  length: {
    id: 'length',
    name: 'Length',
    baseSymbol: 'm',
    defaultFrom: 'kilometer',
    defaultTo: 'mile',
    units: [
      linear('millimeter', 'Millimetre', 'mm', 0.001),
      linear('centimeter', 'Centimetre', 'cm', 0.01),
      linear('meter', 'Metre', 'm', 1),
      linear('kilometer', 'Kilometre', 'km', 1000),
      linear('inch', 'Inch', 'in', 0.0254),
      linear('foot', 'Foot', 'ft', 0.3048),
      linear('yard', 'Yard', 'yd', 0.9144),
      linear('mile', 'Mile', 'mi', 1609.344),
      linear('nautical-mile', 'Nautical mile', 'nmi', 1852),
    ],
  },
  mass: {
    id: 'mass',
    name: 'Mass',
    baseSymbol: 'g',
    defaultFrom: 'kilogram',
    defaultTo: 'pound',
    units: [
      linear('milligram', 'Milligram', 'mg', 0.001),
      linear('gram', 'Gram', 'g', 1),
      linear('kilogram', 'Kilogram', 'kg', 1000),
      linear('tonne', 'Tonne', 't', 1_000_000),
      linear('ounce', 'Ounce', 'oz', 28.349523125),
      linear('pound', 'Pound', 'lb', 453.59237),
      linear('stone', 'Stone', 'st', 6350.29318),
    ],
  },
  temperature: { id: 'temperature', name: 'Temperature', baseSymbol: '°C', defaultFrom: 'celsius', defaultTo: 'fahrenheit', units: TEMPERATURE },
  area: {
    id: 'area',
    name: 'Area',
    baseSymbol: 'm²',
    defaultFrom: 'square-meter',
    defaultTo: 'square-foot',
    units: [
      linear('square-millimeter', 'Square millimetre', 'mm²', 1e-6),
      linear('square-centimeter', 'Square centimetre', 'cm²', 1e-4),
      linear('square-meter', 'Square metre', 'm²', 1),
      linear('hectare', 'Hectare', 'ha', 10_000),
      linear('square-kilometer', 'Square kilometre', 'km²', 1_000_000),
      linear('square-inch', 'Square inch', 'in²', 0.00064516),
      linear('square-foot', 'Square foot', 'ft²', 0.09290304),
      linear('square-yard', 'Square yard', 'yd²', 0.83612736),
      linear('acre', 'Acre', 'ac', 4046.8564224),
      linear('square-mile', 'Square mile', 'mi²', 2_589_988.110336),
    ],
  },
  volume: {
    id: 'volume',
    name: 'Volume',
    baseSymbol: 'L',
    defaultFrom: 'liter',
    defaultTo: 'us-gallon',
    units: [
      linear('milliliter', 'Millilitre', 'mL', 0.001),
      linear('liter', 'Litre', 'L', 1),
      linear('cubic-meter', 'Cubic metre', 'm³', 1000),
      linear('teaspoon', 'Teaspoon (US)', 'tsp', 0.00492892159375),
      linear('tablespoon', 'Tablespoon (US)', 'tbsp', 0.01478676478125),
      linear('fluid-ounce', 'Fluid ounce (US)', 'fl oz', 0.0295735295625),
      linear('cup', 'Cup (US)', 'cup', 0.2365882365),
      linear('pint', 'Pint (US)', 'pt', 0.473176473),
      linear('quart', 'Quart (US)', 'qt', 0.946352946),
      linear('us-gallon', 'Gallon (US)', 'gal', 3.785411784),
    ],
  },
  speed: {
    id: 'speed',
    name: 'Speed',
    baseSymbol: 'm/s',
    defaultFrom: 'kilometer-per-hour',
    defaultTo: 'mile-per-hour',
    units: [
      linear('meter-per-second', 'Metre per second', 'm/s', 1),
      linear('kilometer-per-hour', 'Kilometre per hour', 'km/h', 1 / 3.6),
      linear('mile-per-hour', 'Mile per hour', 'mph', 0.44704),
      linear('knot', 'Knot', 'kn', 1852 / 3600),
      linear('foot-per-second', 'Foot per second', 'ft/s', 0.3048),
    ],
  },
  time: {
    id: 'time',
    name: 'Time',
    baseSymbol: 's',
    defaultFrom: 'hour',
    defaultTo: 'minute',
    units: [
      linear('millisecond', 'Millisecond', 'ms', 0.001),
      linear('second', 'Second', 's', 1),
      linear('minute', 'Minute', 'min', 60),
      linear('hour', 'Hour', 'h', 3600),
      linear('day', 'Day', 'd', 86_400),
      linear('week', 'Week', 'wk', 604_800),
    ],
  },
  data: {
    id: 'data',
    name: 'Digital storage',
    baseSymbol: 'byte',
    defaultFrom: 'megabyte',
    defaultTo: 'mebibyte',
    units: [
      linear('bit', 'Bit', 'bit', 1 / 8),
      linear('byte', 'Byte', 'B', 1),
      linear('kilobyte', 'Kilobyte (1000)', 'kB', 1000),
      linear('megabyte', 'Megabyte (1000²)', 'MB', 1_000_000),
      linear('gigabyte', 'Gigabyte (1000³)', 'GB', 1_000_000_000),
      linear('terabyte', 'Terabyte (1000⁴)', 'TB', 1_000_000_000_000),
      linear('kibibyte', 'Kibibyte (1024)', 'KiB', 1024),
      linear('mebibyte', 'Mebibyte (1024²)', 'MiB', 1_048_576),
      linear('gibibyte', 'Gibibyte (1024³)', 'GiB', 1_073_741_824),
      linear('tebibyte', 'Tebibyte (1024⁴)', 'TiB', 1_099_511_627_776),
    ],
  },
  pressure: {
    id: 'pressure',
    name: 'Pressure',
    baseSymbol: 'Pa',
    defaultFrom: 'bar',
    defaultTo: 'psi',
    units: [
      linear('pascal', 'Pascal', 'Pa', 1),
      linear('kilopascal', 'Kilopascal', 'kPa', 1000),
      linear('bar', 'Bar', 'bar', 100_000),
      linear('psi', 'Pound per square inch', 'psi', 6894.757293168),
      linear('atmosphere', 'Atmosphere', 'atm', 101_325),
      linear('mmHg', 'Millimetre of mercury', 'mmHg', 133.322387415),
    ],
  },
};

export type UnitConversion = { ok: true; value: number; formatted: string; from: UnitDef; to: UnitDef } | { ok: false; error: string };

function toBase(unit: UnitDef, value: number): number {
  return unit.toBase ? unit.toBase(value) : value * (unit.factor ?? 1);
}

function fromBase(unit: UnitDef, value: number): number {
  return unit.fromBase ? unit.fromBase(value) : value / (unit.factor ?? 1);
}

export function formatUnitValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-6)) {
    return value.toExponential(6).replace(/(\.\d*?)0+e/, '$1e').replace(/\.e/, 'e');
  }
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: abs >= 1000 ? 4 : abs >= 1 ? 6 : 10,
  }).format(value);
}

export function convertUnit(value: number, categoryId: UnitCategoryId, fromId: string, toId: string): UnitConversion {
  const category = UNIT_CATEGORIES[categoryId];
  if (!category) return { ok: false, error: 'Unknown unit category.' };
  const from = category.units.find((unit) => unit.id === fromId);
  const to = category.units.find((unit) => unit.id === toId);
  if (!from || !to) return { ok: false, error: 'Choose units from the selected category.' };
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a valid number.' };
  const result = fromBase(to, toBase(from, value));
  if (!Number.isFinite(result)) return { ok: false, error: 'That value is out of range.' };
  return { ok: true, value: result, formatted: formatUnitValue(result), from, to };
}

export function parseUnitInput(input: string): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: 'Enter a value to convert.' };
  const commaCount = (trimmed.match(/,/g) ?? []).length;
  const cleaned = commaCount === 1 && !trimmed.includes('.') ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a valid number, for example 12.5.' };
  return { ok: true, value };
}

/** Returns the select value even when no stored state exists yet. */
export function isUnitInCategory(categoryId: string, unitId: string): boolean {
  return UNIT_CATEGORY_IDS.includes(categoryId as UnitCategoryId) && Boolean(UNIT_CATEGORIES[categoryId as UnitCategoryId].units.find((unit) => unit.id === unitId));
}
