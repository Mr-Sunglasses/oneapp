import { describe, expect, it } from 'vitest';
import { canUseCamera, formatBarcodeLabel, isProbablyUrl, mergeScanResults } from './logic';

describe('scanner logic', () => {
  it('deduplicates repeated camera detections', () => {
    const first = mergeScanResults([], [
      { rawValue: 'https://example.com', format: 'qr_code' },
      { rawValue: 'https://example.com', format: 'qr_code' },
      { rawValue: '  ', format: 'qr_code' },
    ]);
    expect(first).toEqual([{ rawValue: 'https://example.com', format: 'qr_code' }]);

    const second = mergeScanResults(first, [
      { rawValue: 'https://example.com', format: 'qr_code' },
      { rawValue: '4006381333931', format: 'ean_13' },
    ]);
    expect(second).toHaveLength(2);
  });

  it('caps stored results', () => {
    const existing = Array.from({ length: 3 }, (_, index) => ({ rawValue: `v${index}`, format: 'qr_code' }));
    const incoming = [{ rawValue: 'v3', format: 'qr_code' }];
    expect(mergeScanResults(existing, incoming, 3)).toHaveLength(3);
  });

  it('labels formats and recognises URLs', () => {
    expect(formatBarcodeLabel('ean_13')).toBe('EAN-13');
    expect(formatBarcodeLabel(undefined)).toBe('Barcode');
    expect(formatBarcodeLabel('custom_symbology')).toBe('CUSTOM SYMBOLOGY');
    expect(isProbablyUrl('https://example.com/x')).toBe(true);
    expect(isProbablyUrl('not a url')).toBe(false);
  });

  it('requires HTTPS and a media API for camera scanning', () => {
    expect(canUseCamera(true, true)).toBe(true);
    expect(canUseCamera(false, true)).toBe(false);
    expect(canUseCamera(true, false)).toBe(false);
  });
});
