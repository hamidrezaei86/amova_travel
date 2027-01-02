// A guide's "Open this plan in Amova" link carries the dates the plan was made on (all 24 guides: December 2026). A visitor opening it later must
// see upcoming days, not past ones: the first day moves to two weeks from today, as the First day box already said (Jan 1 2027, found by a visitor's check)
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { offline, open } = require('./helpers');
const code = f => /#trip=([A-Za-z0-9_-]+)/.exec(fs.readFileSync(path.join(__dirname, '..', 'guides', f), 'utf8'))[1];

for (const f of ['rome-3-day-itinerary.html', 'athens-2-day-itinerary.html']) test(`the ${f.split('-')[0]} guide opens on upcoming days`, async ({ page }) => {
  const errors = await offline(page); await open(page, '#trip=' + code(f));
  await expect.poll(() => page.evaluate(() => S.cities.length)).toBeGreaterThan(0);
  const r = await page.evaluate(() => ({ start: S.settings.startDate, first: tripDates()[0], want: DEF.startDate, today: isoDay(new Date()) }));
  expect(r.start).toBe(r.want); expect(r.first).toBe(r.want); expect(r.first > r.today).toBe(true);
  expect(errors.filter(e => /is not defined|TypeError/.test(e))).toEqual([]);
});

test('a friend\'s shared trip keeps its own dates', async ({ page }) => {
  await offline(page); await open(page);
  const c = await page.evaluate(async () => { S.cities = [{ id: 'c1', name: 'Rome', lat: 41.9, lng: 12.5, nights: 2 }]; S.cur = 'c1'; S.settings.startDate = '2026-03-01'; return packTrip('view', 'Sam'); });
  await page.evaluate(c => openShared(c), c);
  expect(await page.evaluate(() => S.settings.startDate)).toBe('2026-03-01');
});
