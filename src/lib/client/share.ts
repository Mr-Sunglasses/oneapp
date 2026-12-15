'use client';

import { copyText } from '@/lib/utils';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export type SharePayload = {
  title: string;
  text?: string;
  file?: File | null;
};

export type ShareOutcome = 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'failed';

/**
 * Share through the system sheet when supported, otherwise download the file
 * (or copy text). This is what makes results feel native on a phone.
 */
export async function shareResult(payload: SharePayload, fallbackFilename = 'oneapp-result.txt'): Promise<ShareOutcome> {
  try {
    if (payload.file) {
      const file = payload.file;
      if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: payload.title, text: payload.text, files: [file] });
        return 'shared';
      }
      downloadBlob(file, file.name || fallbackFilename);
      return 'downloaded';
    }
    if (typeof navigator.share === 'function' && payload.text) {
      await navigator.share({ title: payload.title, text: payload.text });
      return 'shared';
    }
    if (payload.text) {
      await copyText(payload.text);
      return 'copied';
    }
    return 'failed';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    if (payload.file) {
      downloadBlob(payload.file, payload.file.name || fallbackFilename);
      return 'downloaded';
    }
    return 'failed';
  }
}
