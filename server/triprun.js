// Trip emails: when they go, to whom, and how they stop. Words and look: tripmail.js. Cities and stories: tripcities.js.
//
// How somebody gets them: signed in, they say "Yes, I'm going" for one trip (the app asks once per trip, because every new trip gets a start date by itself,
// so dates alone don't show a trip is real). No answer means no emails. Only the account that said yes gets them.
// How "arrived" is known: from the plan's dates, never from the phone's location. The plan is read again just before each send, so a moved date moves the
// email, and a removed city or a deleted trip sends nothing.
//   first and later stops: 2 hours after the arrival time in the plan, in that city's time, between 9 AM and 8 PM; with no time in the plan, 6 PM on the day
//   welcome home: 10 AM home time, the morning after the last day (later if the trip home lands later)
//   at most one email in 12 hours and 8 a trip; one that can't go within 24 hours of its time is dropped; Business trips and trips without dates get none
// Limits: 30 a day for everyone and 8 an hour. Resend's free plan is 100 a day and 3,000 a month, shared with sign-up emails and invitations.
//
// Storage (KV): tm:<uid>   = { on: true | false | (nothing yet), lang, home: { name, at }, homeTz, tz: { place: zone }, trips: { id: { go, at } }, sent: { id|place: when } }
//                            with metadata { n } = when the next email is due, so the hourly run reads only the accounts that are due
//               tmx:<uid>:<trip or all> = said no. Checked just before each send, on its own key, so a copy of the record that is a minute old can never undo a stop
//               tms:<uid>:<trip>:<place> = sent, never again (kept 400 days)      tmd:<day> = sent by everyone that day
import { tripMail, TM_LANGS, PG } from './tripmail.js';
import { CITIES, ORDER, cityFor, km } from './tripcities.js';
import { esc, SITE } from './emails.js';

export const TRIP_MAIL_LIVE = false;   // the whole feature: false = the app shows nothing and the hourly run sends nothing. Turned on only on the owner's yes.
export const tmOn = env => (TRIP_MAIL_LIVE || env.TRIP_MAIL === 'test') && env.TRIP_MAIL !== 'off' && !!env.RESEND_KEY;   // TRIP_MAIL=off in the Cloudflare dashboard stops it at once
export const TM = { day: 30, run: 8, trip: 8, monthMail: 2400 };
const H = 36e5, DAY = 864e5, LATE = DAY, GAP = 12 * H;
const J = (t, d) => { try { return JSON.parse(t || 'null') ?? d; } catch (e) { return d; } };
const okDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(d + 'T00:00:00Z')), addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const okMin = m => Number.isFinite(m) && m >= 0 && m < 1440, num = v => v === null || v === '' || v === undefined ? NaN : +v;

// a clock time in a city → a moment. Without a known time zone the longitude gives a close one (at most about two hours off).
export function moment(day, min, tz, lng = 0) {
  const base = Date.parse(day + 'T00:00:00Z') + min * 6e4; if (!tz) return base - Math.round(lng / 15) * H;
  const off = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - t; };
  try { const a = base - off(base); return base - off(a); } catch (e) { return base - Math.round(lng / 15) * H; } }
export const okTz = z => { try { return typeof z === 'string' && z.length < 60 && !!new Intl.DateTimeFormat('en', { timeZone: z }) && z; } catch (e) { return ''; } };

