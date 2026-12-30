// Official website and ticket links on place cards (tools/placelinks.py, Dec 30 2026): both links, one, none, a dead one hidden,
// "Book a visit" where nothing is bought, new tab without partner codes, and the card still opens only when the card itself is tapped.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');
const built = async page => test.skip(!(await page.evaluate(() => typeof plkRow === 'function')), 'place links not on this page yet');
const LIST = { v: 1, places: {
  11: { n: 'Both', w: 'https://museum.example.org/en', t: 'https://tickets.museum.example.org/en' }, 12: { n: 'Web', w: 'https://park.example.org/' },
  13: { n: 'Booking', w: 'https://dome.example.org/', t: 'https://dome.example.org/book', b: 1 }, 14: { n: 'Dead ticket', w: 'https://tower.example.org/', t: 'https://tower.example.org/old' },
  15: { n: 'Unsafe', w: 'javascript:alert(1)' }, 1: { n: 'Found by name', w: 'https://named.example.org/' } } };
async function start(page, off = ['https://tower.example.org/old']) {
  const errors = await offline(page);
  await page.route(/place-links\.json/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(LIST) }));
  await page.route(/api\.amovatravel\.com\/place-links\/off/, r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ off }) }));
  await page.route(/wikipedia\.org\/w\/api\.php.*prop=extracts/, r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ query: { pages: { 1: { pageid: 1, title: 'Named', fullurl: 'https://en.wikipedia.org/wiki/Named', extract: 'Named is a place.', coordinates: [{ lat: 41.9, lon: 12.48 }] } } } }) }));
  await open(page); await built(page);
  await page.waitForSelector('#dest', { state: 'visible' });
  if (await page.locator('#welSkip').isVisible().catch(() => false)) await page.click('#welSkip');
  const not = page.locator('#welIn button', { hasText: 'Not now' }); if (await not.count()) await not.click();
  await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load');
  await expect(page.locator('#cityList')).toContainText('Roma');
  await page.click('.step[data-step="explore"]'); await page.waitForFunction(() => map && mapOK, null, { timeout: 15000 });
  return errors; }
const card = (page, wid, name = 'Sight') => page.evaluate(([wid, name]) => { const c = cur(); map.jumpTo({ center: [c.lng, c.lat], zoom: 15 }); window.__s = { wid, name, lat: c.lat + .001, lng: c.lng, emoji: '⛲', cat: CATS[0].k, dur: 45, img: '', desc: 'museum' }; pinShow(suggInfo(window.__s)); }, [wid, name]);

test('both links on the small card, the larger card and the place sheet; a tap on a link does not open the card', async ({ page, context }) => {
  const errors = await start(page); await card(page, '11');
  const small = page.locator('.pppop .plk a'); await expect(small).toHaveText(['Website', 'Buy ticket']);
  await expect(small.nth(0)).toHaveAttribute('href', 'https://museum.example.org/en'); await expect(small.nth(1)).toHaveAttribute('href', 'https://tickets.museum.example.org/en');
  for (const i of [0, 1]) { await expect(small.nth(i)).toHaveAttribute('target', '_blank'); await expect(small.nth(i)).toHaveAttribute('rel', 'noopener noreferrer'); }
  const [tab] = await Promise.all([context.waitForEvent('page'), small.nth(1).click()]); await tab.close();
  await expect(page.locator('#ppSheet.on')).toHaveCount(0);
  const over = await page.locator('.pppop .pprev').evaluate(el => [...el.querySelectorAll('.plk a')].some(a => a.getBoundingClientRect().right > el.getBoundingClientRect().right + .5)); expect(over).toBe(false);
  await page.locator('.pppop [data-ppmore]').click();
  await expect(page.locator('#ppSheet.on .plk a')).toHaveText(['Website', 'Buy ticket']);
  await page.locator('#ppSheet [data-ppadd]').click(); await page.locator('#ppSheet [data-ppclose]').click();
  await page.evaluate(() => openPlace(S.places.find(p => p.wid === '11').id));
  await expect(page.locator('#placeIn .plk a')).toHaveText(['Website', 'Buy ticket']);
  expect(errors).toEqual([]); });

