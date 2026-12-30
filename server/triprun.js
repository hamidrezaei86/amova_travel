// Trip emails: when they go, to whom, and how they stop. Words and look: tripmail.js. Cities and stories: tripcities.js.
//
// How somebody gets them: signed in, they say "Yes, I'm going" for one trip (the app asks once per trip, because every new trip gets a start date by itself,
// so dates alone don't show a trip is real). No answer means no emails. Only the account that said yes gets them.
// How "arrived" is known: from the plan's dates, never from the phone's location. The plan is read again just before each send, so a moved date moves the
// email, and a removed city or a deleted trip sends nothing. When the plan doesn't say, the email goes late rather than early:
//   first stop: 2 hours after the arrival time in the plan, in that city's time; with no time in the plan, 6 PM that day, or later if home is far away
//   later stops: 2 hours after a booked (or typed) flight or train lands; otherwise 6 PM that day, and never before the trip there can be over
//   welcome home: the first 10 AM home time after the trip home (from its departure time, or the evening of the last day) can be over
//   always between 9 AM and 8 PM where the traveler is; at most one email in 12 hours and 8 a trip; one that can't go within 24 hours of its time is dropped,
//   and so is a stop when the next one has already begun, and "welcome home" when another trip has. Business trips and trips without dates get none.
// Limits: 30 a day for everyone, 2 a run (a run every 15 minutes, on its own timer, so it never slows the hourly site watch). Resend's free plan is 100 a day
// and 3,000 a month, shared with sign-up emails and invitations; Cloudflare's gives a run 10 ms of computing.
//
// Storage (KV), each key with one writer, so nobody's answer can be overwritten by a run that started a moment earlier:
//   tm:<uid>  the person's answers, written only by the app's route and the stop links: { on, lang, home: { name, at }, homeTz, trips: { id: { go, at } } }
//   tmx:<uid>:<trip or all>  said no; checked just before each send
//   tmn:<uid>  the server's own notes: { sent: { "id|place": { t, at, name } }, tz: { place: zone }, homeTz }, with metadata { n } = when to look again
//   tms:<uid>:<trip>:<place>  sent, never again (kept 400 days)      tmd:<day>  sent by everyone that day      tmb  accounts looked at in the last hour
import { tripMail, TM_LANGS, PG } from './tripmail.js';
import { CITIES, ORDER, cityFor, km } from './tripcities.js';
import { esc, SITE } from './emails.js';

export const TRIP_MAIL_LIVE = true;   // the whole feature. On since Dec 30 2026 (owner: "Turn them on today"). false, or TRIP_MAIL=off in Cloudflare = the app shows nothing and nothing is sent.
// In the Cloudflare dashboard: TRIP_MAIL=off stops it at once; TRIP_MAIL=only:a@example.com,b@example.com tries it with those accounts alone
export const tmOn = env => (TRIP_MAIL_LIVE || /^only:./.test(env.TRIP_MAIL || '')) && env.TRIP_MAIL !== 'off' && !!env.RESEND_KEY;
export const tmFor = (env, email) => { if (!tmOn(env) || !email) return false; const m = /^only:(.+)/.exec(env.TRIP_MAIL || ''); return !m || m[1].split(',').some(x => x.trim() === '*' || x.trim().toLowerCase() === String(email).toLowerCase()); };
export const TM = { day: 30, run: 2, look: 2, trip: 8, monthMail: 2400, size: 1500000 };
export const TM_CRON = '7,22,37,52 * * * *';   // the same line as in wrangler.toml
const H = 36e5, DAY = 864e5, LATE = DAY, GAP = 12 * H, NEAR = 30, AGAIN = 60 * DAY;   // AGAIN: a trip moved this far on is a new journey, so its stops count anew
const J = (t, d) => { try { return JSON.parse(t || 'null') ?? d; } catch (e) { return d; } };
const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10), okDay = d => typeof d === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && addDay(d, 0) === d;
const str = (v, n = 80) => typeof v === 'string' ? v.slice(0, n) : typeof v === 'number' ? String(v) : '', num = v => typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? +v : NaN;   // a saved trip can hold anything: only text and numbers count
const okMin = m => m >= 0 && m < 1440, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, list = v => Array.isArray(v) ? v : [];
const point = (a, b) => { const p = [num(a), num(b)]; return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && (p[0] || p[1]) ? p : null; };

