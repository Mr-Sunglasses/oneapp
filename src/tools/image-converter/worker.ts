/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { IMAGE_FORMATS, clampQuality, type ImageFormat } from './logic';

type ConvertOptions = {
  format: ImageFormat;
  quality: number;
  wasmBase: string;
};

type ConvertResult = {
  buffer: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
};

/**
 * The AVIF codec is the single-threaded Squoosh/libavif Emscripten build from
 * @jsquash/avif (Apache-2.0). Its JS glue and WASM are served from
 * public/wasm/ on this origin and loaded at runtime, so the bundler never has
 * to minify the generated Emscripten code and no CDN is involved.
 */
type AvifModule = {
  encode(pixels: Uint8Array, width: number, height: number, options: Record<string, unknown>): ArrayBuffer | null;
  decode(buffer: ArrayBuffer, bitDepth: number): ImageData | null;
};

const codecCache = new Map<string, Promise<AvifModule>>();

async function loadCodec(wasmBase: string, jsFile: string): Promise<AvifModule> {
  const key = `${wasmBase}/${jsFile}`;
  const cached = codecCache.get(key);
  if (cached) return cached;
  const loading = (async () => {
    const url = new URL(`${wasmBase}/${jsFile}`, self.location.origin).href;
    const glue = (await import(/* turbopackIgnore: true */ url)) as {
      default: (options: { locateFile: (path: string) => string; noInitialRun: boolean }) => AvifModule | Promise<AvifModule>;
    };
    const instance = await glue.default({
      locateFile: (path) => `${wasmBase}/${path}`,
      noInitialRun: true,
    });
    return instance;
  })();
  codecCache.set(key, loading);
  return loading;
}

const MAX_DECODED_PIXELS = 50_000_000;

function assertWithinPixelLimit(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error('Image has no pixels.');
  if (width * height > MAX_DECODED_PIXELS) {
    throw new Error(`Image is too large to convert (${width} × ${height} pixels; limit is 50 megapixels).`);
  }
}

async function decodeToImageData(file: File, wasmBase: string): Promise<{ data: ImageData; width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      assertWithinPixelLimit(bitmap.width, bitmap.height);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      context.drawImage(bitmap, 0, 0);
      const data = context.getImageData(0, 0, bitmap.width, bitmap.height);
      return { data, width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Image is too large')) throw error;
    // Browsers without native AVIF decode fall back to the bundled libavif decoder.
    if (file.type === 'image/avif') {
      const decoder = await loadCodec(wasmBase, 'avif_dec.js');
      const decoded = decoder.decode(await file.arrayBuffer(), 8);
      if (decoded && decoded.data && decoded.width > 0) {
        assertWithinPixelLimit(decoded.width, decoded.height);
        return { data: decoded, width: decoded.width, height: decoded.height };
      }
    }
    throw error;
  }
}

async function convert(file: File, options: ConvertOptions): Promise<ConvertResult> {
  const { format } = options;
  const quality = clampQuality(options.quality);
  const source = await decodeToImageData(file, options.wasmBase);
  const width = source.width;
  const height = source.height;

  if (format === 'avif') {
    const encoder = await loadCodec(options.wasmBase, 'avif_enc.js');
    const pixels = new Uint8Array(source.data.data.buffer, source.data.data.byteOffset, source.data.data.byteLength);
    // libavif's embind encoder requires the full option object, not just the
    // fields we vary. These are the defaults from @jsquash/avif's meta.js.
    const encoded = encoder.encode(pixels, width, height, {
      quality,
      qualityAlpha: -1,
      denoiseLevel: 0,
      tileColsLog2: 0,
      tileRowsLog2: 0,
      speed: 6,
      subsample: 1,
      chromaDeltaQ: false,
      sharpness: 0,
      tune: 0,
      enableSharpYUV: false,
      bitDepth: 8,
      lossless: false,
    });
    if (!encoded) throw new Error('AVIF encoding failed');
    // Emscripten returns a Uint8Array view; Comlink can only transfer its ArrayBuffer.
    const bytes = encoded instanceof Uint8Array ? encoded : new Uint8Array(encoded);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return Comlink.transfer({ buffer, mime: IMAGE_FORMATS.avif.mime, width, height }, [buffer]);
  }

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.putImageData(source.data, 0, 0);
  if (format === 'jpeg') {
    // JPEG has no alpha channel. Composite white behind the image instead of
    // painting first (which putImageData would overwrite) so transparent
    // pixels flatten to white rather than black.
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
  }
  const blob = await canvas.convertToBlob({
    type: IMAGE_FORMATS[format].mime,
    quality: format === 'png' ? undefined : quality / 100,
  });
  const buffer = await blob.arrayBuffer();
  return Comlink.transfer({ buffer, mime: IMAGE_FORMATS[format].mime, width, height }, [buffer]);
}

Comlink.expose({ convert });
