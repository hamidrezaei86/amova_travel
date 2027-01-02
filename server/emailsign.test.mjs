// Sign in with an email address and a one-time code (emailsign.js), without the network: node server/emailsign.test.mjs
import assert from 'node:assert/strict';

let now = Date.UTC(2027, 0, 2, 12); Date.now = () => now;
const store = new Map(); let puts = 0, dels = 0;
const W = []; const AMOVA = { get: async k => store.get(k) ?? null, put: async (k, v) => { puts++; W.push(k); store.set(k, v); }, delete: async k => { dels++; store.delete(k); }, list: async () => ({ keys: [] }) };
const { EmailGate } = await import('./emailsign.js');
const gates = new Map(), fakeState = () => { const m = new Map(); let alarm = 0; return { storage: { get: async k => m.get(k), put: async (k, v) => { m.set(k, structuredClone(v)); }, deleteAll: async () => m.clear(), setAlarm: async t => { alarm = t; } }, get alarm() { return alarm; } }; };
const GATE = { idFromName: n => n, get: id => ({ fetch: async (u, init) => { if (!gates.has(id)) gates.set(id, new EmailGate(fakeState())); return gates.get(id).fetch(new Request(u, init)); } }) };
const env = { AMOVA, GATE, RESEND_KEY: 'test', SESSION_KEY: 'test-session-key' };
const sent = [], google = { sub: '111', email: 'sam.rivera@gmail.com', email_verified: true, name: 'Sam Rivera', picture: 'https://p/x.png' };
globalThis.fetch = async (u, init = {}) => { u = String(u);
  if (u.startsWith('https://api.resend.com/emails')) { sent.push(JSON.parse(init.body)); return new Response('{"id":"x"}', { status: 200 }); }
  if (u.startsWith('https://oauth2.googleapis.com/tokeninfo')) return new Response(JSON.stringify({ aud: '233536196878-843has094vmppelok2i589uvv33ub158.apps.googleusercontent.com' }));
  if (u.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) return new Response(JSON.stringify(google));
  return new Response('{}', { status: 404 }); };
