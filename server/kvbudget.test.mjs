// Checks the KV write budget without the network: node server/kvbudget.test.mjs
// The free Workers plan allows 1,000 KV writes a day for everyone. Once they run out every put throws, and sign-in must still work;
// Ask Amova makes at most one write a message; map look-ups are kept in the edge cache, not KV.
import assert from 'node:assert/strict';
import worker from './worker.js';

const kv = new Map(); let puts = [], broken = false;
const env = { SESSION_KEY: 'k', ANTHROPIC_KEY: 'sk-test', RESEND_KEY: 're-test', AMOVA: { get: async (k, t) => kv.has(k) ? kv.get(k) : null,
  put: async (k, v) => { if (broken) throw new Error('KV put() limit exceeded for the day.'); if (!/^(use|err):/.test(k)) puts.push(k); kv.set(k, v); },   // the usage log (use:, err:) is flushed at most every 10 minutes and is not counted here
  delete: async k => { if (broken) throw new Error('KV delete() limit exceeded for the day.'); kv.delete(k); },
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
// the edge cache (caches.default), as Cloudflare gives it to the server
const edge = new Map();
globalThis.caches = { default: { match: async r => edge.has(r.url) ? new Response(edge.get(r.url)) : undefined, put: async (r, res) => { edge.set(r.url, await res.text()); }, delete: async r => edge.delete(r.url) } };
let overpass = 0, mails = [];
globalThis.fetch = async (url, init = {}) => { url = String(url);
  if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) return Response.json({ aud: '233536196878-843has094vmppelok2i589uvv33ub158.apps.googleusercontent.com' });
  if (url.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) return Response.json({ sub: init.headers.Authorization.slice(-3), email: 'traveler' + init.headers.Authorization.slice(-3) + '@example.com', name: 'Test Traveler' });
  if (url === 'https://api.anthropic.com/v1/messages') return Response.json({ content: [{ type: 'text', text: 'Here is your day.' }], stop_reason: 'end_turn' });
  if (url.includes('/api/interpreter')) { overpass++; return new Response('{"elements":[{"id":1}]}'); }
  if (url === 'https://api.resend.com/emails') { mails.push(JSON.parse(init.body).subject); return Response.json({ id: 'm' }); }
  return new Response('ok'); };
let waits = [];
const ctx = { waitUntil: p => waits.push(p) };
let ip = 0;
const call = async (path, { method = 'GET', body, sess, origin = 'https://amovatravel.com' } = {}) => {
  const r = await worker.fetch(new Request('https://api.amovatravel.com' + path, { method, ...(body != null ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
    headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.' + (++ip % 250), ...(sess ? { Authorization: 'Bearer ' + sess } : {}) } }), env, ctx);
  const text = await r.text(); while (waits.length) await Promise.all(waits.splice(0));
  let j = null; try { j = JSON.parse(text); } catch (e) {} return { status: r.status, body: j, text, cache: r.headers.get('X-Cache') };
};

// (a) sign-in still answers 200 with a working session when every KV write fails; the account record is written on a later visit, with the welcome email
broken = true;
let r = await call('/auth', { method: 'POST', body: { provider: 'google', token: 'tok-001' } });
assert.equal(r.status, 200, r.text); assert.ok(r.body.session); assert.equal(r.body.new, true);
const sess = r.body.session;
assert.equal(kv.has('user:google:001'), false); assert.deepEqual(mails, [], 'no welcome email before the account record exists');
assert.equal((await call('/me/pro', { sess })).status, 200, 'the session works while writes are out');
assert.equal((await call('/me/trip', { sess })).status, 200);
broken = false;
r = await call('/me/trip', { sess }); assert.equal(r.status, 200);
assert.equal(JSON.parse(kv.get('user:google:001')).email, 'traveler001@example.com', 'the record is written on the next visit');
assert.equal(mails.length, 1, 'welcome email once the record is written');
r = await call('/me/trip', { sess }); assert.equal(mails.length, 1, 'and only once');
// a later sign-in with writes out is fine too, and never sends a second welcome
broken = true; r = await call('/auth', { method: 'POST', body: { provider: 'google', token: 'tok-001' } }); assert.equal(r.status, 200); assert.equal(r.body.new, false); broken = false;

// (b) an Ask Amova message makes at most one KV write; the daily share still stops at 25
const ask = () => call('/ai', { method: 'POST', sess, body: { system: "You are Amova's travel planner", messages: [{ role: 'user', content: 'Plan my day in Porto' }], trip: { id: 'trip-porto' } } });
const perMsg = [];
for (let i = 0; i < 25; i++) { puts = []; r = await ask(); assert.equal(r.status, 200, r.text); perMsg.push(puts.length); assert.ok(puts.length <= 1, 'message ' + (i + 1) + ' wrote ' + puts.join(', ')); }
assert.deepEqual(perMsg.slice(0, 3), [1, 0, 0], 'the first message records the new trip; the next ones write nothing');
assert.ok(perMsg.reduce((a, b) => a + b, 0) <= 7, '25 messages, ' + perMsg.reduce((a, b) => a + b, 0) + ' writes');
assert.ok([...kv.keys()].some(k => k.startsWith('aiuse:')), 'the used-up daily share is saved, so it holds in every data centre');
assert.equal([...kv.keys()].some(k => k.startsWith('aiall:')), false, 'the whole service\'s day count stays in the edge cache');
r = await ask(); assert.equal(r.status, 429); assert.equal(r.body.limit, true);
// with writes out, a message still gets its answer (no server error)
edge.clear(); kv.forEach((v, k) => k.startsWith('aiuse:') && kv.delete(k));
const { forgetCounts } = await import('./edgecache.js'); forgetCounts();
broken = true; r = await call('/ai', { method: 'POST', sess, body: { system: "You are Amova's travel planner", messages: [{ role: 'user', content: 'Plan Lisbon' }], trip: { id: 'trip-lisbon' } } }); broken = false;
assert.equal(r.status, 200, r.text);

// (c) a repeated map look-up makes no KV write: kept in the edge cache
puts = []; const q = '[out:json];node["amenity"="cafe"](41.1,-8.62,41.16,-8.6);out;';
r = await call('/cache/overpass', { method: 'POST', body: q }); assert.equal(r.status, 200); assert.equal(r.cache, 'miss'); const asked = overpass;   // every mirror is asked at once
r = await call('/cache/overpass', { method: 'POST', body: q }); assert.equal(r.status, 200); assert.equal(r.cache, 'hit'); assert.equal(r.body.elements.length, 1);
assert.equal(overpass, asked, 'the second look-up is answered from the edge cache'); assert.deepEqual(puts, []);
// an answer kept in KV before this change is still served
{ const q2 = '[out:json];way(1);out;', h = await (async s => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); })(q2);
  kv.set('op:' + h, '{"elements":[]}'); r = await call('/cache/overpass', { method: 'POST', body: q2 }); assert.equal(r.cache, 'hit'); assert.equal(overpass, asked); }

// /me/dates: the same dates again write nothing
const dates = { on: true, dates: [{ k: 'a1', occ: 'birthday', who: 'partner', md: '05-14' }] };
puts = []; r = await call('/me/dates', { method: 'PUT', sess, body: dates }); assert.equal(r.status, 200); assert.deepEqual(puts, ['dates:google:001']);
puts = []; r = await call('/me/dates', { method: 'PUT', sess, body: dates }); assert.equal(r.body.same, true); assert.equal(puts.length, 0);

console.log('KV write budget: all checks passed');
