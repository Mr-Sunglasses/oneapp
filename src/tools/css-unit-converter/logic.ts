export const CSS_UNITS = ['px', 'rem', 'em', 'pt', 'pc', 'in', 'cm', 'mm', 'q', '%'] as const;
export type CssUnit = (typeof CSS_UNITS)[number];

export const CSS_UNIT_LABELS: Record<CssUnit, string> = {
  px: 'Pixels',
  rem: 'Root em',
  em: 'Element em',
  pt: 'Points',
  pc: 'Picas',
  in: 'Inches',
  cm: 'Centimetres',
  mm: 'Millimetres',
  q: 'Quarter-millimetres',
  '%': 'Percent of base',
};

export type CssContext = {
  /** Root font size in px, used by rem. */
  rootFontSize: number;
  /** Parent font size in px, used by em. */
  parentFontSize: number;
  /** Reference length in px that 100% represents. */
  percentBase: number;
};

export const DEFAULT_CSS_CONTEXT: CssContext = {
  rootFontSize: 16,
  parentFontSize: 16,
  percentBase: 16,
};

export type CssConversionRow = {
  unit: CssUnit;
  value: number;
  formatted: string;
};

export type CssConversionResult =
  | {
      ok: true;
      inputValue: number;
      from: CssUnit;
      px: number;
      rows: CssConversionRow[];
    }
  | { ok: false; error: string };

function pxPerUnit(unit: CssUnit, context: CssContext): number {
  switch (unit) {
    case 'px':
      return 1;
    case 'rem':
      return context.rootFontSize;
    case 'em':
      return context.parentFontSize;
    case 'pt':
      return 96 / 72;
    case 'pc':
      return 16;
    case 'in':
      return 96;
    case 'cm':
      return 96 / 2.54;
    case 'mm':
      return 96 / 25.4;
    case 'q':
      return 96 / 101.6;
    case '%':
      return context.percentBase / 100;
  }
}

/** Format a CSS number with at most 4 decimals and no trailing zeros. */
export function formatCssValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) < 0.00005 ? 0 : value;
  if (Math.abs(normalized) >= 1e15) return normalized.toString();
  let text = normalized.toFixed(4);
  if (text.includes('.')) {
    text = text.replace(/0+$/, '').replace(/\.$/, '');
  }
  return text === '-0' ? '0' : text;
}

function validateContext(context: CssContext): string | null {
  const entries: Array<[string, number]> = [
    ['Root font size', context.rootFontSize],
    ['Parent font size', context.parentFontSize],
    ['Percentage base', context.percentBase],
  ];
  for (const [name, value] of entries) {
    if (!Number.isFinite(value) || value <= 0) {
      return `${name} must be a number greater than zero.`;
    }
  }
  return null;
}

export function convertCssUnits(value: number, from: CssUnit, context: CssContext): CssConversionResult {
  if (!Number.isFinite(value)) return { ok: false, error: 'Enter a valid number.' };
  if (!CSS_UNITS.includes(from)) return { ok: false, error: 'Choose a unit to convert from.' };
  const contextError = validateContext(context);
  if (contextError) return { ok: false, error: contextError };

  const px = value * pxPerUnit(from, context);
  const rows: CssConversionRow[] = CSS_UNITS.map((unit) => {
    const converted = px / pxPerUnit(unit, context);
    return { unit, value: converted, formatted: formatCssValue(converted) };
  });

  return { ok: true, inputValue: value, from, px, rows };
}
