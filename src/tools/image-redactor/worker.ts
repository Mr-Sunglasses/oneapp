/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import {
  blurDownscale,
  clampQuality,
  mosaicGrid,
  REDACT_FORMATS,
  sanitizeRects,
  type RedactFormat,
  type RedactMode,
  type Rect,
} from './logic';

type RedactOptions = {
  rects: Rect[];
  mode: RedactMode;
  blockSize: number;
  format: RedactFormat;
  quality: number;
};

type RedactResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
};

const MAX_DECODED_PIXELS = 50_000_000;

function assertWithinPixelLimit(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error('Image has no pixels.');
  if (width * height > MAX_DECODED_PIXELS) {
    throw new Error(`Image is too large to redact (${width} × ${height} pixels; limit is 50 megapixels).`);
  }
}

function pixelateRect(context: OffscreenCanvasRenderingContext2D, rect: Rect, blockSize: number): void {
  const grid = mosaicGrid(rect, blockSize);
  const temp = new OffscreenCanvas(grid.cols, grid.rows);
  const tempContext = temp.getContext('2d');
  if (!tempContext) return;
  tempContext.imageSmoothingEnabled = true;
  tempContext.drawImage(context.canvas, rect.x, rect.y, rect.width, rect.height, 0, 0, grid.cols, grid.rows);
  context.imageSmoothingEnabled = false;
  context.drawImage(temp, 0, 0, grid.cols, grid.rows, rect.x, rect.y, rect.width, rect.height);
  context.imageSmoothingEnabled = true;
}

function blurRect(context: OffscreenCanvasRenderingContext2D, rect: Rect): void {
  const target = blurDownscale(rect, 10);
  const temp = new OffscreenCanvas(target.width, target.height);
  const tempContext = temp.getContext('2d');
  if (!tempContext) return;
  tempContext.imageSmoothingEnabled = true;
  tempContext.imageSmoothingQuality = 'high';
  tempContext.drawImage(context.canvas, rect.x, rect.y, rect.width, rect.height, 0, 0, target.width, target.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(temp, 0, 0, target.width, target.height, rect.x, rect.y, rect.width, rect.height);
}

async function redact(file: File, options: RedactOptions): Promise<RedactResult> {
  const info = REDACT_FORMATS[options.format];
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
    const rects = sanitizeRects(options.rects, width, height);
    if (rects.length === 0) throw new Error('Draw at least one redaction box first.');

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable in this browser.');
    context.drawImage(bitmap, 0, 0, width, height);

    for (const rect of rects) {
      if (options.mode === 'black') {
        context.fillStyle = '#000000';
        context.fillRect(rect.x, rect.y, rect.width, rect.height);
      } else if (options.mode === 'pixelate') {
        pixelateRect(context, rect, options.blockSize);
      } else {
        blurRect(context, rect);
      }
    }

    if (options.format === 'jpeg') {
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

Comlink.expose({ redact });
