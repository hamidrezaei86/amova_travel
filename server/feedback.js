// The feedback log (owner, Dec 29 2026: "Everyone who submits a feedback, the platform should save them in feedback log and save all info of
// the user who submitted that, time and everything"). Rows live in the D1 database amova-travel-feedback (binding FB, table in feedback.sql).
// Who sent it comes only from the signed session, never from the request. Not kept: IP address, location, sign-in tokens, payments, fellow travelers.
// The words are written by strangers: they are stored through bound parameters and shown as plain text.
const YEAR = 365 * 864e5;   // the privacy page says one year
const VISITOR_CAP = 300, ACCOUNT_CAP = 30;   // notes a day from all visitors together, and from one account. Accounts have their own cap, so a flood of visitor notes never shuts them out
const SCREENS = { where: 'Where', who: 'Who', explore: 'Explore', stay: 'Stay', plan: 'Plan', go: 'Go' };
const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
// Characters nobody can see (control, direction, tag letters and the like) could hide words from the person reading a note, so they become spaces.
// Kept: the joiners that Farsi, Arabic and emoji need (U+200C, U+200D, U+FE0F) and line breaks in the message.
const HIDDEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e0fff}]+/gu;
const cut = (t, n) => { t = t.trim().slice(0, n); return /[\ud800-\udbff]$/.test(t) ? t.slice(0, -1) : t; };   // never half an emoji
const words = (t, n) => cut((typeof t === 'string' ? t : '').replace(/\r\n?/g, '\n').replace(HIDDEN, ' '), n);
const line = (t, n) => cut(words(typeof t === 'number' ? String(t) : t, 8000).replace(/\n+/g, ' '), n);
const like = (t, r) => (typeof t === 'string' && r.test(t) ? t : '');   // a string of the right shape, or nothing (a list would pass r.test too)
const date = t => like(t, /^\d{4}-\d{2}-\d{2}$/);
export const okMail = t => like(typeof t === 'string' ? t.trim() : '', /^[^@\s<>"\p{C}]{1,64}@[^@\s<>"\p{C}]{1,100}\.[^@\s<>"\p{C}]{1,24}$/u);

export function deviceOf(ua) {   // "Windows PC", "Chrome 143": enough to repeat a fault, read from the browser's own line
  const v = r => (ua.match(r) || [])[1] || '';
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : /Macintosh/.test(ua) ? 'Mac or iPad' : /Linux/.test(ua) ? 'Linux computer' : '';
  const os = /iPhone|iPad/.test(ua) ? 'iOS ' + v(/OS (\d+)[_\d]* like/) : /Android/.test(ua) ? 'Android ' + v(/Android (\d+)/) : '';
  const B = [['Edge', /Edg(?:e|A|iOS)?\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)[.\d]* .*Safari/]];
  const b = B.find(([, r]) => r.test(ua));
  return { device: device + (os.trim() && /\d/.test(os) ? ', ' + os : ''), browser: b ? b[0] + ' ' + v(b[1]) : '' };
}
function sourceOf(origin, ua, host) {
  if (/\.claudemcpcontent\.com$/.test(origin)) return 'Claude window';
  if (origin === 'capacitor://localhost') return 'iPhone app';
  if (origin === 'http://localhost' && /Android/.test(ua)) return 'Android app';
  return host === 'chatgpt' ? 'ChatGPT window' : 'website';
}
function localTime(t, tz) {   // the sender's clock; an unknown zone name is dropped
  try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(x => [x.type, x.value])); return [`${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`, tz]; } catch (e) { return ['', '']; }
}

// a review from the card after the first plan (tools/reviewcard.py): whole stars 1 to 5, and the written permission to show it: the name, the words they agreed to and when.
// No permission is '', and only a real true counts.
const starsOf = n => (Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0);
export const permission = r => { try { return (r.review && JSON.parse(r.review)) || null; } catch (e) { return null; } };   // null: private

