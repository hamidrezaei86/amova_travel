// Microsoft sign-in shows as coming soon (owner, Dec 30 2026): the buttons stay in place, switched off, with a label screen readers read
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('Continue with Microsoft stays in place, says Coming soon and cannot be pressed; Google still works', async ({ page }) => {
  const errors = await offline(page); await open(page);
  let popups = 0; await page.exposeFunction('__opened', () => { popups++; }); await page.evaluate(() => { const o = window.open; window.open = function () { window.__opened(); return null; }; });
  await page.evaluate(() => openPaywall('ai'));
  await expect(page.locator('#welSheet')).toHaveClass(/\bon\b/);
  const ms = page.locator('#welSheet .sbtn.soon');
  await expect(ms).toHaveCount(1); await expect(ms).toContainText('Continue with Microsoft'); await expect(ms).toContainText('Coming soon');
  await expect(ms).toBeDisabled();
  await expect(page.locator('#welSheet [data-sign="microsoft"]')).toHaveCount(0);
  await expect(page.locator('#welSheet [data-sign="google"]')).toBeEnabled();
  await ms.click({ force: true }); await ms.dispatchEvent('click'); await page.waitForTimeout(300);
  expect(popups).toBe(0);
  // keyboard: Tab never lands on it
  const seen = []; for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement?.className || '')); }
  expect(seen.some(c => /\bsoon\b/.test(c))).toBe(false);
  expect(await ms.evaluate(b => getComputedStyle(b.querySelector('.soonl')).borderTopWidth)).toBe('0px');
  expect(errors).toEqual([]);
});

test('Coming soon reads in each site language', async ({ page }) => {
  await offline(page);
  for (const [l, w] of [['fr', 'Bientôt'], ['es', 'Próximamente'], ['fa', 'به‌زودی'], ['ar', 'قريبًا'], ['zh', '即将推出'], ['ru', 'Скоро'], ['it', 'Prossimamente']]) {
    await open(page, '&lang=' + l); await page.evaluate(() => openPaywall('ai'));
    await expect(page.locator('#welSheet .sbtn.soon .soonl')).toHaveText(w);
  }
});
