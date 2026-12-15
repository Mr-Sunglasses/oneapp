export const MAX_BASE64_FILE_BYTES = 15 * 1024 * 1024;
/** Cap pasted Base64 text before decoding it on the main thread. */
export const MAX_BASE64_INPUT_CHARS = 20 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export function base64ToBytes(input: string): Uint8Array {
  const cleaned = input.trim().replace(/^data:[^;]+(?:;[^,]*)?,/, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 === 1) throw new Error('Not valid Base64.');
  const padded = cleaned + '='.repeat((4 - (cleaned.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function makeDataUri(mime: string, base64: string): string {
  return `data:${mime || 'application/octet-stream'};base64,${base64}`;
}

export function parseDataUri(uri: string): { mime: string; base64: string } | null {
  const match = uri.trim().match(/^data:([^;,]*)(?:;[^,]*)?;base64,(.*)$/s);
  if (!match) return null;
  return { mime: match[1] || 'text/plain', base64: match[2]!.replace(/\s+/g, '') };
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
  'image/x-icon': 'ico',
  'text/plain': 'txt',
  'text/html': 'html',
  'text/css': 'css',
  'text/csv': 'csv',
  'text/javascript': 'js',
  'application/json': 'json',
  'application/pdf': 'pdf',
  'application/zip': 'zip',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

export function decodedFilename(mime: string | null | undefined): string {
  const normalized = (mime ?? '').split(';')[0]!.trim().toLowerCase();
  const extension = MIME_EXTENSIONS[normalized];
  return extension ? `decoded.${extension}` : 'decoded.bin';
}

export function validateBase64File(file: { size: number }): string | null {
  if (file.size > MAX_BASE64_FILE_BYTES) return 'File is larger than 15 MB. Encode a smaller file or split it first.';
  return null;
}

export function validateBase64DecodeInput(input: string): string | null {
  if (input.length > MAX_BASE64_INPUT_CHARS) {
    return 'Base64 input is larger than 20 MB. Decode a smaller value or split it first.';
  }
  return null;
}
