// Checks Amova's Stripe webhook end to end without the network: node server/pay.test.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import worker from './worker.js';

const kv = new Map(), sent = [], stripeCalls = [];
const env = { STRIPE_WHSEC: 'whsec_test', STRIPE_KEY: 'sk_test_x', RESEND_KEY: 're_test', SESSION_KEY: 'k',
  AMOVA: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); }, list: async () => ({ keys: [] }) } };
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url.startsWith('https://api.resend.com')) { sent.push(JSON.parse(init.body)); return new Response('{}'); }
  if (url.startsWith('https://api.stripe.com')) { stripeCalls.push([init.method, url, String(init.body || '')]);
    if (url.includes('/billing_portal/sessions')) return new Response(JSON.stringify({ url: 'https://billing.stripe.com/session/x' }));
    if (url.includes('/invoices/')) return new Response(JSON.stringify({ hosted_invoice_url: 'https://invoice.stripe.com/i/x' }));
    if (url.includes('/payment_intents/')) return new Response(JSON.stringify({ latest_charge: { receipt_url: 'https://pay.stripe.com/receipts/x' } }));
    return new Response('{}'); }
  throw new Error('unexpected fetch ' + url);
};
let n = 0;
async function hook(type, object, opts = {}) {
  const body = JSON.stringify({ id: opts.id || 'evt_' + (++n), type, livemode: true, data: { object } }), t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', opts.secret || env.STRIPE_WHSEC).update(t + '.' + body).digest('hex');
  const r = await worker.fetch(new Request('https://api.example/pay/webhook', { method: 'POST', body, headers: { 'Stripe-Signature': `t=${t},v1=${v1}` } }), env, { waitUntil() {} });
  return [r.status, await r.json()];
}
const pro = uid => JSON.parse(kv.get('pro:' + uid) || 'null');
const DAY = 864e5, uid = 'google:42', ref = Buffer.from(uid).toString('base64url');
kv.set('user:' + uid, JSON.stringify({ email: 'traveller@example.com', name: 'Test Traveller' }));

// a bad signature is refused
assert.equal((await hook('invoice.paid', {}, { secret: 'whsec_wrong' }))[0], 400);

// yearly Pro bought
let [s] = await hook('checkout.session.completed', { client_reference_id: ref, payment_status: 'paid', mode: 'subscription', subscription: 'sub_1', customer: 'cus_1', invoice: 'in_1', amount_total: 3149, currency: 'usd', metadata: { plan: 'year' }, customer_details: { email: 'traveller@example.com' } });
assert.equal(s, 200); assert.equal(pro(uid).plan, 'year'); assert.ok(pro(uid).until > Date.now() + 360 * DAY); assert.equal(kv.get('cus:cus_1'), uid);
assert.equal(sent.at(-1).subject, 'Welcome to Amova Pro'); assert.match(sent.at(-1).html, /invoice\.stripe\.com/); assert.match(sent.at(-1).html, /USD 31\.49/);

// the same event again does nothing
const before = sent.length; assert.equal((await hook('invoice.paid', { customer: 'cus_1', lines: { data: [] } }, { id: 'evt_dup' }))[1].ok, true);
assert.equal((await hook('invoice.paid', { customer: 'cus_1', lines: { data: [] } }, { id: 'evt_dup' }))[1].duplicate, true); assert.equal(sent.length, before);

// renewal extends the year and emails a receipt
const end = Math.floor(Date.now() / 1000) + 730 * 86400;
await hook('invoice.paid', { customer: 'cus_1', billing_reason: 'subscription_cycle', amount_paid: 3149, currency: 'usd', hosted_invoice_url: 'https://invoice.stripe.com/i/2', lines: { data: [{ period: { end } }] } });
assert.ok(pro(uid).until >= end * 1000); assert.equal(sent.at(-1).subject, 'Amova Pro renewed');

