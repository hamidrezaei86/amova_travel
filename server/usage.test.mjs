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

// without an edge cache, an event is saved right after its request (the copy's first save), then at most once every 10 minutes
const w = await copy(); await event(w, 'open'); await hit(w, '/health');
assert.equal(puts, 1); assert.equal(saved().ev.open, 1); assert.equal(saved().requests, 1);
await event(w, 'open'); await hit(w, '/health'); assert.equal(puts, 1);
now += 11 * 6e4; await hit(w, '/health'); assert.equal(puts, 2); assert.equal(saved().ev.open, 2);

// a busy copy still saves its count every 300 requests
for (let i = 0; i < 300; i++) await hit(w, '/health');
assert.equal(puts, 3); assert.ok(saved().requests >= 300);

// With the edge cache (as on Cloudflare): fresh copies add their counts to the data centre's buffer, not KV. 50 short-lived copies that each
// answer two Amova window (MCP) calls write nothing; the buffer goes to KV once, 10 minutes after it started, with all their counts.
const mcp = w => hit(w, '/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
await mcp(await copy());   // makes the server's session key once (a KV write that isn't the usage counter's)
const cache = new Map();
globalThis.caches = { default: {
  match: async r => { const e = cache.get(r.url); return e && e.exp > now ? new Response(e.body) : undefined; },
  put: async (r, res) => { const a = /max-age=(\d+)/.exec(res.headers.get('Cache-Control') || ''); if (a && +a[1] > 0) cache.set(r.url, { body: await res.text(), exp: now + a[1] * 1000 }); },
  delete: async r => cache.delete(r.url) } };
now = Date.UTC(2026, 11, 17, 12); puts = 0; for (const k of [...store.keys()]) if (k.startsWith('use:')) store.delete(k);
for (let i = 0; i < 50; i++) { const c = await copy(); await mcp(c); await mcp(c); now += 6000; }
assert.equal(puts, 0, 'fresh copies spend no KV write on the usage counter');
now += 6e5; { const c = await copy(); await event(c, 'open'); }
assert.equal(puts, 1, 'the buffer is written once it is 10 minutes old');
assert.equal(saved().ev['mcp:post'], 100, 'with every copy\'s calls'); assert.equal(saved().ev.open, 1); assert.equal(saved().requests, 101);
{ const c = await copy(); await mcp(c); await mcp(c); } assert.equal(puts, 1, 'a new buffer starts');
// feedback and the owner's /status still write straight away
now += 6e4; { const c = await copy(); await event(c, 'open'); await hit(c, '/health'); now += 6e5; await hit(c, '/status'); } assert.equal(puts, 2); assert.equal(saved().ev['mcp:post'], 102);

console.log('usage counter writes: all checks passed');
