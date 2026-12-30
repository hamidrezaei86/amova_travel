// Checks the review card's server side without the network: node server/review.test.mjs
import assert from 'node:assert/strict';
import worker from './worker.js';
import { reviewIn } from './emails.js';
const kv = new Map(), env = { AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v, o) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [] }) } };
globalThis.fetch = async url => { throw new Error('unexpected fetch ' + url); };
let ip = 0; const post = async (body, origin = 'https://amovatravel.com') => { const wait = [];
  const r = await worker.fetch(new Request('https://api.example/feedback', { method: 'POST', body: JSON.stringify(body), headers: { Origin: origin, 'CF-Connecting-IP': '9.9.9.' + ++ip } }), env, { waitUntil: p => wait.push(p) }); await Promise.all(wait); return r.status; };
const last = () => { const k = [...kv.keys()].filter(x => x.startsWith('fb:')).pop(), v = JSON.parse(kv.get(k)); kv.delete(k); return v; };

// stars alone are enough, and a review is private unless the person said otherwise
assert.equal(await post({ kind: 'review', stars: 4, m: '', trip: 'Rome', show: false, name: 'Ana' }), 200);
let r = last(); assert.equal(r.kind, 'review'); assert.equal(r.stars, 4); assert.equal(r.trip, 'Rome'); assert.equal(r.show, null);
// permission keeps the name, the wording they saw and the time; only a real true counts
assert.equal(await post({ kind: 'review', stars: 2, m: 'Too much walking', show: true, name: 'Ana', said: 'Amova can show this with my first name' }), 200);
r = last(); assert.equal(r.show.name, 'Ana'); assert.equal(r.show.said, 'Amova can show this with my first name'); assert.ok(r.show.at > 0); assert.equal(r.m, 'Too much walking');
assert.equal(await post({ kind: 'review', stars: 5, m: '', show: 'true' }), 200); assert.equal(last().show, null);
// nothing to store: no stars and no words, or stars outside 1 to 5
for (const stars of [0, 6, -1, 2.5, '5', null]) assert.equal(await post({ kind: 'review', stars, m: '' }), 400, 'stars ' + stars);
assert.equal(await post({ kind: 'review', stars: 5, m: 'hello' }, 'https://other.example'), 403);
// plain feedback is unchanged: words needed, no review fields
assert.equal(await post({ m: '', stars: 5 }), 400); assert.equal(await post({ m: 'The map is lovely', stars: 5 }), 200);
r = last(); assert.equal(r.kind, undefined); assert.equal(r.stars, undefined); assert.equal('show' in r, false);
// the email: stars, words escaped, permission stated
const e = reviewIn({ m: '<b>Hi</b>', stars: 3, trip: 'Rome', show: null, mail: '', v: 'b-1' });
assert.match(e.subject, /★★★☆☆ · Rome/); assert.match(e.html, /&lt;b&gt;Hi/); assert.match(e.text, /May be shown: No, private/);
console.log('Review card, server side: all checks passed');
