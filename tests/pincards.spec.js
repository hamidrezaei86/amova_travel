// Map pin cards you can act on (Dec 23 2026, staging first): Add to plan / Stay here on the map card, a larger card with
// a description and history (places) or the hotel's description and guest review summary (hotels), Visit here / Stay here.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

const built = async page => test.skip(!(await page.evaluate(() => typeof ppOpen === 'function')), 'pin card actions not on this page yet');
async function demoTrip(page) {
  await page.waitForSelector('#dest', { state: 'visible' });
  if (await page.locator('#welSkip').isVisible().catch(() => false)) await page.click('#welSkip');
  const not = page.locator('#welIn button', { hasText: 'Not now' }); if (await not.count()) await not.click();
  await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load');
  await expect(page.locator('#cityList')).toContainText('Roma');
}
// Wikipedia and Amova's hotel look-up answer with small fixtures
async function fixtures(page) {
  await page.route(/wikipedia\.org\/w\/api\.php.*prop=extracts/, r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ query: { pages: { 1: { pageid: 1, title: 'Test Sight', fullurl: 'https://en.wikipedia.org/wiki/Test_Sight', extract: 'The Test Sight (Italian: Vista) is a famous square. It is busy all day. It has a fountain. A fourth sentence.\n\n\n== History ==\n\n=== Early years ===\nThe square was laid out in 1520 by the pope. It was rebuilt in 1700.\n\n\n== Gallery ==\nPhotos.' } } } }) }));
  await page.route(/api\.amovatravel\.com\/hotel-info/, r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ enabled: true, found: true, about: 'A quiet hotel near the old town.', rating: 8.6, reviewCount: 912, summary: { pros: ['Friendly staff'], cons: ['Small rooms'], categories: [{ name: 'Cleanliness', rating: 9.1 }] }, reviews: [{ text: 'Great breakfast on the terrace.', who: 'Anna', country: 'IT', score: 9, date: '2026-10-02', source: 'Nuitée' }] }) }));
}

test('a place card on the map adds it to the plan, opens a larger card with history, and Visit here works', async ({ page }) => {
  const errors = await offline(page); await fixtures(page); await open(page); await built(page); await demoTrip(page);
  await page.click('.step[data-step="explore"]');
  await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 });
  await page.evaluate(() => { const c = cur(); window.__s = { wid: '4242', name: 'Test Sight', lat: c.lat + .002, lng: c.lng + .002, emoji: '⛲', cat: (CATS[0] || {}).k, dur: 45, img: '', desc: 'square' }; map.jumpTo({ center: [window.__s.lng, window.__s.lat], zoom: 15, padding: pad() }); pinShow(suggInfo(window.__s)); });
  const card = page.locator('.pppop .pprev'); await expect(card).toBeVisible();
  const add = card.locator('[data-ppadd]'); await expect(add).toHaveText('+ Add to plan');
  await add.click();
  expect(await page.evaluate(() => S.places.some(p => p.name === 'Test Sight'))).toBe(true);
  await expect(page.locator('.pppop [data-ppadd]')).toHaveText('✓ In your plan');
  await page.locator('.pppop [data-ppadd]').click();   // takes it out again
  expect(await page.evaluate(() => S.places.some(p => p.name === 'Test Sight'))).toBe(false);
  await page.locator('.pppop .pprev b').click();   // the card itself opens the larger card
  const big = page.locator('#ppSheet.on .ppbig'); await expect(big).toBeVisible();
  await expect(big.locator('h2')).toHaveText('Test Sight');
  await expect(big).toContainText('The Test Sight is a famous square. It is busy all day. It has a fountain.');
  await expect(big).not.toContainText('A fourth sentence');
  await expect(big).toContainText('laid out in 1520 by the pope');
  await expect(big).not.toContainText('Early years');
  await expect(big.locator('.pbsrc a')).toHaveText('Wikipedia');
  await big.locator('.pbgo').click();
  expect(await page.evaluate(() => S.places.some(p => p.name === 'Test Sight'))).toBe(true);
  await expect(big.locator('.pbgo')).toContainText('In your plan');
  await big.locator('[data-ppclose]').click(); await expect(page.locator('#ppSheet')).not.toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test('a hotel card on the map has Stay here; its larger card shows the description and what guests say', async ({ page }) => {
  const errors = await offline(page); await fixtures(page); await open(page); await built(page); await demoTrip(page);
  await page.click('.step[data-step="stay"]');
  await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 });
  await page.evaluate(() => { const cid = cur().id; (S.hotelBy ||= {})[cid] = { key: 'x', list: [{ name: 'Hotel Test', lat: cur().lat + .001, lng: cur().lng, kind: 'hotel', stars: 3, img: '', area: 'Centro', walk: 6 }] }; renderStay(); drawStay(); map.jumpTo({ center: [cur().lng, cur().lat + .001], zoom: 15, padding: pad() }); });
  const pin = page.locator('.pin.hpin').first(); await expect(pin).toBeAttached({ timeout: 10000 });
  await pin.dispatchEvent('click');
  const card = page.locator('.pppop .pprev'); await expect(card).toBeVisible();
  await expect(card.locator('[data-ppstay]')).toHaveText('Stay here');
  await card.locator('[data-ppmore]').click();
  const big = page.locator('#ppSheet.on .ppbig'); await expect(big).toBeVisible();
  await expect(big).toContainText('A quiet hotel near the old town.');
  await expect(big).toContainText('8.6 / 10'); await expect(big).toContainText('912 reviews');
  await expect(big).toContainText('Friendly staff'); await expect(big).toContainText('Small rooms'); await expect(big).toContainText('Cleanliness');
  await expect(big).toContainText('Great breakfast on the terrace.'); await expect(big).not.toContainText('Nuitée');   // Nuitée's terms ask for no credit line, so the card shows none (staging Dec 23, live Dec 25)
  await big.locator('[data-ppstay]').click();
  expect(await page.evaluate(() => basesC().some(b => b.name === 'Hotel Test'))).toBe(true);
  await expect(big.locator('.pbgo')).toHaveText('✓ Your base');
  expect(errors).toEqual([]);
});

