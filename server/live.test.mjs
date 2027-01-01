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

// the trip is kept; the server decides what is newest: an older copy or an older window can't replace it and gets the current trip, a quiet window and junk are ignored
r = await post(env, ref, 'a', { t: 'state', trip: trip('Rome'), rev: 0 }); assert.deepEqual(r.msgs, [{ t: 'kept', rev: 1 }]);
r = await post(env, ref, 'b', { t: 'join', w: 'b', at, ready: true }); assert.equal(r.msgs[0].trip.cities[0].name, 'Rome'); assert.equal(r.msgs[0].rev, 1); r = await post(env, ref, 'b', { t: 'state', trip: trip('Oslo'), rev: 1 }); assert.equal(r.msgs[0].rev, 2);
r = await post(env, ref, 'a', { t: 'state', trip: trip('Old copy'), rev: 1 }); assert.deepEqual(r.msgs.map(m => [m.t, m.trip?.cities[0].name]), [['trip', 'Oslo'], ['trip', 'Oslo']]);
await post(env, ref, 'z', { t: 'here', w: 'z', at: at - 5 }, { t: 'state', trip: trip('Older window'), rev: 2 }); await post(env, ref, 'q', { t: 'here', w: 'q', at, passive: true }, { t: 'state', trip: trip('Quiet'), rev: 2 }); await post(env, ref, 'a', { t: 'state', trip: { v: 1 }, rev: 2 });
r = await post(env, ref, 'c', { t: 'join', w: 'c', at: at + 50 }); assert.equal(r.msgs[0].trip.cities[0].name, 'Oslo'); r = await post(env, ref, 'a'); assert.ok(r.msgs.some(m => m.t === 'newer' && m.at === at + 50));
// a window that is still loading isn't given work, and one that works under a newer id is followed there
const ref3 = newRef(), ref4 = newRef(); await liveOpen(env, ref3, at); await liveOpen(env, ref4, at); await post(env, ref3, 'm', { t: 'join', w: 'm', at }, { t: 'moved', to: ref4 }, { t: 'here', w: 'm', at, passive: true }); await post(env, ref4, 'm', { t: 'join', w: 'm', at, ready: true });
r = await post(env, ref3, 'n2', { t: 'join', w: 'n2', at }); assert.equal(r.msgs[0].moved, ref4);   // a chat opened again: this copy knows the trip went on elsewhere
run = liveRun(env, ref3, { name: 'x', args: {} }); await new Promise(s => setTimeout(s, 50)); r = await post(env, ref4, 'm'); await post(env, ref4, 'm', { t: 'ans', id: r.msgs[0].id, result: { ok: 1 } }); r = await run; assert.equal(r.ref, ref4); assert.equal(r.result.ok, 1);
assert.deepEqual(await liveRun(env, newRef(), { name: 'x', args: {}, wait: true }), { open: false, unknown: true });
assert.ok(env.M.get(ref).st.alarm > Date.now() + 29 * 864e5); await env.M.get(ref).alarm(); assert.equal(env.M.get(ref).st.m.size, 0);

// a request with no window open waits for the next one, once, and only for the newest window
const ref2 = newRef(); await liveOpen(env, ref2, at + 100); const t0 = Date.now(); r = await liveRun(env, ref2, { name: 'amova_change_trip', args: {}, wait: true }); assert.deepEqual(r, { open: false, waiting: true }); await liveRun(env, ref2, { name: 'amova_change_trip', args: {}, wait: true }); assert.ok(Date.now() - t0 < 9000);
r = await post(env, ref2, 'old', { t: 'join', w: 'old', at: at + 1, ready: true }); assert.equal(r.msgs.length, 1); r = await post(env, ref2, 'n', { t: 'join', w: 'n', at: at + 100, ready: true }); assert.deepEqual(r.msgs.map(m => m.t), ['hello', 'run']); r = await post(env, ref2, 'n', { t: 'here', w: 'n', at: at + 100, ready: true }); assert.equal(r.msgs.length, 0);

// through the connector: Claude gets a window id and a short result, ChatGPT needs no id
let id = 1; const rpc = async (e, method, params, h = {}) => { const x = await mcp(new Request('https://x/mcp', { method: 'POST', headers: h, body: JSON.stringify({ jsonrpc: '2.0', id: id++, method, params }) }), e); return { j: await x.json(), sid: x.headers.get('Mcp-Session-Id') }; };
const PLAN = { destinations: [{ city: 'Rome', nights: 2 }] }, UI = { protocolVersion: '2025-06-18', capabilities: { extensions: { 'io.modelcontextprotocol/ui': {} } }, clientInfo: { name: 'c' } };
const { sid } = await rpc(env, 'initialize', UI); assert.ok(sid); let p = (await rpc(env, 'tools/call', { name: 'plan_trip', arguments: PLAN }, { 'Mcp-Session-Id': sid })).j.result, W = p.structuredContent.amova_window; assert.ok(refOk(W)); assert.ok(p.content[0].text.includes(W)); assert.doesNotMatch(p.content[0].text, /https?:/); assert.ok(p.content[0].text.length < 1200);
assert.ok(env.M.get(W).st.m.get('latest')); r = (await rpc(env, 'tools/call', { name: 'read_open_trip', arguments: { window: W } })).j.result; assert.match(r.content[0].text, /No Amova window is open/);
const G = { 'openai/userAgent': 'ChatGPT', 'openai/session': 'v1/conversation-1' }; await rpc(env, 'tools/call', { name: 'plan_trip', arguments: PLAN, _meta: G }); const gr = await sessionRef(G, undefined); assert.ok(env.M.get(gr).st.m.get('latest'));
// a chat app that shows no windows keeps the whole plan in text; without the store the live tools are not offered
p = (await rpc(env, 'tools/call', { name: 'plan_trip', arguments: PLAN })).j.result; assert.match(p.content[0].text, /Book it/);
const tools = async (e, h) => (await rpc(e, 'tools/list', {}, h)).j.result.tools.map(t => t.name); for (const n of ['change_trip', 'show_in_amova', 'read_open_trip', 'answer_in_amova']) { assert.ok((await tools(env)).includes(n), n); assert.ok(!(await tools({})).includes(n), n); }
const plain = await rpc(env, 'initialize', { ...UI, capabilities: {} }); assert.match(plain.j.result.instructions, /call plan_trip again/); assert.ok(!(await tools(env, { 'Mcp-Session-Id': plain.sid })).includes('change_trip')); assert.ok(!(await tools({ ...env, LIVE_OFF: '1' })).includes('change_trip'));
const L = (await rpc(env, 'tools/list', {})).j.result.tools; for (const t of L.filter(t => /change_trip|in_amova|read_open/.test(t.name))) assert.ok(!t._meta?.ui?.resourceUri && !t._meta?.['openai/outputTemplate'], t.name + ' opens no window of its own');
r = (await rpc(env, 'tools/call', { name: 'change_trip', arguments: { actions: [{ type: 'undo' }] } })).j.result; assert.ok(r.isError);
console.log('live window: all checks passed'); process.exit(0);
