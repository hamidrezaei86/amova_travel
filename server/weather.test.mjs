import test from 'node:test'; import assert from 'node:assert/strict'; import { wxUpstream } from './weather.js';
const U = s => new URL('https://api.amovatravel.com/wx?' + s);
test('free API without a key, customer API with it, key never in the cache URL', () => {
  const q = 'k=forecast&latitude=41.9&longitude=12.5&daily=weather_code&timezone=auto&start_date=2026-12-20&end_date=2026-12-22';
  assert.match(wxUpstream(U(q), '').url, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=41\.900&longitude=12\.500/);
  const k = wxUpstream(U(q), 'SECRET'); assert.match(k.url, /^https:\/\/customer-api\.open-meteo\.com\/.*&apikey=SECRET$/); assert.ok(!k.pub.includes('SECRET'));
  assert.match(wxUpstream(U('k=archive&latitude=1&longitude=2'), 'x').url, /^https:\/\/customer-archive-api\.open-meteo\.com\/v1\/archive/);
  assert.equal(wxUpstream(U('latitude=99&longitude=0'), ''), null);
  assert.equal(wxUpstream(U('latitude=1&longitude=1&daily=a;b'), ''), null);
});
