// Checks the daily Trip Pass ending email without the network: node server/passending.test.mjs
import assert from 'node:assert/strict';
import worker, { passEnding } from './worker.js';

const DAY = 864e5, NOW = Date.UTC(2026, 11, 10, 17, 41), kv = new Map(), sent = [];
const env = { RESEND_KEY: 're_test', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); },
  list: async ({ prefix, cursor }) => { const all = [...kv.keys()].filter(k => k.startsWith(prefix)).sort(), at = +(cursor || 0), keys = all.slice(at, at + 2).map(name => ({ name }));   // pages of 2, to check paging
    return at + 2 < all.length ? { keys, list_complete: false, cursor: String(at + 2) } : { keys, list_complete: true }; } } };
globalThis.fetch = async (url, init = {}) => { url = String(url);
  if (url.startsWith('https://api.resend.com')) { sent.push({ ...JSON.parse(init.body), key: init.headers['Idempotency-Key'] }); return new Response('{}'); }
  return new Response('ok'); };   // the hourly site watch
const user = (uid, name, email) => kv.set('user:' + uid, JSON.stringify({ name, email }));
const pro = (uid, r) => kv.set('pro:' + uid, JSON.stringify(r));

user('google:1', 'Sam Rivers', 'sam@example.com'); pro('google:1', { plan: 'pass', until: NOW + 2.5 * DAY });       // ends in 2.5 days: email
user('google:2', 'Ana', 'ana@example.com'); pro('google:2', { plan: 'pass', until: NOW + 10 * DAY });               // too early
user('google:3', 'Lee', 'lee@example.com'); pro('google:3', { plan: 'year', until: NOW + 2 * DAY });                // yearly Pro: no
user('google:4', 'Kim', 'kim@example.com'); pro('google:4', { plan: 'pass', until: NOW + 2 * DAY, refunded: true }); // refunded: no
user('google:5', 'Max', 'max@example.com'); pro('google:5', { plan: 'pass', until: NOW - DAY });                    // already over: no
pro('google:6', { plan: 'pass', until: NOW + 2 * DAY });                                                             // no email address: skipped quietly
user('microsoft:7', 'Jo', 'jo@example.com'); pro('microsoft:7', { plan: 'pass', until: NOW + 3 * DAY });           // exactly 3 days: email

assert.equal(await passEnding(env, NOW), 2);
assert.deepEqual(sent.map(m => m.to[0]).sort(), ['jo@example.com', 'sam@example.com']);
const sam = sent.find(m => m.to[0] === 'sam@example.com');
assert.equal(sam.subject, 'Your Trip Pass ends soon'); assert.match(sam.html, /Hello Sam,/); assert.match(sam.html, /December 12, 2026|12 December 2026|Dec(ember)? 1[23]/);
assert.equal(sam.key, 'pass-ending:google:1:' + (NOW + 2.5 * DAY)); assert.deepEqual(sam.tags, [{ name: 'type', value: 'trip-pass-ending' }]);

// a second run the same day, and the next day, send nothing more
assert.equal(await passEnding(env, NOW), 0); assert.equal(await passEnding(env, NOW + DAY), 0); assert.equal(sent.length, 2);

// the pass is extended (a second pass bought): its new end date gets its own email when it comes close
pro('google:1', { plan: 'pass', until: NOW + 32.5 * DAY }); assert.equal(await passEnding(env, NOW + DAY), 0);
assert.equal(await passEnding(env, NOW + 30 * DAY), 1); assert.equal(sent.at(-1).to[0], 'sam@example.com');

// a failed send is retried on the next run
const n = sent.length; pro('google:2', { plan: 'pass', until: NOW + 12 * DAY }); const ok = globalThis.fetch;
globalThis.fetch = async () => new Response('down', { status: 500 }); assert.equal(await passEnding(env, NOW + 10 * DAY), 0);
globalThis.fetch = ok; assert.equal(await passEnding(env, NOW + 10 * DAY), 1); assert.equal(sent.length, n + 1);

// the cron runs it only in the 17:00 UTC hour
const run = async t => { const w = []; await worker.scheduled({ scheduledTime: t }, env, { waitUntil: p => w.push(p) }); await Promise.all(w); };
pro('google:8', { plan: 'pass', until: NOW + 22 * DAY }); user('google:8', 'Bo', 'bo@example.com');
const m = sent.length; await run(NOW + 20 * DAY - 3 * 36e5); assert.equal(sent.length, m);   // 14:41 UTC: nothing
await run(NOW + 20 * DAY); assert.equal(sent.at(-1).to[0], 'bo@example.com');               // 17:41 UTC: sent
console.log('Trip Pass ending: all checks passed');
