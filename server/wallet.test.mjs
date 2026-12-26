// Checks the wallet and invitation links without the network: node server/wallet.test.mjs
// While WALLET_ON is false (until the owner's yes): links and referrals work and are recorded, but no credit is ever written.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import worker from './worker.js';

const kv = new Map();
const env = { SESSION_KEY: 'k',
  AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [] }) } };
globalThis.fetch = async url => { throw new Error('unexpected fetch ' + url); };
const authFor = uid => { const exp = Math.floor(Date.now() / 1000) + 3600, sig = createHmac('sha256', 'k').update(encodeURIComponent(uid) + '.' + exp).digest('base64url'); return `Bearer ${encodeURIComponent(uid)}.${exp}.${sig}`; };
let ip = 0;
const call = async (method, path, uid, body) => {
  const r = await worker.fetch(new Request('https://api.example' + path, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Origin: 'https://amovatravel.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '7.7.7.' + (++ip % 250), ...(uid ? { Authorization: authFor(uid) } : {}) } }), env, { waitUntil() {} });
  return [r.status, await r.json()];
};
const trip = (cities = [{ name: 'Rome', nights: 2 }]) => ({ v: 2, cities, places: [] });
const A = 'google:inviter', B = 'google:newfriend', C = 'microsoft:another', OLD = 'google:oldtimer';
kv.set('user:' + A, JSON.stringify({ id: A, since: Date.now() - 90 * 864e5 }));
kv.set('user:' + B, JSON.stringify({ id: B, since: Date.now() - 3600e3 }));
kv.set('user:' + C, JSON.stringify({ id: C, since: Date.now() - 60e3 }));
kv.set('user:' + OLD, JSON.stringify({ id: OLD, since: Date.now() - 30 * 864e5 }));

// signed out: no invitation
let [s, j] = await call('GET', '/me/invite');
assert.equal(s, 401);

// the inviter's code and link: 8 hex characters, the same on every call, and looked up through refcode:
[s, j] = await call('GET', '/me/invite', A);
assert.equal(s, 200);
assert.match(j.code, /^[0-9a-f]{8}$/);
assert.equal(j.link, 'https://amovatravel.com/?ref=' + j.code);
assert.deepEqual([j.invited, j.rewarded, j.cents, j.max, j.paused, j.cashout, j.on], [0, 0, 0, 10, false, false, false]);
assert.equal(j.each, 500);
assert.equal(kv.get('refcode:' + j.code), A);
const code = j.code;
[s, j] = await call('GET', '/me/invite', A); assert.equal(j.code, code);

// self-referral is refused
[s, j] = await call('POST', '/me/ref', A, { code });
assert.equal(s, 200); assert.equal(j.ok, false); assert.equal(j.why, 'self');
assert.equal(kv.get('ref:' + A), undefined);

// bad and unknown codes
[s, j] = await call('POST', '/me/ref', B, { code: 'zz<script>' }); assert.equal(j.ok, false); assert.equal(j.why, 'bad code');
[s, j] = await call('POST', '/me/ref', B, { code: '0000aaaa' }); assert.equal(j.ok, false); assert.equal(j.why, 'unknown');
[s, j] = await call('POST', '/me/ref', undefined, { code }); assert.equal(s, 401);

// an account that is not new is not counted as invited
[s, j] = await call('POST', '/me/ref', OLD, { code }); assert.equal(j.ok, false); assert.equal(j.why, 'not new');

// a new account is recorded once, and the inviter's invited count goes up
[s, j] = await call('POST', '/me/ref', B, { code });
assert.equal(s, 200); assert.equal(j.ok, true);
assert.equal(JSON.parse(kv.get('ref:' + B)).by, A);
[s, j] = await call('POST', '/me/ref', B, { code });   // the same call again: no change (idempotent)
assert.equal(j.ok, true); assert.equal(j.already, true);
[s, j] = await call('GET', '/me/invite', A); assert.equal(j.invited, 1);

// double referral: another inviter's link can't take over an account already invited
[s, j] = await call('GET', '/me/invite', C); const codeC = j.code;
[s, j] = await call('POST', '/me/ref', B, { code: codeC });
assert.equal(j.ok, false); assert.equal(j.why, 'already');
assert.equal(JSON.parse(kv.get('ref:' + B)).by, A);
// and the invited person can't invite their own inviter back
kv.set('user:' + A, JSON.stringify({ id: A, since: Date.now() - 60e3 }));
[s, j] = await call('GET', '/me/invite', B); const codeB = j.code;
[s, j] = await call('POST', '/me/ref', A, { code: codeB }); assert.equal(j.ok, false); assert.equal(j.why, 'loop');

// the invited person saves a trip: the save answers exactly as before, and with WALLET_ON false nothing is credited
[s, j] = await call('PUT', '/me/trip', B, { trip: trip(), updated: Date.now() });
assert.equal(s, 200); assert.deepEqual(j, { ok: true });
assert.equal(kv.get('refdone:' + B), undefined);
assert.equal(kv.get('walall'), undefined);
assert.equal(JSON.parse(kv.get('refpend:' + B)).by, A);   // kept so a later turn-on could pay it
[s, j] = await call('PUT', '/me/trips', B, { trips: [{ id: 't1', trip: trip() }], updated: Date.now() });
assert.equal(s, 200); assert.deepEqual(j, { ok: true });
[s, j] = await call('GET', '/me/invite', A);
assert.deepEqual([j.invited, j.rewarded, j.cents, j.on], [1, 0, 0, false]);
const w = JSON.parse(kv.get('wal:' + A)); assert.equal(w.cents, 0); assert.deepEqual(w.log, []);

// an account that saved a trip before telling its link is recorded the same way, still with no credit
[s, j] = await call('PUT', '/me/trip', C, { trip: trip(), updated: Date.now() }); assert.deepEqual(j, { ok: true });
[s, j] = await call('POST', '/me/ref', C, { code }); assert.equal(j.ok, true);
assert.ok(kv.get('refpend:' + C)); assert.equal(kv.get('refdone:' + C), undefined);
[s, j] = await call('GET', '/me/invite', A); assert.deepEqual([j.invited, j.rewarded, j.cents], [2, 0, 0]);

// a trip save by an account nobody invited is untouched
[s, j] = await call('PUT', '/me/trip', OLD, { trip: trip(), updated: Date.now() }); assert.deepEqual(j, { ok: true });
assert.equal(kv.get('refpend:' + OLD), undefined);

// nothing anywhere in storage holds a credit
for (const [k, v] of kv) if (k.startsWith('wal:')) assert.equal(JSON.parse(v).cents, 0, k);
assert.ok(![...kv.keys()].some(k => k.startsWith('refdone:')));

// deleting the account removes its wallet, but keeps the record that it was invited (so a remade account can't be invited again)
[s, j] = await call('DELETE', '/me', B); assert.equal(j.deleted, true);
assert.equal(kv.get('wal:' + B), undefined); assert.ok(kv.get('ref:' + B));

console.log('Wallet and invitations: all checks passed');
