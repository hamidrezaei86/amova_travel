// Checks Share > invite by email without the network: node server/invitemail.test.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import worker from './worker.js';
import { inviteEmail, hasLink, fullName, cleanEmail, sameBox, tidy, INVITE_POSTAL, IM, LANGS } from './invitemail.js';

const kv = new Map(), sent = []; let mailOk = true, dns = { Status: 0, Answer: [{ type: 15, data: '10 mx.example.' }] };
const mk = extra => ({ SESSION_KEY: 'k', RESEND_KEY: 'r', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [] }) }, ...extra });
const env = mk({ INVITE_POSTAL_TEST: 'PO Box 1, Testville' });
globalThis.fetch = async (url, o) => { if (String(url).includes('cloudflare-dns.com')) return new Response(JSON.stringify(dns)); if (String(url) === 'https://api.resend.com/emails') { if (!mailOk) return new Response('{}', { status: 500 }); sent.push({ ...JSON.parse(o.body), key: o.headers['Idempotency-Key'] }); return new Response('{"id":"1"}'); } throw new Error('unexpected fetch ' + url); };
const auth = uid => { const exp = Math.floor(Date.now() / 1000) + 3600, sig = createHmac('sha256', 'k').update(encodeURIComponent(uid) + '.' + exp).digest('base64url'); return `Bearer ${encodeURIComponent(uid)}.${exp}.${sig}`; };
let ip = 0;
const raw = (method, path, uid, body, h = {}, e = env) => worker.fetch(new Request('https://api.example' + path, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: { Origin: 'https://amovatravel.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.' + (++ip % 250), ...(uid ? { Authorization: auth(uid) } : {}), ...h } }), e, { waitUntil() {} });
const call = async (...a) => { const r = await raw(...a); return [r.status, await r.json()]; };
const user = (id, name, email) => kv.set('user:' + id, JSON.stringify({ id, name, email, since: Date.now() - 1e9 }));
const inv = (uid, email, note = 'Come along', more = {}, e) => call('POST', '/me/invite/email', uid, { email, note, ...more }, {}, e);
user('g:a', 'Sam Rivera', 'sam@example.com');

// off until a mailing address is set: nothing is sent and the app keeps the plain Share
if (!INVITE_POSTAL) { const off = mk({}); let [s, j] = await inv('g:a', 'pat@example.com', '', {}, off); assert.deepEqual([s, j.why], [503, 'off']); [s, j] = await call('GET', '/me/invite', 'g:a', undefined, {}, off); assert.equal(j.mail, undefined); assert.ok(j.link); }
{ const [s, j] = await inv('g:a', 'pat@example.com', '', {}, mk({ INVITE_POSTAL_TEST: 'x', INVITE_MAIL: 'off' })); assert.deepEqual([s, j.why], [503, 'off']); }
assert.equal(sent.length, 0);

// signed-in people only, from Amova's own pages only
assert.equal((await inv(undefined, 'pat@example.com'))[0], 401);
assert.equal((await raw('POST', '/me/invite/email', 'g:a', { email: 'pat@example.com' }, { Origin: 'https://evil.example' })).status, 403);
let [s, j] = await call('GET', '/me/invite', 'g:a'); assert.deepEqual([j.mail, j.from], [true, 'Sam Rivera']); const link = j.link;

// addresses
for (const bad of ['', 'x', 'a@b', 'a b@example.com', 'a@example.com,b@example.com', 'a@example.com\nBcc: c@example.com', '"x"@example.com', '<a@example.com>', 'noreply@example.com', 'postmaster@example.com', 'support@amovatravel.com', '.a@example.com', ['a@example.com', 'b@example.com'], { a: 1 }]) { [s, j] = await inv('g:a', bad); assert.deepEqual([s, j.why], [400, 'email'], JSON.stringify(bad)); }
[s, j] = await inv('g:a', 'SAM+x@example.com'); assert.equal(j.why, 'self');
dns = { Status: 3 }; [s, j] = await inv('g:a', 'pat@no-such-domain.example'); assert.equal(j.why, 'email'); dns = { Status: 0, Answer: [{ type: 15, data: '0 .' }] }; [s, j] = await inv('g:a', 'pat@nomail.example'); assert.equal(j.why, 'email'); dns = { Status: 0, Answer: [{ type: 15, data: '10 mx.' }] };
assert.equal(sameBox('p.a.t+news@gmail.com'), 'pat@gmail.com'); assert.equal(sameBox('p.a@example.com'), 'p.a@example.com'); assert.equal(cleanEmail(' Pat@Example.COM '), 'pat@example.com');

