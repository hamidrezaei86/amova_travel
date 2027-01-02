// A guide's "Open this plan in Amova" link carries the dates the plan was made on (all 24 guides: December 2026). A visitor opening it later must
// see upcoming days: the first day moves to about two weeks from today, on the same weekday (Jan 1 2027, found by a visitor's check).
// A plan an AI assistant made keeps its days unless the whole trip is over; a friend's shared trip always keeps its own dates.
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { offline, open } = require('./helpers');
const code = f => /#trip=([A-Za-z0-9_-]+)/.exec(fs.readFileSync(path.join(__dirname, '..', 'guides', f), 'utf8'))[1];
const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();

test('a guide opens as a preview on upcoming days, same weekday, and the First day box agrees', async ({ page }) => {
  const errors = await offline(page);
  await page.goto((process.env.AMOVA_PAGE || '') + '?test=1#trip=' + code('rome-3-day-itinerary.html'), { referer: 'https://amovatravel.com/guides/rome-3-day-itinerary.html' });
  await expect(page.locator('.robar')).toContainText('preview');
  const r = await page.evaluate(() => ({ start: S.settings.startDate, first: tripDates()[0], def: DEF.startDate, today: new Date().toLocaleDateString('en-CA'), box: document.querySelector('#roDate')?.value }));
  expect(r.first).toBe(r.start); expect(r.start > r.today).toBe(true); expect(dow(r.start)).toBe(dow('2026-12-16'));
  expect(r.start >= r.def).toBe(true); expect(r.box).toBe(r.start);
  expect(errors.filter(e => /is not defined|TypeError/.test(e))).toEqual([]);
});

test('an AI assistant\'s past plan moves forward; one for today or under way keeps its days', async ({ page }) => {
  await offline(page); await open(page);
  const out = await page.evaluate(async () => {
    const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); }, res = {};
    for (const [k, start] of [['past', day(-30)], ['today', day(0)], ['underway', day(-1)]]) {
      S = blank(); S.cities = [{ id: 'c1', name: 'Rome', lat: 41.9, lng: 12.5, nights: 3 }]; S.cur = 'c1'; S.settings.startDate = start;
      const c = await packTrip('edit', 'Your AI assistant'); await openShared(c); res[k] = [start, S.settings.startDate]; await new Promise(r => setTimeout(r, 300)); }
    return { res, today: day(0) }; });
  expect(out.res.past[1] > out.today).toBe(true);
  expect(out.res.today[1]).toBe(out.res.today[0]);
  expect(out.res.underway[1]).toBe(out.res.underway[0]);
});

test('a friend\'s shared trip keeps its own dates', async ({ page }) => {
  await offline(page); await open(page);
  const c = await page.evaluate(async () => { S.cities = [{ id: 'c1', name: 'Rome', lat: 41.9, lng: 12.5, nights: 2 }]; S.cur = 'c1'; S.settings.startDate = '2026-03-01'; return packTrip('view', 'Sam'); });
  await page.evaluate(c => openShared(c), c);
  expect(await page.evaluate(() => S.settings.startDate)).toBe('2026-03-01');
});
