// Trip emails in the app: the question per trip, the switches in Settings > Trips, the Plan screen, and the link in the emails. The server's side: server/tripmail.test.mjs
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');
const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
const LIB = (n = 10) => { const d = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10), T = (id, name, s, cs) => ({ id, name, start: d(s), end: d(s + 4), nights: 5, updated: Date.now(), trip: { v: 2, tripId: id, settings: { startDate: d(s) }, places: [], legs: {}, inbound: { fromName: 'YVR' }, cities: cs.map((c, i) => ({ id: id + i, name: c[0], sub: c[1], lat: c[2], lng: c[3], nights: 2 })) } });
  return [T('t1', 'Lisbon and Barcelona', n, [['Lisbon', 'Portugal', 38.72, -9.14], ['Barcelona', 'Spain', 41.39, 2.17]]), T('t2', 'Rome', n + 30, [['Rome', 'Italy', 41.9, 12.5]]), T('t0', 'Paris last year', -300, [['Paris', 'France', 48.86, 2.35]])]; };
async function start(page, { mail = true, on = null, trips = {}, lang = '', fail = false, sess = true, q = '', cloud = LIB() } = {}) {
  const errors = await offline(page), sent = [], pushed = []; let st = { mail, on, trips: { ...trips } }; const o = { fail };
  await page.route(/api\.amovatravel\.com\/me\/(trip-mail|trips)(\?[^/]*)?$/, route => { const r = route.request(), ok = b => route.fulfill({ status: 200, headers: H, contentType: 'application/json', body: JSON.stringify(b) }); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (new URL(r.url()).pathname.endsWith('/trips')) { if (r.method() === 'PUT') { pushed.push(r.postDataJSON()); return ok({ ok: true }); } return ok({ trips: cloud, updated: 1 }); }
    if (r.method() === 'GET') return ok(mail ? st : { mail: false }); if (o.fail) return route.fulfill({ status: 500, headers: H, body: '{}' });
    const b = r.postDataJSON(); sent.push(b); if (typeof b.on === 'boolean') st.on = b.on; if (b.trip) { st.trips[b.trip] = b.go; if (b.go) st.on = true; } return ok(st); });
  await page.addInitScript(([l, s]) => { if (l) localStorage.setItem('amova_lang', l); if (s) localStorage.setItem('roam_v2_test_sess', 'u.9999999999.x'); }, [lang, sess]);
  await open(page, q); return { errors, sent, pushed, o }; }
const settings = page => page.evaluate(L => { TLIB = L; document.getElementById('gear').click(); setTab('trips'); }, LIB());
const card = page => page.locator('#tripsBox .tmq');

test('asks for the nearest coming trip only, and Yes turns its emails on', async ({ page }) => {
  const { errors, sent, pushed } = await start(page); await settings(page);
  await expect(card(page)).toHaveCount(1); await expect(card(page).locator('b')).toHaveText('Going to Lisbon and Barcelona?'); await expect(card(page)).toContainText("never your location"); await expect(page.locator('#tmTgl')).toHaveAttribute('aria-checked', 'true');
  await card(page).getByRole('button', { name: "Yes, I'm going" }).click(); await expect(page.locator('[data-tmon="t1"]')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('[data-tmon="t1"]')).toHaveText('Emails on');
  expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ trip: 't1', go: true, lang: 'en', home: { name: 'Vancouver' } }); expect(sent[0].tz).toBeTruthy(); expect(pushed.length).toBeGreaterThan(0);
  await expect(card(page).locator('b')).toHaveText('Going to Rome?'); await card(page).getByRole('button', { name: 'Not now' }).click(); await expect(card(page)).toHaveCount(0); await expect(page.locator('[data-tmon="t2"]')).toHaveText('Emails off'); expect(sent[1]).toMatchObject({ trip: 't2', go: false });
  await expect(page.locator('[data-tmon="t0"]')).toHaveCount(0);
  await page.locator('[data-tmon="t1"]').click(); await expect(page.locator('[data-tmon="t1"]')).toHaveAttribute('aria-pressed', 'false'); await page.locator('#tmTgl').click(); await expect(page.locator('#tmTgl')).toHaveAttribute('aria-checked', 'false'); await expect(page.locator('.tmon')).toHaveCount(0); expect(sent.at(-1)).toMatchObject({ on: false }); expect(errors).toEqual([]); });

