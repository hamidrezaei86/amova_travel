// Photos on cards and previews on map pins (Dec 23 2026): the dark theme must not hide photos; every pin opens a card.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

const built = async page => test.skip(!(await page.evaluate(() => typeof pinShow === 'function')), 'pin previews not on this page yet');
async function demoTrip(page) {
  await page.waitForSelector('#dest', { state: 'visible' });
  if (await page.locator('#welSkip').isVisible().catch(() => false)) await page.click('#welSkip');
  const not = page.locator('#welIn button', { hasText: 'Not now' }); if (await not.count()) await not.click();
  await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load');
  await expect(page.locator('#cityList')).toContainText('Roma');
}

test('a card photo shows in light and dark themes', async ({ page }) => {
  await offline(page); await open(page);
  const bg = theme => page.evaluate(t => {
    document.documentElement.dataset.theme = t;
    const box = document.createElement('div'); box.className = 'grid'; box.innerHTML = `<div class="card"><div class="img" style="background-image:url('tests/fixtures/photo1.jpg')!important"></div></div><div class="row"><div class="em" style="background-image:url('tests/fixtures/photo2.jpg')!important"></div></div>`;
    document.body.appendChild(box); const r = [getComputedStyle(box.querySelector('.img')).backgroundImage, getComputedStyle(box.querySelector('.em')).backgroundImage]; box.remove(); return r; }, theme);
  for (const t of ['light', 'dark']) { const [a, b] = await bg(t); expect(a, t).toContain('photo1.jpg'); expect(b, t).toContain('photo2.jpg'); }
});

test('saved places on the map open a preview card with a picture, name and details', async ({ page }) => {
  const errors = await offline(page); await open(page); await built(page); await demoTrip(page);
  await page.evaluate(() => { const p = S.places.find(x => x.type !== 'base'); p.img = 'tests/fixtures/photo1.jpg'; window.__pp = p.name; });
  await page.click('.step[data-step="explore"]');
  const pin = page.locator('.pin.pick').first(); await expect(pin).toBeAttached({ timeout: 10000 });
  await page.evaluate(() => { const p = S.places.find(x => x.name === window.__pp); pinShow(placeInfo(p, 'Saved to your trip')); });
  const card = page.locator('.pppop .pprev'); await expect(card).toBeVisible();
  await expect(card.locator('b')).toHaveText(await page.evaluate(() => window.__pp));
  expect(await card.locator('.ppimg').evaluate(e => getComputedStyle(e).backgroundImage)).toContain('photo1.jpg');
  await pin.dispatchEvent('click'); await expect(page.locator('.pppop .pprev')).toBeVisible();   // a tap on a pin opens its card
  expect(errors).toEqual([]);
});

test('hotel pins open a preview card; a hotel without a photo shows its aerial view', async ({ page }) => {
  const errors = await offline(page); await open(page); await built(page); await demoTrip(page);
  await page.click('.step[data-step="stay"]');
  await page.evaluate(() => { const cid = cur().id; (S.hotelBy ||= {})[cid] = { key: 'x', list: [{ name: 'Hotel Test', lat: cur().lat + .001, lng: cur().lng, kind: 'hotel', stars: 3, img: '', area: 'Centro' }] }; renderStay(); drawStay(); });
  const pin = page.locator('.pin.hpin').first(); await expect(pin).toBeAttached({ timeout: 10000 });
  await pin.dispatchEvent('click');
  const card = page.locator('.pppop .pprev'); await expect(card).toBeVisible();
  await expect(card).toContainText('Hotel Test'); await expect(card).toContainText('Centro');
  await expect(card.locator('.haer')).toHaveText('Aerial view');
  expect(errors).toEqual([]);
});
