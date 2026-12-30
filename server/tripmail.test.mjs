// Checks the trip emails (each stop and back home) without the network: node server/tripmail.test.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readdirSync } from 'node:fs';
import worker from './worker.js';
import { tripRun, planTrip, moment, tmOn, TM, TRIP_MAIL_LIVE } from './triprun.js';
import { tripMail, TM_LANGS, PG, T } from './tripmail.js';
import { CITIES, cityFor } from './tripcities.js';

const H = 36e5, DAY = 864e5, kv = new Map(), meta = new Map(), sent = [], asked = []; let mailOk = true, writes = 0, zones = { '38.722': 'Europe/Lisbon', '41.387': 'Europe/Madrid', '49.283': 'America/Vancouver', '35.677': 'Asia/Tokyo', '-36.848': 'Pacific/Auckland' };
const AM = { get: async k => kv.get(k) ?? null, put: async (k, v, o) => { writes++; kv.set(k, v); meta.set(k, o?.metadata); }, delete: async k => { kv.delete(k); meta.delete(k); }, list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: meta.get(name) })), list_complete: true }) };
const env = { SESSION_KEY: 'k', RESEND_KEY: 'r', TRIP_MAIL: 'test', AMOVA: AM };
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('open-meteo.com')) { asked.push(u); const z = zones[/latitude=(-?[\d.]+)/.exec(u)[1]]; return z ? new Response(JSON.stringify({ timezone: z })) : new Response('{}', { status: 500 }); }
  if (u === 'https://api.resend.com/emails') { if (!mailOk) return new Response('{}', { status: 429 }); sent.push({ ...JSON.parse(o.body), key: o.headers['Idempotency-Key'] }); return new Response('{"id":"1"}'); } throw new Error('no network: ' + u); };