const w = (await import('./worker.js')).default;
let ip = 1;
const hit = async (path, body, { auth, method = 'POST', addr } = {}) => { const wait = [];
  const r = await w.fetch(new Request('https://api.amovatravel.com' + path, { method, headers: { 'Content-Type': 'application/json', Origin: 'https://amovatravel.com', 'CF-Connecting-IP': addr || '10.0.0.' + ip, ...(auth ? { Authorization: 'Bearer ' + auth } : {}) }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil: p => wait.push(p) });
  await Promise.all(wait); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const lastCode = () => /(\d{6})/.exec(sent.at(-1).text)[1];
const codeSignIn = async (email, code) => { ip++; const s = await hit('/auth/email/start', { email, lang: 'en' }); assert.equal(s.status, 200, JSON.stringify(s.j)); return hit('/auth/email/verify', { ch: s.j.ch, code: code ?? lastCode() }); };

// a bad address is refused before anything is sent
assert.equal((await hit('/auth/email/start', { email: 'not-an-address' })).status, 400); assert.equal(sent.length, 0);

// a new person: a code is emailed from support@, and only the code signs them in
await hit('/me', null, { method: 'GET' });   // warm-up
puts = 0; dels = 0; W.length = 0;
const s1 = await hit('/auth/email/start', { email: 'Lee.Park@example.com', lang: 'fr' });
assert.equal(s1.status, 200); assert.ok(s1.j.ch); assert.equal(sent.length, 1);
assert.match(sent[0].from, /support@amovatravel\.com/); assert.deepEqual(sent[0].to, ['Lee.Park@example.com']); assert.match(sent[0].subject, /^Votre code de connexion Amova: \d{6}$/);
assert.ok(!JSON.stringify([...store.keys()]).includes('example'), 'no address in any key name');
const code = lastCode(), wrong = String((+code + 1) % 1e6).padStart(6, '0');
let v = await hit('/auth/email/verify', { ch: s1.j.ch, code: wrong }); assert.equal(v.status, 401); assert.equal(v.j.error, 'wrong code');
v = await hit('/auth/email/verify', { ch: s1.j.ch.replace(/.$/, c => c === 'A' ? 'B' : 'A'), code }); assert.equal(v.status, 401, 'a changed challenge is refused');
v = await hit('/auth/email/verify', { ch: s1.j.ch, code }); assert.equal(v.status, 200, JSON.stringify(v.j));
const lee = v.j.session; assert.ok(lee); assert.match(v.j.user.id, /^email:[\w-]{32}$/); assert.equal(v.j.user.email, 'Lee.Park@example.com'); assert.equal(v.j.new, true); assert.equal(v.j.user.via, undefined);
const rec = JSON.parse(store.get('user:' + v.j.user.id)); assert.ok(rec.founding); assert.ok(rec.freeUntil > now + 180 * 864e5);
assert.ok(sent.some(m => /Welcome to Amova Travel/.test(m.subject)), 'the welcome email goes as after Google');
const writes = W.filter(k => !k.startsWith('use:')).length + dels;   // the usage counter is buffered in the edge cache on Cloudflare (usage.test.mjs), so it isn't this sign-up's cost console.log('KV writes for one email sign-up (one wrong try included):', writes, W.map(k => k.split(':')[0]).join(' '));
assert.ok(writes <= 5, 'one email sign-up stays within 5 KV writes, a wrong code costs none: ' + writes);

// the trip saved on one device opens on another with a new code
const trip = { v: 2, cities: [{ id: 'c1', name: 'Rome' }], places: [], settings: {} };
assert.equal((await hit('/me/trip', { trip }, { auth: lee, method: 'PUT' })).status, 200);
const lee2 = (await codeSignIn('lee.park@example.com')).j;
assert.equal(lee2.user.id, v.j.user.id, 'the same mailbox written differently is the same account'); assert.equal(lee2.new, false);
const got = await hit('/me/trip', null, { auth: lee2.session, method: 'GET' }); assert.equal(got.j.trip?.cities?.[0]?.name, 'Rome');

// a code works once (from any data centre) and ends after 10 minutes
{ const s = await hit('/auth/email/start', { email: 'lee.park@example.com' }), c = lastCode();
  assert.equal((await hit('/auth/email/verify', { ch: s.j.ch, code: c })).status, 200);
  const again = await hit('/auth/email/verify', { ch: s.j.ch, code: c }); assert.equal(again.status, 401); assert.ok(again.j.expired);
  const s2 = await hit('/auth/email/start', { email: 'lee.park@example.com' }), c2 = lastCode(); now += 11 * 6e4;
  const late = await hit('/auth/email/verify', { ch: s2.j.ch, code: c2 }); assert.equal(late.status, 401); assert.ok(late.j.expired); }

// at most 5 codes an hour to one address
{ now += 36e5; ip++; let st; for (let i = 0; i < 6; i++) { ip++; st = await hit('/auth/email/start', { email: 'flood@example.com' }); if (i < 5) assert.equal(st.status, 200); }
  assert.equal(st.status, 429); }
// at most 5 codes an hour and 15 a day from one connection (a whole IPv6 /64 counts as one)
{ now += 36e5; let st, n = 0; for (let i = 0; i < 6; i++) { st = await hit('/auth/email/start', { email: `p${i}@example.com` }, { addr: '10.9.9.9' }); if (st.status === 200) n++; } assert.equal(n, 5); assert.equal(st.status, 429);
  n = 0; for (let i = 0; i < 6; i++) { st = await hit('/auth/email/start', { email: `q${i}@example.com` }, { addr: '2001:db8:1:2:' + i + '::9' }); if (st.status === 200) n++; } assert.equal(n, 5, 'one /64');
  for (let h = 0; h < 3; h++) { now += 36e5; for (let i = 0; i < 5; i++) st = await hit('/auth/email/start', { email: `r${h}${i}@example.com` }, { addr: '10.9.9.9' }); } assert.equal(st.status, 429, '15 a day'); }
// only Amova's pages can start one
{ const r = await w.fetch(new Request('https://api.amovatravel.com/auth/email/start', { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://evil.example' }, body: JSON.stringify({ email: 'x@example.com' }) }), env, { waitUntil() {} }); assert.equal(r.status, 403); }

// one code gets 5 tries; 10 wrong codes an hour stop that address, even with a right code, from other connections and with no KV write
{ now += 36e5; W.length = 0; const chs = [];
  for (let k = 0; k < 2; k++) { ip++; const s = await hit('/auth/email/start', { email: 'guess@example.com' }); chs.push([s.j.ch, lastCode()]); }
  const bad = c => String((+c + 7) % 1e6).padStart(6, '0');
  for (let i = 0; i < 5; i++) { ip++; assert.equal((await hit('/auth/email/verify', { ch: chs[0][0], code: bad(chs[0][1]) })).status, 401); }
  ip++; const sixth = await hit('/auth/email/verify', { ch: chs[0][0], code: chs[0][1] }); assert.equal(sixth.status, 401, 'a 6th try on one code fails even when right'); assert.ok(sixth.j.expired);
  for (let i = 0; i < 5; i++) { ip++; assert.equal((await hit('/auth/email/verify', { ch: chs[1][0], code: bad(chs[1][1]) })).status, 401); }
  ip++; const s3 = await hit('/auth/email/start', { email: 'guess@example.com' }), c3 = lastCode();
  ip++; const r = await hit('/auth/email/verify', { ch: s3.j.ch, code: c3 }); assert.equal(r.status, 429, 'locked after 10 wrong codes'); assert.deepEqual(W.filter(k => !/^(mail|use):/.test(k)), [], 'wrong codes cost no KV write (only the monthly email count for the codes sent)');
  now += 36e5 + 1000; ip++; const s4 = await hit('/auth/email/start', { email: 'guess@example.com' }); ip++; assert.equal((await hit('/auth/email/verify', { ch: s4.j.ch, code: lastCode() })).status, 200, "an hour later it works again"); }

// all code emails together stop at 60 a day
{ now = Date.UTC(2027, 0, 5, 12); let st, n = 0; for (let i = 0; i < 70; i++) { ip++; st = await hit('/auth/email/start', { email: `d${i}@example.net` }); if (st.status === 200) n++; } assert.equal(n, 60); assert.equal(st.status, 429); assert.ok(st.j.day); now += 864e5; }

// without the gate, email sign-in is busy and never signs in unchecked
{ const s = await hit('/auth/email/start', { email: 'nogate@example.com' }), c = lastCode(); delete env.GATE;
  assert.equal((await hit('/auth/email/verify', { ch: s.j.ch, code: c })).status, 503); assert.equal((await hit('/auth/email/start', { email: 'nogate@example.com' })).status, 503); env.GATE = GATE; }

// a+tag@ is another mailbox outside Gmail: another account
{ const a = (await codeSignIn('pat@corp.example')).j, b = (await codeSignIn('pat+x@corp.example')).j; assert.notEqual(a.user.id, b.user.id);
  const c = (await codeSignIn('PAT@Corp.Example')).j; assert.equal(c.user.id, a.user.id, 'capitals are the same mailbox'); }

// an unverified Google address is kept but marked, so it can't count as the owner's
{ Object.assign(google, { sub: '555', email: 'hamid@nexenbiosystems.com', email_verified: false }); const g = await hit('/auth', { provider: 'google', token: 't' }); assert.equal(JSON.parse(store.get('user:google:555')).unverified, true); Object.assign(google, { sub: '111', email: 'sam.rivera@gmail.com', email_verified: true }); }

// Google with a verified address records it, so a later code sign-in reaches the same Google account
{ const g = await hit('/auth', { provider: 'google', token: 't' }); assert.equal(g.status, 200); assert.equal(g.j.user.id, 'google:111'); assert.equal(g.j.user.verified, undefined);
  const e = (await codeSignIn('samrivera@gmail.com')).j; assert.equal(e.user.id, 'google:111', 'Gmail dots don\'t make another account'); assert.equal(e.user.name, 'Sam Rivera', 'keeps the Google name'); }

// an email account made first is joined by Google sign-in with the same verified address; an unverified one is not
{ Object.assign(google, { sub: '222', email: 'alex@example.org', name: 'Alex' });
  const e = (await codeSignIn('alex@example.org')).j; assert.match(e.user.id, /^email:/);
  const g = await hit('/auth', { provider: 'google', token: 't' }); assert.equal(g.j.user.id, e.user.id, 'same mailbox, same account'); assert.equal(g.j.new, false);
  Object.assign(google, { sub: '333', email: 'kim@example.org', email_verified: false });
  const e2 = (await codeSignIn('kim@example.org')).j, g2 = await hit('/auth', { provider: 'google', token: 't' }); assert.equal(g2.j.user.id, 'google:333'); assert.notEqual(e2.user.id, 'google:333'); }

// a Google account that already has its own record keeps it, even if an email account took the address first
{ Object.assign(google, { sub: '444', email: 'old@example.org', email_verified: true }); store.set('user:google:444', JSON.stringify({ id: 'google:444', email: 'old@example.org', since: 1 }));
  const e = (await codeSignIn('old@example.org')).j; assert.match(e.user.id, /^email:/);
  const g = await hit('/auth', { provider: 'google', token: 't' }); assert.equal(g.j.user.id, 'google:444');
  assert.equal((await codeSignIn('old@example.org')).j.user.id, 'google:444', 'the address now leads to the Google account'); }

// deleting the account removes the address's pointer too
{ const e = (await codeSignIn('gone@example.org')).j; assert.equal((await hit('/me', null, { auth: e.session, method: 'DELETE' })).status, 200);
  assert.ok(![...store.entries()].some(([k, val]) => k.startsWith('acct:') && val === e.user.id)); }

console.log('email sign-in: all checks passed');
