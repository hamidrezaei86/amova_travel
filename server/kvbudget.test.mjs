// Checks the KV write budget without the network: node server/kvbudget.test.mjs
// The free Workers plan allows 1,000 KV writes a day for everyone. Once they run out every put throws, and sign-in must still work;
// Ask Amova makes at most one account write a message (plus the service's day total every 20th message per server copy); the service-wide day
// stop holds across data centres; map look-ups are kept in the edge cache, not KV.
import assert from 'node:assert/strict';
import worker from './worker.js';

const kv = new Map(); let puts = [], broken = false;
const env = { SESSION_KEY: 'k', ANTHROPIC_KEY: 'sk-test', RESEND_KEY: 're-test', AMOVA: { get: async (k, t) => kv.has(k) ? kv.get(k) : null,
  put: async (k, v) => { if (broken) throw new Error('KV put() limit exceeded for the day.'); if (!/^(use|err):/.test(k)) puts.push(k); kv.set(k, v); },   // the usage log (use:, err:) is flushed at most every 10 minutes and is not counted here
  delete: async k => { if (broken) throw new Error('KV delete() limit exceeded for the day.'); kv.delete(k); },
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
// the edge cache (caches.default), as Cloudflare gives it to the server: one per data centre, and like Cloudflare's it keeps a response only
// as long as its Cache-Control max-age says (none: not kept)
const mkCache = () => { const m = new Map(); return { m,
  match: async r => { const e = m.get(r.url); if (!e || e.exp <= Date.now()) return undefined; return new Response(e.body); },
  put: async (r, res) => { const a = /max-age=(\d+)/.exec(res.headers.get('Cache-Control') || ''); if (!a || !(+a[1] > 0)) return; m.set(r.url, { body: await res.text(), exp: Date.now() + a[1] * 1000 }); },
  delete: async r => m.delete(r.url) }; };
const { forgetCounts, serverCopy } = await import('./edgecache.js');
// two data centres, each with its own edge cache and its own server copy (memory); KV is shared
const A = { cache: mkCache(), mem: null }, B = { cache: mkCache(), mem: null }; let DC = A;
const useDC = d => { if (d !== DC) { DC.mem = serverCopy(d.mem); DC = d; } };
globalThis.caches = { get default() { return DC.cache; } };
const hash = async s => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const today = () => new Date().toISOString().slice(0, 10);
const dayKey = async uid => 'aiuse:' + today() + ':' + await hash('u:' + uid);
const signIn = async n => { const r = await call('/auth', { method: 'POST', body: { provider: 'google', token: 'tok-' + n } }); assert.equal(r.status, 200, r.text); return r.body.session; };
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

// (a2) the waiting account record is written from the trip library too (what the app pulls on load)
{ const before = mails.length; broken = true; const s2 = await signIn('002'); broken = false;
  assert.equal(kv.has('user:google:002'), false);
  r = await call('/me/trips', { sess: s2 }); assert.equal(r.status, 200, r.text);
  assert.ok(kv.has('user:google:002'), 'written from GET /me/trips'); assert.equal(mails.length, before + 1, 'with its welcome email');
  assert.equal(JSON.parse(kv.get('user:google:002')).ref, undefined); }
// (a3) the invitation link a waiting account reports (/me/ref) is kept with the record and credited once the record is written
{ const code = (await call('/me/invite', { sess })).body.code; assert.match(code, /^[0-9a-f]{8}/);
  const w0 = JSON.parse(kv.get('wal:google:001') || '{"cents":0,"invited":0}');
  broken = true; const s3 = await signIn('003');
  r = await call('/me/ref', { method: 'POST', sess: s3, body: { code } }); assert.equal(r.status, 200, r.text); assert.equal(r.body.ok, true, r.text); assert.equal(r.body.waiting, true);
  r = await call('/me/ref', { method: 'POST', sess: s3, body: { code } }); assert.equal(r.body.already, true, 'sent twice: still one');
  broken = false; assert.equal(kv.has('ref:google:003'), false);
  r = await call('/me/trips', { sess: s3 }); assert.equal(r.status, 200);
  assert.ok(kv.has('user:google:003')); assert.equal(JSON.parse(kv.get('user:google:003')).ref, undefined, 'the account record itself carries no invitation');
  assert.equal(JSON.parse(kv.get('ref:google:003')).by, 'google:001', 'the invitation is recorded');
  const w1 = JSON.parse(kv.get('wal:google:001')); assert.equal(w1.invited, (w0.invited || 0) + 1); assert.equal(w1.cents, (w0.cents || 0) + 500, 'and the person who invited them is credited');
  assert.ok(kv.has('refdone:google:003'));
  r = await call('/me/trips', { sess: s3 }); assert.equal(JSON.parse(kv.get('wal:google:001')).cents, w1.cents, 'only once'); }
// (a4) deleting the account clears a record still waiting, so it is never written afterwards
{ broken = true; const s4 = await signIn('004'); broken = false;
  assert.ok([...DC.cache.m.keys()].some(k => k.includes('pendu/google%3A004')), 'waiting in the edge cache');
  r = await call('/me', { method: 'DELETE', sess: s4 }); assert.equal(r.status, 200, r.text);
  assert.equal([...DC.cache.m.keys()].some(k => k.includes('pendu/google%3A004')), false, 'gone from the edge cache');
  r = await call('/me/trips', { sess: s4 }); r = await call('/me/trip', { sess: s4 }); r = await call('/me/pro', { sess: s4 });
  assert.equal(kv.has('user:google:004'), false, 'never written after the delete'); }

// (b) an Ask Amova message makes at most one account write; the daily share still stops at 25
const askAs = (s, trip, text = 'Plan my day in Porto') => call('/ai', { method: 'POST', sess: s, body: { system: "You are Amova's travel planner", messages: [{ role: 'user', content: text }], trip: { id: trip } } });
const ask = () => askAs(sess, 'trip-porto');
const mine = () => puts.filter(k => !k.startsWith('tot:'));   // tot: the service's day total, added every 20th message of a server copy
const perMsg = []; let tots = 0;
for (let i = 0; i < 25; i++) { puts = []; r = await ask(); assert.equal(r.status, 200, r.text); perMsg.push(mine().length); tots += puts.length - mine().length; assert.ok(mine().length <= 1, 'message ' + (i + 1) + ' wrote ' + puts.join(', ')); }
assert.deepEqual(perMsg.slice(0, 3), [1, 0, 0], 'the first message records the new trip; the next ones write nothing');
assert.ok(perMsg.reduce((a, b) => a + b, 0) <= 7, '25 messages, ' + perMsg.reduce((a, b) => a + b, 0) + ' writes');
assert.equal(tots, 1, 'the service total is written once in 20 messages'); assert.equal(kv.get('tot:aiall:' + today()), '20');
assert.equal(kv.get(await dayKey('google:001')), '25', 'the used-up daily share is saved, so it holds in every data centre');
assert.equal([...kv.keys()].some(k => k.startsWith('aiall:')), false, 'no per-message KV count for the whole service');
r = await ask(); assert.equal(r.status, 429); assert.equal(r.body.limit, true);
// a dropped edge entry and a new server copy (eviction) don't give a capped account its share again
DC.cache.m.clear(); forgetCounts(); r = await ask(); assert.equal(r.status, 429, 'still capped after the cache and memory are cleared'); assert.equal(r.body.limit, true);
// and part-way through the day, eviction loses at most 9 messages (the day count is saved every 10th)
{ const s5 = await signIn('005'); for (let i = 0; i < 13; i++) assert.equal((await askAs(s5, 'trip-rome')).status, 200);
  assert.equal(kv.get(await dayKey('google:005')), '10');
  DC.cache.m.clear(); forgetCounts(); let more = 0; while ((await askAs(s5, 'trip-rome')).status === 200) more++;
  assert.equal(13 + more, 28, 'served ' + (13 + more) + ': at most 25 + 9'); }
// (b2) new trip names can't get round the daily share in another data centre: the message that uses it up is saved, even a new trip's first
{ const s6 = await signIn('006'); for (let i = 0; i < 24; i++) assert.equal((await askAs(s6, 'trip-a')).status, 200);
  puts = []; r = await askAs(s6, 'trip-b'); assert.equal(r.status, 200); assert.ok(puts.includes(await dayKey('google:006')), 'the 25th, a new trip\'s first message, saves the day count: ' + puts.join(', '));
  assert.ok(mine().length <= 2, 'at most two writes then (the new trip and the day count)');
  assert.equal(kv.get(await dayKey('google:006')), '25');
  useDC(B); r = await askAs(s6, 'trip-c'); assert.equal(r.status, 429, 'the 26th, another new trip in another data centre, is refused'); assert.equal(r.body.limit, true);
  r = await askAs(s6, 'trip-d'); assert.equal(r.status, 429); useDC(A); }
// with writes out, a message still gets its answer (no server error)
DC.cache.m.clear(); kv.forEach((v, k) => k.startsWith('aiuse:') && kv.delete(k)); forgetCounts();
broken = true; r = await askAs(sess, 'trip-lisbon', 'Plan Lisbon'); broken = false;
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

// (d) the service's day stop (300) holds across data centres, within a small overshoot: each server copy adds its messages to a KV total
// every 20th message, and the check takes the larger of its edge count and that total plus its own messages not yet added
{ for (const k of [...kv.keys()]) if (/^(tot|aiuse|aitrip|aitrips):/.test(k)) kv.delete(k);
  for (const d of [A, B]) { useDC(d); d.cache.m.clear(); forgetCounts(); } useDC(A);
  const users = []; for (let i = 0; i < 26; i++) users.push(await signIn(String(100 + i)));
  let served = 0, stops = 0;
  for (let round = 0; round < 60; round++) { let got = 0;
    for (let i = 0; i < users.length; i++) { useDC((round + i) % 2 ? B : A); const x = await askAs(users[i], 'trip-u' + i);
      if (x.status === 200) { served++; got++; } else if (/resting/.test(x.body?.error || '')) stops++; }
    if (!got) break; }
  useDC(A);
  assert.ok(stops > 0, 'the day stop was reached');
  assert.ok(served >= 300 && served <= 300 + 2 * 19, 'served ' + served + ' messages in two data centres for a stop of 300');
  console.log('two data centres: ' + served + ' messages served for a day stop of 300');
  // both data centres keep refusing, and the KV total alone (what a server copy starting fresh elsewhere sees) is within 19 a copy of the stop
  const s7 = await signIn('199'); for (const d of [A, B]) { useDC(d); const x = await askAs(s7, 'trip-late'); assert.equal(x.status, 429); assert.match(x.body.error, /resting/); }
  useDC(A); const tot = +kv.get('tot:aiall:' + today()); assert.ok(tot >= 300 - 2 * 19 && tot <= served, 'KV total ' + tot); }

console.log('KV write budget: all checks passed');
