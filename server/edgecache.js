// Small counters and answers kept in Cloudflare's edge cache (caches.default) instead of KV storage: the free Workers plan allows
// 1,000 KV writes a day for everyone, and the cache has no write limit. The cache belongs to one data centre and may drop an entry early,
// so counts kept here are approximate (as the hotel-info day stop always was). Each server copy also keeps its own counts in memory,
// so a dropped cache entry can't lift a cap on that copy. Where there is no edge cache (tests, local runs), only the memory count is used.
const MEM = new Map();
const edge = () => { try { return (typeof caches !== 'undefined' && caches.default) || null; } catch (e) { return null; } };
const key = k => new Request('https://cache.amova/' + k.split('/').map(encodeURIComponent).join('/'));
export async function edgeGet(k) { const c = edge(); if (!c) return null; try { const r = await c.match(key(k)); return r ? await r.text() : null; } catch (e) { return null; } }
// never rejects, so it can go straight into ctx.waitUntil
export async function edgePut(k, body, ttl, type = 'text/plain') { const c = edge(); if (!c) return false;
  try { await c.put(key(k), new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=' + Math.round(ttl) } })); return true; } catch (e) { return false; } }
export async function edgeDel(k) { const c = edge(); if (!c) return false; try { return await c.delete(key(k)); } catch (e) { return false; } }
// counters: put the day or month in the name, so they start again by themselves
export async function countGet(k) { return Math.max(+(await edgeGet('n/' + k)) || 0, MEM.get(k) || 0); }
export function countSet(k, n, ttl) { if (MEM.size > 5000) MEM.clear(); MEM.set(k, n); return edgePut('n/' + k, String(n), ttl); }
export const forgetCounts = () => MEM.clear();   // tests only
