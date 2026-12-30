// Pictures for design rounds (see shots.config.js). Each shot saves tests/shots-out/<name>.png.
// AMOVA_PAGE=staging/ pictures the staging copy (the next design round); '' pictures the live page.
const { test } = require('@playwright/test');
const { offline, open } = require('./helpers');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'shots-out'); fs.mkdirSync(OUT, { recursive: true });
const shot = (page, name, opts = {}) => page.screenshot({ path: path.join(OUT, name + '.png'), ...opts });
async function demo(page) {
  await page.waitForSelector('#dest', { state: 'visible' });
  if (await page.locator('#welSkip').isVisible().catch(() => false)) await page.click('#welSkip');
  const not = page.locator('#welIn button', { hasText: 'Not now' }); if (await not.count()) await not.click();
  await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load');
  await page.waitForFunction(() => typeof cities === 'function' && cities().length > 0, null, { timeout: 15000 });
}
const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
const only = process.env.SHOTS ? new RegExp(process.env.SHOTS) : null;
const want = n => !only || only.test(n);

for (const [sz, vp] of Object.entries(SIZES)) for (const theme of ['light', 'dark']) {
  const tag = `${sz}-${theme}`;
  test(`where ${tag}`, async ({ page }) => { test.skip(!want('where')); await offline(page); await page.setViewportSize(vp); await open(page);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme); await demo(page);
    await page.evaluate(() => go('where')); await page.waitForTimeout(800); await shot(page, `where-${tag}`); });
  test(`trip title ${tag}`, async ({ page }) => { test.skip(!want('title')); await offline(page); await page.setViewportSize(vp); await open(page);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme); await demo(page);
    await page.evaluate(() => go('where')); await page.waitForTimeout(800);
    const box = await page.locator('#tripBar, .tripbar, [data-tbmenu]').first().boundingBox();
    await shot(page, `title-${tag}`, box ? { clip: { x: 0, y: Math.max(0, box.y - 24), width: Math.min(vp.width, 520), height: 160 } } : {}); });
}

// Who's coming on Where (no Who tab): the one-line row, and the row opened
for (const [sz, vp] of Object.entries(SIZES)) for (const theme of ['light', 'dark']) {
  const tag = `${sz}-${theme}`;
  test(`who open ${tag}`, async ({ page }) => { test.skip(!want('who')); await offline(page); await page.setViewportSize(vp); await open(page);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme); await demo(page);
    await page.evaluate(() => go('where')); await page.waitForTimeout(600);
    await page.waitForTimeout(900); await shot(page, `who-row-${tag}`);
    await page.evaluate(() => { const t = document.querySelector('[data-bpgo="who"]'); if (t) t.click(); else go('who'); });
    await page.waitForTimeout(1500); await shot(page, `who-open-${tag}`); });
}
// Microsoft as coming soon (Dec 30): the sign-in sheet and the Settings Add account row, live page
for (const [tag, vp, theme, lang] of [['phone-light', SIZES.phone, 'light', ''], ['phone-dark', SIZES.phone, 'dark', ''], ['desktop-light', SIZES.desktop, 'light', ''], ['phone-fa', SIZES.phone, 'light', '&lang=fa']]) {
  test(`mssoon sign-in ${tag}`, async ({ page }) => { test.skip(!want('mssoon')); await offline(page); await page.setViewportSize(vp); await open(page, lang);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme);
    await page.evaluate(() => openPaywall('ai')); await page.waitForTimeout(900); await shot(page, `mssoon-signin-${tag}`); });
}
test('mssoon settings phone-light', async ({ page }) => { test.skip(!want('mssoon')); await offline(page); await page.setViewportSize(SIZES.phone); await open(page);
  await page.evaluate(() => { S.account = { provider: 'google', email: 'traveler@example.com', name: 'Traveler' }; S.links = [{ prov: 'google', email: 'traveler@example.com', token: 'x', exp: Date.now() + 3e6, cal: true, calw: true }]; saveNow(); renderAccount(); });
  await page.evaluate(() => { document.querySelector('#setSheet').classList.add('on'); setTab('int'); }); await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('#intAcct')?.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
  await shot(page, 'mssoon-settings-phone-light'); });
