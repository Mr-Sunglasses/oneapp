/*
 * OneApp service worker (plan section 6.6).
 * - precaches the app shell, home page, offline page and icons
 * - caches each tool page and its static chunks on first visit
 * - network-first for navigations so updates are picked up, with cached fallback
 * - cache-first for immutable /_next/static assets and WASM
 * - never caches API responses containing user input
 * A new version waits until the user taps "Refresh" in the update prompt.
 */
const VERSION = new URL(self.location.href).searchParams.get('v') || 'oneapp-v1';
const CACHE_PREFIX = 'oneapp-';
const SHELL_CACHE = `${CACHE_PREFIX}${VERSION}-shell`;
const RUNTIME_CACHE = `${CACHE_PREFIX}${VERSION}-runtime`;
const ROOT = new URL('./', self.location.href);
const scopePath = ROOT.pathname.replace(/\/$/, ''); // '' or '/oneapp'
const MAX_RUNTIME_ENTRIES = 100;
// Pages that can contain signed-in state or sensitive input are never cached.
const NO_CACHE_PATHS = ['/share', '/login', '/settings', '/favourites'];

// Share-in payloads live in their own per-share caches (see src/lib/share-in.ts
// for the matching constants and validation rules).
const SHARE_CACHE_PREFIX = 'oneapp-sharein-';
const MAX_SHARE_CACHES = 5;
const SHARE_MAX_FILES = 30;
const SHARE_MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const SHARE_MAX_PDF_BYTES = 50 * 1024 * 1024;
const SHARE_MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const SHARE_MAX_TITLE = 500;
const SHARE_MAX_TEXT = 64 * 1024;
const SHARE_MAX_URL = 8000;

function scoped(path) {
  return new URL(`${scopePath}${path}`, self.location.origin).href;
}

const PRECACHE = [
  scoped('/'),
  scoped('/offline'),
  scoped('/manifest.webmanifest'),
  scoped('/icons/icon-192.png'),
  scoped('/icons/icon-512.png'),
  scoped('/icons/icon-maskable-512.png'),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })))))
      .then(() => {
        // Do not call skipWaiting here: the page shows a "new version" prompt.
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith(CACHE_PREFIX) &&
                !key.startsWith(SHARE_CACHE_PREFIX) &&
                key !== SHELL_CACHE &&
                key !== RUNTIME_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data.type === 'CLEAR_CACHES') {
    // Logout clears cached pages/tool responses and any pending shared files;
    // the app shell stays for offline use.
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all([
          caches.delete(RUNTIME_CACHE),
          ...keys.filter((key) => key.startsWith(SHARE_CACHE_PREFIX)).map((key) => caches.delete(key)),
        ]),
      ),
    );
  }
});

function isSensitivePath(path) {
  return NO_CACHE_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function pathWithinScope(url) {
  return url.pathname.slice(scopePath.length) || '/';
}

function isCacheable(response) {
  return Boolean(response && response.ok && response.type === 'basic' && !response.redirected);
}

async function cachePut(request, response) {
  if (!isCacheable(response)) return response;
  // Clone synchronously before any await so the page can stream the original body.
  const copy = response.clone();
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    await cache.put(request, copy);
    // Keep the runtime cache bounded; keys() is in insertion order, so trim oldest.
    const keys = await cache.keys();
    if (keys.length > MAX_RUNTIME_ENTRIES) {
      const excess = keys.length - MAX_RUNTIME_ENTRIES;
      await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
    }
  } catch {
    // Quota errors must never break the response.
  }
  return response;
}

async function handleNavigation(request) {
  try {
    const response = await fetch(request);
    const url = new URL(request.url);
    const path = pathWithinScope(url);
    // Cache page HTML (including tool pages) for offline use, but never cache
    // query-string navigations (e.g. share target) or sensitive/account pages.
    if (isCacheable(response) && !url.search && !isSensitivePath(path) && !path.startsWith('/api/')) {
      void cachePut(request, response);
    }
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: false });
    if (cached) return cached;
    const cachedWithoutSearch = await caches.match(request, { ignoreSearch: true });
    if (cachedWithoutSearch) return cachedWithoutSearch;
    const offline = await caches.match(scoped('/offline'));
    if (offline) return offline;
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function handleStatic(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  return cachePut(request, response);
}

