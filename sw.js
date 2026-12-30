// Amova service worker: the app opens without a connection, and always prefers the newest version when online.
const CACHE = 'amova-shell-v12', OFFLINE = 'amova-offline-v1';   // OFFLINE holds maps the traveller saved; it is never cleared here
const SHELL = ['manifest.json', 'icons/amova-192.png', 'icons/amova-512.png', 'icons/amova-32.png', 'airports.json'];
// the map library itself, so pins and route lines still draw offline for everyone (tiles stay a Trip Pass/Pro download)
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.css'];
// The app page only opens offline together with the style sheet and scripts it names, so they are kept as one: the files first, then the page.
// If one can't be loaded, the page saved before by this worker (with its own files) stays.
async function keepApp(page) {
  const c = await caches.open(CACHE), html = await page.clone().text();
  const files = [...new Set(html.match(/assets\/app\.[0-9a-f]{10}\.(?:js|css)/g) || [])]; if (!files.length) throw new Error('not the app page');   // a Wi-Fi sign-in page, for example
  await Promise.all(files.map(async f => {
    if (await c.match(f)) return;
    const r = await fetch(f); if (!r.ok) throw new Error('not saved: ' + f); await c.put(f, r); }));
  await c.put('./', page); }
self.addEventListener('install', e => {
  const libs = c => Promise.all(LIBS.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok ? c.put(u, r) : null).catch(() => null)));
  e.waitUntil((async () => {
    const page = await fetch('./', { cache: 'no-cache' }); if (!page.ok) throw new Error('app page ' + page.status);
    await keepApp(page);   // the first visit is already enough to open offline; if this fails, the next visit tries again
    const c = await caches.open(CACHE); await Promise.race([Promise.all([...SHELL.map(u => c.add(u).catch(() => null)), libs(c)]), new Promise(ok => setTimeout(ok, 8000))]); })());   // nice to have: a slow network must not hold up the rest
  self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== OFFLINE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// the page names the word list of the traveler's language (Chinese, Russian, Italian): it loads before this worker is in charge on a first visit
self.addEventListener('message', e => { const u = String(e.data?.keep || ''); if (!u.startsWith(new URL('assets/lang/', self.registration.scope).href)) return;
  e.waitUntil(caches.open(CACHE).then(async c => { if (!(await c.match(u))) await c.add(u); }).catch(() => {})); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method === 'GET' && /^(tiles\.openfreemap\.org|cdnjs\.cloudflare\.com)$/.test(url.hostname)) {   // saved offline map pieces: use the saved copy, else the network
    e.respondWith(caches.open(OFFLINE).then(c => c.match(req.url)).then(hit => hit || caches.match(req.url)).then(hit => hit || fetch(req))); return; }
  if (req.method !== 'GET' || url.origin !== location.origin) return;              // maps, APIs and sign-in go straight to the network
  if (url.pathname.endsWith('/auth.html')) return;
  if (url.pathname.includes('/staging/')) return;                                   // the staging copy is never cached
  if (req.mode === 'navigate') {                                                    // the app page: network first, saved copy when offline
    const app = new URL('./', self.registration.scope).pathname, isApp = url.pathname === app || url.pathname === app + 'index.html';   // only the app page itself is kept as the offline app (a visit to Help or a guide used to replace it)
    e.respondWith(fetch(req).then(r => { if (r.ok && isApp && !url.search.includes('test=1')) e.waitUntil(keepApp(r.clone()).catch(() => {})); return r; }).catch(() => isApp ? caches.match('./') : caches.match(req).then(hit => hit || Response.redirect(app))));   // offline, any other page leads to the app at its own address, where its files are found
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => { const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => hit); return hit || net; }));
});
