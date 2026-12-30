// Checks the live window of a chat (live.js) and the tools that work in it: node server/live.test.mjs
import assert from 'node:assert/strict';
import { LiveWindow, liveOpen, liveRoute, liveRun, newRef, refOk, sessionRef } from './live.js';
import { mcp } from './mcp.js';
globalThis.fetch = async u => { u = String(u); if (u.includes('photon')) return Response.json({ features: [{ geometry: { coordinates: [12.4964, 41.9028] }, properties: { name: 'Rome', country: 'Italy' } }] }); return Response.json({ query: { search: [], pages: [] } }); };
// one object per id, storage and alarm in memory; windows use plain requests here (the WebSocket path has the same messages)
const mkEnv = () => { const M = new Map(); return { M, LIVE: { idFromName: n => n, get: n => { if (!M.has(n)) { const m = new Map(), st = { m, alarm: 0, get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k), deleteAll: async () => m.clear(), getAlarm: async () => st.alarm || null, setAlarm: async t => { st.alarm = t; } };
  M.set(n, Object.assign(new LiveWindow({ storage: st, getWebSockets: () => [] }), { st })); } const o = M.get(n); return { fetch: (r, i) => o.fetch(r instanceof Request ? r : new Request(r, i)) }; } } }; };
const post = async (env, ref, w, ...msgs) => { const u = 'https://api.amovatravel.com/window/' + ref, r = await liveRoute(new Request(u, { method: 'POST', body: JSON.stringify({ w, msgs }) }), env, new URL(u)); return { status: r.status, ...(await r.json()) }; };
const trip = n => ({ v: 2, cities: [{ id: 'c', name: n }], places: [] });

// ids
assert.ok(refOk(newRef())); assert.notEqual(newRef(), newRef()); assert.ok(!refOk('w1')); assert.ok(!refOk('../x'));
assert.equal(await sessionRef({ 'openai/session': 'v1/abcdefgh' }), await sessionRef({ 'openai/session': 'v1/abcdefgh' })); assert.ok(refOk(await sessionRef({ 'openai/session': 'v1/abcdefgh' }))); assert.equal(await sessionRef({}), null);

// an id nobody opened stores nothing and answers nothing
const env = mkEnv(), ref = newRef(); assert.equal((await post(env, ref, 'a', { t: 'join', w: 'a', at: 1 })).status, 404); assert.equal((await post(env, 'nope', 'a')).status, 404); assert.equal(env.M.get(ref).st.m.size, 0);

// open, join, run, answer
const at = Date.now(); await liveOpen(env, ref, at); let r = await post(env, ref, 'a', { t: 'join', w: 'a', at, seen: true, ready: true }); assert.equal(r.msgs[0].t, 'hello'); assert.equal(r.msgs[0].trip, null);
let run = liveRun(env, ref, { name: 'amova_change_trip', args: { actions: [] }, request: 'swap' }); await new Promise(s => setTimeout(s, 20)); r = await post(env, ref, 'a', { t: 'here', w: 'a', at, seen: true }); const cmd = r.msgs[0]; assert.equal(cmd.name, 'amova_change_trip'); assert.equal(cmd.request, 'swap');
await post(env, ref, 'a', { t: 'got', id: cmd.id }, { t: 'ans', id: cmd.id, result: { content: [{ type: 'text', text: 'Done' }] } }); assert.equal((await run).result.content[0].text, 'Done');

// the trip is kept, the newest wins, a quiet window can't overwrite it, junk is refused
await post(env, ref, 'a', { t: 'state', trip: trip('Rome'), updated: at + 5000, auto: false }); await post(env, ref, 'a', { t: 'state', trip: trip('Old'), updated: at + 10 }); await post(env, ref, 'a', { t: 'state', trip: { v: 1 }, updated: at + 9999 });
await post(env, ref, 'q', { t: 'here', w: 'q', at, passive: true }, { t: 'state', trip: trip('Quiet'), updated: at + 9000 }); r = await post(env, ref, 'b', { t: 'join', w: 'b', at }); assert.equal(r.msgs[0].trip.cities[0].name, 'Rome'); assert.equal(r.msgs[0].updated, at + 5000);
assert.ok(env.M.get(ref).st.alarm > Date.now() + 29 * 864e5); await env.M.get(ref).alarm(); assert.equal(env.M.get(ref).st.m.size, 0);

