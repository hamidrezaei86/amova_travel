// First trip (owner, Dec 29 2026): four steps for a new account, then the reward in the wallet. The server's own rules are in server/start.test.mjs.
const { test, expect } = require('@playwright/test');
const { offline } = require('./helpers');
const J = (r, b) => r.fulfill({ body: JSON.stringify(b), contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } });
const S0 = { v: 2, step: 'where', cities: [], cur: null, legs: {}, hubs: {}, suggBy: {}, hotelBy: {}, settings: {}, places: [], sugg: [], dayCfg: {}, picks: {}, track: { points: [], visited: {}, delays: {}, day: 0 }, account: { provider: 'google', email: 'sara@example.com', name: 'Sara Lind' }, links: [{ prov: 'google', email: 'sara@example.com', mail: true, cal: true, calw: true }], welcomed: true, locAsked: true };
const NEW = { on: true, done: false, given: 2, months: 0, fresh: true, steps: { you: false, city: false, places: false, ask: false } };
async function signedIn(page, srv) {
  const errors = await offline(page), sess = 'google%3A1.' + (Math.floor(Date.now() / 1000) + 9e5) + '.x', posts = [];
  await page.route('**/api.amovatravel.com/me/start', r => { if (r.request().method() === 'POST') { posts.push(1); if (srv.finish) srv.state = { ...srv.state, done: true, months: 2, at: Date.now(), now: true, steps: { you: true, city: true, places: true, ask: true } }; } return J(r, srv.state); });
  await page.route('**/api.amovatravel.com/me/invite', r => J(r, { on: true, code: 'abcd1234', link: 'https://amovatravel.com/?inv=abcd1234', invited: 0, rewarded: 0, cents: 0, each: 500, max: 0, paused: false, cashout: false }));
  await page.goto((process.env.AMOVA_PAGE || '') + '?test=1'); await page.waitForFunction(() => typeof go === 'function');
  await page.evaluate(([s, S0]) => { localStorage.setItem(SESS_KEY, s); S = { ...S, ...S0, settings: S.settings }; saveNow(); }, [sess, S0]); await page.reload(); await page.waitForFunction(() => window.ftOpen && (window.ftOpen() || /"done"/.test(localStorage.getItem('amova.start') || '')), null, { timeout: 12000 });
  return { errors, posts };
}
const city = p => p.evaluate(() => { addCity({ name: 'Rome', sub: 'Italy', lat: 41.89, lng: 12.48, country: 'Italy' }); });
const places = (p, n, from = 0) => p.evaluate(([n, from]) => { for (let i = from; i < from + n; i++) addPlace({ city: S.cur || cities()[0].id, name: 'Place ' + i, lat: 41.89 + i / 200, lng: 12.48, type: 'stop', duration: 60, priority: 'must', emoji: '🏛️' }); }, [n, from]);

test('a new account: the pass, the taps, the guide on each screen, then the reward once and in the wallet', async ({ page }) => {
  const srv = { state: { ...NEW }, finish: true }, { errors, posts } = await signedIn(page, srv);
  await page.evaluate(() => go('where'));
  await expect(page.locator('#ftPass')).toBeVisible(); await expect(page.locator('#ftPass')).toContainText('2 months of Amova Pro'); await expect(page.locator('#foot .cta')).toHaveText('Start');
  await page.locator('#foot .cta').click(); await expect(page.locator('#ftSheet')).toHaveClass(/\bon\b/); await expect(page.locator('[data-ftsave]')).toBeDisabled();
  await page.click('[data-ftq=who][data-ftv=kids]'); await expect(page.locator('#ft-kids')).toBeVisible(); await page.click('[data-ftq=kids][data-ftv=kid]'); await page.click('[data-ftq=pace][data-ftv=relaxed]'); await page.click('[data-ftsave]');
  expect(await page.evaluate(() => [!!MEM.sig.start, S.settings.pace, FAM.members.filter(m => m.role === 'child').length])).toEqual([true, 'relaxed', 1]);
  await expect(page.locator('#ftPass')).toBeHidden(); await expect(page.locator('#ftBar')).toContainText('Choose your first city');
  await city(page); await expect(page.locator('#ftBar')).toContainText('Pick 3 places you love');
  await page.evaluate(() => go('explore')); await places(page, 2); await expect(page.locator('#ftBar')).toContainText('2 of 3 picked'); expect(posts.length).toBe(0);
  await places(page, 1, 2); await expect(page.locator('#ftBar')).toContainText('See your days');
  srv.state = { ...srv.state, steps: { you: true, city: true, places: true, ask: true } }; await page.evaluate(() => { go('plan'); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.locator('#ftSheet')).toHaveClass(/\bon\b/, { timeout: 12000 }); await expect(page.locator('#ftSheet')).toContainText('Your first trip is ready, Sara'); expect(posts.length).toBe(1);
  await expect(page.locator('#ftBar')).toBeHidden(); await page.click('[data-ftwal]'); await expect(page.locator('#walView .ftw')).toContainText('for later');
  await page.reload(); await page.waitForTimeout(3500); await expect(page.locator('#ftSheet')).not.toHaveClass(/\bon\b/); expect(posts.length).toBe(1);
  expect(errors).toEqual([]);
});

test('skipped and closed steps stay out of the way and wait in the account menu', async ({ page }) => {
  const { errors } = await signedIn(page, { state: { ...NEW } }); await page.evaluate(() => go('where'));
  await page.locator('#foot .cta').click(); await page.click('[data-ftskip]'); await expect(page.locator('#ftBar')).toContainText('Choose your first city');
  await page.click('[data-fthide]'); await expect(page.locator('#ftBar')).toBeHidden(); await expect(page.locator('#ftPass')).toBeHidden();
  await page.locator('#pRow').dispatchEvent('click'); await expect(page.locator('#acMenu .ftm')).toContainText('Your first trip'); await page.locator('#acMenu .ftm').click(); await expect(page.locator('#ftBar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('visitors and accounts with trips see nothing new on their own', async ({ page }) => {
  const errors = await offline(page); await page.goto((process.env.AMOVA_PAGE || '') + '?test=1'); await page.waitForTimeout(2500);
  await expect(page.locator('#ftPass')).toBeHidden(); await expect(page.locator('#ftBar')).toBeHidden(); expect(await page.locator('body').innerText()).not.toMatch(/Amova Pro|2 months/);
  expect(errors).toEqual([]);
});

test('an older account with a trip: no pass and no guide unless they open it', async ({ page }) => {
  const { errors } = await signedIn(page, { state: { ...NEW, fresh: false } }); await city(page); await page.evaluate(() => go('explore')); await page.waitForTimeout(2800);
  await expect(page.locator('#ftPass')).toBeHidden(); await expect(page.locator('#ftBar')).toBeHidden(); expect(errors).toEqual([]);
});

test('everything done before, on a new device: nothing of the account is overwritten, a quiet line and no sheet', async ({ page }) => {
  const puts = []; page.on('request', r => { if (r.method() === 'PUT') puts.push(r.url()); });
  const srv = { state: { ...NEW, fresh: false, steps: { you: true, city: true, places: true, ask: true } }, finish: true }, { errors, posts } = await signedIn(page, srv);
  await expect.poll(() => posts.length, { timeout: 9000 }).toBe(1); await expect(page.locator('#ftSheet')).not.toHaveClass(/\bon\b/); expect(puts.filter(u => /me\/(memory|trips)/.test(u))).toEqual([]); expect(errors).toEqual([]);
});
