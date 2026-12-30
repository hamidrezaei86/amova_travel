// Map layers button (Dec 29): five switches for map detail, native layers only, choices kept, nothing else on the map moves.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

// the same shape as the real map style: one vector source with places and streets, and the style's own mixed place names
const src = 'openmaptiles', name = (id, minzoom) => ({ id, type: 'symbol', source: src, 'source-layer': 'poi', minzoom, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'] } });
const STYLE = { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: { [src]: { type: 'vector', tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'], maxzoom: 14 } },
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#eef2f0' } }, name('poi_r1', 15), name('poi_r7', 16)] };
async function start(page, style = STYLE) {
  const errors = await offline(page); await page.route(/openfreemap\.org\/styles/, r => r.fulfill({ body: JSON.stringify(style), contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await open(page); await trip(page); return errors; }
async function trip(page) {
  await page.evaluate(() => { const plus = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), c = { id: 'c1', name: 'Rome', lat: 41.9, lng: 12.49, nights: 2, country: 'Italy' };
    S.cities = [c]; S.cur = 'c1'; S.settings.startDate = plus(20); S.suggBy = { c1: [] };
    S.places = [{ id: 'b1', type: 'base', city: 'c1', name: 'Hotel', lat: 41.9, lng: 12.49 }, { id: 'p1', type: 'stop', city: 'c1', name: 'Colosseum', lat: 41.8902, lng: 12.4922, duration: 90 }, { id: 'p2', type: 'stop', city: 'c1', name: 'Pantheon', lat: 41.8986, lng: 12.4769, duration: 60 }]; });
  await page.waitForFunction(() => { if (typeof map === 'undefined' || !map) initMap(); return map && mapOK && document.getElementById('mlBtn'); }, null, { timeout: 20000 }); }
const vis = page => page.evaluate(() => Object.fromEntries(Object.entries(mapLayers.ids()).filter(([k]) => k !== 'days').map(([k, l]) => [k, l.length && l.every(id => map.getLayoutProperty(id, 'visibility') === 'visible')])));

test('map layers: the switches show and hide map detail, and the choice is kept', async ({ page }) => {
  const errors = await start(page); await page.evaluate(() => go('explore'));
  expect(await vis(page)).toEqual({ sights: true, food: false, transit: false, useful: false });
  expect(await page.evaluate(() => ['poi_r1', 'poi_r7'].map(id => map.getLayoutProperty(id, 'visibility')))).toEqual(['none', 'none']);   // the mixed names give way
  await page.click('#mlBtn'); await expect(page.locator('#mlMenu.on')).toBeVisible();
  await expect(page.locator('#mlMenu [data-ml]')).toHaveCount(4);   // other days have no routes here
  await page.click('[data-ml="transit"]'); await page.click('[data-ml="food"]'); await page.click('[data-ml="sights"]');
  await expect(page.locator('[data-ml="transit"]')).toHaveAttribute('aria-checked', 'true');
  expect(await vis(page)).toEqual({ sights: false, food: true, transit: true, useful: false });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('amova.layers')))).toMatchObject({ sights: false, food: true, transit: true, useful: false });
  await page.reload(); await trip(page);
  expect(await vis(page)).toEqual({ sights: false, food: true, transit: true, useful: false });
  expect(errors).toEqual([]);
});

test('map layers: Other days hides only the lighter routes, on Plan and Go', async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(() => { S.step = 'plan'; }); await page.click('#mlBtn'); await expect(page.locator('#mlMenu [data-ml]')).toHaveCount(5);
  const f = () => page.evaluate(() => ['route-line', 'route-case'].map(id => JSON.stringify(map.getFilter(id) || null)));
  expect(await f()).toEqual(['null', 'null']);
  await page.click('[data-ml="days"]'); expect((await f()).every(x => /dim/.test(x))).toBe(true);
  await page.click('[data-ml="days"]'); expect(await f()).toEqual(['null', 'null']);
  expect(errors).toEqual([]);
});

test('map layers: a switch leaves the open card, the pins and the map where they are', async ({ page }) => {
  const errors = await start(page); await page.evaluate(() => go('explore')); await page.waitForTimeout(800);
  await page.evaluate(() => { pinShow({ name: 'Colosseum', lat: 41.8902, lng: 12.4922, sub: 'x', img: 'about:blank', desc: 'y' }); mapLayers.open(); }); await page.waitForTimeout(500);
  const look = () => page.evaluate(() => JSON.stringify([map.getCenter(), map.getZoom(), popup.isOpen(), popup.getElement().style.transform, [...document.querySelectorAll('.maplibregl-marker')].map(e => e.style.transform)]));
  // on a phone, opening a card lowers the panel and then moves the map so the card fits: let that finish before looking (slow machines need more than the 600 ms it takes)
  let a = ''; await expect.poll(async () => { const b = a; await page.waitForTimeout(900); a = await look(); return a === b && !(await page.evaluate(() => map.isMoving())); }, { timeout: 15000 }).toBe(true);
  for (const k of ['sights', 'food', 'transit', 'useful']) await page.click(`[data-ml="${k}"]`); expect(await look()).toBe(a);
  expect(errors).toEqual([]);
});

test('map layers: on a phone the menu lies under the map, closes with Escape, and works from the keyboard', async ({ page }) => {
  const errors = await start(page); await page.evaluate(() => go('explore'));
  await page.focus('#mlBtn'); await page.keyboard.press('Enter'); await expect(page.locator('#mlMenu.on')).toBeVisible(); await expect(page.locator('#mlMenu [data-ml="sights"]')).toBeFocused();
  await page.keyboard.press('Space'); await expect(page.locator('[data-ml="sights"]')).toHaveAttribute('aria-checked', 'false');
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const m = document.getElementById('mlMenu').getBoundingClientRect(), b = document.getElementById('mlBtn').getBoundingClientRect(); return { under: m.top > b.bottom, inside: m.left >= 0 && m.right <= innerWidth && m.bottom <= innerHeight, border: getComputedStyle(document.getElementById('mlMenu')).borderTopWidth }; });
  expect(r).toEqual({ under: true, inside: true, border: '0px' });
  await page.keyboard.press('Escape'); await expect(page.locator('#mlMenu')).toHaveCount(0); await expect(page.locator('#mlBtn')).toBeFocused();
  expect(errors).toEqual([]);
});

test('map layers: the best known sights sit on top, and the menu closes when the tab changes or a dialog opens', async ({ page }) => {
  const errors = await start(page); await page.evaluate(() => go('explore'));
  const o = await page.evaluate(() => map.getStyle().layers.map(l => l.id).filter(id => /^ml-/.test(id) && !/rail|metro/.test(id)));   // later = drawn on top = placed first
  expect(o.slice(-3)).toEqual(['ml-sights3', 'ml-sights2', 'ml-sights']); expect(o.indexOf('ml-food')).toBeGreaterThan(o.indexOf('ml-food2')); expect(o.indexOf('ml-station')).toBeGreaterThan(o.indexOf('ml-bus'));
  await page.click('#mlBtn'); await page.evaluate(() => go('stay')); await expect(page.locator('#mlMenu')).toHaveCount(0);
  await page.click('#mlBtn'); await page.evaluate(() => openFeedback()); await expect(page.locator('#mlMenu')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('map layers: with a backup map the button hides where it has nothing to switch', async ({ page }) => {
  const errors = await start(page, { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef2f0' } }] });
  await page.evaluate(() => { S.step = 'explore'; map.triggerRepaint(); }); await expect(page.locator('#mlBtn')).toBeHidden();
  await page.evaluate(() => { S.step = 'plan'; map.triggerRepaint(); }); await expect(page.locator('#mlBtn')).toBeVisible();
  expect(errors).toEqual([]);
});
