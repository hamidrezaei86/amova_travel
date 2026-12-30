// Wide side panel (computers): hotels go from one column to two, places from two to three to four, and the card in view stays put
const { test, expect } = require('@playwright/test'); const { offline, open } = require('./helpers');
const DESK = { width: 1440, height: 900 };
const setup = page => page.evaluate(() => {
  addCity({ name: 'Lisbon', sub: 'Portugal', lat: 38.7078, lng: -9.1366, country: 'Portugal' }); S.cur = cities()[0].id; window.loadHotels = window.loadSuggestions = window.hotelPhotos = async () => {};
  S.suggBy[S.cur] = S.sugg = Array.from({ length: 24 }, (_, i) => ({ wid: 9000 + i, name: i % 5 ? 'Place ' + i : 'Miradouro da Senhora do Monte ' + i, lat: 38.7 + i * .003, lng: -9.14, cat: 'landmark', emoji: '🏰', img: '', desc: 'Hilltop Moorish castle over the old town', views: 999 - i, dur: 60, core: true, d: 900 })); (S.coreV ||= {})[S.cur] = CORE_V;
  (S.hotelBy ||= {})[S.cur] = { key: 'x', rated: true, list: Array.from({ length: 9 }, (_, i) => ({ name: i % 3 ? 'Hotel ' + i : 'Lisboa Pessoa Hotel and Spa am Marktplatz ' + i, stars: 4, area: 'Baixa', kind: 'hotel', rating: 4.5, reviewsN: 1200, img: '', lat: 38.71 + i * .003, lng: -9.14, walk: 8 + i, score: 99 - i, wifi: true, access: i % 2 === 0, web: i % 2 ? 'https://example.com' : '', rate: { total: 450, night: 150, cur: 'CAD', refundable: i % 2 === 0, at: Date.now() } })) }; });
const cols = (page, sel) => page.evaluate(s => new Set([...document.querySelectorAll(s)].map(e => Math.round(e.getBoundingClientRect().left))).size, sel);
const drag = async (page, dx, steps = 12) => { const b = await page.locator('#rvGrip').boundingBox(), y = b.y + b.height * .7; await page.mouse.move(b.x + 5, y); await page.mouse.down(); await page.mouse.move(b.x + 5 + dx, y, { steps }); await page.mouse.up(); };
const still = page => page.waitForFunction(() => { const n = performance.now(); if (document.querySelector('#panel').getAnimations({ subtree: true }).some(a => a.animationName === 'up' && a.playState === 'running')) window.__up = n; window.__up ??= n; return n - window.__up > 400; });   // the cards' entrance has ended
const PLACES = '#exList .grid>.card', HOTELS = '#stayList .hgrid>.hcard';

test.describe('wide side panel on a computer', () => {
  test.use({ viewport: DESK, isMobile: false, hasTouch: false });
  test('places go 2, 3, 4 across and hotels 1, 2 as the panel is dragged; rows line up and the order stays', async ({ page }) => {
    const errors = await offline(page); await open(page); await setup(page); await page.evaluate(() => go('explore'));
    expect(await cols(page, PLACES)).toBe(2); await drag(page, 110); expect(await cols(page, PLACES)).toBe(3); await drag(page, 200); expect(await cols(page, PLACES)).toBe(4);
    await page.evaluate(() => go('stay')); expect(await cols(page, HOTELS)).toBe(2);
    const r = await page.evaluate(s => { const C = [...document.querySelectorAll(s)], R = C.map(c => c.getBoundingClientRect()), bad = [];
      for (let i = 0; i + 1 < C.length; i += 2) { const b = k => C[k].querySelector('.hbtns').getBoundingClientRect().bottom, m = k => C[k].querySelector('.himg').getBoundingClientRect().bottom; if (Math.abs(R[i].top - R[i + 1].top) > 1 || Math.abs(b(i) - b(i + 1)) > 1 || Math.abs(m(i) - m(i + 1)) > 1 || R[i].left > R[i + 1].left) bad.push(i); if (i && R[i].top <= R[i - 1].top) bad.push('order ' + i); } return bad; }, HOTELS);
    expect(r).toEqual([]);
    for (const k of [2, 3]) { await page.evaluate(k => { hFilter = 'near'; setBase(HB().list[k]); }, k);   // a chosen hotel lower in the list has a band above its photo: the photo beside it stays level
      expect(await page.evaluate(k => { const C = [...document.querySelectorAll('#stayList .hgrid>.hcard')], b = i => C[i].querySelector('.himg').getBoundingClientRect().bottom; return C[k].classList.contains('bp-spass') && Math.abs(b(2) - b(3)) < 2; }, k)).toBe(true); }
    await drag(page, -230); expect(await cols(page, HOTELS)).toBe(1); await page.evaluate(() => go('explore')); expect(await cols(page, PLACES)).toBe(2);
    expect(errors).toEqual([]);
  });
  test('the card in view and an open price list stay put when the width changes', async ({ page }) => {
    const errors = await offline(page); await open(page); await setup(page); await page.evaluate(() => { go('explore'); document.querySelector('#body').scrollTop = 900; }); await still(page);
    const first = await page.evaluate(s => { const t = document.querySelector('#body').getBoundingClientRect().top; const c = [...document.querySelectorAll(s)].find(e => e.getBoundingClientRect().top >= t - 4); return { w: c.dataset.w, y: c.getBoundingClientRect().top }; }, PLACES);
    await drag(page, 230); expect(Math.abs(await page.evaluate(w => document.querySelector(`.card[data-w="${w}"]`).getBoundingClientRect().top, first.w) - first.y)).toBeLessThan(3);
    await page.evaluate(() => go('stay')); await still(page); const btn = page.locator(HOTELS).nth(3).locator('[data-cmp]'); await btn.scrollIntoViewIfNeeded(); const y0 = (await btn.boundingBox()).y; await btn.click(); expect(Math.abs((await btn.boundingBox()).y - y0)).toBeLessThan(3);
    const open4 = page.locator(HOTELS).nth(3); await expect(open4.locator('.hcmp')).toBeVisible(); const y1 = (await open4.boundingBox()).y; await drag(page, -230); await expect(open4.locator('.hcmp')).toBeVisible(); expect(Math.abs((await open4.boundingBox()).y - y1)).toBeLessThan(3);
    await page.locator('#rvGrip').focus(); for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight'); expect(await cols(page, HOTELS)).toBe(2); expect(Math.abs((await open4.boundingBox()).y - y1)).toBeLessThan(3);
    expect(errors).toEqual([]);
  });
});
test('phones keep one column of hotels and two of places', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 }); const errors = await offline(page); await open(page); await setup(page);
  await page.evaluate(() => go('explore')); expect(await cols(page, PLACES)).toBe(2); await page.evaluate(() => go('stay')); expect(await cols(page, HOTELS)).toBe(1); expect(errors).toEqual([]);
});
