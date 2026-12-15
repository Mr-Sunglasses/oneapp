/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import {
  clampCrop,
  clampQuality,
  CROP_FORMATS,
  rotatedSize,
  type CropFormat,
  type FlipState,
  type PixelRect,
  type Rotation,
} from './logic';

const MAX_DECODED_PIXELS = 50_000_000;
const MAX_PREVIEW_DIMENSION = 1600;

type Orientation = {
  rotation: Rotation;
  flipHorizontal: boolean;
  flipVertical: boolean;
};

type PreviewOptions = Orientation;
type ExportOptions = Orientation & {
  crop: PixelRect;
  format: CropFormat;
  quality: number;
};

type PreviewResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  transformedWidth: number;
  transformedHeight: number;
};

type ExportResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
};

function assertWithinPixelLimit(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error('Image has no pixels.');
  if (width * height > MAX_DECODED_PIXELS) {
    throw new Error(`Image is too large to edit (${width} × ${height} pixels; limit is 50 megapixels).`);
  }
}

async function decode(file: File): Promise<ImageBitmap> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be decoded in the browser. Try a PNG, JPEG or WebP version of it.');
  }
  try {
    assertWithinPixelLimit(bitmap.width, bitmap.height);
  } catch (error) {
    bitmap.close();
    throw error;
  }
  return bitmap;
}

/**
 * Apply rotation and flips around the centre of the destination canvas. The
 * destination may be a downscaled preview OR a cropped output region that has
 * already been offset with translate(-crop.x, -crop.y) by the caller.
 */
function drawOriented(
  context: OffscreenCanvasRenderingContext2D,
  bitmap: ImageBitmap,
  orientation: Orientation,
  transformedWidth: number,
  transformedHeight: number,
  scale: number,
): void {
  const flip: FlipState = { horizontal: orientation.flipHorizontal, vertical: orientation.flipVertical };
  context.translate(transformedWidth / 2, transformedHeight / 2);
  context.rotate((orientation.rotation * Math.PI) / 180);
  context.scale(flip.horizontal ? -1 : 1, flip.vertical ? -1 : 1);
  context.drawImage(bitmap, (-bitmap.width * scale) / 2, (-bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
}

async function preview(file: File, options: PreviewOptions): Promise<PreviewResult> {
  const bitmap = await decode(file);
  try {
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const transformed = rotatedSize(originalWidth, originalHeight, options.rotation);
    const scale = Math.min(1, MAX_PREVIEW_DIMENSION / Math.max(transformed.width, transformed.height));
    const width = Math.max(1, Math.round(transformed.width * scale));
    const height = Math.max(1, Math.round(transformed.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable in this browser.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.scale(width / transformed.width, height / transformed.height);
    drawOriented(context, bitmap, options, transformed.width, transformed.height, 1);

    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const buffer = await blob.arrayBuffer();
    return Comlink.transfer(
      {
        buffer,
        mime: 'image/png',
        width,
        height,
        originalWidth,
        originalHeight,
        transformedWidth: transformed.width,
        transformedHeight: transformed.height,
      },
      [buffer],
    );
  } finally {
    bitmap.close();
  }
}

async function exportImage(file: File, options: ExportOptions): Promise<ExportResult> {
  const info = CROP_FORMATS[options.format];
  if (!info) throw new Error('Unsupported output format.');
  const bitmap = await decode(file);
  try {
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    const transformed = rotatedSize(originalWidth, originalHeight, options.rotation);
    const crop = clampCrop(options.crop, transformed.width, transformed.height);
    const canvas = new OffscreenCanvas(crop.width, crop.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable in this browser.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.translate(-crop.x, -crop.y);
    drawOriented(context, bitmap, options, transformed.width, transformed.height, 1);

    if (options.format === 'jpeg') {
      // Flatten transparency to white without disturbing the drawn pixels.
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalCompositeOperation = 'destination-over';
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, crop.width, crop.height);
      context.globalCompositeOperation = 'source-over';
    }

    const blob = await canvas.convertToBlob({
      type: info.mime,
      quality: info.lossy ? clampQuality(options.quality) / 100 : undefined,
    });
    if (!blob || blob.size === 0) throw new Error('The browser could not encode this image.');
    const buffer = await blob.arrayBuffer();
    return Comlink.transfer(
      { buffer, mime: info.mime, width: crop.width, height: crop.height, originalWidth, originalHeight },
      [buffer],
    );
  } finally {
    bitmap.close();
  }
}

Comlink.expose({ preview, exportImage });