async function handleRsc(request) {
  // Next.js client-side navigation payloads: network first, fall back to cache when offline.
  try {
    const response = await fetch(request);
    const path = pathWithinScope(new URL(request.url));
    if (isCacheable(response) && !isSensitivePath(path) && !path.startsWith('/api/')) {
      void cachePut(request, response);
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

function createShareId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function shareString(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function isSharedFileEntry(value) {
  return Boolean(value) && typeof value === 'object' && typeof value.name === 'string' && typeof value.size === 'number';
}

function shareFileKindOf(file) {
  const type = String(file.type || '').toLowerCase();
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  return null;
}

async function trimShareCaches(currentId) {
  try {
    const keys = (await caches.keys()).filter((key) => key.startsWith(SHARE_CACHE_PREFIX));
    if (keys.length <= MAX_SHARE_CACHES) return;
    const currentKey = `${SHARE_CACHE_PREFIX}${currentId}`;
    const others = keys.filter((key) => key !== currentKey);
    const entries = await Promise.all(
      others.map(async (key) => {
        const id = key.slice(SHARE_CACHE_PREFIX.length);
        let createdAt = 0;
        try {
          const cache = await caches.open(key);
          const metaResponse = await cache.match(scoped(`/__sharein/${id}/meta`));
          if (metaResponse) {
            const meta = await metaResponse.json();
            if (typeof meta.createdAt === 'number') createdAt = meta.createdAt;
          }
        } catch {
          // Unreadable metadata is treated as oldest and trimmed first.
        }
        return { key, createdAt };
      }),
    );
    entries.sort((a, b) => a.createdAt - b.createdAt);
    const excess = entries.length - (MAX_SHARE_CACHES - 1);
    if (excess > 0) await Promise.all(entries.slice(0, excess).map((entry) => caches.delete(entry.key)));
  } catch {
    // Trimming must never fail the share itself.
  }
}

async function handleSharePost(request) {
  let createdCache = null;
  try {
    const form = await request.formData();
    const incoming = form
      .getAll('files')
      .filter(isSharedFileEntry)
      .filter((entry) => entry.size > 0);

    const accepted = [];
    const rejected = [];
    let total = 0;
    for (const file of incoming) {
      const kind = shareFileKindOf(file);
      if (!kind) {
        rejected.push(file.name);
        continue;
      }
      const max = kind === 'image' ? SHARE_MAX_IMAGE_BYTES : SHARE_MAX_PDF_BYTES;
      if (file.size > max) {
        rejected.push(file.name);
        continue;
      }
      if (accepted.length >= SHARE_MAX_FILES) {
        rejected.push(file.name);
        continue;
      }
      if (total + file.size > SHARE_MAX_TOTAL_BYTES) {
        rejected.push(file.name);
        continue;
      }
      total += file.size;
      accepted.push({ kind, file });
    }
    // Empty form file inputs arrive as zero-byte File objects; they are dropped silently.
    const id = createShareId();
    const cacheName = `${SHARE_CACHE_PREFIX}${id}`;
    createdCache = cacheName;
    const cache = await caches.open(cacheName);
    const metaFiles = [];
    for (let index = 0; index < accepted.length; index += 1) {
      const { file } = accepted[index];
      const key = String(index);
      const name = file.name || `shared-file-${index}`;
      const type = file.type || '';
      await cache.put(
        new Request(scoped(`/__sharein/${id}/file/${key}`)),
        new Response(file, {
          headers: {
            'Content-Type': type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(name),
          },
        }),
      );
      metaFiles.push({ name, type, size: file.size, key });
    }

    const meta = {
      title: shareString(form.get('title'), SHARE_MAX_TITLE),
      text: shareString(form.get('text'), SHARE_MAX_TEXT),
      url: shareString(form.get('url'), SHARE_MAX_URL),
      createdAt: Date.now(),
      files: metaFiles,
      rejected: rejected.slice(0, 50),
    };
    await cache.put(
      new Request(scoped(`/__sharein/${id}/meta`)),
      new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }),
    );
    await trimShareCaches(id);
    return Response.redirect(scoped(`/share?in=${encodeURIComponent(id)}`), 303);
  } catch {
    if (createdCache) {
      try {
        await caches.delete(createdCache);
      } catch {
        // Ignore cleanup failures on the error path.
      }
    }
    return Response.redirect(scoped('/share?inError=1'), 303);
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Web Share Target POST (multipart files/text). Only the scoped /share path is
  // intercepted; every other non-GET request passes through untouched.
  if (request.method === 'POST') {
    if (url.origin !== self.location.origin) return;
    if (!url.pathname.startsWith(scopePath || '/')) return;
    const postPath = pathWithinScope(url);
    if (postPath !== '/share' && postPath !== '/share/') return;
    event.respondWith(handleSharePost(request));
    return;
  }
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(scopePath || '/')) return;

  const path = url.pathname.slice(scopePath.length) || '/';
  if (path.startsWith('/api/')) return; // API responses are always live.
  if (path === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }
  if (path.startsWith('/_next/static/') || path.startsWith('/wasm/') || path.startsWith('/icons/')) {
    event.respondWith(handleStatic(request));
    return;
  }
  if (url.searchParams.has('_rsc') || request.headers.get('RSC') === '1' || request.headers.get('Next-Router-Prefetch') === '1') {
    event.respondWith(handleRsc(request));
    return;
  }
  // Other same-origin GETs (manifest, fonts, images in public/): stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => cachePut(request, response))
        .catch(() => cached || new Response('Offline', { status: 503 }));
      return cached || network;
    }),
  );
});
