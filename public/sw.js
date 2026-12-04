// DebateRizz service worker. Caches the app shell only (pages' HTML, built scripts and styles, fonts, icons).
// It never stores private data: it ignores everything that is not a same-origin GET, every data, auth,
// function and realtime path, and any response that sets cookies or is not ok.
// __BUILD_ID__ is replaced at build time (tools/sw-stamp.mjs), so each release gets its own cache.
const CACHE = 'debaterizz-shell-__BUILD_ID__';
const SHELL = ['/', '/icons/icon-192.png', '/icons/icon-512.png'];
// Files that keep the same name between releases: always ask the network first.
const NETWORK_FIRST = ['/manifest.webmanifest'];
const STATIC_PREFIXES = ['/assets/', '/fonts/', '/icons/'];
const NEVER = /\/(rest|auth|functions|realtime|storage)\//;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function cacheable(response) {
  if (!response || !response.ok || response.type === 'opaque') return false;
  const h = response.headers;
  return !h.has('set-cookie') && !h.has('authorization');
}

async function put(request, response) {
  if (cacheable(response)) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    // Pages: network first so a new release shows at once; the cached shell is only a fallback when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (cacheable(response)) {
            const copy = response.clone();
            caches.open(CACHE).then((c) => c.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/').then((r) => r || Response.error())),
    );
    return;
  }

  if (NETWORK_FIRST.includes(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match(request).then((r) => r || Response.error())));
    return;
  }

  if (STATIC_PREFIXES.some((p) => url.pathname.startsWith(p)) || SHELL.includes(url.pathname)) {
    // Built files have hashed names, so cache first is safe.
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => put(request, response))),
    );
  }
});
