// Sign in with an email address and a one-time code (owner, Jan 1 2027: "Start both": email sign-up next to Google, because Google blocks
// its sign-in inside the Instagram and TikTok browsers where most visitors arrive).
//   POST /auth/email/start  { email, lang }      emails a 6-digit code; answers { ch } (a signed challenge the page sends back with the code)
//   POST /auth/email/verify { ch, code, from }   checks the code; worker.js then signs the person in exactly as after Google (signedIn)
// Nothing goes to KV storage when a code is sent: the code is worked out from the signed challenge with the server's key. The challenge
// carries the address, when it ends (10 minutes) and a random part; the page can't change it.
// Tries are counted by a small Durable Object per address (EmailGate below): it sees every try at once, in order, from every data centre,
// and it uses none of the 1,000 KV writes a day. Each address gets at most 5 codes an hour and 10 wrong codes an hour; each code gets at
// most 5 tries and works once. One connection (an IPv6 /64 counts as one) gets 5 codes an hour and 15 a day. All code emails together stop at SENDS_DAY a day, so nobody can use up Amova's free email plan or the day's
// storage with fake sign-ups. Without the gate (it can't be reached), email sign-in says it is busy: it never signs in unchecked.
// One person, one account: acct:<hash of the address> names the account an address belongs to. An address proved by a code, and a Google
// account whose address Google has verified, are the same mailbox, so both reach the same account. Microsoft's address is not checked by
// Microsoft, so it never joins an account this way. Only one-way codes of addresses are kept in key names, never the address itself.
// Addresses are compared in lower case; only Gmail addresses also drop their dots and +tags, because only Gmail is sure to deliver those to
// one mailbox (elsewhere a+b@ can be another person's box).

