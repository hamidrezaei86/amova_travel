// Sign in to Amova from Claude, ChatGPT and other MCP clients (OAuth 2.1 with PKCE, as the MCP spec asks).
// - /.well-known/oauth-protected-resource[/mcp] and /.well-known/oauth-authorization-server: where the client learns how to sign in
// - /oauth/register: a client registers itself (dynamic registration); a client may instead use a URL as its id (client ID metadata document)
// - /oauth/authorize: checks the request and sends the person to amovatravel.com/connect.html, where they sign in to Amova and allow or deny
// - /oauth/request, /oauth/approve: used by that page (approve needs the person's Amova session); /oauth/review-code + /oauth/review-approve: emailed-code sign-in for directory reviewers' demo account
// - /oauth/token: swaps the one-time code for an access token (1 hour) and a refresh token (90 days, replaced on every use)
// - /oauth/revoke: the client or the person ends the connection
// Access tokens are signed, not stored; refresh tokens and codes are stored only as hashes.
const ISSUER = 'https://api.amovatravel.com', RESOURCE = ISSUER + '/mcp', PAGE = 'https://amovatravel.com/connect.html';
const SCOPE = 'trips', HOUR = 3600, enc = new TextEncoder();
const REVIEWERS = ['mcp-review@theaicompany.org', 'support@amovatravel.com'];   // OpenAI's plugin review team (their published demo-account address), and Amova's own inbox for testing
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rnd = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function sign(key, data) { const k = await crypto.subtle.importKey('raw', enc.encode('mcp-oauth:' + key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data))); }
const same = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };   // constant-time compare
const J = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type,Authorization,Mcp-Protocol-Version', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', ...extra } });
const err = (error, description, status = 400) => J({ error, error_description: description }, status);
const PAGE_CORS = { 'Access-Control-Allow-Origin': 'https://amovatravel.com', Vary: 'Origin' };
// where a client may send the person back to: any https address, or a loopback address for local tools
const LOOP = ['localhost', '127.0.0.1', '[::1]'];
// is the requested return address one the app registered? Loopback addresses (Claude Code) match on any port (RFC 8252 7.3)
const sameRedirect = (list, ru) => list.some(r => { if (r === ru) return true; try { const a = new URL(r), b = new URL(ru); return a.protocol === 'http:' && b.protocol === 'http:' && LOOP.includes(a.hostname) && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search; } catch (e) { return false; } });
const okRedirect = u => { try { const x = new URL(u); return !x.hash && (x.protocol === 'https:' || (x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname))); } catch (e) { return false; } };

export const PROTECTED = { resource: RESOURCE, authorization_servers: [ISSUER], scopes_supported: [SCOPE], bearer_methods_supported: ['header'], resource_name: 'Amova Travel', resource_documentation: 'https://amovatravel.com/help.html' };
export const META = { issuer: ISSUER, authorization_endpoint: ISSUER + '/oauth/authorize', token_endpoint: ISSUER + '/oauth/token', registration_endpoint: ISSUER + '/oauth/register', revocation_endpoint: ISSUER + '/oauth/revoke',
  response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
  scopes_supported: [SCOPE], client_id_metadata_document_supported: true, service_documentation: 'https://amovatravel.com/help.html' };
export const CHALLENGE = `Bearer error="invalid_token", error_description="Sign in to Amova to use your account", resource_metadata="${ISSUER}/.well-known/oauth-protected-resource", scope="${SCOPE}"`;

async function client(kv, id) {
  if (/^https:\/\//.test(id || '')) {   // client ID metadata document: the id is a URL that describes the client
    try { const u = new URL(id); if (u.pathname === '/' ) return null;
      const r = await fetch(id, { headers: { Accept: 'application/json' }, cf: { cacheTtl: 3600 } }); if (!r.ok) return null; const t = await r.text(); if (t.length > 20000) return null; const d = JSON.parse(t);
      if (d.client_id !== id || !Array.isArray(d.redirect_uris)) return null;
      return { name: u.hostname === 'claude.ai' ? 'Claude' : u.hostname === 'chatgpt.com' ? 'ChatGPT' : u.hostname, redirect_uris: d.redirect_uris.filter(okRedirect).slice(0, 10), host: u.hostname };
    } catch (e) { return null; } }
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(id || '')) return null;
  return JSON.parse(await kv.get('ocl:' + id) || 'null');
}
async function issue(kv, key, uid, cid, scope) {
  const exp = Math.floor(Date.now() / 1000) + HOUR, body = b64u(enc.encode(JSON.stringify({ u: uid, c: cid, s: scope, e: exp }))), at = 'amv1.' + body + '.' + await sign(key, body);
  const rt = 'amr1.' + rnd(32); await kv.put('ort:' + await sha(rt), JSON.stringify({ uid, cid, scope, at: Date.now() }), { expirationTtl: 90 * 86400 });
  return { access_token: at, token_type: 'Bearer', expires_in: HOUR, refresh_token: rt, scope };
}
// the signed-in Amova person behind an MCP request, or null
export async function bearer(req, key) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''); const [v, body, sig] = t.split('.');
  if (v !== 'amv1' || !body || !sig || !same(await sign(key, body), sig)) return null;
  try { const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)))); return c.e > Date.now() / 1000 && c.u ? { uid: c.u, client: c.c, scope: c.s } : null; } catch (e) { return null; }
}

