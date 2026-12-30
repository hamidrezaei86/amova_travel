// Checks that a deleted trip stays deleted on the server: node server/tripdelete.test.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import worker from './worker.js';

const kv = new Map();
const env = { SESSION_KEY: 'k',
  AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [] }) } };
globalThis.fetch = async url => { throw new Error('unexpected fetch ' + url); };
const authFor = uid => { const exp = Math.floor(Date.now() / 1000) + 3600, sig = createHmac('sha256', 'k').update(encodeURIComponent(uid) + '.' + exp).digest('base64url'); return `Bearer ${encodeURIComponent(uid)}.${exp}.${sig}`; };
let ip = 0;
const call = async (method, path, uid, body) => {
  const r = await worker.fetch(new Request('https://api.example' + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Origin: 'https://amovatravel.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '7.7.7.' + (++ip % 250), ...(uid ? { Authorization: authFor(uid) } : {}) } }), env, { waitUntil() {} });
  return [r.status, await r.json()];
};
const trip = (cities = [{ name: 'Rome', nights: 2 }]) => ({ v: 2, cities, places: [] });
const U = 'google:traveller'; kv.set('user:' + U, JSON.stringify({ id: U, since: Date.now() - 90 * 864e5 }));
const live = (id, upd = Date.now()) => ({ id, name: id, updated: upd, trip: trip() });
const tomb = (id, upd = Date.now()) => ({ id, deleted: true, updated: upd, name: 'Deleted trip', nights: 0, trip: trip([]) });
const ids = L => L.map(x => x.id + (x.deleted ? '*' : '')).sort().join(',');

// a page that knows about deletes sends the delete with the list
let [s, j] = await call('PUT', '/me/trips', U, { trips: [live('a'), tomb('b')], updated: Date.now() }); assert.equal(s, 200);
[s, j] = await call('GET', '/me/trips?del=1', U); assert.equal(ids(j.trips), 'a,b*');
// older pages never see the deleted row
[s, j] = await call('GET', '/me/trips', U); assert.equal(ids(j.trips), 'a');
// an older page (no deleted rows, still holding b) uploads: b stays deleted, the deleted row is kept
[s, j] = await call('PUT', '/me/trips', U, { trips: [live('a'), live('b', Date.now() + 5000)], updated: Date.now() }); assert.equal(s, 200);
[s, j] = await call('GET', '/me/trips?del=1', U); assert.equal(ids(j.trips), 'a,b*');
// a new trip from that older page is kept
[s, j] = await call('PUT', '/me/trips', U, { trips: [live('a'), live('c')], updated: Date.now() });
[s, j] = await call('GET', '/me/trips?del=1', U); assert.equal(ids(j.trips), 'a,b*,c');
// deleted rows older than 120 days are dropped, and the list never grows past 40
kv.set('trips:' + U, JSON.stringify({ trips: [live('a'), tomb('old', Date.now() - 121 * 864e5)], updated: 1 }));
[s, j] = await call('PUT', '/me/trips', U, { trips: [live('a')], updated: Date.now() });
[s, j] = await call('GET', '/me/trips?del=1', U); assert.equal(ids(j.trips), 'a');
kv.set('trips:' + U, JSON.stringify({ trips: [tomb('x1'), tomb('x2')], updated: 1 }));
const forty = Array.from({ length: 40 }, (_, i) => live('k' + i));
[s, j] = await call('PUT', '/me/trips', U, { trips: forty, updated: Date.now() }); assert.equal(s, 200);
[s, j] = await call('GET', '/me/trips?del=1', U); assert.equal(j.trips.length, 40);
// Business section is separate
[s, j] = await call('PUT', '/me/trips?ws=biz', U, { trips: [tomb('a')], updated: Date.now() });
[s, j] = await call('GET', '/me/trips?del=1', U); assert.equal(j.trips.length, 40);
console.log('trip delete checks passed');