// what the clock shows somewhere, and back. Without a known time zone the longitude gives a close one (at most about two hours off).
const FMT = new Map(), fmt = z => { let f = FMT.get(z); if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); if (FMT.size > 60) FMT.clear(); FMT.set(z, f); } return f; };
export const okTz = z => { try { return typeof z === 'string' && z.length < 60 && !!z && !!fmt(z) && z; } catch (e) { return ''; } };
const shift = (t, tz, lng) => { if (!tz) return Math.round((lng || 0) / 15) * H; const m = {}; for (const x of fmt(tz).formatToParts(new Date(t))) m[x.type] = +x.value; return Date.UTC(m.year, m.month - 1, m.day, m.hour, m.minute) - Math.floor(t / 6e4) * 6e4; };
export function moment(day, min, tz, lng = 0) { const base = Date.parse(day + 'T00:00:00Z') + min * 6e4, a = base - shift(base, tz, lng); return base - shift(a, tz, lng); }
export function clock(t, tz, lng = 0) { const w = t + shift(t, tz, lng), day = new Date(w).toISOString().slice(0, 10); return { day, min: Math.floor((w - Date.parse(day + 'T00:00:00Z')) / 6e4) }; }
const fit = (t, tz, lng) => { const c = clock(t, tz, lng); return c.min < 540 ? moment(c.day, 540, tz, lng) : c.min > 1200 ? moment(addDay(c.day, 1), 540, tz, lng) : t; };   // 9 AM to 8 PM
const trek = d => (d / (d > 700 ? 800 : 90) + (d > 700 ? 2.5 : 1)) * H;   // a safe guess at how long a trip of d km takes, door to door

