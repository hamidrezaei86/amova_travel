// Share > invite by email: the window, its states, and Share as it was while the server has email off.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');
const LINK = 'https://amovatravel.com/?inv=1a2b3c4d', H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
async function wallet(page, { mail = true, from = 'Sam Rivera', send = { status: 200, body: { ok: true, left: 4 } }, q = '' } = {}) {
  const errors = await offline(page), sent = [];
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'share', { value: async x => { window.__shared = x; }, configurable: true }));
  await page.route(/api\.amovatravel\.com\/me\/invite(\/email)?$/, route => { const r = route.request(); if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (r.url().endsWith('/email')) { sent.push(r.postDataJSON()); return route.fulfill({ status: send.status, headers: H, contentType: 'application/json', body: JSON.stringify(send.body) }); }
    return route.fulfill({ status: 200, headers: H, contentType: 'application/json', body: JSON.stringify({ code: '1a2b3c4d', link: LINK, invited: 0, rewarded: 0, cents: 0, each: 500, max: 0, on: true, ...(mail ? { mail: true, from } : {}) }) }); });
  await open(page, q); await page.evaluate(() => { localStorage.setItem(SESS_KEY, 'u.9999999999.x'); document.getElementById('gear').click(); const r = document.getElementById('walOpen'); r.hidden = false; r.click(); });
  await page.locator('[data-walshare]').click(); return { errors, sent }; }
const pop = page => page.locator('#invPop');

test('Share opens the invite window, and Send emails the note once', async ({ page }) => {
  const { errors, sent } = await wallet(page); await expect(pop(page).getByRole('heading', { name: 'Invite a friend' })).toBeVisible();
  await expect(page.locator('#ipTo')).toBeFocused(); await expect(page.locator('#ipName')).toHaveCount(0);
  await page.fill('#ipTo', 'pat@'); await page.keyboard.press('Enter'); await expect(page.locator('#ipToE')).toHaveText('Please check this email address.'); expect(sent).toHaveLength(0);
  await page.fill('#ipTo', 'pat@example.com'); await page.fill('#ipNote', 'Lisbon in May?'); await pop(page).getByRole('button', { name: 'Send invitation' }).click();
  await expect(pop(page).getByRole('heading', { name: 'Invitation sent' })).toBeVisible(); await expect(pop(page)).toContainText('pat@example.com'); expect(sent).toEqual([{ email: 'pat@example.com', note: 'Lisbon in May?', name: '', lang: 'en' }]);
  await pop(page).getByRole('button', { name: 'Invite someone else' }).click(); await expect(page.locator('#ipTo')).toHaveValue(''); await expect(page.locator('#ipNote')).toHaveValue('Lisbon in May?');
  await page.keyboard.press('Escape'); await expect(pop(page)).toHaveCount(0); await expect(page.locator('#setSheet')).toHaveClass(/\bon\b/); await expect(page.locator('[data-walcopy]')).toBeVisible(); expect(errors).toEqual([]); });

test('a refused or failed invitation says why and keeps what was typed', async ({ page }) => {
  await wallet(page, { send: { status: 502, body: { why: 'send' } } }); await page.fill('#ipTo', 'pat@example.com'); await page.fill('#ipNote', 'Hello'); await pop(page).locator('.igo').click();
  await expect(page.locator('#ipFormE')).toContainText("wasn't sent"); await expect(page.locator('#ipTo')).toHaveValue('pat@example.com'); await expect(page.locator('#ipNote')).toHaveValue('Hello'); await expect(pop(page).getByRole('button', { name: 'Send invitation' })).toBeVisible();
  await pop(page).getByRole('button', { name: 'More ways to share' }).click(); expect(await page.evaluate(() => window.__shared.url)).toBe(LINK); });

test('an account without a full name is asked for it', async ({ page }) => {
  const { sent } = await wallet(page, { from: '' }); await page.fill('#ipTo', 'pat@example.com'); await page.fill('#ipName', 'Sam'); await pop(page).locator('.igo').click(); await expect(page.locator('#ipNameE')).toContainText('first and last name'); expect(sent).toHaveLength(0);
  await page.fill('#ipName', 'Sam Lee'); await pop(page).locator('.igo').click(); await expect(pop(page)).toContainText('Invitation sent'); expect(sent[0].name).toBe('Sam Lee'); });

test('while email is off, Share opens the device share menu as before', async ({ page }) => {
  await wallet(page, { mail: false }); await expect(pop(page)).toHaveCount(0); expect(await page.evaluate(() => window.__shared.url)).toBe(LINK); });

test('the window fits a phone, right to left, in Farsi', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 }); await page.addInitScript(() => localStorage.setItem('amova_lang', 'fa')); await wallet(page);
  await expect(pop(page).locator('h2')).toHaveText('دعوت از یک دوست'); expect(await page.evaluate(() => { const r = document.querySelector('#invPop .ip').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.querySelector('#invPop').scrollWidth <= innerWidth; })).toBe(true);
  await page.selectOption('#ipLang', 'en'); await expect(page.locator('#ipNote')).toHaveValue(/^I plan my trips/); });