test('one link, no link, a dead link, a visit to reserve and an unsafe address', async ({ page }) => {
  const errors = await start(page);
  await card(page, '12'); await expect(page.locator('.pppop .plk a')).toHaveText(['Website']);
  await card(page, '13'); await expect(page.locator('.pppop .plk a')).toHaveText(['Website', 'Book a visit']);
  await card(page, '14'); await expect(page.locator('.pppop .plk a')).toHaveText(['Website']);
  for (const id of ['15', '99', '']) { await card(page, id); await expect(page.locator('.pppop [data-ppadd]')).toBeVisible(); await expect(page.locator('.pppop .plk')).toHaveCount(0); }
  expect(errors).toEqual([]); });

test('a place saved without a page id gets its links from the Wikipedia page found for it; a list that cannot load leaves the card as it was', async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(() => { const s = { wid: '', name: 'Named', lat: 41.9, lng: 12.48, emoji: '⛲', cat: CATS[0].k }; ppOpen(suggInfo(s)); });
  await expect(page.locator('#ppSheet.on .plk a')).toHaveText(['Website']); await page.locator('#ppSheet [data-ppclose]').click();
  await page.unroute(/place-links\.json/); await page.route(/place-links\.json/, r => r.abort());
  await page.evaluate(() => { PLK.on = null; PLK.all = null; }); await card(page, '11');
  await expect(page.locator('.pppop [data-ppadd]')).toBeVisible(); await expect(page.locator('.pppop .plk')).toHaveCount(0);
  expect(errors).toEqual([]); });

test('the links are in every language and stay inside the card, right to left too', async ({ page }) => {
  test.slow(); await start(page);
  for (const [l, t] of [['fr', 'Billetterie'], ['es', 'Entradas'], ['fa', 'خرید بلیت'], ['ar', 'شراء تذكرة'], ['zh', '购票'], ['ru', 'Купить билет'], ['it', 'Acquista biglietto']]) {
    await page.evaluate(l => localStorage.setItem('amova_lang', l), l); await page.reload(); await page.waitForFunction(() => typeof go === 'function' && map && mapOK, null, { timeout: 15000 });
    await page.evaluate(() => go('explore')); await card(page, '11');
    await expect(page.locator('.pppop .plk a').nth(1)).toHaveText(t);
    const over = await page.locator('.pppop .pprev').evaluate(el => { const r = el.getBoundingClientRect(); return [...el.querySelectorAll('.plk a')].some(a => a.getBoundingClientRect().right > r.right + .5 || a.getBoundingClientRect().left < r.left - .5); }); expect(over, l).toBe(false); } });

test('on a phone the card stays above the trip panel when it grows after opening, wherever its pin is', async ({ page }) => {
  await start(page); await card(page, '11'); await expect(page.locator('.pppop .plk a')).toHaveCount(2);
  const free = () => page.evaluate(() => { const c = document.querySelector('.pppop .pprev').getBoundingClientRect(), p = document.querySelector('#panel').getBoundingClientRect(); return c.bottom <= p.top + 1 && c.top >= 0 && c.left >= -1 && c.right <= innerWidth + 1; });
  await expect.poll(free).toBe(true);
  await page.evaluate(() => { document.querySelector('.pppop .pptx').insertAdjacentHTML('beforeend', '<p style="height:40px;margin:0">A longer text that arrives later</p>'); });
  await page.waitForTimeout(300); await expect.poll(free).toBe(true);
  for (const dx of [-.006, .006]) { await page.evaluate(dx => { const c = cur(); map.jumpTo({ center: [c.lng, c.lat], zoom: 14 }); window.__s = { wid: '11', name: 'Edge', lat: c.lat + .01, lng: c.lng + dx, emoji: '⛲', cat: CATS[0].k, dur: 45, img: '', desc: 'museum' }; pinShow(suggInfo(window.__s)); }, dx); await page.waitForTimeout(300); await expect.poll(free).toBe(true); } });
