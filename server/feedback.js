// The feedback log (owner, Dec 29 2026: "Everyone who submits a feedback, the platform should save them in feedback log and save all info of
// the user who submitted that, time and everything"). Rows live in the D1 database amova-travel-feedback (binding FB, table in feedback.sql).
// Who sent it comes only from the signed session, never from the request. Not kept: IP address, location, sign-in tokens, payments, fellow travelers.
// The words are written by strangers: they are stored through bound parameters and shown as plain text.
const YEAR = 365 * 864e5, DAY_CAP = 300;   // the privacy page says one year; DAY_CAP stops a flood from filling the log
const SCREENS = { where: 'Where', who: 'Who', explore: 'Explore', stay: 'Stay', plan: 'Plan', go: 'Go' };
const iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
// one line of plain text: no control or invisible direction characters, cut to length
const line = (t, n) => (typeof t === 'string' || typeof t === 'number' ? String(t) : '').replace(/[\u0000-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069\ufeff]+/g, ' ').trim().slice(0, n);
const words = (t, n) => (typeof t === 'string' ? t : '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').trim().slice(0, n);
const date = t => (/^\d{4}-\d{2}-\d{2}$/.test(t || '') ? t : '');
export const okMail = t => (/^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(typeof t === 'string' ? t.trim() : '') ? t.trim().slice(0, 120) : '');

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

// j: the request body. who: { uid, user } of the signed-in account, null for a visitor. told: the app said whether the person is signed in
export function feedbackRow(j, { who, ua = '', origin = '', membership = '', now = Date.now() }) {
  ua = line(ua, 160); const c = j.ctx && typeof j.ctx === 'object' && !Array.isArray(j.ctx) ? j.ctx : null, first = /^\[first trip\] /.test(j.m || ''), u = who?.user || {};
  const [at_local, tz] = c && line(c.tz, 60) ? localTime(now, line(c.tz, 60)) : ['', ''];
  const rnd = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
  return { id: 'fb-' + iso(now).slice(0, 10).replace(/-/g, '') + '-' + rnd, at: iso(now), at_local, tz,
    kind: first ? 'first-trip' : 'feedback', message: words(first ? j.m.slice(13) : j.m, 2000), via: c ? (c.via === 'voice' ? 'voice' : 'typed') : '',
    signed_in: who ? 1 : c ? 0 : null, uid: who ? who.uid : '', name: who ? line(u.name, 80) : '', email: who ? okMail(u.email) : '', joined: who && u.since ? iso(u.since) : '', membership: who ? membership : '',
    reply_to: okMail(j.mail), lang: line(c?.lang, 8), screen: Object.hasOwn(SCREENS, String(j.step)) ? SCREENS[j.step] : '', trip: line(c?.trip, 120), cities: Array.isArray(c?.cities) ? c.cities.slice(0, 20).map(x => line(x, 40)).filter(Boolean).join(', ').slice(0, 300) : '',
    trip_start: date(c?.start), trip_end: date(c?.end), city_count: Math.max(0, Math.min(99, Math.floor(+j.cities) || 0)),
    ...deviceOf(ua), window_size: /^\d{2,5}x\d{2,5}$/.test(c?.view || '') ? c.view : '', ua, app_version: line(j.v, 40), source: sourceOf(origin, ua, c?.host), test: c?.test === 1 ? 1 : 0 };
}

const put = (db, r) => { const k = Object.keys(r); return db.prepare(`INSERT OR IGNORE INTO feedback (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`).bind(...Object.values(r)).run(); };
// Keeps the note: 'saved', 'again' (the same words from the same person in the last 2 minutes: a second tap), 'full' (the day's cap). When the log can't be
// reached the note waits whole in KV (fbq:) and sweep() brings it in; if that fails too this throws, and the form keeps the person's words.
export async function saveFeedback(env, r) {
  try {
    const since = iso(Date.parse(r.at) - 12e4), day = iso(Date.parse(r.at) - 864e5);
    const c = await env.FB.prepare('SELECT (SELECT count(*) FROM feedback WHERE at > ?1) AS n, (SELECT id FROM feedback WHERE at > ?2 AND message = ?3 AND uid = ?4 AND reply_to = ?5 AND ua = ?6 LIMIT 1) AS dup').bind(day, since, r.message, r.uid, r.reply_to, r.ua).first();
    if (c?.dup) return 'again'; if (c?.n >= DAY_CAP) return 'full';
    await put(env.FB, r);
  } catch (e) { console.error('feedback log: ' + e.message); await env.AMOVA.put('fbq:' + r.id, JSON.stringify(r), { expirationTtl: YEAR / 1000 }); }
  return 'saved';
}
export const markEmailed = (env, id) => env.FB.prepare('UPDATE feedback SET emailed = 1 WHERE id = ?').bind(id).run();
// once a day: bring in notes that waited in KV, and forget notes older than a year
export async function sweepFeedback(env, now = Date.now()) {
  let moved = 0; const list = await env.AMOVA.list({ prefix: 'fbq:', limit: 100 });
  for (const k of list.keys) { const t = await env.AMOVA.get(k.name); try { if (t) { await put(env.FB, JSON.parse(t)); moved++; } await env.AMOVA.delete(k.name); } catch (e) { console.error('feedback still waiting: ' + k.name + ' ' + e.message); } }
  await env.FB.prepare('DELETE FROM feedback WHERE at < ?').bind(iso(now - YEAR)).run(); return moved;
}
// the account is being deleted: its notes go too, also any sent signed out with the account's address
export async function forgetFeedback(env, uid, mail) {
  const m = okMail(mail).toLowerCase();
  await env.FB.prepare("DELETE FROM feedback WHERE uid = ?1 OR (?2 <> '' AND (lower(email) = ?2 OR lower(reply_to) = ?2))").bind(uid, m).run();
  const list = await env.AMOVA.list({ prefix: 'fbq:', limit: 100 });
  for (const k of list.keys) { const r = JSON.parse(await env.AMOVA.get(k.name) || '{}'); if (r.uid === uid || (m && [r.email, r.reply_to].some(x => String(x || '').toLowerCase() === m))) await env.AMOVA.delete(k.name); }
}
// the owner dashboard's list, newest first
export async function listFeedback(env, n = 100) {
  const { results } = await env.FB.prepare('SELECT * FROM feedback ORDER BY at DESC LIMIT ?').bind(n).all();
  return results.map(r => ({ ...r, m: r.message, mail: r.reply_to || r.email, step: r.screen, cities: r.city_count, v: r.app_version, at: Date.parse(r.at) }));
}
