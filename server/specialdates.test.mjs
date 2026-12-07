// Checks the special-date trip ideas (90 and 30 days before) without the network: node server/specialdates.test.mjs
import assert from 'node:assert/strict';
import { specialDates } from './worker.js';

const DAY = 864e5, NOW = Date.UTC(2026, 11, 10, 17, 41), kv = new Map(), sent = [];
const env = { RESEND_KEY: 're_test', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); },
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).sort().map(name => ({ name })), list_complete: true }) } };
globalThis.fetch = async (url, init = {}) => { if (String(url).startsWith('https://api.resend.com')) { sent.push({ ...JSON.parse(init.body), key: init.headers['Idempotency-Key'] }); return new Response('{}'); } return new Response('ok'); };
const md = days => new Date(NOW + days * DAY).toISOString().slice(5, 10);

kv.set('user:google:1', JSON.stringify({ name: 'Sam Rivers', email: 'sam@example.com' }));
kv.set('dates:google:1', JSON.stringify({ on: true, dates: [
  { k: 'p1', occ: 'anniversary', who: 'partner', md: md(90) },   // exactly 3 months: email
  { k: 'c1', occ: 'birthday', who: 'child', md: md(30) },        // exactly 1 month: email
  { k: 'd1', occ: 'petday', who: 'pet', md: md(60) } ] }));      // in between: nothing
kv.set('user:google:2', JSON.stringify({ name: 'Ana', email: 'ana@example.com' }));
kv.set('dates:google:2', JSON.stringify({ on: false, dates: [{ k: 'me', occ: 'mybirthday', who: 'me', md: md(30) }] }));   // ideas turned off: nothing

assert.equal(await specialDates(env, NOW), 2);
assert.deepEqual(sent.map(m => m.subject).sort(), ['One month until a birthday: trip ideas', 'Three months until your anniversary: trip ideas']);
assert.ok(sent.every(m => m.to[0] === 'sam@example.com'));
// the same day again, and a day later (catch-up window), send nothing more
assert.equal(await specialDates(env, NOW), 0); assert.equal(await specialDates(env, NOW + DAY), 0); assert.equal(sent.length, 2);
console.log('special dates ok');