// every email one trip should send, in order. rec: { home, homeTz, tz }; row: the trip as the app saved it
export function planTrip(row, rec) {
  const t = obj(row?.trip), start = obj(t.settings).startDate, cs = list(t.cities).slice(0, 60).map(obj).filter(c => str(c.name)).slice(0, 40); if (!cs.length || !okDay(start)) return [];
  const home = rec.home?.at ? rec.home : null, out = [], seen = {}, legs = obj(t.legs), ib = obj(t.inbound), ob = obj(t.outbound); let d = start;
  const stops = cs.map((c, i) => { const n = Math.max(1, Math.min(60, Math.round(num(c.nights)) || 1)), from = d; d = addDay(d, n); const at = point(c.lat, c.lng), name = str(c.name, 60), place = at ? at.map(v => v.toFixed(1)).join(',') : name.toLowerCase(); seen[place] = (seen[place] || 0) + 1;
    return { id: str(c.id, 60), name, at, lng: at ? at[1] : 0, tz: okTz(rec.tz?.[place]) || okTz(c.tz), place, key: place + '#' + seen[place], from, to: d, i, n }; });
  let end = d, leave = ''; const all = [...stops], last = all[all.length - 1], isHome = (s, r) => home && s?.at && km(home.at, s.at) < r; let back = last;   // back: the place the way home starts from
  if (stops.length > 1 && isHome(last, 50)) { stops.pop(); end = last.from; back = stops[stops.length - 1]; }   // the plan's last stop is home itself: no "you made it to" for it
  else if (okDay(ob.date) && ob.date >= last.from && ob.date <= addDay(end, 60)) { leave = ob.date; if (leave <= addDay(end, 3)) end = leave; }
  if (stops.length > 1 && isHome(stops[0], 50)) stops.shift();   // the plan starts with nights at home
  const total = stops.length, nights = stops.reduce((s, x) => s + x.n, 0), clockOf = L => { const m = /^(\d{1,2}):(\d{2})$/.exec(str(L.dep)); return m ? +m[1] * 60 + +m[2] : NaN; };
  // how far, in km. With no home known, the clocks tell roughly: an hour apart is about 1,000 km; with no clock either, far
  const far = (a, b) => a && b ? km(a, b) : 0, apart = s => home ? far(home.at, s.at) : rec.homeTz ? Math.abs(shift(Date.parse(start), rec.homeTz) - shift(Date.parse(start), s.tz, s.lng)) / H * 1000 : 8000;
  stops.forEach((s, i) => { let at = NaN; const prev = all[s.i - 1], L = prev ? obj(legs[s.id]) : {}, dep = clockOf(L), dur = num(L.dur) > 0 && num(L.dur) < 4320 ? num(L.dur) : NaN, evening = day => moment(day, 1080, s.tz, s.lng);
    if (!prev) { const day = okDay(ib.date) && Math.abs(Date.parse(ib.date) - Date.parse(s.from)) <= 2 * DAY ? ib.date : s.from, arr = num(ib.arr), went = num(ib.dep), dist = apart(s);
      if ((ib.hub || ib.no) && arr >= 0 && arr < 2880) { at = moment(day, arr + 120, s.tz, s.lng); if (ib.noArr && okMin(went) && went > arr) at += DAY;   // only the departure date is known and it lands on an earlier clock: the next day
        if (arr >= 1440 && okMin(went)) at = Math.max(at, moment(day, went, rec.homeTz || (home ? '' : s.tz), home ? home.at[1] : s.lng) + (arr - went + 120) * 6e4); }   // no landing time in the plan: the app counted on from the departure clock
      else { at = evening(day); if (dist > 100) at = Math.max(at, moment(day, dist > 1500 ? 840 : 540, rec.homeTz || (home ? '' : s.tz), home ? home.at[1] : s.lng) + trek(dist)); } }
    else { const day = s.from, dist = far(prev.at, s.at), left = m => moment(day, m, prev.tz, prev.lng);   // the departure clock is the previous city's
      if ((L.booked || L.typed) && dep >= 0 && dur) at = left(dep) + (dur + 120) * 6e4;
      else { at = evening(day); if (dep >= 0) at = Math.max(at, left(dep) + (dur ? (dur + 120) * 6e4 : trek(dist))); if (dist > 100) at = Math.max(at, left(dist > 1500 ? 840 : 540) + trek(dist)); } }
    out.push({ key: s.key, kind: i ? 'later' : 'first', at: fit(at, s.tz, s.lng), tz: s.tz, lng: s.lng, s, prev: i ? stops[i - 1] : null, i: i + 1, n: total, need: !s.tz && !!s.at }); });
  if (total) { const lng = home ? home.at[1] : 0, L = back !== last ? obj(legs[last.id]) : {}, dep = back !== last ? clockOf(L) : leave ? num(ob.dep) : NaN, dur = back !== last && num(L.dur) > 0 ? Math.min(num(L.dur), 4320) + 120 : 0,
      left = moment(leave || end, okMin(dep) ? dep : 1080, back.tz, back.lng) + Math.max(dur * 6e4, trek(apart(back))), tz = rec.homeTz, c = clock(left, tz, lng || back.lng), min = 600;
    out.push({ key: 'home', kind: 'home', at: moment(c.min <= min && c.day > end ? c.day : addDay(c.day, 1), min, tz, lng || back.lng), tz, lng: lng || back.lng, s: { at: home?.at || null }, stops, nights, first: stops[0].from, end, need: !tz && !!home }); }
  return out; }

