// Amova Glass look (staging, Hamid's Dec 24 reference): the frosted look must really reach the page, and the
// collapsed panel must turn into the icon rail that follows the open tab.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('staging glass look: frosted panel without outlines, and a tab rail when the panel is collapsed', async ({ page }) => {
  test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only look');
  await page.setViewportSize({ width: 1280, height: 860 });
  const errors = await offline(page); await open(page);
  const r = await page.evaluate(() => {
    const p = getComputedStyle(document.getElementById('panel'));
    return { glass: document.documentElement.classList.contains('glass'), blur: p.backdropFilter, border: p.borderTopWidth,
      rail: !!document.getElementById('gRail'), railShown: getComputedStyle(document.getElementById('gRail')).display };
  });
  expect(r.glass).toBe(true); expect(r.blur).toContain('blur'); expect(r.border).toBe('0px');
  expect(r.rail).toBe(true); expect(r.railShown).toBe('none');
  await page.locator('#rvCol').dispatchEvent('click');
  await expect(page.locator('#gRail')).toBeVisible();
  await page.locator('.steps .step[data-step="where"]').dispatchEvent('click');
  await expect(page.locator('#gRail [data-go="where"]')).toHaveClass(/on/);
  await page.locator('#gRail [data-go="plan"]').dispatchEvent('click');
  await expect(page.locator('body')).not.toHaveClass(/rvcol/);
  await expect(page.locator('.steps .step[data-step="plan"]')).toHaveClass(/on/);
  expect(errors).toEqual([]);
});

test('staging glass look: switching to the current look takes the glass off and remembers it', async ({ page }) => {
  test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only look');
  await open(page);
  await page.evaluate(() => localStorage.setItem('amova.look', 'bento'));
  await page.reload(); await page.waitForSelector('#panel');
  expect(await page.evaluate(() => document.documentElement.classList.contains('glass'))).toBe(false);
  await page.evaluate(() => localStorage.removeItem('amova.look'));
});