// every email one trip should send: [{ key, kind, at, ... }] in order. rec: the account's record; row: the trip as the app saved it.
export function planTrip(row, rec) {
  const t = row?.trip, st = t?.settings || {}, cs = (Array.isArray(t?.cities) ? t.cities : []).filter(c => c && c.name).slice(0, 40); if (!cs.length || !okDay(st.startDate)) return [];
  const home = rec.home?.at ? rec.home : null, out = [], seen = {}; let d = st.startDate;
  const stops = cs.map((c, i) => { const n = Math.max(1, Math.min(60, Math.round(+c.nights) || 1)), from = d; d = addDay(d, n); const at = [num(c.lat), num(c.lng)], place = at.every(Number.isFinite) ? at.map(v => v.toFixed(1)).join(',') : String(c.name).toLowerCase().slice(0, 40); seen[place] = (seen[place] || 0) + 1; return { c, at, place, key: place + '#' + seen[place], from, to: d, i, n }; });
  let end = d, endMin = NaN; const last = stops[stops.length - 1], ob = t.outbound || {}, ib = t.inbound || {};
  if (stops.length > 1 && home && last.at.every(Number.isFinite) && km(home.at, last.at) < 40) { stops.pop(); end = last.from; }   // the plan's last stop is home itself: no "you made it to" for it
  else if (okDay(ob.date) && ob.date >= last.from && ob.date <= addDay(end, 3)) end = ob.date;
  if (home && stops.length && stops[0].at.every(Number.isFinite) && km(home.at, stops[0].at) < 15 && stops.length > 1) stops.shift();   // the trip starts with nights at home
  const total = stops.length, nights = stops.reduce((s, x) => s + x.n, 0), tz = s => rec.tz?.[s.place] || okTz(s.c.tz);
  stops.forEach((s, i) => { let day = s.from, min = NaN;
    if (i === 0 && s.i === 0) { if (okDay(ib.date) && Math.abs(Date.parse(ib.date) - Date.parse(day)) <= 2 * DAY) day = ib.date; if (ib.hub || ib.no) min = num(ib.arr); }
    else { const L = t.legs?.[s.c.id]; if (L && (L.booked || L.typed) && L.dur) { const m = /^(\d{1,2}):(\d{2})$/.exec(L.dep || ''); if (m) min = +m[1] * 60 + +m[2] + +L.dur; } }
    if (okMin(min)) { min += 120; if (min > 1200) { day = addDay(day, 1); min = 540; } min = Math.max(540, min); } else min = 1080;
    out.push({ key: s.key, kind: i ? 'later' : 'first', at: moment(day, min, tz(s), s.at[1] || 0), s, prev: i ? stops[i - 1] : null, i: i + 1, n: total, need: !tz(s) }); });
  if (total) { let day = addDay(end, 1), min = 600; const a = num(ob.arr), b = num(ob.dep); if (okMin(a) && okMin(b) && a < b && a + 120 > 600) { min = a + 120; if (min > 1200) { day = addDay(day, 1); min = 600; } }   // the way home lands the next day: not before it
    out.push({ key: 'home', kind: 'home', at: moment(day, min, rec.homeTz, home?.at?.[1] || last.at[1] || 0), s: { at: home?.at || last.at }, stops, nights, first: stops[0].from, end, need: !rec.homeTz && !!home }); }
  return out.sort((a, b) => a.at - b.at); }

// what is still to send across all trips this account said yes to, soonest first
export function due(rec, rows, now) {
  if (rec.on !== true) return []; const all = [];
  for (const [id, y] of Object.entries(rec.trips || {})) { if (!y?.go) continue; const row = rows.find(r => r?.id === id); if (!row) continue;
    const items = planTrip(row, rec), home = items.filter(x => x.kind === 'home'), sent = Object.keys(rec.sent || {}).filter(k => k.startsWith(id + '|')).length;
    const keep = new Set([...items.filter(x => x.kind !== 'home').slice(0, TM.trip - 1), ...home]); if (sent >= TM.trip) continue;
    for (const x of items) if (keep.has(x) && !rec.sent?.[id + '|' + x.key] && x.at > now - LATE) all.push({ ...x, id, row }); }
  return all.sort((a, b) => a.at - b.at); }
const lastSent = rec => Math.max(0, ...Object.values(rec.sent || {}));
const nextAt = (rec, rows, now) => { const x = due(rec, rows, now)[0]; if (!x) return 0; return Math.max(x.at - (x.need ? 3 * H : 0), lastSent(rec) ? lastSent(rec) + GAP : 0); };   // zone not known yet: look 3 hours early, then it is

const rowsOf = async (env, uid) => { const L = J(await env.AMOVA.get('trips:' + uid), {}).trips; return Array.isArray(L) ? L : []; };
async function save(env, uid, rec, rows, now = Date.now(), again = false) {   // again: look once more in an hour (a trip saved seconds ago may not be readable yet)
  for (const k in rec.sent || {}) if (now - rec.sent[k] > 120 * DAY) delete rec.sent[k];
  const ids = Object.keys(rec.trips || {}); if (ids.length > 60) ids.sort((a, b) => (rec.trips[a].at || 0) - (rec.trips[b].at || 0)).slice(0, ids.length - 60).forEach(k => delete rec.trips[k]);
  let n = nextAt(rec, rows, now); if (again && rec.on === true) n = Math.min(n || Infinity, now + H); rec.n = n; await env.AMOVA.put('tm:' + uid, JSON.stringify(rec), { metadata: { n } }); return rec; }
