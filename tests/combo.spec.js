// Home airport and passport country fields show a themed pick-list, and a picked option gets a check mark.
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('airport and country pick-lists', async ({ page }) => {
  const errors = await offline(page);
  await open(page);
  await page.waitForFunction(() => typeof cbOpen === 'function');
  await page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:10px;left:10px;z-index:99999;background:#fff;width:300px'; d.innerHTML = '<input id="tA" data-combo="airport"><input id="tC" data-combo="country">'; document.body.prepend(d); });

  await page.locator('#tA').click();
  await page.locator('#tA').pressSequentially('vanco');
  const first = page.locator('.cbx.on button').first();
  await expect(first).toContainText('YVR');
  await first.click();
  await expect(page.locator('#tA')).toHaveValue('Vancouver (YVR)');
  await expect(page.locator('#tA')).toHaveClass(/cbok/);

  await page.locator('#tC').click();
  await page.locator('#tC').pressSequentially('can');
  await expect(page.locator('.cbx.on button').first()).toContainText('Canada');
  await page.keyboard.press('Enter');
  await expect(page.locator('#tC')).toHaveValue('Canada');

  await page.locator('#tC').fill('zzzq');
  await expect(page.locator('.cbx.on .cbe')).toContainText('No match');
  expect(errors).toEqual([]);
});
