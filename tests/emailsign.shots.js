// Pictures of email sign-in for the owner's design sign-off (Jan 2027). Run: Actions > Design pictures, shots: email
const { test } = require('@playwright/test');
const { offline, open } = require('./helpers');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'shots-out'); fs.mkdirSync(OUT, { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
const only = process.env.SHOTS ? new RegExp(process.env.SHOTS) : null, want = n => !only || only.test(n);
const UA_IG = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0';
async function fake(page) {
  await page.route('**/api.amovatravel.com/auth/email/start', r => r.fulfill({ contentType: 'application/json', body: '{"ch":"CH","sent":true}' }));
  await page.route('**/api.amovatravel.com/auth/email/verify', r => r.fulfill({ contentType: 'application/json', body: '{"session":"email%3Ax.9999999999.s","user":{"id":"email:x","email":"sam.traveller@example.com","name":"sam.traveller","picture":""},"new":true}' }));
}
async function sheet(page, theme) { await open(page); await page.evaluate(t => { try { localStorage.setItem('amova.theme', t); applyTheme(); } catch (e) {} }, theme);
  await page.evaluate(() => signInSheet('account')); await page.waitForTimeout(500); }
for (const theme of ['light', 'dark']) {
  test(`email sign-in ${theme}`, async ({ page }) => { test.skip(!want('email')); await offline(page); await fake(page); await page.setViewportSize({ width: 390, height: 844 });
    await sheet(page, theme); await shot(page, `email-1-signin-${theme}`);
    await page.fill('#welSheet.on input[name=email]', 'sam.traveller@example.com'); await page.click('#welSheet.on form[data-email] button[type=submit]');
    await page.waitForSelector('#welSheet.on input[name=code]'); await page.fill('#welSheet.on input[name=code]', '4829'); await shot(page, `email-2-code-${theme}`);
    await page.fill('#welSheet.on input[name=code]', '482913'); await page.click('#welSheet.on form[data-email] button[type=submit]');
    await page.waitForFunction(() => S.account?.provider === 'email'); await page.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); $('#setSheet').classList.add('on'); setTab('account'); }); await page.waitForTimeout(600); await shot(page, `email-4-signed-in-${theme}`); });
}
test('email sign-in inside Instagram', async ({ browser }) => { test.skip(!want('email')); const ctx = await browser.newContext({ userAgent: UA_IG, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); await offline(page); await fake(page); await sheet(page, 'light'); await shot(page, 'email-3-instagram-light'); await ctx.close(); });
