// No charge for now (owner, Dec 26 2026): nothing about plans, prices or upgrades shows, and paid features open to signed-in accounts.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');
const stagingOnly = () => test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only feature (not published yet)');
// the live page gets this release after the staging check; until then these checks run on staging only
const releaseOne = () => {};   // live since the second release (Dec 26 2026)

const noMoney = /Amova Pro|(?<!Your )Trip Pass|Upgrade|\$\d|pricing|Free plan/i;   // "Your trip pass" is the trip card's own heading (Bento Pass look), not the paid Trip Pass

test('no plan, price or upgrade wording in Settings or on the page; Ask Amova asks a visitor to sign in', async ({ page }) => {
  releaseOne();
  const errors = await offline(page); await open(page);
  expect(await page.evaluate(() => FREE_NOW && isPro() && !payOn())).toBe(true);
  await page.locator('#gear').dispatchEvent('click');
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
  await expect(page.locator('#fbNote')).toContainText('the screen and device');
  await page.fill('#fbMsg', 'The map is lovely'); await page.click('#fbSend');
  await expect(page.locator('#fbSheet')).toHaveClass(/\bon\b/); await expect(page.locator('#fbMsg')).toHaveValue('The map is lovely');
  await page.click('#fbSend'); await expect(page.locator('#fbSheet')).not.toHaveClass(/\bon\b/);
  expect(body.m).toBe('The map is lovely'); expect(body.step).toBeTruthy();
  expect(errors).toEqual([]);
});