// failed renewal emails the customer
await hook('invoice.payment_failed', { customer: 'cus_1', billing_reason: 'subscription_cycle' }); assert.match(sent.at(-1).subject, /couldn't renew/);

// cancel in the billing page: still Pro until the year ends; undo clears it
await hook('customer.subscription.updated', { id: 'sub_1', customer: 'cus_1', cancel_at_period_end: true });
assert.equal(pro(uid).canceled, true); assert.ok(pro(uid).until > Date.now()); assert.match(sent.at(-1).subject, /will end on/);
await hook('customer.subscription.updated', { id: 'sub_1', customer: 'cus_1', cancel_at_period_end: false }); assert.equal(pro(uid).canceled, false);

// full refund of the yearly plan: Pro off now and the subscription is stopped
await hook('charge.refunded', { customer: 'cus_1', payment_intent: 'pi_sub', amount: 3149, amount_refunded: 3149, refunded: true, currency: 'usd', receipt_url: 'https://pay.stripe.com/receipts/r' });
assert.ok(pro(uid).until <= Date.now()); assert.equal(pro(uid).refunded, true); assert.ok(stripeCalls.some(c => c[0] === 'DELETE' && c[1].endsWith('/subscriptions/sub_1')));
assert.equal(sent.at(-1).subject, 'Your refund for Amova Pro');
const sentNow = sent.length; await hook('customer.subscription.deleted', { id: 'sub_1', customer: 'cus_1', status: 'canceled' }); assert.equal(sent.length, sentNow);   // no second "ended" email

// Trip Pass, then a partial refund keeps it, a full refund takes its 30 days back
await hook('checkout.session.completed', { client_reference_id: ref, payment_status: 'paid', mode: 'payment', customer: 'cus_1', payment_intent: 'pi_pass', amount_total: 734, currency: 'usd' });
assert.equal(pro(uid).plan, 'pass'); assert.ok(pro(uid).until > Date.now() + 29 * DAY); assert.match(sent.at(-1).html, /pay\.stripe\.com\/receipts/);
await hook('charge.refunded', { customer: 'cus_1', payment_intent: 'pi_pass', amount: 734, amount_refunded: 200, refunded: false, currency: 'usd' }); assert.ok(pro(uid).until > Date.now() + 29 * DAY);
await hook('charge.refunded', { customer: 'cus_1', payment_intent: 'pi_pass', amount: 734, amount_refunded: 734, refunded: true, currency: 'usd' }); assert.ok(pro(uid).until <= Date.now() + 1000);

// Business bought: Business emails carry the Business label
await hook('checkout.session.completed', { client_reference_id: ref, payment_status: 'paid', mode: 'subscription', subscription: 'sub_2', customer: 'cus_1', amount_total: 18375, currency: 'usd', metadata: { plan: 'business' } });
assert.equal(pro(uid).plan, 'business'); assert.equal(sent.at(-1).subject, 'Welcome to Amova Business');

// an unpaid subscription ends at once
await hook('customer.subscription.deleted', { id: 'sub_2', customer: 'cus_1', status: 'unpaid' }); assert.ok(pro(uid).until <= Date.now()); assert.equal(sent.at(-1).subject, 'Amova Business has ended');

// unknown customers are skipped
assert.equal((await hook('invoice.paid', { customer: 'cus_other', lines: { data: [] } }))[1].skipped, 'unknown customer');

// billing page for the signed-in customer
const exp = Math.floor(Date.now() / 1000) + 3600, sig = createHmac('sha256', 'k').update(encodeURIComponent(uid) + '.' + exp).digest('base64url');
const pr = await worker.fetch(new Request('https://api.example/pay/portal', { method: 'POST', body: '{"back":"https://amovatravel.com/"}', headers: { Origin: 'https://amovatravel.com', Authorization: `Bearer ${encodeURIComponent(uid)}.${exp}.${sig}` } }), env, { waitUntil() {} });
assert.equal((await pr.json()).url, 'https://billing.stripe.com/session/x'); assert.match(stripeCalls.find(c => c[1].includes('billing_portal'))[2], /customer=cus_1/);
console.log('pay webhook: all checks passed');
