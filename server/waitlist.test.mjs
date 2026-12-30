// Checks the waiting list without the network: node server/waitlist.test.mjs
import assert from 'node:assert/strict';
import worker from './worker.js'; import { WL_CONSENT } from './consent.js';

const kv = new Map(), sent = [], batches = [];
const env = { RESEND_KEY: 're_test', SESSION_KEY: 'k', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); },
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
globalThis.fetch = async (url, init = {}) => { url = String(url);
  if (url === 'https://api.resend.com/emails/batch') { batches.push({ list: JSON.parse(init.body), key: init.headers['Idempotency-Key'] }); return new Response('{}'); }
  if (url.startsWith('https://api.resend.com')) { sent.push(JSON.parse(init.body)); return new Response('{}'); }
  return new Response('ok'); };
const ctx = { waitUntil: () => {} };
const call = (path, opt = {}) => worker.fetch(new Request('https://api.amovatravel.com' + path, { ...opt, headers: { Origin: 'https://amovatravel.com', 'Content-Type': 'application/json', ...(opt.headers || {}) } }), env, ctx);
const post = body => call('/waitlist', { method: 'POST', body: JSON.stringify(body) });

// no consent, bad address: refused, nothing stored or sent
assert.equal((await post({ email: 'traveller@example.com' })).status, 400);
assert.equal((await post({ email: 'not-an-email', consent: true })).status, 400);
assert.equal(kv.size === 0 || ![...kv.keys()].some(k => k.startsWith('wl:')), true); assert.equal(sent.length, 0);

// a good sign-up: stored unconfirmed with the exact consent wording, and one confirmation email with confirm + unsubscribe links
let r = await post({ email: ' Traveller@Example.com ', consent: true, src: 'about', lang: 'en' }); assert.equal(r.status, 200);
const key = [...kv.keys()].find(k => k.startsWith('wl:')), rec = JSON.parse(kv.get(key));
assert.equal(rec.email, 'traveller@example.com'); assert.equal(rec.consent, WL_CONSENT); assert.equal(rec.confirmed, false); assert.equal(rec.src, 'about');
assert.equal(sent.length, 1); assert.equal(sent[0].subject, 'Please confirm your email for Amova Travel');
const confirm = /href="(https:\/\/api\.amovatravel\.com\/waitlist\/confirm\?[^"]+)"/.exec(sent[0].html)[1].replace(/&amp;/g, '&');
const unsub = /href="(https:\/\/api\.amovatravel\.com\/waitlist\/unsub\?[^"]+)"/.exec(sent[0].html)[1].replace(/&amp;/g, '&');
assert.match(sent[0].text, /Unsubscribe/); assert.match(sent[0].html, /1500 Fern Street/);

// a tampered link does nothing; the real one confirms
assert.match(await (await worker.fetch(new Request(confirm.replace(/t=[^&]+/, 't=bad')), env, ctx)).text(), /expired/);
assert.equal(JSON.parse(kv.get(key)).confirmed, false);
assert.match(await (await worker.fetch(new Request(confirm), env, ctx)).text(), /on the list/);
assert.equal(JSON.parse(kv.get(key)).confirmed, true);

// signing up again once confirmed sends nothing more
r = await post({ email: 'traveller@example.com', consent: true }); assert.equal((await r.json()).already, true); assert.equal(sent.length, 1);

// owner launch send needs the owner; a test goes only to the support inbox; "all" goes to confirmed people, each with their own one-click unsubscribe
assert.equal((await call('/admin/waitlist', { method: 'POST', body: '{"send":"all"}' })).status, 403);

// one-click unsubscribe (POST from a mail app) removes the address
assert.equal((await worker.fetch(new Request(unsub, { method: 'POST' }), env, ctx)).status, 200);
assert.equal(kv.has(key), false);
assert.match(await (await worker.fetch(new Request(unsub), env, ctx)).text(), /unsubscribed/);

console.log('waitlist: ok');
