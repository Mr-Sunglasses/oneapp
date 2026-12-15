/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { PDFDocument, type PDFImage } from '@cantoo/pdf-lib';
import { assertBufferWithinPixelLimit, assertWithinPixelLimit } from '../../lib/image-dimensions';
import { computeLayout, jpegExifOrientation, type OrientationOption, type PageSizeOption } from './logic';

export type ImageInput = { name: string; type: string; data: ArrayBuffer };

export type ImageConvertOptions = {
  pageSize: PageSizeOption;
  orientation: OrientationOption;
  margin: number;
  quality: number;
  reencode: boolean;
};

type ImageKind = 'jpeg' | 'png' | 'other';

function resolveKind(input: ImageInput): ImageKind {
  const type = input.type.toLowerCase();
  if (type === 'image/jpeg' || type === 'image/jpg') return 'jpeg';
  if (type === 'image/png') return 'png';
  if (/\.jpe?g$/i.test(input.name)) return 'jpeg';
  if (/\.png$/i.test(input.name)) return 'png';
  return 'other';
}

function mimeFor(kind: ImageKind, input: ImageInput): string {
  if (kind === 'jpeg') return 'image/jpeg';
  if (kind === 'png') return 'image/png';
  const type = input.type.toLowerCase();
  if (type.startsWith('image/')) return type;
  const extension = input.name.toLowerCase().split('.').pop() ?? '';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'avif') return 'image/avif';
  if (extension === 'gif') return 'image/gif';
  return 'application/octet-stream';
}

async function embedTranscoded(output: PDFDocument, input: ImageInput, kind: ImageKind, quality: number): Promise<PDFImage> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    throw new Error('This browser cannot convert that image format');
  }
  assertBufferWithinPixelLimit(input.data, 'add to a PDF');
  const blob = new Blob([input.data], { type: mimeFor(kind, input) });
  const bitmap = await createImageBitmap(blob);
  try {
    assertWithinPixelLimit(bitmap.width, bitmap.height, 'add to a PDF');
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, bitmap.width, bitmap.height);
    context.drawImage(bitmap, 0, 0);
    const clampsQuality = Number.isFinite(quality) ? Math.min(0.95, Math.max(0.3, quality)) : 0.85;
    const jpegBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: clampsQuality });
    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    return await output.embedJpg(jpegBytes);
  } finally {
    bitmap.close();
  }
}

async function convert(
  inputs: ImageInput[],
  options: ImageConvertOptions,
  onProgress: (fraction: number) => void,
): Promise<{ data: ArrayBuffer; errors: string[]; pages: number }> {
  if (inputs.length === 0) throw new Error('Add at least one image');
  const output = await PDFDocument.create();
  const errors: string[] = [];
  let pages = 0;

  for (let index = 0; index < inputs.length; index += 1) {
    const input = inputs[index]!;
    try {
      // Check header dimensions before embedJpg/embedPng or createImageBitmap.
      assertBufferWithinPixelLimit(input.data, 'add to a PDF');
      const kind = resolveKind(input);
      let image: PDFImage;
      if (kind === 'jpeg' && !options.reencode) {
        const jpeg = new Uint8Array(input.data);
        // EXIF-rotated phone photos must go through the canvas so they look upright.
        const orientation = jpegExifOrientation(jpeg);
        image = orientation === null || orientation === 1 ? await output.embedJpg(jpeg) : await embedTranscoded(output, input, kind, options.quality);
      } else if (kind === 'png' && !options.reencode) {
        image = await output.embedPng(new Uint8Array(input.data));
      } else {
        image = await embedTranscoded(output, input, kind, options.quality);
      }
      const layout = computeLayout(image.width, image.height, {
        pageSize: options.pageSize,
        orientation: options.orientation,
        margin: options.margin,
      });
      const page = output.addPage([layout.pageWidth, layout.pageHeight]);
      page.drawImage(image, { x: layout.x, y: layout.y, width: layout.width, height: layout.height });
      pages += 1;
    } catch (caught) {
      if (caught instanceof Error && caught.message.includes('too large')) {
        errors.push(`${input.name}: ${caught.message}`);
      } else {
        errors.push(`${input.name} could not be converted.`);
      }
    }
    onProgress((index + 1) / inputs.length);
  }

  if (pages === 0) throw new Error('None of the selected images could be converted');

  const now = new Date();
  output.setTitle('Images with OneApp');
  output.setProducer('OneApp');
  output.setCreator('OneApp');
  output.setCreationDate(now);
  output.setModificationDate(now);

  const bytes = await output.save({ useObjectStreams: true });
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Comlink.transfer({ data: buffer, errors, pages }, [buffer]);
}

Comlink.expose({ convert });