// a request with no window open waits for the next one, once, and only for the newest window
const ref2 = newRef(); await liveOpen(env, ref2, at + 100); const t0 = Date.now(); r = await liveRun(env, ref2, { name: 'amova_change_trip', args: {}, wait: true }); assert.deepEqual(r, { open: false, waiting: true }); assert.ok(Date.now() - t0 < 5000);
r = await post(env, ref2, 'old', { t: 'join', w: 'old', at: at + 1, ready: true }); assert.equal(r.msgs.length, 1); r = await post(env, ref2, 'n', { t: 'join', w: 'n', at: at + 100, ready: true }); assert.deepEqual(r.msgs.map(m => m.t), ['hello', 'run']); r = await post(env, ref2, 'n', { t: 'here', w: 'n', at: at + 100, ready: true }); assert.equal(r.msgs.length, 0);

// through the connector: Claude gets a window id and a short result, ChatGPT needs no id
let id = 1; const rpc = async (e, method, params, h = {}) => { const x = await mcp(new Request('https://x/mcp', { method: 'POST', headers: h, body: JSON.stringify({ jsonrpc: '2.0', id: id++, method, params }) }), e); return { j: await x.json(), sid: x.headers.get('Mcp-Session-Id') }; };
const PLAN = { destinations: [{ city: 'Rome', nights: 2 }] }, UI = { protocolVersion: '2025-06-18', capabilities: { extensions: { 'io.modelcontextprotocol/ui': {} } }, clientInfo: { name: 'c' } };
const { sid } = await rpc(env, 'initialize', UI); assert.ok(sid); let p = (await rpc(env, 'tools/call', { name: 'plan_trip', arguments: PLAN }, { 'Mcp-Session-Id': sid })).j.result, W = p.structuredContent.amova_window; assert.ok(refOk(W)); assert.ok(p.content[0].text.includes(W)); assert.doesNotMatch(p.content[0].text, /https?:/); assert.ok(p.content[0].text.length < 1200);
assert.ok(env.M.get(W).st.m.get('latest')); r = (await rpc(env, 'tools/call', { name: 'read_open_trip', arguments: { window: W } })).j.result; assert.match(r.content[0].text, /No Amova window is open/);
const G = { 'openai/userAgent': 'ChatGPT', 'openai/session': 'v1/conversation-1' }; await rpc(env, 'tools/call', { name: 'plan_trip', arguments: PLAN, _meta: G }); const gr = await sessionRef(G); assert.ok(env.M.get(gr).st.m.get('latest'));
// a chat app that shows no windows keeps the whole plan in text; without the store the live tools are not offered
p = (await rpc(env, 'tools/call', { name: 'plan_trip', arguments: PLAN })).j.result; assert.match(p.content[0].text, /Book it/);
const tools = async e => (await rpc(e, 'tools/list', {})).j.result.tools.map(t => t.name); for (const n of ['change_trip', 'show_in_amova', 'read_open_trip', 'answer_in_amova']) { assert.ok((await tools(env)).includes(n), n); assert.ok(!(await tools({})).includes(n), n); }
const L = (await rpc(env, 'tools/list', {})).j.result.tools; for (const t of L.filter(t => /change_trip|in_amova|read_open/.test(t.name))) assert.ok(!t._meta?.ui?.resourceUri && !t._meta?.['openai/outputTemplate'], t.name + ' opens no window of its own');
r = (await rpc(env, 'tools/call', { name: 'change_trip', arguments: { actions: [{ type: 'undo' }] } })).j.result; assert.ok(r.isError);
console.log('live window: all checks passed'); process.exit(0);