// a saved trip changed: move this account's next email if its time moved (one read for people without trip emails, a write only when the time really changed)
export async function tripsSaved(env, uid, rows) { if (!tmOn(env)) return; const rec = J(await env.AMOVA.get('tm:' + uid)); if (!rec || rec.on !== true) return; if (nextAt(rec, rows, Date.now()) !== (rec.n || 0)) await save(env, uid, rec, rows); }

const text = (v, n) => String(v ?? '').normalize('NFKC').replace(/[\u0000-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2060-\u2069\uFEFF<>]/g, ' ').replace(/:\/\//g, ' ').replace(/\.(?=[\p{L}\p{N}]{2,})/gu, '. ').replace(/\s+/g, ' ').trim().slice(0, n);   // a name with a web address in it (a trip somebody shared) doesn't become a link in the email
const words = (slug, field, lang) => CITIES[slug]?.[field][Math.max(0, ORDER.indexOf(lang))];
// the email's content from the trip as it is now
export function content(x, rec, user) {
  const lang = TM_LANGS.includes(rec.lang) ? rec.lang : 'en', slugOf = s => cityFor(s.at[0], s.at[1]), nameOf = s => words(slugOf(s), 'n', lang) || text(s.c.name, 60);
  const hs = rec.home?.at ? cityFor(...rec.home.at) : '', homeName = words(hs, 'n', lang) || text(rec.home?.name, 60), base = { lang, name: text(user.name, 80), founding: !!user.founding };
  if (x.kind === 'home') return { ...base, slug: hs, city: homeName, from: nameOf(x.stops[x.stops.length - 1]), nights: x.nights, dates: [x.first, x.end], stamps: x.stops.slice(0, 8).map(s => ({ slug: slugOf(s), name: nameOf(s) })), count: x.stops.length };
  const slug = slugOf(x.s), P = (x.row.trip.places || []).filter(p => p && p.name && p.city === x.s.c.id && p.type !== 'base' && !p.skip && !p.temp && !p.dismissed).sort((a, b) => (a.priority === 'nice') - (b.priority === 'nice'));   // must-sees first
  return { ...base, slug, city: nameOf(x.s), prev: x.prev ? nameOf(x.prev) : '', from: x.prev ? nameOf(x.prev) : homeName, i: x.i, n: x.n, dates: [x.s.from, x.s.to], note: words(slug, 's', lang), credit: CITIES[slug]?.ph || '', picks: P.slice(0, 3).map(p => text(p.name, 80)), more: Math.max(0, P.length - 3) }; }

async function zone(env, s) {   // a place's time zone, from the weather service the app already uses
  try { const key = env.OPEN_METEO_KEY, r = await fetch(`https://${key ? 'customer-api' : 'api'}.open-meteo.com/v1/forecast?latitude=${s.at[0].toFixed(3)}&longitude=${s.at[1].toFixed(3)}&timezone=auto&forecast_days=1&daily=weather_code${key ? '&apikey=' + encodeURIComponent(key) : ''}`, { signal: AbortSignal.timeout(8000) }); return r.ok ? okTz((await r.json()).timezone) : ''; } catch (e) { return ''; } }

// ---- the hourly run. h = { sendMail, hash(text), origin } ----
export async function tripRun(env, h, now = Date.now()) {
  if (!tmOn(env)) return 0; const kv = env.AMOVA, list = []; let cursor;
  do { const p = await kv.list({ prefix: 'tm:', limit: 1000, cursor }); for (const k of p.keys) if (k.metadata?.n && k.metadata.n <= now) list.push([k.metadata.n, k.name.slice(3)]); cursor = p.list_complete ? undefined : p.cursor; } while (cursor);
  if (!list.length) return 0; list.sort((a, b) => a[0] - b[0]);
  const D = 'tmd:' + new Date(now).toISOString().slice(0, 10); let used = +(await kv.get(D) || 0), sent = 0; const month = +(await kv.get('mail:' + new Date(now).toISOString().slice(0, 7)) || 0);
  for (const [, uid] of list.slice(0, TM.run * 2)) { if (sent >= TM.run || used >= TM.day || month + sent >= TM.monthMail) break;
    try { if (await one(env, h, uid, now)) { sent++; used++; await kv.put(D, String(used), { expirationTtl: 3 * 86400 }); } } catch (e) { console.error('trip email: ' + e.message); } }
  return sent; }
async function one(env, h, uid, now) {
  const kv = env.AMOVA, rec = J(await kv.get('tm:' + uid)); if (!rec) return false; const user = J(await kv.get('user:' + uid)); if (!user?.email) { await kv.delete('tm:' + uid); return false; }   // the account is gone
  const rows = await rowsOf(env, uid); rec.tz = rec.tz || {};
  let x = due(rec, rows, now)[0]; if (x?.need) { const z = await zone(env, x.s); if (z) { if (x.kind === 'home') rec.homeTz = z; else rec.tz[x.s.place] = z; x = due(rec, rows, now)[0]; } }
  if (!x || x.at > now || now - lastSent(rec) < GAP) { await save(env, uid, rec, rows, now); return false; }
  const mark = `tms:${uid}:${x.id}:${x.key}`; rec.sent = rec.sent || {};
  if (await kv.get(`tmx:${uid}:all`) || await kv.get(`tmx:${uid}:${x.id}`)) { if (await kv.get(`tmx:${uid}:all`)) rec.on = false; else rec.trips[x.id] = { ...rec.trips[x.id], go: false }; await save(env, uid, rec, rows, now); return false; }
  if (await kv.get(mark)) { rec.sent[x.id + '|' + x.key] = rec.sent[x.id + '|' + x.key] || now - GAP; await save(env, uid, rec, rows, now); return false; }
  const m = tripMail(x.kind, { ...content(x, rec, user), link: `${SITE}/?trip=${encodeURIComponent(x.id)}`, offTrip: await offLink(h, uid, x.id, rec.lang), offAll: await offLink(h, uid, '', rec.lang) });
  const ok = await h.sendMail(env, user.email, m, 'trip:' + (await h.hash('tm.once.' + mark)));   // the same key on a second try, so Resend itself never sends it twice
  if (ok !== true) return false;   // refused, or no answer: the next hours try again until it is 24 hours late (Resend keeps the key 24 hours, so one that did go is not sent twice)
  await kv.put(mark, String(now), { expirationTtl: 400 * 86400 }); rec.sent[x.id + '|' + x.key] = now; await save(env, uid, rec, rows, now); return true; }

// ---- the app's side: GET /me/trip-mail (what is on), PUT { on?, trip?, go?, lang, home, tz } ----
export async function tripMailApi(req, env, uid) {
  if (!tmOn(env)) return { status: 200, body: { mail: false } }; const kv = env.AMOVA, rec = J(await kv.get('tm:' + uid)) || {};   // home = { name, lat, lng } from the traveler's saved home airport, or the airport the trip starts from
  const out = () => ({ mail: true, on: rec.on ?? null, trips: Object.fromEntries(Object.entries(rec.trips || {}).map(([k, v]) => [k, !!v.go])), lang: rec.lang || '', home: rec.home?.name || '' });
  if (req.method === 'GET') return { status: 200, body: out() };
  const raw = await req.text(); if (raw.length > 2000) return { status: 413, body: { error: 'too long' } }; const b = J(raw); if (!b || typeof b !== 'object') return { status: 400, body: { error: 'bad request' } };
  const user = J(await kv.get('user:' + uid)); if (!user) return { status: 401, body: { error: 'not signed in' } }; if (!user.email) return { status: 400, body: { error: 'no email', why: 'email' } };
  const was = JSON.stringify(rec);
  if (typeof b.on === 'boolean') rec.on = b.on;
  if (typeof b.trip === 'string' && /^[\w-]{1,40}$/.test(b.trip) && typeof b.go === 'boolean') { rec.trips = rec.trips || {}; rec.trips[b.trip] = { go: b.go, at: Date.now() }; if (b.go) rec.on = true; }
  if (TM_LANGS.includes(b.lang)) rec.lang = b.lang; 
  if (b.home && typeof b.home === 'object') { const at = [num(b.home.lat), num(b.home.lng)], name = text(b.home.name, 60); if (name && Math.abs(at[0]) <= 90 && Math.abs(at[1]) <= 180) { if (rec.home?.at?.join() !== at.join()) delete rec.homeTz; rec.home = { name, at }; } }
  if (!rec.home && okTz(b.tz)) rec.homeTz = b.tz;   // no home airport known: the phone's own time zone when they said yes
  const off = []; if (typeof b.on === 'boolean' || (b.go && b.trip)) off.push(['all', rec.on === false]); if (rec.trips?.[b.trip] && typeof b.go === 'boolean') off.push([b.trip, !b.go]);
  for (const [k, no] of off) { const K = `tmx:${uid}:${k}`; if (no) await kv.put(K, '1'); else if (await kv.get(K)) await kv.delete(K); }
  if (JSON.stringify(rec) !== was) await save(env, uid, rec, await rowsOf(env, uid), Date.now(), !!b.go); return { status: 200, body: out() }; }

// ---- the two stop links in every email (no sign-in; they never run out). Opening one only shows the page, because mail scanners open links by themselves;
// the button, or the mail app's own unsubscribe, does it. ----
const b64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb = t => { try { return new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch (e) { return ''; } };
const offLink = async (h, uid, id, lang) => `${h.origin}/trip-mail/stop?u=${b64(uid)}${id ? '&trip=' + encodeURIComponent(id) : ''}&t=${await h.hash('tm.off.' + uid + '|' + id)}${lang && lang !== 'en' ? '&l=' + lang : ''}`;
export async function tripMailStop(req, env, url, h) {
  const q = k => String(url.searchParams.get(k) || ''), lang = TM_LANGS.includes(q('l')) ? q('l') : 'en', P = PG[lang], uid = unb(q('u')), id = q('trip'), o = id ? 0 : 3, home = `<p style="margin:0"><a href="${SITE}/">${P[11]}</a></p>`;
  if (!uid || q('t') !== await h.hash('tm.off.' + uid + '|' + id)) return page(lang, P[9], `<p>${P[10]}</p>${home}`);
  if (req.method === 'POST') { try { await env.AMOVA.put(`tmx:${uid}:${id || 'all'}`, '1'); const rec = J(await env.AMOVA.get('tm:' + uid)); if (rec) { if (id) { rec.trips = rec.trips || {}; rec.trips[id] = { go: false, at: Date.now() }; } else rec.on = false; await save(env, uid, rec, await rowsOf(env, uid)); } } catch (e) { return page(lang, P[12], `<p>${P[10]}</p>${home}`, 503); }
    return page(lang, P[6], `<p>${id ? P[7] : P[8]}</p>${home}`); }
  return page(lang, P[o], `<p>${P[o + 1]}</p><form method="post"><button>${P[o + 2]}</button></form>`); }
const page = (lang, title, body, status = 200) => new Response(`<!doctype html><html lang="${lang === 'zh' ? 'zh-Hans' : lang}" dir="${lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)} · Amova Travel</title><link rel="icon" href="${SITE}/favicon.svg"><style>:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FBF5EC;color:#0F4C52;font:17px/1.6 Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Tahoma,Helvetica,Arial,sans-serif}main{width:min(440px,calc(100vw - 32px));padding:36px 30px;border-radius:26px;background:#fff;text-align:center}img{width:56px;height:56px;border-radius:16px}h1{margin:14px 0 8px;font-size:25px;line-height:1.25}p{margin:0 0 22px;color:#3F666A}button{border:0;border-radius:999px;padding:12px 24px;background:#C2503A;color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer}button:hover{background:#b0462f}button:focus-visible,a:focus-visible{outline:3px solid #1B9C94;outline-offset:3px}a{color:#0F6F69;font-weight:700}@media (prefers-color-scheme:dark){body{background:#0C1E21;color:#EAF4F2}main{background:#13282C}p{color:#A9C2C1}a{color:#8FDCD4}}</style></head><body><main><img src="${SITE}/amova-icon-180.png?v=compass-o" alt=""><h1>${esc(title)}</h1>${body}</main></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
// everything about one account (account deletion)
export async function forgetTripMail(env, uid) { await env.AMOVA.delete('tm:' + uid); if (!env.AMOVA.list) return; for (const a of ['tms:', 'tmx:']) { const p = await env.AMOVA.list({ prefix: a + uid + ':', limit: 1000 }); await Promise.all((p.keys || []).map(k => env.AMOVA.delete(k.name))); } }