// what is still to send across all trips this account said yes to, soonest first. notes = the server's notes (tmn:)
export function due(rec, notes, rows, now) {
  if (rec.on !== true) return []; const all = [], sent = obj(notes.sent), R = { home: rec.home, homeTz: notes.homeTz || rec.homeTz, tz: obj(notes.tz) }, plans = [];
  for (const [id, y] of Object.entries(obj(rec.trips))) if (y?.go) { const row = rows.find(r => r?.id === id), P = row ? planTrip(row, R) : []; if (P.length) plans.push([id, row, P]); }
  for (const [id, row, P] of plans) { const mine = Object.entries(sent).filter(([k]) => k.startsWith(id + '|'))  .map(([k, v]) => [k.slice(id.length + 1), obj(v)]).filter(([, v]) => Math.min(...P.map(x => x.at)) - v.t < AGAIN); if (mine.length >= TM.trip) continue;
    const gone = new Set(mine.map(x => x[0])), stops = P.filter(x => x.kind !== 'home');
    for (const [k, v] of mine) if (k !== 'home' && !stops.some(x => x.key === k)) { const x = stops.find(x => !gone.has(x.key) && (x.s.at && v.at ? km(x.s.at, v.at) < NEAR : x.s.name === v.name)); if (x) gone.add(x.key); }   // the same city picked again a little further on is still the same stop
    const live = stops.slice(0, TM.trip - 1), over = x => x.kind === 'home' ? plans.some(([o, , Q]) => o !== id && Q[0].at > stops[stops.length - 1].at && Q[0].at <= Math.max(now, x.at)) : stops.some(y => y.i > x.i && y.at <= now);
    for (const x of [...live, ...P.filter(x => x.kind === 'home')]) if (!gone.has(x.key) && x.at > now - LATE && !over(x)) all.push({ ...x, id, row }); }
  return all.sort((a, b) => a.at - b.at); }
const lastSent = notes => Math.max(0, ...Object.values(obj(notes.sent)).map(v => v?.t || 0));
const when = (x, notes) => { const a = Math.max(x.at, lastSent(notes) ? lastSent(notes) + GAP : 0); return x.need ? a - 3 * H : fit(a, x.tz, x.lng); };   // zone not known yet: look 3 hours early, then it is
const nextAt = (rec, notes, rows, now) => { const x = due(rec, notes, rows, now)[0]; return x ? when(x, notes) : 0; };

const rowsOf = async (env, uid) => { const t = await env.AMOVA.get('trips:' + uid) || ''; if (t.length > TM.size) return null; const L = obj(J(t)).trips; return Array.isArray(L) ? L.filter(r => r && typeof r === 'object') : []; };   // null: too much to read in one run
const notesOf = async (env, uid) => { const v = env.AMOVA.getWithMetadata ? await env.AMOVA.getWithMetadata('tmn:' + uid) : { value: await env.AMOVA.get('tmn:' + uid) }; const n = obj(J(v?.value)); n.n = v?.metadata?.n || n.n || 0; return n; };
const put = async (kv, k, v, o) => { try { await kv.put(k, v, o); } catch (e) { await new Promise(r => setTimeout(r, 1100)); await kv.put(k, v, o); } };   // KV takes one write a second for a key
async function keep(env, uid, notes, n, now, bad) { const S = obj(notes.sent); for (const k in S) if (!(now - S[k]?.t < 120 * DAY)) delete S[k]; const tz = Object.entries(obj(notes.tz)).slice(-60); await put(env.AMOVA, 'tmn:' + uid, JSON.stringify({ sent: S, tz: Object.fromEntries(tz), homeTz: notes.homeTz, n, ...(bad ? { bad } : {}) }), { metadata: { n } }); }
async function wake(env, uid, n, notes, now) { if (!n || (notes.n > now + 12e4 && notes.n <= n)) return; await keep(env, uid, notes, n, now); }   // only ever earlier: a look that comes too soon finds the right time by itself
// a saved trip changed: look earlier if its next email moved forward. People without trip emails cost one read and no write.
export async function tripsSaved(env, uid, rows) { if (!tmOn(env)) return; const rec = J(await env.AMOVA.get('tm:' + uid)); if (!rec || rec.on !== true) return; const now = Date.now(), notes = await notesOf(env, uid); await wake(env, uid, nextAt(rec, notes, rows, now), notes, now); }

