/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import {
  clampQuality,
  computeTargetSize,
  RESIZE_FORMATS,
  type ResizeFormat,
  type ResizeMode,
} from './logic';

type ResizeOptions = {
  mode: ResizeMode;
  maxWidth: number;
  maxHeight: number;
  percent: number;
  allowUpscale: boolean;
  format: ResizeFormat;
  quality: number;
};

type ResizeResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
};

const MAX_DECODED_PIXELS = 50_000_000;

function assertWithinPixelLimit(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error('Image has no pixels.');
  if (width * height > MAX_DECODED_PIXELS) {
    throw new Error(`Image is too large to resize (${width} × ${height} pixels; limit is 50 megapixels).`);
  }
}

async function resize(file: File, options: ResizeOptions): Promise<ResizeResult> {
  const info = RESIZE_FORMATS[options.format];
  if (!info) throw new Error('Unsupported output format.');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be decoded in the browser. Try a PNG, JPEG or WebP version of it.');
  }

  try {
    assertWithinPixelLimit(bitmap.width, bitmap.height);
    const sourceWidth = bitmap.width;
    const sourceHeight = bitmap.height;
    const target = computeTargetSize(
      { width: sourceWidth, height: sourceHeight },
      {
        mode: options.mode,
        maxWidth: options.maxWidth,
        maxHeight: options.maxHeight,
        percent: options.percent,
        allowUpscale: options.allowUpscale,
      },
    );
    if (target.width === 0 || target.height === 0) throw new Error('Could not work out a target size for this image.');

    const canvas = new OffscreenCanvas(target.width, target.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable in this browser.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, target.width, target.height);
    if (options.format === 'jpeg') {
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, target.width, target.height);
      context.globalCompositeOperation = 'source-over';
    }

    const blob = await canvas.convertToBlob({
      type: info.mime,
      quality: info.lossy ? clampQuality(options.quality) / 100 : undefined,
    });
    if (!blob || blob.size === 0) throw new Error('The browser could not encode this image.');
    const buffer = await blob.arrayBuffer();
    return Comlink.transfer(
      { buffer, mime: info.mime, width: target.width, height: target.height, sourceWidth, sourceHeight },
      [buffer],
    );
  } finally {
    bitmap.close();
  }
}

Comlink.expose({ resize });
