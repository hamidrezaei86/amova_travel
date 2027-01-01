// The open Amova window in a chat (Claude, ChatGPT), kept in one Durable Object per window id.
// Why: a chat app draws a new window for every tool that has one, and gives no way to reach a window that is already open. So the
// tools that change, show or answer something have no window of their own: they come here, and this object passes them to the
// window that is open, which makes the change and says what happened. It also keeps the trip of that window, so a chat opened again
// later shows the trip as it was left, not as it was first asked for.
// The window id is random (or a hash of ChatGPT's conversation id) and is the only key to it; nothing here is tied to a person.
const DAY = 864e5, KEEP = 30 * DAY, QUEUE_MS = 15 * 60e3, MAX_TRIP = 1500000;
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const refOk = r => typeof r === 'string' && /^w[A-Za-z0-9_-]{20,64}$/.test(r);
export const newRef = () => 'w' + b64u(crypto.getRandomValues(new Uint8Array(18)));
// ChatGPT sends the same anonymous id with every call of one conversation, so its calls find the window without passing an id
export async function sessionRef(meta, secret = '') { const s = meta && meta['openai/session']; if (typeof s !== 'string' || s.length < 8) return null; const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode('amova-window:' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return 'w' + b64u(await crypto.subtle.sign('HMAC', key, enc.encode(s))); }
// switched off with the variable LIVE_OFF = "1" (the class and its binding have to stay in place once they have been deployed)
export const liveOn = env => !!env.LIVE && String(env.LIVE_OFF || '') !== '1';
const HEAD = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
const J = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: HEAD });

const stub = (env, ref) => env.LIVE.get(env.LIVE.idFromName(ref));
// a tool with a window was called: from now on that call's window is the current one
export async function liveOpen(env, ref, at) { if (!liveOn(env)) return null; try { return await (await stub(env, ref).fetch('https://live/open', { method: 'POST', body: JSON.stringify({ at }) })).json(); } catch (e) { return null; } }
// pass a tool call to the open window; { open: false } when there is none (the call then waits for the next window, 15 minutes at most)
export async function liveRun(env, ref, cmd, hop = 0) { if (!liveOn(env)) return { open: false }; try { const r = await (await stub(env, ref).fetch('https://live/run', { method: 'POST', body: JSON.stringify(cmd) })).json();
  return r.moved && hop < 3 ? { ...await liveRun(env, r.moved, cmd, hop + 1), ref: r.moved } : r; } catch (e) { return { open: false, error: String(e.message || e) }; } }
// the window's own connection: a WebSocket, or plain requests where a chat app doesn't allow one
export async function liveRoute(req, env, url) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...HEAD, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
  const ref = url.pathname.slice(8); if (!refOk(ref) || !liveOn(env)) return J({ error: 'not found' }, 404);
  if (req.headers.get('Upgrade') === 'websocket') return stub(env, ref).fetch(new Request('https://live/ws', req));
  if (req.method !== 'POST') return J({ error: 'not found' }, 404);
  const body = await req.text(); if (body.length > MAX_TRIP + 20000) return J({ error: 'too large' }, 413);
  return stub(env, ref).fetch('https://live/http', { method: 'POST', body });
}

export class LiveWindow {
  constructor(state) { this.state = state; this.waits = new Map(); this.http = new Map(); }   // waits: calls whose answer is still to come; http: windows that ask by plain requests

  async fetch(req) {
    const p = new URL(req.url).pathname, st = this.state.storage;
    if (p === '/open') { const { at } = await req.json(), cur = await st.get('latest') || 0; if (at > cur) await st.put('latest', at); await st.delete('moved'); await this.keep(); return J({ live: this.windows().length }); }
    if (p === '/run') return J(await this.run(await req.json()));
    if (!await st.get('latest')) return J({ error: 'not found' }, 404);   // nobody opened this id: nothing is stored or connected
    if (p === '/ws') { if (this.state.getWebSockets().length > 30) return J({ error: 'busy' }, 429);
      const [client, server] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(server); server.serializeAttachment({ w: '' }); return new Response(null, { status: 101, webSocket: client }); }
    if (p === '/http') { let m; try { m = JSON.parse(await req.text()); } catch (e) { return J({ error: 'bad request' }, 400); }
      const w = String(m.w || '').slice(0, 40); if (!w) return J({ error: 'bad request' }, 400);
      const box = this.http.get(w) || { w, out: [] }; this.http.set(w, box); box.last = Date.now();
      for (const x of Array.isArray(m.msgs) ? m.msgs.slice(0, 20) : []) await this.heard(box, x, o => box.out.push(o));
      const out = box.out; box.out = []; return J({ msgs: out }); }
    return J({ error: 'not found' }, 404);
  }

  // every window connected now, the best one to act first: looked at, then opened larger, then newest. A connection that has said
  // nothing for over two minutes is taken as gone (windows report every 50 seconds)
  windows() {
    const L = [], now = Date.now(); for (const ws of this.state.getWebSockets()) { const a = ws.deserializeAttachment() || {}; if (a.w && !a.passive && now - (a.last || 0) < 130000) L.push({ ...a, send: o => ws.send(JSON.stringify(o)) }); }
    for (const [k, b] of this.http) { if (now - b.last > 40000) { this.http.delete(k); continue; } if (b.at != null && !b.passive) L.push({ ...b, send: o => b.out.push(o) }); }
    return L.sort((a, b) => (b.seen ? 1 : 0) - (a.seen ? 1 : 0) || (b.large ? 1 : 0) - (a.large ? 1 : 0) || (b.at || 0) - (a.at || 0) || (b.last || 0) - (a.last || 0));
  }