// links in the note
for (const l of ['see http://x.example/a', 'www.foo.bar', 'go to evil.com now', 'evil . com', 'bit.ly/abc', 'hxxps://a.b', 'mail me x@y.example', 'EVIL.COM', 'ｅｖｉｌ．ｃｏｍ', 'foo.zip/a', 'evil\u200D.com', 'evil\u00AD.com', 'evil\u034F.com', 'evil.c\u200Com', 'www\u200D.evil.zz', 'EVIL.com', 'evil。com']) assert.ok(hasLink(l), l);
for (const l of ["Let's go to St. Moritz. It's lovely!", 'Lisbon, 3 nights. What do you think?', 'Meet at 9.30, bring 2.5 kg', 'سلام، بیا با هم برویم.', 'Nice.Then we eat', 'And/or Rome', 'We loved it. Live music every night!', 'Paris was great. Top of my list is Rome.', "C'est bon. De mon côté, j'arrive.", 'Me encantó. De verdad, míralo.', 'سفر عالی بود. app خوبی است', 'Awww. That trip!', 'Nice.Rome/Paris', 'كانت رحلة رائعة. تعال معنا!', 'So good...top hotel']) assert.ok(!hasLink(l), l);
[s, j] = await inv('g:a', 'pat@example.com', 'click evil.com'); assert.deepEqual([s, j.why], [400, 'link']);
[s, j] = await inv('g:a', 'pat@example.com', 'x'.repeat(900)); assert.equal(j.why, 'long');

// names
assert.equal(fullName('Amova Security Team'), ''); assert.equal(fullName('Ma. De Leon'), 'Ma. De Leon'); assert.equal(fullName('Dr. Ai Tanaka'), 'Dr. Ai Tanaka');
for (const n of ['Nice.Rome/Paris', 'great.Top', 'evil\u200D.Com']) { const m = inviteEmail({ name: 'Dr. Sam Rivera', note: n, link: 'L', stop: 'S', postal: 'P' }); assert.ok(!/\.(Rome|Top|Com)/.test(m.html + m.text), n); assert.ok(m.html.includes('A note from <bdi>Dr. Sam Rivera')); }
assert.equal(fullName('Sam'), ''); assert.equal(fullName('sam@example.com'), ''); assert.equal(fullName('Win at evil.com'), ''); assert.equal(fullName('  Sam   Rivera '), 'Sam Rivera'); assert.equal(fullName('رضا احمدی'), 'رضا احمدی'); assert.equal(fullName('<b>Sam</b> R'), '');
user('g:one', 'Sam', 'one@example.com'); [s, j] = await inv('g:one', 'kim@example.com'); assert.equal(j.why, 'name');
[s, j] = await inv('g:one', 'kim@example.com', 'Hi', { name: 'Sam Lee' }); assert.equal(s, 200); assert.match(sent.at(-1).subject, /^Sam Lee invited/);
[s, j] = await inv('g:a', 'lee@example.com', 'Hi', { name: 'Someone Else' }); assert.equal(s, 200); assert.match(sent.at(-1).subject, /^Sam Rivera invited/);   // the account's own full name always wins

