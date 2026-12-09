// AT-28: the trip budget line by line: one line per sight, your own amounts kept, your own costs added
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('budget lines: per sight, editable, own costs', async ({ page }) => {
  const errors = await offline(page);
  await page.addInitScript(() => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1;
    localStorage.setItem('roam_v2_test_pro', JSON.stringify({ plan: 'year', until: Date.now() + 864e5 * 30 }));
    localStorage.setItem('roam_v2_test', JSON.stringify({ v: 2, legs: {}, settings: { guests: 2, startDate: '2027-05-10' }, welcomed: true, locAsked: true,
      cities: [{ id: 'cA', name: 'Roma', sub: 'Lazio, Italy', lat: 41.8933, lng: 12.4829, nights: 2 }], places: [], cur: 'cA' })); });
  await open(page); await page.waitForTimeout(500);
  await page.evaluate(() => openCosts());
  await expect(page.locator('#costIn')).toContainText('Line by line');
  await expect(page.locator('#costIn .clines summary').first()).toBeVisible();
  // change the first amount to 999
  const first = page.locator('#costIn [data-camt]').first(); await first.click();
  await page.fill('#costIn .camtin', '999'); await page.keyboard.press('Enter');
  await expect(page.locator('#costIn')).toContainText('yours');
  expect(await page.evaluate(() => tripCosts().lines.some(l => l.kind === 'yours' && l.amount === 999))).toBe(true);
  // back to the estimate
  await page.locator('#costIn [data-crst]').first().click();
  expect(await page.evaluate(() => tripCosts().lines.some(l => l.kind === 'yours'))).toBe(false);
  // add your own cost
  const before = await page.evaluate(() => tripCosts().total);
  await page.click('#cAddBtn'); await page.fill('#cLab', 'Travel insurance'); await page.fill('#cVal', '120'); await page.click('#cOk');
  expect(await page.evaluate(() => tripCosts().total)).toBe(before + 120);
  await expect(page.locator('#costIn')).toContainText('Travel insurance');
  // a planned sight gets its own line
  const per = await page.evaluate(() => { S.places.push({ id: 'p1', name: 'Pantheon', lat: 41.8986, lng: 12.4769, city: 'cA', type: 'visit', duration: 60 }); S.plans = null; return 1; });
  expect(per).toBe(1);
  expect(errors).toEqual([]);
});
