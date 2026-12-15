export type ScanResult = { rawValue: string; format: string };

/** Supported by both the native BarcodeDetector and the ZXing WASM polyfill. */
export const BARCODE_FORMATS = [
  'qr_code',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'itf',
  'codabar',
  'data_matrix',
  'pdf417',
  'aztec',
] as const;

const FORMAT_LABELS: Record<string, string> = {
  qr_code: 'QR code',
  ean_13: 'EAN-13',
  ean_8: 'EAN-8',
  upc_a: 'UPC-A',
  upc_e: 'UPC-E',
  code_128: 'Code 128',
  code_39: 'Code 39',
  code_93: 'Code 93',
  itf: 'ITF',
  codabar: 'Codabar',
  data_matrix: 'Data Matrix',
  pdf417: 'PDF417',
  aztec: 'Aztec',
  unknown: 'Barcode',
};

export function formatBarcodeLabel(format: string | undefined): string {
  const key = (format ?? '').toLowerCase();
  return FORMAT_LABELS[key] ?? (format ? format.replace(/_/g, ' ').toUpperCase() : 'Barcode');
}

/** Deduplicate camera frames: the same code appears dozens of times per second. */
export function mergeScanResults(existing: ScanResult[], incoming: ScanResult[], limit = 20): ScanResult[] {
  const seen = new Set(existing.map((item) => `${item.format}:${item.rawValue}`));
  const merged = existing.slice(0, limit);
  if (merged.length >= limit) return merged;
  for (const item of incoming) {
    const value = item.rawValue.trim();
    if (!value) continue;
    const key = `${item.format}:${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ rawValue: value, format: item.format || 'unknown' });
    if (merged.length >= limit) break;
  }
  return merged;
}

export function isProbablyUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim());
}

export function canUseCamera(secureContext: boolean, hasMediaDevices: boolean): boolean {
  return secureContext && hasMediaDevices;
}