test('Send feedback: the note goes with the trip, screen and session, says so in the form, and the first-trip card does the same', async ({ page }) => {
  const errors = await offline(page), got = [];
  await page.route('**/api.amovatravel.com/feedback', r => { if (r.request().method() === 'POST') got.push({ auth: r.request().headers().authorization || '', ...JSON.parse(r.request().postData()) }); r.fulfill({ body: '{"ok":true}', contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' } }); });
  // the thank-you note opens a moment after the form closes: wait for it, or it lands on top of the next step
  const thanked = async () => { await page.locator('#fbThanks').waitFor(); await page.evaluate(() => document.querySelectorAll('#fbThanks').forEach(x => x.remove())); };
  await open(page); await page.evaluate(() => openFeedback());
  await expect(page.locator('#fbNote')).toHaveText("Sent with the screen and device you're on. See details");   // a visitor with no trip
  await expect(page.locator('#fbNote a')).toHaveAttribute('href', /privacy\.html#feedback$/);
  await page.fill('#fbMsg', 'From a visitor'); await page.click('#fbSend'); await expect(page.locator('#fbSheet')).not.toHaveClass(/\bon\b/);
  expect(got[0].auth).toBe(''); expect(got[0].ctx.trip).toBeUndefined(); expect(got[0].ctx.via).toBe('typed'); expect(got[0].ctx.test).toBe(1); expect(got[0].ctx.tz).toBeTruthy(); expect(got[0].ctx.view).toMatch(/^\d+x\d+$/);
  await thanked(); await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); S.account = { provider: 'google', name: 'Sam Rivers', email: 'sam@example.com' };
    S.cities = [{ id: 'c1', name: 'Rome', country: 'Italy', lat: 41.89, lng: 12.48, nights: 3 }, { id: 'c2', name: 'Naples', country: 'Italy', lat: 40.85, lng: 14.26, nights: 2 }]; S.settings.startDate = '2027-05-12'; S.places = [{ id: 'p1', city: 'c1', name: 'Private dinner with Ana', lat: 41.9, lng: 12.5 }]; openFeedback(); });
  await expect(page.locator('#fbNote')).toContainText('your name and email, this trip');
  await page.fill('#fbMsg', 'With a trip'); await page.click('#fbSend'); await expect(page.locator('#fbSheet')).not.toHaveClass(/\bon\b/);
  expect(got[1].auth).toContain('Bearer google%3A42'); expect(got[1].ctx).toMatchObject({ cities: ['Rome', 'Naples'], start: '2027-05-12', end: '2027-05-17', lang: 'en' }); expect(got[1].ctx.trip).toContain('Rome');
  expect(JSON.stringify(got[1])).not.toMatch(/Ana|41\.8|12\.4/);   // no places, people or coordinates
  await thanked(); await page.evaluate(() => { localStorage.removeItem('amova.fbask'); fbCardShow(); });
  await expect(page.locator('#fbCard .fcn')).toContainText('See details'); await page.fill('#fcMsg', 'Easy'); await page.click('#fbCard .fcsend');
  await expect.poll(() => got.length).toBe(3); expect(got[2]).toMatchObject({ m: '[first trip] Easy', mail: 'sam@example.com' }); expect(got[2].auth).toContain('Bearer'); expect(got[2].ctx.cities).toEqual(['Rome', 'Naples']);
  // the session has run out while the card is open: the line changes, and the address stays home. A trip that can't be read doesn't stop the note
  await thanked(); await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); openFeedback(); localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.1000000000.sig'); });
  expect(await page.evaluate(() => fbSentWith())).toBe("Sent with this trip, and the screen and device you're on.");
  await page.evaluate(() => { tripSnap = () => { throw new Error('broken trip'); }; }); await page.fill('#fbMsg', 'Still sent'); await page.click('#fbSend');
  await expect.poll(() => got.length).toBe(4); expect(got[3].m).toBe('Still sent'); expect(got[3].ctx.trip).toBeUndefined();
  expect(errors).toEqual([]);
});

test('Help rows use each brand logo and line icons, no emoji; Company cards sit in Business', async ({ page }) => {
  releaseOne();
  const errors = await offline(page); await open(page); await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-help');
  const t = await page.locator('#stab-help').innerText(); expect(t).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  const stg = /staging/.test(process.env.AMOVA_PAGE || '');   // staging: the social pages moved to the account menu (owner, Dec 29 2026), so Help has none
  await expect(page.locator('#stab-help .hi.brand')).toHaveCount(stg ? 0 : 3);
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

test('account menu (staging): Follow Amova links Instagram, TikTok, YouTube and Facebook, and Help keeps no social rows', async ({ page }) => {
  stagingOnly();   // owner, Dec 29 2026: "Social Media links should not be in Help. Separate them. ... dropdown list when user clicks on its name and image"
  const errors = await offline(page); await open(page);
  await page.evaluate(() => window.acMenuOpen());
  const links = page.locator('#acMenu .soc a');
  await expect(links).toHaveCount(4);
  expect(await links.evaluateAll(a => a.map(x => x.getAttribute('aria-label') + ' ' + x.href))).toEqual([
    'Instagram https://www.instagram.com/amova_travel/', 'TikTok https://www.tiktok.com/@amova.travel',
    'YouTube https://www.youtube.com/@amova_travel', 'Facebook https://www.facebook.com/profile.php?id=61597282834994']);
  expect(await links.first().getAttribute('target')).toBe('_blank');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#acMenu .soc a')).borderTopWidth)).toBe('0px');
  const box = await page.locator('#acMenu').boundingBox(); expect(box.y).toBeGreaterThanOrEqual(0);   // never runs off the top of the screen
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-help');
  await expect(page.locator('#stab-help a[href*="instagram.com"], #stab-help a[href*="tiktok.com"], #stab-help a[href*="facebook.com"], #stab-help a[href*="youtube.com"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Ask Amova glow (staging): a soft ring with a star that rests while Ask Amova is open; ?glow=steady shows the still highlight', async ({ page }) => {
  stagingOnly();   // owner, Dec 29 2026: "a glowing ring around the button that glows like a start periodically, or make it look slightly more highlighted"
  const errors = await offline(page); await open(page);
  const anim = sel => page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s), p).animationName, sel);
  expect(await anim(['#acAsk', '::before'])).toBe('askGlow'); expect(await anim(['#acAsk', '::after'])).toBe('askStar');
  await page.evaluate(() => document.body.classList.add('glowB'));
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#acAsk'), '::before').display)).toBe('none');
  expect(errors).toEqual([]);
});

test('the feedback card steps aside while a sheet is open, so the trip menu stays usable, and comes back after', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await page.evaluate(() => { localStorage.removeItem('amova.fbask'); fbCardShow(); });
  await expect(page.locator('#fbCard')).toHaveClass(/\bon\b/); await expect(page.locator('#fbCard')).toBeVisible();
  await page.evaluate(() => document.getElementById('tbSheet').classList.add('on'));
  await expect(page.locator('#fbCard')).toBeHidden();
  await page.evaluate(() => document.getElementById('tbSheet').classList.remove('on'));
  await expect(page.locator('#fbCard')).toBeVisible();
  expect(errors).toEqual([]);
});