test('a hotel with no review data says so and shows nothing made up', async ({ page }) => {
  const errors = await offline(page); await open(page); await built(page); await demoTrip(page);   // the hotel look-up is offline here
  await page.click('.step[data-step="stay"]');
  await page.evaluate(() => { const cid = cur().id; (S.hotelBy ||= {})[cid] = { key: 'x', list: [{ name: 'Hotel Empty', lat: cur().lat + .001, lng: cur().lng, kind: 'hotel', stars: 2, img: '' }] }; renderStay(); drawStay(); ppOpen(hotelInfo(HB().list[0])); });
  const big = page.locator('#ppSheet.on .ppbig'); await expect(big).toContainText('No guest reviews are available for this hotel yet.');
  await expect(big.locator('blockquote')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('in Go the map card only reads: no Add to plan', async ({ page }) => {
  const errors = await offline(page); await open(page); await built(page); await demoTrip(page);
  await page.click('.step[data-step="explore"]');
  await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 });
  await page.evaluate(() => { S.step = 'go'; const c = cur(); pinShow(suggInfo({ wid: 'o1', name: 'Go Sight', lat: c.lat, lng: c.lng, emoji: '⛲', cat: 'x', img: '' })); });
  const card = page.locator('.pppop .pprev'); await expect(card).toBeVisible();
  await expect(card.locator('[data-ppadd]')).toHaveCount(0); await expect(card.locator('[data-ppmore]')).toBeVisible();
  expect(errors).toEqual([]);
});

// Dec 23 (Hamid's call): pins trailed behind the map and "swam" on pan/zoom, like stickers on top of it. A pin's position is
// MapLibre's inline transform, so no transition or animation may touch transform; every pin must sit on its spot mid-pan.
test('a hovered map pin keeps its size, so overlapping saved pins do not flicker', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="explore"]');
  await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 });
  // a pin that grew under the pointer covered its neighbour and the card flipped between them, so no :hover rule may resize a pin
  const grow = await page.evaluate(() => [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules]; } catch (e) { return []; } })
    .flatMap(r => r.cssRules ? [...r.cssRules] : [r]).filter(r => r.selectorText && /\.pin[^,]*:hover/.test(r.selectorText) && /(^|[;\s])(scale|transform|width|height)\s*:/.test(r.style.cssText)).map(r => r.cssText));
  expect(grow).toEqual([]);
  expect(errors).toEqual([]);
});

