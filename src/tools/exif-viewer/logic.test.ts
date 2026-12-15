import { describe, expect, it } from 'vitest';
import {
  clampQuality,
  describeFileType,
  formatCoordinate,
  formatExifDate,
  formatExposureTime,
  formatFNumber,
  formatFocalLength,
  formatIso,
  formatOrientation,
  formatSizeChange,
  humanizeKey,
  LARGE_IMAGE_BYTES,
  MAX_IMAGE_BYTES,
  normalizeExif,
  strippedFilename,
  validateImageFile,
} from './logic';

describe('exif-viewer logic', () => {
  it('formats GPS coordinates with hemispheres and handles zero', () => {
    expect(formatCoordinate(48.8588443, 'lat')).toBe('48.858844° N');
    expect(formatCoordinate(-33.9, 'lat')).toBe('33.900000° S');
    expect(formatCoordinate(-0.1278, 'lon')).toBe('0.127800° W');
    expect(formatCoordinate(0, 'lon')).toBe('0.000000° E');
    expect(formatCoordinate(Number.NaN, 'lat')).toBe('—');
  });

  it('normalizes GPS from decimal fields and degree arrays', () => {
    const decimal = normalizeExif({ latitude: 51.5007, longitude: -0.1246, altitude: 12.34 });
    expect(decimal.gps).toEqual({
      latitude: 51.5007,
      longitude: -0.1246,
      altitude: 12.34,
      coordinateText: '51.500700° N, 0.124600° W',
    });
    expect(decimal.groups.find((group) => group.id === 'gps')?.entries.map((entry) => entry.label)).toEqual([
      'Latitude',
      'Longitude',
      'Coordinates',
      'Altitude',
    ]);

    const dms = normalizeExif({
      GPSLatitude: [48, 51, 30],
      GPSLatitudeRef: 'N',
      GPSLongitude: [2, 17, 40],
      GPSLongitudeRef: 'W',
    });
    expect(dms.gps?.latitude).toBeCloseTo(48 + 51 / 60 + 30 / 3600, 6);
    expect(dms.gps?.longitude).toBeCloseTo(-(2 + 17 / 60 + 40 / 3600), 6);
    expect(dms.gps?.coordinateText).toContain('° N');
    expect(dms.gps?.coordinateText).toContain('° W');
  });

  it('rejects impossible GPS values', () => {
    expect(normalizeExif({ latitude: 91, longitude: 0 }).gps).toBeNull();
    expect(normalizeExif({ latitude: 0, longitude: 181 }).gps).toBeNull();
    expect(normalizeExif({}).gps).toBeNull();
  });

  it('formats exposure, aperture, ISO, focal length and orientation', () => {
    expect(formatExposureTime(0.004)).toBe('1/250 s');
    expect(formatExposureTime(0.5)).toBe('1/2 s');
    expect(formatExposureTime(2)).toBe('2 s');
    expect(formatExposureTime('1/125')).toBe('1/125 s');
    expect(formatExposureTime(0)).toBeNull();
    expect(formatExposureTime(undefined)).toBeNull();
    expect(formatFNumber(2.8)).toBe('f/2.8');
    expect(formatFNumber(0)).toBeNull();
    expect(formatFocalLength(35)).toBe('35 mm');
    expect(formatIso(100)).toBe('ISO 100');
    expect(formatIso([400])).toBe('ISO 400');
    expect(formatOrientation(1)).toBe('Normal (1)');
    expect(formatOrientation(6)).toBe('Rotated 90° clockwise (6)');
    expect(formatOrientation(99)).toBe('Orientation 99');
  });

  it('parses EXIF dates, ISO dates and Date objects without timezone drift', () => {
    const date = new Date(2024, 4, 1, 9, 5, 6);
    expect(formatExifDate(date)).toBe('2024-05-01 09:05:06');
    expect(formatExifDate('2024:05:01 09:05:06')).toBe('2024-05-01 09:05:06');
    expect(formatExifDate('2024:05:01 09:05:06Z')).toBe('2024-05-01 09:05:06');
    expect(formatExifDate('not a date')).toBe('not a date');
    expect(formatExifDate(new Date('invalid'))).toBeNull();
    expect(formatExifDate('')).toBeNull();
    expect(formatExifDate(null)).toBeNull();
  });

  it('normalizes camera metadata into useful groups and lists remaining raw keys', () => {
    const normalized = normalizeExif(
      {
        Make: 'Canon',
        Model: 'EOS R6',
        LensModel: 'RF24-70mm F2.8',
        ExposureTime: 0.004,
        FNumber: 4,
        ISO: 200,
        FocalLength: 50,
        Orientation: 6,
        DateTimeOriginal: '2024:05:01 09:05:06',
        latitude: 51.5,
        longitude: -0.12,
        CustomVendorTag: 'hello',
      },
      { width: 4000, height: 3000, type: 'image/jpeg' },
    );

    expect(normalized.hasMetadata).toBe(true);
    const group = (id: string) => normalized.groups.find((item) => item.id === id);
    expect(group('camera')?.entries).toEqual(
      expect.arrayContaining([
        { key: 'Make', label: 'Camera make', value: 'Canon' },
        { key: 'Model', label: 'Camera model', value: 'EOS R6' },
        { key: 'LensModel', label: 'Lens model', value: 'RF24-70mm F2.8' },
      ]),
    );
    expect(group('exposure')?.entries).toEqual(
      expect.arrayContaining([
        { key: 'ExposureTime', label: 'Exposure time', value: '1/250 s' },
        { key: 'FNumber', label: 'Aperture', value: 'f/4' },
        { key: 'ISO', label: 'ISO', value: 'ISO 200' },
        { key: 'FocalLength', label: 'Focal length', value: '50 mm' },
      ]),
    );
    expect(group('dates')?.entries).toContainEqual({
      key: 'DateTimeOriginal',
      label: 'Taken',
      value: '2024-05-01 09:05:06',
    });
    expect(group('image')?.entries).toEqual(
      expect.arrayContaining([
        { key: 'FileType', label: 'File type', value: 'JPEG' },
        { key: 'FileDimensions', label: 'Dimensions', value: '4000 × 3000 px' },
        { key: 'Orientation', label: 'Orientation', value: 'Rotated 90° clockwise (6)' },
      ]),
    );
    expect(normalized.rawEntries).toContainEqual({
      key: 'CustomVendorTag',
      label: 'Custom vendor tag',
      value: 'hello',
    });
  });

  it('handles files with no metadata or missing fields gracefully', () => {
    const empty = normalizeExif(undefined, { width: 800, height: 600, type: 'image/png' });
    expect(empty.hasMetadata).toBe(false);
    expect(empty.gps).toBeNull();
    expect(empty.groups.map((group) => group.id)).toEqual(['image']);
    expect(empty.groups[0]?.entries).toEqual([
      { key: 'FileType', label: 'File type', value: 'PNG' },
      { key: 'FileDimensions', label: 'Dimensions', value: '800 × 600 px' },
    ]);
    expect(empty.rawEntries).toEqual([]);

    const partial = normalizeExif({ Make: 'Sony', Model: '   ', ISO: null });
    expect(partial.groups[0]?.entries).toEqual([{ key: 'Make', label: 'Camera make', value: 'Sony' }]);
  });

  it('builds stripped output filenames and describes file types', () => {
    expect(strippedFilename('beach.JPG', 'jpeg')).toBe('beach-no-metadata.jpg');
    expect(strippedFilename('holiday.photo.png', 'webp')).toBe('holiday.photo-no-metadata.webp');
    expect(strippedFilename('photo', 'png')).toBe('photo-no-metadata.png');
    expect(strippedFilename('.jpg', 'jpeg')).toBe('image-no-metadata.jpg');
    expect(describeFileType('image/jpeg')).toBe('JPEG');
    expect(describeFileType('image/heic')).toBe('HEIC');
    expect(describeFileType('', 'photo.webp')).toBe('WebP');
    expect(describeFileType('image/x-custom')).toBe('X-CUSTOM');
  });

  it('humanizes unknown tag keys', () => {
    expect(humanizeKey('GPSLatitude')).toBe('Latitude');
    expect(humanizeKey('ExposureProgram')).toBe('Exposure program');
    expect(humanizeKey('CustomVendorTag')).toBe('Custom vendor tag');
    expect(humanizeKey('some_snake_key')).toBe('Some snake key');
  });

  it('validates image files and clamps quality / size changes', () => {
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: 1024 })).toEqual({ ok: true });
    const large = validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: LARGE_IMAGE_BYTES + 1 });
    expect(large.ok).toBe(true);
    if (large.ok) expect(large.warning).toContain('large image');
    expect(validateImageFile({ name: 'a.jpg', type: 'image/jpeg', size: MAX_IMAGE_BYTES + 1 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 10 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 0 }).ok).toBe(false);
    expect(clampQuality(0)).toBe(1);
    expect(clampQuality(120)).toBe(100);
    expect(clampQuality(Number.NaN)).toBe(90);
    expect(formatSizeChange(1000, 250)).toEqual({ label: '75% smaller', saved: true });
    expect(formatSizeChange(1000, 1500)).toEqual({ label: '50% larger', saved: false });
    expect(formatSizeChange(1000, 1001)).toEqual({ label: 'Same size', saved: false });
  });
});
