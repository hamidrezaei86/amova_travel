// The app opens without a connection. The site is served here by a small server of its own, so a "release" can be played and the connection really is gone.
const { test, expect } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path'), { offline } = require('./helpers');
const ROOT = path.join(__dirname, '..'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
test.use({ serviceWorkers: 'allow' });
let site, base, swap;   // swap(url) -> { status, body } plays another answer for one address
test.beforeEach(async () => { swap = () => null;
  site = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), x = swap(u), f = path.join(ROOT, u.endsWith('/') ? u + 'index.html' : u);
    if (x) { r.writeHead(x.status || 200, { 'Content-Type': TYPE[path.extname(u)] || 'text/html' }); return r.end(x.body || ''); }
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); }); });
  await new Promise(ok => site.listen(0, ok)); base = `http://localhost:${site.address().port}/`; });
test.afterEach(async () => { site.closeAllConnections?.(); await new Promise(ok => site.close(ok)); });

// the first visit: open the app, let the service worker settle (the page itself only registers it on https), and keep a trip
async function visit(page) {
  await offline(page); await page.route(base + '**', r => r.continue());
  await page.goto(base); await page.waitForFunction(() => typeof go === 'function');
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }));
    (S.cities ||= []).push({ id: 'c1', name: 'Porto', sub: 'Portugal', country: 'Portugal', lat: 41.15, lng: -8.61, nights: 3 }); save(); });
  await page.waitForFunction(k => Object.keys(localStorage).some(x => (localStorage[x] || '').includes(k)), 'Porto'); }
const tripShown = page => page.waitForFunction(() => typeof cities === 'function' && cities().some(c => c.name === 'Porto'), null, { timeout: 15000 });

test('a trip opens offline after a single visit', async ({ page, context }) => {
  await visit(page); await context.setOffline(true);
  await page.goto(base); await tripShown(page); });

test('opening another page first does not cost the traveler the trip, and that page leads to the app when offline', async ({ page, context }) => {
  await visit(page); await page.goto(base + 'privacy.html'); await context.setOffline(true);
  await page.goto(base); await tripShown(page);
  await page.goto(base + 'fa/'); await tripShown(page); expect(page.url()).toBe(base); });

test('a release that arrives only in part leaves the earlier copy working offline', async ({ page, context }) => {
  await visit(page);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/assets\/app\.[0-9a-f]{4}/g, 'assets/app.ffff');   // new names for every file, none of which can be loaded
  swap = u => u === '/' ? { body: html } : u.includes('/assets/app.ffff') ? { status: 503 } : null;
  await page.goto(base); await page.waitForTimeout(500); await context.setOffline(true);
  await page.goto(base); await tripShown(page); });

test('a Wi-Fi sign-in page is never kept as the app', async ({ page, context }) => {
  await visit(page); swap = u => u === '/' ? { body: '<h1>Hotel Wi-Fi</h1>' } : null;
  await page.goto(base); await page.waitForTimeout(500); await context.setOffline(true);
  await page.goto(base); await tripShown(page); });

test('the traveler\'s own language is there offline after one visit', async ({ page, context }) => {
  await page.addInitScript(() => { try { localStorage.setItem('amova_lang', 'it'); } catch (e) {} }); await visit(page); expect(await page.evaluate(() => LANG)).toBe('it');
  await page.evaluate(async () => (await navigator.serviceWorker.ready).active.postMessage({ keep: document.querySelector('script[src^="assets/lang/"]').src }));   // the page does this itself on https
  await page.waitForFunction(async () => !!(await caches.match(document.querySelector('script[src^="assets/lang/"]').src)));
  await context.setOffline(true); await page.goto(base); await tripShown(page); expect(await page.evaluate(() => !!LX)).toBe(true); });