test('map pins stay glued to the map while it pans and zooms', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="explore"]');
  await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const c = cur(); map.jumpTo({ center: [c.lng, c.lat], zoom: 14 });
    const pts = Array.from({ length: 40 }, (_, i) => [c.lat + (i % 8 - 4) * .002, c.lng + (Math.floor(i / 8) - 2) * .003]);
    const ms = pts.map((p, i) => addMk('qc', p[0], p[1], '☕', i % 2 ? 'hotel spt' : 'sugg', ''));
    const st = getComputedStyle(ms[1].getElement());
    const off = () => Math.max(...ms.map((m, i) => { const b = m.getElement().getBoundingClientRect(), mb = map.getContainer().getBoundingClientRect(), q = map.project([pts[i][1], pts[i][0]]);
      return Math.hypot(b.left + b.width / 2 - mb.left - q.x, b.top + b.height / 2 - mb.top - q.y); }));
    await new Promise(r => setTimeout(r, 500));
    map.panBy([300, 160], { duration: 600 }); await new Promise(r => setTimeout(r, 250)); const mid = off();
    map.zoomTo(15.5, { duration: 600 }); await new Promise(r => setTimeout(r, 250)); const midZ = off();
    clearMk('qc');
    return { mid, midZ, anim: st.animationName, trans: st.transitionProperty };
  });
  expect(r.mid).toBeLessThan(3); expect(r.midZ).toBeLessThan(3);
  expect(r.anim).not.toBe('sp');   // the coffee/meal pin no longer borrows the loading spinner's spin
  expect(r.trans).not.toMatch(/transform|all/);
  expect(errors).toEqual([]);
});

test('Stay map: hotel pins that would sit on top of one another are hidden until you zoom in (Dec 25 launch audit)', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    if (!map) return { skip: true };
    // forty hotels packed into one block, as in central Lisbon
    const c = map.getCenter(); const list = Array.from({ length: 40 }, (_, i) => ({ name: 'Crowd ' + i, lat: c.lat + (i % 8) * 0.0004, lng: c.lng + Math.floor(i / 8) * 0.0004, stars: 3 }));
    S.step = 'stay'; hotelMk = {}; clearMk('hotel');
    list.forEach((x, i) => { hotelMk[i] = addMk('hotel', x.lat, x.lng, '3★', 'hotel hpin', '', () => {}); });
    map.jumpTo({ center: c, zoom: 12 }); declutterHotels();
    const shown12 = Object.values(hotelMk).filter(m => !m.getElement().classList.contains('crowd')).length;
    map.jumpTo({ center: c, zoom: 18 }); declutterHotels();
    const shown18 = Object.values(hotelMk).filter(m => !m.getElement().classList.contains('crowd')).length;
    const pts = Object.values(hotelMk).filter(m => !m.getElement().classList.contains('crowd')).map(m => map.project(m.getLngLat()));
    let overlap = 0; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.abs(pts[i].x - pts[j].x) < 34 && Math.abs(pts[i].y - pts[j].y) < 26) overlap++;
    return { shown12, shown18, overlap, first: !hotelMk[0].getElement().classList.contains('crowd') };
  });
  if (r.skip) test.skip(true, 'map not available in this run');
  expect(r.shown12).toBeLessThan(10); expect(r.shown18).toBeGreaterThan(r.shown12); expect(r.overlap).toBe(0); expect(r.first).toBe(true);
});