const auth = uid => { const exp = Math.floor(Date.now() / 1000) + 3600, sig = createHmac('sha256', 'k').update(encodeURIComponent(uid) + '.' + exp).digest('base64url'); return `Bearer ${encodeURIComponent(uid)}.${exp}.${sig}`; };
let ip = 0, waits = []; const ctx = { waitUntil: p => waits.push(p) };
const raw = async (method, path, uid, body, e = env) => { const r = await worker.fetch(new Request(path.startsWith('http') ? path : 'https://api.example' + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Origin: 'https://amovatravel.com', 'CF-Connecting-IP': '10.0.' + (ip >> 8) + '.' + (ip++ & 255), ...(uid ? { Authorization: auth(uid) } : {}) } }), e, ctx); await Promise.all(waits.splice(0)); return r; };
const call = async (...a) => { const r = await raw(...a); return [r.status, await r.json()]; };
const h = { sendMail: async (e, to, m, once) => { if (!mailOk) return false; sent.push({ to, ...m, key: once }); return true; }, hash: async t => createHmac('sha256', 'k').update(t).digest('base64url').slice(0, 32), origin: 'https://api.example' };
const day = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10), local = (t, z) => new Intl.DateTimeFormat('en-CA', { timeZone: z, dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' }).format(new Date(t));
const LIS = { id: 'c1', name: 'Lisbon', sub: 'Portugal', lat: 38.7223, lng: -9.1393, nights: 3 }, BCN = { id: 'c2', name: 'Barcelona', sub: 'Spain', lat: 41.3874, lng: 2.1686, nights: 2 }, YVR = { name: 'Vancouver', lat: 49.2827, lng: -123.1207 };
const trip = (o = {}) => ({ v: 2, settings: { startDate: day(10) }, cities: [LIS, BCN], legs: {}, places: [{ id: 'p0', name: 'My hotel', city: 'c1', type: 'base' }, { id: 'p1', name: 'Fado Museum', city: 'c1', type: 'museum', priority: 'nice' }, { id: 'p2', name: 'Alfama', city: 'c1', priority: 'must' }, { id: 'p3', name: 'LX Factory', city: 'c1', skip: true }, { id: 'p4', name: 'Time Out Market', city: 'c1' }, { id: 'p5', name: 'Jardim', city: 'c1', priority: 'nice' }, { id: 'p6', name: 'Sagrada Família', city: 'c2' }], ...o });
const row = (id, t) => ({ id, name: 'Trip', start: '', end: '', nights: 5, updated: 1, trip: t });
const put = async (uid, rows) => { const [s, j] = await call('PUT', '/me/trips', uid, { trips: rows, updated: Date.now() }); assert.equal(s, 200, JSON.stringify(j)); };
const user = (id, o = {}) => kv.set('user:' + id, JSON.stringify({ id, name: 'Sam Rivera', email: id.replace(':', '') + '@example.com', since: 1, ...o })), rec = uid => JSON.parse(kv.get('tm:' + uid) || 'null');
const runTo = async (from, to) => { const log = []; for (let t = from; t <= to; t += H) { const n = sent.length; await tripRun(env, h, t); if (sent.length > n) log.push([t, sent.at(-1)]); } return log; };
const yes = (uid, id, more = {}) => call('PUT', '/me/trip-mail', uid, { trip: id, go: true, lang: 'en', home: YVR, ...more });

// ---- off for everyone until the owner's yes: the app shows nothing, the hourly run sends nothing ----
assert.equal(TRIP_MAIL_LIVE, false, 'going live needs the owner\'s yes: change this check together with the switch');
{ const off = { ...env, TRIP_MAIL: undefined }; assert.equal(tmOn(off), false); assert.equal(tmOn({ ...env, TRIP_MAIL: 'off' }), false); assert.equal(tmOn({ ...env, RESEND_KEY: '' }), false); user('g:off'); const [s, j] = await call('PUT', '/me/trip-mail', 'g:off', { trip: 't', go: true }, off); assert.deepEqual([s, j], [200, { mail: false }]); assert.equal(rec('g:off'), null);
  kv.set('tm:g:off', JSON.stringify({ on: true, n: 1 })); meta.set('tm:g:off', { n: 1 }); assert.equal(await tripRun(off, h), 0); kv.delete('tm:g:off'); }
assert.equal((await call('GET', '/me/trip-mail'))[0], 401); assert.equal((await call('PUT', '/me/trip-mail', undefined, { on: true }))[0], 401);

// ---- times ----
assert.equal(local(moment('2027-03-28', 1080, 'Europe/Lisbon'), 'Europe/Lisbon'), '2027-03-28, 18:00');   // the day the clocks change
assert.equal(local(moment('2027-03-14', 600, 'America/Vancouver'), 'America/Vancouver'), '2027-03-14, 10:00'); assert.equal(local(moment('2027-01-05', 540, 'Pacific/Auckland'), 'Pacific/Auckland'), '2027-01-05, 09:00');
{ const R = { home: { name: 'Vancouver', at: [49.28, -123.12] }, homeTz: 'America/Vancouver', tz: { '38.7,-9.1': 'Europe/Lisbon', '41.4,2.2': 'Europe/Madrid' } }, S = { startDate: '2027-04-08' }, plan = o => planTrip(row('t', trip({ settings: S, ...o })), R), at = (x, z) => local(x.at, z);
  let p = plan(); assert.deepEqual(p.map(x => x.kind), ['first', 'later', 'home']); assert.equal(at(p[0], 'Europe/Lisbon'), '2027-04-08, 18:00'); assert.equal(at(p[1], 'Europe/Madrid'), '2027-04-11, 18:00'); assert.equal(at(p[2], 'America/Vancouver'), '2027-04-14, 10:00');
  const inb = o => at(plan({ inbound: { date: '2027-04-08', hub: 'LIS', ...o } })[0], 'Europe/Lisbon');
  assert.equal(inb({ arr: 13 * 60 + 30 }), '2027-04-08, 15:30'); assert.equal(inb({ arr: 300 }), '2027-04-08, 09:00'); assert.equal(inb({ arr: 22 * 60 }), '2027-04-09, 09:00'); assert.equal(inb({ arr: 1500 }), '2027-04-08, 18:00'); assert.equal(inb({ arr: null }), '2027-04-08, 18:00'); assert.equal(inb({ date: '2027-04-09', arr: 600 }), '2027-04-09, 12:00'); assert.equal(inb({ date: '2026-01-01', arr: 600 }), '2027-04-08, 12:00');
  assert.equal(at(plan({ legs: { c2: { booked: true, dep: '09:15', dur: 105 } } })[1], 'Europe/Madrid'), '2027-04-11, 13:00'); assert.equal(at(plan({ legs: { c2: { dep: '09:15', dur: 105 } } })[1], 'Europe/Madrid'), '2027-04-11, 18:00');   // a suggested train isn't a booked one
const out = (dep, arr) => at(plan({ outbound: { date: '2027-04-13', dep, arr } })[2], 'America/Vancouver');
  assert.equal(out(700, 800), '2027-04-14, 10:00'); assert.equal(out(1300, 400), '2027-04-14, 10:00'); assert.equal(out(1300, 540), '2027-04-14, 11:00'); assert.equal(out(1300, 1100), '2027-04-15, 10:00');   // not before they are home
  assert.deepEqual(plan({ cities: [LIS, BCN, { id: 'c3', name: 'Vancouver', lat: 49.28, lng: -123.1, nights: 1 }] }).map(x => [x.kind, x.n, x.nights]), [['first', 2, undefined], ['later', 2, undefined], ['home', undefined, 5]]);   // the plan ends at home
  assert.deepEqual(plan({ cities: [{ id: 'c0', name: 'Vancouver', lat: 49.28, lng: -123.1, nights: 1 }, LIS] }).map(x => x.kind), ['first', 'home']);
  assert.deepEqual(plan({ settings: {} }), []); assert.deepEqual(plan({ settings: { startDate: '2027-02-31x' } }), []); assert.deepEqual(plan({ cities: [] }), []); assert.deepEqual(planTrip({ id: 'x' }, R), []); assert.deepEqual(planTrip(undefined, R), []);
  const twice = plan({ cities: [LIS, BCN, { ...LIS, id: 'c9' }] }); assert.equal(new Set(twice.map(x => x.key)).size, 4);   // the same city twice in one trip: two stops
  assert.equal(plan({ cities: [{ ...LIS, id: 'again' }, BCN] })[0].key, p[0].key);   // removed and added again: the same stop
}

// ---- a whole trip, hour by hour ----
user('g:a', { founding: true }); await put('g:a', [row('t1', trip()), row('t2', trip({ settings: { startDate: day(40) } }))]); assert.equal(rec('g:a'), null); assert.equal(sent.length, 0);
{ const w = writes; await put('g:a', [row('t1', trip({ note: 1 })), row('t2', trip({ settings: { startDate: day(40) } }))]); assert.ok([...kv.keys()].every(k => !k.startsWith('tm'))); assert.ok(writes - w <= 3); }   // people who never said yes cost no extra writes
let [s, j] = await yes('g:a', 't1'); assert.deepEqual([s, j.on, j.trips], [200, true, { t1: true }]);
{ const T0 = Date.parse(day(9) + 'T00:30:00Z'), log = await runTo(T0, T0 + 9 * DAY); assert.equal(log.length, 3, 'one for each stop and one for home');
  assert.deepEqual(log.map(x => x[1].tag), ['trip-first', 'trip-later', 'trip-home']); assert.deepEqual(log.map((x, i) => local(x[0], ['Europe/Lisbon', 'Europe/Madrid', 'America/Vancouver'][i]).slice(0, 14)), [day(10) + ', 18', day(13) + ', 18', day(16) + ', 10']);
  const [a, b, c] = log.map(x => x[1]); assert.equal(a.to, 'ga@example.com'); assert.match(a.html, /first-lisbon\.jpg/); assert.match(b.html, /later-barcelona\.jpg/); assert.match(c.html, /home-vancouver\.jpg/); assert.match(c.html, /stamp-lisbon\.png/); assert.match(c.html, /stamp-barcelona\.png/);
  assert.ok(a.html.indexOf('Alfama') < a.html.indexOf('Fado Museum')); assert.ok(a.html.includes('Time Out Market') && !a.html.includes('Jardim') && !a.html.includes('LX Factory') && !a.html.includes('My hotel')); assert.ok(a.html.includes('https://amovatravel.com/?trip=t1'));
  for (const m of [a, b, c]) { assert.ok(!/undefined|NaN|\[object|null/.test(m.html + m.text + m.subject)); assert.ok(!/\$\d|\bfree\b|Hamid|credit card/i.test(m.html + m.text)); assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/api\.example\/trip-mail\/stop\?u=/); assert.ok(m.text.includes('/trip-mail/stop?')); }
  assert.equal(new Set(log.map(x => x[1].key)).size, 3); assert.equal((await runTo(T0 + 9 * DAY, T0 + 14 * DAY)).length, 0); assert.ok(asked.length <= 3, 'each time zone is asked once'); assert.ok(!sent.some(m => m.html?.includes('t2'))); }

// ---- the plan is read again before each send ----
user('g:b'); await put('g:b', [row('t1', trip())]); await yes('g:b', 't1'); { await tripRun(env, h, Date.now() + 2 * H); const n0 = rec('g:b').n; await put('g:b', [row('t1', trip({ settings: { startDate: day(12) } }))]); assert.equal(Math.round((rec('g:b').n - n0) / DAY), 2, 'a moved date moves the email'); }
await put('g:b', []); assert.equal((await runTo(Date.now() + 9 * DAY, Date.now() + 20 * DAY)).length, 0, 'a deleted trip sends nothing');
await put('g:b', [row('t1', trip({ cities: [BCN] }))]); { const l = await runTo(Date.now() + 9 * DAY, Date.now() + 16 * DAY); assert.deepEqual(l.map(x => x[1].tag), ['trip-first', 'trip-home']); }
user('g:late'); await put('g:late', [row('t1', trip({ settings: { startDate: day(-2) } }))]); await yes('g:late', 't1'); { const l = await runTo(Date.now(), Date.now() + 6 * DAY); assert.deepEqual(l.map(x => x[1].tag), ['trip-later', 'trip-home'], 'a stop that is already over gets nothing'); }
user('g:biz'); await yes('g:biz', 't1'); await call('PUT', '/me/trips?ws=biz', 'g:biz', { trips: [row('t1', trip())], updated: 1 }); assert.equal((await runTo(Date.now() + 9 * DAY, Date.now() + 17 * DAY)).length, 0, 'Business trips get none');

// ---- answers, language, home ----
[s, j] = await call('PUT', '/me/trip-mail', 'g:b', { trip: 't1', go: false }); assert.deepEqual(j.trips, { t1: false }); assert.equal(rec('g:b').n, 0);
[s, j] = await call('PUT', '/me/trip-mail', 'g:b', { on: false }); assert.equal(j.on, false); [s, j] = await call('GET', '/me/trip-mail', 'g:b'); assert.deepEqual([j.mail, j.on, j.home], [true, false, 'Vancouver']);
for (const bad of [{ trip: '../x', go: true }, { trip: 't1' }, { lang: 'xx' }, { home: { name: 'X', lat: 200, lng: 0 } }, { home: { name: '', lat: 1, lng: 1 } }, { tz: 'Not/AZone' }]) { const b4 = kv.get('tm:g:b'); await call('PUT', '/me/trip-mail', 'g:b', bad); assert.equal(kv.get('tm:g:b'), b4, JSON.stringify(bad)); }
user('g:nomail', { email: '' }); [s, j] = await yes('g:nomail', 't'); assert.deepEqual([s, j.why], [400, 'email']);
user('g:fa'); await put('g:fa', [row('t9', trip({ cities: [{ id: 'x1', name: 'Alesund visit evil.com', lat: 62.47, lng: 6.15, nights: 1 }] }))]); await yes('g:fa', 't9', { lang: 'fa', home: undefined, tz: 'America/Vancouver' });
{ const l = await runTo(Date.now() + 9 * DAY, Date.now() + 15 * DAY); assert.equal(l.length, 2); const m = l[0][1]; assert.match(m.html, /dir="rtl"/); assert.ok(m.html.includes('first-any.jpg') || m.html.includes('town-any.jpg')); assert.ok(!/evil\.com/.test(m.html + m.text + m.subject)); assert.ok(!/undefined|NaN/.test(l.map(x => x[1].html + x[1].text + x[1].subject).join())); assert.match(l[1][1].html, /home-any\.jpg/); }   // a city without its own picture, no home known

// ---- stopping ----
user('g:s'); await put('g:s', [row('t1', trip()), row('t2', trip({ settings: { startDate: day(20) } }))]); await yes('g:s', 't1'); await yes('g:s', 't2'); { const l = await runTo(Date.now() + 9 * DAY, Date.now() + 12 * DAY); assert.equal(l.length, 1); const links = [...l[0][1].text.matchAll(/https:\/\/api\.example\/trip-mail\/stop\S+/g)].map(x => x[0]); assert.equal(links.length, 2); const one = links.find(x => x.includes('trip=')), all = links.find(x => !x.includes('trip='));
  let r = await raw('GET', one); assert.equal(r.status, 200); assert.match(await r.text(), /<form method="post">/); assert.equal(rec('g:s').trips.t1.go, true, 'opening the link changes nothing');
  r = await raw('POST', one); assert.equal(r.status, 200); assert.deepEqual([rec('g:s').trips.t1.go, rec('g:s').trips.t2.go, rec('g:s').on], [false, true, true]);
  r = await raw('POST', all.replace(/t=[^&]+/, 't=nope')); assert.ok((await r.text()).includes(PG.en[9])); assert.equal(rec('g:s').on, true); r = await raw('POST', one.replace('trip=t1', 'trip=t2')); assert.equal(rec('g:s').trips.t2.go, true, 'a link stops only its own trip');
  r = await raw('POST', all, undefined, undefined, { ...env, TRIP_MAIL: 'off' }); assert.equal(rec('g:s').on, false, 'the stop links work even when the feature is off'); assert.equal((await runTo(Date.now() + 12 * DAY, Date.now() + 28 * DAY)).length, 0);
  { const R = rec('g:s'); R.on = true; R.trips.t2.go = true; R.n = 1; kv.set('tm:g:s', JSON.stringify(R)); meta.set('tm:g:s', { n: 1 }); assert.equal((await runTo(Date.now() + 19 * DAY, Date.now() + 22 * DAY)).length, 0, 'an old copy of the record never undoes a stop'); }
  assert.equal((await yes('g:s', 't2'))[1].on, true); assert.ok(!kv.has('tmx:g:s:all') && kv.has('tmx:g:s:t1')); assert.equal((await runTo(Date.now() + 19 * DAY, Date.now() + 21 * DAY)).length, 1, 'saying yes again starts them again'); }

// ---- limits and failures ----
kv.clear(); meta.clear(); sent.length = 0; const many = 70; for (let i = 0; i < many; i++) { user('g:m' + i); await put('g:m' + i, [row('t', trip({ cities: [LIS], settings: { startDate: day(10) } }))]); await yes('g:m' + i, 't'); }
{ const T0 = moment(day(10), 1080, 'Europe/Lisbon'); assert.equal(await tripRun(env, h, T0 + 1000), TM.run); for (let i = 1; i < 5; i++) await tripRun(env, h, T0 + i * H); assert.equal(sent.length, TM.day, 'never more than the day allows'); await tripRun(env, h, T0 + 7 * H); assert.equal(sent.length, TM.day + TM.run, 'the next day (UTC) goes on'); assert.equal(new Set(sent.map(m => String(m.to))).size, sent.length); 
  kv.set('mail:' + new Date(T0 + 8 * H).toISOString().slice(0, 7), '2400'); assert.equal(await tripRun(env, h, T0 + 8 * H), 0); kv.delete('mail:' + new Date(T0 + 8 * H).toISOString().slice(0, 7)); await runTo(T0 + 25 * H, T0 + 27 * H); assert.equal(sent.filter(m => m.tag === 'trip-first').length, TM.day + TM.run, 'more than 24 hours late: dropped'); }
kv.clear(); meta.clear(); sent.length = 0; user('g:r'); await put('g:r', [row('t', trip({ cities: [LIS] }))]); await yes('g:r', 't'); { const T0 = moment(day(10), 1080, 'Europe/Lisbon') + 1000; mailOk = false; assert.equal(await tripRun(env, h, T0), 0); mailOk = true; assert.equal(await tripRun(env, h, T0 + H), 1, 'a refused email is tried again'); const r = rec('g:r'); r.sent = {}; r.n = 1; kv.set('tm:g:r', JSON.stringify(r)); meta.set('tm:g:r', { n: 1 }); assert.equal(await tripRun(env, h, T0 + 2 * H), 0, 'never twice, even if the record is lost');
  const res = await call('DELETE', '/me', 'g:r', undefined, { ...env, RESEND_KEY: '' }); assert.equal(res[1].deleted, true); assert.ok(![...kv.keys()].some(k => /^tm[sx]?:/.test(k)), 'a deleted account leaves nothing'); }
await worker.scheduled({ scheduledTime: Date.now() }, env, ctx); await waits.splice(0)[1];   // the hourly run starts from the server's timer

// ---- words and pictures ----
const files = new Set(readdirSync(new URL('../mail/trip', import.meta.url)));
for (const k of Object.keys(CITIES)) { for (const p of ['first-', 'later-', 'home-']) assert.ok(files.has(p + k + '.jpg'), p + k); assert.ok(files.has('stamp-' + k + '.png'), k); assert.equal(cityFor(...CITIES[k].at), k); assert.equal(CITIES[k].n.length, 8); assert.equal(CITIES[k].s.length, 8); }
for (const f of ['home-any.jpg', 'town-any.jpg', 'stamp-any.jpg']) assert.ok(files.has(f), f);
for (const lang of TM_LANGS) { assert.equal(PG[lang].length, 13, lang); assert.deepEqual(Object.keys(T[lang]).sort(), Object.keys(T.en).sort(), lang);
  for (const [kind, o] of [['first', { i: 1, n: 1, picks: [], more: 0, from: '' }], ['first', { i: 1, n: 3, picks: ['A', 'B'], more: 2, from: 'Vancouver' }], ['later', { i: 2, n: 2, prev: 'Lisbon', from: 'Lisbon', picks: ['A'], more: 0 }], ['home', { stamps: [{ slug: 'lisbon', name: 'Lisbon' }, { slug: '', name: 'Alesund' }], nights: 1, from: 'Lisbon', city: '' }]])
    for (const slug of ['lisbon', '']) { const m = tripMail(kind, { lang, name: 'Sam', slug, city: 'Lisbon', dates: ['2027-04-08', '2027-04-11'], note: slug ? CITIES.lisbon.s[0] : '', stamps: [], nights: 5, link: 'https://amovatravel.com/?trip=1', offTrip: 'https://a/1', offAll: 'https://a/2', ...o }); assert.ok(m.subject.length > 5 && m.subject.length < 90, lang + kind + m.subject); assert.ok(!/undefined|NaN|\{\w*\}|\[object/.test(m.subject + m.html + m.text), lang + kind); assert.ok((lang === 'ru' || !/ — | – /.test(m.text)), lang + kind + ' has a dash'); assert.ok(m.html.length < 90000);
      for (const src of m.html.matchAll(/mail\/trip\/([\w-]+\.(?:jpg|png))/g)) assert.ok(files.has(src[1]), src[1]); } }
console.log('trip emails: all good'); process.exit(0);   // the timer's site check is still waiting for its time-outs
