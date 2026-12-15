export type BarcodeFormatId =
  | 'ean13'
  | 'ean8'
  | 'upca'
  | 'code128'
  | 'code39'
  | 'datamatrix'
  | 'pdf417';

export type BarcodeBackground = 'white' | 'transparent';

export type BarcodeFormatInfo = {
  id: BarcodeFormatId;
  bcid: string;
  label: string;
  description: string;
  hint: string;
  placeholder: string;
  /** Two-dimensional symbols ignore human-readable text options. */
  is2d: boolean;
};

export const BARCODE_FORMATS: Record<BarcodeFormatId, BarcodeFormatInfo> = {
  ean13: {
    id: 'ean13',
    bcid: 'ean13',
    label: 'EAN-13',
    description: 'Retail product barcode used worldwide.',
    hint: 'Enter 12 or 13 digits. If you enter 12, the check digit is calculated for you.',
    placeholder: '590123412345',
    is2d: false,
  },
  ean8: {
    id: 'ean8',
    bcid: 'ean8',
    label: 'EAN-8',
    description: 'Compact retail barcode for small packages.',
    hint: 'Enter 7 or 8 digits. If you enter 7, the check digit is calculated for you.',
    placeholder: '9638507',
    is2d: false,
  },
  upca: {
    id: 'upca',
    bcid: 'upca',
    label: 'UPC-A',
    description: 'North American retail product barcode.',
    hint: 'Enter 11 or 12 digits. If you enter 11, the check digit is calculated for you.',
    placeholder: '03600029145',
    is2d: false,
  },
  code128: {
    id: 'code128',
    bcid: 'code128',
    label: 'Code 128',
    description: 'Dense general-purpose barcode for letters and numbers.',
    hint: 'Supports printable ASCII text, up to 120 characters, such as invoice numbers, SKUs or labels.',
    placeholder: 'INV-2026-001',
    is2d: false,
  },
  code39: {
    id: 'code39',
    bcid: 'code39',
    label: 'Code 39',
    description: 'Simple alphanumeric barcode used in logistics and asset tags.',
    hint: 'Capital letters, digits, spaces and - . $ / + % only, up to 120 characters. Lowercase is converted to uppercase.',
    placeholder: 'ABC-123',
    is2d: false,
  },
  datamatrix: {
    id: 'datamatrix',
    bcid: 'datamatrix',
    label: 'Data Matrix',
    description: 'Small square 2D code for parts, labels and documents.',
    hint: 'Enter up to about 2,000 characters of text.',
    placeholder: 'https://example.com',
    is2d: true,
  },
  pdf417: {
    id: 'pdf417',
    bcid: 'pdf417',
    label: 'PDF417',
    description: 'Stacked 2D barcode for tickets, IDs and shipping labels.',
    hint: 'Enter up to about 1,800 characters of text.',
    placeholder: 'Boarding pass 24A',
    is2d: true,
  },
};

export const BARCODE_FORMAT_LIST: BarcodeFormatInfo[] = [
  BARCODE_FORMATS.ean13,
  BARCODE_FORMATS.ean8,
  BARCODE_FORMATS.upca,
  BARCODE_FORMATS.code128,
  BARCODE_FORMATS.code39,
  BARCODE_FORMATS.datamatrix,
  BARCODE_FORMATS.pdf417,
];

export type BarcodeValidation = { ok: true; text: string } | { ok: false; error: string };

/** Long linear barcodes become enormous and can freeze the main thread. */
export const MAX_LINEAR_BARCODE_CHARS = 120;

type NumericSpec = { label: string; bodyLength: number; fullLength: number };

const NUMERIC_SPECS: Partial<Record<BarcodeFormatId, NumericSpec>> = {
  ean13: { label: 'EAN-13', bodyLength: 12, fullLength: 13 },
  ean8: { label: 'EAN-8', bodyLength: 7, fullLength: 8 },
  upca: { label: 'UPC-A', bodyLength: 11, fullLength: 12 },
};

/** GS1 check digit: weight 3 on the rightmost body digit, then alternate 1/3. */
export function gtinCheckDigit(body: string): number {
  let sum = 0;
  let weight = 3;
  for (let index = body.length - 1; index >= 0; index -= 1) {
    sum += Number(body[index]) * weight;
    weight = weight === 3 ? 1 : 3;
  }
  return (10 - (sum % 10)) % 10;
}

