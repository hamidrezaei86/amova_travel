// No charge for now (owner, Dec 26 2026): nothing about plans, prices or upgrades shows, and paid features open to signed-in accounts.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');
const stagingOnly = () => test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only feature (not published yet)');
// the live page gets this release after the staging check; until then these checks run on staging only
const releaseOne = () => test.skip(!/staging/.test(process.env.AMOVA_PAGE || '') && !process.env.AMOVA_FREE_LIVE, 'live after the staging check');

const noMoney = /Amova Pro|Trip Pass|Upgrade|\$\d|pricing|Free plan/i;

test('no plan, price or upgrade wording in Settings or on the page; Ask Amova asks a visitor to sign in', async ({ page }) => {
  releaseOne();
  const errors = await offline(page); await open(page);
  expect(await page.evaluate(() => FREE_NOW && isPro() && !payOn())).toBe(true);
  await page.click('#gear');
  const set = await page.locator('#setSheet').innerText(); expect(set).not.toMatch(noMoney);
  for (const t of ['#stb-trips', '#stb-help']) { const tab = page.locator(t); if (await tab.count()) { await tab.click(); expect(await page.locator('#setSheet').innerText()).not.toMatch(noMoney); } }
  await page.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); openPaywall('ai'); });
  await expect(page.locator('#welSheet')).toHaveClass(/\bon\b/); await expect(page.locator('#welIn')).toContainText('Sign in');
  await expect(page.locator('#proSheet')).not.toHaveClass(/\bon\b/);
  expect(await page.locator('body').innerText()).not.toMatch(noMoney);
  expect(errors).toEqual([]);
});

test('Send feedback: full-width box, the screen is noted, and the text stays if sending fails', async ({ page }) => {
  releaseOne();
  const errors = await offline(page); let tries = 0, body = null;
  await page.route('**/api.amovatravel.com/feedback', r => { tries++; if (tries === 1) return r.fulfill({ status: 503, body: '{}' }); body = JSON.parse(r.request().postData()); r.fulfill({ body: '{"ok":true}', contentType: 'application/json' }); });
  await open(page); await page.evaluate(() => openFeedback());
  const w = await page.evaluate(() => [document.getElementById('fbMsg').getBoundingClientRect().width, document.getElementById('fbMail').getBoundingClientRect().width]);
  expect(Math.abs(w[0] - w[1])).toBeLessThan(2);
  await expect(page.locator('#fbNote')).toContainText('you were on');
  await page.fill('#fbMsg', 'The map is lovely'); await page.click('#fbSend');
  await expect(page.locator('#fbSheet')).toHaveClass(/\bon\b/); await expect(page.locator('#fbMsg')).toHaveValue('The map is lovely');
  await page.click('#fbSend'); await expect(page.locator('#fbSheet')).not.toHaveClass(/\bon\b/);
  expect(body.m).toBe('The map is lovely'); expect(body.step).toBeTruthy();
  expect(errors).toEqual([]);
});

test('Help rows use each brand logo and line icons, no emoji; Company cards sit in Business', async ({ page }) => {
  releaseOne();
  const errors = await offline(page); await open(page); await page.click('#gear'); await page.click('#stb-help');
  const t = await page.locator('#stab-help').innerText(); expect(t).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  await expect(page.locator('#stab-help .hi.brand')).toHaveCount(3);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#stab-help .hrow')).borderTopWidth)).toBe('0px');
  await page.click('#stb-account'); await expect(page.locator('#payOpen')).toBeHidden();
  expect(errors).toEqual([]);
});

test('design round (staging): feedback button at the top opens the form; a stored note shows the thank-you; founding card for a signed-in account', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page);
  await page.route('**/api.amovatravel.com/feedback', r => r.fulfill({ body: '{"ok":true}', contentType: 'application/json' }));
  await open(page);
  await page.locator('#fbTop').dispatchEvent('click'); await expect(page.locator('#fbSheet')).toHaveClass(/\bon\b/);
  await page.fill('#fbMsg', 'Thanks for this'); await page.click('#fbSend');
  await expect(page.locator('#fbThanks')).toBeVisible(); await expect(page.locator('#fbThanks')).toContainText('A real person reads every note');
  await page.click('#fbThanks [data-tkok]'); await expect(page.locator('#fbThanks')).toHaveCount(0);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); S.account = { provider: 'google', name: 'Sam Rivers', email: 'sam@example.com' }; renderPro(); });
  await expect(page.locator('#proBox')).toContainText('Founding traveler'); await expect(page.locator('#proBox')).not.toContainText('Billing');
  expect(errors).toEqual([]);
});
