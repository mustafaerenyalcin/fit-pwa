/**
 * FIT service worker: sayfa önce ağdan, diğer dosyalar önce önbellekten gelir.
 * BUILD ve BUILD_ASSETS derleme sırasında vite.config.js tarafından doldurulur.
 */
const BUILD = 'dev';
const BUILD_ASSETS = [];
const CACHE_NAME = `fit-${BUILD}`;
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/gizlilik.html',
  '/kosullar.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/images/programs/abs-beginner.jpg',
  '/images/programs/abs-intermediate.jpg',
  '/images/programs/abs-advanced.jpg',
  '/images/programs/chest-beginner.jpg',
  '/images/programs/chest-intermediate.jpg',
  '/images/programs/chest-advanced.jpg',
  '/images/programs/arm-beginner.jpg',
  '/images/programs/arm-intermediate.jpg',
  '/images/programs/leg-beginner.jpg',
  '/images/programs/leg-advanced.jpg',
  '/images/programs/back-beginner.jpg',
  '/images/programs/back-advanced.jpg',
];

// Install: Cache critical application shell resiliently & skip waiting immediately
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled([...STATIC_ASSETS, ...BUILD_ASSETS].map((asset) => cache.add(asset)))
    )
  );
});

// Activate: Purge ALL old caches immediately and claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: Strategic offline-first routing
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle GET requests
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Bypass Supabase API, Edge Functions, and external analytics
  if (url.origin !== self.location.origin || url.pathname.includes('/functions/')) {
    return;
  }

  // 1. Navigation requests (HTML): Network first with offline cache fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((response) => {
          const ct = response?.headers?.get('content-type') || '';
          if (response && response.ok && ct.includes('text/html') && (url.pathname === '/' || url.pathname === '/index.html')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(async () => {
          const match = await caches.match('/');
          if (match) return match;
          return (await caches.match('/index.html')) || Response.error();
        })
    );
    return;
  }

  // 2. Static assets (JS, CSS, Images): Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      const fetchPromise = fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, responseToCache));
          }
          return networkResponse;
        })
        .catch(() => Response.error());

      return cachedResponse || fetchPromise;
    })
  );
});
