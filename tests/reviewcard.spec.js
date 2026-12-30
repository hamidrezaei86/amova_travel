// Review card after the first plan (tools/reviewcard.py): stars, a few words, voice and a permission switch.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');
test.beforeEach(() => test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only feature (not published yet)'));
const API = '**/api.amovatravel.com/feedback';
const answer = (page, into, status = 200) => page.route(API, r => { into.push(JSON.parse(r.request().postData())); r.fulfill({ status, body: '{"ok":true}', contentType: 'application/json' }); });
// the sample trip reloads the page; it becomes an ordinary trip once it stops being a sample
const rome = async page => { await open(page); await Promise.all([page.waitForEvent('load'), page.evaluate(() => document.getElementById('sample').click())]);
  await expect(page.locator('#cityList')).toContainText('Roma'); await page.evaluate(() => { delete S.sample; document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); }); };

test('asks once the saved trip has its days, and not before', async ({ page }) => {
  const errors = await offline(page); await rome(page);
  await page.evaluate(() => { go('where'); tbSave(); }); await page.waitForTimeout(6500);
  await expect(page.locator('#rvCard')).toHaveCount(0);   // saved, but no plan on screen yet
  await page.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); go('plan'); });
  await page.waitForFunction(() => !!S.plans); await page.evaluate(() => document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')));
  await expect(page.locator('#rvCard.on')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#rvH')).toHaveText(/^How was planning Rom[ae]\?$/);
  await expect(page.locator('#rvCard input:checked')).toHaveCount(0); await expect(page.locator('#rvCard .rvo')).toHaveAttribute('aria-checked', 'false');
  expect(errors).toEqual([]);
});

test('waits while another sheet is open', async ({ page }) => {
  await offline(page); await rome(page);
  await page.evaluate(() => { go('plan'); tbSave(); }); await page.waitForFunction(() => !!S.plans);
  await page.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); document.getElementById('setSheet').classList.add('on'); });
  await page.waitForTimeout(7000); await expect(page.locator('#rvCard')).toHaveCount(0);
  await page.evaluate(() => document.getElementById('setSheet').classList.remove('on')); await expect(page.locator('#rvCard.on')).toBeVisible({ timeout: 12000 });
});

test('stars alone are enough; private unless the switch is on; thank-you follows and it never asks again', async ({ page }) => {
  const errors = await offline(page), sent = []; await answer(page, sent); await rome(page); await page.evaluate(() => rvCardShow());
  await page.click('#rvCard .rvsend'); expect(sent.length).toBe(0); await expect(page.locator('#rvCard')).toBeVisible();   // nothing given yet
  await page.locator('#rvCard .rvs label').nth(2).click(); await expect(page.locator('#rvCard .rvs label.f')).toHaveCount(3);
  await page.click('#rvCard .rvsend'); await expect(page.locator('#rvThanks.on')).toContainText('Your review means more to us than you know'); await expect(page.locator('#fbThanks')).toHaveCount(0); await expect(page.locator('#rvCard')).toHaveCount(0);
  await expect(page.locator('#rvThanks button')).toBeFocused(); await page.keyboard.press('Escape'); await expect(page.locator('#rvThanks')).toHaveCount(0);
  expect(sent[0]).toMatchObject({ kind: 'review', stars: 3, m: '', show: false }); expect(sent[0].name).toBeUndefined(); expect(sent[0].trip).toMatch(/Rom/);
  await page.evaluate(() => rvCardShow()); await expect(page.locator('#rvCard')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('amova.fbask'))).toBe('sent'); expect(errors).toEqual([]);
});

test('a signed-in person can allow their first name; the wording they agreed to is sent', async ({ page }) => {
  await offline(page); const sent = []; await answer(page, sent); await rome(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); S.account = { name: 'Ana Maria Lopez', email: 'ana@example.com' }; rvCardShow(); });
  await page.fill('#rvMsg', 'Good days, but too much walking'); await page.click('#rvCard .rvo'); await expect(page.locator('#rvCard .rvo')).toHaveAttribute('aria-checked', 'true');
  await page.click('#rvCard .rvsend'); await expect(page.locator('#rvCard')).toHaveCount(0);
  expect(sent[0]).toMatchObject({ stars: 0, m: 'Good days, but too much walking', show: true, name: 'Ana', said: 'Amova can show this with my first name', mail: 'ana@example.com' });
});