test('nothing shows while the server has it off, or signed out', async ({ page }) => {
  await start(page, { mail: false }); await settings(page); await expect(page.locator('#tripsBox .fmem').first()).toBeVisible(); await page.waitForTimeout(400); await expect(page.locator('.tmq,.tmsw,.tmon')).toHaveCount(0); });
test('nothing shows signed out', async ({ page }) => { await start(page, { sess: false }); await settings(page); await expect(page.locator('#tripsBox .fmem').first()).toBeVisible(); await page.waitForTimeout(400); await expect(page.locator('.tmq,.tmsw,.tmon')).toHaveCount(0); });

test('a failed save says so and changes nothing', async ({ page }) => {
  await start(page, { fail: true }); await settings(page); await card(page).getByRole('button', { name: 'Not now' }).click(); await expect(page.locator('body')).toContainText("That wasn't saved"); await expect(card(page).locator('b')).toHaveText('Going to Lisbon and Barcelona?'); await page.locator('#tmTgl').click(); await expect(page.locator('#tmTgl')).toHaveAttribute('aria-checked', 'true'); });

test('the Plan screen asks once, under the day', async ({ page }) => {
  const { sent } = await start(page); await page.evaluate(L => { TLIB = L; S.tripId = 't1'; S.cities = L[0].trip.cities; S.settings.startDate = L[0].start; const p = document.getElementById('planOut'); p.innerHTML = '<div class="tl">day</div>'; }, LIB());
  const q = page.locator('#planOut .tmq'); await expect(q).toHaveCount(1); await page.evaluate(() => document.querySelector('#planOut .tmq [data-tmy]').click()); await expect(q).toContainText('Trip emails are on for this trip', { timeout: 15000 }); await expect.poll(() => sent.length).toBe(1);
  await page.evaluate(() => { S.tripId = 't2'; document.getElementById('planOut').innerHTML = '<div class="tl">day</div>'; }); await expect(q.locator('b')).toHaveText('Going to Rome?'); });

test('the link in an email opens that trip', async ({ page }) => {
  await start(page, { q: '&trip=t2' }); await expect.poll(() => page.evaluate(() => S.tripId)).toBe('t2'); expect(await page.evaluate(() => [cities()[0].name, location.search])).toEqual(['Rome', '?test=1']); });
test('the link in an email, signed out or for a deleted trip', async ({ page }) => { await start(page, { q: '&trip=t2', sess: false }); await expect(page.locator('body')).toContainText('Sign in to see this trip.'); });

test('deleting a trip stops its emails at once', async ({ page }) => { const { sent } = await start(page, { on: true, trips: { t1: true } }); await settings(page); await expect(page.locator('[data-tmon="t1"]')).toBeVisible(); await page.evaluate(() => tlDelete('t1', false)); await expect.poll(() => sent.at(-1)).toEqual({ trip: 't1', go: false }); });
test('a yes never lands on another account', async ({ page }) => { const { sent } = await start(page); await settings(page); await expect(card(page)).toBeVisible(); await page.evaluate(() => { const push = tlPush; window.tlPush = async (...a) => { localStorage.setItem(SESS_KEY, 'v.9999999999.y'); return push(...a); }; document.querySelector('[data-tmy]').click(); }); await page.waitForTimeout(800); expect(sent).toHaveLength(0); });
test('the link in an email leaves the Business section first', async ({ page }) => { await page.addInitScript(() => { if (!sessionStorage.getItem('b')) { sessionStorage.setItem('b', '1'); localStorage.setItem('amova.ws', 'biz'); } }); await start(page, { q: '&trip=t2' }); await expect.poll(() => page.evaluate(() => { try { return WS + ' ' + S.tripId; } catch (e) { return ''; } }).catch(() => ''), { timeout: 15000 }).toBe('me t2'); });

test('fits a phone, right to left, in Farsi', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await start(page, { lang: 'fa', trips: { t2: true } }); await settings(page); await expect(card(page).locator('b')).toHaveText(/^به Lisbon.*می‌روید؟$/); await expect(card(page)).toContainText('بله، می‌روم');
  expect(await page.evaluate(() => { const r = document.querySelector('#tripsBox .tmq').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.querySelector('#setSheet .in').scrollWidth <= document.querySelector('#setSheet .in').clientWidth + 1; })).toBe(true); });