test('Explore map: suggested places that would sit on top of one another are hidden until you zoom in; saved places always show', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    if (!map) return { skip: true };
    const c = map.getCenter(); S.step = 'explore'; clearMk('sugg'); clearMk('pick'); clearMk('hotel');
    for (let i = 0; i < 30; i++) addMk('sugg', c.lat + (i % 6) * 0.0003, c.lng + Math.floor(i / 6) * 0.0003, '🏛', 'sugg', '', () => {});
    addMk('pick', c.lat, c.lng, '❤', 'pick', '', () => {});
    map.jumpTo({ center: c, zoom: 12 }); declutterHotels();
    const vis = () => (MK.sugg || []).filter(m => !m.getElement().classList.contains('crowd')).length;
    const shown12 = vis(); map.jumpTo({ center: c, zoom: 18.5 }); declutterHotels(); const shown18 = vis();
    return { shown12, shown18, pick: !MK.pick[0].getElement().classList.contains('crowd') };
  });
  if (r.skip) test.skip(true, 'map not available in this run');
  expect(r.shown12).toBeLessThan(5); expect(r.shown18).toBeGreaterThan(r.shown12); expect(r.pick).toBe(true);
});

test('inside ChatGPT or Claude the card of a tapped pin stays on the map beside the panel, wherever the pin is', async ({ page }) => {
  const errors = await offline(page); await fixtures(page); await page.setViewportSize({ width: 638, height: 721 }); await open(page); await built(page); await demoTrip(page);
  await page.evaluate(() => { document.documentElement.classList.add('embed', 'emb-side'); go('explore'); }); await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 }); await page.waitForTimeout(1500);   // the first fit of the map is over
  for (const [x, y] of [[466, 520], [600, 120], [330, 680], [470, 300]]) {   // low, top right, bottom left, middle
    await page.evaluate(([x, y]) => { const c = cur(); popup?.remove(); map.jumpTo({ center: [c.lng, c.lat], zoom: 14 }); const p = map.unproject([x, y]); pinShow(suggInfo({ wid: '4242', name: 'Test Sight', lat: p.lat, lng: p.lng, emoji: '⛲', cat: (CATS[0] || {}).k, dur: 45, img: '', desc: 'square' })); }, [x, y]);
    await expect(page.locator('.pppop .pprev')).toBeVisible();   // the map settles with the whole card beside the panel, clear of the buttons at the top
    await expect.poll(() => page.evaluate(() => { const c = document.querySelector('.pppop')?.getBoundingClientRect(), p = document.querySelector('#panel').getBoundingClientRect(); if (!c || map.isMoving()) return 'moving'; const o = [c.left - p.right < 0 && 'left', innerWidth - c.right < 0 && 'right', c.top < 44 && 'top', innerHeight - c.bottom < 0 && 'bottom'].filter(Boolean); return o.length ? 'outside: ' + o + ' ' + Math.round(c.left) + ',' + Math.round(c.top) : 'inside'; }), { timeout: 6000, message: 'pin at ' + x + ',' + y }).toBe('inside'); }
  expect(errors).toEqual([]); });

test('inside ChatGPT or Claude the narrow panel never scrolls sideways and amounts stay in one piece', async ({ page }) => {
  await offline(page); await page.setViewportSize({ width: 638, height: 721 }); await open(page); await built(page); await demoTrip(page);
  await page.evaluate(() => { document.documentElement.classList.add('embed', 'emb-side'); S.settings.budget = 10000; localStorage.setItem('amova.currency', 'CAD'); go('where'); }); await page.waitForTimeout(500);
  const one = await page.evaluate(() => { const b = [...document.querySelectorAll('.bp-f')].find(e => /Budget/i.test(e.textContent)).querySelector('b'), r = document.createRange(); r.selectNodeContents(b); return { t: b.textContent, lines: new Set([...r.getClientRects()].map(x => Math.round(x.top))).size }; });
  expect(one.t).toContain('10,000'); expect(one.lines).toBe(1);
  await page.getByText('Pace, getting around').first().click(); await page.waitForTimeout(400);
  const over = () => page.evaluate(() => { const b = document.querySelector('#panel .body'); return b.scrollWidth - b.clientWidth; });
  expect(await over()).toBeLessThanOrEqual(0); await page.setViewportSize({ width: 605, height: 721 }); await page.addStyleTag({ content: '*{font-family:"DejaVu Sans",monospace!important}' }); await page.waitForTimeout(300); expect(await over(), 'a wider font in the narrowest side panel').toBeLessThanOrEqual(0); });