const text = (v, n) => str(v, 400).normalize('NFKC').replace(/[\u0000-\u001F\u007F-\u009F\u200B\u202A-\u202E\u2060-\u2069\uFEFF<>]/g, ' ').replace(/:\/\//g, ' ').replace(/[.\u3002\uFF0E\uFF61](?=[\p{L}\p{N}]{2,})/gu, '. ').replace(/\s+/g, ' ').trim().slice(0, n);   // a name with a web address in it (a trip somebody shared) doesn't become a link in the email
const words = (slug, field, lang) => CITIES[slug]?.[field][Math.max(0, ORDER.indexOf(lang))];
// the email's content from the trip as it is now
export function content(x, rec, user) {
  const lang = TM_LANGS.includes(rec.lang) ? rec.lang : 'en', slugOf = s => s.at ? cityFor(s.at[0], s.at[1]) : '', nameOf = s => words(slugOf(s), 'n', lang) || text(s.name, 60);
  const hs = rec.home?.at ? cityFor(...rec.home.at, 60) : '', homeName = words(hs, 'n', lang) || text(rec.home?.name, 60), base = { lang, name: text(user.name, 80), founding: !!user.founding };   // home is an airport, often outside its city
  if (x.kind === 'home') { const st = [...new Map(x.stops.map(s => [nameOf(s), { slug: slugOf(s), name: nameOf(s) }])).values()]; return { ...base, slug: hs, city: homeName, from: nameOf(x.stops[x.stops.length - 1]), nights: x.nights, dates: [x.first, x.end], stamps: st.slice(0, 8), count: st.length }; }
  const slug = slugOf(x.s), P = list(obj(x.row.trip).places).filter(p => p && typeof p === 'object' && str(p.name) && x.s.id && str(p.city, 60) === x.s.id && p.type !== 'base' && !p.skip && !p.temp && !p.dismissed).sort((a, b) => (a.priority === 'nice') - (b.priority === 'nice'));   // must-sees first
  return { ...base, slug, city: nameOf(x.s), prev: x.prev ? nameOf(x.prev) : '', from: x.prev ? nameOf(x.prev) : homeName, i: x.i, n: x.n, dates: [x.s.from, x.s.to], note: words(slug, 's', lang), credit: CITIES[slug]?.ph || '', picks: P.slice(0, 3).map(p => text(p.name, 80)), more: Math.max(0, P.length - 3) }; }

async function zone(env, at) {   // a place's time zone, from the weather service the app already uses
  try { const key = env.OPEN_METEO_KEY, r = await fetch(`https://${key ? 'customer-api' : 'api'}.open-meteo.com/v1/forecast?latitude=${at[0].toFixed(3)}&longitude=${at[1].toFixed(3)}&timezone=auto&forecast_days=1&daily=weather_code${key ? '&apikey=' + encodeURIComponent(key) : ''}`, { signal: AbortSignal.timeout(8000) }); return r.ok ? okTz((await r.json()).timezone) : ''; } catch (e) { return ''; } }

// ---- the run. h = { sendMail, hash(text), origin } ----
export async function tripRun(env, h, now = Date.now()) {
  if (!tmOn(env)) return 0; const kv = env.AMOVA, wait = []; let cursor;
  do { const p = await kv.list({ prefix: 'tmn:', limit: 1000, cursor }); for (const k of p.keys) if (k.metadata?.n && k.metadata.n <= now) wait.push([k.metadata.n, k.name.slice(4)]); cursor = p.list_complete ? undefined : p.cursor; } while (cursor);
  if (!wait.length) return 0;
  // an account that was looked at in the last hour and is still here had a problem (refused, or the run was cut off): the others go first
  // and one that was cut off without a trace (its time to look never moved) is tried alone, so it can't take others down with it
  const busy = obj(J(await kv.get('tmb'))); for (const k in busy) if (!(now - busy[k]?.[0] < DAY)) delete busy[k];
  const turn = wait.filter(x => !busy[x[1]] || now - busy[x[1]][0] > 55 * 6e4).sort((a, b) => a[0] - b[0]), stuck = x => busy[x[1]]?.[1] === x[0]; if (!turn.length) return 0; turn.splice(stuck(turn[0]) ? 1 : TM.look); if (turn.length > 1) turn.splice(0, turn.length, ...turn.filter(x => !stuck(x)));
  const D = 'tmd:' + new Date(now).toISOString().slice(0, 10), month = +(await kv.get('mail:' + new Date(now).toISOString().slice(0, 7)) || 0); let used = +(await kv.get(D) || 0), sent = 0; if (used >= TM.day || month >= TM.monthMail) return 0;
  for (const [n, uid] of turn) busy[uid] = [now, n]; await kv.put('tmb', JSON.stringify(busy), { expirationTtl: 2 * 86400 });
  for (const [, uid] of turn) { if (sent >= TM.run || used + sent >= TM.day) break; try { if (await one(env, h, uid, now)) sent++; } catch (e) { console.error('trip email: ' + e.message); try { const notes = await notesOf(env, uid), bad = (notes.bad || 0) + 1; await keep(env, uid, notes, now + (bad > 3 ? DAY : 2 * H), now, bad); } catch (x) {} } }   // a passing fault costs two hours, a lasting one a look a day
  if (sent) await kv.put(D, String(used + sent), { expirationTtl: 3 * 86400 }); return sent; }
async function one(env, h, uid, now) {
  const kv = env.AMOVA, rec = J(await kv.get('tm:' + uid)), user = J(await kv.get('user:' + uid)); if (!rec || !user?.email) { await forgetTripMail(env, uid); return false; }   // the account is gone
  const notes = await notesOf(env, uid), rows = await rowsOf(env, uid); notes.tz = obj(notes.tz); notes.sent = obj(notes.sent); if (!rows) { console.error('trip email: too many trips to read'); await keep(env, uid, notes, 0, now); return false; }   // looked at again when a trip is saved
  let x = due(rec, notes, rows, now)[0]; if (x?.need) { const z = await zone(env, x.s.at) || ''; if (z) { if (x.kind === 'home') notes.homeTz = z; else notes.tz[x.s.place] = z; x = due(rec, notes, rows, now)[0]; } }
  if (!x) { await keep(env, uid, notes, 0, now); return false; }
  const at = x.need ? fit(Math.max(x.at, lastSent(notes) ? lastSent(notes) + GAP : 0), '', x.lng) : when(x, notes), c = clock(now, x.tz, x.lng).min; if (at > now) { await keep(env, uid, notes, x.need ? Math.min(at, at - now > 2 * DAY ? at - 2 * DAY : now + H) : at, now); return false; }   // zone still unknown: ask again two days before, then hourly
  if (c < 540 || c > 1245 || !tmFor(env, user.email)) { await keep(env, uid, notes, Math.max(fit(now, x.tz, x.lng), now + H), now); return false; }   // it is night there now
  const key = x.id + '|' + x.key, mark = `tms:${uid}:${x.id}:${x.key}`, done = t => { notes.sent[key] = { t, at: x.s.at || undefined, name: x.s.name }; return keep(env, uid, notes, nextAt(rec, notes, rows, now), now); };
  if (await kv.get(`tmx:${uid}:all`)) { await keep(env, uid, notes, 0, now); return false; }
  if (await kv.get(`tmx:${uid}:${x.id}`)) { rec.trips[x.id].go = false; await keep(env, uid, notes, nextAt(rec, notes, rows, now), now); return false; }
  const was = +(await kv.get(mark)); if (was && x.at - was < AGAIN) { await done(was); return false; }
  const m = tripMail(x.kind, { ...content(x, rec, user), link: `${SITE}/?trip=${encodeURIComponent(x.id)}`, offTrip: await offLink(h, uid, x.id, rec.lang), offAll: await offLink(h, uid, '', rec.lang) });
  const ok = await h.sendMail(env, user.email, m, 'trip:' + (await h.hash('tm.once.' + mark)));   // the same key on a second try, so Resend itself never sends it twice
  if (ok !== true) { await keep(env, uid, notes, now + H, now); return false; }   // refused, or no answer: behind the others, and tried again in an hour until it is 24 hours late (Resend keeps the key 24 hours, so one that did go is not sent twice)
  if (!(await kv.get('user:' + uid))) { await forgetTripMail(env, uid); return true; }   // deleted while the email was on its way
  await kv.put(mark, String(now), { expirationTtl: 400 * 86400 }); await done(now); return true; }

// ---- the app's side: GET /me/trip-mail (what is on), PUT { on?, trip?, go?, lang, home, tz } ----
export async function tripMailApi(req, env, uid) {
  if (!tmOn(env)) return { status: 200, body: { mail: false } }; const kv = env.AMOVA, user = J(await kv.get('user:' + uid)); if (!user) return { status: 401, body: { error: 'not signed in' } };
  if (!user.email) return req.method === 'GET' ? { status: 200, body: { mail: false } } : { status: 400, body: { error: 'no email', why: 'email' } }; if (!tmFor(env, user.email)) return { status: 200, body: { mail: false } };
  const rec = obj(J(await kv.get('tm:' + uid)));   // home = { name, lat, lng } from the traveler's saved home airport, or the airport the trip starts from
  const out = () => ({ mail: true, on: rec.on ?? null, trips: Object.fromEntries(Object.entries(obj(rec.trips)).map(([k, v]) => [k, !!v.go])), lang: rec.lang || '', home: rec.home?.name || '' });
  if (req.method === 'GET') return { status: 200, body: out() };
  const raw = await req.text(); if (raw.length > 2000) return { status: 413, body: { error: 'too long' } }; const b = J(raw); if (!b || typeof b !== 'object' || Array.isArray(b)) return { status: 400, body: { error: 'bad request' } };
  const was = JSON.stringify(rec), trip = typeof b.trip === 'string' && /^[\w-]{1,40}$/.test(b.trip) && typeof b.go === 'boolean' ? b.trip : '';
  for (const [k, v] of Object.entries(obj(b.known)).slice(0, 60)) if (/^[\w-]{1,40}$/.test(k) && typeof v === 'boolean' && !Object.hasOwn(obj(rec.trips), k)) rec.trips = { ...obj(rec.trips), [k]: { go: v, at: Date.now() } };   // answers the app knows and this copy doesn't yet
  if (typeof b.on === 'boolean') rec.on = b.on;
  const old = []; if (trip && b.go && rec.on === false) for (const k in obj(rec.trips)) if (k !== trip && rec.trips[k].go) { rec.trips[k].go = false; old.push(k); }   // everything was stopped: a yes to one trip starts that trip only
  if (trip) { rec.trips = { ...obj(rec.trips), [trip]: { go: b.go, at: Date.now() } }; if (b.go) rec.on = true; const ids = Object.keys(rec.trips); if (ids.length > 60) ids.sort((a, c) => (rec.trips[a].at || 0) - (rec.trips[c].at || 0)).slice(0, ids.length - 60).forEach(k => delete rec.trips[k]); }
  if (TM_LANGS.includes(b.lang)) rec.lang = b.lang;
  { const at = point(obj(b.home).lat, obj(b.home).lng), name = text(obj(b.home).name, 60); if (at && name) { if (String(rec.home?.at) !== String(at)) delete rec.homeTz; rec.home = { name, at }; } }
  if (!rec.home && okTz(b.tz)) rec.homeTz = b.tz;   // no home airport known: the phone's own time zone when they said yes
  const off = []; if (typeof b.on === 'boolean' || (trip && b.go)) off.push(['all', rec.on === false]); if (trip) off.push([trip, !b.go]);
  for (const [k, no] of off) { const K = `tmx:${uid}:${k}`; if (no) await put(kv, K, '1'); else await kv.delete(K); }
  for (const k of old.slice(0, 20)) await put(kv, `tmx:${uid}:${k}`, '1');
  if (JSON.stringify(rec) !== was) await put(kv, 'tm:' + uid, JSON.stringify(rec));
  if ((trip && b.go) || b.on === true || b.home) { const now = Date.now(); let notes = await notesOf(env, uid); if (rec.home && notes.homeTz && was !== JSON.stringify(rec)) delete notes.homeTz; await wake(env, uid, now + H, notes, now); }   // the first look an hour from now, when everything just saved can be read everywhere
  return { status: 200, body: out() }; }

// ---- the two stop links in every email (no sign-in; they never run out). Opening one only shows the page, because mail scanners open links by themselves;
// the button, or the mail app's own unsubscribe, does it. ----
const b64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), unb = t => { try { return new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))); } catch (e) { return ''; } };
const offLink = async (h, uid, id, lang) => `${h.origin}/trip-mail/stop?u=${b64(uid)}${id ? '&trip=' + encodeURIComponent(id) : ''}&t=${await h.hash('tm.off.' + uid + '|' + id)}${lang && lang !== 'en' ? '&l=' + lang : ''}`;
export async function tripMailStop(req, env, url, h) {
  const q = k => String(url.searchParams.get(k) || ''), lang = TM_LANGS.includes(q('l')) ? q('l') : 'en', P = PG[lang], uid = unb(q('u')), id = q('trip'), o = id ? 0 : 3, home = `<p style="margin:0"><a href="${SITE}/">${P[11]}</a></p>`;
  if (!uid || q('t') !== await h.hash('tm.off.' + uid + '|' + id)) return page(lang, P[9], `<p>${P[10]}</p>${home}`);
  if (req.method === 'POST') { try { await put(env.AMOVA, `tmx:${uid}:${id || 'all'}`, '1'); const rec = J(await env.AMOVA.get('tm:' + uid)); if (rec) { if (id) rec.trips = { ...obj(rec.trips), [id]: { go: false, at: Date.now() } }; else rec.on = false; await put(env.AMOVA, 'tm:' + uid, JSON.stringify(rec)); } } catch (e) { return page(lang, P[12], `<p>${P[10]}</p>${home}`, 503); }
    return page(lang, P[6], `<p>${id ? P[7] : P[8]}</p>${home}`); }
  return page(lang, P[o], `<p>${P[o + 1]}</p><form method="post"><button>${P[o + 2]}</button></form>`); }