// a good one
kv.delete('imu:g:a'); sent.length = 0;
[s, j] = await inv('g:a', 'Pat.Doe+x@Example.com', 'Hello <b>Pat</b> & co\u202E\nSecond line <script>alert(1)</script>'); assert.equal(s, 200);
{ const m = sent[0]; assert.deepEqual(m.to, ['pat.doe+x@example.com']); assert.equal(m.from, 'Amova Travel <support@amovatravel.com>'); assert.equal(m.reply_to, 'support@amovatravel.com');
  assert.ok(m.html.includes('Hello &lt;b&gt;Pat&lt;/b&gt; &amp; co<br>Second line &lt;script&gt;')); assert.ok(!/<script|\u202E/.test(m.html)); assert.ok(!m.html.includes('sam@example.com') && !m.text.includes('sam@example.com'));
  assert.equal(m.html.split(link).length, 2); assert.ok(m.html.includes('PO Box 1, Testville') && m.text.includes('PO Box 1, Testville')); assert.ok(!/\$|free|credit|1500 Fern|Hamid/i.test(m.html + m.text)); assert.match(m.headers['List-Unsubscribe'], /invite-mail\/stop/); assert.ok(m.key); }
for (const [k, v] of kv) assert.ok(k.startsWith('user:') || !/pat|lee@|kim@/i.test(k + v), 'the address must not be stored: ' + k);

// one invitation per person, whoever asks, whatever the spelling
user('g:b', 'Kim Park', 'kp@example.com'); [s, j] = await inv('g:b', 'pat.doe@example.com'); assert.deepEqual([s, j.why], [409, 'taken']); assert.equal(sent.length, 1);

// stop: opening the link changes nothing, the button does; the same for the mail app's one-click
const stopOf = m => new URL(/<(.+)>/.exec(m.headers['List-Unsubscribe'])[1]);
[s, j] = await inv('g:b', 'max@example.com', 'Hi', { lang: 'fa' }); assert.equal(s, 200); assert.ok(sent.at(-1).html.includes('dir="rtl"'));
{ const u = stopOf(sent.at(-1)), q = u.pathname + u.search, id = 'ima:' + u.searchParams.get('a'); assert.ok(JSON.parse(kv.get(id)).at);
  let r = await raw('GET', q); assert.equal(r.status, 200); assert.match(await r.text(), /<form method="post">/); assert.ok(JSON.parse(kv.get(id)).at);
  r = await raw('POST', q.replace(/t=./, 't=_'), undefined, 'x', { Origin: '' }); assert.ok(JSON.parse(kv.get(id)).at, 'a wrong signature stops nothing');
  r = await raw('POST', q, undefined, 'List-Unsubscribe=One-Click', { Origin: '', 'Content-Type': 'application/x-www-form-urlencoded' }); assert.equal(r.status, 200); assert.ok(JSON.parse(kv.get(id)).x);
  [s, j] = await inv('g:a', 'max@example.com'); assert.equal(j.why, 'taken'); }

// a failed send counts for nothing
user('g:f', 'Fay Fail', 'f@example.com'); mailOk = false; const before = kv.size; [s, j] = await inv('g:a', 'zoe@example.com'); assert.deepEqual([s, j.why], [502, 'send']); assert.equal(kv.size, before); for (let i = 0; i < 6; i++) await inv('g:f', 'zoe@example.com'); mailOk = true;
[s, j] = await inv('g:f', 'zoe@example.com'); assert.equal(s, 200, 'failed sends use up nothing');
// the month's counter failing after the email went out is not a failed send, and no second email follows
{ const put = env.AMOVA.put, n = sent.length; env.AMOVA.put = async (k, v) => { if (k.startsWith('mail:') || k.startsWith('imu:') || k.startsWith('imd:')) throw new Error('429'); return put(k, v); }; [s, j] = await inv('g:f', 'yan@example.com'); assert.equal(s, 200); [s, j] = await inv('g:a', 'yan@example.com'); assert.equal(j.why, 'taken'); assert.equal(sent.length, n + 1);
  env.AMOVA.put = async () => { throw new Error('day used up'); }; [s, j] = await inv('g:f', 'uma@example.com'); assert.deepEqual([s, j.why], [503, 'send']); assert.equal(sent.length, n + 1, 'nothing goes out that could not be written down'); env.AMOVA.put = put; }
