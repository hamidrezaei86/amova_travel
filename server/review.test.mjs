// Checks the review card's server side without the network: node server/review.test.mjs (needs Node 22: its built-in SQLite stands in for D1)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.js';
import { reviewIn } from './emails.js';
import { listFeedback } from './feedback.js';
const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('./feedback.sql', import.meta.url), 'utf8'));
const FB = { prepare: q => { let a = []; const args = () => /\?1/.test(q) ? [Object.fromEntries(a.map((v, i) => ['?' + (i + 1), v]))] : a;   // D1 reads ?1 ?2 by number; node:sqlite takes them as named values
  return { bind(...x) { a = x; return this; }, async run() { return db.prepare(q).run(...args()); }, async first() { return db.prepare(q).get(...args()) ?? null; }, async all() { return { results: db.prepare(q).all(...args()) }; } }; } };
const kv = new Map(), env = { RESEND_KEY: 'r', FB, AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [], list_complete: true }) } };
let mails = []; globalThis.fetch = async (url, init) => { if (String(url).includes('api.resend.com')) { mails.push(JSON.parse(init.body)); return new Response('{}'); } throw new Error('unexpected fetch ' + url); };
let ip = 0; const post = async (body, origin = 'https://amovatravel.com') => { const wait = [];
  const r = await worker.fetch(new Request('https://api.example/feedback', { method: 'POST', body: JSON.stringify(body), headers: { Origin: origin, 'CF-Connecting-IP': '9.9.9.' + ++ip } }), env, { waitUntil: p => wait.push(p) }); await Promise.all(wait); return r.status; };
const last = async () => (await listFeedback(env)).at(0), count = () => db.prepare('SELECT count(*) AS n FROM feedback').get().n, clear = () => { db.exec('DELETE FROM feedback'); mails = []; };

// stars alone are enough, and a review is private unless the person said otherwise
assert.equal(await post({ kind: 'review', stars: 4, m: '', trip: 'Rome', show: false, name: 'Ana', said: 'x' }), 200);
let r = await last(); assert.equal(r.kind, 'review'); assert.equal(r.stars, 4); assert.equal(r.trip, 'Rome'); assert.equal(r.show, null); assert.equal(r.review, ''); assert.equal(r.message, '');
assert.match(mails[0].subject, /★★★★☆ · Rome/); assert.equal(r.emailed, 1); clear();
// permission keeps the name, the wording they saw and the time; only a real true counts
assert.equal(await post({ kind: 'review', stars: 2, m: 'Too much walking', show: true, name: 'Ana', said: 'Amova can show this with my first name' }), 200);
r = await last(); assert.equal(r.show.name, 'Ana'); assert.equal(r.show.said, 'Amova can show this with my first name'); assert.ok(Date.parse(r.show.at) > 0); assert.equal(r.message, 'Too much walking'); assert.match(mails[0].text, /May be shown: Yes, as Ana/); clear();
assert.equal(await post({ kind: 'review', stars: 5, m: '', show: 'true' }), 200); assert.equal((await last()).show, null); clear();
// nothing to store: no stars and no words, or stars outside 1 to 5
for (const stars of [0, 6, -1, 2.5, '5', null, [5]]) assert.equal(await post({ kind: 'review', stars, m: '' }), 400, 'stars ' + stars);
assert.equal(await post({ kind: 'review', stars: 5, m: 'hello' }, 'https://other.example'), 403); assert.equal(count(), 0);
// a second tap is one review; stars alone for another trip, or a different number of stars, is another person's review
for (const [stars, trip] of [[5, 'Rome'], [5, 'Rome'], [5, 'Paris'], [3, 'Rome']]) assert.equal(await post({ kind: 'review', stars, m: '', trip }), 200);
assert.equal(count(), 3); clear();
// plain feedback is unchanged: words needed, no stars and no permission kept
assert.equal(await post({ m: '', stars: 5 }), 400); assert.equal(await post({ m: 'The map is lovely', stars: 5, show: true, name: 'Ana', trip: 'Rome' }), 200);
r = await last(); assert.equal(r.kind, 'feedback'); assert.equal(r.stars, 0); assert.equal(r.show, null); assert.equal(r.trip, ''); assert.match(mails[0].subject, /^Amova feedback/);
// the email: stars, words escaped, permission stated
const e = reviewIn({ m: '<b>Hi</b>', stars: 3, trip: 'Rome', show: null, mail: '', v: 'b-1' });
assert.match(e.subject, /★★★☆☆ · Rome/); assert.match(e.html, /&lt;b&gt;Hi/); assert.match(e.text, /May be shown: No, private/);
console.log('Review card, server side: all checks passed');
