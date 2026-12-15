import { describe, expect, it } from 'vitest';
import {
  assertBlobWithinPixelLimit,
  assertBufferWithinPixelLimit,
  assertWithinPixelLimit,
  IMAGE_HEADER_BYTES,
  MAX_DECODED_PIXELS,
  readImageDimensions,
  readImageDimensionsFromBlob,
} from './image-dimensions';

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values);
}

function ascii(text: string): Uint8Array {
  return new Uint8Array([...text].map((char) => char.charCodeAt(0)));
}

function u16be(value: number): Uint8Array {
  return bytes((value >>> 8) & 0xff, value & 0xff);
}

function u16le(value: number): Uint8Array {
  return bytes(value & 0xff, (value >>> 8) & 0xff);
}

function u24le(value: number): Uint8Array {
  return bytes(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff);
}

function u32be(value: number): Uint8Array {
  return bytes((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

function u32le(value: number): Uint8Array {
  return bytes(value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
}

function i32le(value: number): Uint8Array {
  return u32le(value >>> 0);
}

function box(type: string, ...payload: Uint8Array[]): Uint8Array {
  const body = concat(...payload);
  return concat(u32be(8 + body.length), ascii(type), body);
}

/** Minimal PNG header: signature + IHDR chunk. */
function png(width: number, height: number): Uint8Array {
  const ihdr = concat(
    u32be(width),
    u32be(height),
    bytes(8, 6, 0, 0, 0), // bit depth, colour type, compression, filter, interlace
  );
  return concat(
    bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    u32be(13),
    ascii('IHDR'),
    ihdr,
    u32be(0), // CRC placeholder (not validated by header parser)
    u32be(0),
    ascii('IEND'),
    u32be(0),
  );
}

/** Minimal baseline JPEG: SOI, APP0, APP1, SOF0, EOI. */
function jpeg(width: number, height: number): Uint8Array {
  const app0 = concat(ascii('JFIF'), bytes(0), u16be(1), u16be(0), u16be(1), bytes(0, 0));
  const app1 = concat(ascii('Exif'), bytes(0, 0));
  const sof = concat(
    bytes(8), // precision
    u16be(height),
    u16be(width),
    bytes(3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1),
  );
  return concat(
    bytes(0xff, 0xd8),
    bytes(0xff, 0xe0),
    u16be(app0.length + 2),
    app0,
    bytes(0xff, 0xe1),
    u16be(app1.length + 2),
    app1,
    bytes(0xff, 0xc0),
    u16be(sof.length + 2),
    sof,
    bytes(0xff, 0xd9),
  );
}

function gif(width: number, height: number): Uint8Array {
  return concat(ascii('GIF89a'), u16le(width), u16le(height), bytes(0, 0, 0, 0, 0));
}

function riff(...chunks: Uint8Array[]): Uint8Array {
  const body = concat(ascii('WEBP'), ...chunks);
  return concat(ascii('RIFF'), u32le(4 + body.length - 4), body);
}

function webpVp8(width: number, height: number): Uint8Array {
  const payload = concat(bytes(0, 0, 0), bytes(0x9d, 0x01, 0x2a), u16le(width), u16le(height), bytes(0, 0, 0, 0));
  return riff(ascii('VP8 '), u32le(payload.length), payload);
}

function webpVp8l(width: number, height: number): Uint8Array {
  const bits = (width - 1) | ((height - 1) << 14);
  const payload = concat(bytes(0x2f), u32le(bits), bytes(0));
  return riff(ascii('VP8L'), u32le(payload.length), payload);
}

function webpVp8x(width: number, height: number): Uint8Array {
  const payload = concat(bytes(0, 0, 0, 0), u24le(width - 1), u24le(height - 1));
  return riff(ascii('VP8X'), u32le(payload.length), payload);
}

function bmp(width: number, height: number): Uint8Array {
  const dib = concat(
    u32le(40), // BITMAPINFOHEADER size
    i32le(width),
    i32le(height),
    u16le(1),
    u16le(24),
    u32le(0),
    u32le(0),
    u32le(2835),
    u32le(2835),
    u32le(0),
    u32le(0),
  );
  return concat(ascii('BM'), u32le(14 + dib.length), u32le(0), u32le(14 + dib.length), dib);
}

function avif(width: number, height: number): Uint8Array {
  const ftyp = box('ftyp', ascii('avif'), u32be(0), ascii('avif'), ascii('mif1'));
  const ispe = box('ispe', u32be(0), u32be(width), u32be(height));
  const ipco = box('ipco', ispe);
  const iprp = box('iprp', ipco);
  const meta = box('meta', u32be(0), iprp);
  return concat(ftyp, meta);
}

const validFixtures: Array<{ name: string; format: string; width: number; height: number; data: Uint8Array }> = [
  { name: 'PNG', format: 'png', width: 320, height: 240, data: png(320, 240) },
  { name: 'JPEG', format: 'jpeg', width: 640, height: 480, data: jpeg(640, 480) },
  { name: 'GIF', format: 'gif', width: 100, height: 50, data: gif(100, 50) },
  { name: 'WebP VP8', format: 'webp', width: 320, height: 240, data: webpVp8(320, 240) },
  { name: 'WebP VP8L', format: 'webp', width: 512, height: 256, data: webpVp8l(512, 256) },
  { name: 'WebP VP8X', format: 'webp', width: 1200, height: 900, data: webpVp8x(1200, 900) },
  { name: 'BMP', format: 'bmp', width: 123, height: 45, data: bmp(123, 45) },
  { name: 'AVIF', format: 'avif', width: 1000, height: 800, data: avif(1000, 800) },
];

describe('readImageDimensions', () => {
  for (const fixture of validFixtures) {
    it(`reads ${fixture.name} header dimensions`, () => {
      expect(readImageDimensions(fixture.data)).toEqual({
        width: fixture.width,
        height: fixture.height,
        format: fixture.format,
      });
    });
  }

  it('reads a top-down BMP with a negative height', () => {
    expect(readImageDimensions(bmp(64, -32))).toEqual({ width: 64, height: 32, format: 'bmp' });
  });

  it('handles JPEGs with large metadata segments before the frame header', () => {
    const largeApp = concat(ascii('Exif'), new Uint8Array(4000));
    const data = concat(
      bytes(0xff, 0xd8),
      bytes(0xff, 0xe1),
      u16be(largeApp.length + 2),
      largeApp,
      bytes(0xff, 0xc2),
      u16be(11),
      bytes(8),
      u16be(300),
      u16be(400),
      bytes(1, 1, 0x22, 0, 1, 0x11, 0),
      bytes(0xff, 0xd9),
    );
    expect(readImageDimensions(data)).toEqual({ width: 400, height: 300, format: 'jpeg' });
  });

  it('returns null for unknown, truncated and malformed headers', () => {
    expect(readImageDimensions(new Uint8Array(0))).toBeNull();
    expect(readImageDimensions(ascii('not an image'))).toBeNull();
    expect(readImageDimensions(png(100, 100).slice(0, 12))).toBeNull();
    expect(readImageDimensions(jpeg(100, 100).slice(0, 10))).toBeNull();
    expect(readImageDimensions(gif(100, 100).slice(0, 5))).toBeNull();
    expect(readImageDimensions(webpVp8(100, 100).slice(0, 20))).toBeNull();
    expect(readImageDimensions(bmp(100, 100).slice(0, 18))).toBeNull();
    expect(readImageDimensions(avif(100, 100).slice(0, 24))).toBeNull();
    // A PNG signature followed by a non-IHDR first chunk is not trusted.
    const wrongChunk = concat(png(10, 10).slice(0, 12), ascii('XXXX'), png(10, 10).slice(16));
    expect(readImageDimensions(wrongChunk)).toBeNull();
  });
});

describe('decompression bomb guards', () => {
  const hugePng = png(100_000, 100_000);
  const hugeJpeg = jpeg(100_000, 100_000);
  const hugeGif = gif(65_535, 65_535);
  const hugeWebp = webpVp8x(100_000, 100_000);
  const hugeAvif = avif(100_000, 100_000);

  it('rejects forged huge headers without decoding', async () => {
    for (const data of [hugePng, hugeJpeg, hugeGif, hugeWebp, hugeAvif]) {
      expect(readImageDimensions(data)).not.toBeNull();
      const blob = new Blob([data.buffer as ArrayBuffer]);
      await expect(assertBlobWithinPixelLimit(blob, 'compress')).rejects.toThrow(/Image is too large to compress/);
      expect(() => assertBufferWithinPixelLimit(data.buffer as ArrayBuffer, 'embed')).toThrow(/Image is too large to embed/);
    }
  });

  it('accepts headers at or below the pixel limit and ignores unparseable data', async () => {
    const ok = png(8, 8);
    await expect(assertBlobWithinPixelLimit(new Blob([ok.buffer as ArrayBuffer]), 'compress')).resolves.toEqual({
      width: 8,
      height: 8,
      format: 'png',
    });
    const unknown = new Blob([ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>').buffer as ArrayBuffer]);
    await expect(assertBlobWithinPixelLimit(unknown, 'compress')).resolves.toBeNull();
  });

  it('only reads the first ~512 KB of a file', async () => {
    const huge = hugePng;
    const padded = concat(new Uint8Array(IMAGE_HEADER_BYTES + 1024), huge);
    await expect(readImageDimensionsFromBlob(new Blob([padded.buffer as ArrayBuffer]))).resolves.toBeNull();
  });

  it('assertWithinPixelLimit keeps the shared 50 megapixel limit and message', () => {
    expect(MAX_DECODED_PIXELS).toBe(50_000_000);
    expect(() => assertWithinPixelLimit(10_000, 5_000, 'resize')).not.toThrow();
    expect(() => assertWithinPixelLimit(10_000, 5_001, 'resize')).toThrow(
      'Image is too large to resize (10000 × 5001 pixels; limit is 50 megapixels).',
    );
    expect(() => assertWithinPixelLimit(0, 10, 'resize')).toThrow('Image has no pixels.');
  });
});
