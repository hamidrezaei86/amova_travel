// Amova service worker: the app opens without a connection, and always prefers the newest version when online.
const CACHE = 'amova-shell-v11', OFFLINE = 'amova-offline-v1';   // OFFLINE holds maps the traveller saved; it is never cleared here
const SHELL = ['./', 'manifest.json', 'icons/amova-192.png', 'icons/amova-512.png', 'icons/amova-32.png', 'airports.json'];
// the map library itself, so pins and route lines still draw offline for everyone (tiles stay a Trip Pass/Pro download)
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.css'];
self.addEventListener('install', e => {
  const libs = c => Promise.all(LIBS.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok ? c.put(u, r) : null).catch(() => null)));
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).then(() => libs(c))).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== OFFLINE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'GET' && /^(tiles\.openfreemap\.org|cdnjs\.cloudflare\.com)$/.test(url.hostname)) {   // saved offline map pieces: use the saved copy, else the network
    e.respondWith(caches.open(OFFLINE).then(c => c.match(req.url)).then(hit => hit || caches.match(req.url)).then(hit => hit || fetch(req))); return; }
  if (req.method !== 'GET' || url.origin !== location.origin) return;              // maps, APIs and sign-in go straight to the network
  if (url.pathname.endsWith('/auth.html')) return;
  if (url.pathname.includes('/staging/')) return;                                   // the staging copy is never cached
  if (req.mode === 'navigate') {                                                    // the app page: network first, saved copy when offline
    const app = new URL('./', self.registration.scope).pathname, isApp = url.pathname === app || url.pathname === app + 'index.html';   // only the app page itself is kept as the offline app (a visit to Help or a guide used to replace it)
    e.respondWith(fetch(req).then(r => { if (r.ok && isApp && !url.search.includes('test=1')) { const c = r.clone(); caches.open(CACHE).then(x => x.put('./', c)); } return r; }).catch(() => isApp ? caches.match('./') : caches.match(req).then(hit => hit || caches.match('./'))));
    return;
  }
  if (url.pathname.includes('/assets/lang/')) {                                     // a language's words change under the same file name and are told apart by ?v=, so an older version is used only when offline
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(async r => {
      if (r.ok) { const copy = r.clone(); await c.delete(req, { ignoreSearch: true }); await c.put(req, copy); } return r; }).catch(() => c.match(req, { ignoreSearch: true })))));
    return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => { const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => hit); return hit || net; }));
});
