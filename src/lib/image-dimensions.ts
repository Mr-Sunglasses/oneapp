/**
 * Reads image dimensions from file headers without decoding pixels. This lets
 * tools reject decompression bombs (tiny files declaring enormous dimensions)
 * before createImageBitmap / codec decoders allocate the full bitmap.
 *
 * Only the first ~512 KB of a file is ever read. Formats whose header cannot be
 * parsed return null so callers can fall back to decoding and checking the
 * decoded bitmap dimensions instead of rejecting valid images.
 */

export type ImageHeaderFormat = 'png' | 'jpeg' | 'gif' | 'webp' | 'bmp' | 'avif';

export type ImageDimensions = {
  width: number;
  height: number;
  format: ImageHeaderFormat;
};

export const MAX_DECODED_PIXELS = 50_000_000;
export const IMAGE_HEADER_BYTES = 512 * 1024;

export function pixelLimitMessage(
  width: number,
  height: number,
  action = 'process',
  maxPixels = MAX_DECODED_PIXELS,
): string {
  const megapixels = Math.round(maxPixels / 1_000_000);
  return `Image is too large to ${action} (${width} × ${height} pixels; limit is ${megapixels} megapixels).`;
}

export function assertWithinPixelLimit(
  width: number,
  height: number,
  action = 'process',
  maxPixels = MAX_DECODED_PIXELS,
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Image has no pixels.');
  }
  if (width * height > maxPixels) {
    throw new Error(pixelLimitMessage(width, height, action, maxPixels));
  }
}

function readU16BE(bytes: Uint8Array, offset: number): number {
  return (((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0)) >>> 0;
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8)) >>> 0;
}

function readU24LE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16)) >>> 0
  );
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << 24) |
      ((bytes[offset + 1] ?? 0) << 16) |
      ((bytes[offset + 2] ?? 0) << 8) |
      (bytes[offset + 3] ?? 0)) >>>
    0
  );
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) |
      ((bytes[offset + 1] ?? 0) << 8) |
      ((bytes[offset + 2] ?? 0) << 16) |
      ((bytes[offset + 3] ?? 0) << 24)) >>>
    0
  );
}

function readI32LE(bytes: Uint8Array, offset: number): number {
  return readU32LE(bytes, offset) | 0;
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset < 0 || offset + text.length > bytes.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  let text = '';
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(bytes[offset + index] ?? 0);
  }
  return text;
}

function readPng(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 24) return null;
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let index = 0; index < signature.length; index += 1) {
    if (bytes[index] !== signature[index]) return null;
  }
  if (!matchesAscii(bytes, 12, 'IHDR')) return null;
  const width = readU32BE(bytes, 16);
  const height = readU32BE(bytes, 20);
  if (width <= 0 || height <= 0) return null;
  return { width, height, format: 'png' };
}

function isSofMarker(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
}

function readJpeg(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  let iterations = 0;
  while (offset + 1 < bytes.length && iterations < 4096) {
    iterations += 1;
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset] ?? 0;
    offset += 1;

    // Start of scan or end of image before any frame header: nothing to read.
    if (marker === 0xda || marker === 0xd9) return null;
    // Standalone markers have no length field.
    if (marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;

    if (offset + 2 > bytes.length) return null;
    const length = readU16BE(bytes, offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if (isSofMarker(marker)) {
      if (length < 7 || offset + 7 > bytes.length) return null;
      const height = readU16BE(bytes, offset + 3);
      const width = readU16BE(bytes, offset + 5);
      if (width <= 0 || height <= 0) return null;
      return { width, height, format: 'jpeg' };
    }
    offset += length;
  }
  return null;
}

function readGif(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 10) return null;
  if (!matchesAscii(bytes, 0, 'GIF87a') && !matchesAscii(bytes, 0, 'GIF89a')) return null;
  const width = readU16LE(bytes, 6);
  const height = readU16LE(bytes, 8);
  if (width <= 0 || height <= 0) return null;
  return { width, height, format: 'gif' };
}

function readWebp(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 16 || !matchesAscii(bytes, 0, 'RIFF') || !matchesAscii(bytes, 8, 'WEBP')) return null;
  let offset = 12;
  let iterations = 0;
  while (offset + 8 <= bytes.length && iterations < 256) {
    iterations += 1;
    const fourcc = asciiAt(bytes, offset, 4);
    const size = readU32LE(bytes, offset + 4);
    const data = offset + 8;
    if (fourcc === 'VP8X') {
      if (data + 10 > bytes.length) return null;
      const width = readU24LE(bytes, data + 4) + 1;
      const height = readU24LE(bytes, data + 7) + 1;
      if (width <= 0 || height <= 0) return null;
      return { width, height, format: 'webp' };
    }
    if (fourcc === 'VP8 ') {
      if (data + 10 > bytes.length) return null;
      // Keyframe: 3-byte frame tag, then start code 9D 01 2A, then 14-bit width/height.
      if (bytes[data + 3] !== 0x9d || bytes[data + 4] !== 0x01 || bytes[data + 5] !== 0x2a) return null;
      const width = readU16LE(bytes, data + 6) & 0x3fff;
      const height = readU16LE(bytes, data + 8) & 0x3fff;
      if (width <= 0 || height <= 0) return null;
      return { width, height, format: 'webp' };
    }
    if (fourcc === 'VP8L') {
      if (data + 5 > bytes.length) return null;
      if (bytes[data] !== 0x2f) return null;
      const bits = readU32LE(bytes, data + 1);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >>> 14) & 0x3fff) + 1;
      return { width, height, format: 'webp' };
    }
    // Skip unknown chunk (RIFF chunks are padded to even sizes).
    if (size > bytes.length - data) return null;
    offset = data + size + (size & 1);
  }
  return null;
}

