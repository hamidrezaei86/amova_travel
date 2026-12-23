// Dec 23 review round (staging): the round's styles must actually reach the page, not just its markup.
// (A first build put this CSS inside a print template in the script, so the buttons showed as bare grey squares.)
const { test, expect } = require('@playwright/test');
const { offline, open } = require('./helpers');

test('staging review round: Ask button, panel tab and borderless chips are styled; the Ask boxes are gone', async ({ page }) => {
  test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only round');
  const errors = await offline(page); await open(page);
  await page.waitForSelector('#askTop');
  const r = await page.evaluate(() => {
    const cs = id => getComputedStyle(document.getElementById(id));
    const pill = document.querySelector('.pill:not(.on)');
    return { askR: cs('askTop').borderRadius, askBorder: cs('askTop').borderTopWidth, colPos: cs('rvCol').position,
      askBoxes: [...document.querySelectorAll('.askbar,#exAsk,#voiceOpen')].filter(e => e.offsetParent).length,
      pillBorder: pill ? getComputedStyle(pill).borderTopWidth : '0px' };
  });
  expect(r.askR).toBe('14px'); expect(r.askBorder).toBe('0px'); expect(r.colPos).toBe('absolute');
  expect(r.askBoxes).toBe(0); expect(r.pillBorder).toBe('0px');
  await page.locator('#askTop').dispatchEvent('click'); await expect(page.locator('#askSheet.on .asktips.ctx')).toBeVisible();
  expect(errors).toEqual([]);
});