test.describe('with a mouse', () => { test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } });
for (const [where, w, h, cls] of [['the site on a computer', 1280, 800, ''], ['a wide ChatGPT or Claude window', 830, 807, 'emb-side'], ['a narrow ChatGPT or Claude window', 477, 807, 'emb-narrow']])
  test('a pin clicked with a mouse keeps its card open when the map moves: ' + where, async ({ page }) => {
    if (cls) await page.addInitScript(() => { window.AMOVA_EMBED = 1; });
    const errors = await offline(page); await fixtures(page); await page.setViewportSize({ width: w, height: h }); await open(page); await built(page); await demoTrip(page);
    await page.evaluate(cls => { if (cls) document.documentElement.classList.add('embed', cls); go('explore'); }, cls); await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 }); await page.waitForTimeout(2500);
    await page.evaluate(() => { drawExplore = () => {}; map.stop(); clearMk('pick'); clearMk('hotel'); clearMk('sugg'); const c = map.unproject([innerWidth - 90, 200]), s = { wid: '91', name: 'Test Sight', lat: c.lat, lng: c.lng, emoji: '⛲', cat: (CATS[0] || {}).k, dur: 45, img: '', desc: 'square' }; pinPrev(addMk('sugg', s.lat, s.lng, s.emoji, 'sugg', '', () => focusSugg(s), s.name), () => suggInfo(s)); });   // as the Explore map adds it
    const pin = page.locator('.pin.sugg').first(); await expect(pin).toBeVisible(); const b = await pin.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); expect(await page.evaluate(() => matchMedia('(hover:hover)').matches)).toBe(true); await page.mouse.down(); await page.mouse.up();
    await page.waitForTimeout(1800); const card = page.locator('.pppop .pprev'); await expect(card).toBeVisible();   // the pointer has not moved, the pin has
    const c = await page.evaluate(() => { const r = document.querySelector('.pppop').getBoundingClientRect(); return [r.top, innerWidth - r.right, r.left]; }); expect(Math.min(...c)).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]); });
  test('in the chat window the collapse button sits on the edge of the panel', async ({ page }) => {
    await page.addInitScript(() => { window.AMOVA_EMBED = 1; }); await offline(page); await page.setViewportSize({ width: 900, height: 807 }); await open(page); await page.evaluate(() => document.documentElement.classList.add('embed', 'emb-side')); await page.waitForTimeout(500);
    await expect.poll(() => page.evaluate(() => { const p = document.querySelector('#panel').getBoundingClientRect(), b = document.querySelector('#rvCol').getBoundingClientRect(); return Math.abs(b.left + b.width / 2 - p.right); })).toBeLessThan(16); });   // both glide to their place
});
test('a sight the map does not know by its English name is found on Wikipedia, near the city only and only when the title matches', async ({ page }) => {
  await offline(page); let asked = ''; const page_ = (title, index, lat, lon) => ({ title, index, coordinates: [{ lat, lon }] });
  await page.route(/en\.wikipedia\.org\/w\/api\.php.*generator=search/, r => { asked = new URL(r.request().url()).searchParams.get('gsrsearch'); return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ query: { pages: { 1: page_('Parque das Nações', 1, 38.765, -9.095), 2: page_('Lisbon Oceanarium', 2, 38.7635, -9.0937), 3: page_('Porto Tower', 3, 41.15, -8.61) } } }) }); });
  await open(page); const near = n => page.evaluate(n => { S.cities = [{ id: 'l', name: 'Lisbon', lat: 38.7223, lng: -9.1393, nights: 2 }]; return geoNear(n, 'Lisbon'); }, n);
  const g = await near('Lisbon Oceanarium'); expect(g).toMatchObject({ name: 'Lisbon Oceanarium', lat: 38.7635, lng: -9.0937 }); expect(asked).toBe('Lisbon Oceanarium nearcoord:40km,38.7223,-9.1393');
  expect(await near('Lisbon Aquapark')).toBeNull(); expect(await near('Porto Tower')).toBeNull(); expect(await near('Lisbon')).toBeNull(); });
