'use client';

import {
  SHARE_CACHE_PREFIX,
  SHARE_MAX_TEXT_LENGTH,
  SHARE_MAX_TITLE_LENGTH,
  SHARE_MAX_URL_LENGTH,
  isValidShareId,
} from '@/lib/share-in';

export type SharedInput = {
  title: string;
  text: string;
  url: string;
  files: File[];
  /** Names of shared files the service worker skipped (wrong type or over a cap). */
  rejected: string[];
};

type SharedMetaFile = { name?: unknown; type?: unknown; size?: unknown; key?: unknown };
type SharedMeta = {
  title?: unknown;
  text?: unknown;
  url?: unknown;
  files?: unknown;
  rejected?: unknown;
};

function syntheticUrl(basePath: string, path: string): string {
  const base = basePath.replace(/\/+$/, '');
  return `${window.location.origin}${base}${path}`;
}

function stringValue(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/**
 * Read a share-in payload stored by the service worker in the Cache API.
 * Returns null when the payload is missing, expired, malformed or Cache
 * Storage is unavailable. The cache name is strictly validated first.
 */
export async function readSharedInput(id: string, basePath = ''): Promise<SharedInput | null> {
  if (!isValidShareId(id)) return null;
  if (typeof window === 'undefined' || typeof caches === 'undefined') return null;

  try {
    const cache = await caches.open(`${SHARE_CACHE_PREFIX}${id}`);
    const metaResponse = await cache.match(syntheticUrl(basePath, `/__sharein/${id}/meta`));
    if (!metaResponse) return null;
    const parsed = (await metaResponse.json()) as SharedMeta | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const meta = parsed;

    const files: File[] = [];
    const entries = Array.isArray(meta.files) ? (meta.files as SharedMetaFile[]) : [];
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const key = typeof entry.key === 'string' && /^\d+$/.test(entry.key) ? entry.key : null;
      if (!key) continue;
      const fileResponse = await cache.match(syntheticUrl(basePath, `/__sharein/${id}/file/${key}`));
      if (!fileResponse) continue;
      const blob = await fileResponse.blob();
      const type = typeof entry.type === 'string' ? entry.type : fileResponse.headers.get('content-type') || blob.type || '';
      let name = typeof entry.name === 'string' && entry.name ? entry.name : `shared-file-${key}`;
      const headerName = fileResponse.headers.get('x-file-name');
      if (headerName) {
        try {
          const decoded = decodeURIComponent(headerName);
          if (decoded) name = decoded;
        } catch {
          // Keep the metadata filename when the header is malformed.
        }
      }
      files.push(new File([blob], name, { type }));
    }

    const rejected = Array.isArray(meta.rejected)
      ? meta.rejected.filter((item): item is string => typeof item === 'string' && item.length > 0).slice(0, 50)
      : [];

    return {
      title: stringValue(meta.title, SHARE_MAX_TITLE_LENGTH),
      text: stringValue(meta.text, SHARE_MAX_TEXT_LENGTH),
      url: stringValue(meta.url, SHARE_MAX_URL_LENGTH),
      files,
      rejected,
    };
  } catch {
    return null;
  }
}

/** Delete a stored share-in payload once it is no longer needed. */
export async function clearSharedInput(id: string): Promise<void> {
  if (!isValidShareId(id)) return;
  if (typeof caches === 'undefined') return;
  try {
    await caches.delete(`${SHARE_CACHE_PREFIX}${id}`);
  } catch {
    // Cache Storage can be unavailable in private or insecure contexts.
  }
}
