// A global `sleep` made by something else on the page (an automated visitor's helper, or a browser extension) must not stop the app:
// on Jan 1 2027 one did, and the whole app script failed with "Identifier 'sleep' has already been declared" (tracker row 148)
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('the app starts even when the page already has a global sleep', async ({ page }) => {
  await page.addInitScript('var sleep = ms => new Promise(r => setTimeout(r, ms));');
  const errors = await offline(page); await open(page);
  expect(await page.evaluate(() => typeof renderWho === 'function' && typeof $ === 'function')).toBe(true);
  expect(errors.filter(e => /already been declared|is not defined/.test(e))).toEqual([]);
});