const page = (lang, title, body, status = 200) => new Response(`<!doctype html><html lang="${lang === 'zh' ? 'zh-Hans' : lang}" dir="${lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)} · Amova Travel</title><link rel="icon" href="${SITE}/favicon.svg"><style>:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FBF5EC;color:#0F4C52;font:17px/1.6 Manrope,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Tahoma,Helvetica,Arial,sans-serif}main{width:min(440px,calc(100vw - 32px));padding:36px 30px;border-radius:26px;background:#fff;text-align:center}img{width:56px;height:56px;border-radius:16px}h1{margin:14px 0 8px;font-size:25px;line-height:1.25}p{margin:0 0 22px;color:#3F666A}button{border:0;border-radius:999px;padding:12px 24px;background:#C2503A;color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer}button:hover{background:#b0462f}button:focus-visible,a:focus-visible{outline:3px solid #1B9C94;outline-offset:3px}a{color:#0F6F69;font-weight:700}@media (prefers-color-scheme:dark){body{background:#0C1E21;color:#EAF4F2}main{background:#13282C}p{color:#A9C2C1}a{color:#8FDCD4}}</style></head><body><main><img src="${SITE}/amova-icon-180.png?v=compass-o" alt=""><h1>${esc(title)}</h1>${body}</main></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
// everything about one account (account deletion)
export async function forgetTripMail(env, uid) { await env.AMOVA.delete('tm:' + uid); await env.AMOVA.delete('tmn:' + uid); if (!env.AMOVA.list) return; for (const a of ['tms:', 'tmx:']) { const p = await env.AMOVA.list({ prefix: a + uid + ':', limit: 1000 }); await Promise.all((p.keys || []).map(k => env.AMOVA.delete(k.name))); } }
