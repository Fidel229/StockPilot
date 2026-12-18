/* Service worker StockPilot — application en ligne, installable (PWA).
 * - Ne met jamais en cache les appels /api (les données de stock restent toujours fraîches).
 * - Met en cache l'enveloppe hors connexion et les ressources statiques (icônes, assets hashés).
 * - En cas de navigation sans réseau, affiche /offline.html.
 */
const VERSION = 'v1';
const SHELL_CACHE = `stockpilot-shell-${VERSION}`;
const RUNTIME_CACHE = `stockpilot-runtime-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [
  OFFLINE_URL,
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isStaticAsset(url) {
  if (url.pathname === '/sw.js' || url.pathname === OFFLINE_URL) return false;
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname.startsWith('/products/')) return true;
  return /\.(?:css|js|png|jpe?g|svg|ico|webp|woff2?|webmanifest)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API : réseau uniquement, jamais de réponse de stock mise en cache.
  if (url.pathname.startsWith('/api/')) return;

  // Navigations (HTML) : réseau d'abord, écran hors connexion en secours.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          const offline = (await cache.match(OFFLINE_URL)) || (await caches.match(OFFLINE_URL));
          if (offline) return offline;
          return new Response('StockPilot est hors connexion. Vérifiez votre accès Internet puis réessayez.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  // Ressources statiques : cache d'abord (les assets Vite sont hashés), puis réseau.
  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response && response.ok && response.type === 'basic') {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        } catch (error) {
          const fallback = await caches.match(request, { ignoreSearch: true });
          if (fallback) return fallback;
          throw error;
        }
      })(),
    );
  }
});
