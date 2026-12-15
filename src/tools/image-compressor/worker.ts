/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { COMPRESS_FORMATS, clampQuality, type CompressFormat } from './logic';

type CompressOptions = {
  format: CompressFormat;
  quality: number;
};

type CompressResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
};

const MAX_DECODED_PIXELS = 50_000_000;

function assertWithinPixelLimit(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error('Image has no pixels.');
  if (width * height > MAX_DECODED_PIXELS) {
    throw new Error(`Image is too large to compress (${width} × ${height} pixels; limit is 50 megapixels).`);
  }
}

async function compress(file: File, options: CompressOptions): Promise<CompressResult> {
  const info = COMPRESS_FORMATS[options.format];
  if (!info) throw new Error('Unsupported output format.');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be decoded in the browser. Try a PNG, JPEG or WebP version of it.');
  }

  try {
    assertWithinPixelLimit(bitmap.width, bitmap.height);
    const width = bitmap.width;
    const height = bitmap.height;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable in this browser.');
    context.drawImage(bitmap, 0, 0);
    if (options.format === 'jpeg') {
      // JPEG has no alpha channel; flatten transparent pixels to white.
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = 'source-over';
    }
    const blob = await canvas.convertToBlob({
      type: info.mime,
      quality: info.lossy ? clampQuality(options.quality) / 100 : undefined,
    });
    if (!blob || blob.size === 0) throw new Error('The browser could not encode this image.');
    const buffer = await blob.arrayBuffer();
    return Comlink.transfer({ buffer, mime: info.mime, width, height }, [buffer]);
  } finally {
    bitmap.close();
  }
}

Comlink.expose({ compress });
