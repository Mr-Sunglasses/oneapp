export type FileLike = { name: string; type: string; size: number };

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 12 * 1024 * 1024;
export { MAX_DECODED_PIXELS as MAX_STRIP_PIXELS } from '@/lib/image-dimensions';

export type StripFormat = 'jpeg' | 'webp' | 'png';

export const STRIP_FORMATS: Record<StripFormat, { id: StripFormat; label: string; mime: string; extension: string; lossy: boolean }> = {
  jpeg: { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg', extension: 'jpg', lossy: true },
  webp: { id: 'webp', label: 'WebP', mime: 'image/webp', extension: 'webp', lossy: true },
  png: { id: 'png', label: 'PNG', mime: 'image/png', extension: 'png', lossy: false },
};

export type MetadataEntry = { key: string; label: string; value: string };
export type MetadataGroup = { id: string; title: string; entries: MetadataEntry[] };
export type GpsInfo = { latitude: number; longitude: number; altitude: number | null; coordinateText: string };
export type NormalizedMetadata = {
  groups: MetadataGroup[];
  rawEntries: MetadataEntry[];
  gps: GpsInfo | null;
  hasMetadata: boolean;
};

export type ImageInfo = { width: number | null; height: number | null; type: string };

interface GpsLike {
  latitude?: unknown;
  longitude?: unknown;
  altitude?: unknown;
  GPSLatitude?: unknown;
  GPSLongitude?: unknown;
  GPSLatitudeRef?: unknown;
  GPSLongitudeRef?: unknown;
  GPSAltitude?: unknown;
}

const GROUP_FIELDS: Array<{ id: string; title: string; keys: string[] }> = [
  {
    id: 'camera',
    title: 'Camera',
    keys: ['Make', 'Model', 'LensMake', 'LensModel', 'LensSpecification', 'CameraOwnerName', 'Software'],
  },
  {
    id: 'exposure',
    title: 'Exposure',
    keys: [
      'ExposureTime',
      'FNumber',
      'ISO',
      'ISOSpeedRatings',
      'FocalLength',
      'FocalLengthIn35mmFormat',
      'ExposureProgram',
      'ExposureBiasValue',
      'Flash',
      'WhiteBalance',
      'MeteringMode',
      'LightSource',
      'SceneCaptureType',
      'ShutterSpeedValue',
      'ApertureValue',
      'BrightnessValue',
      'MaxApertureValue',
      'DigitalZoomRatio',
      'SubjectDistance',
    ],
  },
  {
    id: 'dates',
    title: 'Dates',
    keys: ['DateTimeOriginal', 'CreateDate', 'ModifyDate', 'DateTimeDigitized', 'OffsetTime', 'OffsetTimeOriginal'],
  },
  {
    id: 'image',
    title: 'Image',
    keys: [
      'ImageWidth',
      'ImageHeight',
      'ExifImageWidth',
      'ExifImageHeight',
      'Orientation',
      'ColorSpace',
      'BitsPerPixel',
      'Compression',
      'XResolution',
      'YResolution',
      'ResolutionUnit',
      'PixelXDimension',
      'PixelYDimension',
    ],
  },
];

const KEY_LABELS: Record<string, string> = {
  Make: 'Camera make',
  Model: 'Camera model',
  LensMake: 'Lens make',
  LensModel: 'Lens model',
  LensSpecification: 'Lens specification',
  CameraOwnerName: 'Owner',
  Software: 'Software',
  ExposureTime: 'Exposure time',
  FNumber: 'Aperture',
  ISO: 'ISO',
  ISOSpeedRatings: 'ISO',
  FocalLength: 'Focal length',
  FocalLengthIn35mmFormat: '35 mm equivalent',
  ExposureProgram: 'Exposure program',
  ExposureBiasValue: 'Exposure compensation',
  Flash: 'Flash',
  WhiteBalance: 'White balance',
  MeteringMode: 'Metering mode',
  LightSource: 'Light source',
  SceneCaptureType: 'Scene type',
  ShutterSpeedValue: 'Shutter speed',
  ApertureValue: 'Aperture value',
  BrightnessValue: 'Brightness',
  MaxApertureValue: 'Max aperture',
  DigitalZoomRatio: 'Digital zoom',
  SubjectDistance: 'Subject distance',
  DateTimeOriginal: 'Taken',
  CreateDate: 'Created',
  ModifyDate: 'Modified',
  DateTimeDigitized: 'Digitised',
  OffsetTime: 'UTC offset',
  OffsetTimeOriginal: 'UTC offset (taken)',
  ImageWidth: 'Image width',
  ImageHeight: 'Image height',
  ExifImageWidth: 'EXIF image width',
  ExifImageHeight: 'EXIF image height',
  Orientation: 'Orientation',
  ColorSpace: 'Colour space',
  BitsPerPixel: 'Bits per pixel',
  Compression: 'Compression',
  XResolution: 'Horizontal resolution',
  YResolution: 'Vertical resolution',
  ResolutionUnit: 'Resolution unit',
  PixelXDimension: 'Pixel width',
  PixelYDimension: 'Pixel height',
  latitude: 'Latitude',
  longitude: 'Longitude',
  altitude: 'Altitude',
  GPSLatitude: 'Latitude',
  GPSLongitude: 'Longitude',
  GPSAltitude: 'Altitude',
};

const ORIENTATION_LABELS: Record<number, string> = {
  1: 'Normal',
  2: 'Mirrored horizontally',
  3: 'Rotated 180°',
  4: 'Mirrored vertically',
  5: 'Mirrored horizontally, rotated 270°',
  6: 'Rotated 90° clockwise',
  7: 'Mirrored horizontally, rotated 90°',
  8: 'Rotated 270° clockwise',
};

export function validateImageFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Choose an image file. JPEG, PNG, WebP and HEIC photos usually carry EXIF metadata.' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'That image is larger than 25 MB. Resize it first — phones can run out of memory.' };
  }
  if (file.size > LARGE_IMAGE_BYTES) {
    return { ok: true, warning: 'This is a large image. Reading and re-encoding it may take a few seconds on a phone.' };
  }
  return { ok: true };
}

