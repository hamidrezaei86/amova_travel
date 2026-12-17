// Checks the hourly outage emails without the network: node server/watch.test.mjs
import assert from 'node:assert/strict';
import { watch } from './worker.js';

const H = 36e5, T = Date.UTC(2026, 11, 16, 0, 41), kv = new Map(), sent = []; let off = [];
const env = { RESEND_KEY: 're_test', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); } } };
const realTimeout = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => realTimeout(f, 0, ...a);   // no waiting between tries
globalThis.fetch = async (url, init = {}) => { url = String(url);
  if (url.startsWith('https://api.resend.com')) { sent.push(JSON.parse(init.body).subject); return new Response('{}'); }
  return new Response('x', { status: off.some(h => url.startsWith('https://' + h)) ? 503 : 200 }); };
const PHOTON = 'photon.komoot.io', NOMI = 'nominatim.openstreetmap.org', SITE = 'amovatravel.com', WEATHER = 'api.open-meteo.com';
const run = async (h, down) => { off = down; const n = sent.length; await watch(env, T + h * H); return sent.slice(n); };
const UP = 'Amova: everything is working again', P = 'Amova: Place search not responding', W = 'Amova: Amova website not responding';

// Photon alone down: the backup answers, so no email at all
assert.deepEqual(await run(-10, [PHOTON]), []); assert.deepEqual(await run(-7, [PHOTON]), []); assert.deepEqual(await run(-6, []), []);
// Photon and Nominatim down for an hour, back, down again: no emails at all, and nothing left in storage once it is up
assert.deepEqual(await run(0, [PHOTON, NOMI]), []); assert.deepEqual(await run(1, [PHOTON, NOMI]), []); assert.deepEqual(await run(2, []), []); assert.ok(!kv.has('watch:down'));
assert.deepEqual(await run(3, [PHOTON, NOMI]), []); assert.deepEqual(await run(4, []), []);

// Photon down 2 hours (the cron may run a little early): one email, a reminder 6 hours later, then one all-clear
assert.deepEqual(await run(10, [PHOTON, NOMI]), []); assert.deepEqual(await run(11, [PHOTON, NOMI]), []); assert.deepEqual(await run(11.97, [PHOTON, NOMI]), [P]);
for (const h of [13, 14, 15, 16, 17]) assert.deepEqual(await run(h, [PHOTON, NOMI]), []);
assert.deepEqual(await run(18, [PHOTON, NOMI]), [P]); assert.deepEqual(await run(19, []), [UP]); assert.deepEqual(await run(20, []), []);

// the website is reported at once, also while Photon is already down, and its all-clear does not wait for Photon
assert.deepEqual(await run(30, [SITE]), [W]); assert.deepEqual(await run(31, []), [UP]);
assert.deepEqual(await run(40, [PHOTON, NOMI]), []); assert.deepEqual(await run(41, [PHOTON, NOMI, SITE]), [W]); assert.deepEqual(await run(41.5, [PHOTON, NOMI]), [UP]);
assert.deepEqual(await run(42, [PHOTON, NOMI]), [P]); assert.deepEqual(await run(43, [PHOTON, NOMI, SITE]), ['Amova: Amova website, Place search not responding']); assert.deepEqual(await run(44, []), [UP]);

// other services are still reported at once
assert.deepEqual(await run(50, [WEATHER]), ['Amova: Weather (Open-Meteo) not responding']); assert.deepEqual(await run(51, []), [UP]);

// a record saved by the version before this one still gets its all-clear, and is not emailed again early
kv.set('watch:down', JSON.stringify({ at: T + 60 * H, down: ['Place search'] }));
assert.deepEqual(await run(61, [PHOTON, NOMI]), []); assert.deepEqual(await run(62, []), [UP]); assert.ok(!kv.has('watch:down'));

console.log('hourly outage emails: all checks passed');
