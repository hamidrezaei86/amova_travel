// 7 Dec fixes: Google sign-in without Gmail no longer asks to "Sign in again"; Claude can add, remove, move and swap cities;
// deleting a trip offers to remove its calendar events; the two card features are told apart.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

const seed = (page, extra) => page.addInitScript(x => { localStorage.setItem('roam_v2_test', JSON.stringify(Object.assign({ v: 2, legs: {}, settings: {}, welcomed: true, locAsked: true,
  cities: [{ id: 'cA', name: 'Roma', sub: 'Lazio, Italy', lat: 41.8933, lng: 12.4829, nights: 3 }, { id: 'cB', name: 'Firenze', sub: 'Toscana, Italy', lat: 43.7696, lng: 11.2558, nights: 2 }, { id: 'cC', name: 'Venezia', sub: 'Veneto, Italy', lat: 45.4408, lng: 12.3155, nights: 2 }],
  places: [], cur: 'cA' }, x))); }, extra || {});

test('a Google account with calendar access is not asked to sign in again', async ({ page }) => {
  await offline(page);
  await seed(page, { account: { provider: 'google', email: 'a@example.com', name: 'A' }, links: [{ prov: 'google', email: 'a@example.com', name: 'A', token: 't', exp: Date.now() + 3e6, scope: 'openid email profile https://www.googleapis.com/auth/calendar.events', mail: false, cal: true, calw: true }] });
  await open(page); await page.waitForTimeout(1200);
  await expect(page.locator('#welSheet')).not.toHaveClass(/\bon\b/);
  expect(await page.evaluate(() => S.account && S.account.email)).toBe('a@example.com');
});

test('trip editor adds, moves, swaps and removes cities', async ({ page }) => {
  const errors = await offline(page); await seed(page); await open(page); await page.waitForTimeout(500);
  const names = () => page.evaluate(() => cities().map(c => c.name + ':' + c.nights));
  let done = await page.evaluate(() => aiApply([{ type: 'move_city', city: 'Venezia', before: 'Firenze' }]));
  expect(await names()).toEqual(['Roma:3', 'Venezia:2', 'Firenze:2']); expect(done.join()).toContain('Venezia is now stop 2');
  await page.evaluate(() => aiApply([{ type: 'remove_city', city: 'Roma' }]));
  expect(await names()).toEqual(['Venezia:2', 'Firenze:2']);
  done = await page.evaluate(() => aiApply([{ type: 'add_city', name: 'Rome, Italy', nights: 4, after: 'Venezia' }]));   // photon fixture answers "rom"
  expect((await names()).length).toBe(3); expect((await names())[1]).toMatch(/:4$/); expect(done.join()).toContain('Added');
  done = await page.evaluate(() => aiApply([{ type: 'add_city', name: 'Rome, Italy' }]));
  expect(done.join()).toContain('already on the trip');
  done = await page.evaluate(() => aiApply([{ type: 'replace_city', city: 'Firenze', name: 'Roma' }]));
  expect(done.join()).toContain('already on the trip');
  expect(errors).toEqual([]);
});

test('deleting a trip that added calendar events asks first, and removes them', async ({ page }) => {
  await offline(page);
  const calls = [];
  await page.route('https://www.googleapis.com/calendar/**', r => { calls.push(r.request().method() + ' ' + r.request().url()); return r.fulfill({ status: r.request().method() === 'DELETE' ? 204 : 200, body: r.request().method() === 'DELETE' ? '' : '{"items":[{"id":"ev3"}]}', contentType: 'application/json' }); });
  await seed(page, { account: { provider: 'google', email: 'a@example.com', name: 'A' }, links: [{ prov: 'google', email: 'a@example.com', name: 'A', token: 't', exp: Date.now() + 3e6, scope: 'calendar.events', mail: false, cal: true, calw: true }],
    tripId: 'tX', calAdded: { 'google:a@example.com': ['ev1', 'ev2'] } });
  await open(page); await page.waitForTimeout(800);
  await page.evaluate(() => { tlKeep(); $('#setSheet').classList.add('on'); setTab && setTab('trips'); renderTrips(); });
  const del = page.locator('[data-tdel="tX"]'); await del.click(); await del.click();
  await expect(page.locator('[data-tcal="tX"]')).toContainText('2 events');
  await page.click('[data-tcy="tX"]');
  await expect.poll(() => calls.filter(c => c.startsWith('DELETE')).length).toBe(3);
  expect(calls.some(c => c.includes('privateExtendedProperty=amova_trip%3DtX'))).toBe(true);
  expect(await page.evaluate(() => TLIB.some(x => x.id === 'tX'))).toBe(false);
});

test('expense card names and Stripe saved cards are separate', async ({ page }) => {
  await offline(page); await seed(page); await open(page); await page.waitForTimeout(500);
  const html = await page.evaluate(async () => { let t = await fetch(location.pathname).then(r => r.text());   // the page's scripts live in assets/ (build.py)
    for (const m of t.matchAll(/src="(assets\/[^"]+\.js)"/g)) t += await fetch(new URL(m[1], document.baseURI)).then(r => r.text()); return t; });
  expect(html).toContain('Card names for expense reports');
  expect(html).not.toContain('Cards you pay for trips with'); expect(html).toContain('data-xcdel'); expect(html).toContain('Save a card with Stripe');
});
