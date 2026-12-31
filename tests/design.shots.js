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

// Trip title looks A, B and C (staging, ?title=): automatic name, a typed long name, and the trip menu with Rename
for (const [sz, vp] of Object.entries(SIZES)) for (const theme of ['light', 'dark']) {
  const tag = `${sz}-${theme}`;
  test(`tt ${tag}`, async ({ page }) => { test.skip(!want('tt')); await offline(page); await page.setViewportSize(vp); await open(page);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme); await demo(page);
    await page.evaluate(() => go('where')); await page.waitForTimeout(600);
    const clip = async () => { const b = await page.locator('#tripBar').boundingBox(); return b ? { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: Math.min(vp.width - Math.max(0, b.x - 12), b.width + 24), height: b.height + 24 } : undefined; };
    for (const L of ['A', 'B', 'C']) {
      await page.evaluate(L => { localStorage.setItem('amova.tt', L); delete S.title; renderTripBar(); }, L); await page.waitForTimeout(250);
      await shot(page, `tt-${L}-auto-${tag}`, { clip: await clip() });
      await page.evaluate(() => { S.title = 'Family summer in Italy with grandparents'; renderTripBar(); }); await page.waitForTimeout(250);
      await shot(page, `tt-${L}-long-${tag}`, { clip: await clip() });
      await page.evaluate(() => { delete S.title; window.__cs = S.cities; S.cities = [{ id: 'cF', name: 'Florence', sub: 'Tuscany, Italy', lat: 43.77, lng: 11.25, nights: 3 }, { id: 'cR', name: 'Rome', sub: 'Lazio, Italy', lat: 41.9, lng: 12.5, nights: 4 }, { id: 'cN', name: 'Naples', sub: 'Campania, Italy', lat: 40.85, lng: 14.27, nights: 2 }]; renderTripBar(); }); await page.waitForTimeout(250);
      await shot(page, `tt-${L}-multi-${tag}`, { clip: await clip() });
      await page.evaluate(() => { S.cities = window.__cs; renderTripBar(); });
    }
    if (sz === 'phone' && theme === 'light') { await page.evaluate(() => { localStorage.setItem('amova.tt', 'A'); delete S.title; renderTripBar(); }); await page.click('#tripBar [data-ttren]'); await page.waitForTimeout(300); await shot(page, `tt-rename-${tag}`, { clip: await clip() }); }
  });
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

// Dec 31: the released glow and account menu, live page
for (const [tag, vp, theme] of [['phone-light', SIZES.phone, 'light'], ['phone-dark', SIZES.phone, 'dark'], ['desktop-light', SIZES.desktop, 'light']]) {
  test(`glow ${tag}`, async ({ page }) => { test.skip(!want('glow')); await offline(page); await page.setViewportSize(vp); await open(page);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme); await demo(page); await page.evaluate(() => go('where'));
    await page.addStyleTag({ content: '#acAsk::before,#acAsk::after{animation-delay:-5.1s!important;animation-play-state:paused!important}' }); await page.waitForTimeout(800);
    await shot(page, `glow-${tag}`); });
  test(`menu ${tag}`, async ({ page }) => { test.skip(!want('menu')); await offline(page); await page.setViewportSize(vp); await open(page);
    await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme); await demo(page); await page.evaluate(() => go('where'));
    await page.click('#pRow'); await page.waitForSelector('#acMenu', { state: 'visible' }); await page.waitForTimeout(500); await shot(page, `menu-${tag}`); });
}
