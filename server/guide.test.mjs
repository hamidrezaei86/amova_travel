// Checks the audio guide words without the network: node server/guide.test.mjs
import assert from 'node:assert/strict';
import worker from './worker.js';

const kv = new Map();
const env = { SESSION_KEY: 'k', ANTHROPIC_KEY: 'sk-test', AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); },
  list: async ({ prefix }) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
const PAGES = { 111: { pageid: 111, title: 'Dom Luís I Bridge', extract: 'The Dom Luís I Bridge is a double-deck metal arch bridge over the Douro between Porto and Vila Nova de Gaia. '.repeat(5) },
  222: { pageid: 222, title: 'Cotroceni Palace', extract: 'Cotroceni Palace is the residence of the President of Romania in Bucharest. '.repeat(5) } };
const whole = 'Stand on the upper deck and look down at the river, where the boats pass below you. '.repeat(14).trim();
let claude = [], calls = 0;   // queued answers from the writing step: { text, stop }
globalThis.fetch = async (url, init = {}) => { url = String(url);
  if (url.startsWith('https://en.wikipedia.org/w/api.php')) { const u = new URL(url), id = u.searchParams.get('pageids'), t = u.searchParams.get('titles');
    const pg = id ? PAGES[id] : Object.values(PAGES).find(p => p.title === t); return Response.json({ query: { pages: pg ? { [pg.pageid]: pg } : { '-1': { title: t, missing: '' } } } }); }
  if (url === 'https://api.anthropic.com/v1/messages') { calls++; const a = claude.shift() || { text: whole, stop: 'end_turn' }; return Response.json({ content: [{ type: 'text', text: a.text }], stop_reason: a.stop }); }
  return new Response('ok'); };
const ctx = { waitUntil: () => {} };
const guide = async body => { const r = await worker.fetch(new Request('https://api.amovatravel.com/guide', { method: 'POST', body: JSON.stringify(body), headers: { Origin: 'https://amovatravel.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.' + Math.floor(Math.random() * 200) } }), env, ctx); return { status: r.status, body: await r.json() }; };
const kept = k => JSON.parse(kv.get(k) || 'null');

// a guide that ran out of room is cut back to its last whole sentence before it is kept
claude.push({ text: whole + ' Then the engineers decided that the', stop: 'max_tokens' });
let r = await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'en', city: 'Porto' });
assert.equal(r.status, 200); assert.equal(r.body.by, 'claude'); assert.equal(r.body.text, whole); assert.equal(kept('guide2:en:a:111').text, whole);

// a guide kept cut short before this fix is written again on the next visit
kv.set('guide2:en:k:111', JSON.stringify({ name: 'Dom Luís I Bridge', lang: 'en', kids: true, text: whole + ' And then the', by: 'claude' }));
calls = 0; r = await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'en', kids: true, city: 'Porto' });
assert.equal(calls, 1); assert.equal(r.body.text, whole); assert.equal(kept('guide2:en:k:111').text, whole);

// a good kept guide is served as it is, with no new writing
calls = 0; r = await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'en', city: 'Porto' }); assert.equal(calls, 0); assert.equal(r.body.text, whole);