export const CODE_MS = 10 * 60 * 1000, BAD_MAX = 10, SENDS_MAX = 5, TRIES_MAX = 5, SENDS_DAY = 60, IP_HOUR = 5, IP_DAY = 15;
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = t => new TextDecoder().decode(Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
async function mac(key, data) { const k = await crypto.subtle.importKey('raw', enc.encode('email-code:' + key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))); }
const same = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export const okAddress = e => /^[^@\s<>"',;]{1,64}@[^@\s<>"',;]{1,190}\.[a-z]{2,}$/i.test(String(e || '').trim());
export function idKey(e) { let [n, d] = String(e || '').trim().toLowerCase().split('@'); if (!n || !d) return ''; if (d === 'googlemail.com') d = 'gmail.com'; if (d === 'gmail.com') n = n.split('+')[0].replace(/\./g, ''); return n + '@' + d; }
const hashOf = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const acctKey = async email => { const k = idKey(email); return k ? 'acct:' + await hashOf('acct:' + k) : ''; };
export const emailUid = async email => 'email:' + (await hashOf('uid:' + idKey(email))).slice(0, 32);

export async function challenge(key, email, now = Date.now()) {
  const body = b64u(enc.encode(JSON.stringify({ m: String(email).trim(), e: now + CODE_MS, n: b64u(crypto.getRandomValues(new Uint8Array(9))) })));
  return body + '.' + b64u(await mac(key, 'ch|' + body));
}
export async function readChallenge(key, ch, now = Date.now()) {
  const parts = String(ch || '').split('.'), [body, sig] = parts; if (parts.length !== 2 || !body || !sig || !same(b64u(await mac(key, 'ch|' + body)), sig)) return null;
  try { const c = JSON.parse(unb64(body)); return okAddress(c.m) && c.e > now && c.e <= now + CODE_MS && /^[\w-]{8,20}$/.test(c.n || '') ? { email: c.m, exp: c.e, nonce: c.n } : null; } catch (e) { return null; }
}
export async function codeOf(key, ch) { const h = await mac(key, 'code|' + ch); return String(((h[0] << 24 | h[1] << 16 | h[2] << 8 | h[3]) >>> 0) % 1000000).padStart(6, '0'); }

// the address's gate, and the day's gate for all code emails (both Durable Objects of the EmailGate class)
async function gate(env, name, msg) { if (!env.GATE) throw new Error('no gate');
  const r = await env.GATE.get(env.GATE.idFromName(name)).fetch('https://gate/', { method: 'POST', body: JSON.stringify(msg) }); if (!r.ok) throw new Error('gate ' + r.status); return r.json(); }
const gateName = async email => 'e:' + (await hashOf('gate:' + idKey(email))).slice(0, 32);
const BUSY = [503, { error: 'email sign-in is busy; try again in a minute' }];

// h: { key, mail(to, code, lang) → true/false/null, overCap(kind) → true when this connection is over its hourly cap }
export async function emailStart(env, body, h) {
  const email = String(body?.email || '').trim().slice(0, 254); if (!okAddress(email)) return [400, { error: 'check the email address' }];
  if (h.overCap('email-code')) return [429, { error: 'too many requests, try again later' }];
  try { const i = await gate(env, 'ip:' + String(h.ip || '?').slice(0, 60), { op: 'send', hour: IP_HOUR, day: IP_DAY }); if (!i.ok) return [429, { error: 'too many codes from this connection; try again later' }];
    const a = await gate(env, await gateName(email), { op: 'send' }); if (!a.ok) return [429, { error: 'too many codes for this address; try again in an hour' }];
    const d = await gate(env, 'day:' + new Date(Date.now()).toISOString().slice(0, 10), { op: 'day', max: SENDS_DAY }); if (!d.ok) return [429, { error: 'too many sign-ups today; try again tomorrow or use Google', day: true }]; }
  catch (e) { return BUSY; }
  const ch = await challenge(h.key, email), sent = await h.mail(email, await codeOf(h.key, ch), String(body?.lang || 'en').slice(0, 5));
  if (!sent) return [502, { error: 'the code could not be emailed; try again' }];
  return [200, { ch, sent: true }];
}
// answers [status, body]; on success body.u is the person to sign in (worker.js makes the session and the account record)
export async function emailVerify(env, body, h) {
  const c = await readChallenge(h.key, body?.ch); if (!c) return [401, { error: 'the code has expired; send a new one', expired: true }];
  if (h.overCap('email-verify')) return [429, { error: 'too many requests, try again later' }];
  const ok = same(await codeOf(h.key, body.ch), String(body?.code || '').replace(/\D/g, ''));
  let g; try { g = await gate(env, await gateName(c.email), { op: 'check', nonce: c.nonce, exp: c.exp, ok }); } catch (e) { return BUSY; }   // fails closed: no gate, no sign-in
  if (g.why === 'locked') return [429, { error: 'too many wrong codes; try again in an hour' }];
  if (g.why === 'used' || g.why === 'tries') return [401, { error: 'this code can\'t be used again; send a new one', expired: true }];
  if (!g.ok) return [401, { error: 'wrong code' }];
  const ak = await acctKey(c.email), had = await env.AMOVA.get(ak), id = had || await emailUid(c.email);
  return [200, { u: { id, email: c.email, name: c.email.split('@')[0], picture: '', via: 'email' }, acct: had ? '' : ak }];
}

// One per address (and one per day for the day's total). Its storage is one small record, deleted by an alarm an hour after the last use.
export class EmailGate {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const m = await req.json(), st = this.state.storage, now = Date.now(), H = 36e5;
    const r = (await st.get('r')) || { sends: [], bad: [], tries: {}, until: {}, used: {}, day: 0 };
    r.sends = r.sends.filter(t => now - t < 24 * H); r.bad = r.bad.filter(t => now - t < H);
    for (const k of Object.keys(r.until)) if (r.until[k] < now) { delete r.until[k]; delete r.tries[k]; delete r.used[k]; }   // a code that has ended can't be used anyway
    let out;
    if (m.op === 'send') { const hr = r.sends.filter(t => now - t < H).length; out = hr < (+m.hour || SENDS_MAX) && r.sends.length < (+m.day || 1e9) ? (r.sends.push(now), { ok: true }) : { ok: false, why: 'sends' }; }
    else if (m.op === 'day') out = r.day < (+m.max || SENDS_DAY) ? (r.day++, { ok: true }) : { ok: false, why: 'day' };
    else if (m.op === 'check') { const n = String(m.nonce || '').slice(0, 20); r.until[n] = r.until[n] || Math.min(+m.exp || 0, now + CODE_MS) + 6e4;
      if (r.bad.length >= BAD_MAX) out = { ok: false, why: 'locked' };
      else if (r.used[n]) out = { ok: false, why: 'used' };
      else if ((r.tries[n] || 0) >= TRIES_MAX) out = { ok: false, why: 'tries' };
      else if (m.ok === true) { r.used[n] = 1; out = { ok: true }; }
      else { r.tries[n] = (r.tries[n] || 0) + 1; r.bad.push(now); out = { ok: false, why: 'wrong' }; } }
    else out = { ok: false, why: 'unknown' };
    await st.put('r', r); await st.setAlarm(now + (m.op === 'day' || m.day ? 26 * H : H + CODE_MS + 6e4));
    return new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json' } });
  }
  async alarm() { await this.state.storage.deleteAll(); }
}

// Google: the account an address already belongs to. An email account made first is joined when Google says the address is verified;
// an address seen for the first time is recorded for the Google account (one write, once), so a later code sign-in reaches it too.
export async function googleAccount(env, u) {
  if (!u?.email || u.verified !== true || !String(u.id).startsWith('google:')) return { id: u.id, acct: '' };
  const ak = await acctKey(u.email); if (!ak) return { id: u.id, acct: '' };
  const [had, mine] = await Promise.all([env.AMOVA.get(ak), env.AMOVA.get('user:' + u.id)]);
  // made with a code first: the same mailbox, so the same account. A Google account that already has its own record keeps it (its trips are
  // there); the address then points to it. Addresses of accounts made before email sign-up are recorded when it opens (a one-time fill).
  if (had && had.startsWith('email:') && !mine) return { id: had, acct: '' };
  return { id: u.id, acct: had === u.id ? '' : ak };
}
