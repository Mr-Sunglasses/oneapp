import { encodeQR, type ErrorCorrection } from 'qr';

export type QrEcc = ErrorCorrection;
export type QrOptions = { ecc: QrEcc; border?: number };

export type QrResult =
  | { ok: true; svg: string; modules: number }
  | { ok: false; error: string };

export const MAX_QR_INPUT_BYTES = 2900;

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Build a crisp, dependency-only-on-`qr` SVG. The matrix comes from `qr` and
 * is rendered as one path on a white background so PNG export and dark-mode
 * previews stay scannable.
 */
export function buildQrSvg(text: string, options: QrOptions = { ecc: 'medium' }): QrResult {
  if (!text) return { ok: false, error: 'Enter a link or some text to generate a QR code.' };
  const byteLength = new TextEncoder().encode(text).length;
  if (byteLength > MAX_QR_INPUT_BYTES) {
    return { ok: false, error: 'That is too long for a QR code. Keep it under about 2,900 bytes.' };
  }
  // The `qr` library requires at least one quiet-zone module; 4 is the spec's
  // recommended maximum for our slider.
  const border = Math.min(4, Math.max(1, Math.round(options.border ?? 2)));
  let matrix: boolean[][];
  try {
    matrix = encodeQR(text, 'raw', { ecc: options.ecc, border });
  } catch {
    return { ok: false, error: 'That text is too long for the selected error-correction level.' };
  }
  const size = matrix.length;
  let path = '';
  for (let y = 0; y < size; y += 1) {
    const row = matrix[y]!;
    for (let x = 0; x < size; x += 1) {
      if (row[x]) path += `M${x} ${y}h1v1h-1z`;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="${escapeXml(text.slice(0, 80))}">` +
    `<rect width="${size}" height="${size}" fill="#ffffff"/>` +
    `<path d="${path}" fill="#000000"/>` +
    `</svg>`;
  return { ok: true, svg, modules: size };
}

/** Browser helper: rasterise the SVG into a square PNG at the requested size. */
export async function svgToPngBlob(svg: string, size: number): Promise<Blob> {
  if (typeof document === 'undefined') throw new Error('PNG export needs a browser');
  const image = new Image();
  image.decoding = 'sync';
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not render the QR code'));
    image.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, size, size);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG export failed');
  return blob;
}

export function describeQrSize(size: number): string {
  return `${size} × ${size} modules`;
}
