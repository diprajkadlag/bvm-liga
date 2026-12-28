/* Service Worker for BVM Liga PWA (GitHub Pages relative-scope safe) */

const SHELL_CACHE = 'bvm-liga-shell-v16';
const DATA_CACHE = 'bvm-liga-data-v6';

const PRECACHE_PATHS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './club-logo.png',
  './club-logo-pdf.png',
  './favicon.svg',
  './icons/icon-192.png?v=2',
  './icons/icon-512.png?v=2',
  './icons/icon-maskable-512.png?v=2',
  './icons/apple-touch-icon-180.png?v=2',
  './data/club-config.json',
  './data/seasons.json',
  './data/2026-27/venues.json',
  './data/2026-27/halls.json',
  './data/2026-27/teams.json',
  './data/2026-27/rosters.json',
  './data/2026-27/standings.json',
  './data/2026-27/ties.json',
  './data/2025-26/venues.json',
  './data/2025-26/halls.json',
  './data/2025-26/teams.json',
  './data/2025-26/rosters.json',
  './data/2025-26/standings.json',
  './data/2025-26/ties.json',
];

function resolveScopedUrl(relPath) {
  return new URL(relPath, self.registration.scope).toString();
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_PATHS.map((p) => {
            const url = resolveScopedUrl(p);
            return cache.add(new Request(url, { cache: 'reload' }));
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, DATA_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !validCaches.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only cache same-origin requests; bypass external APIs (Firebase, Google Maps, etc.)
  if (url.origin !== self.location.origin) return;

  // Matchday JSON data: Network-First with Cache Fallback (fresh online, works offline in gym)
  if (url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(DATA_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const dataMatch = await caches.match(request, { ignoreSearch: true });
          if (dataMatch) return dataMatch;
          const shellMatch = await caches.match(request);
          return (
            shellMatch ||
            new Response('Offline — keine zwischengespeicherten Daten.', {
              status: 503,
              statusText: 'Service Unavailable',
            })
          );
        }),
    );
    return;
  }

  // SPA navigation requests: Network-First bypassing HTTP cache so PWA/desktop always pull latest index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request.url, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(resolveScopedUrl('./index.html'), copy));
          }
          return response;
        })
        .catch(
          async () =>
            (await caches.match(resolveScopedUrl('./index.html'))) ||
            (await caches.match(resolveScopedUrl('./'))),
        ),
    );
    return;
  }

  // Static JS/CSS assets, icons & manifest: Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches
              .open(SHELL_CACHE)
              .then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    }),
  );
});
