// Microsoft sign-in shows as coming soon (owner, Dec 30 2026): the buttons stay in place, switched off, with a label screen readers read
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('Continue with Microsoft stays in place, says Coming soon and cannot be pressed; Google still works', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await page.evaluate(() => { window.__opened = 0; window.open = () => { window.__opened++; return null; }; });
  await page.evaluate(() => openPaywall('ai'));
  await expect(page.locator('#welSheet')).toHaveClass(/\bon\b/);
  const ms = page.locator('#welSheet .sbtn.soon');
  await expect(ms).toHaveCount(1); await expect(ms).toContainText('Continue with Microsoft'); await expect(ms).toContainText('Coming soon');
  await expect(ms).toBeDisabled(); await expect(ms).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-sign="microsoft"],[data-add="microsoft"]')).toHaveCount(0);
  await expect(page.locator('#welSheet [data-sign="google"]')).toBeEnabled();
  await ms.click({ force: true }); await ms.dispatchEvent('click');
  // keyboard: focus can't land on it (disabled buttons leave the tab order)
  expect(await ms.evaluate(b => { b.focus(); return document.activeElement === b; })).toBe(false);
  // no other path starts a Microsoft sign-in
  expect(await page.evaluate(() => signIn('microsoft'))).toBe(false);
  expect(await page.evaluate(() => window.__opened)).toBe(0);
  expect(await ms.evaluate(b => getComputedStyle(b.querySelector('.soonl')).borderTopWidth)).toBe('0px');
  expect(await page.locator('#welSheet').innerText()).not.toMatch(/Google or Microsoft/);
  // the account sign-in sheet says Google only too
  await page.evaluate(() => openPaywall('account'));
  await expect(page.locator('.sheet.on')).toContainText('Use your Google account');
  expect(errors).toEqual([]);
});

test('the Microsoft button under Add account in Settings is there, switched off, says Coming soon', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await page.evaluate(() => { S.account = { provider: 'google', email: 't@example.com', name: 'T' }; S.links = [{ prov: 'google', email: 't@example.com', token: 'x', exp: Date.now() + 3e6, cal: true, calw: true }]; saveNow(); renderAccount(); });
  const b = page.locator('#intAcct .addb.soon');
  await expect(b).toHaveCount(1); await expect(b).toBeDisabled(); await expect(b).toContainText('Coming soon');
  await expect(b).toContainText('Add a Microsoft account');
  await expect(page.locator('#intAcct [data-add="google"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Coming soon reads in each site language', async ({ page }) => {
  await offline(page);
  for (const [l, w] of [['fa', 'به‌زودی'], ['zh', '即将推出'], ['it', 'Prossimamente']]) {
    await open(page, '&lang=' + l); await page.evaluate(() => openPaywall('ai'));
    await expect(page.locator('#welSheet .sbtn.soon .soonl')).toHaveText(w);
  }
});