export function humanizeKey(key: string): string {
  const known = KEY_LABELS[key];
  if (known) return known;
  const words = key
    .replace(/^GPS/, 'GPS ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim();
  if (!words) return key;
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function exifDateString(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

/** EXIF dates usually look like `2024:05:01 12:30:00`, with no timezone. */
export function formatExifDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : exifDateString(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : exifDateString(date);
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const exifMatch = trimmed.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (exifMatch) {
    return `${exifMatch[1]}-${exifMatch[2]}-${exifMatch[3]} ${exifMatch[4]}:${exifMatch[5]}:${exifMatch[6]}`;
  }
  return trimmed;
}

function roundNumber(value: number, digits = 6): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Number(value.toFixed(digits));
  return String(rounded);
}

function numericValue(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const fraction = trimmed.match(/^([+-]?\d*\.?\d+)\s*\/\s*([+-]?\d*\.?\d+)$/);
    if (fraction) {
      const top = Number(fraction[1]);
      const bottom = Number(fraction[2]);
      if (Number.isFinite(top) && Number.isFinite(bottom) && bottom !== 0) return top / bottom;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (Array.isArray(value) && value.length === 1) return numericValue(value[0]);
  return null;
}

export function formatCoordinate(value: number, axis: 'lat' | 'lon'): string {
  if (!Number.isFinite(value)) return '—';
  const direction = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${Math.abs(value).toFixed(6)}° ${direction}`;
}

function degreesToDecimal(value: unknown, negative: boolean): number | null {
  let decimal: number | null = null;
  if (Array.isArray(value) && value.length >= 1) {
    const parts = value.map((part) => numericValue(part));
    if (parts.every((part): part is number => part !== null)) {
      decimal = parts.reduce((total, part, index) => total + part / 60 ** index, 0);
    }
  } else {
    decimal = numericValue(value);
  }
  if (decimal === null) return null;
  return negative ? -Math.abs(decimal) : decimal;
}

function normalizeGps(raw: GpsLike): GpsInfo | null {
  const latNegative = String(raw.GPSLatitudeRef ?? '').toUpperCase().startsWith('S');
  const lonNegative = String(raw.GPSLongitudeRef ?? '').toUpperCase().startsWith('W');
  const latitude = raw.latitude !== undefined ? degreesToDecimal(raw.latitude, latNegative) : degreesToDecimal(raw.GPSLatitude, latNegative);
  const longitude = raw.longitude !== undefined ? degreesToDecimal(raw.longitude, lonNegative) : degreesToDecimal(raw.GPSLongitude, lonNegative);
  if (latitude === null || longitude === null) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const altitude = numericValue(raw.altitude ?? raw.GPSAltitude);
  return {
    latitude,
    longitude,
    altitude,
    coordinateText: `${formatCoordinate(latitude, 'lat')}, ${formatCoordinate(longitude, 'lon')}`,
  };
}

export function formatExifValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return formatExifDate(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    return Number.isInteger(value) ? String(value) : roundNumber(value);
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value instanceof Uint8Array) return `${value.byteLength} bytes`;
  if (value instanceof ArrayBuffer) return `${value.byteLength} bytes`;
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.length === 1) return formatExifValue(value[0]);
    return value.map((item) => formatExifValue(item) ?? '—').join(', ');
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '[Object]';
    }
  }
  return String(value);
}

export function formatExposureTime(value: unknown): string | null {
  const seconds = numericValue(value);
  if (seconds === null || seconds <= 0) return null;
  if (seconds >= 1) return `${roundNumber(seconds, 2)} s`;
  const denominator = Math.round(1 / seconds);
  if (denominator <= 1) return `${roundNumber(seconds, 2)} s`;
  return `1/${denominator} s`;
}

export function formatFNumber(value: unknown): string | null {
  const number = numericValue(value);
  if (number === null || number <= 0) return null;
  return `f/${roundNumber(number, 2)}`;
}

export function formatFocalLength(value: unknown): string | null {
  const number = numericValue(value);
  if (number === null || number <= 0) return null;
  return `${roundNumber(number, 1)} mm`;
}

export function formatIso(value: unknown): string | null {
  const number = numericValue(value);
  if (number === null || number <= 0) return null;
  return `ISO ${Math.round(number)}`;
}

export function formatOrientation(value: unknown): string | null {
  const number = numericValue(value);
  if (number === null) return null;
  const label = ORIENTATION_LABELS[Math.round(number)];
  return label ? `${label} (${Math.round(number)})` : `Orientation ${Math.round(number)}`;
}

export function describeFileType(mime: string, name = ''): string {
  const type = mime.toLowerCase();
  if (type === 'image/jpeg' || /\.jpe?g$/i.test(name)) return 'JPEG';
  if (type === 'image/png' || /\.png$/i.test(name)) return 'PNG';
  if (type === 'image/webp' || /\.webp$/i.test(name)) return 'WebP';
  if (type === 'image/avif' || /\.avif$/i.test(name)) return 'AVIF';
  if (type === 'image/heic' || type === 'image/heif' || /\.hei[cf]$/i.test(name)) return type === 'image/heif' ? 'HEIF' : 'HEIC';
  if (type === 'image/gif' || /\.gif$/i.test(name)) return 'GIF';
  if (type === 'image/tiff' || /\.tiff?$/i.test(name)) return 'TIFF';
  const match = type.match(/^image\/([a-z0-9.+-]+)$/);
  return match ? match[1]!.toUpperCase() : type || 'Unknown image';
}

function formatValueForKey(key: string, value: unknown): string | null {
  switch (key) {
    case 'ExposureTime':
      return formatExposureTime(value);
    case 'FNumber':
    case 'ApertureValue':
    case 'MaxApertureValue':
      return formatFNumber(value);
    case 'ISO':
    case 'ISOSpeedRatings':
      return formatIso(value);
    case 'FocalLength':
    case 'FocalLengthIn35mmFormat':
      return formatFocalLength(value);
    case 'Orientation':
      return formatOrientation(value);
    case 'DateTimeOriginal':
    case 'CreateDate':
    case 'ModifyDate':
    case 'DateTimeDigitized':
      return formatExifDate(value);
    default:
      return formatExifValue(value);
  }
}

export function normalizeExif(
  raw: Record<string, unknown> | null | undefined,
  image: ImageInfo = { width: null, height: null, type: '' },
): NormalizedMetadata {
  const source = raw && typeof raw === 'object' ? raw : {};
  const groups: MetadataGroup[] = [];
  const imageEntries: MetadataEntry[] = [];

  const typeLabel = describeFileType(image.type);
  if (typeLabel) imageEntries.push({ key: 'FileType', label: 'File type', value: typeLabel });
  if (image.width !== null && image.height !== null && image.width > 0 && image.height > 0) {
    imageEntries.push({ key: 'FileDimensions', label: 'Dimensions', value: `${image.width} × ${image.height} px` });
  }

  for (const group of GROUP_FIELDS) {
    const entries: MetadataEntry[] = group.id === 'image' ? [...imageEntries] : [];
    for (const key of group.keys) {
      const formatted = formatValueForKey(key, source[key]);
      if (formatted !== null) entries.push({ key, label: humanizeKey(key), value: formatted });
    }
    if (entries.length > 0) groups.push({ id: group.id, title: group.title, entries });
  }

  const gps = normalizeGps(source as GpsLike);
  if (gps) {
    const entries: MetadataEntry[] = [
      { key: 'Latitude', label: 'Latitude', value: formatCoordinate(gps.latitude, 'lat') },
      { key: 'Longitude', label: 'Longitude', value: formatCoordinate(gps.longitude, 'lon') },
      { key: 'Coordinates', label: 'Coordinates', value: gps.coordinateText },
    ];
    if (gps.altitude !== null) entries.push({ key: 'Altitude', label: 'Altitude', value: `${roundNumber(gps.altitude, 1)} m` });
    groups.push({ id: 'gps', title: 'GPS location', entries });
  }

  const usedKeys = new Set(GROUP_FIELDS.flatMap((group) => group.keys));
  const rawEntries: MetadataEntry[] = Object.keys(source)
    .filter((key) => !usedKeys.has(key))
    .sort((left, right) => left.localeCompare(right))
    .map((key) => {
      const formatted = formatExifValue(source[key]);
      return formatted === null ? null : { key, label: humanizeKey(key), value: formatted };
    })
    .filter((entry): entry is MetadataEntry => entry !== null);

  return {
    groups,
    rawEntries,
    gps,
    hasMetadata: Object.keys(source).length > 0,
  };
}

export function strippedFilename(originalName: string, format: StripFormat): string {
  const base = originalName.replace(/\.[^.]+$/, '').trim();
  return `${base && base !== '.' ? base : 'image'}-no-metadata.${STRIP_FORMATS[format].extension}`;
}

export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return 90;
  return Math.min(100, Math.max(1, Math.round(quality)));
}

export function formatSizeChange(originalBytes: number, outputBytes: number): { label: string; saved: boolean } {
  if (originalBytes <= 0) return { label: '—', saved: false };
  const change = ((outputBytes - originalBytes) / originalBytes) * 100;
  if (Math.abs(change) < 0.5) return { label: 'Same size', saved: false };
  if (change < 0) return { label: `${Math.abs(change).toFixed(0)}% smaller`, saved: true };
  return { label: `${change.toFixed(0)}% larger`, saved: false };
}

export function formatDimensions(width: number | null, height: number | null): string {
  if (width === null || height === null || width <= 0 || height <= 0) return 'Unknown';
  return `${width} × ${height} px`;
}