// from the Amova window inside Claude or ChatGPT Amova's AI key is never used: a kept guide is served, a new one is Wikipedia's own words and is not kept
{ const chatAsk = async (path, body, origin) => { const r = await worker.fetch(new Request('https://api.amovatravel.com' + path, { method: body ? 'POST' : 'GET', ...(body ? { body: JSON.stringify(body) } : {}), headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.201' } }), env, ctx); return { status: r.status, body: await r.json() }; };
  const CLAUDE = 'https://abc123.claudemcpcontent.com', GPT = 'https://amova.web-sandbox.oaiusercontent.com'; calls = 0;
  r = await chatAsk('/guide', { name: 'Dom Luís I Bridge', wid: '111', lang: 'en', city: 'Porto' }, CLAUDE); assert.equal(r.body.by, 'claude'); assert.equal(r.body.text, whole);
  r = await chatAsk('/guide', { name: 'Cotroceni Palace', wid: '222', lang: 'en', city: 'Bucharest' }, CLAUDE); assert.equal(r.status, 200); assert.equal(r.body.by, 'wikipedia'); assert.equal(kv.has('guide2:en:a:222'), false);
  for (const o of [CLAUDE, GPT]) { assert.equal((await chatAsk('/ai', null, o)).body.enabled, false); assert.equal((await chatAsk('/ai', { system: "You are Amova's travel planner", messages: [{ role: 'user', content: 'hi' }], trip: { id: 't12345' } }, o)).status, 403); }
  assert.equal(calls, 0); assert.equal((await chatAsk('/ai', null, 'https://amovatravel.com')).body.enabled, true); }

// a page number for another place: refused, nothing written or kept
kv.clear(); calls = 0;
r = await guide({ name: 'Casa da Música', wid: '222', lang: 'en', kids: true, city: 'Porto' });
assert.equal(r.status, 409); assert.equal(calls, 0); assert.equal(kv.has('guide2:en:k:222'), false);
// and one kept under the wrong name before this fix is not served
kv.set('guide2:en:k:222', JSON.stringify({ name: 'Casa da Música', lang: 'en', kids: true, text: whole, by: 'claude' }));
r = await guide({ name: 'Cotroceni Palace', wid: '222', lang: 'en', kids: true, city: 'Bucharest' });
assert.equal(r.status, 200); assert.equal(r.body.name, 'Cotroceni Palace'); assert.equal(calls, 1);

// a near-miss name (another place sharing a word) can't put its own name on the guide kept for everyone: it is written and filed under the page's title
kv.clear(); let asked = ''; { const f = globalThis.fetch; globalThis.fetch = async (url, init) => { if (String(url).includes('anthropic')) asked = JSON.parse(init.body).messages[0].content; return f(url, init); };
  r = await guide({ name: 'Luis Bridge House', wid: '111', lang: 'en', city: 'Porto' }); globalThis.fetch = f; }
assert.match(asked, /^Place: Dom Luís I Bridge, Porto/); assert.equal(r.status, 200); assert.equal(kept('guide2:en:a:111').name, 'Dom Luís I Bridge');

// an error message or apology from the writing step is never kept as the guide
kv.clear();
claude.push({ text: "I'm sorry, but I can't write a guide from these notes.", stop: 'end_turn' });
r = await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'en', city: 'Porto' });
assert.equal(r.status, 200); assert.equal(r.body.by, 'wikipedia'); assert.doesNotMatch(r.body.text, /sorry/i);
assert.ok(kept('guide2:en:a:111').at, 'plain Wikipedia text is kept with its time, so the written guide replaces it within hours');
// within those hours it is served without asking again; after them it is written again
calls = 0; await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'en', city: 'Porto' }); assert.equal(calls, 0);
const old = kept('guide2:en:a:111'); old.at = Date.now() - 7 * 3600e3; kv.set('guide2:en:a:111', JSON.stringify(old));
r = await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'en', city: 'Porto' }); assert.equal(calls, 1); assert.equal(r.body.by, 'claude');

// the writing step's "not this place" answer is refused
kv.clear(); claude.push({ text: 'NOMATCH', stop: 'end_turn' });
r = await guide({ name: 'Dom Luís I Bridge', lang: 'en', city: 'Porto' }); assert.equal(r.status, 409); assert.equal(kv.size, 0);

// Farsi gets more room than English, and the writing step doesn't think (thinking used up the room before)
let maxTokens = 0, sent = null; const f0 = globalThis.fetch; globalThis.fetch = async (url, init) => { if (String(url).includes('anthropic')) { sent = JSON.parse(init.body); maxTokens = sent.max_tokens; } return f0(url, init); };
kv.clear(); await guide({ name: 'Dom Luís I Bridge', wid: '111', lang: 'fa', city: 'Porto' }); assert.ok(maxTokens >= 2000); assert.deepEqual(sent.thinking, { type: 'disabled' }); assert.equal(sent.output_config.effort, 'low');
console.log('Audio guide words: all checks passed');
