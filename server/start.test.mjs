// Checks the first-trip steps and their one reward without the network: node server/start.test.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import worker from './worker.js';
import { mailKey, ownPicks } from './start.js';

const kv = new Map();
const env = { SESSION_KEY: 'k', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async ({ prefix = '' } = {}) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
globalThis.fetch = async url => { throw new Error('unexpected fetch ' + url); };
const authFor = uid => { const exp = Math.floor(Date.now() / 1000) + 3600, sig = createHmac('sha256', 'k').update(encodeURIComponent(uid) + '.' + exp).digest('base64url'); return `Bearer ${encodeURIComponent(uid)}.${exp}.${sig}`; };
let ip = 0;
const call = async (method, path, uid, body, origin = 'https://amovatravel.com') => {
  const r = await worker.fetch(new Request('https://api.example' + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '7.7.7.' + (++ip % 250), ...(uid ? { Authorization: authFor(uid) } : {}) } }), env, { waitUntil() {} });
  return [r.status, await r.json().catch(() => null)];
};
const user = (id, email, days = 0) => kv.set('user:' + id, JSON.stringify({ id, email, since: Date.now() - days * 864e5 - 1000 }));
const pick = (n, x = {}) => ({ name: 'P' + n, lat: 38 + n / 100, lng: -9, type: 'stop', ...x });
const trip = places => ({ v: 2, cities: [{ id: 'c', name: 'Lisbon', nights: 2 }], places });
const month = new Date().toISOString().slice(0, 7);
const A = 'google:a', B = 'microsoft:b', C = 'google:c', D = 'google:d';
user(A, 'Sara.Lind+trips@Gmail.com'); user(B, 'saralind@googlemail.com'); user(C, 'c@example.com', 90); user(D, 'd@example.com');

// helpers
assert.equal(mailKey('Sara.Lind+trips@Gmail.com'), mailKey('saralind@googlemail.com')); assert.equal(mailKey('a.b@example.com'), 'a.b@example.com'); assert.equal(mailKey(''), '');
assert.equal(ownPicks(trip([pick(1), pick(2, { auto: true }), pick(3, { type: 'base' }), { name: 'no spot' }])), 1);

// signed out: nothing
let [s, j] = await call('GET', '/me/start'); assert.equal(s, 401);
[s, j] = await call('POST', '/me/start', undefined, {}); assert.equal(s, 401);

// a new account: four open steps, fresh, nothing given, and nothing written by looking
let before = [...kv.keys()].filter(k => /^onb/.test(k)).length;
[s, j] = await call('GET', '/me/start', A); assert.equal(s, 200);
assert.deepEqual(j.steps, { you: false, city: false, places: false, ask: false }); assert.deepEqual([j.done, j.given, j.months, j.fresh], [false, 2, 0, true]);
assert.equal([...kv.keys()].filter(k => /^onb/.test(k)).length, before);

// the page can't claim it: a finish with nothing done, or with made-up steps in the body, gives nothing
[s, j] = await call('POST', '/me/start', A, { done: true, steps: { you: true, city: true, places: true, ask: true }, months: 24 });
assert.equal(j.done, false); assert.equal(j.why, 'not finished'); assert.equal(kv.get('onb:' + A), undefined);

// each step is seen from what the account saved
kv.set('mem:' + A, JSON.stringify({ memory: { notes: [], sig: { start: 1 } } })); [s, j] = await call('GET', '/me/start', A); assert.equal(j.steps.you, true);
kv.set('trips:' + A, JSON.stringify({ trips: [{ id: 't', trip: { ...trip([pick(1), pick(2), pick(3)]), sample: 'c' } }] })); [s, j] = await call('GET', '/me/start', A); assert.deepEqual([j.steps.city, j.steps.places], [false, false]);   // the sample trip doesn't count
kv.set('trips:' + A, JSON.stringify({ trips: [{ id: 't', trip: trip([pick(1), pick(2)]) }, { id: 'u', trip: trip([pick(3), pick(4, { auto: true })]) }] })); [s, j] = await call('GET', '/me/start', A); assert.deepEqual([j.steps.city, j.steps.places, j.places], [true, false, 2]);   // three in one trip
kv.set('trips:' + A, JSON.stringify({ trips: [{ id: 't', trip: trip([pick(1), pick(2), pick(3)]) }] })); [s, j] = await call('POST', '/me/start', A, {}); assert.equal(j.why, 'not finished'); assert.equal(j.steps.places, true); assert.equal(j.steps.ask, false);
kv.set('aitrips:' + A + ':' + month, JSON.stringify(['t']));

// a call from another site can't finish it
[s, j] = await call('POST', '/me/start', A, {}, 'https://evil.example'); assert.ok(s === 403 || !j?.done); assert.equal(kv.get('onb:' + A), undefined);

// finished: 2 months, once, with when and why
[s, j] = await call('POST', '/me/start', A, {}); assert.deepEqual([j.done, j.now, j.months], [true, true, 2]);
let rec = JSON.parse(kv.get('onb:' + A)); assert.deepEqual([rec.months, rec.left, rec.kind, rec.proof.places, rec.proof.ask], [2, 2, 'first-trip', 3, 'amova']); assert.ok(Math.abs(rec.at - Date.now()) < 5000);
assert.equal(kv.get('pro:' + A), undefined);   // it is kept for later: nothing turns on by itself
[s, j] = await call('POST', '/me/start', A, {}); assert.deepEqual([j.done, !!j.now, j.months], [true, false, 2]); assert.deepEqual(JSON.parse(kv.get('onb:' + A)), rec);   // again: the same record
await Promise.all([1, 2, 3, 4].map(() => call('POST', '/me/start', A, {}))); assert.deepEqual(JSON.parse(kv.get('onb:' + A)), rec);
assert.ok(![...kv].some(([k, v]) => /^onb/.test(k) && /sara|gmail/i.test(k + v)));   // the address itself is never kept