// j: the request body. who: { uid, user } of the signed-in account, null for a visitor. told: the app said whether the person is signed in
export function feedbackRow(j, { who, ua = '', origin = '', membership = '', now = Date.now() }) {
  ua = line(ua, 160); const c = j.ctx && typeof j.ctx === 'object' && !Array.isArray(j.ctx) ? j.ctx : null, first = /^\[first trip\] /.test(typeof j.m === 'string' ? j.m : ''), u = who?.user || {}, review = j.kind === 'review' && !first;
  const [at_local, tz] = c && line(c.tz, 60) ? localTime(now, line(c.tz, 60)) : ['', ''];
  const rnd = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
  return { id: 'fb-' + iso(now).slice(0, 10).replace(/-/g, '') + '-' + rnd, at: iso(now), at_local, tz,
    kind: first ? 'first-trip' : review ? 'review' : 'feedback', stars: review ? starsOf(j.stars) : 0, review: review && j.show === true ? JSON.stringify({ name: line(j.name, 40), said: line(j.said, 120), at: iso(now) }) : '', message: words(first ? j.m.slice(13) : j.m, 2000), via: c ? (c.via === 'voice' ? 'voice' : 'typed') : '',
    signed_in: who ? 1 : c ? 0 : null, uid: who ? who.uid : '', name: who ? line(u.name, 80) : '', email: who ? okMail(u.email) : '', joined: who && u.since ? iso(u.since) : '', membership: who ? membership : '',
    reply_to: okMail(j.mail), lang: line(c?.lang, 8), screen: Object.hasOwn(SCREENS, String(j.step)) ? SCREENS[j.step] : '', trip: line(c?.trip || (review ? j.trip : ''), 120), cities: Array.isArray(c?.cities) ? c.cities.slice(0, 20).map(x => line(x, 40)).filter(Boolean).join(', ').slice(0, 300) : '',
    trip_start: date(c?.start), trip_end: date(c?.end), city_count: Math.max(0, Math.min(99, Math.floor(+j.cities) || 0)),
    ...deviceOf(ua), window_size: like(c?.view, /^\d{2,5}x\d{2,5}$/), ua, app_version: line(j.v, 40), source: sourceOf(origin, ua, c?.host), test: c?.test === 1 ? 1 : 0 };
}

const put = (db, r) => { const k = Object.keys(r); return db.prepare(`INSERT INTO feedback (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')}) ON CONFLICT(id) DO NOTHING`).bind(...Object.values(r)).run(); };
// every note waiting in KV (fbq:), all pages; one that can't be read comes with r null
async function waiting(kv) {
  const out = []; let cursor;
  do { const p = await kv.list({ prefix: 'fbq:', cursor }); for (const { name } of p.keys) { let r = null; try { r = JSON.parse(await kv.get(name)); } catch (e) {} out.push({ name, r }); } cursor = p.list_complete ? undefined : p.cursor; } while (cursor);
  return out;
}
// Keeps the note: 'saved', 'again' (the same words from the same person in the last 2 minutes: a second tap), 'full' (the day's cap). When the log can't be
// reached the note waits whole in KV (fbq:) and sweepFeedback() brings it in; if that fails too this throws, and the form keeps the person's words.
export async function saveFeedback(env, r) {
  try {
    const t = Date.parse(r.at), c = await env.FB.prepare('SELECT (SELECT count(*) FROM feedback WHERE at > ?1 AND uid = ?4) AS n, (SELECT id FROM feedback WHERE at > ?2 AND message = ?3 AND uid = ?4 AND reply_to = ?5 AND ua = ?6 AND kind = ?7 AND stars = ?8 AND trip = ?9 LIMIT 1) AS dup').bind(iso(t - 864e5), iso(t - 12e4), r.message, r.uid, r.reply_to, r.ua, r.kind, r.stars, r.trip).first();
    if (c?.dup) return 'again'; if (c?.n >= (r.uid ? ACCOUNT_CAP : VISITOR_CAP)) return 'full';
    await put(env.FB, r);
  } catch (e) { console.error('feedback log: ' + e.message); await env.AMOVA.put('fbq:' + r.id, JSON.stringify(r), { expirationTtl: YEAR / 1000 }); }
  return 'saved';
}
export const markEmailed = (env, id) => env.FB.prepare('UPDATE feedback SET emailed = 1 WHERE id = ?').bind(id).run();
// once a day: forget notes older than a year, and bring in notes that waited in KV
export async function sweepFeedback(env, now = Date.now()) {
  await env.FB.prepare('DELETE FROM feedback WHERE at < ?').bind(iso(now - YEAR)).run(); let moved = 0;
  for (const { name, r } of await waiting(env.AMOVA)) try { if (!r) throw new Error('not readable'); await put(env.FB, r); await env.AMOVA.delete(name); moved++; } catch (e) { console.error('feedback still waiting: ' + name + ' ' + e.message); }
  return moved;
}
// the account is being deleted: its notes go too, and any a visitor sent with the account's address. Notes of other accounts stay, whatever address they typed
export async function forgetFeedback(env, uid, mail) {
  const m = okMail(mail).toLowerCase(), theirs = r => r.uid === uid || (!r.uid && m && String(r.reply_to || '').toLowerCase() === m);
  await env.FB.prepare("DELETE FROM feedback WHERE uid = ?1 OR (uid = '' AND ?2 <> '' AND lower(reply_to) = ?2)").bind(uid, m).run();
  for (const { name, r } of await waiting(env.AMOVA)) if (r && theirs(r)) await env.AMOVA.delete(name);
}
// the owner dashboard's list, newest first
export async function listFeedback(env, n = 100) {
  const { results } = await env.FB.prepare('SELECT * FROM feedback ORDER BY at DESC LIMIT ?').bind(n).all();
  return results.map(r => ({ ...r, m: r.message, mail: r.reply_to || r.email, step: r.screen, cities: r.city_count, v: r.app_version, show: permission(r), at: Date.parse(r.at) }));
}