// h: { session(req) → uid of an Amova app session, key: the server's signing key, user(uid) → stored profile }
export async function oauth(req, env, url, h) {
  const p = url.pathname, kv = env.AMOVA;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': req.headers.get('Origin') === 'https://amovatravel.com' ? 'https://amovatravel.com' : '*', 'Access-Control-Allow-Headers': 'Content-Type,Authorization,Mcp-Protocol-Version', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } });
  if (p === '/.well-known/oauth-protected-resource' || p === '/.well-known/oauth-protected-resource/mcp') return J(PROTECTED, 200, { 'Cache-Control': 'public, max-age=3600' });
  if (p === '/.well-known/oauth-authorization-server' || p === '/.well-known/openid-configuration' || p === '/.well-known/oauth-authorization-server/mcp') return J(META, 200, { 'Cache-Control': 'public, max-age=3600' });

  if (p === '/oauth/register' && req.method === 'POST') {
    let d; try { d = await req.json(); } catch (e) { return err('invalid_client_metadata', 'JSON body needed'); }
    const uris = Array.isArray(d.redirect_uris) ? d.redirect_uris.map(String) : [];
    if (!uris.length || uris.length > 10 || !uris.every(okRedirect)) return err('invalid_redirect_uri', 'redirect_uris must be https (or loopback http) addresses');
    const id = rnd(18), rec = { name: String(d.client_name || 'An app').slice(0, 80), redirect_uris: uris, host: new URL(uris[0]).hostname, created: Date.now() };
    await kv.put('ocl:' + id, JSON.stringify(rec), { expirationTtl: 400 * 86400 });
    return J({ client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: rec.name, redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: SCOPE }, 201);
  }

  if (p === '/oauth/authorize' && req.method === 'GET') {
    const q = url.searchParams, cid = q.get('client_id') || '', ru = q.get('redirect_uri') || '', c = await client(kv, cid);
    if (!c) return new Response('Unknown app. Remove the Amova connector and add it again.', { status: 400 });
    if (!sameRedirect(c.redirect_uris, ru)) return new Response('This return address is not registered for the app.', { status: 400 });
    const back = (e, d) => { const u = new URL(ru); u.searchParams.set('error', e); if (d) u.searchParams.set('error_description', d); if (q.get('state')) u.searchParams.set('state', q.get('state')); u.searchParams.set('iss', ISSUER); return Response.redirect(u.toString(), 302); };
    if (q.get('response_type') !== 'code') return back('unsupported_response_type');
    if (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(q.get('code_challenge') || '')) return back('invalid_request', 'PKCE with S256 is required');
    const id = rnd(15);
    await kv.put('oreq:' + id, JSON.stringify({ cid, name: c.name, host: c.host || new URL(ru).hostname, ru, state: q.get('state') || '', ch: q.get('code_challenge'), scope: SCOPE }), { expirationTtl: 900 });
    return Response.redirect(PAGE + '?id=' + id, 302);
  }
  if (p === '/oauth/request' && req.method === 'GET') {   // the consent page asks what it is approving
    const r = JSON.parse(await kv.get('oreq:' + (url.searchParams.get('id') || '').slice(0, 30)) || 'null');
    return r ? J({ app: r.name, host: r.host, scope: r.scope }, 200, PAGE_CORS) : J({ error: 'expired' }, 404, PAGE_CORS);
  }
  // App-directory reviewers (OpenAI's review team) sign in to a separate demo account with a one-time code emailed to their
  // published review address, because Amova itself only offers Google and Microsoft sign-in. No password exists anywhere.
  if (p === '/oauth/review-code' && req.method === 'POST') {
    let b = {}; try { b = await req.json(); } catch (e) {}
    const em = String(b.email || '').trim().toLowerCase(), rid = String(b.id || '').slice(0, 30);
    if (!REVIEWERS.includes(em)) return J({ error: 'this email is not a reviewer account' }, 403, PAGE_CORS);
    if (!await kv.get('oreq:' + rid)) return J({ error: 'this sign-in request has expired; start again from the app' }, 404, PAGE_CORS);
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await kv.put('orc:' + rid, JSON.stringify({ h: await sha(code), n: 0 }), { expirationTtl: 900 });
    const sent = h.mail ? await h.mail(em, code) : false;
    return sent ? J({ sent: true }, 200, PAGE_CORS) : J({ error: 'the code could not be emailed; try again' }, 502, PAGE_CORS);
  }
  if ((p === '/oauth/approve' || p === '/oauth/review-approve') && req.method === 'POST') {
    let b = {}; try { b = await req.json(); } catch (e) {}
    let uid;
    if (p === '/oauth/review-approve') {
      const ck = 'orc:' + String(b.id || '').slice(0, 30), c = JSON.parse(await kv.get(ck) || 'null');
      if (!c || c.n >= 5) { if (c) await kv.delete(ck); return J({ error: 'the code has expired; send a new one' }, 401, PAGE_CORS); }
      if (!same(await sha(String(b.code || '').replace(/\D/g, '')), c.h)) { c.n++; await kv.put(ck, JSON.stringify(c), { expirationTtl: 900 }); return J({ error: 'wrong code' }, 401, PAGE_CORS); }
      await kv.delete(ck); uid = 'review-demo';
    } else { uid = await h.session(req); if (!uid) return J({ error: 'not signed in' }, 401, PAGE_CORS); }
    const k = 'oreq:' + String(b.id || '').slice(0, 30), r = JSON.parse(await kv.get(k) || 'null'); if (!r) return J({ error: 'this sign-in request has expired; start again from the app' }, 404, PAGE_CORS);
    await kv.delete(k); const u = new URL(r.ru);
    if (b.allow !== true) { u.searchParams.set('error', 'access_denied'); u.searchParams.set('error_description', 'The person declined'); }
    else { const code = rnd(24); await kv.put('oco:' + await sha(code), JSON.stringify({ uid, cid: r.cid, ru: r.ru, ch: r.ch, scope: r.scope }), { expirationTtl: 600 }); u.searchParams.set('code', code);
      const grants = JSON.parse(await kv.get('ogr:' + uid) || '[]').filter(g => g.cid !== r.cid); grants.unshift({ cid: r.cid, name: r.name, host: r.host, at: Date.now() }); await kv.put('ogr:' + uid, JSON.stringify(grants.slice(0, 20))); }
    if (r.state) u.searchParams.set('state', r.state); u.searchParams.set('iss', ISSUER);
    return J({ redirect: u.toString() }, 200, PAGE_CORS);
  }

  if (p === '/oauth/token' && req.method === 'POST') {
    const ct = req.headers.get('Content-Type') || ''; let f;
    try { f = ct.includes('json') ? new URLSearchParams(Object.entries(await req.json()).map(([a, b]) => [a, String(b)])) : new URLSearchParams(await req.text()); } catch (e) { return err('invalid_request', 'bad body'); }
    const gt = f.get('grant_type'), cid = f.get('client_id') || '';
    if (gt === 'authorization_code') {
      const k = 'oco:' + await sha(f.get('code') || '-'), c = JSON.parse(await kv.get(k) || 'null'); if (!c) return err('invalid_grant', 'code expired or already used');
      await kv.delete(k);
      if (c.cid !== cid || c.ru !== f.get('redirect_uri')) return err('invalid_grant', 'code was issued to another app or address');
      if (!same(await sha(f.get('code_verifier') || ''), c.ch)) return err('invalid_grant', 'PKCE check failed');
      return J(await issue(kv, h.key, c.uid, c.cid, c.scope));
    }
    if (gt === 'refresh_token') {
      const k = 'ort:' + await sha(f.get('refresh_token') || '-'), r = JSON.parse(await kv.get(k) || 'null'); if (!r || (cid && r.cid !== cid)) return err('invalid_grant', 'refresh token expired or revoked');
      if (!JSON.parse(await kv.get('ogr:' + r.uid) || '[]').some(g => g.cid === r.cid)) { await kv.delete(k); return err('invalid_grant', 'access was removed in Amova'); }
      await kv.delete(k); return J(await issue(kv, h.key, r.uid, r.cid, r.scope));
    }
    return err('unsupported_grant_type', 'use authorization_code or refresh_token');
  }
  if (p === '/oauth/revoke' && req.method === 'POST') {
    const f = new URLSearchParams(await req.text().catch(() => '')), t = f.get('token') || '';
    if (t.startsWith('amr1.')) await kv.delete('ort:' + await sha(t));
    return new Response(null, { status: 200, headers: { 'Access-Control-Allow-Origin': '*' } });
  }
  if (p === '/oauth/grants') {   // the signed-in person sees and removes apps connected to their account (Settings in the app)
    const uid = await h.session(req); if (!uid) return J({ error: 'not signed in' }, 401, PAGE_CORS);
    let grants = JSON.parse(await kv.get('ogr:' + uid) || '[]');
    if (req.method === 'POST') { let b = {}; try { b = await req.json(); } catch (e) {} grants = grants.filter(g => g.cid !== b.remove); await kv.put('ogr:' + uid, JSON.stringify(grants)); }
    return J({ grants: grants.map(g => ({ id: g.cid, app: g.name, host: g.host, at: g.at })) }, 200, PAGE_CORS);
  }
  return null;
}