function validateNumeric(format: BarcodeFormatId, input: string): BarcodeValidation {
  const spec = NUMERIC_SPECS[format];
  if (!spec) return { ok: false, error: 'Unknown numeric barcode format.' };
  const digits = input.replace(/[\s-]/g, '');
  if (digits.length === 0) return { ok: false, error: `Enter the ${spec.label} digits.` };
  if (!/^\d+$/.test(digits)) {
    return { ok: false, error: `${spec.label} uses digits only.` };
  }
  if (digits.length === spec.bodyLength) {
    const check = gtinCheckDigit(digits);
    return { ok: true, text: `${digits}${check}` };
  }
  if (digits.length === spec.fullLength) {
    const expected = gtinCheckDigit(digits.slice(0, spec.bodyLength));
    const actual = Number(digits[digits.length - 1]);
    if (expected !== actual) {
      return {
        ok: false,
        error: `Incorrect check digit. ${spec.label} should end in ${expected}, or enter ${spec.bodyLength} digits and let it be calculated.`,
      };
    }
    return { ok: true, text: digits };
  }
  return {
    ok: false,
    error: `${spec.label} needs ${spec.bodyLength} or ${spec.fullLength} digits (you entered ${digits.length}).`,
  };
}

/** Normalise user input and reject values that the barcode format cannot encode. */
export function validateBarcode(format: BarcodeFormatId, input: string): BarcodeValidation {
  if (NUMERIC_SPECS[format]) return validateNumeric(format, input);
  const text = input.trim();
  if (text.length === 0) return { ok: false, error: 'Enter the text or number to encode.' };

  if (format === 'code128') {
    if (text.length > MAX_LINEAR_BARCODE_CHARS) {
      return { ok: false, error: `Code 128 supports up to ${MAX_LINEAR_BARCODE_CHARS} characters.` };
    }
    if (/[^\x20-\x7e]/.test(text)) {
      return { ok: false, error: 'Code 128 supports printable ASCII characters only.' };
    }
    return { ok: true, text };
  }

  if (format === 'code39') {
    if (text.length > MAX_LINEAR_BARCODE_CHARS) {
      return { ok: false, error: `Code 39 supports up to ${MAX_LINEAR_BARCODE_CHARS} characters.` };
    }
    const upper = text.toUpperCase();
    if (!/^[0-9A-Z .\-$/+%]+$/.test(upper)) {
      return {
        ok: false,
        error: 'Code 39 supports capital letters, digits, spaces and - . $ / + % only.',
      };
    }
    return { ok: true, text: upper };
  }

  if (format === 'datamatrix') {
    if (text.length > 2000) {
      return { ok: false, error: 'Data Matrix supports up to about 2,000 characters.' };
    }
    return { ok: true, text };
  }

  if (format === 'pdf417') {
    if (text.length > 1800) {
      return { ok: false, error: 'PDF417 supports up to about 1,800 characters.' };
    }
    return { ok: true, text };
  }

  return { ok: true, text };
}

export function clampScale(value: number): number {
  if (!Number.isFinite(value)) return 2;
  return Math.min(4, Math.max(1, Math.round(value)));
}

export function clampHeight(value: number): number {
  if (!Number.isFinite(value)) return 12;
  return Math.min(40, Math.max(4, Math.round(value)));
}

export type BarcodeSettings = {
  format: BarcodeFormatId;
  text: string;
  scale: number;
  height: number;
  includeText: boolean;
  background: BarcodeBackground;
};

export type BarcodeRenderOptions = {
  bcid: string;
  text: string;
  scale: number;
  height: number;
  includetext?: boolean;
  guardwhitespace?: boolean;
  backgroundcolor?: string;
  barcolor?: string;
  textcolor?: string;
};

export function barcodeOptions(settings: BarcodeSettings): BarcodeRenderOptions {
  const format = BARCODE_FORMATS[settings.format];
  const options: BarcodeRenderOptions = {
    bcid: format.bcid,
    text: settings.text,
    scale: clampScale(settings.scale),
    height: clampHeight(settings.height),
    barcolor: '000000',
    textcolor: '000000',
  };
  if (!format.is2d) {
    options.includetext = settings.includeText;
    options.guardwhitespace = true;
  }
  if (settings.background === 'white') options.backgroundcolor = 'FFFFFF';
  return options;
}

export function barcodeOutputName(format: BarcodeFormatId, text: string, extension: 'png' | 'svg'): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return `${format}-${slug || 'code'}.${extension}`;
}

/** Turn bwip-js errors into messages that make sense to someone typing a code. */
export function barcodeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/badCheckDigit/i.test(raw)) {
    return 'Incorrect check digit. Enter the shorter number so it can be calculated, or fix the last digit.';
  }
  if (/code39badCharacter/i.test(raw)) {
    return 'Code 39 supports capital letters, digits, spaces and - . $ / + % only.';
  }
  if (/bwipp\.[^:]*badCharacter/i.test(raw)) {
    return 'That text contains characters this barcode format cannot encode.';
  }
  if (/unrecognized option|unknown option/i.test(raw)) {
    return 'One of the selected options is not supported for this barcode format.';
  }
  const cleaned = raw
    .replace(/^Error:\s*/i, '')
    .replace(/^bwip-js:\s*/i, '')
    .replace(/^bwipp\.[^:]+\s*:?\s*/i, '')
    .trim();
  return cleaned || 'That value could not be encoded as a barcode. Try changing the format or shortening the text.';
}
