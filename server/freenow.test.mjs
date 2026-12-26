// Checks the "free for now" switch without the network: node server/freenow.test.mjs
// Nothing is sold (checkout is off), and Amova AI needs a signed-in account instead of a paid plan.
import assert from 'node:assert/strict';
import worker from './worker.js';

const kv = new Map();
const env = { ANTHROPIC_KEY: 'test', STRIPE_KEY: 'sk_test_x', SESSION_KEY: 'k',
  AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [] }) } };
globalThis.fetch = async url => { throw new Error('unexpected fetch ' + url); };
const call = async (path, body) => {
  const r = await worker.fetch(new Request('https://api.example' + path, { method: 'POST', body: JSON.stringify(body), headers: { Origin: 'https://amovatravel.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' } }), env, { waitUntil() {} });
  return [r.status, await r.json()];
};

// checkout is switched off, even with Stripe's key set
let [s, j] = await call('/pay/checkout', { kind: 'year' });
assert.equal(s, 403); assert.equal(j.enabled, false);

// Amova AI asks a visitor to sign in (not to pay)
[s, j] = await call('/ai', { system: "You are Amova's travel planner. Help.", messages: [{ role: 'user', content: 'Plan Rome' }], trip: { id: 'trip-1' } });
assert.equal(s, 401); assert.equal(j.signin, true); assert.doesNotMatch(JSON.stringify(j), /Pro|Pass|pay/i);

console.log('Free for now: all checks passed');
