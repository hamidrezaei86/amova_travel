// Offline check of the connector sign-in (oauth.js) and the signed-in tools in mcp.js. Run: node server/oauth.test.mjs
import assert from 'node:assert/strict';
import { oauth, bearer, META, PROTECTED, CHALLENGE } from './oauth.js';
import { mcp } from './mcp.js';
const store = new Map(), AMOVA = { get: async k => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); }, list: async () => ({ keys: [] }) };
const env = { AMOVA }, KEY = 'test-key', UID = 'google:123';
const h = { key: KEY, session: async r => (r.headers.get('Authorization') === 'Bearer app-session' ? UID : null) };
const call = (path, init = {}) => { const url = new URL('https://api.amovatravel.com' + path); return oauth(new Request(url, init), env, url, h); };
const sha = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('base64url');

assert.equal((await (await call('/.well-known/oauth-protected-resource')).json()).resource, PROTECTED.resource);
assert.ok((await (await call('/.well-known/oauth-authorization-server')).json()).code_challenge_methods_supported.includes('S256'));
assert.equal(META.issuer, 'https://api.amovatravel.com');

const ru = 'https://claude.ai/api/mcp/auth_callback';
const reg = await (await call('/oauth/register', { method: 'POST', body: JSON.stringify({ client_name: 'Claude', redirect_uris: [ru] }) })).json();
assert.ok(reg.client_id);
assert.equal((await call('/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['http://evil.example/cb'] }) })).status, 400);

const verifier = 'v'.repeat(50), challenge = await sha(verifier);
let r = await call(`/oauth/authorize?response_type=code&client_id=${reg.client_id}&redirect_uri=${encodeURIComponent(ru)}&code_challenge=${challenge}&code_challenge_method=S256&state=xyz`);
assert.equal(r.status, 302); const id = new URL(r.headers.get('Location')).searchParams.get('id'); assert.ok(r.headers.get('Location').startsWith('https://amovatravel.com/connect.html?id='));
assert.equal((await (await call('/oauth/request?id=' + id)).json()).app, 'Claude');
assert.equal((await call(`/oauth/authorize?response_type=code&client_id=${reg.client_id}&redirect_uri=${encodeURIComponent('https://other.example/cb')}&code_challenge=${challenge}&code_challenge_method=S256`)).status, 400);

assert.equal((await call('/oauth/approve', { method: 'POST', body: JSON.stringify({ id, allow: true }) })).status, 401);   // needs an Amova session
const ap = await (await call('/oauth/approve', { method: 'POST', headers: { Authorization: 'Bearer app-session' }, body: JSON.stringify({ id, allow: true }) })).json();
const back = new URL(ap.redirect); assert.equal(back.origin + back.pathname, ru); assert.equal(back.searchParams.get('state'), 'xyz'); const code = back.searchParams.get('code'); assert.ok(code);

// directory reviewers: emailed one-time code to OpenAI's review address, signs in to the demo account
let mailed = null; h.mail = async (to, code) => { mailed = { to, code }; return true; };
const auth3 = async () => new URL((await call(`/oauth/authorize?response_type=code&client_id=${reg.client_id}&redirect_uri=${encodeURIComponent(ru)}&code_challenge=${challenge}&code_challenge_method=S256`)).headers.get('Location')).searchParams.get('id');
let rid = await auth3();
assert.equal((await call('/oauth/review-code', { method: 'POST', body: JSON.stringify({ id: rid, email: 'someone@example.com' }) })).status, 403);
assert.equal(mailed, null);
assert.equal((await (await call('/oauth/review-code', { method: 'POST', body: JSON.stringify({ id: rid, email: ' MCP-Review@theaicompany.org ' }) })).json()).sent, true);
assert.equal(mailed.to, 'mcp-review@theaicompany.org'); assert.match(mailed.code, /^\d{6}$/);
assert.equal((await call('/oauth/review-approve', { method: 'POST', body: JSON.stringify({ id: rid, allow: true, code: '000000' === mailed.code ? '111111' : '000000' }) })).status, 401);
const rap = await (await call('/oauth/review-approve', { method: 'POST', body: JSON.stringify({ id: rid, allow: true, code: mailed.code }) })).json();
assert.ok(new URL(rap.redirect).searchParams.get('code'));
assert.equal(JSON.parse(store.get('ogr:review-demo'))[0].cid, reg.client_id);
assert.equal((await call('/oauth/review-approve', { method: 'POST', body: JSON.stringify({ id: rid, allow: true, code: mailed.code }) })).status, 401);   // single use
delete h.mail;

const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });
assert.equal((await call('/oauth/token', form({ grant_type: 'authorization_code', code, client_id: reg.client_id, redirect_uri: ru, code_verifier: 'wrong'.repeat(10) }))).status, 400);   // and the code is now used up
r = await call(`/oauth/authorize?response_type=code&client_id=${reg.client_id}&redirect_uri=${encodeURIComponent(ru)}&code_challenge=${challenge}&code_challenge_method=S256`);
const id2 = new URL(r.headers.get('Location')).searchParams.get('id');
const code2 = new URL((await (await call('/oauth/approve', { method: 'POST', headers: { Authorization: 'Bearer app-session' }, body: JSON.stringify({ id: id2, allow: true }) })).json()).redirect).searchParams.get('code');
const tok = await (await call('/oauth/token', form({ grant_type: 'authorization_code', code: code2, client_id: reg.client_id, redirect_uri: ru, code_verifier: verifier }))).json();
assert.ok(tok.access_token.startsWith('amv1.') && tok.refresh_token);
const who = await bearer(new Request('https://x/', { headers: { Authorization: 'Bearer ' + tok.access_token } }), KEY); assert.equal(who.uid, UID);
assert.equal(await bearer(new Request('https://x/', { headers: { Authorization: 'Bearer ' + tok.access_token.slice(0, -2) + 'xx' } }), KEY), null);
const tok2 = await (await call('/oauth/token', form({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: reg.client_id }))).json(); assert.ok(tok2.access_token);
assert.equal((await call('/oauth/token', form({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: reg.client_id }))).status, 400);   // rotated

// signed-in tools
const rpc = async (method, params) => (await (await mcp(new Request('https://api.amovatravel.com/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), env, who)).json()).result;
store.set('user:' + UID, JSON.stringify({ name: 'Test Person' }));
assert.match((await rpc('tools/call', { name: 'get_my_trip', arguments: {} })).content[0].text, /no trip/);
const trip = { v: 2, cities: [{ id: 'c1', name: 'Rome', nights: 3 }], places: [{ id: 'p1', city: 'c1', name: 'Colosseum', type: 'sight' }], settings: { startDate: '2026-12-15' } };
const sv = await rpc('tools/call', { name: 'save_trip', arguments: { trip } }); assert.equal(sv.structuredContent.saved, true); assert.equal(sv._meta.amova.account.name, 'Test Person');
assert.match((await rpc('tools/call', { name: 'get_my_trip', arguments: {} })).content[0].text, /Rome \(3 nights\)[\s\S]*Colosseum/);
const op = await rpc('tools/call', { name: 'open_amova', arguments: {} }); assert.equal(op._meta.amova.trip.cities[0].name, 'Rome');
const bad = await rpc('tools/call', { name: 'save_trip', arguments: { trip: { ...trip, account: { x: 1 } } } }); assert.equal(bad.isError, true);

// lazy sign-in: planning works without an account; account tools answer 401 with the challenge
const anon = async (method, params) => mcp(new Request('https://api.amovatravel.com/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), env, null, CHALLENGE);
assert.equal((await anon('tools/list', {})).status, 200);
let g = await anon('tools/call', { name: 'get_my_trip', arguments: {} }); assert.equal(g.status, 401); assert.match(g.headers.get('WWW-Authenticate'), /resource_metadata=/);
assert.equal((await anon('tools/call', { name: 'open_amova', arguments: { saved: true } })).status, 401);
assert.equal((await anon('tools/call', { name: 'open_amova', arguments: {} })).status, 200);
// Claude Code: loopback return address on any port
const cc = await (await call('/oauth/register', { method: 'POST', body: JSON.stringify({ client_name: 'Claude Code', redirect_uris: ['http://localhost/callback'] }) })).json();
assert.equal((await call(`/oauth/authorize?response_type=code&client_id=${cc.client_id}&redirect_uri=${encodeURIComponent('http://localhost:3118/callback')}&code_challenge=${challenge}&code_challenge_method=S256`)).status, 302);

// removing the app in Amova stops refresh
await call('/oauth/grants', { method: 'POST', headers: { Authorization: 'Bearer app-session' }, body: JSON.stringify({ remove: reg.client_id }) });
assert.equal((await call('/oauth/token', form({ grant_type: 'refresh_token', refresh_token: tok2.refresh_token, client_id: reg.client_id }))).status, 400);
console.log('connector sign-in: all checks passed');
