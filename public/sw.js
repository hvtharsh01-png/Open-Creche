// Keeps the portal opening on a weak connection. Data requests (/api) are never cached here.
const CACHE = 'open-creche-shell-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('/', { cache: 'no-store' });
    const html = await page.clone().text();
    await cache.put('/', page);
    await cache.addAll([...html.matchAll(/"(\/assets\/[^"]+)"/g)].map((m) => m[1]));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api')) return;
  const keep = (key, response) => { if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); } return response; };
  // pages: the network first, so a new version shows at once
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((r) => keep('/', r)).catch(() => caches.match('/')));
    return;
  }
  // built files carry a version in their name, so the saved copy is safe to use
  if (url.pathname.startsWith('/assets/')) event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => keep(request, r))));
});
