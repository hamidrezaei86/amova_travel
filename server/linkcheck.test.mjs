// Checks the place-card link list and its hourly check without the network: node server/linkcheck.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkLink, linkWatch, linksOff, linksOf, site } from './linkcheck.js';

// the list itself: https only, no tracking, tickets always on the place's own site, no reseller or social page
const list = JSON.parse(fs.readFileSync(new URL('../place-links.json', import.meta.url), 'utf8'));
const NOT = /getyourguide|tiqets|viator|klook|headout|civitatis|musement|tripadvisor|booking\.com|expedia|wikipedia|wikidata|facebook|instagram|visit(lisboa|london|portugal|berlin|budapest)|thebettervacation/i;
for (const [id, p] of Object.entries(list.places)) {
  assert.match(id, /^\d+$/); assert.ok(p.n && p.w, id);
  for (const u of [p.w, p.t].filter(Boolean)) { assert.ok(u.startsWith('https://'), u); assert.ok(!/utm_|gclid|fbclid|promocode/i.test(u), u); assert.ok(!NOT.test(u), u); }
  if (p.t) assert.equal(site(p.t), site(p.w), p.n + ': the ticket page must be on the place\'s own site'); else assert.ok(!p.b, p.n);
}
assert.ok(linksOf(list).length > 250);
assert.equal(site('https://ticketing.colosseo.it/en/'), 'colosseo.it'); assert.equal(site('https://www.hrp.org.uk/x'), 'hrp.org.uk'); assert.equal(site('https://fng.or.jp/shinjuku/en/'), 'fng.or.jp');

// one link: gone, moved to another site, blocked, moved inside its own site
const res = (status, to) => async u => to && u !== to ? { ok: false, status: 302, headers: new Headers({ location: to }) } : { ok: status < 400, status, headers: new Headers() };
assert.equal((await checkLink('https://a.org/x', res(200))).state, 'ok');
assert.equal((await checkLink('https://a.org/x', res(404))).state, 'gone');
assert.equal((await checkLink('https://a.org/x', res(403))).state, 'unsure');
assert.equal((await checkLink('https://a.org/x', res(503))).state, 'unsure');
assert.equal((await checkLink('https://a.org/x', res(200, 'https://www.a.org/en/x'))).state, 'ok');
assert.equal((await checkLink('https://a.org/x', res(200, 'https://parked.example/'))).state, 'moved');
assert.equal((await checkLink('https://a.org/x', res(200, 'https://museum.queue-it.net/?c=museum'))).state, 'ok');   // a waiting room, not another site
assert.equal((await checkLink('https://a.org/x', res(200, 'https://validate.perfdrive.com/?x=1'))).state, 'ok');   // a robot check
assert.equal((await checkLink('https://a.org/x', res(526))).state, 'unsure');
let hops = 0; assert.equal((await checkLink('https://a.org/x', async () => { hops++; return { ok: false, status: 302, headers: new Headers({ location: '/x?' + hops }) }; })).state, 'unsure'); assert.ok(hops <= 6);   // round in circles
assert.equal((await checkLink('https://a.org/x', async () => { throw Object.assign(new Error('x'), { cause: { code: 'ERR_TLS_CERT_ALTNAME_INVALID' } }); })).state, 'gone');
assert.equal((await checkLink('https://a.org/x', async () => { throw Object.assign(new Error('x'), { cause: { code: 'ENOTFOUND' } }); })).state, 'gone');
assert.equal((await checkLink('https://a.org/x', async () => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); })).state, 'unsure');

// the hourly job: off after two failures, back when it works again, and storage is written only when something changed
const kv = new Map(); let puts = 0; const env = { AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { puts++; kv.set(k, v); } } };
const places = {}; for (let i = 0; i < 20; i++) places[i] = { n: 'P' + i, w: `https://s${i}.org/` };
let dead = new Set(), asked = 0;
const net = async u => { if (u.endsWith('place-links.json')) return { ok: true, json: async () => ({ places }) }; asked++; return { ok: !dead.has(u), status: dead.has(u) ? 404 : 200, url: u }; };
const H = 36e5; await linkWatch(env, 0, net); assert.equal(puts, 0); assert.equal(asked, 6);
dead.add('https://s1.org/'); await linkWatch(env, 0, net); assert.deepEqual(await linksOff(env), []);        // once: still shown
await linkWatch(env, H, net); assert.deepEqual(await linksOff(env), ['https://s1.org/']);                      // twice: off, though it was not its turn
puts = 0; await linkWatch(env, H, net); assert.equal(puts, 0);
dead.clear(); await linkWatch(env, 0, net); assert.deepEqual(await linksOff(env), []);                          // works again: back on the card
for (let h = 0; h < 3; h++) { dead.add('https://s2.org/'); await linkWatch(env, 0, net); } assert.equal((await linksOff(env)).length, 1);
delete places[2]; await linkWatch(env, H, net); assert.deepEqual(await linksOff(env), []);                      // taken out of the list
// a long outage somewhere hides several links; all are back within a few hours of it ending, not when the whole list has come round
for (let i = 20; i < 300; i++) places[i] = { n: 'P' + i, w: `https://s${i}.org/` }; kv.clear(); dead = new Set(Array.from({ length: 300 }, (_, i) => `https://s${i}.org/`)); for (let h = 0; h < 3; h++) await linkWatch(env, h * H, net);
assert.ok((await linksOff(env)).length >= 6); dead.clear(); for (let h = 3; h < 9; h++) await linkWatch(env, h * H, net); assert.deepEqual(await linksOff(env), []);
console.log('link checks ok');
