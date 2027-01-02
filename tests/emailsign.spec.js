// Sign in with an email address and a one-time code (Jan 2027, owner: "Start both"), and Google sign-in that no longer asks for the calendar
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

async function fakeServer(page, seen) {
  await page.route('**/api.amovatravel.com/auth/email/start', async r => { const b = JSON.parse(r.request().postData()); seen.push(['start', b]);
    return r.fulfill({ status: b.email.includes('@') ? 200 : 400, contentType: 'application/json', body: JSON.stringify({ ch: 'CH1', sent: true }) }); });
  await page.route('**/api.amovatravel.com/auth/email/verify', async r => { const b = JSON.parse(r.request().postData()); seen.push(['verify', b]);
    if (b.code !== '482913') return r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"wrong code","left":9}' });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ session: 'email%3Aabc.9999999999.sig', user: { id: 'email:abc', email: 'lee@example.com', name: 'lee', picture: '' }, new: true }) }); });
}

test('sign up with an email and a code: the code screen, a wrong code, then signed in with the account row', async ({ page }) => {
  const errors = await offline(page), seen = []; await fakeServer(page, seen); await open(page);
  await page.evaluate(() => signInSheet('account'));
  const sheet = page.locator('#welSheet.on');
  await expect(sheet.locator('[data-sign="google"]')).toBeVisible();
  await expect(sheet.locator('.sor')).toBeVisible();
  const box = sheet.locator('form[data-email] input[name=email]'); await expect(box).toBeVisible();
  // Google stays first outside the Instagram and TikTok browsers
  expect(await sheet.evaluate(s => { const g = s.querySelector('[data-sign="google"]'), f = s.querySelector('form[data-email]'); return !!(g.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
  await box.fill('not an address'); await sheet.locator('form[data-email] button[type=submit]').click();
  await expect(sheet.locator('.serr')).toHaveText('Check the email address.'); expect(seen.length).toBe(0);
  await box.fill('lee@example.com'); await sheet.locator('form[data-email] button[type=submit]').click();
  await expect(sheet.locator('.ssent')).toContainText('lee@example.com');
  expect(seen[0][1]).toMatchObject({ email: 'lee@example.com', lang: 'en' });
  const code = sheet.locator('form[data-email] input[name=code]'); await expect(code).toBeFocused();
  await code.fill('111111'); await sheet.locator('form[data-email] button[type=submit]').click();
  await expect(sheet.locator('.serr')).toHaveText('Wrong code. Check the email and try again.');
  await code.fill('482913'); await sheet.locator('form[data-email] button[type=submit]').click();
  await expect.poll(() => page.evaluate(() => S.account?.provider)).toBe('email');
  expect(seen.at(-1)[1]).toMatchObject({ ch: 'CH1', code: '482913' });
  expect(await page.evaluate(() => cloudSess())).toContain('email%3Aabc');
  await expect(page.locator('#welSheet')).not.toHaveClass(/ on|^on/);
  const row = page.locator('#acctBox .prow.mine'); await expect(row).toContainText('lee@example.com'); await expect(row.locator('#signOut')).toHaveCount(1);
  expect(errors.filter(e => /is not defined|TypeError/.test(e))).toEqual([]);
});

test('"Use another email" and "Send a new code" on the code screen', async ({ page }) => {
  await offline(page); const seen = []; await fakeServer(page, seen); await open(page);
  await page.evaluate(() => signInSheet('account')); const sheet = page.locator('#welSheet.on');
  await sheet.locator('input[name=email]').fill('lee@example.com'); await sheet.locator('form[data-email] button[type=submit]').click();
  await sheet.locator('[data-email-again]').click(); await expect.poll(() => seen.filter(x => x[0] === 'start').length).toBe(2);
  await expect(sheet.locator('.ssent')).toContainText('lee@example.com');
  await sheet.locator('[data-email-other]').click(); await expect(sheet.locator('input[name=email]')).toBeFocused();
});

test('inside Instagram the email comes first, with a line on using Google in Safari or Chrome', async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0' });
  const page = await ctx.newPage(); await offline(page); await open(page);
  await page.evaluate(() => signInSheet('account')); const sheet = page.locator('#welSheet.on');
  expect(await sheet.evaluate(s => { const g = s.querySelector('[data-sign="google"]'), f = s.querySelector('form[data-email]'); return !!(f.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
  await expect(sheet.locator('.sapp')).toContainText('open amovatravel.com in Safari or Chrome');
  await ctx.close();
});

test('the texts are translated (Farsi)', async ({ page }) => {
  await offline(page); await page.addInitScript(() => localStorage.setItem('amova_lang', 'fa')); await open(page);
  await page.evaluate(() => signInSheet('account')); const sheet = page.locator('#welSheet.on');
  await expect(sheet.locator('form[data-email] .cta.sgo')).toContainText('ارسال کد به ایمیلم');
  await expect(sheet.locator('input[name=email]')).toHaveAttribute('placeholder', 'نشانی ایمیل شما');
});

test('Google sign-in asks for the profile only, and signs in without the calendar', async ({ page }) => {
  await offline(page); await open(page);
  await page.route('**/www.googleapis.com/oauth2/v3/userinfo', r => r.fulfill({ contentType: 'application/json', body: '{"sub":"1","email":"sam@gmail.com","name":"Sam"}' }));
  await page.route('**/api.amovatravel.com/auth', r => r.fulfill({ contentType: 'application/json', body: '{"session":"google%3A1.9999999999.s","user":{"id":"google:1"},"new":true}' }));
  const r = await page.evaluate(async () => { window.googleToken = async scope => { window.__scope = scope; return { token: 't', exp: Date.now() + 3e6, scope: 'openid email profile' }; }; const ok = await signIn('google'); return { ok, scope: window.__scope, prov: S.account?.provider, calw: links()[0]?.calw }; });
  expect(r).toEqual({ ok: true, scope: 'openid email profile', prov: 'google', calw: false });
});