// no answer from the mail service: it may have gone, so it is never sent again
{ const f = globalThis.fetch; globalThis.fetch = async u => { if (String(u).includes('resend')) throw new Error('timeout'); return f(u); }; [s, j] = await inv('g:f', 'vic@example.com'); assert.equal(j.why, 'unsure'); globalThis.fetch = f; [s, j] = await inv('g:f', 'vic@example.com'); assert.equal(j.why, 'taken'); }
// a deleted account's old session sends nothing
[s, j] = await inv('g:gone', 'ned@example.com', 'Hi', { name: 'Sam Lee' }); assert.equal(s, 401);

// pressing stop again writes nothing more; when storage fails the person is told
{ const u = stopOf(sent.at(-1)), q = u.pathname + u.search, put = env.AMOVA.put; let w = 0; env.AMOVA.put = async (k, v) => { if (k.startsWith('ima:')) w++; return put(k, v); }; for (let i = 0; i < 5; i++) await raw('POST', q); assert.equal(w, 1);
  const u2 = stopOf(sent.at(-2)); env.AMOVA.put = async () => { throw new Error('x'); }; const r = await raw('POST', u2.pathname + u2.search); assert.equal(r.status, 503); assert.match(await r.text(), /didn&#39;t work/); env.AMOVA.put = put; }

// limits: per day, per 30 days, everyone, and the month's email allowance
const day = new Date().toISOString().slice(0, 10), H = 36e5;
user('g:d', 'Dee Day', 'd@example.com'); kv.set('imu:g:d', JSON.stringify(Array.from({ length: IM.day }, (_, i) => Date.now() - 1 * H + i))); [s, j] = await inv('g:d', 'q1@example.com'); assert.deepEqual([s, j.why], [429, 'day']);
kv.set('imu:g:d', JSON.stringify(Array.from({ length: IM.day }, (_, i) => Date.now() - 25 * H + i))); [s, j] = await inv('g:d', 'q2@example.com'); assert.equal(s, 200);
kv.set('imu:g:d', JSON.stringify(Array.from({ length: IM.month }, (_, i) => Date.now() - 48 * H + i))); [s, j] = await inv('g:d', 'q3@example.com'); assert.equal(j.why, 'month');
kv.set('imd:' + day, String(IM.all)); [s, j] = await inv('g:b', 'q4@example.com'); assert.equal(j.why, 'busy'); kv.set('imd:' + day, '0');
kv.set('mail:' + day.slice(0, 7), String(IM.monthMail)); [s, j] = await inv('g:b', 'q5@example.com'); assert.equal(j.why, 'busy'); kv.delete('mail:' + day.slice(0, 7));
user('g:r', 'Rae Race', 'r@example.com'); { const n = sent.length, all = await Promise.all([...Array(12)].map((_, i) => inv('g:r', `r${i}@example.com`))); assert.equal(all.filter(x => x[0] === 200).length, IM.day); assert.equal(sent.length - n, IM.day); }   // twelve at the same moment: five go

// every language: complete, the button's link once, no money words, no address of the inviter
for (const lang of LANGS) for (const note of ['', 'Hi']) { const m = inviteEmail({ name: 'Sam Rivera', note, link: 'https://amovatravel.com/?inv=1a2b3c4d', stop: 'https://api.example/s', lang, postal: 'P' }); assert.ok(!/undefined|\[object/.test(m.html + m.text + m.subject), lang); assert.ok(m.subject.includes('Sam Rivera')); assert.equal(m.html.includes('im-note" style'), !!note); }
assert.equal(tidy('می\u200Cروم', 50), 'می\u200Cروم');
assert.equal(fullName('王小明'), '王小明'); assert.equal(fullName('王'), ''); assert.equal(fullName('Sam'), '');   // Chinese names have no space
console.log('invite email: all checks passed');