test('a failed send keeps the stars and words; closing counts as an answer; keyboard works', async ({ page }) => {
  await offline(page); const sent = []; await answer(page, sent, 503); await rome(page); await page.evaluate(() => rvCardShow());
  await page.locator('#rvCard input').first().focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await expect(page.locator('#rvCard .rvs label.f')).toHaveCount(3);
  await page.fill('#rvMsg', 'Nice'); await page.click('#rvCard .rvsend'); await expect(page.locator('#rvCard .rvsend')).toBeEnabled();
  await expect(page.locator('#rvMsg')).toHaveValue('Nice'); await expect(page.locator('#rvCard .rvs label.f')).toHaveCount(3);
  await page.keyboard.press('Escape'); await expect(page.locator('#rvCard')).toHaveCount(0); expect(await page.evaluate(() => localStorage.getItem('amova.fbask'))).toBe('closed');
});

test('fits a small phone and every language, with no outlines', async ({ page }) => {
  await offline(page); await page.setViewportSize({ width: 320, height: 568 }); await rome(page); await page.evaluate(() => rvCardShow()); await page.waitForTimeout(500);
  const b = await page.locator('#rvCard').boundingBox(); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(320); expect(b.y + b.height).toBeLessThanOrEqual(568);
  expect(await page.evaluate(() => { const c = document.getElementById('rvCard'); return c.scrollWidth <= c.clientWidth && [c, ...c.querySelectorAll('*')].every(x => parseFloat(getComputedStyle(x).borderTopWidth) === 0); })).toBe(true);
  expect(await page.evaluate(() => { const T = [...document.querySelectorAll('#rvCard .rvp, #rvCard .rvo span, #rvCard .rvsend')].map(x => x.textContent); T.push(document.getElementById('rvMsg').placeholder, 'How was planning your trip?', 'Amova can show this with my first name', 'Your review means more to us than you know.', 'A real person reads every one, and yours will help make planning better for the next traveler.', 'With love, Amova', 'Back to my trip', 'Thank you.', 'Your rating', '1 star', '5 stars', 'Tap a star or write a few words first', 'Speak your message', 'Stop listening');
    return T.filter(t => !(I18N[t] && I18N[t].filter(Boolean).length >= 4)); })).toEqual([]);
});

test('the thank-you screen: first name, same words for one star and five, no money, still for reduced motion, fits a small phone', async ({ page }) => {
  await offline(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.setViewportSize({ width: 320, height: 568 }); const sent = []; await answer(page, sent); await rome(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); S.account = { name: 'Ana Lopez', email: 'ana@example.com' }; rvCardShow(); });
  await page.locator('#rvCard .rvs label').first().click(); await page.click('#rvCard .rvsend'); await expect(page.locator('#rvThanks.on h2')).toHaveText('Thank you, Ana.');
  const one = await page.locator('#rvThanks').innerText(); expect(one).not.toMatch(/\$|credit|reward|wallet|Pro\b/i); expect(sent[0].stars).toBe(1);
  expect(await page.evaluate(() => [...document.querySelectorAll('#rvThanks *')].every(x => getComputedStyle(x).animationName === 'none' || getComputedStyle(x).display === 'none'))).toBe(true);
  expect(await page.evaluate(() => { const d = document.getElementById('rvThanks'); return d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight; })).toBe(true);
  await page.click('#rvThanks button'); await expect(page.locator('#rvThanks')).toHaveCount(0);
  await page.evaluate(() => rvThanksShow()); await expect(page.locator('#rvThanks.on')).toBeVisible(); expect(await page.locator('#rvThanks').innerText()).toBe(one);
});