  async run(c) {
    const st = this.state.storage; if (!await st.get('latest')) return { open: false, unknown: true };
    const id = c.id || crypto.randomUUID(), cmd = { t: 'run', id, name: String(c.name || ''), args: c.args || {}, request: String(c.request || '').slice(0, 300) }, tried = new Set(), pick = () => this.windows().find(w => w.ready && !tried.has(w.w));
    let win = pick();
    const moved = await st.get('moved'); if (!win && moved) return { moved };   // this window now works under a newer id
    // the window may be loading right now: a connected one gets up to 9 seconds to be ready, none at all 3 seconds
    for (let i = 0; !win && i < (this.windows().length ? 22 : 8); i++) { await new Promise(r => setTimeout(r, 400)); win = pick(); }
    // a window that gives no sign within 6 seconds is asleep (a phone pauses one that is off screen): the next one gets it, and it waits for the first that wakes
    for (let n = 0; win && n < 2; n++) { tried.add(win.w);
      const r = await new Promise(res => { const end = r => { clearTimeout(w.t1); clearTimeout(w.t2); this.waits.delete(id); res(r); }, w = { end }; this.waits.set(id, w);
        w.t1 = setTimeout(() => end(null), 6000); w.t2 = setTimeout(() => end({ open: true, slow: true }), 25000); try { win.send(cmd); } catch (e) { end(null); } });
      if (r) return r; win = pick(); }
    if (!c.wait) return tried.size ? { open: true, asleep: true } : { open: false };
    const q = (await st.get('queue') || []).filter(x => Date.now() - x.at < QUEUE_MS && !(x.cmd.name === cmd.name && JSON.stringify(x.cmd.args) === JSON.stringify(cmd.args))).slice(-9); q.push({ at: Date.now(), cmd }); await st.put('queue', q);   // the same request sent again waits once
    return tried.size ? { open: true, asleep: true } : { open: false, waiting: true };
  }

  // a message from a window
  async heard(me, m, send, save = () => {}) {
    const st = this.state.storage; if (!m || typeof m !== 'object') return; me.last = Date.now(); save();
    if (m.t === 'join' || m.t === 'here') {
      const was = me.at || 0; me.w = String(m.w || me.w || '').slice(0, 40); me.at = +m.at || 0; me.large = !!m.large; me.seen = !!m.seen; me.passive = !!m.passive; me.ready = !!m.ready; save();
      if (m.t === 'join') { const [latest, trip, moved] = [await st.get('latest') || 0, await st.get('trip'), await st.get('moved')]; send({ t: 'hello', latest, ...(moved ? { moved } : {}), trip: trip?.trip || null, at: trip?.at || 0, rev: trip?.rev || 0, updated: trip?.updated || 0 }); }
      if (me.at > was && !me.passive) this.windows().forEach(w => { if (w.w !== me.w && w.at < me.at) try { w.send({ t: 'newer', at: me.at }); } catch (e) {} });
      if (me.ready && !me.passive && me.at >= (await st.get('latest') || 0)) { const q = await st.get('queue'); if (q?.length) { await st.delete('queue'); q.filter(x => Date.now() - x.at < QUEUE_MS).forEach(x => send(x.cmd)); } }
      return; }
    if (m.t === 'got') { const w = this.waits.get(m.id); if (w) clearTimeout(w.t1); return; }
    if (m.t === 'ans') { this.waits.get(m.id)?.end({ open: true, result: m.result }); return; }
    if (m.t === 'moved') { if (refOk(m.to)) await st.put('moved', m.to); return; }
    // The trip after a change. The server's own clock and counter decide what is newest: a change made on an older copy (another device,
    // a window that was away) isn't stored; that window gets the current trip instead. What is stored goes to the other open windows.
    if (m.t === 'state') { if (me.passive || !(m.trip && m.trip.v === 2 && Array.isArray(m.trip.cities) && Array.isArray(m.trip.places))) return; const old = await st.get('trip');
      if (old && ((me.at || 0) < old.at || ((me.at || 0) === old.at && (+m.rev || 0) !== old.rev))) { send({ t: 'trip', trip: old.trip, at: old.at, rev: old.rev, updated: old.updated }); return; }
      if (new TextEncoder().encode(JSON.stringify(m.trip)).length > MAX_TRIP) return;
      const now = { trip: m.trip, at: me.at || 0, rev: (old?.rev || 0) + 1, updated: Date.now() }; try { await st.put('trip', now); } catch (e) { return; } await this.keep(); send({ t: 'kept', rev: now.rev });
      this.windows().forEach(w => { if (w.w !== me.w) try { w.send({ t: 'trip', ...now }); } catch (e) {} }); }
  }
  async webSocketMessage(ws, raw) { if (typeof raw !== 'string' || raw.length > MAX_TRIP + 20000) return; let m; try { m = JSON.parse(raw); } catch (e) { return; }
    const me = ws.deserializeAttachment() || {}; await this.heard(me, m, o => ws.send(JSON.stringify(o)), () => { try { const { w, at, large, seen, passive, ready, last } = me; ws.serializeAttachment({ w, at, large, seen, passive, ready, last }); } catch (e) {} }); }
  webSocketClose(ws) { try { ws.close(); } catch (e) {} }
  webSocketError() {}

  // everything about a window is deleted 30 days after it was last used
  async keep() { const a = await this.state.storage.getAlarm(); if (!a || a - Date.now() < KEEP - DAY) await this.state.storage.setAlarm(Date.now() + KEEP); }
  async alarm() { await this.state.storage.deleteAll(); }
}
