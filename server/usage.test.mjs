// Checks how often the usage counter itself writes to storage (free plan: 1,000 writes a day), without the network: node server/usage.test.mjs
import assert from 'node:assert/strict';

let now = Date.UTC(2026, 11, 16, 12); Date.now = () => now;
const store = new Map(); let puts = 0;
const AMOVA = { get: async k => store.get(k) ?? null, put: async (k, v) => { puts++; store.set(k, v); }, delete: async k => { store.delete(k); } };
let n = 0; const copy = async () => (await import('./worker.js?copy=' + ++n)).default;   // a fresh server copy
const hit = async (w, path, init = {}) => { const wait = []; const r = await w.fetch(new Request('https://api.amovatravel.com' + path, init), { AMOVA }, { waitUntil: p => wait.push(p) }); await Promise.all(wait); return r; };
const event = (w, e) => hit(w, '/ev', { method: 'POST', headers: { Origin: 'https://amovatravel.com' }, body: JSON.stringify({ e }) });
const saved = () => JSON.parse([...store].find(([k]) => k.startsWith('use:'))?.[1] || '{}');

// 50 fresh copies answering a plain request each: no writes (it was one write each)
for (let i = 0; i < 50; i++) assert.equal((await hit(await copy(), '/health')).status, 200);
assert.equal(puts, 0);

// a status check on a fresh copy writes nothing either
assert.equal((await hit(await copy(), '/status')).status, 200); assert.equal(puts, 0);

// an event is saved by the copy's next request, together with the requests so far, then at most once every 10 minutes
const w = await copy(); await event(w, 'open'); await hit(w, '/health');
assert.equal(puts, 1); assert.equal(saved().ev.open, 1); assert.equal(saved().requests, 2);
await event(w, 'open'); await hit(w, '/health'); assert.equal(puts, 1);
now += 11 * 6e4; await hit(w, '/health'); assert.equal(puts, 2); assert.equal(saved().ev.open, 2);

// a busy copy still saves its count every 300 requests
for (let i = 0; i < 300; i++) await hit(w, '/health');
assert.equal(puts, 3); assert.ok(saved().requests >= 300);

console.log('usage counter writes: all checks passed');