function readBmp(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 26) return null;
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) return null;
  const dibSize = readU32LE(bytes, 14);
  if (dibSize === 12) {
    const width = readU16LE(bytes, 18);
    const height = readU16LE(bytes, 20);
    if (width <= 0 || height <= 0) return null;
    return { width, height, format: 'bmp' };
  }
  if (dibSize >= 40) {
    const width = readI32LE(bytes, 18);
    const height = Math.abs(readI32LE(bytes, 22));
    if (width <= 0 || height <= 0) return null;
    return { width, height, format: 'bmp' };
  }
  return null;
}

type IsoBox = { type: string; contentStart: number; end: number };

function* iterateBoxes(bytes: Uint8Array, start: number, end: number): Generator<IsoBox> {
  let offset = start;
  let guard = 0;
  while (offset + 8 <= end && guard < 1024) {
    guard += 1;
    let size = readU32BE(bytes, offset);
    const type = asciiAt(bytes, offset + 4, 4);
    let headerSize = 8;
    if (size === 1) {
      if (offset + 16 > end) return;
      const high = readU32BE(bytes, offset + 8);
      const low = readU32BE(bytes, offset + 12);
      size = high * 0x1_0000_0000 + low;
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerSize || offset + size > end) return;
    yield { type, contentStart: offset + headerSize, end: offset + size };
    offset += size;
  }
}

function findIspe(bytes: Uint8Array, start: number, end: number): ImageDimensions | null {
  for (const box of iterateBoxes(bytes, start, end)) {
    if (box.type === 'ispe') {
      const payload = box.contentStart;
      if (payload + 12 > box.end) return null;
      const width = readU32BE(bytes, payload + 4);
      const height = readU32BE(bytes, payload + 8);
      if (width <= 0 || height <= 0) return null;
      return { width, height, format: 'avif' };
    }
    if (box.type === 'iprp' || box.type === 'ipco') {
      const found = findIspe(bytes, box.contentStart, box.end);
      if (found) return found;
    }
  }
  return null;
}

function readAvif(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 16) return null;
  // Best effort ISOBMFF parse: locate meta (a full box) and its iprp/ipco/ispe children.
  for (const box of iterateBoxes(bytes, 0, bytes.length)) {
    if (box.type !== 'meta') continue;
    const childrenStart = box.contentStart + 4; // version + flags
    if (childrenStart > box.end) return null;
    const found = findIspe(bytes, childrenStart, box.end);
    if (found) return found;
  }
  return null;
}

/**
 * Parse dimensions from a file header. Returns null when the format is
 * unknown or the header is malformed / truncated.
 */
export function readImageDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 10) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return readPng(bytes);
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return readJpeg(bytes);
  if (matchesAscii(bytes, 0, 'GIF8')) return readGif(bytes);
  if (matchesAscii(bytes, 0, 'RIFF')) return readWebp(bytes);
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return readBmp(bytes);
  return readAvif(bytes);
}

function readHeaderSliceBytes(blob: Blob): Promise<Uint8Array> {
  return blob
    .slice(0, IMAGE_HEADER_BYTES)
    .arrayBuffer()
    .then((buffer) => new Uint8Array(buffer));
}

/** Read dimensions from a Blob/File using only its first 512 KB. */
export async function readImageDimensionsFromBlob(blob: Blob): Promise<ImageDimensions | null> {
  try {
    return readImageDimensions(await readHeaderSliceBytes(blob));
  } catch {
    return null;
  }
}

/** Reject oversized images from header dimensions before decoding them. */
export async function assertBlobWithinPixelLimit(
  blob: Blob,
  action: string,
  maxPixels = MAX_DECODED_PIXELS,
): Promise<ImageDimensions | null> {
  const dimensions = await readImageDimensionsFromBlob(blob);
  if (dimensions && dimensions.width * dimensions.height > maxPixels) {
    throw new Error(pixelLimitMessage(dimensions.width, dimensions.height, action, maxPixels));
  }
  return dimensions;
}

/** Same guard for image bytes already held in an ArrayBuffer (e.g. PDF embedding). */
export function assertBufferWithinPixelLimit(
  data: ArrayBuffer,
  action: string,
  maxPixels = MAX_DECODED_PIXELS,
): ImageDimensions | null {
  const dimensions = readImageDimensions(new Uint8Array(data));
  if (dimensions && dimensions.width * dimensions.height > maxPixels) {
    throw new Error(pixelLimitMessage(dimensions.width, dimensions.height, action, maxPixels));
  }
  return dimensions;
}
