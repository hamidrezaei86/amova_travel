// Checks the AI connector's booking tools without the network: node server/mcp.test.mjs
import assert from 'node:assert/strict';
import { mcp } from './mcp.js';

const codes = { booking: { aid: '1234567' }, expedia: { params: 'siteid=1&affcid=AMOVA' }, viator: { pid: 'P00999', mcid: '42383' }, gyg: { pid: 'GYG1' }, dcars: { aid: 'DC77' } };
const mkKV = () => { const m = new Map([['cfg:partners', JSON.stringify(codes)]]); return { get: async k => m.has(k) ? m.get(k) : null, put: async (k, v) => { m.set(k, v); }, m }; };
const kv = mkKV();
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith('https://photon.komoot.io')) return Response.json({ features: [{ geometry: { coordinates: [12.4964, 41.9028] }, properties: { name: 'Rome', state: 'Lazio', country: 'Italy' } }] });
  if (url.includes('wikipedia.org')) return Response.json({ query: { search: [], pages: [] } });
  if (url.includes('liteapi.travel/v3.0/data/hotels')) return Response.json({ data: [{ id: 'h1', name: 'Hotel Artemide', latitude: 41.9, longitude: 12.49, stars: 4 }, { id: 'h2', name: 'Roma Budget Inn', latitude: 41.89, longitude: 12.5, stars: 2 }] });
  if (url.includes('liteapi.travel/v3.0/hotels/rates')) return Response.json({ data: [{ hotelId: 'h1', roomTypes: [{ offerRetailRate: { amount: 600, currency: 'EUR' }, rates: [{ name: 'Double', cancellationPolicies: { refundableTag: 'RFN' } }] }] }, { hotelId: 'h2', roomTypes: [{ offerRetailRate: { amount: 200, currency: 'EUR' }, rates: [{ name: 'Twin' }] }] }] });
  if (url.includes('api.viator.com')) return Response.json({ products: { results: [{ productCode: 'X1', title: 'Colosseum skip-the-line tour', productUrl: 'https://www.viator.com/tours/Rome/X1', reviews: { combinedAverageRating: 4.8, totalReviews: 900 }, pricing: { summary: { fromPrice: 59 }, currency: 'EUR' }, duration: { fixedDurationInMinutes: 180 } }] } });
  if (url.includes('api.getyourguide.com')) return Response.json({ data: { tours: [{ tour_id: 7, title: 'Vatican Museums early entry', url: 'https://www.getyourguide.com/rome-l33/t7/', overall_rating: 4.7, number_of_ratings: 500, price: { values: { amount: 70, currency: 'EUR' } }, durations: [{ unit: 'hour', duration: 3 }] }] } });
  throw new Error('unexpected fetch ' + url);
};
const call = async (env, name, args) => { const r = await mcp(new Request('https://x/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), env);
  const j = await r.json(); assert.ok(j.result, JSON.stringify(j)); assert.ok(!j.result.isError, j.result.content?.[0]?.text);
  const sch = SCHEMAS[name]; if (sch) { assert.ok(j.result.structuredContent, name + ' has an outputSchema, so it must return structuredContent'); check(sch, j.result.structuredContent, name); }   // AT-31
  return j.result; };
// a small JSON-schema check (type, required, properties, items) for the tools' outputSchema
let SCHEMAS = {};
const typeOf = v => v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'number' : typeof v;
function check(s, v, at) { if (!s || !Object.keys(s).length) return;
  if (s.type) { const ts = [].concat(s.type); assert.ok(ts.includes(typeOf(v)) || (ts.includes('integer') && Number.isInteger(v)), `${at}: expected ${ts} got ${typeOf(v)}`); }
  if (typeOf(v) === 'object') { (s.required || []).forEach(k => assert.ok(k in v, `${at}: missing ${k}`)); for (const [k, ps] of Object.entries(s.properties || {})) if (k in v && v[k] !== undefined) check(ps, v[k], at + '.' + k); }
  if (typeOf(v) === 'array' && s.items) v.forEach((x, i) => check(s.items, x, `${at}[${i}]`)); }

const list = await (await mcp(new Request('https://x/mcp', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), {})).json();
for (const n of ['plan_trip', 'find_hotels', 'find_tours', 'find_car_rentals']) assert.ok(list.result.tools.some(t => t.name === n), n);
SCHEMAS = Object.fromEntries(list.result.tools.filter(t => t.outputSchema).map(t => [t.name, t.outputSchema]));
for (const n of ['find_sights', 'find_hotels', 'find_tours', 'plan_trip', 'search', 'fetch', 'get_my_trip']) assert.ok(SCHEMAS[n], n + ' has an outputSchema');

// live keys set: real hotels with prices, tours from both partners, all links carry Amova's codes
const live = { AMOVA: kv, LITEAPI_KEY: 'k', VIATOR_KEY: 'k', GYG_KEY: 'k' };
let r = await call(live, 'find_hotels', { city: 'Rome', checkin: '2027-05-01', checkout: '2027-05-04', currency: 'EUR' });
assert.equal(r.structuredContent.hotels.length, 2); assert.equal(r.structuredContent.nights, 3);
assert.equal(r.structuredContent.hotels.find(h => h.name === 'Hotel Artemide').per_night, 200);
assert.match(r.structuredContent.hotels[0].book[0].url, /aid=1234567/); assert.match(r.structuredContent.search[1].url, /affcid=AMOVA/);
assert.match(r.content[0].text, /Hotel Artemide/);

// daily stop on live hotel searches is shared with the app: counted per day, and past the stop the connector falls back to plain searches
assert.equal(kv.m.get('hrday:' + new Date().toISOString().slice(0, 10)), '1');
const capped = { AMOVA: mkKV(), LITEAPI_KEY: 'k', HOTEL_RATES_DAILY: '1' };
r = await call(capped, 'find_hotels', { city: 'Rome', checkin: '2027-05-01', checkout: '2027-05-04' }); assert.equal(r.structuredContent.live, true); assert.equal(r.structuredContent.hotels.length, 2);
r = await call(capped, 'find_hotels', { city: 'Rome', checkin: '2027-05-01', checkout: '2027-05-04' }); assert.equal(r.structuredContent.live, false); assert.equal(r.structuredContent.hotels.length, 0); assert.equal(r.structuredContent.search.length, 4);
r = await call(live, 'find_hotels', { city: 'Rome', checkin: '2027-05-01', checkout: '2027-05-04', max_per_night: 100 });
assert.deepEqual(r.structuredContent.hotels.map(h => h.name), ['Roma Budget Inn']);
r = await call(live, 'find_tours', { query: 'Rome' });
assert.equal(r.structuredContent.tours.length, 2); assert.match(r.structuredContent.tours[0].url, /pid=P00999/); assert.match(r.structuredContent.tours[1].url, /partner_id=GYG1/);
r = await call(live, 'find_car_rentals', { pickup: 'FCO', dropoff: 'Florence', pickup_date: '2027-05-04', dropoff_date: '2027-05-08' });
assert.match(r.structuredContent.links[0].url, /a_aid=DC77/); assert.match(r.structuredContent.links[0].url, /dropoff=Florence/);
r = await call(live, 'plan_trip', { destinations: [{ city: 'Rome', nights: 3 }, { city: 'Florence', nights: 2 }], start_date: '2027-05-01', travel_mode: 'drive' });
assert.equal(r.structuredContent.book.length, 2); assert.equal(r.structuredContent.book[1].checkin, '2027-05-04'); assert.equal(r.structuredContent.book[1].checkout, '2027-05-06');
assert.match(r.structuredContent.book[0].stays[0].url, /aid=1234567/); assert.ok(r.structuredContent.car); assert.match(r.content[0].text, /Book it/);

// no keys and no codes: still useful search links, plain (no commission)
r = await call({}, 'find_hotels', { city: 'Rome' }); assert.equal(r.structuredContent.live, false); assert.equal(r.structuredContent.search.length, 4); assert.doesNotMatch(r.structuredContent.search[0].url, /aid=/);
r = await call({}, 'find_tours', { query: 'Rome' }); assert.equal(r.structuredContent.tours.length, 0); assert.equal(r.structuredContent.search.length, 4);
assert.deepEqual(r.structuredContent.search.map(x => x.partner), ['Viator', 'GetYourGuide', 'Tiqets', 'Klook']);
r = await call({ AMOVA: kv }, 'find_tours', { query: 'Rome' }); assert.match(r.structuredContent.search[2].url, /^https:\/\/tp\.media\/r\?campaign_id=89&marker=815320&p=2074&trs=610013&u=https%3A%2F%2Fwww\.tiqets\.com/); assert.match(r.structuredContent.search[3].url, /^https:\/\/tp\.media\/r\?campaign_id=137&marker=815320&p=4110&trs=610013&u=https%3A%2F%2Fwww\.klook\.com/);
console.log('mcp booking tools: all checks passed');