// used months stay used: finishing again never fills them up
kv.set('onb:' + A, JSON.stringify({ ...rec, left: 0, usedAt: 1 })); [s, j] = await call('POST', '/me/start', A, {}); assert.equal(j.months, 0); assert.equal(JSON.parse(kv.get('onb:' + A)).left, 0); kv.set('onb:' + A, JSON.stringify(rec));

// the same mailbox through Microsoft: one reward per person
kv.set('mem:' + B, JSON.stringify({ memory: { sig: { pace: { relaxed: 1 } } } })); kv.set('trip:' + B, JSON.stringify({ trip: trip([pick(1), pick(2), pick(3)]) })); kv.set('ogr:' + B, JSON.stringify([{ id: 'x' }]));
[s, j] = await call('GET', '/me/start', B); assert.deepEqual([j.on, j.why], [false, 'already']);   // the steps aren't even offered to a second account of the same person
[s, j] = await call('POST', '/me/start', B, {}); assert.deepEqual([j.done, j.why], [false, 'already']); assert.equal(kv.get('onb:' + B), undefined);

// an existing account: steps done before count, and connecting Claude or ChatGPT is the fourth step
kv.set('mem:' + C, JSON.stringify({ memory: { sig: { int: { art: 2 } } } })); kv.set('trip:' + C, JSON.stringify({ trip: trip([pick(1), pick(2), pick(3)]) })); kv.set('ogr:' + C, JSON.stringify([{ id: 'x' }]));
[s, j] = await call('GET', '/me/start', C); assert.deepEqual([j.fresh, j.via, Object.values(j.steps).every(Boolean), j.done], [false, 'app', true, false]);
[s, j] = await call('POST', '/me/start', C, {}); assert.equal(j.done, true); assert.equal(JSON.parse(kv.get('onb:' + C)).proof.ask, 'app');

// their own AI key: the mark in the travel memory is enough
kv.set('mem:' + D, JSON.stringify({ memory: { sig: { start: 1, asked: 1 } } })); [s, j] = await call('GET', '/me/start', D); assert.equal(j.steps.ask, true);

// the app's own memory save keeps the marks the steps need
[s] = await call('PUT', '/me/memory', D, { memory: { notes: [], sig: { start: 5, asked: 6, pace: {} } }, updated: Date.now() + 5 }); assert.equal(s, 200); assert.equal(JSON.parse(kv.get('mem:' + D)).memory.sig.start, 5);

// deleting the account takes the reward; signing up again with the same address doesn't pay twice
[s] = await call('DELETE', '/me', A); assert.equal(s, 200); assert.equal(kv.get('onb:' + A), undefined);
user(A, 'saralind@gmail.com'); kv.set('mem:' + A, JSON.stringify({ memory: { sig: { start: 1 } } })); kv.set('trip:' + A, JSON.stringify({ trip: trip([pick(1), pick(2), pick(3)]) })); kv.set('aitrips:' + A + ':' + month, JSON.stringify(['t']));
[s, j] = await call('POST', '/me/start', A, {}); assert.deepEqual([j.done, j.why], [false, 'already']);
// one place three times isn't three places; odd stored data doesn't break the answer
const E = 'google:e', F = 'microsoft:f'; user(E, 'e@example.com'); kv.set('trips:' + E, JSON.stringify({ trips: [{ id: 't', trip: trip([pick(1), pick(1), pick(1)]) }] })); [s, j] = await call('GET', '/me/start', E); assert.equal(j.places, 1);
for (const bad of ['{"trips":{}}', '{"trips":5}', '{"trips":[null,{"trip":{"cities":[null],"places":[null,5]}}]}', 'null', '{']) { kv.set('trips:' + E, bad); [s, j] = await call('GET', '/me/start', E); assert.equal(s, 200); assert.equal(j.steps.places, false); }

// an account with no address: deleted and opened again, still one reward
const full = id => { kv.set('mem:' + id, JSON.stringify({ memory: { sig: { start: 1 } } })); kv.set('trip:' + id, JSON.stringify({ trip: trip([pick(1), pick(2), pick(3)]) })); kv.set('aitrips:' + id + ':' + month, '["t"]'); };
user(F, ''); full(F); [s, j] = await call('POST', '/me/start', F, {}); assert.equal(j.done, true); await call('DELETE', '/me', F); user(F, ''); full(F); [s, j] = await call('POST', '/me/start', F, {}); assert.deepEqual([j.done, j.why], [false, 'already']);
user(F, 'new@example.com'); [s, j] = await call('POST', '/me/start', F, {}); assert.equal(j.why, 'already');   // nor with another address on the same sign-in

// two accounts with one address finishing at the same moment: one reward
const G = 'google:g', H = 'microsoft:h'; user(G, 'same@example.com'); user(H, 'same@example.com'); full(G); full(H);
const two = await Promise.all([call('POST', '/me/start', G, {}), call('POST', '/me/start', H, {})]); assert.equal(two.filter(x => x[1].done).length, 1);
console.log('start: ok');
