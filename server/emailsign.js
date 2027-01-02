// Sign in with an email address and a one-time code (owner, Jan 1 2027: "Start both": email sign-up next to Google, because Google blocks
// its sign-in inside the Instagram and TikTok browsers where most visitors arrive).
//   POST /auth/email/start  { email, lang }      emails a 6-digit code; answers { ch } (a signed challenge the page sends back with the code)
//   POST /auth/email/verify { ch, code, from }   checks the code; worker.js then signs the person in exactly as after Google (signedIn)
// Nothing is stored when a code is sent: the code is worked out from the signed challenge with the server's key, so a sign-up costs no
// storage write for the code. The challenge carries the address, when it ends (10 minutes) and a random part; the page can't change it.
// Wrong codes are counted per address in KV (acode:<hash>, one hour), so only mistakes and guessing cost a write, and 10 wrong codes an
// hour stop that address for the rest of the hour. A used challenge is remembered in the edge cache, so the same code can't sign in twice
// from the same data centre; it ends by itself after 10 minutes anyway.
// One person, one account: acct:<hash of the address> names the account an address belongs to. An address proved by a code, and a Google
// account whose address Google has verified, are the same mailbox, so both reach the same account. Microsoft's address is not checked by
// Microsoft, so it never joins an account this way. Only one-way codes of addresses are kept in key names, never the address itself.
import { mailKey } from './start.js';
import { countGet, countSet, edgeGet, edgePut } from './edgecache.js';

export const CODE_MS = 10 * 60 * 1000, BAD_MAX = 10, SENDS_MAX = 5;
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = t => new TextDecoder().decode(Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
async function mac(key, data) { const k = await crypto.subtle.importKey('raw', enc.encode('email-code:' + key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))); }
const same = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export const okAddress = e => /^[^@\s<>"',;]{1,64}@[^@\s<>"',;]{1,190}\.[a-z]{2,}$/i.test(String(e || '').trim());
const hashOf = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const acctKey = async email => { const mk = mailKey(email); return mk ? 'acct:' + await hashOf('acct:' + mk) : ''; };
export const emailUid = async email => 'email:' + (await hashOf('uid:' + mailKey(email))).slice(0, 32);

export async function challenge(key, email, now = Date.now()) {
  const body = b64u(enc.encode(JSON.stringify({ m: String(email).trim(), e: now + CODE_MS, n: b64u(crypto.getRandomValues(new Uint8Array(9))) })));
  return body + '.' + b64u(await mac(key, 'ch|' + body));
}
export async function readChallenge(key, ch, now = Date.now()) {
  const [body, sig] = String(ch || '').split('.'); if (!body || !sig || !same(b64u(await mac(key, 'ch|' + body)), sig)) return null;
  try { const c = JSON.parse(unb64(body)); return okAddress(c.m) && c.e > now ? { email: c.m, exp: c.e, nonce: c.n } : null; } catch (e) { return null; }
}
export async function codeOf(key, ch) { const h = await mac(key, 'code|' + ch); return String(((h[0] << 24 | h[1] << 16 | h[2] << 8 | h[3]) >>> 0) % 1000000).padStart(6, '0'); }

// h: { key, mail(to, code, lang) → true/false/null, overCap(kind) → true when this address (IP) is over its hourly cap }
export async function emailStart(env, body, h) {
  const email = String(body?.email || '').trim().slice(0, 254); if (!okAddress(email)) return [400, { error: 'check the email address' }];
  if (h.overCap('email-code')) return [429, { error: 'too many requests, try again later' }];
  const hr = Math.floor(Date.now() / 36e5), ck = 'esend/' + (await hashOf('s:' + mailKey(email))).slice(0, 24) + '/' + hr, n = await countGet(ck);
  if (n >= SENDS_MAX) return [429, { error: 'too many codes for this address; try again in an hour' }];
  const ch = await challenge(h.key, email), sent = await h.mail(email, await codeOf(h.key, ch), String(body?.lang || 'en').slice(0, 5));
  if (!sent) return [502, { error: 'the code could not be emailed; try again' }];
  await countSet(ck, n + 1, 3600);
  return [200, { ch, sent: true }];
}
// answers [status, body]; on success body.u is the person to sign in (worker.js makes the session and the account record)
export async function emailVerify(env, body, h) {
  const kv = env.AMOVA, c = await readChallenge(h.key, body?.ch); if (!c) return [401, { error: 'the code has expired; send a new one', expired: true }];
  if (h.overCap('email-verify')) return [429, { error: 'too many requests, try again later' }];
  const bk = 'acode:' + (await hashOf('b:' + mailKey(c.email))).slice(0, 32), b0 = JSON.parse(await kv.get(bk) || 'null'), bad = b0 && Date.now() - b0.at < 36e5 ? +b0.n || 0 : 0;   // the count starts again an hour after the first wrong code
  if (bad >= BAD_MAX) return [429, { error: 'too many wrong codes; try again in an hour' }];
  const used = 'eused/' + c.nonce; if (await edgeGet(used)) return [401, { error: 'this code was already used; send a new one', expired: true }];
  if (!same(await codeOf(h.key, body.ch), String(body?.code || '').replace(/\D/g, ''))) { await kv.put(bk, JSON.stringify({ n: bad + 1, at: bad ? b0.at : Date.now() }), { expirationTtl: 3600 }).catch(() => {}); return [401, { error: 'wrong code', left: Math.max(0, BAD_MAX - bad - 1) }]; }
  await edgePut(used, '1', Math.ceil(CODE_MS / 1000) + 60);
  const ak = await acctKey(c.email), had = await kv.get(ak), id = had || await emailUid(c.email);
  return [200, { u: { id, email: c.email, name: c.email.split('@')[0], picture: '', via: 'email' }, acct: had ? '' : ak }];
}
// Google: the account an address already belongs to. An email account made first is joined when Google says the address is verified;
// an address seen for the first time is recorded for the Google account (one write, once), so a later code sign-in reaches it too.
export async function googleAccount(env, u) {
  if (!u?.email || u.verified !== true || !String(u.id).startsWith('google:')) return { id: u.id, acct: '' };
  const ak = await acctKey(u.email); if (!ak) return { id: u.id, acct: '' };
  const [had, mine] = await Promise.all([env.AMOVA.get(ak), env.AMOVA.get('user:' + u.id)]);
  // made with a code first: the same mailbox, so the same account. A Google account that already has its own record keeps it (its trips are
  // there); the address then points to it. Addresses of accounts made before email sign-up are recorded before it opens (tools/acctfill.mjs).
  if (had && had.startsWith('email:') && !mine) return { id: had, acct: '' };
  return { id: u.id, acct: had === u.id ? '' : ak };
}
