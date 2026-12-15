export type FileLike = { name: string; type: string; size: number };

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const LARGE_IMAGE_BYTES = 12 * 1024 * 1024;
export const FAVICON_ZIP_NAME = 'favicons.zip';
export const FAVICON_ICO_NAME = 'favicon.ico';
export const FAVICON_SNIPPET_NAME = 'snippet.html';
export const FAVICON_ICO_SIZES = [16, 32, 48] as const;

export type FitMode = 'contain' | 'cover';

export type FaviconSpec = {
  id: string;
  label: string;
  size: number;
  filename: string;
  purpose: 'favicon' | 'apple-touch' | 'android' | 'maskable';
};

export const FAVICON_SPECS: FaviconSpec[] = [
  { id: '16', label: 'Browser tab', size: 16, filename: 'favicon-16x16.png', purpose: 'favicon' },
  { id: '32', label: 'Browser tab (retina)', size: 32, filename: 'favicon-32x32.png', purpose: 'favicon' },
  { id: '48', label: 'Windows shortcut', size: 48, filename: 'favicon-48x48.png', purpose: 'favicon' },
  { id: '180', label: 'Apple touch icon', size: 180, filename: 'apple-touch-icon.png', purpose: 'apple-touch' },
  { id: '192', label: 'Android home screen', size: 192, filename: 'icon-192.png', purpose: 'android' },
  { id: '512', label: 'PWA splash screen', size: 512, filename: 'icon-512.png', purpose: 'android' },
];

export const MASKABLE_SPEC: FaviconSpec = {
  id: 'maskable-512',
  label: 'Maskable (Android)',
  size: 512,
  filename: 'maskable-512.png',
  purpose: 'maskable',
};

export function getFaviconSpecs(options: { maskable?: boolean } = {}): FaviconSpec[] {
  return options.maskable ? [...FAVICON_SPECS, MASKABLE_SPEC] : [...FAVICON_SPECS];
}

export function faviconZipFilenames(options: { maskable?: boolean } = {}): string[] {
  return [...getFaviconSpecs(options).map((spec) => spec.filename), FAVICON_ICO_NAME, FAVICON_SNIPPET_NAME];
}

export function validateImageFile(file: FileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  if (!file.type.startsWith('image/')) {
    return { ok: false, error: 'Choose an image file (PNG, JPEG, WebP or SVG). A square PNG with transparency works best.' };
  }
  if (file.size === 0) return { ok: false, error: 'That file is empty.' };
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'That image is larger than 25 MB. Resize it first — icons do not need huge files.' };
  }
  if (file.size > LARGE_IMAGE_BYTES) {
    return { ok: true, warning: 'This is a large image. Generating icons may take a few seconds on a phone.' };
  }
  return { ok: true };
}

export type FitRect = { dx: number; dy: number; dw: number; dh: number; scale: number };

/**
 * Place a rectangular image inside a square icon canvas. `contain` letterboxes,
 * `cover` fills and lets the canvas crop the overflow. Padding only shrinks
 * the area available to the image.
 */
export function fitImage(
  sourceWidth: number,
  sourceHeight: number,
  targetSize: number,
  mode: FitMode,
  paddingPercent = 0,
): FitRect {
  const target = Number.isFinite(targetSize) && targetSize > 0 ? targetSize : 512;
  const width = Number.isFinite(sourceWidth) && sourceWidth > 0 ? sourceWidth : target;
  const height = Number.isFinite(sourceHeight) && sourceHeight > 0 ? sourceHeight : target;
  const padding = (Math.min(45, Math.max(0, Number.isFinite(paddingPercent) ? paddingPercent : 0)) / 100) * target;
  const available = Math.max(1, target - padding * 2);
  const scale = mode === 'cover' ? Math.max(available / width, available / height) : Math.min(available / width, available / height);
  const dw = width * scale;
  const dh = height * scale;
  return { dx: (target - dw) / 2, dy: (target - dh) / 2, dw, dh, scale };
}

export function normalizeHexColor(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return '#ffffff';
}

/** `null` means a transparent canvas. Maskable icons always need an opaque background. */
export function resolveIconBackground(transparent: boolean, color: string, purpose?: FaviconSpec['purpose']): string | null {
  if (purpose === 'maskable') return normalizeHexColor(color);
  return transparent ? null : normalizeHexColor(color);
}

export function effectivePadding(paddingPercent: number, purpose?: FaviconSpec['purpose']): number {
  const safe = Math.min(45, Math.max(0, Number.isFinite(paddingPercent) ? paddingPercent : 0));
  // Maskable icons need their content inside the central 80% safe zone.
  return purpose === 'maskable' ? Math.max(10, safe) : safe;
}

export function faviconSnippet(): string {
  return [
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
  ].join('\n');
}

export type IcoImage = { size: number; data: Uint8Array };

/**
 * Pack PNG-compressed images into a modern .ico container. Windows Vista and
 * every current browser accept PNG payloads inside ICO.
 */
export function buildIco(images: IcoImage[]): Uint8Array {
  const entries = [...images].filter((image) => image.data.byteLength > 0).sort((left, right) => left.size - right.size);
  const headerSize = 6;
  const directorySize = entries.length * 16;
  const totalSize = headerSize + directorySize + entries.reduce((total, image) => total + image.data.byteLength, 0);
  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);

  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);

  let dataOffset = headerSize + directorySize;
  entries.forEach((image, index) => {
    const offset = headerSize + index * 16;
    const dimension = image.size >= 256 ? 0 : image.size;
    output[offset] = dimension;
    output[offset + 1] = dimension;
    output[offset + 2] = 0;
    output[offset + 3] = 0;
    view.setUint16(offset + 4, 1, true);
    view.setUint16(offset + 6, 32, true);
    view.setUint32(offset + 8, image.data.byteLength, true);
    view.setUint32(offset + 12, dataOffset, true);
    output.set(image.data, dataOffset);
    dataOffset += image.data.byteLength;
  });

  return output;
}

export function formatReduction(originalBytes: number, outputBytes: number): { label: string; saved: boolean } {
  if (originalBytes <= 0) return { label: '—', saved: false };
  const change = ((outputBytes - originalBytes) / originalBytes) * 100;
  if (Math.abs(change) < 0.5) return { label: 'Same size', saved: false };
  if (change < 0) return { label: `${Math.abs(change).toFixed(0)}% smaller`, saved: true };
  return { label: `${change.toFixed(0)}% larger`, saved: false };
}
