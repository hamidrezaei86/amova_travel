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

test('company address suggests real addresses and fills the country', async ({ page }) => {
  await offline(page);
  await page.route('**/photon.komoot.io/api/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ features: [{ properties: { housenumber: '100', street: 'Sample Street', city: 'Vancouver', state: 'British Columbia', postcode: 'V6B 1A1', country: 'Canada', type: 'house' } }] }) }));
  await open(page); await page.evaluate(() => { BIZ.on = true; openBiz('biz'); });
  await page.fill('#bz_address', '100 Sample'); await expect(page.locator('.cbx.on')).toContainText('Sample Street');
  await page.keyboard.press('Enter');
  await expect(page.locator('#bz_address')).toHaveValue('100 Sample Street, Vancouver, British Columbia V6B 1A1, Canada');
  await expect(page.locator('#bizSheet input[data-combo="country"]')).toHaveValue('Canada');
});

test('every dropdown opens the themed list, by mouse and by keyboard', async ({ page }) => {
  await offline(page); await open(page); await page.locator('#gear').dispatchEvent('click');
  const before = await page.$eval('#curSel', s => s.value);
  await page.click('#curSel'); await expect(page.locator('.slx.on')).toBeVisible();
  await expect(page.locator('.slx.on button.sel')).toHaveCount(1);
  const pick = page.locator('.slx.on button:not(.sel)').first(); const v = await pick.getAttribute('data-sli'); await pick.click();
  await expect(page.locator('.slx.on')).toHaveCount(0);
  expect(await page.$eval('#curSel', (s, i) => s.selectedIndex === +i && s.value, v)).not.toBe(before);
  await page.focus('#curSel'); await page.keyboard.press('Enter'); await expect(page.locator('.slx.on')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('.slx.on')).toHaveCount(0);
});
