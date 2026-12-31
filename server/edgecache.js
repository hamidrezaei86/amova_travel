// Small counters and answers kept in Cloudflare's edge cache (caches.default) instead of KV storage: the free Workers plan allows
// 1,000 KV writes a day for everyone, and the cache has no write limit. The cache belongs to one data centre and may drop an entry early,
// so counts kept here are approximate (as the hotel-info day stop always was). Each server copy also keeps its own counts in memory,
// so a dropped cache entry can't lift a cap on that copy. Where there is no edge cache (tests, local runs), only the memory count is used.
let MEM = new Map(), DELTA = new Map();
const BUSY = new Set();
const edge = () => { try { return (typeof caches !== 'undefined' && caches.default) || null; } catch (e) { return null; } };
export const hasEdge = () => !!edge();
const key = k => new Request('https://cache.amova/' + k.split('/').map(encodeURIComponent).join('/'));
export async function edgeGet(k) { const c = edge(); if (!c) return null; try { const r = await c.match(key(k)); return r ? await r.text() : null; } catch (e) { return null; } }
// never rejects, so it can go straight into ctx.waitUntil
export async function edgePut(k, body, ttl, type = 'text/plain') { const c = edge(); if (!c) return false;
  try { await c.put(key(k), new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=' + Math.round(ttl) } })); return true; } catch (e) { return false; } }
export async function edgeDel(k) { const c = edge(); if (!c) return false; try { return await c.delete(key(k)); } catch (e) { return false; } }
// a full map forgets its oldest entries (Maps keep insertion order; a write moves its key to the end), never all of them at once
export function trimOldest(m, max, drop) { if (m.size <= max) return; let n = 0; for (const k of m.keys()) { if (n++ >= drop) break; m.delete(k); } }
// counters: put the day or month in the name, so they start again by themselves
export async function countGet(k) { return Math.max(+(await edgeGet('n/' + k)) || 0, MEM.get(k) || 0); }
export function countSet(k, n, ttl) { MEM.delete(k); MEM.set(k, n); trimOldest(MEM, 5000, 1000); return edgePut('n/' + k, String(n), ttl); }

// Service-wide day counts (the AI day stop, the hotel-price day stop). The edge cache and memory belong to one data centre and one server
// copy, so on their own every data centre would get the whole allowance. Each server copy therefore also adds the calls it served to a
// total in KV (tot:<name>) once every `every` calls: read the total, add this copy's new calls, write. The check uses the larger of the
// edge count and the KV total plus this copy's calls not yet added. So a day's stop can be passed by at most (every - 1) calls for each other
// server copy serving at the same time, plus a few if two copies add at the same moment (KV keeps the last write) or a copy is shut down
// before it adds its calls. With every = 20 for the AI (300 a day) and 10 for hotel prices (150 a day), a full day costs about
// 15 + 15 = 30 KV writes. A failed write (the day's writes used up) keeps the calls and tries again on the next call.
export async function sharedGet(kv, k) {
  const [n, t] = await Promise.all([countGet(k), Promise.resolve().then(() => kv.get('tot:' + k)).catch(() => null)]);
  return Math.max(n, (+t || 0) + (DELTA.get(k) || 0));
}
// n: the count sharedGet gave for this call; never rejects
export async function sharedAdd(kv, k, n, ttl, every) {
  const d = (DELTA.get(k) || 0) + 1; DELTA.delete(k); DELTA.set(k, d); trimOldest(DELTA, 200, 50);
  const shown = countSet(k, n + 1, ttl);
  if (d >= every && !BUSY.has(k)) { BUSY.add(k);
    try { const t = +(await kv.get('tot:' + k)) || 0; await kv.put('tot:' + k, String(t + d), { expirationTtl: Math.round(ttl) }); DELTA.set(k, Math.max(0, (DELTA.get(k) || 0) - d)); }
    catch (e) {} finally { BUSY.delete(k); } }
  await shown;
}
export const forgetCounts = () => { MEM.clear(); DELTA.clear(); };   // tests only
// tests only: switch to another server copy's memory (a new one when s is empty); gives back the one in use
export function serverCopy(s) { const was = { mem: MEM, delta: DELTA }; MEM = s?.mem || new Map(); DELTA = s?.delta || new Map(); return was; }
