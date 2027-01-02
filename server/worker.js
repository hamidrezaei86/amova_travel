import { mcp } from './mcp.js';
import { WL_CONSENT, WL_CV } from './consent.js';
import { liveRoute, LiveWindow } from './live.js';
export { LiveWindow };   // the open Amova window in a chat (Durable Object, see wrangler.toml)
import { oauth, bearer, CHALLENGE } from './oauth.js';   // sign in to Amova from Claude and ChatGPT (OAuth for the /mcp connector)
import { partnerCodes, searchTours, searchHotelRates, searchHotelPhotos, hotelRatesAllowed, hotelInfo } from './partners.js';   // booking partners: affiliate links and live tour and hotel searches
import { weather } from './weather.js';   // /wx: Open-Meteo weather through the server (commercial key stays here)
import * as M from './emails.js';   // every email Amova sends, in the website's midnight-and-gold design
import { startState, startFinish, startForget } from './start.js';   // the first trip in four steps, and the two months of Pro for finishing it
import { feedbackRow, saveFeedback, markEmailed, sweepFeedback, forgetFeedback, listFeedback } from './feedback.js';   // the feedback log (D1)
import { sendInvite, stopInvites, imOn, fullName } from './invitemail.js';   // Share > invite by email
import { tripMailApi, tripMailStop, tripsSaved, tripRun, forgetTripMail, TM_CRON } from './triprun.js';   // emails at each stop of a trip and back home (switch: TRIP_MAIL_LIVE)
import { guideOk, endAtSentence, sameTitle } from './guidecheck.js';   // audio guide checks: whole, for the right place, never an error message
import { linkWatch, linksOff } from './linkcheck.js';   // official website and ticket links on place cards: dead ones come off by themselves
import { hasEdge, edgeGet, edgePut, edgeDel, countGet, countSet, sharedGet, sharedAdd, trimOldest } from './edgecache.js';
import { emailStart, emailVerify, googleAccount, acctKey, EmailGate } from './emailsign.js';   // sign in with an email address and a one-time code; one account per mailbox
export { EmailGate };   // counts email codes and tries per address (Durable Object, see wrangler.toml)   // day counters and map look-ups in the edge cache: few KV writes (the free plan has 1,000 a day)
// Deployed by Cloudflare Workers Builds from github.com/hamidrezaei86/amova (server/) on every push to main.
// Amova server (Cloudflare Worker, free plan)
// - /auth: turns a Google or Microsoft sign-in into a Amova session (only sign-ins made through Amova's own app are accepted)
// - /me/trip: keeps each user's trip so it syncs between devices, plus one earlier copy as a safety backup
// - /me/memory: the user's travel memory (notes they keep and preferences learned from their choices), synced between devices
// - /me (DELETE): deletes the account and all its data
// - /cache/overpass: remembers public map lookups (cafés, restaurants) so repeat requests are instant
// - /err: receives short crash notes from the app (message and code location only) so problems get fixed
// - /mcp: the Amova connector for Claude and ChatGPT (see mcp.js)
// - /ev, /feedback: anonymous usage counts and in-app feedback (kept in the feedback log, see feedback.js); /admin shows them (admin key)
// - /tours: tours and tickets from Viator's partner API (when its key is set)
// - /transit/near: live public transport departures near a point (Transit API, when its key is set; kept under the free 1,500 calls a month)
// - /hotel-rates: live room prices for the trip dates (LiteAPI, when its key is set)
// - /admin/export, /admin/import: weekly off-site backup and restore (admin keys only)
// - /pay/checkout, /pay/portal, /pay/webhook, /me/pro: Amova Pro and Business through Stripe (branded checkout, the customer's own billing
//   page, Stripe-signed webhooks that grant, renew, cancel and refund plans and email the customer) and the signed-in user's Pro status
// - /me/invite/email, /invite-mail/stop: email one invitation with a personal note; the invited person can stop all of them (invitemail.js)
// - /me/trip-mail, /trip-mail/stop: emails at each stop of a trip and back home, only for trips the traveler said yes to (triprun.js)
// - /me/invite, /me/ref: the account's invitation link and wallet, and which link brought a new account (credit only once WALLET_ON is true)
// - every busy route has an hourly cap per address (see CAPS) so one bad actor can't use up the free plan
// - /status: public health page: server version, approximate use of the free plan today, and today's app errors
const ORIGINS = ['https://amovatravel.com', 'https://www.amovatravel.com', 'capacitor://localhost', 'http://localhost', 'http://localhost:8080'];
const GOOGLE_CLIENTS = ['233536196878-843has094vmppelok2i589uvv33ub158.apps.googleusercontent.com', '233536196878-vlslvl02cq3n8ir3t198h6nm5bv3nmfv.apps.googleusercontent.com'];
const MS_CLIENT = '34a6eda6-18b0-4109-8f99-d64b5dc01647', MS_SIGNIN = false;
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function hmac(key, data) { const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(data))); }
async function sha(s) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
// The Amova app shown inside Claude (MCP Apps view) runs from a sandbox origin on claudemcpcontent.com. Sign-in uses bearer tokens, not cookies, so this adds no credentialed access.
const EMBED_ORIGIN = /^https:\/\/[a-z0-9-]+\.claudemcpcontent\.com$/;
const okOrigin = req => { const o = req.headers.get('Origin') || ''; return ORIGINS.includes(o) || EMBED_ORIGIN.test(o); };
// Amova inside Claude or ChatGPT: the person's own assistant does the thinking there, so nothing asked from that window may use Amova's AI key (owner's rule, 30 Dec 2026)
const inChat = req => { const o = req.headers.get('Origin') || ''; return EMBED_ORIGIN.test(o) || /\.oaiusercontent\.com$/.test(o); };
function cors(req) { const o = req.headers.get('Origin') || ''; return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) || EMBED_ORIGIN.test(o) ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Admin-Key,X-Live-Key', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }; }
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } });
let KEY;
async function skey(env) { if (KEY) return KEY; KEY = env.SESSION_KEY || await env.AMOVA.get('cfg:session_key'); if (!KEY) { KEY = b64u(crypto.getRandomValues(new Uint8Array(32))); await env.AMOVA.put('cfg:session_key', KEY); } return KEY; }

// ---- Amova Business: a company account with up to 10 travellers, a main owner and co-owners ----
const SEATS = 10, normEmail = e => String(e || '').trim().toLowerCase(), okEmail = e => /^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$/i.test(e);
async function orgOf(env, uid) { const id = await env.AMOVA.get('orgof:' + uid); return id ? JSON.parse(await env.AMOVA.get('org:' + id) || 'null') : null; }
async function bizPlan(env, org) { const r = JSON.parse(await env.AMOVA.get('pro:' + (org.payer || org.owner)) || 'null') || {}; return { active: r.plan === 'business' && r.until > Date.now(), until: r.until || 0, canceled: !!r.canceled }; }
// Stripe payments: Amova's own payment links and prices (only these unlock Pro or Business)
const BIZ_LINKS = ['plink_1UfwNn2ZaGvtISUkumOH04zO', 'plink_1Uhlvp2ZaGvtISUkJFJsstbO'];   // Business: old link, current link
const AMOVA_LINKS = ['plink_1UfbLM2ZaGvtISUkKjhAzgFE', 'plink_1UfbLN2ZaGvtISUkYGQaYqXQ', 'plink_1Uhlvo2ZaGvtISUkmkYomVII', ...BIZ_LINKS];   // Pro yearly (old), Trip Pass, Pro yearly (current)
const AMOVA_PRICES = ['price_1UfbLC2ZaGvtISUkKaQ2ZZad', 'price_1UfbLD2ZaGvtISUkSwzetuvG', 'price_1UfwNg2ZaGvtISUksqowJxHP'];
const STRIPE_IPS = ['3.18.12.63', '3.130.192.231', '13.235.14.237', '13.235.122.149', '18.211.135.69', '35.154.171.200', '52.15.183.38', '54.88.130.119', '54.88.130.237', '54.187.174.169', '54.187.205.235', '54.187.216.72'];
let ipCache = null;
async function stripeIps(env) {   // Stripe's published webhook addresses, refreshed daily, with the known list as a fallback
  if (ipCache && ipCache.at > Date.now() - 864e5) return ipCache.ips;
  let ips = STRIPE_IPS; try { const r = await fetch('https://stripe.com/files/ips/ips_webhooks.json', { cf: { cacheTtl: 86400 } }); const j = await r.json(); if (Array.isArray(j.WEBHOOKS) && j.WEBHOOKS.length) ips = j.WEBHOOKS; } catch (x) {}
  ipCache = { ips, at: Date.now() }; return ips; }
// Amova Travel's own Stripe account (12 Dec 2026): STRIPE_KEY_TRAVEL, with its prices, links and webhook secret in KV cfg:stripe_travel
const sk = env => env.STRIPE_KEY_TRAVEL || env.STRIPE_KEY;
let TCFG = null, TCFG_AT = 0;
async function tcfg(env) { if (TCFG && TCFG_AT > Date.now() - 300e3) return TCFG; try { TCFG = JSON.parse(await env.AMOVA.get('cfg:stripe_travel') || 'null') || {}; } catch (x) { TCFG = {}; } TCFG_AT = Date.now(); return TCFG; }
function ours(o, type, c = {}) {   // is this Stripe object a purchase of Amova Pro, Trip Pass or Business?
  const links = [...AMOVA_LINKS, ...(c.links || [])], prices = [...AMOVA_PRICES, ...(c.prices || [])];
  if (type === 'checkout.session.completed') return links.includes(o.payment_link) || (o.metadata || {}).app === 'amova';
  if (type === 'invoice.paid') return (o.lines?.data || []).some(l => prices.includes(l.price?.id || l.pricing?.price_details?.price || l.plan?.id));
  if (type === 'invoice.payment_failed') return (o.lines?.data || []).some(l => prices.includes(l.price?.id || l.pricing?.price_details?.price || l.plan?.id));
  if (type === 'customer.subscription.deleted' || type === 'customer.subscription.updated') return (o.items?.data || []).some(i => prices.includes(i.price?.id));
  if (type === 'charge.refunded') return /AMOVA/.test(o.calculated_statement_descriptor || o.statement_descriptor || '');
  return false; }
const roleOf = (o, uid) => o.owner === uid ? 'owner' : (o.members.find(m => m.uid === uid && m.status === 'active')?.role === 'coowner' ? 'coowner' : 'member');
const orgOut = (o, uid) => { const admin = roleOf(o, uid) !== 'member';
  return { id: o.id, name: o.name, address: o.address, country: o.country, taxId: o.taxId, costCentre: o.costCentre, approver: o.approver, currency: o.currency, owner: o.owner === uid, role: roleOf(o, uid), ownerName: o.ownerName || '', ownerEmail: admin ? o.ownerEmail || '' : undefined, payerIsOwner: (o.payer || o.owner) === o.owner,
    members: admin ? o.members.map(m => ({ name: m.name, email: m.email, status: m.status, role: m.role || 'traveller', invitedAt: m.invitedAt, joinedAt: m.joinedAt || 0, link: m.status === 'invited' ? m.token : undefined })) : undefined, seats: SEATS }; };
const escH = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mailHtml =({ pre, title, lines = [], cta, link, foot }) => M.layout({ pre, title, lines, cta, link, why: foot });   // the older call form, in the new design
async function sendMail(env, to, m, once) {   // m = a template from emails.js; through Resend, from support@amovatravel.com; quiet if email is not set up
  if (typeof m === 'string') { m = { subject: m, html: once }; once = undefined; }   // older form: sendMail(env, to, subject, mailHtml({...}))
  to = [].concat(to || []).filter(Boolean); if (!env.RESEND_KEY || !to.length || !m) return false;   // once: an id (e.g. Stripe's event id) so a retried event is not emailed twice
  try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_KEY, 'Content-Type': 'application/json', ...(once ? { 'Idempotency-Key': String(once).slice(0, 200) } : {}) }, body: JSON.stringify({ from: 'Amova Travel <support@amovatravel.com>', reply_to: 'support@amovatravel.com', to: to.slice(0, 20), subject: m.subject, html: m.html, text: m.text, headers: m.headers || undefined, tags: m.tag ? [{ name: 'type', value: m.tag }] : undefined }) });
    if (r.ok) try { EV['mail:sent'] = (EV['mail:sent'] || 0) + 1; const mk = 'mail:' + new Date().toISOString().slice(0, 7); await env.AMOVA.put(mk, String(+(await env.AMOVA.get(mk) || 0) + 1), { expirationTtl: 60 * 60 * 24 * 40 }); } catch (e) {}   // the email has gone, so a failed count must not read as a failed send   // monthly count for the running-costs check (Resend free: 3,000 a month)
    return r.ok; } catch (e) { return null; }   // null: no answer, so it may or may not have gone
}
async function stripe(env, method, path, form) {   // a call to Stripe's API with Amova's secret key (never logged or returned)
  const r = await fetch('https://api.stripe.com/v1/' + path, { method, body: form ? new URLSearchParams(form) : undefined, headers: { Authorization: 'Bearer ' + sk(env), ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) } });
  const j = await r.json().catch(() => ({})); return r.ok ? j : { error: j.error?.message || 'stripe ' + r.status }; }
// ---- mailing list (news and tips; it was the launch waiting list until Jan 1, 2027). Canada's anti-spam law (CASL): express consent with the exact wording shown, double opt-in by email,
// a working unsubscribe link in every message, and the sender's name and address in every message (emails.js footer).
// KV wl:<id> = { email, consent, cv, at, src, lang, confirmed, confirmedAt }; id = hash of the address, so one record per address. ----
const net64 = ip => { const [a, b = ''] = ip.split('::'), h = a.split(':').filter(Boolean), t = b.split(':').filter(Boolean); return (ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h).slice(0, 4).join(':'); };   // one home or phone gets a whole IPv6 /64, so it counts as one address
const wlId = async e => (await sha('wl|' + e)).slice(0, 22);
const wlSig = async (env, id, what) => (await hmac(await skey(env), 'wl.' + what + '.' + id)).slice(0, 32);
const wlLinks = async (env, origin, id) => ({ confirm: `${origin}/waitlist/confirm?id=${id}&t=${await wlSig(env, id, 'c')}`, unsub: `${origin}/waitlist/unsub?id=${id}&t=${await wlSig(env, id, 'u')}` });
const wlPage = (title, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escH(title)} · Amova Travel</title><link rel="icon" href="https://amovatravel.com/favicon.svg"><style>body{margin:0;font:17px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,system-ui,sans-serif;background:#f7f3ea;color:#14204a;display:grid;place-items:center;min-height:100vh}main{max-width:460px;margin:24px;background:#fff;border:1px solid #e3dccb;border-radius:20px;padding:32px;text-align:center;box-shadow:0 20px 40px -24px rgba(12,22,51,.25)}h1{font-size:24px;margin:8px 0 10px}p{color:#3d4766;margin:0 0 14px}a.b{display:inline-block;margin-top:6px;background:#0b7d70;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px}img{width:56px;height:56px;border-radius:14px}</style></head><body><main><img src="https://amovatravel.com/amova-icon-180.png" alt=""><h1>${escH(title)}</h1>${body}<a class="b" href="https://amovatravel.com/">Go to Amova Travel</a></main></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
const PLAN_NAME = { year: 'Amova Pro (yearly)', pass: 'Amova Trip Pass (30 days)', business: 'Amova Business (yearly)' };
const money = (cents, cur) => (cur ? String(cur).toUpperCase() + ' ' : '$') + ((+cents || 0) / 100).toFixed(2);
const dayOf = t => new Date(t).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Vancouver' });
async function payMail(env, uid, kind, d) {   // Amova's own emails about a payment; Stripe's receipt (with tax) is linked, not copied
  const u = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}, to = d.to || u.email; if (!to) return false;
  const hi = `Hello${u.name ? ' ' + escH(String(u.name).split(' ')[0]) : ''},`, plan = PLAN_NAME[d.plan] || 'Amova Pro', label = d.plan === 'business' ? 'Amova Business' : 'Amova Pro';
  const rcpt = d.receipt ? `Your receipt with tax details: <a href="${escH(d.receipt)}" style="color:#0b7d70">view or download it</a>.` : '';
  const T = {   // payment emails, drawn in emails.js's layout through mailHtml
    welcome: [`Welcome to ${label}`, [hi, `Thank you. <b>${plan}</b> is now on for your Amova account${d.until ? `, until <b>${dayOf(d.until)}</b>` : ''}.`, d.amount != null ? `Paid: <b>${money(d.amount, d.currency)}</b> (tax included where it applies).` : '', rcpt,
      d.plan === 'business' ? 'Open Amova, go to Settings, then Amova Business to name your company and invite up to 10 travellers.' : 'Offline maps, live editing, calendar sync and cost breakdowns are ready in the app.', d.plan === 'pass' ? 'The Trip Pass does not renew.' : 'It renews each year. You can cancel any time in Settings, then Manage billing.'], 'Open Amova'],
    renewed: [`${label} renewed`, [hi, `<b>${plan}</b> renewed and now runs until <b>${dayOf(d.until)}</b>.`, d.amount != null ? `Paid: <b>${money(d.amount, d.currency)}</b>.` : '', rcpt, 'To change your card or cancel, open Amova, then Settings, then Manage billing.'], 'Open Amova'],
    failed: [`We couldn't renew ${label}`, [hi, `Your card was declined when we tried to renew <b>${plan}</b>. Stripe will try again over the next few days.`, 'To keep your plan, update your card: open Amova, then Settings, then Manage billing.'], 'Update my card'],
    canceled: [`${label} will end on ${dayOf(d.until)}`, [hi, `Your plan is canceled and will not renew. You keep every ${label} feature until <b>${dayOf(d.until)}</b>, then your account moves to Amova Free. Your trips stay.`, 'Changed your mind? Open Amova, then Settings, then Manage billing, and choose Renew.'], 'Open Amova'],
    ended: [`${label} has ended`, [hi, `Your <b>${plan}</b> has ended and your account is now on Amova Free. Your trips and places are all still there.`, 'You can upgrade again any time from Settings.'], 'Open Amova'],
    refunded: [`Your refund for ${label}`, [hi, `We refunded <b>${money(d.amount, d.currency)}</b> to your card. Banks usually show it within 5 to 10 business days.`, d.ended ? `${label} is now off and your account is on Amova Free. Your trips stay.` : '', rcpt ? rcpt.replace('Your receipt', 'Your updated receipt') : ''], 'Open Amova'] };
  const [title, lines, cta] = T[kind];
  return sendMail(env, to, title, mailHtml({ title, label, lines: lines.filter(Boolean), cta, link: 'https://amovatravel.com/', foot: 'Questions about a payment? Reply to this email.' })); }
const adminEmails = o => [o.ownerEmail, ...o.members.filter(m => m.role === 'coowner' && m.status === 'active').map(m => m.email)].filter(Boolean);
const OWNER_PRO = ['hamid@nexenbiosystems.com', 'hamid@amovasolutions.com', 'support@amovasolutions.com'];
// Free Pro: Amova's own accounts, plus any address the owner adds in the owner dashboard (KV cfg:comp). One check used everywhere Pro is checked.
const compList = async env => JSON.parse(await env.AMOVA.get('cfg:comp') || '[]');
// ---- Audio Guide narrators (ElevenLabs premade voices). Hamid's own voices (English kuxD3mGBNQTfhNrW8t8u, Persian CvhzeyJaTBB4N7aWZ2l9) are the platform's brand voice and are never used here.
const GUIDE_VOICES = {
  epic: { voice: 'JBFqnCBsd6RMkjVDRZzb', name: 'George' },     // ancient sites, castles, monuments: warm, grand storyteller
  sacred: { voice: 'pFZP5JQG7iQjIQuC4Bku', name: 'Lily' },     // churches, chapels, catacombs: soft and hushed
  lively: { voice: 'iP95p4xoKVk53GoZ742B', name: 'Chris' },    // piazzas, markets, streets: bright, like a local friend
  art: { voice: 'Xb7hH8MSUJpSbSDYk0k2', name: 'Alice' },       // museums, galleries, palaces: clear and thoughtful
  nature: { voice: 'nPczCjzI2devNBz1zQrb', name: 'Brian' },    // gardens, parks, views: deep and calm
  default: { voice: 'JBFqnCBsd6RMkjVDRZzb', name: 'George' },  // any other English guide
};
const GUIDE_CREDIT_RESERVE = 1000;
// Hamid, 23 Dec 2026: no new guide recordings until the end of December, the voice credits go to social media first. Recorded guides still play; the rest use the phone voice.
const GUIDE_RECORD_FROM = Date.parse('2027-01-01T08:00:00Z');
async function voiceCreditsLeft(env) { try { const c = await env.AMOVA.get('el:credits'); if (c) return +c;
  const r = await fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': env.ELEVENLABS_KEY }, signal: AbortSignal.timeout(8000) }); if (!r.ok) return null;
  const j = await r.json(), left = (+j.character_limit || 0) - (+j.character_count || 0); await env.AMOVA.put('el:credits', String(left), { expirationTtl: 7200 }).catch(() => {}); return left; } catch (e) { return null; } }   // kept 2 hours, longer than the hourly check, so the check doesn't rewrite it every hour; each new recording clears it
async function compPro(env, uid) { if (!uid) return false; const who = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}, e = String(who.email || '').trim().toLowerCase(); return !!e && !who.unverified && (OWNER_PRO.includes(e) || (await compList(env)).includes(e)); }
async function proOf(env, uid) { if (!uid) return null; if (await compPro(env, uid)) return { plan: 'year', until: Date.now() + 365 * 864e5, comp: true }; const r = JSON.parse(await env.AMOVA.get('pro:' + uid) || 'null'); return r && r.until > Date.now() ? r : null; }
// Owner dashboard access: the admin key, or being signed in to Amova with one of Amova's own accounts (OWNER_PRO)
async function isOwner(req, env) { const k = req.headers.get('X-Admin-Key') || ''; if (k && await sha(k) === ADMIN_HASH) return true;
  const uid = await session(req, env); if (!uid) return false; const who = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}; return !who.unverified && OWNER_PRO.includes(String(who.email || '').trim().toLowerCase()); }
async function session(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''); const [uid, exp, sig] = t.split('.');
  if (!uid || !exp || !sig || +exp < Date.now() / 1000) return null;
  return (await hmac(await skey(env), uid + '.' + exp)) === sig ? decodeURIComponent(uid) : null;
}
let MSKEYS, MSKEYS_AT = 0;
async function msIdToken(idt) {
  const [h, p, s] = String(idt || '').split('.'); if (!h || !p || !s) return null;
  const head = JSON.parse(new TextDecoder().decode(unb64u(h))), c = JSON.parse(new TextDecoder().decode(unb64u(p)));
  if (c.aud !== MS_CLIENT || !(c.exp > Date.now() / 1000) || !/^https:\/\/login\.microsoftonline\.com\/[0-9a-f-]+\/v2\.0$/.test(c.iss || '')) return null;
  if (!MSKEYS || Date.now() - MSKEYS_AT > 3600000) { MSKEYS = (await (await fetch('https://login.microsoftonline.com/common/discovery/v2.0/keys')).json()).keys || []; MSKEYS_AT = Date.now(); }
  const jwk = MSKEYS.find(k => k.kid === head.kid); if (!jwk || head.alg !== 'RS256') return null;
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(s), enc.encode(h + '.' + p)))) return null;
  const email = c.email || c.preferred_username || ''; return (c.oid || c.sub) ? { id: 'microsoft:' + (c.oid || c.sub), email, name: c.name || email, picture: '' } : null;
}
async function verify(provider, token, idt) {
  if (provider === 'google') {
    const ti = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token)); if (!ti.ok) return null; const t = await ti.json();
    if (!GOOGLE_CLIENTS.includes(t.aud) && !GOOGLE_CLIENTS.includes(t.azp)) return null;                 // the token must have been issued to Amova
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token } }); if (!r.ok) return null; const u = await r.json();
    return u.sub && { id: 'google:' + u.sub, email: u.email, name: u.name || u.email, picture: u.picture || '', verified: u.email_verified === true };   // verified: Google checked the address (joins an email account, emailsign.js)
  }
  // Microsoft sign-in is "Coming soon" in the app (owner, Dec 30 2026), so the server takes none either: a Microsoft address can be one the
  // person's own company typed in without checking, and Amova's owner and free-Pro checks go by the address. Switch on with MS_SIGNIN when
  // Microsoft comes back, together with a check that the address is verified (the xms_edov claim).
  if (provider === 'microsoft') return MS_SIGNIN ? msIdToken(idt) : null;                                 // signed by Microsoft for Amova's app id
  return null;
}

// ---- usage and error log (approximate, cheap on the free plan's daily write limit) ----
const LIMITS = { requests: 100000, kvReads: 100000, kvWrites: 1000 };
const day = () => new Date().toISOString().slice(0, 10);
// Monthly free allowances of paid-per-use services (running costs, checklist #65): Transit API 1,500 calls, Resend 3,000 emails
const MONTH_FREE = { transit: 1500, mail: 3000 };
async function monthUse(kv) { const m = new Date().toISOString().slice(0, 7); const [t, e] = await Promise.all([kv.get('transit:' + m), kv.get('mail:' + m)]); return { month: m, transit: +t || 0, mail: +e || 0 }; }
let USE = { requests: 0, kvReads: 0, kvWrites: 0 }, USE_AT = 0, ERRS = {}, ERR_AT = 0, EV = {}, FB_N = {};
const ADMIN_HASH = 'PAx4Lz0E8hWLpB6ZVe3VP-pfkAXWJ7f_mGfobHdYvaY';   // SHA-256 of the admin key (the key itself is not stored here)
// Partner programs: public tracking codes (not secrets) that the owner pastes in the dashboard; the app adds them to its links so bookings earn a commission.
// Values: letters, digits and - _ . : = & % only (a partner code never has anything else).
const PARTNER_FIELDS = { booking: ['aid', 'awinmid', 'awinaffid'], expedia: ['camref', 'creativeref', 'params'], hotels: ['camref', 'creativeref'], trip: ['allianceid', 'sid'], viator: ['pid', 'mcid'], gyg: ['pid'], dcars: ['aid'],
  kiwi: ['awinmid', 'awinaffid'], tp: ['marker', 'kiwi', 'trip', 'klook', 'tiqets'], uber: ['client_id'] };
function cleanPartners(j) { const out = {}; for (const [k, fs] of Object.entries(PARTNER_FIELDS)) { out[k] = {}; for (const f of fs) { const v = String(j?.[k]?.[f] ?? '').trim().slice(0, 200); if (v && !/^[\w.:=&%-]+$/.test(v)) throw new Error(`${k}.${f} has characters a partner code never has`); if (v) out[k][f] = v; } } return out; }
const clean = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>').replace(/https?:\/\/[^\s)'"]+/g, u => u.replace(/[?#].*?(?=(:\d+:\d+)?$)/, '')).replace(/\b(eyJ|ya29\.|sk-|AIza)[\w.-]+/g, '<token>').replace(/\d{6,}/g, '<n>');
// a storage write that may fail without failing the request (once the day's 1,000 KV writes are used up, every put throws)
async function tryPut(kv, ...a) { try { await kv.put(...a); return true; } catch (e) { EV['kv:fail'] = (EV['kv:fail'] || 0) + 1; return false; } }
// A first sign-in whose account record could not be written still gets its session (sessions are signed tokens, nothing stored).
// The record waits in this server copy's memory and in this data centre's edge cache for 3 days, and is written, with the welcome email, on the
// person's next visit that reads their trip, their trip library (what the app pulls on load) or Pro status, or reports the invitation link that
// brought them (/me/ref). A later sign-in writes it too. The record is not carried in the session token: changing the token's format would touch
// every saved session and the connector's sign-in (oauth.js), so a visit served by another data centre within those days finds no record to write.
const PEND_U = new Map();
async function userLater(rec) { PEND_U.delete(rec.id); PEND_U.set(rec.id, rec); trimOldest(PEND_U, 500, 100); await edgePut('pendu/' + rec.id, JSON.stringify(rec), 3 * 86400, 'application/json'); }
async function userWaiting(uid) { let rec = PEND_U.get(uid); if (!rec) { try { rec = JSON.parse(await edgeGet('pendu/' + uid) || 'null'); } catch (e) {} } return rec && rec.id === uid ? rec : null; }
async function userForget(uid) { PEND_U.delete(uid); await edgeDel('pendu/' + uid); }   // DELETE /me: a record still waiting is never written afterwards
// the invitation link a waiting account reported (/me/ref): recorded, and credited to the person who invited them, once the account record exists
async function refApply(env, uid, r) { if (!r?.by || await env.AMOVA.get('ref:' + uid)) return;
  await env.AMOVA.put('ref:' + uid, JSON.stringify({ by: r.by, at: r.at || Date.now() }));
  const w = await walOf(env, r.by); w.invited++; await env.AMOVA.put('wal:' + r.by, JSON.stringify(w)); await refSaved(env, uid); }
async function userRepair(env, uid, later) {
  const rec = await userWaiting(uid); if (!rec) return;
  const done = () => { PEND_U.delete(uid); later(edgeDel('pendu/' + uid)); }, { ref, ...keep } = rec;
  if (await env.AMOVA.get('user:' + uid)) { done(); if (ref) later(refApply(env, uid, ref)); return; }   // written meanwhile (signed in again)
  if (!(await tryPut(env.AMOVA, 'user:' + uid, JSON.stringify(keep)))) return; done();
  if (rec.email) later(sendMail(env, rec.email, M.welcome({ name: rec.name }), 'welcome:' + uid)); later(myRefCode(env, uid));
  if (ref) later(refApply(env, uid, ref)); }
function wrapKV(kv) { return { get: (...a) => { USE.kvReads++; return kv.get(...a); }, put: (...a) => { USE.kvWrites++; const w = 'w:' + String(a[0]).split(/[:.]/)[0].slice(0, 12); EV[w] = (EV[w] || 0) + 1; return kv.put(...a); }, delete: (...a) => { USE.kvWrites++; return kv.delete(...a); } }; }
// adds counts (and events, at most 120 kinds a day) into a usage record
function tally(into, add, ev) { for (const x in add) if (x !== 'ev') into[x] = (into[x] || 0) + (+add[x] || 0); into.ev = into.ev || {};
  for (const e in ev || {}) if (into.ev[e] != null || Object.keys(into.ev).length < 120) into.ev[e] = (into.ev[e] || 0) + ev[e]; return into; }
// The usage counter (use:<day>). Each server copy counts in memory and, after a request that wrote to KV or logged an event, adds its counts
// to its data centre's buffer in the edge cache, which has no write limit. The buffer goes to KV once it is 30 minutes old, at 300 requests,
// on feedback, or when /admin or /status asks: about 48 writes a day at most for each busy data centre, plus those. Before this every new
// server copy spent a KV write on its second request (Dec 31: the day's 147 KV writes matched its 147 Amova window calls). The counts stay
// approximate: the cache may drop a buffer, two copies adding or writing at the same moment can lose or double one copy's share, and what a
// data centre's buffer holds when its traffic stops for the day is never written. /status adds this data centre's buffer to what it shows.
// Without a working edge cache (tests, local runs, *.workers.dev, where the cache keeps nothing) a copy writes its own counts at most every
// 10 minutes, as before. When the day's KV writes are used up, the counts go back to the buffer (or memory) for a later try.
const USE_BUF_MS = 30 * 6e4; let USE_FAIL_AT = 0;
const useBufKey = () => 'usebuf/' + day();
async function useBuf() { let b = null; try { b = JSON.parse(await edgeGet(useBufKey())); } catch (e) {} return b && b.at > 0 && b.c && typeof b.c === 'object' ? b : { at: Date.now(), c: {} }; }
// force: true writes now; 'due' (from /status) also looks at the buffer when this copy has nothing new
async function flushUse(env, force) {
  const urgent = force === true || USE.feedback || USE.requests >= 300, edge = !env.noEdge && hasEdge(), some = USE.kvWrites || Object.keys(EV).length;
  if (!urgent && !some && !(force === 'due' && edge)) return;
  const own = () => urgent || Date.now() - USE_AT >= 600000;   // a fresh copy has USE_AT 0
  if (!edge && !own()) return;
  const add = USE, ev = EV; USE = { requests: 0, kvReads: 0, kvWrites: 0 }; EV = {};
  const toMemory = x => { for (const k in x) if (k !== 'ev' && k !== 'feedback') USE[k] = (USE[k] || 0) + x[k]; for (const e in x.ev || {}) EV[e] = (EV[e] || 0) + x.ev[e]; };
  let c = tally({}, add, ev), emptied = false, bufAt = Date.now();
  if (edge) {
    const b = await useBuf(); c = tally(b.c, add, ev); bufAt = b.at;
    if (!urgent && (c.requests || 0) < 300 && (Date.now() - b.at < USE_BUF_MS || Date.now() - USE_FAIL_AT < 600000) && await edgePut(useBufKey(), JSON.stringify({ at: b.at, c }), 86400)) return;
    emptied = await edgePut(useBufKey(), JSON.stringify({ at: Date.now(), c: {} }), 86400);   // empty it first, so another copy starts a new buffer rather than writing this one again
    if (!emptied && !own()) return toMemory(c);   // the cache isn't keeping anything: keep the counts here and write at most every 10 minutes
  }
  USE_AT = Date.now();
  const k = 'use:' + day();
  try { const cur = JSON.parse(await env.AMOVA.get(k) || '{}'); c.kvReads = (c.kvReads || 0) + 1;
    await env.AMOVA.put(k, JSON.stringify(tally(cur, { ...c, kvWrites: (c.kvWrites || 0) + 1 }, c.ev)), { expirationTtl: 60 * 60 * 24 * 400 }); }
  catch (e) {   // the day's writes are used up (or KV is down): keep the counts for a later try
    EV['kv:fail'] = (EV['kv:fail'] || 0) + 1; USE_FAIL_AT = Date.now();   // this copy tries again in 10 minutes at the earliest
    if (emptied) { const b = await useBuf(); if (await edgePut(useBufKey(), JSON.stringify({ at: Math.min(b.at, bufAt), c: tally(b.c, c, c.ev) }), 86400)) return; }   // keeps its age, so the next copy writes it
    toMemory(c);
  }
}
async function flushErrs(env, force) {
  const keys = Object.keys(ERRS); if (!keys.length || (!force && (Date.now() - ERR_AT < 60000 || (Date.now() - ERR_AT < 600000 && !keys.some(h => ERRS[h].fresh))))) return;   // at most one write a minute per server copy
  const add = ERRS; ERRS = {}; ERR_AT = Date.now(); const k = 'err:' + day(), cur = JSON.parse(await env.AMOVA.get(k) || '{}'); USE.kvReads++;
  for (const h in add) { const a = add[h], c = cur[h]; if (c) { c.n += a.n; c.last = a.last; } else if (Object.keys(cur).length < 60) { delete a.fresh; cur[h] = a; } }
  USE.kvWrites++; await env.AMOVA.put(k, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 30 });
}
// The weekly backup job proves who it is with GitHub's signed token (no shared key): only .github/workflows/backup.yml on main of the Amova repository passes.
let GHKEYS, GHKEYS_AT = 0;
async function githubBackupJob(req) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''), [h, p, sg] = t.split('.'); if (!h || !p || !sg) return false;
  try { const head = JSON.parse(new TextDecoder().decode(unb64u(h))), c = JSON.parse(new TextDecoder().decode(unb64u(p)));
    if (c.iss !== 'https://token.actions.githubusercontent.com' || c.aud !== 'amova-backup' || !(c.exp > Date.now() / 1000) || c.repository_owner !== 'hamidrezaei86' || !/^hamidrezaei86\/[\w.-]+$/.test(c.repository || '') || !String(c.job_workflow_ref || c.workflow_ref || '').startsWith(c.repository + '/.github/workflows/backup.yml@refs/heads/main')) return false;   // owner-checked, so it keeps working when the repository is renamed
    if (!GHKEYS || Date.now() - GHKEYS_AT > 3600000) { GHKEYS = (await (await fetch('https://token.actions.githubusercontent.com/.well-known/jwks')).json()).keys || []; GHKEYS_AT = Date.now(); }
    const jwk = GHKEYS.find(k => k.kid === head.kid); if (!jwk || head.alg !== 'RS256') return false;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(sg), enc.encode(h + '.' + p));
  } catch (e) { return false; }
}
// ---- FREE_NOW (owner, Dec 26 2026): no charge for now. Every signed-in account gets Amova AI and narrated guides with a fair daily share,
// and the whole service has a daily stop so the AI bill can't run away. Checkout is switched off; the pricing and Stripe code stays for later.
// Each new account records when it joined and when its first six months end (freeUntil). Nothing about this is shown to travellers.
const FREE_NOW = true, FREE_AI_ACCOUNT_DAY = 25, FREE_AI_ALL_DAY = 300, FREE_VOICE_ACCOUNT_DAY = 15, FREE_MONTHS_MS = 182 * 864e5;
// ---- Wallet and invitations (Dec 26 2026, owner on the call: "Yes. Make everything live."): one invitation link per account, made at its first
// sign-in. When a new account made from that link signs up, the person who invited them gets REF_CENTS of credit in their Amova wallet, with no cap
// (owner: "Right now, I don't want to put a cap"). It is in-app credit only: no real money moves anywhere, no Stripe, no cash-out yet.
// With WALLET_ON false the links, counts and referrals are still recorded, but no credit is written.
const WALLET_ON = true;
const REF_CENTS = 500, REF_NEW_MS = 7 * 864e5;   // US cents of credit per invited friend who signs up; how new an account must be to count as invited
const REF_LINK = 'https://amovatravel.com/?inv=';   // its own parameter, so invite links stay apart from creator codes (?ref=)
const refCodeOf = async (uid, n = 8) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('inv:' + uid)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, n);
const walOf = async (env, uid) => ({ cents: 0, rewarded: 0, invited: 0, log: [], ...(JSON.parse(await env.AMOVA.get('wal:' + uid) || 'null') || {}) });
const imHash = env => async t => (await hmac(await skey(env), t)).slice(0, 32);   // invited people's addresses are kept only as this keyed hash
async function myRefCode(env, uid) {   // the account's invitation code, kept as refcode:<code> -> uid (12 characters in the rare case the first 8 are taken)
  for (const n of [8, 12]) { const c = await refCodeOf(uid, n), had = await env.AMOVA.get('refcode:' + c);
    if (had === uid) return c; if (!had) { await env.AMOVA.put('refcode:' + c, uid); return c; } }
  return refCodeOf(uid, 12); }
async function refSaved(env, uid) {   // an invited account signed up (or saved a trip): if it was not yet rewarded, credit the person who invited it (only while WALLET_ON)
  try {
    const r = JSON.parse(await env.AMOVA.get('ref:' + uid) || 'null'); if (!r || !r.by || await env.AMOVA.get('refdone:' + uid)) return;
    const pend = () => env.AMOVA.get('refpend:' + uid).then(x => x ? null : env.AMOVA.put('refpend:' + uid, JSON.stringify({ by: r.by, at: Date.now() })));   // kept so a later turn-on could pay it
    if (!WALLET_ON) return await pend();
    const w = await walOf(env, r.by), all = +(await env.AMOVA.get('walall') || 0);   // walall: total credit given, for the owner's records (no cap)
    w.cents += REF_CENTS; w.rewarded++; w.log = [{ t: Date.now(), kind: 'invite', cents: REF_CENTS }, ...w.log].slice(0, 50);
    await env.AMOVA.put('wal:' + r.by, JSON.stringify(w)); await env.AMOVA.put('walall', String(all + REF_CENTS));
    await env.AMOVA.put('refdone:' + uid, JSON.stringify({ by: r.by, at: Date.now(), cents: REF_CENTS })); await env.AMOVA.delete('refpend:' + uid);
  } catch (e) {} }
// ---- abuse limits: per-address caps per hour, kept in memory (free, no storage writes). Each server copy counts on its own, so the caps are approximate. ----
const CAPS = { org: 120, invite: 30, checkout: 20, transit: 60, 'hotel-rates': 60, 'hotel-photos': 120, 'hotel-info': 120, tours: 60, 'live-new': 20, 'live-put': 600, mcp: 600, oauth: 60, 'oauth-new': 400, 'email-code': 10, 'email-verify': 40, overpass: 300, auth: 30, 'trip-put': 600, export: 200, guide: 120, 'guide-audio': 40, ai: 120, waitlist: 10, ref: 30, 'invmail-try': 40, 'invmail-stop': 30, start: 60, 'trip-mail': 120, 'tripmail-stop': 30, window: 2500 };
let HITS = new Map(), HITS_HOUR = 0; const TRM = { m: 0, n: 0 };
function overCap(req, kind) {
  const hr = Math.floor(Date.now() / 36e5); if (hr !== HITS_HOUR || HITS.size > 20000) { HITS = new Map(); HITS_HOUR = hr; }
  const k = kind + '|' + (req.headers.get('CF-Connecting-IP') || '?'), n = (HITS.get(k) || 0) + 1; HITS.set(k, n);
  return n > CAPS[kind];
}
const tooMany = (req, kind) => { EV['limit:' + kind] = (EV['limit:' + kind] || 0) + 1; return new Response(JSON.stringify({ error: 'too many requests, try again later' }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': String(3600 - Math.floor(Date.now() / 1000) % 3600), ...cors(req) } }); };
const okTrip = t => t && typeof t === 'object' && !Array.isArray(t) && t.v === 2 && Array.isArray(t.cities) && Array.isArray(t.places) && !t.links && !t.ai && !t.account;
// ---- hourly watch from Cloudflare (cron in wrangler.toml). GitHub's hourly check often runs only every 9-12 hours,
// so this backstop emails support@amovatravel.com when the website or a core service is down: at once for a new outage, then at most every 6 hours.
// Place search counts as down only when Photon and its backup (Nominatim) both fail, since the app switches to the backup by itself;
// it is reported after 2 hours down. ----
const WATCH = [['Amova website', 'https://amovatravel.com/'], ['Map tiles (OpenFreeMap)', 'https://tiles.openfreemap.org/styles/liberty'], ['Place search', ['https://photon.komoot.io/api/?q=Rome&limit=1', 'https://nominatim.openstreetmap.org/search?q=Rome&format=json&limit=1']], ['Walking routes (OSRM)', 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/12.4922,41.8902;12.4769,41.8986?overview=false'], ['Weather (Open-Meteo)', 'https://api.open-meteo.com/v1/forecast?latitude=41.9&longitude=12.5&daily=weathercode&forecast_days=1']];
const WATCH_WAIT = { 'Place search': 2 * 36e5 - 5 * 6e4 };   // how long a service may be down before the first email (5 minutes' slack for the cron)
export async function watch(env, now = Date.now()) {
  if (env.ELEVENLABS_KEY) { try { const left = await voiceCreditsLeft(env); if (left != null && left < 3000 && !(await env.AMOVA.get('el:lowmail'))) { await env.AMOVA.put('el:lowmail', '1', { expirationTtl: 60 * 60 * 24 * 7 });
    await sendMail(env, 'support@amovatravel.com', 'Amova: audio guide voice credits are low', mailHtml({ title: 'Audio guide voice credits are low', lines: ['The ElevenLabs plan has about ' + left + ' characters left this month.', 'New guides now play in the phone voice until the plan refills. Guides already recorded keep playing as before.'] })); } } catch (e) {} }
  const up = async u => { for (let i = 0; i < 2; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Amova-watch/1.0 (+https://amovatravel.com/)' }, signal: AbortSignal.timeout(15000) }); if (r.ok) return true; } catch (e) {} await new Promise(r => setTimeout(r, 5000)); } return false; };
  const upAny = async us => { for (const u of [].concat(us)) if (await up(u)) return true; return false; };   // a service with a backup is up when either answers
  const down = (await Promise.all(WATCH.map(async ([n, u]) => (await upAny(u)) ? null : n))).filter(Boolean), kv = env.AMOVA;  const was = await kv.get('watch:down'), st = was ? JSON.parse(was) : {}, told = st.mailed || st.down || [];   // st.down: the format before 15 Dec 2026
  const since = Object.fromEntries(down.map(n => [n, st.since?.[n] || (told.includes(n) && st.at) || now]));
  const due = down.filter(n => now - since[n] >= (WATCH_WAIT[n] || 0)), still = told.filter(n => down.includes(n));
  const alert = due.some(n => !still.includes(n)) || (still.length > 0 && now - (st.at || 0) >= 6 * 36e5), clear = !alert && told.length > 0 && !still.length;
  const next = down.length ? JSON.stringify({ at: alert ? now : st.at || 0, since, mailed: alert ? due : still }) : null;
  if (next !== was) { if (next) await kv.put('watch:down', next); else await kv.delete('watch:down'); }
  if (clear) await sendMail(env, 'support@amovatravel.com', 'Amova: everything is working again', mailHtml({ title: 'Everything is working again', lines: ['The hourly check found the website and its services up again.'] }));
  if (alert) await sendMail(env, 'support@amovatravel.com', 'Amova: ' + due.join(', ') + ' not responding', mailHtml({ title: 'Something is not responding', lines: ['The hourly check from Cloudflare could not reach:', due.map(escH).join('<br>'), 'If it is the website, open Cloudflare → Workers &amp; Pages → amova-travel-website. Outside services usually recover by themselves; the app falls back where it can.'] }));
}
// ---- once a day (the 17:41 UTC run of the hourly cron, mid-morning in Vancouver): tell each Trip Pass holder when the pass has 3 days or less left
// (the next day catches up if a run is missed).
// One email per pass: a KV marker per (account, end date) plus Resend's idempotency key, so a retried or repeated run never sends twice. ----
const PASS_HOUR = 17;
export async function passEnding(env, now = Date.now()) {
  const kv = env.AMOVA, DAY = 864e5; let cursor, sent = 0;
  do {
    const page = await kv.list({ prefix: 'pro:', limit: 1000, cursor });
    for (const { name: key } of page.keys) {
      const r = JSON.parse(await kv.get(key) || 'null'); if (!r || r.plan !== 'pass' || r.refunded || !(r.until > now + DAY && r.until <= now + 3 * DAY)) continue;
      const uid = key.slice(4), mark = 'pend:' + uid + ':' + r.until; if (await kv.get(mark)) continue;
      const u = JSON.parse(await kv.get('user:' + uid) || 'null') || {}; if (!u.email) continue;
      if (await sendMail(env, u.email, M.tripPassEnding({ name: u.name, until: r.until }), 'pass-ending:' + uid + ':' + r.until)) { await kv.put(mark, '1', { expirationTtl: 10 * 86400 }); sent++; }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return sent;
}
// ---- once a day, same run: special dates the traveller saved (birthdays, anniversaries, the day a pet joined), as month and day only.
// Trip ideas go out 90 and 30 days before (a run missed by up to 2 days catches up); one email per date, lead and year (KV marker + idempotency key). ----
export async function specialDates(env, now = Date.now()) {
  const kv = env.AMOVA, DAY = 864e5; let cursor, sent = 0;
  const until = md => { const t = new Date(now), y = t.getUTCFullYear(), [m, d] = md.split('-').map(Number); let at = Date.UTC(y, m - 1, d); if (at < Date.UTC(y, t.getUTCMonth(), t.getUTCDate())) at = Date.UTC(y + 1, m - 1, d); return [Math.round((at - Date.UTC(y, t.getUTCMonth(), t.getUTCDate())) / DAY), at]; };
  do {
    const page = await kv.list({ prefix: 'dates:', limit: 1000, cursor });
    for (const { name: key } of page.keys) {
      const r = JSON.parse(await kv.get(key) || 'null'); if (!r || !r.on || !Array.isArray(r.dates)) continue;
      const uid = key.slice(6); let u = null;
      for (const x of r.dates) { if (!/^\d{2}-\d{2}$/.test(x.md || '')) continue; const [days, at] = until(x.md);
        for (const [lead, months] of [[90, 3], [30, 1]]) { if (!(days <= lead && days > lead - 3)) continue;
          const mark = `sdm:${uid}:${x.k}:${new Date(at).getUTCFullYear()}:${lead}`; if (await kv.get(mark)) continue;
          u = u || JSON.parse(await kv.get('user:' + uid) || 'null') || {}; if (!u.email) break;
          const WHO = { partner: 'your partner', child: 'your child', pet: 'your pet', adult: 'a fellow traveler', elder: 'a grandparent' };
          if (await sendMail(env, u.email, M.specialDate({ name: u.name, occ: x.occ, what: x.what, when: new Date(at).toISOString().slice(0, 10), months, who: WHO[x.who] || '' }), mark)) { await kv.put(mark, '1', { expirationTtl: 400 * 86400 }); sent++; } } }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return sent;
}
export default {
  async scheduled(ev, env, ctx) { if (ev?.cron === TM_CRON) return ctx.waitUntil(tripRun(env, { sendMail, hash: imHash(env), origin: 'https://api.amovatravel.com' }).catch(e => console.error('trip emails: ' + e.message)));   // its own run, so it never slows the watch
    const t = ev?.scheduledTime || Date.now();
    ctx.waitUntil(watch(env).catch(() => {}).then(() => new Date(t).getUTCHours() === PASS_HOUR ? null : linkWatch(env)).catch(() => {}));   // links last, and not in the hour that sends emails: all share the run's 50 requests
    if (new Date(t).getUTCHours() === PASS_HOUR) { ctx.waitUntil(passEnding(env, t).catch(() => {})); ctx.waitUntil(specialDates(env, t).catch(() => {})); ctx.waitUntil(sweepFeedback(env, t).catch(e => console.error('feedback sweep: ' + e.message))); } },
  async fetch(req, env, ctx) {
    const url = new URL(req.url), p = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    const raw = env.AMOVA; env = { ...env, AMOVA: wrapKV(raw) }; USE.requests++;
    const later = f => ctx?.waitUntil ? ctx.waitUntil(f.catch(() => {})) : f.catch(() => {});
    const noEdge = url.hostname.endsWith('.workers.dev');   // the edge cache keeps nothing there
    try {
      // the compass logo, so apps that show this server's icon (Claude's connector list) find the current one
      const FAVICONS = { '/favicon.ico': 'favicon.ico', '/favicon.svg': 'favicon.svg', '/favicon.png': 'icon-192.png', '/apple-touch-icon.png': 'icon-180.png', '/icon.png': 'icon-512.png' };
      if (FAVICONS[p] && req.method === 'GET') { const r = await fetch('https://amovatravel.com/' + FAVICONS[p], { cf: { cacheTtl: 86400 } });
        return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'image/png', 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' } }); }
      if (p === '/' && (req.headers.get('Accept') || '').includes('text/html')) return new Response('<!doctype html><html><head><meta charset="utf-8"><title>Amova Travel API</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="apple-touch-icon" href="/apple-touch-icon.png"></head><body><p>Amova Travel API. The app is at <a href="https://amovatravel.com">amovatravel.com</a>; the Claude connector is at /mcp. ChatGPT: coming soon.</p></body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
      if (p === '/' || p === '/health') return json(req, { ok: true, service: 'amova', v: 7 });
      // ChatGPT plugin directory: proves Amova owns this MCP host (public token from the OpenAI plugin portal)
      if (p === '/.well-known/openai-apps-challenge') return new Response('qD0LJvxuB0RkIGRF1J9gv6TWg0tmZ2uIBGQVA0CK7jQ', { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
      if (p.startsWith('/.well-known/oauth') || p === '/.well-known/openid-configuration' || p.startsWith('/oauth/')) {
        if ((p === '/oauth/approve' || p === '/oauth/review-approve' || p === '/oauth/review-code') && overCap(req, 'oauth')) return tooMany(req, 'oauth');   // the person's own browser
        if ((p === '/oauth/register' || p === '/oauth/authorize') && overCap(req, 'oauth-new')) return tooMany(req, 'oauth-new');   // each writes to storage: generous cap, since Claude's servers share addresses
        const r = await oauth(req, env, url, { session: r2 => session(r2, env), key: await skey(env), mail: (to, code) => sendMail(env, to, M.reviewerCode({ code })) }); if (r) return r;
      }
      if (p === '/mcp') { const ek = 'mcp:' + req.method.toLowerCase(); EV[ek] = (EV[ek] || 0) + 1;
        // sign-in is lazy: planning tools work without an account; mcp.js answers 401 (CHALLENGE) only for the tools that use the person's Amova account
        const who = req.method === 'POST' ? await bearer(req, await skey(env)) : null;
        // capped per signed-in person, not per address: every Claude user's calls come from Anthropic's servers
        if (who && overCap({ headers: { get: () => 'u:' + who.uid } }, 'mcp')) return tooMany(req, 'mcp');
        return await mcp(req, Object.assign(Object.create(env), { WIN_KEY: await skey(env) }), who, CHALLENGE); }   // awaited, so the usage count after this request includes its writes
      if (p.startsWith('/window/')) { if (overCap(req, 'window')) return tooMany(req, 'window'); return await liveRoute(req, env, url); }   // the open Amova window in a chat (live.js)
      if (p === '/ev' && req.method === 'POST') {
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const b = await req.text(); let e = ''; try { e = String(JSON.parse(b).e || ''); } catch (x) {}
        if (b.length < 300 && /^[a-z]+(:[a-z0-9.-]{1,40})?$/.test(e)) EV[e] = (EV[e] || 0) + 1; return json(req, { ok: true });
      }
      if (p === '/feedback' && req.method === 'POST') {
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const ip = req.headers.get('CF-Connecting-IP') || '?', fk = (ip.includes(':') ? net64(ip) : ip) + '|' + Math.floor(Date.now() / 36e5);
        if ((FB_N[fk] = (FB_N[fk] || 0) + 1) > 5) return json(req, { error: 'too many messages, try again later' }, 429);
        if (Object.keys(FB_N).length > 5000) FB_N = {};
        const b = await req.text(); if (b.length > 7000) return json(req, { error: 'too long' }, 413);
        let j; try { j = JSON.parse(b); } catch (x) { return json(req, { error: 'bad request' }, 400); } if (!j || typeof j !== 'object') return json(req, { error: 'bad request' }, 400);
        const uid = await session(req, env), look = async k => { try { return JSON.parse(await env.AMOVA.get(k + uid) || 'null'); } catch (e) { return null; } }, user = uid && await look('user:') || {}, plan = uid && await look('pro:');   // a profile that can't be read never costs the note
        const membership = [user.founding ? 'Founding traveler' : 'Member', plan?.until > Date.now() ? PLAN_NAME[plan.plan] || 'Amova Pro' : ''].filter(Boolean).join(', ');
        const rec = feedbackRow(j, { who: uid ? { uid, user } : null, ua: req.headers.get('User-Agent') || '', origin: req.headers.get('Origin') || '', membership }); if (rec.message.length < 3) return json(req, { error: 'empty' }, 400);
        const kept = await saveFeedback(env, rec); if (kept === 'full') { if (!uid && !(await env.AMOVA.get('fbfull'))) { await env.AMOVA.put('fbfull', '1', { expirationTtl: 86400 }); later(sendMail(env, 'support@amovatravel.com', 'Amova: feedback is paused for visitors', mailHtml({ title: 'Feedback is paused for visitors', lines: ['More than 300 notes came from visitors in one day, so new ones are turned away until tomorrow. Signed-in travelers can still send feedback.'] }))); }
          return json(req, { error: 'too many messages, try again later' }, 429); }
        if (kept === 'again') return json(req, { ok: true });
        later(sendMail(env, 'support@amovatravel.com', M.feedbackIn({ m: rec.message, mail: rec.reply_to, account: rec.email || rec.uid, where: rec.screen, v: rec.app_version })).then(ok => ok && markEmailed(env, rec.id)));   // each note also reaches the support inbox the owner reads (Dec 26 2026); the log keeps it whether or not this works
        USE.feedback = (USE.feedback || 0) + 1; later(flushUse({ AMOVA: raw, noEdge })); return json(req, { ok: true });
      }
      if (p === '/waitlist' && req.method === 'POST') {   // "Get notified": store the sign-up with its consent, then email a confirmation link (double opt-in)
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (overCap(req, 'waitlist')) return tooMany(req, 'waitlist');
        const b = await req.text(); if (b.length > 2000) return json(req, { error: 'too long' }, 413);
        let j = {}; try { j = JSON.parse(b); } catch (x) {}
        const email = String(j.email || '').trim().toLowerCase().slice(0, 160);
        if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return json(req, { error: 'Please enter a valid email address.' }, 400);
        if (j.consent !== true) return json(req, { error: 'Please tick the box to agree to receive emails.' }, 400);
        const id = await wlId(email), old = JSON.parse(await env.AMOVA.get('wl:' + id) || 'null');
        if (old?.confirmed) return json(req, { ok: true, already: true });
        const rec = { email, consent: WL_CONSENT, cv: WL_CV, at: Date.now(), src: String(j.src || 'site').replace(/[^\w.-]/g, '').slice(0, 30), lang: String(j.lang || 'en').replace(/[^\w-]/g, '').slice(0, 8), confirmed: false };
        await env.AMOVA.put('wl:' + id, JSON.stringify(rec), { expirationTtl: 60 * 60 * 24 * 14 });   // unconfirmed sign-ups are forgotten after 14 days
        const L = await wlLinks(env, url.origin, id);
        await sendMail(env, email, M.waitlistConfirm({ confirm: L.confirm, unsub: L.unsub }), 'wl-confirm:' + id + ':' + Math.floor(Date.now() / 36e5));
        EV['waitlist:signup'] = (EV['waitlist:signup'] || 0) + 1; const ws = 'waitlist:from:' + rec.src.toLowerCase(); EV[ws] = (EV[ws] || 0) + 1;   // daily totals by the page it came from (guide-lisbon, about...)
        return json(req, { ok: true });
      }
      if ((p === '/waitlist/confirm' || p === '/waitlist/unsub') && (req.method === 'GET' || req.method === 'POST')) {   // links in the emails (POST = one-click unsubscribe from the mail app)
        const id = String(url.searchParams.get('id') || '').slice(0, 40), t = String(url.searchParams.get('t') || ''), unsub = p.endsWith('unsub');
        if (!id || t !== await wlSig(env, id, unsub ? 'u' : 'c')) return wlPage('This link has expired', '<p>Please sign up again on amovatravel.com.</p>');
        const rec = JSON.parse(await env.AMOVA.get('wl:' + id) || 'null');
        if (unsub) { if (rec) await env.AMOVA.delete('wl:' + id); EV['waitlist:unsub'] = (EV['waitlist:unsub'] || 0) + 1;
          return req.method === 'POST' ? new Response('ok', { headers: cors(req) }) : wlPage('You are unsubscribed', '<p>We removed your email address from the Amova Travel list. You will not get any more emails from it.</p>'); }
        if (!rec) return wlPage('This link has expired', '<p>Confirmation links last 14 days. Please sign up again on amovatravel.com.</p>');
        if (!rec.confirmed) { rec.confirmed = true; rec.confirmedAt = Date.now(); await env.AMOVA.put('wl:' + id, JSON.stringify(rec)); EV['waitlist:confirm'] = (EV['waitlist:confirm'] || 0) + 1; const wc = 'waitlist:confirm:' + String(rec.src || 'site').toLowerCase(); EV[wc] = (EV[wc] || 0) + 1; }
        return wlPage("You're on the list", '<p>Thanks for confirming. We will email you occasional news and travel-planning tips. Every email has a link to unsubscribe.</p>');
      }
      if (p === '/admin/waitlist') {   // owner dashboard: count and list, and the launch email (test to support@ first; the real send needs send: "all")
        if (!(await isOwner(req, env))) return json(req, { error: 'not allowed' }, 403);
        const all = []; let cursor; do { const pg = await raw.list({ prefix: 'wl:', limit: 1000, cursor }); for (const k of pg.keys) { const r = JSON.parse(await raw.get(k.name) || 'null'); if (r) all.push({ id: k.name.slice(3), ...r }); } cursor = pg.list_complete ? undefined : pg.cursor; } while (cursor);
        const ok = all.filter(r => r.confirmed);
        if (req.method === 'GET') return json(req, { confirmed: ok.length, pending: all.length - ok.length, list: ok.map(r => ({ email: r.email, at: r.at, confirmedAt: r.confirmedAt, src: r.src, lang: r.lang })) });
        if (req.method === 'POST') { let j = {}; try { j = await req.json(); } catch (x) {}
          const to = j.send === 'all' ? ok : j.send === 'test' ? [{ id: 'test', email: 'support@amovatravel.com' }] : null; if (!to) return json(req, { error: 'send must be "test" or "all"' }, 400);
          if (!env.RESEND_KEY) return json(req, { error: 'email is not set up' }, 503);
          // Resend's batch call (100 per request) keeps a big list within the server's per-request limits; each person gets their own unsubscribe link
          let sent = 0; for (let i = 0; i < to.length; i += 100) { const part = to.slice(i, i + 100), body = [];
            for (const r of part) { const L = await wlLinks(env, url.origin, r.id), m = M.launch({ unsub: L.unsub });
              body.push({ from: 'Amova Travel <support@amovatravel.com>', reply_to: 'support@amovatravel.com', to: [r.email], subject: m.subject, html: m.html, text: m.text, headers: { 'List-Unsubscribe': `<${L.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }, tags: [{ name: 'type', value: 'launch' }] }); }
            try { const res = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_KEY, 'Content-Type': 'application/json', ...(j.send === 'all' ? { 'Idempotency-Key': 'launch-2027:' + i } : {}) }, body: JSON.stringify(body) }); if (res.ok) sent += part.length; } catch (x) {} }
          return json(req, { ok: true, sent, of: to.length }); }
      }
      // the Compass icon for this host (the Claude directory and other favicon fetchers read it from the connector's own domain)
      const ICONS = { '/favicon.ico': 'amova-icon.ico', '/favicon.svg': 'amova-icon.svg', '/apple-touch-icon.png': 'amova-icon-180.png', '/icon.png': 'icon-512.png' };
      if (ICONS[p] && req.method === 'GET') return Response.redirect('https://amovatravel.com/' + ICONS[p], 301);
      if (p === '/admin') {
        if (!(await isOwner(req, env))) return json(req, { error: 'not allowed' }, 403);
        const n = Math.max(1, Math.min(60, +url.searchParams.get('days') || 30)), days = [...Array(n)].map((_, i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
        await flushUse({ AMOVA: raw, noEdge }, true);
        const use = await Promise.all(days.map(async d => ({ day: d, ...JSON.parse(await raw.get('use:' + d) || '{}') })));
        const fb = await listFeedback(env).catch(e => { console.error('feedback list: ' + e.message); return [{ m: 'The feedback log could not be read just now. Try again in a minute.', at: Date.now(), cities: 0 }]; });
        return json(req, { days: use, feedback: fb, month: await monthUse(raw), monthFree: MONTH_FREE, keys: { transit: !!(env.TRANSIT_KEY || env.TRANSIENT_KEY), viator: !!env.VIATOR_KEY, liteapi: !!env.LITEAPI_KEY, stripe: !!env.STRIPE_KEY, email: !!env.RESEND_KEY } });
      }
      if (p === '/partners' && req.method === 'GET') {   // partner codes for the app's booking links (public: they appear in every link anyway)
        const ck = new Request('https://cache.amova/partners'), hit = await caches.default.match(ck); if (hit) return json(req, await hit.json());
        const out = { partners: JSON.parse(await raw.get('cfg:partners') || '{}'), live: { viator: !!env.VIATOR_KEY, gyg: !!env.GYG_KEY, liteapi: !!env.LITEAPI_KEY } };
        later(caches.default.put(ck, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } }))); return json(req, out);
      }
      if (p === '/admin/partners') {   // owner dashboard: read or save the partner codes
        if (!(await isOwner(req, env))) return json(req, { error: 'not allowed' }, 403);
        if (req.method === 'POST') { const b = await req.text(); if (b.length > 8000) return json(req, { error: 'too long' }, 413);
          let clean; try { clean = cleanPartners(JSON.parse(b)); } catch (e) { return json(req, { error: e.message }, 400); }
          await raw.put('cfg:partners', JSON.stringify(clean)); later(caches.default.delete(new Request('https://cache.amova/partners'))); return json(req, { ok: true, partners: clean }); }
        return json(req, { partners: JSON.parse(await raw.get('cfg:partners') || '{}'), fields: PARTNER_FIELDS, live: { viator: !!env.VIATOR_KEY, gyg: !!env.GYG_KEY, liteapi: !!env.LITEAPI_KEY } });
      }
      if (p === '/admin/comp') {   // owner dashboard: free Pro accounts by sign-in email (read, add, remove)
        if (!(await isOwner(req, env))) return json(req, { error: 'not allowed' }, 403);
        let list = await compList(env);
        if (req.method === 'POST') { const b = await req.json().catch(() => ({})), e = String(b.email || '').trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) return json(req, { error: 'Enter a full email address.' }, 400);
          list = b.remove ? list.filter(x => x !== e) : [...new Set([...list, e])].slice(0, 200); await raw.put('cfg:comp', JSON.stringify(list)); }
        return json(req, { comp: list, builtIn: OWNER_PRO.length });
      }
      if (p === '/admin/export') { if (overCap(req, 'export')) return tooMany(req, 'export');      // weekly off-site backup: users' trips, accounts and live trips, a page at a time (read-only)
        const k = req.headers.get('X-Admin-Key') || ''; if (!(k && await sha(k) === ADMIN_HASH) && !(await githubBackupJob(req))) return json(req, { error: 'not allowed' }, 403);
        const prefix = url.searchParams.get('prefix') || ''; if (!['trip:', 'trip-prev:', 'btrip:', 'user:', 'live:', 'pro:', 'cus:', 'org:', 'orgof:', 'orep:', 'obook:', 'rcpt:', 'cfg:', 'wal:', 'onb:', 'onbem:'].includes(prefix)) return json(req, { error: 'bad prefix' }, 400);
        const list = await raw.list({ prefix, limit: 200, cursor: url.searchParams.get('cursor') || undefined });
        const items = await Promise.all(list.keys.map(async x => ({ k: x.name, v: await raw.get(x.name), exp: x.expiration || null })));
        return json(req, { items, cursor: list.list_complete ? null : list.cursor });
      }
      if (p === '/admin/import' && req.method === 'POST') {   // restore from a backup (full admin key only)
        const k = req.headers.get('X-Admin-Key') || ''; if (!k || await sha(k) !== ADMIN_HASH) return json(req, { error: 'not allowed' }, 403);
        const j = JSON.parse(await req.text()), items = (j.items || []).filter(x => /^(trip|trip-prev|btrip|user|live|pro|cus|org|orgof|orep|obook|rcpt|cfg|wal|onb|onbem):/.test(x.k) && typeof x.v === 'string').slice(0, 200);
        const onlyMissing = j.onlyMissing !== false; let n = 0;
        for (const x of items) { if (onlyMissing && await raw.get(x.k) != null) continue; await raw.put(x.k, x.v, x.exp && x.exp > Date.now() / 1000 + 60 ? { expiration: x.exp } : undefined); n++; }
        return json(req, { restored: n });
      }
      if (p === '/err' && req.method === 'POST') {
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const b = await req.text(); if (b.length > 4000) return json(req, { error: 'too long' }, 413);
        const j = JSON.parse(b), m = clean(j.m).slice(0, 300); if (!m) return json(req, { ok: true });
        const s = clean(j.s).split('\n').slice(0, 5).join('\n').slice(0, 700), h = (await sha(m + '|' + s.split('\n')[1])).slice(0, 12), now = Date.now();
        const e = ERRS[h] || (ERRS[h] = { m, s, v: String(j.v || '').slice(0, 40), test: !!j.t, ua: clean(j.ua).slice(0, 160), n: 0, first: now, fresh: true });
        e.n++; e.last = now; later(flushErrs({ AMOVA: raw })); return json(req, { ok: true });
      }
      if (p === '/status') {
        if (Date.now() - USE_AT > 300000) await Promise.all([flushUse({ AMOVA: raw, noEdge }, USE_AT > 0 || 'due'), flushErrs({ AMOVA: raw }, true)]);   // status checks write at most once every 5 minutes per server copy
        const d = url.searchParams.get('day') || day(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return json(req, { error: 'bad day' }, 400);
        const use = JSON.parse(await raw.get('use:' + d) || '{}'); if (d === day() && !noEdge && hasEdge()) { const b = await useBuf(); tally(use, b.c, b.c.ev); }   // plus this data centre's counts not yet written
        const errs = Object.values(JSON.parse(await raw.get('err:' + d) || '{}')).sort((a, b) => b.n - a.n);
        const pct = Object.fromEntries(Object.keys(LIMITS).map(k => [k, Math.round((use[k] || 0) / LIMITS[k] * 100)]));
        const month = await monthUse(raw); for (const k in MONTH_FREE) pct[k + 'ThisMonth'] = Math.round(month[k] / MONTH_FREE[k] * 100);   // the hourly check opens an issue at 70%
        return json(req, { ok: true, v: 7, day: d, usage: use, freePlanLimits: LIMITS, usedPercent: pct, month, monthFree: MONTH_FREE, note: 'usage counts are approximate; Cloudflare\'s dashboard is the exact figure',
          errors: { distinct: errs.length, total: errs.reduce((n, e) => n + e.n, 0), real: errs.filter(e => !e.test).length, list: errs.slice(0, 20).map(({ m, s, v, n, test, first, last }) => ({ m, at: s.split('\n').find(l => /:\d+:\d+/.test(l)) || '', v, n, test, first, last })) } });
      }
      if (p === '/wx' && req.method === 'GET') {   // weather through the server (see weather.js): commercial Open-Meteo key when OPEN_METEO_KEY is set, cached at Cloudflare
        const w = await weather(url, env, null);
        return new Response(w.body, { status: w.status, headers: { 'Content-Type': 'application/json', ...cors(req), 'Cache-Control': w.ttl ? 'public, max-age=' + Math.min(w.ttl, 3600) : 'no-store' } });
      }
      if (p === '/transit/near' && req.method === 'GET') {   // routes and live departures near a point (Transit API); off until the TRANSIT_KEY secret is set
        if (overCap(req, 'transit')) return tooMany(req, 'transit');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const TKEY = env.TRANSIT_KEY || env.TRANSIENT_KEY;   // the dashboard saved it as TRANSIENT_KEY
        if (!TKEY) return json(req, { enabled: false });
        const lat = +url.searchParams.get('lat'), lon = +url.searchParams.get('lon');
        if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || (!lat && !lon)) return json(req, { error: 'bad request' }, 400);
        const ck = new Request(`https://cache.amova/tr/${lat.toFixed(3)},${lon.toFixed(3)}`);   // one answer per ~100 m square for 90 s
        const hit = await caches.default.match(ck); if (hit) { const r = new Response(hit.body, hit); Object.entries(cors(req)).forEach(([k, v]) => r.headers.set(k, v)); return r; }
        // the month's count: exact in the edge cache, saved to KV every 5th call (a month is too long to trust the cache alone; the 1,400 stop leaves room for a few lost counts)
        const mk = 'transit:' + new Date().toISOString().slice(0, 7), used = Math.max(await countGet(mk), +(await env.AMOVA.get(mk) || 0));
        const minute = Math.floor(Date.now() / 60000); if (TRM.m !== minute) { TRM.m = minute; TRM.n = 0; }
        if (used >= (+env.TRANSIT_MONTHLY || 1400) || TRM.n >= 4) { EV['transit:budget'] = (EV['transit:budget'] || 0) + 1; return json(req, { enabled: true, routes: [], busy: true }); }
        TRM.n++; later(countSet(mk, used + 1, 60 * 60 * 24 * 40)); if ((used + 1) % 5 === 0) await tryPut(env.AMOVA, mk, String(used + 1), { expirationTtl: 60 * 60 * 24 * 40 });
        const r = await fetch(`https://external.transitapp.com/v3/public/nearby_routes?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}&max_distance=600`, { headers: { apiKey: TKEY, 'Accept-Language': 'en' } });
        EV['transit:call'] = (EV['transit:call'] || 0) + 1;
        if (!r.ok) return json(req, { enabled: true, routes: [], error: 'transit ' + r.status }, 502);
        const j = await r.json(), out = [];
        for (const rt of j.routes || []) for (const it of rt.itineraries || []) {
          const times = (it.schedule_items || []).filter(x => !x.is_cancelled).map(x => ({ t: +x.departure_time, rt: !!x.is_real_time })).filter(x => x.t > Date.now() / 1000 - 60).slice(0, 3);
          if (!times.length) continue;
          out.push({ name: rt.route_short_name || rt.route_long_name || '', mode: rt.mode_name || '', color: /^[0-9a-f]{6}$/i.test(rt.route_color || '') ? rt.route_color : '', text: /^[0-9a-f]{6}$/i.test(rt.route_text_color || '') ? rt.route_text_color : '',
            headsign: it.merged_headsign || it.headsign || it.direction_headsign || '', stop: it.closest_stop?.stop_name || '', dist: it.closest_stop?.stop_lat != null ? Math.round(Math.hypot((it.closest_stop.stop_lat - lat) * 111320, (it.closest_stop.stop_lon - lon) * 111320 * Math.cos(lat * Math.PI / 180))) : 0, times });
        }
        out.sort((a, b) => a.times[0].t - b.times[0].t);
        const res = json(req, { enabled: true, routes: out.slice(0, 12), attribution: 'Powered by Transit' }); res.headers.set('Cache-Control', 'public, max-age=90'); later(caches.default.put(ck, res.clone())); return res;
      }
      if (p === '/place-links/off' && req.method === 'GET') {   // official place links that stopped working (server/linkcheck.js); the card hides them
        const ck = new Request('https://cache.amova/place-links-off'), hit = await caches.default.match(ck); if (hit) return json(req, await hit.json());
        const out = { off: await linksOff(env) }; later(caches.default.put(ck, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=1800' } }))); return json(req, out);
      }
      if (p === '/tours' && req.method === 'GET') {   // tours and tickets for a city or place (Viator partner API: Amova earns 8% on bookings); off until the VIATOR_KEY secret is set
        if (overCap(req, 'tours')) return tooMany(req, 'tours');
        if (!env.VIATOR_KEY && !env.GYG_KEY) return json(req, { enabled: false });   // GetYourGuide's partner API joins when the GYG_KEY secret is set
        const q = (url.searchParams.get('q') || '').slice(0, 120).trim(), cur = /^[A-Z]{3}$/.test(url.searchParams.get('cur') || '') ? url.searchParams.get('cur') : 'USD';
        if (!q) return json(req, { error: 'q needed' }, 400);
        const ck = new Request('https://cache.amova/tours?q=' + encodeURIComponent(q.toLowerCase()) + '&c=' + cur), hit = await caches.default.match(ck); if (hit) return json(req, await hit.json());
        const out = await searchTours(env, await partnerCodes(raw), q, cur);
        if (out.error) return json(req, out);   // don't cache a partial answer
        later(caches.default.put(ck, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' } }))); return json(req, out);
      }
      if (p === '/hotel-photos' && req.method === 'GET') {    // hotel photos near a point (LiteAPI hotel list, no prices); one look-up per area, kept a week
        if (overCap(req, 'hotel-photos')) return tooMany(req, 'hotel-photos');
        const lat = +url.searchParams.get('lat'), lng = +url.searchParams.get('lng');
        if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (!lat && !lng)) return json(req, { error: 'bad request' }, 400);
        if (!env.LITEAPI_KEY) return json(req, { enabled: false, hotels: [] });
        const ck = new Request(`https://cache.amova/hp/${lat.toFixed(2)},${lng.toFixed(2)}`), hit = await caches.default.match(ck);
        if (hit) { const r = new Response(hit.body, hit); Object.entries(cors(req)).forEach(([k, v]) => r.headers.set(k, v)); return r; }
        const out = await searchHotelPhotos(env, { lat: +lat.toFixed(2), lng: +lng.toFixed(2) });
        const res = json(req, out); if (!out.error) { res.headers.set('Cache-Control', 'public, max-age=604800'); later(caches.default.put(ck, res.clone())); } return res;
      }
      if (p === '/hotel-info' && req.method === 'GET') {    // a hotel's description and its guests' review summary (LiteAPI content, no prices); kept 30 days per hotel
        if (overCap(req, 'hotel-info')) return tooMany(req, 'hotel-info');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const lat = +url.searchParams.get('lat'), lng = +url.searchParams.get('lng'), name = String(url.searchParams.get('name') || '').slice(0, 120);
        if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (!lat && !lng)) return json(req, { error: 'bad request' }, 400);
        if (!env.LITEAPI_KEY) return json(req, { enabled: false });
        const ck = new Request(`https://cache.amova/hi3/${lat.toFixed(4)},${lng.toFixed(4)}/${encodeURIComponent(name.toLowerCase())}`), hit = await caches.default.match(ck);
        if (hit) { const r = new Response(hit.body, hit); Object.entries(cors(req)).forEach(([k, v]) => r.headers.set(k, v)); return r; }
        // daily stop on fresh look-ups, so LiteAPI's free use stays free; counted in the edge cache (no storage writes: the free plan has 1,000 a day)
        const dk = new Request('https://cache.amova/hiday/' + new Date().toISOString().slice(0, 10)), used = +(await (await caches.default.match(dk))?.text() || 0);
        if (used >= (+env.HOTEL_INFO_DAILY || 300)) return json(req, { enabled: true, found: false, capped: true });
        later(caches.default.put(dk, new Response(String(used + 1), { headers: { 'Cache-Control': 'public, max-age=172800' } })));
        const out = await hotelInfo(env, { lat, lng, name });
        const res = json(req, out), full = out.found && (out.about || out.summary || out.reviews?.length);   // a full answer is kept 30 days; "not found" a day; a failed or empty look-up isn't kept
        if (!out.error && (full || !out.found)) { res.headers.set('Cache-Control', 'public, max-age=' + (full ? 2592000 : 86400)); later(caches.default.put(ck, res.clone())); } return res;
      }
      if (p === '/hotel-rates' && req.method === 'POST') {    // live hotel prices for a city (LiteAPI); off until the LITEAPI_KEY secret is set
        if (overCap(req, 'hotel-rates')) return tooMany(req, 'hotel-rates');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (!env.LITEAPI_KEY) return json(req, { enabled: false });
        const b = await req.text(); if (b.length > 20000) return json(req, { error: 'too long' }, 413);
        const j = JSON.parse(b), ok = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
        if (!ok(j.checkin) || !ok(j.checkout) || !(+j.lat) || !(+j.lng)) return json(req, { error: 'bad request' }, 400);
        const adults = Math.max(1, Math.min(8, +j.adults || 2)), cur = /^[A-Z]{3}$/.test(j.currency || '') ? j.currency : 'USD';
        const ck = new Request('https://cache.amova/hr/' + (await sha([(+j.lat).toFixed(3), (+j.lng).toFixed(3), j.checkin, j.checkout, adults, cur].join('|'))));
        const hit = await caches.default.match(ck); if (hit) { const r = new Response(hit.body, hit); Object.entries(cors(req)).forEach(([k, v]) => r.headers.set(k, v)); return r; }
        // daily cap on live searches, so a free partner plan stays free; past it Stay shows hotels without live prices
        if (!(await hotelRatesAllowed(env, raw, p => { later(p); }))) return json(req, { enabled: false, capped: true });
        const out = await searchHotelRates(env, { lat: +j.lat, lng: +j.lng, checkin: j.checkin, checkout: j.checkout, adults, currency: cur, country: j.country });
        const res = json(req, out); res.headers.set('Cache-Control', 'public, max-age=21600'); later(caches.default.put(ck, res.clone())); return res;   // same city and dates reuse one search for 6 hours
      }
      if (p === '/live' && req.method === 'POST') {          // start a live shared trip
        if (overCap(req, 'live-new')) return tooMany(req, 'live-new');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const t = await req.text(); if (t.length > 1500000) return json(req, { error: 'trip too large' }, 413);
        const j = JSON.parse(t); if (!okTrip(j.trip)) return json(req, { error: 'not a Amova trip' }, 400);
        const rnd = n => b64u(crypto.getRandomValues(new Uint8Array(n))), id = rnd(9), edit = rnd(12), owner = rnd(12);
        await env.AMOVA.put('live:' + id, JSON.stringify({ trip: j.trip, rev: 1, at: Date.now(), ek: await sha(edit), ok: await sha(owner) }), { expirationTtl: 60 * 60 * 24 * 180 });
        return json(req, { id, edit, owner, rev: 1 });
      }
      const lm = p.match(/^\/live\/([A-Za-z0-9_-]{8,40})$/);
      if (lm) {
        const k = 'live:' + lm[1], cur = JSON.parse(await env.AMOVA.get(k, req.method === 'GET' ? { cacheTtl: 30 } : undefined) || 'null'); if (!cur) return json(req, { error: 'not found' }, 404);
        if (req.method === 'GET') { const since = +url.searchParams.get('since') || 0; return json(req, since >= cur.rev ? { rev: cur.rev } : { rev: cur.rev, trip: cur.trip }); }
        const key = await sha(req.headers.get('X-Live-Key') || '-');
        if (req.method === 'DELETE') { if (key !== cur.ok) return json(req, { error: 'not allowed' }, 403); await env.AMOVA.delete(k); return json(req, { ok: true }); }
        if (req.method === 'PUT') {
          if (overCap(req, 'live-put')) return tooMany(req, 'live-put');
          if (key !== cur.ek && key !== cur.ok) return json(req, { error: 'not allowed' }, 403);
          const t = await req.text(); if (t.length > 1500000) return json(req, { error: 'trip too large' }, 413);
          const j = JSON.parse(t); if (!okTrip(j.trip)) return json(req, { error: 'not a Amova trip' }, 400);
          if (+j.base !== cur.rev) return json(req, { error: 'changed', rev: cur.rev, trip: cur.trip }, 409);
          cur.trip = j.trip; cur.rev++; cur.at = Date.now(); await env.AMOVA.put(k, JSON.stringify(cur), { expirationTtl: 60 * 60 * 24 * 180 }); return json(req, { ok: true, rev: cur.rev });
        }
      }
      if (p === '/auth' && req.method === 'POST') {
        if (overCap(req, 'auth')) return tooMany(req, 'auth');
        const { provider, token, id_token, from } = await req.json(); const v = await verify(provider, token, id_token); if (!v) return json(req, { error: 'sign-in could not be verified' }, 401);
        const ga = await googleAccount(env, v), { verified, ...u } = { ...v, id: ga.id };   // a verified Google address that already has an email account signs in to that account
        if (provider === 'google' && verified !== true) u.unverified = true; else delete u.unverified;   // an address Google didn't confirm never counts as the owner's or a free-Pro address
        return await signedIn(req, env, u, from, ga.acct);
      }
      if ((p === '/auth/email/start' || p === '/auth/email/verify') && req.method === 'POST') {
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);   // only Amova's own pages start an email sign-in
        const ipr = req.headers.get('CF-Connecting-IP') || '?', ip64 = /\./.test(ipr) ? ipr.replace(/^.*:/, '') : net64(ipr), b = await req.json().catch(() => ({})), h = { key: await skey(env), overCap: k => overCap({ headers: { get: () => ip64 } }, k), mail: (to, code, lang) => sendMail(env, to, M.signinCode({ code, lang })) };   // overCap: a whole IPv6 /64 counts as one connection
        h.ip = ip64; const [st, out] = p === '/auth/email/start' ? await emailStart(env, b, h) : await emailVerify(env, b, h);
        if (st === 429) EV['limit:' + (p === '/auth/email/start' ? 'email-code' : 'email-verify')] = (EV['limit:' + (p === '/auth/email/start' ? 'email-code' : 'email-verify')] || 0) + 1;
        if (st !== 200 || !out.u) return json(req, out, st);
        EV['signin:email'] = (EV['signin:email'] || 0) + 1;
        const pv = JSON.parse(await env.AMOVA.get('user:' + out.u.id) || 'null'); if (pv) Object.assign(out.u, { name: pv.name || out.u.name, picture: pv.picture || '', email: pv.email || out.u.email });   // an existing account keeps its name and picture (from Google)
        return await signedIn(req, env, out.u, b.from, out.acct);
      }
      // the sign-in itself, shared by Google, Microsoft and email codes: the session, the account record (made once, refreshed daily), the welcome
      // email and the invitation link. acct: the address's pointer to this account, written once when the account is made or first seen (emailsign.js)
      async function signedIn(req, env, u, from, acct) {
        const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 90, uid = encodeURIComponent(u.id), sess = uid + '.' + exp + '.' + await hmac(await skey(env), uid + '.' + exp);
        const prev =JSON.parse(await env.AMOVA.get('user:' + u.id) || 'null'), wait = prev ? null : await userWaiting(u.id), old = prev || wait; let made = !!prev;   // wait: a first sign-in's record still waiting to be written
        if (!prev || Date.now() - (prev.last || 0) > 86400000) { const rec = { ...u, since: old?.since || Date.now(), last: Date.now(), ...(old?.freeUntil || FREE_NOW ? { freeUntil: old?.freeUntil || Date.now() + FREE_MONTHS_MS } : {}), ...(old?.founding || FREE_NOW ? { founding: true } : {}) };   // founding: made before paid plans start, kept as a badge later   // freeUntil: end of the first six months, set once (accounts from before Dec 26 2026 count from their next sign-in)
          made = await tryPut(env.AMOVA, 'user:' + u.id, JSON.stringify(rec)) || made; if (!made) await userLater(wait?.ref ? { ...rec, ref: wait.ref } : rec); }   // a failed write never fails the sign-in: the new record is written on a later visit (userRepair)
        if (wait && made) { later(userForget(u.id)); if (wait.ref) later(refApply(env, u.id, wait.ref)); }   // written now: the waiting copy goes, and the invitation it reported is recorded
        if (!prev && made && u.email) later(sendMail(env, u.email, M.welcome({ name: u.name }), 'welcome:' + u.id));   // first sign-in ever: one welcome email (with a record still to write, it goes when the record is written)
        if (!prev && made) later(myRefCode(env, u.id));   // every new account gets its own invitation link when its profile is made
        if (!prev && from) { const s = 'signup:' + String(from).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30); EV[s] = (EV[s] || 0) + 1; }   // new accounts per day by where the visitor came from (sent only when the browser allows usage counts; nothing about the person)
        if (acct && (made || prev)) later(env.AMOVA.put(acct, u.id).catch(() => {}));   // the address now leads to this account (a failed write is tried again on the next sign-in)
        const { via, ...who } = u; return json(req, { session: sess, user: who, new: !prev });
      }
      if (p === '/me/trip' || p === '/me/trip/previous') {   // ?ws=biz is the Business section of the account; without it, the Personal one
        const WP = url.searchParams.get('ws') === 'biz' ? 'b' : '';
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        if (req.method === 'GET') await userRepair(env, uid, later);   // an account record a busy day couldn't write at sign-in
        if (req.method === 'GET') { const t = await env.AMOVA.get(WP + (p.endsWith('previous') ? 'trip-prev:' : 'trip:') + uid); return json(req, t ? JSON.parse(t) : { trip: null, updated: 0 }); }
        if (req.method === 'PUT' && p === '/me/trip') {
          if (overCap(req, 'trip-put')) return tooMany(req, 'trip-put');
          const b = await req.text(); if (b.length > 2000000) return json(req, { error: 'trip too large' }, 413);
          const j = JSON.parse(b); if (!okTrip(j.trip)) return json(req, { error: 'not a Amova trip' }, 400);
          const old = await env.AMOVA.get(WP + 'trip:' + uid);
          if (old && JSON.stringify(JSON.parse(old).trip) === JSON.stringify(j.trip)) return json(req, { ok: true, same: true });   // nothing changed: no storage write (free plan: 1,000 writes a day)
          if (old) { const o = JSON.parse(old), was = o.trip?.cities?.length || 0, now = j.trip.cities.length; if ((was && !now) || Date.now() - (o.saved || 0) > 1800000) await env.AMOVA.put(WP + 'trip-prev:' + uid, old); if (was && !now && !j.clear) return json(req, { ok: true, kept: true }); }
          await env.AMOVA.put(WP + 'trip:' + uid, JSON.stringify({ trip: j.trip, updated: +j.updated || Date.now(), saved: Date.now() }));
          if (j.trip.cities.length) await refSaved(env, uid);   // invitations: a saved trip completes an invited sign-up (never changes this answer)
          return json(req, { ok: true });
        }
      }
      if (p === '/guide' && req.method === 'POST') {   // the audio guide's words for a place: from Wikipedia, written up by Claude when ANTHROPIC_KEY is set; kept once per place, language and kind
        if (overCap(req, 'guide')) return tooMany(req, 'guide');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const b = await req.json().catch(() => ({})), name = String(b.name || '').slice(0, 120).trim(), wid = /^\d{1,12}$/.test(String(b.wid || '')) ? String(b.wid) : '';
        const lang = ['en', 'fr', 'es', 'fa', 'ar', 'zh', 'ru', 'it'].includes(b.lang) ? b.lang : 'en', kids = !!b.kids, city = String(b.city || '').slice(0, 80);
        if (!name) return json(req, { error: 'name needed' }, 400);
        const chat = inChat(req), aiKey = chat ? '' : env.ANTHROPIC_KEY;   // from a chat window: a guide already kept, or Wikipedia's own words
        const gk = 'guide2:' + lang + ':' + (kids ? 'k' : 'a') + ':' + (wid || await sha((name + '|' + city).toLowerCase()));
        const hit = await env.AMOVA.get(gk); if (hit) { try { const h = JSON.parse(hit); if (guideOk(h.text, lang, kids) && (h.by === 'claude' || !aiKey || Date.now() - (h.at || 0) < 6 * 3600e3) && (!wid || sameTitle(h.name, name))) return json(req, h); } catch (x) {} }   // a guide kept cut short, as plain Wikipedia text, as an error message or under another place's name is written again
        const W = 'https://en.wikipedia.org/w/api.php?format=json&action=query&prop=extracts%7Clanglinks&explaintext=1&exchars=6000&redirects=1&lllang=' + lang;
        const wget = async q => { try { const r = await fetch(W + q, { headers: { 'User-Agent': 'Amova/1.0 (+https://amovatravel.com/)' } }); const pg = Object.values((await r.json())?.query?.pages || {})[0] || null; return pg && !('missing' in pg) ? pg : null; } catch (x) { return null; } };
        let page = await wget(wid ? '&pageids=' + wid : '&titles=' + encodeURIComponent(name));
        if (wid && page && !sameTitle(page.title, name)) return json(req, { error: 'that page is about another place' }, 409);   // a page number that doesn't match the place's name is never written up or kept under that number
        const place = wid && page?.title ? page.title.replace(/\s*\([^)]*\)$/, '') : name;   // kept for everyone under the page number, so written and filed under the page's own title, never the name one visitor sent
        const tidy = t => String(t || '').replace(/\n==[^=]+==\n/g, '\n').replace(/\s*\([^()]*(?:\[|ˈ|ə|listen|pronounced|Italian:|French:|Spanish:|Latin:|German:|lit\.)[^()]*\)/gi, '').replace(/\s*\[[^\]]*\]/g, '').replace(/ {2,}/g, ' ').trim();   // no pronunciation guides or brackets read aloud
        let facts = tidy(page?.extract);
        if (lang !== 'en' && page?.langlinks?.[0]?.['*']) { try { const r = await fetch(`https://${lang}.wikipedia.org/w/api.php?format=json&action=query&prop=extracts&explaintext=1&exchars=6000&titles=${encodeURIComponent(page.langlinks[0]['*'])}`, { headers: { 'User-Agent': 'Amova/1.0 (+https://amovatravel.com/)' } }); const t = Object.values((await r.json())?.query?.pages || {})[0]?.extract; if (t && !aiKey) facts = tidy(t); } catch (x) {} }
        if (!facts) return json(req, { error: 'nothing known about this place yet' }, 404);
        let text = '', by = 'wikipedia';
        if (aiKey) { try {
          const LN = { en: 'English', fr: 'French', es: 'Spanish', fa: 'Persian (Farsi)', ar: 'Arabic', zh: 'Mandarin Chinese, in simplified characters (count about two characters for each word asked for)', ru: 'Russian', it: 'Italian' }[lang];
          const sys = `You are Amova's audio guide. Write what a warm, expert local guide would say aloud at this place, in ${LN}. ${kids ? 'Listeners include young children: about 200 words, told as a story, with one simple "can you find…" game, and nothing frightening.' : 'About 330 words: the story behind the place, what to look at first, one detail most visitors miss, and one practical tip (where to stand, the best view or photo).'} Use only facts from the notes; never invent dates, names or numbers. Plain spoken prose: no headings, lists, symbols or stage directions. Always finish your last sentence. If the notes are not about this place, reply with only the word NOMATCH.`;
          const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': aiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: lang === 'en' ? 1400 : 2400, thinking: { type: 'disabled' }, output_config: { effort: 'low' }, system: sys, messages: [{ role: 'user', content: `Place: ${place}${city ? ', ' + city : ''}\n\nNotes (Wikipedia):\n${facts.slice(0, 5000)}` }] }) });   // Haiku 5.5 thinks by default and its thinking used up the old 900-token room, so guides stopped mid-sentence: thinking off (a plain writing job) and room for the whole guide (Farsi and Arabic need more tokens per word)
          const j = await r.json(); let t = (j.content || []).map(c => c.text || '').join('').trim();
          if (/^NOMATCH\b/i.test(t)) return json(req, { error: 'that page is about another place' }, 409);
          if (j.stop_reason === 'max_tokens') t = endAtSentence(t);   // never keep a guide that stops mid-sentence
          if (guideOk(t, lang, kids)) { text = t; by = 'claude'; } } catch (x) {} }
        if (!text) { const ss = facts.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+/g) || [facts]; text = ''; for (const x of ss) { if ((text + x).length > (kids ? 900 : 1600)) break; text += x; } text = text.trim(); }
        const out = { name: place, lang, kids, text, by, at: Date.now(), source: page?.title ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')) : '' };
        if (!chat) await tryPut(env.AMOVA, gk, JSON.stringify(out), { expirationTtl: by === 'claude' ? 60 * 60 * 24 * 180 : 60 * 60 * 6 }); return json(req, out);   // not kept on a day the writes ran out: the guide is still read, and written again next time   // plain Wikipedia text (the writing step failed) is kept only six hours, so the written guide replaces it soon
      }
      if (p === '/guide/audio' && req.method === 'POST') {   // Trip Pass and Pro: the guide read by an ElevenLabs narrator matched to the place; each text is voiced once and kept, so cost follows places, not listeners
        if (overCap(req, 'guide-audio')) return tooMany(req, 'guide-audio');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (!env.ELEVENLABS_KEY) return json(req, { enabled: false });
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in', pro: false }, 401);
        if (!FREE_NOW) { const og = await orgOf(env, uid); if (!(await proOf(env, uid)) && !(og && (await bizPlan(env, og)).active)) return json(req, { error: 'Trip Pass or Pro', pro: false }, 402); }
        const b = await req.json().catch(() => ({})), text = String(b.text || '').slice(0, 3400).trim(); if (text.length < 20) return json(req, { error: 'text needed' }, 400);
        // Hamid's own voices are Amova's brand voice and never narrate guides (his rule, 23 Dec 2026). Each kind of place has its own narrator and tone.
        const v = ['zh', 'ru', 'it'].includes(b.lang) ? null : GUIDE_VOICES[b.mood] || (b.lang === 'en' || !b.lang ? GUIDE_VOICES.default : null);   // Chinese, Russian and Italian are never recorded: the phone's own voice reads them
        if (!v) return json(req, { error: 'no narrator for this language yet' }, 503);
        const voice = v.voice, model = GUIDE_VOICES[b.mood] ? 'eleven_v4' : 'eleven_multilingual_v2', ak = 'gaud:' + await sha(voice + '|' + model + '|' + text);
        const audioOut = buf => new Response(buf, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=86400', ...cors(req) } });
        const hit = await env.AMOVA.get(ak, 'arrayBuffer'); if (hit) return audioOut(hit);
        let vk = '', vn = 0;   // FREE_NOW: new recordings only (saved ones above are free), a fair share per account a day, counted once recorded
        if (FREE_NOW) { vk = 'vuse:' + new Date().toISOString().slice(0, 10) + ':' + await sha('u:' + uid); vn = +(await env.AMOVA.get(vk) || 0);
          if (vn >= FREE_VOICE_ACCOUNT_DAY) { EV['guide:voice-daycap'] = (EV['guide:voice-daycap'] || 0) + 1; return json(req, { error: 'narration paused', limit: true }, 429); } }
        if (Date.now() < GUIDE_RECORD_FROM) { EV['guide:voice-paused'] = (EV['guide:voice-paused'] || 0) + 1; return json(req, { error: 'narration paused', paused: true }, 503); }
        // never go past the ElevenLabs plan: below the reserve, guides fall back to the phone voice and the hourly check emails support@
        const left = await voiceCreditsLeft(env); if (left != null && left < text.length + GUIDE_CREDIT_RESERVE) { EV['guide:voice-low'] = (EV['guide:voice-low'] || 0) + 1; later(env.AMOVA.put('el:low', String(Date.now()), { expirationTtl: 60 * 60 * 24 * 40 })); return json(req, { error: 'narration paused', low: true }, 503); }
        const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, { method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify({ text, model_id: model }) });
        if (!r.ok) { EV['guide:voice-fail'] = (EV['guide:voice-fail'] || 0) + 1; return json(req, { error: 'voice ' + r.status }, 502); }
        const buf = await r.arrayBuffer(); EV['guide:voiced'] = (EV['guide:voiced'] || 0) + 1; EV['guide:chars'] = (EV['guide:chars'] || 0) + text.length; later(env.AMOVA.delete('el:credits'));
        if (vk) later(env.AMOVA.put(vk, String(vn + 1), { expirationTtl: 60 * 60 * 36 }));
        if (buf.byteLength < 20000000) later(env.AMOVA.put(ak, buf)); return audioOut(buf);
      }
      if (p === '/ai' && inChat(req)) return req.method === 'GET' ? json(req, { enabled: false }) : json(req, { error: 'Ask in the chat, and it happens here.', chat: true }, 403);
      if (p === '/ai') {   // Amova's own AI (Claude) for Talk to Amova, Ask Amova, the voice planner and the trip checklist, so travellers need no key of their own
        if (req.method === 'GET') {   // plus, for a signed-in Pro account, how many AI trips are used in this period and which ones
          const out = { enabled: !!env.ANTHROPIC_KEY }, uid = await session(req, env); if (!uid) return json(req, out);
          const pr = await proOf(env, uid); if (!pr && !FREE_NOW) return json(req, out);
          const pass = pr?.plan === 'pass', lk = 'aitrips:' + uid + ':' + (pass ? 'pass' + (pr.at || pr.until) : new Date().toISOString().slice(0, 7)), ids = JSON.parse(await env.AMOVA.get(lk) || '[]');
          return json(req, { ...out, trips: { used: ids.length, cap: pass ? 1 : (+env.AI_TRIPS_MONTH || 3), pass, ids } });
        }
        if (req.method !== 'POST') return json(req, { error: 'not found' }, 404);
        if (overCap(req, 'ai')) return tooMany(req, 'ai');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (!env.ANTHROPIC_KEY) return json(req, { enabled: false }, 503);
        const t = await req.text(); if (t.length > 60000) return json(req, { error: 'too long' }, 413);
        let b; try { b = JSON.parse(t); } catch (x) { return json(req, { error: 'bad request' }, 400); }
        const sys = String(b.system || ''), msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-24).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 12000) })).filter(m => m.content);
        // only Amova's own prompts: this is not a general chatbot
        const OK = ["You are Amova's travel planner", "You turn a traveller's spoken trip description", 'You recommend real, currently operating places', "You write Amova's trip checklist", 'Turn this description of a traveller'];
        if (!OK.some(x => sys.startsWith(x)) || !msgs.length || msgs[msgs.length - 1].role !== 'user') return json(req, { error: 'not an Amova request' }, 400);
        // Amova AI is a Pro feature (yearly or Trip Pass; free plans plan by hand, or with their own key in the app).
        // Allowance: AI_TRIP requests (default 100) per named trip, plus a quiet daily safety ceiling per account (AI_DAILY, default 300) against runaway use
        const uid = await session(req, env), pr = uid ? await proOf(env, uid) : null, pro = !!pr;
        if (FREE_NOW) {   // open to every signed-in account; a daily share per account and a daily stop for the whole service (both checked below)
          if (!uid) return json(req, { error: 'Sign in to plan with Amova AI.', signin: true }, 401);
        } else if (!pro) return json(req, { error: 'Amova AI comes with Amova Pro.', pro: true }, 402);
        const tid = String(b.trip?.id || ''); if (!/^[\w-]{3,40}$/.test(tid)) return json(req, { error: 'Name your trip first, so Amova can keep its planning together.', needTrip: true }, 400);
        const cap = +env.AI_TRIP || 100, tk = 'aitrip:' + uid + ':' + tid, dcap = +env.AI_DAILY || 300, dk = 'aiuse:' + new Date().toISOString().slice(0, 10) + ':' + await sha('u:' + uid);
        // AI trips: a Trip Pass covers 1 trip; Pro (yearly, Business) covers AI_TRIPS_MONTH trips a calendar month (default 3)
        const pass = pr?.plan === 'pass', tcap = pass ? 1 : (+env.AI_TRIPS_MONTH || 3), lk = 'aitrips:' + uid + ':' + (pass ? 'pass' + (pr.at || pr.until) : new Date().toISOString().slice(0, 7));
        const tl = JSON.parse(await env.AMOVA.get(lk) || '[]'), newTrip = !tl.includes(tid);
        if (newTrip && tl.length >= tcap && !FREE_NOW) return   /* while FREE_NOW, no monthly trip count: the daily shares are the only limit */ json(req, { error: pass ? 'Your Trip Pass covers one trip with Amova AI. Keep planning this one, or plan by hand.' : `You have planned ${tcap} trips with Amova AI this month. Your trips reset on the 1st; you can still plan by hand.`, limit: true, trips: { used: tl.length, cap: tcap } }, 429);
        // per trip and per account a day: exact counts in the edge cache, and few KV writes (free plan: 1,000 a day), so other data centres see them too
        const [used, dused] = await Promise.all([tk, dk].map(async k => Math.max(await countGet(k), +(await env.AMOVA.get(k) || 0))));
        const dlim = FREE_NOW && !pro ? Math.min(FREE_AI_ACCOUNT_DAY, dcap) : dcap;   // while FREE_NOW, the free daily share per account
        if (used >= cap) return json(req, { error: `This trip has used its ${cap} Amova AI requests. Keep planning by hand, or start a new trip.`, limit: true, left: 0 }, 429);
        if (dused >= dlim) return json(req, { error: 'That is a lot of planning for one day. Amova will be ready again tomorrow.', limit: true }, 429);
        if (FREE_NOW) {   // the whole service's day, counted only for a message that passed every other check: edge cache, plus a KV total every 20 messages per server copy (edgecache.js)
          const gk = 'aiall:' + new Date().toISOString().slice(0, 10), gn = await sharedGet(env.AMOVA, gk);
          if (gn >= FREE_AI_ALL_DAY) { EV['ai:daystop'] = (EV['ai:daystop'] || 0) + 1; return json(req, { error: 'Amova AI is resting for today. Keep planning by hand, and it will be ready again tomorrow.', limit: true }, 429); }
          later(sharedAdd(env.AMOVA, gk, gn, 60 * 60 * 36, 20));
        }
        if (newTrip) { tl.push(tid); await tryPut(env.AMOVA, lk, JSON.stringify(tl), { expirationTtl: 60 * 60 * 24 * 400 }); }   // not kept on a day the writes ran out: tried again on the next message
        later(countSet(tk, used + 1, 60 * 60 * 24 * 400)); later(countSet(dk, dused + 1, 60 * 60 * 36));
        // KV: the day's share is always saved when it runs out (a new trip's first message too, so new trip names can't get round it in another
        // data centre), and every 10th message, so a dropped edge entry loses at most 9; otherwise the trip's count every 5th message and at its cap.
        // A new trip's list write takes the turn of those two.
        const save = dused + 1 >= dlim ? [dk, dused + 1, 60 * 60 * 36] : newTrip ? null : (dused + 1) % 10 === 0 ? [dk, dused + 1, 60 * 60 * 36] : (used + 1) % 5 === 0 || used + 1 >= cap ? [tk, used + 1, 60 * 60 * 24 * 400] : null;
        if (save) later(tryPut(env.AMOVA, save[0], String(save[1]), { expirationTtl: save[2] }));
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: env.AI_MODEL || 'claude-haiku-5-5', max_tokens: 6000, system: sys, messages: msgs }) });   // the model thinks before it answers and that counts against max_tokens: at 1,800 the checklist's JSON was cut off mid-list (site test, Dec 29)
        const j = await r.json().catch(() => ({})); EV['ai:call'] = (EV['ai:call'] || 0) + 1;
        if (!r.ok) { EV['ai:fail'] = (EV['ai:fail'] || 0) + 1; return json(req, { error: 'Amova\'s AI is busy, try again in a moment' }, 502); }
        if (j.stop_reason === 'max_tokens') EV['ai:cut'] = (EV['ai:cut'] || 0) + 1;
        return json(req, { text: (j.content || []).map(c => c.text || '').join(''), left: cap - used - 1, cap, trips: { used: tl.length, cap: tcap, pass } });
      }
      if (p === '/me/trips') {   // the traveller's library of trips (planned, current and past), so every trip follows them between devices; ?ws=biz for the Business section
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        const TK = (url.searchParams.get('ws') === 'biz' ? 'btrips:' : 'trips:') + uid;
        // a deleted trip is kept as a small { id, deleted: true } row for 120 days, so a copy in another browser can't bring it back;
        // only pages that know about deleted rows ask for them (?del=1), older pages never see them
        const tombsOf = L => (Array.isArray(L) ? L : []).filter(x => x && x.deleted && +x.updated > Date.now() - 120 * 864e5);
        if (req.method === 'GET') { await userRepair(env, uid, later);   // an account record a busy day couldn't write at sign-in (the app pulls the library on load)
          const t = await env.AMOVA.get(TK), o = t ? JSON.parse(t) : { trips: [], updated: 0 }; if (url.searchParams.get('del') !== '1') o.trips = (o.trips || []).filter(x => x && !x.deleted); return json(req, o); }
        if (req.method === 'PUT') {
          if (overCap(req, 'trip-put')) return tooMany(req, 'trip-put');
          const b = await req.text(); if (b.length > 4000000) return json(req, { error: 'too many trips to keep; delete some old ones' }, 413);
          const j = JSON.parse(b); if (!Array.isArray(j.trips) || j.trips.length > 40 || !j.trips.every(x => x && typeof x.id === 'string' && x.id.length < 40 && okTrip(x.trip))) return json(req, { error: 'not Amova trips' }, 400);
          const prevT = await env.AMOVA.get(TK), prevL = prevT ? (JSON.parse(prevT).trips || []) : [];
          // deletes win: drop any live copy of a deleted trip, and keep the deleted rows already stored that this upload left out (within 40 rows)
          const gone = new Set(tombsOf(prevL).concat(tombsOf(j.trips)).map(x => x.id)), out = j.trips.filter(x => x.deleted ? +x.updated > Date.now() - 120 * 864e5 : !gone.has(x.id));
          for (const x of tombsOf(prevL).sort((a, b) => b.updated - a.updated)) if (out.length < 40 && !out.some(y => y.id === x.id)) out.push(x);
          if (prevT && JSON.stringify(prevL) === JSON.stringify(out)) return json(req, { ok: true, same: true });   // unchanged: no write
          await env.AMOVA.put(TK, JSON.stringify({ trips: out, updated: +j.updated || Date.now() }));
          if (TK === 'trips:' + uid) later(tripsSaved(env, uid, out.filter(x => !x.deleted)));   // trip emails follow the plan's dates (deleted trips get none)
          if (j.trips.some(x => x.trip.cities.length)) await refSaved(env, uid);   // invitations: a saved trip completes an invited sign-up (never changes this answer)
          return json(req, { ok: true });
        }
      }
      if (p === '/me/memory') {   // the signed-in traveller's travel memory (notes they keep, preferences learned from their choices), so it follows them between devices
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        if (req.method === 'GET') { const m = await env.AMOVA.get('mem:' + uid); return json(req, m ? JSON.parse(m) : { memory: null, updated: 0 }); }
        if (req.method === 'PUT') {
          if (overCap(req, 'trip-put')) return tooMany(req, 'trip-put');
          const b = await req.text(); if (b.length > 60000) return json(req, { error: 'memory too large' }, 413);
          const j = JSON.parse(b); if (!j.memory || typeof j.memory !== 'object' || !Array.isArray(j.memory.notes)) return json(req, { error: 'not Amova memory' }, 400);
          const prevM = await env.AMOVA.get('mem:' + uid); if (prevM && JSON.stringify(JSON.parse(prevM).memory) === JSON.stringify(j.memory)) return json(req, { ok: true, same: true });   // unchanged: no write
          await env.AMOVA.put('mem:' + uid, JSON.stringify({ memory: j.memory, updated: +j.updated || Date.now() })); return json(req, { ok: true });
        }
        if (req.method === 'DELETE') { await env.AMOVA.delete('mem:' + uid); return json(req, { ok: true }); }
      }
      if (false && p === '/admin/stripe-travel-setup' && req.method === 'POST') {   // one-off, used 12 Dec 2026 to build Amova Travel's own Stripe account (KV cfg:stripe_travel); switched off, kept as the record of how it was built
        if (await sha(req.headers.get('X-Setup-Token') || '') !== '0Q3IZVo3ygVHi3MaGvgc7ej_V4yGjzn51MnvSFB_rY4') return json(req, { error: 'not allowed' }, 403);
        if (!env.STRIPE_KEY_TRAVEL) return json(req, { error: 'STRIPE_KEY_TRAVEL is not set' }, 500);
        const S = (m, path, form) => stripe(env, m, path, form), c = { ...(await tcfg(env)) }, log = [];
        const stop = (step, j) => json(req, { error: step + ': ' + (j.error || 'failed'), log }, 502);
        const acct = await S('GET', 'account'); log.push({ account: acct.id, charges: acct.charges_enabled, name: acct.settings?.dashboard?.display_name });
        // Stripe Tax: head office and the Canadian GST/HST registration, like the old account
        const ts = await S('POST', 'tax/settings', { 'head_office[address][line1]': '1500 Fern Street', 'head_office[address][line2]': 'Unit 1901', 'head_office[address][city]': 'North Vancouver', 'head_office[address][state]': 'BC', 'head_office[address][postal_code]': 'V7J 0E6', 'head_office[address][country]': 'CA', 'defaults[tax_code]': 'txcd_10103000', 'defaults[tax_behavior]': 'exclusive' });
        log.push({ tax: ts.status || ts.error });
        const regs = await S('GET', 'tax/registrations?status=active&limit=10');
        if (!(regs.data || []).some(r => r.country === 'CA')) { const rg = await S('POST', 'tax/registrations', { country: 'CA', 'country_options[ca][type]': 'standard', active_from: 'now' }); log.push({ registration: rg.id || rg.error }); }
        // product and prices (lookup keys move from the old account)
        const found = await S('GET', 'prices?active=true&lookup_keys[]=amova_pro_year&lookup_keys[]=amova_trip_pass');
        let year = (found.data || []).find(x => x.lookup_key === 'amova_pro_year')?.id, pass = (found.data || []).find(x => x.lookup_key === 'amova_trip_pass')?.id;
        if (!year || !pass) {
          const prod = await S('POST', 'products', { name: 'Amova Pro', description: 'Offline maps, live editing together, calendar sync and unlimited booking import in the Amova Travel trip planner.', tax_code: 'txcd_10103000', url: 'https://amovatravel.com/', 'metadata[app]': 'amova' });
          if (!prod.id) return stop('product', prod);
          if (!year) { const y = await S('POST', 'prices', { product: prod.id, currency: 'usd', unit_amount: '3999', 'recurring[interval]': 'year', tax_behavior: 'exclusive', lookup_key: 'amova_pro_year', transfer_lookup_key: 'true', nickname: 'Amova Pro yearly $39.99' }); if (!y.id) return stop('price year', y); year = y.id; }
          if (!pass) { const q = await S('POST', 'prices', { product: prod.id, currency: 'usd', unit_amount: '999', tax_behavior: 'exclusive', lookup_key: 'amova_trip_pass', transfer_lookup_key: 'true', nickname: 'Amova Trip Pass (30 days) $9.99' }); if (!q.id) return stop('price pass', q); pass = q.id; }
        }
        Object.assign(c, { year, pass, prices: [year, pass] });
        // payment links (the app's fallback when branded checkout is off), same settings as the old ones
        const common = { 'line_items[0][quantity]': '1', 'after_completion[type]': 'redirect', 'after_completion[redirect][url]': 'https://amovatravel.com/?pro=done', allow_promotion_codes: 'true', 'automatic_tax[enabled]': 'true', billing_address_collection: 'auto', 'tax_id_collection[enabled]': 'true', 'metadata[app]': 'amova' };
        if (!c.linkYear) { const l = await S('POST', 'payment_links', { ...common, 'line_items[0][price]': year, 'metadata[plan]': 'year', 'subscription_data[description]': 'Amova Pro, yearly', 'subscription_data[metadata][app]': 'amova', 'subscription_data[metadata][plan]': 'year', 'custom_text[submit][message]': "Renews each year; cancel any time from Amova Travel's Settings. By paying you agree to Amova Travel's terms: amovatravel.com/terms.html" }); if (!l.id) return stop('link year', l); c.linkYear = l.id; c.urlYear = l.url; }
        if (!c.linkPass) { const l = await S('POST', 'payment_links', { ...common, 'line_items[0][price]': pass, 'metadata[plan]': 'pass', customer_creation: 'always', 'invoice_creation[enabled]': 'true', 'invoice_creation[invoice_data][description]': 'Amova Trip Pass: 30 days of Amova Pro', 'invoice_creation[invoice_data][footer]': 'Amova Solutions Inc. · support@amovatravel.com', 'payment_intent_data[description]': 'Amova Trip Pass (30 days)', 'custom_text[submit][message]': "One payment for 30 days of Amova Pro; it does not renew. By paying you agree to Amova Travel's terms: amovatravel.com/terms.html" }); if (!l.id) return stop('link pass', l); c.linkPass = l.id; c.urlPass = l.url; }
        c.links = [c.linkYear, c.linkPass];
        // the customer's billing page
        const portalForm = { 'business_profile[headline]': 'Amova Travel: manage your plan, card and invoices', 'business_profile[privacy_policy_url]': 'https://amovatravel.com/privacy.html', 'business_profile[terms_of_service_url]': 'https://amovatravel.com/terms.html', default_return_url: 'https://amovatravel.com/',
          'features[customer_update][enabled]': 'true', 'features[customer_update][allowed_updates][0]': 'email', 'features[customer_update][allowed_updates][1]': 'address', 'features[customer_update][allowed_updates][2]': 'tax_id', 'features[customer_update][allowed_updates][3]': 'name',
          'features[invoice_history][enabled]': 'true', 'features[payment_method_update][enabled]': 'true', 'features[subscription_cancel][enabled]': 'true', 'features[subscription_cancel][mode]': 'at_period_end', 'features[subscription_cancel][proration_behavior]': 'none',
          'features[subscription_cancel][cancellation_reason][enabled]': 'true', 'features[subscription_cancel][cancellation_reason][options][0]': 'too_expensive', 'features[subscription_cancel][cancellation_reason][options][1]': 'missing_features', 'features[subscription_cancel][cancellation_reason][options][2]': 'unused', 'features[subscription_cancel][cancellation_reason][options][3]': 'switched_service', 'features[subscription_cancel][cancellation_reason][options][4]': 'other',
          'login_page[enabled]': 'true', 'metadata[app]': 'amova' };
        const pc = await S('POST', 'billing_portal/configurations' + (c.portal ? '/' + c.portal : ''), portalForm); if (!pc.id) return stop('billing page', pc);
        c.portal = pc.id; c.portalLogin = pc.login_page?.url || c.portalLogin;
        // webhook to this server; its signing secret is kept in KV (never returned)
        if (!c.whsec) { const w = await S('POST', 'webhook_endpoints', { url: 'https://api.amovatravel.com/pay/webhook', description: 'Amova Travel (amova-travel-api): grants, renews, cancels and refunds Pro', 'metadata[app]': 'amova',
            'enabled_events[0]': 'checkout.session.completed', 'enabled_events[1]': 'invoice.paid', 'enabled_events[2]': 'invoice.payment_failed', 'enabled_events[3]': 'customer.subscription.updated', 'enabled_events[4]': 'customer.subscription.deleted', 'enabled_events[5]': 'charge.refunded' });
          if (!w.id || !w.secret) return stop('webhook', w); c.webhook = w.id; c.whsec = w.secret; }
        c.at = Date.now(); await env.AMOVA.put('cfg:stripe_travel', JSON.stringify(c)); TCFG = c; TCFG_AT = Date.now();
        const { whsec, ...shown } = c; return json(req, { ok: true, log, cfg: shown });
      }
      if (p === '/pay/checkout' && req.method === 'POST') {   // a Amova-branded Stripe checkout for the signed-in user (payment links can't carry Amova's look)
        if (FREE_NOW) return json(req, { enabled: false, error: 'not offered right now' }, 403);   // nothing is sold for now (owner, Dec 26 2026)
        if (overCap(req, 'checkout')) return tooMany(req, 'checkout');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (!sk(env)) return json(req, { enabled: false });   // no key yet: the app falls back to the plain payment links
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        let b = {}; try { b = await req.json(); } catch (x) {}
        // 6 Dec 2026: Pro US$39.99 a year, Trip Pass US$9.99; Amova Business is no longer sold (business-trip features stay in the app)
        const tc = await tcfg(env), PRICES = { year: tc.year || 'price_1Uju5p2ZaGvtISUkIhoM5eJM', pass: tc.pass || 'price_1Uju5g2ZaGvtISUkrjzVpiMc' }, kind = b.kind === 'pass' ? 'pass' : 'year';
        const back = /^https:\/\/(www\.)?amovatravel\.com\/(staging\/)?$/.test(b.back || '') ? b.back : 'https://amovatravel.com/';
        const f = new URLSearchParams({
          mode: kind === 'pass' ? 'payment' : 'subscription', 'line_items[0][price]': PRICES[kind], 'line_items[0][quantity]': '1',
          client_reference_id: b64u(enc.encode(uid)), success_url: back + '?pro=done', cancel_url: back,
          'automatic_tax[enabled]': 'true', allow_promotion_codes: 'true', 'tax_id_collection[enabled]': 'true', billing_address_collection: 'auto',
          'branding_settings[display_name]': 'Amova', 'branding_settings[background_color]': '#0c1633', 'branding_settings[button_color]': '#0b7d70', 'branding_settings[border_style]': 'rounded',
          'branding_settings[icon][type]': 'url', 'branding_settings[icon][url]': 'https://amovatravel.com/icon-512.png',
          'metadata[app]': 'amova', 'metadata[plan]': kind,
          'custom_text[submit][message]': kind === 'year' ? "Renews each year; cancel any time from Amova Travel's Settings. By paying you agree to Amova Travel's terms: amovatravel.com/terms.html" : "One payment for 30 days of Amova Pro; it does not renew. By paying you agree to Amova Travel's terms: amovatravel.com/terms.html" });
        if (kind === 'pass') { f.set('customer_creation', 'always'); f.set('invoice_creation[enabled]', 'true'); f.set('invoice_creation[invoice_data][description]', 'Amova Trip Pass: 30 days of Amova Pro'); }
        else if (kind === 'business') { f.set('subscription_data[description]', 'Amova Business, yearly, up to 10 travellers'); f.set('subscription_data[metadata][plan]', 'business'); f.set('name_collection[business][enabled]', 'true'); f.set('billing_address_collection', 'required'); }
        else f.set('subscription_data[description]', 'Amova Pro, yearly');
        if (/^[^@\s]{1,64}@[^@\s]{1,190}$/.test(b.email || '')) f.set('customer_email', b.email);
        const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', body: f, headers: { Authorization: 'Bearer ' + sk(env), 'Content-Type': 'application/x-www-form-urlencoded' } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.url) return json(req, { enabled: true, error: j.error?.message || 'checkout failed' }, 502);
        return json(req, { enabled: true, url: j.url });
      }
      if (p === '/pay/portal' && req.method === 'POST') {   // the signed-in customer's own Stripe billing page: card, invoices, receipts, cancel
        if (overCap(req, 'checkout')) return tooMany(req, 'checkout');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (!sk(env)) return json(req, { enabled: false });   // no key yet: the app opens Stripe's sign-in-by-email page instead
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        let b = {}; try { b = await req.json(); } catch (x) {}
        const r = JSON.parse(await env.AMOVA.get('pro:' + uid) || 'null') || {}, pcus = r.customer || await env.AMOVA.get('cust:' + uid); if (!pcus) return json(req, { enabled: true, error: 'no purchases on this account' }, 404);
        const back = /^https:\/\/(www\.)?amovatravel\.com\/(staging\/)?$/.test(b.back || '') ? b.back : 'https://amovatravel.com/';
        const tcp = (await tcfg(env)).portal;
        const j = await stripe(env, 'POST', 'billing_portal/sessions', { customer: pcus, return_url: back, ...(tcp ? { configuration: tcp } : {}) });
        return j.url ? json(req, { enabled: true, url: j.url }) : json(req, { enabled: true, error: j.error || 'portal failed' }, 502);
      }
      if (p === '/pay/setup' || p === '/pay/methods') {   // saved cards: kept by Stripe on the customer (Amova never sees card numbers); Amova shows brand and last 4 only
        if (overCap(req, 'checkout')) return tooMany(req, 'checkout');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (!sk(env)) return json(req, { enabled: false });
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        const pr =JSON.parse(await env.AMOVA.get('pro:' + uid) || 'null') || {}; let cus = pr.customer || await env.AMOVA.get('cust:' + uid);
        if (p === '/pay/methods') {
          if (!cus) return json(req, { enabled: true, cards: [] });
          const j = await stripe(env, 'GET', `customers/${cus}/payment_methods?type=card&limit=10`);
          if (req.method === 'DELETE') {   // remove a saved card: only one that belongs to this account's Stripe customer
            const id = url.searchParams.get('id') || ''; if (!/^pm_\w{6,60}$/.test(id) || j.error || !(j.data || []).some(m => m.id === id)) return json(req, { error: 'card not found' }, 404);
            const d = await stripe(env, 'POST', `payment_methods/${id}/detach`, {}); return d.id ? json(req, { ok: true }) : json(req, { error: d.error || 'could not remove the card' }, 502);
          }
          if (j.error) return json(req, { enabled: true, cards: [], manage: true });   // the key may not read cards: the billing page shows them
          return json(req, { enabled: true, cards: (j.data || []).map(m => ({ id: m.id, brand: m.card?.brand || 'card', last4: m.card?.last4 || '', exp: m.card ? `${String(m.card.exp_month).padStart(2, '0')}/${String(m.card.exp_year).slice(-2)}` : '' })) });
        }
        if (req.method !== 'POST') return json(req, { error: 'not found' }, 404);
        let b = {}; try { b = await req.json(); } catch (x) {}
        const back = /^https:\/\/(www\.)?amovatravel\.com\/(staging\/)?$/.test(b.back || '') ? b.back : 'https://amovatravel.com/';
        if (!cus) { const u = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}; const c = await stripe(env, 'POST', 'customers', { email: u.email || '', name: u.name || '', 'metadata[amova_uid]': uid });
          if (!c.id) return json(req, { enabled: true, error: c.error || 'could not create the customer' }, 502); cus = c.id; await env.AMOVA.put('cust:' + uid, cus); await env.AMOVA.put('cus:' + cus, uid); }
        const j = await stripe(env, 'POST', 'checkout/sessions', { mode: 'setup', customer: cus, 'payment_method_types[0]': 'card', success_url: back + '?card=saved', cancel_url: back,
          'branding_settings[display_name]': 'Amova', 'branding_settings[background_color]': '#0c1633', 'branding_settings[button_color]': '#0b7d70', 'branding_settings[border_style]': 'rounded', 'metadata[app]': 'amova', 'metadata[purpose]': 'save-card' });
        return j.url ? json(req, { enabled: true, url: j.url }) : json(req, { enabled: true, error: j.error || 'could not open Stripe' }, 502);
      }
      if (p === '/pay/webhook' && req.method === 'POST') {   // Stripe tells Amova a payment went through; only Stripe-signed messages count
        const body = await req.text(); let ev;
        const secrets = [env.STRIPE_WHSEC, (await tcfg(env)).whsec].filter(Boolean);   // the worker secret, and the Amova Travel account's webhook secret kept in KV by /admin/stripe-travel-setup
        if (secrets.length) {   // with Stripe's signing secret: check the signature
          const sig = Object.fromEntries((req.headers.get('Stripe-Signature') || '').split(',').map(x => x.split('=')).filter(x => x.length === 2)), all = (req.headers.get('Stripe-Signature') || '').split(',').filter(x => x.startsWith('v1=')).map(x => x.slice(3));
          let good = false;
          for (const s of secrets) { const k = await crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
            const want = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(sig.t + '.' + body)))].map(b => b.toString(16).padStart(2, '0')).join(''); if (all.includes(want)) good = true; }
          if (!sig.t || Math.abs(Date.now() / 1000 - +sig.t) > 600 || !good) return json(req, { error: 'bad signature' }, 400);
          ev = JSON.parse(body);
        } else {   // without it: only Stripe's webhook servers, and only payments for Amova's own links and prices, count
          if (!(await stripeIps(env)).includes(req.headers.get('CF-Connecting-IP') || '')) return json(req, { error: 'not from Stripe' }, 403);
          try { ev = JSON.parse(body); } catch (x) { return json(req, { error: 'bad body' }, 400); }
          if (!ev.livemode || !ours(ev.data?.object || {}, ev.type, await tcfg(env))) return json(req, { ok: true, skipped: 'not a Amova payment' });
        }
        const o = ev.data?.object || {}, DAY = 864e5;
        const load = async uid => JSON.parse(await env.AMOVA.get('pro:' + uid) || 'null') || {}, keep = (uid, r) => env.AMOVA.put('pro:' + uid, JSON.stringify(r));
        if (await env.AMOVA.get('sev:' + ev.id)) return json(req, { ok: true, duplicate: true });   // Stripe can send an event twice
        const seen = () => ev.id ? env.AMOVA.put('sev:' + ev.id, '1', { expirationTtl: 7 * 86400 }) : null;
        if (ev.type === 'checkout.session.completed' && o.client_reference_id) {
          let uid = ''; try { uid = new TextDecoder().decode(unb64u(o.client_reference_id)); } catch (x) {} if (!/^(google|microsoft|apple|email):[\w.@-]{1,120}$/.test(uid)) return json(req, { ok: true, skipped: 'unknown account' });
          if (o.payment_status !== 'paid' && o.payment_status !== 'no_payment_required') return json(req, { ok: true, skipped: 'unpaid' });
          const r = await load(uid), base = Math.max(Date.now(), r.until || 0);
          const biz = (o.metadata || {}).plan === 'business' || BIZ_LINKS.includes(o.payment_link);   // the Business payment link, or Amova's own Business checkout
          if (o.mode === 'subscription') Object.assign(r, { plan: biz ? 'business' : 'year', until: Math.max(r.until || 0, Date.now() + 367 * DAY), sub: o.subscription || r.sub, canceled: false, refunded: false });
          else Object.assign(r, { plan: r.plan === 'year' && r.until > Date.now() ? 'year' : 'pass', until: base + 30 * DAY, refunded: false, pi: o.payment_intent || r.pi });
          if (o.customer) { r.customer = o.customer; await env.AMOVA.put('cus:' + o.customer, uid); }
          r.at = Date.now(); await keep(uid, r); await seen();
          let receipt = '';   // Stripe's hosted receipt or invoice, when Stripe's key is set
          if (sk(env)) { if (o.invoice) receipt = (await stripe(env, 'GET', 'invoices/' + o.invoice)).hosted_invoice_url || '';
            else if (o.payment_intent) { const pi = await stripe(env, 'GET', 'payment_intents/' + o.payment_intent + '?expand[]=latest_charge'); receipt = pi.latest_charge?.receipt_url || ''; } }
          await payMail(env, uid, 'welcome', { plan: o.mode === 'subscription' ? (biz ? 'business' : 'year') : 'pass', until: r.until, amount: o.amount_total, currency: o.currency, to: o.customer_details?.email, receipt });
          return json(req, { ok: true });
        }
        const uid = o.customer ? await env.AMOVA.get('cus:' + o.customer) : null;
        if (!uid) return json(req, { ok: true, skipped: o.customer ? 'unknown customer' : ev.type });
        const r = await load(uid), plan = r.plan === 'business' ? 'business' : r.plan === 'pass' ? 'pass' : 'year';
        if (ev.type === 'invoice.paid') {   // a yearly plan renewed (the first invoice comes with checkout.session.completed)
          const end = Math.max(0, ...(o.lines?.data || []).map(l => +l.period?.end || 0));
          if (end) Object.assign(r, { plan: r.plan === 'business' ? 'business' : 'year', until: Math.max(r.until || 0, end * 1000 + 2 * DAY), canceled: false, refunded: false });
          r.at = Date.now(); await keep(uid, r); await seen();
          if (o.billing_reason === 'subscription_cycle') await payMail(env, uid, 'renewed', { plan: r.plan, until: r.until, amount: o.amount_paid, currency: o.currency, to: o.customer_email, receipt: o.hosted_invoice_url });
          return json(req, { ok: true });
        }
        if (ev.type === 'invoice.payment_failed') { await seen(); if (o.billing_reason === 'subscription_cycle') await payMail(env, uid, 'failed', { plan, to: o.customer_email }); return json(req, { ok: true }); }
        if (ev.type === 'customer.subscription.updated') {   // cancel (or undo cancel) at the end of the paid year, from the billing page
          if (r.sub && o.id !== r.sub) return json(req, { ok: true, skipped: 'older subscription' });
          const was = !!r.canceled, now = !!(o.cancel_at_period_end || o.cancel_at);
          r.canceled = now; r.at = Date.now(); await keep(uid, r); await seen();
          if (now && !was && r.until > Date.now()) await payMail(env, uid, 'canceled', { plan, until: r.until });
          return json(req, { ok: true });
        }
        if (ev.type === 'customer.subscription.deleted') {   // the subscription ended: unpaid, or canceled and its year is over; a refund ends it at once
          if (r.sub && o.id !== r.sub) return json(req, { ok: true, skipped: 'older subscription' });
          r.canceled = true; if (r.refunded || o.status === 'unpaid' || o.cancellation_details?.reason === 'payment_failed') r.until = Math.min(r.until || 0, Date.now());
          r.at = Date.now(); await keep(uid, r); await seen();
          if (!r.refunded && r.until <= Date.now() + DAY) await payMail(env, uid, 'ended', { plan });
          return json(req, { ok: true });
        }
        if (ev.type === 'charge.refunded') {   // a refund from Stripe's dashboard: a full refund ends what it paid for; a partial refund is goodwill and keeps the plan
          const full = o.refunded || (o.amount_refunded >= o.amount), last = (o.refunds?.data || [])[0]?.amount ?? o.amount_refunded;
          let ended = false;
          if (full) {
            if (o.payment_intent && o.payment_intent === r.pi) { r.until = Math.max(Date.now(), (r.until || 0) - 30 * DAY); ended = r.until <= Date.now(); }   // a Trip Pass: take its 30 days back
            else if (r.sub) { ended = true; r.until = Date.now(); r.canceled = true; if (sk(env)) await stripe(env, 'DELETE', 'subscriptions/' + r.sub); }   // the yearly plan: stop it now
            if (ended) r.refunded = true;
          }
          r.at = Date.now(); await keep(uid, r); await seen();
          await payMail(env, uid, 'refunded', { plan, amount: last, currency: o.currency, to: o.billing_details?.email || o.receipt_email, ended, receipt: o.receipt_url });
          return json(req, { ok: true, ended });
        }
        return json(req, { ok: true, ignored: ev.type });
      }
      if (p.startsWith('/org')) {   // Amova Business: company profile, owners, travellers, invitations, bookings, business trips and cost reports
        if (overCap(req, 'org')) return tooMany(req, 'org');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        const me = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}, body = req.method === 'GET' ? {} : await req.json().catch(() => ({}));
        let org = await orgOf(env, uid); const save = o => env.AMOVA.put('org:' + o.id, JSON.stringify(o));
        const role = org ? roleOf(org, uid) : '', isAdmin = role === 'owner' || role === 'coowner', isMain = role === 'owner';
        const mine = JSON.parse(await env.AMOVA.get('pro:' + uid) || 'null') || {}, hasBiz = mine.plan === 'business' && mine.until > Date.now();
        const back = /^https:\/\/(www\.)?amovatravel\.com\/(staging\/)?$/.test(body.back || '') ? body.back : 'https://amovatravel.com/';
        if (p === '/org' && req.method === 'GET') {
          if (!org) return json(req, { org: null, canCreate: hasBiz });
          if (isMain && !org.ownerEmail && me.email) { org.ownerEmail = normEmail(me.email); org.ownerName = me.name || ''; await save(org); }
          const b = await bizPlan(env, org); return json(req, { org: orgOut(org, uid), role, active: b.active, until: b.until, canceled: b.canceled });
        }
        if (p === '/org' && req.method === 'POST') {   // create or update the company profile (owners)
          if (org && !isAdmin) return json(req, { error: 'only the owners can change the company profile' }, 403);
          if (!org && !hasBiz) return json(req, { error: 'Amova Business is needed first' }, 402);
          if (!org) { org = { id: b64u(crypto.getRandomValues(new Uint8Array(12))), owner: uid, payer: uid, ownerEmail: normEmail(me.email), ownerName: me.name || '', members: [], created: Date.now() }; await env.AMOVA.put('orgof:' + uid, org.id); }
          for (const k of ['name', 'address', 'country', 'taxId', 'costCentre', 'approver', 'currency']) if (k in body) org[k] = String(body[k] || '').slice(0, k === 'address' ? 300 : 120);
          await save(org); return json(req, { org: orgOut(org, uid), role: roleOf(org, uid) });
        }
        if (p === '/org/members' && req.method === 'POST') {   // add a traveller and invite them by email
          if (!isAdmin) return json(req, { error: 'only the owners can add travellers' }, 403);
          if (!(await bizPlan(env, org)).active) return json(req, { error: 'the Amova Business plan is not active' }, 402);
          if (overCap(req, 'invite')) return tooMany(req, 'invite');
          const email = normEmail(body.email), name = String(body.name || '').trim().slice(0, 80);
          if (!name || !okEmail(email)) return json(req, { error: 'a name and a valid work email are needed' }, 400);
          if (email === org.ownerEmail) return json(req, { error: 'that is the owner’s email' }, 409);
          let m = org.members.find(x => x.email === email);
          if (!m) { if (org.members.length >= SEATS) return json(req, { error: `Amova Business covers up to ${SEATS} travellers` }, 409); m = { email, name, status: 'invited', role: 'traveller' }; org.members.push(m); }
          if (m.status === 'active') return json(req, { error: 'already on the team' }, 409);
          m.name = name; m.invitedAt = Date.now(); if (m.token) await env.AMOVA.delete('inv:' + m.token); m.token = b64u(crypto.getRandomValues(new Uint8Array(18)));
          await env.AMOVA.put('inv:' + m.token, JSON.stringify({ org: org.id, email }), { expirationTtl: 30 * 86400 }); await save(org);
          const link = back + '?join=' + m.token, co = org.name || 'your company';
          const emailed = await sendMail(env, email, M.bizInvite({ name: m.name, by: me.name, co, email, link }));
          return json(req, { ok: true, link, emailed, org: orgOut(org, uid) });
        }
        if (p === '/org/members' && req.method === 'DELETE') {   // owners remove anyone but the main owner; a person can always leave
          const email = normEmail(body.email), self = email === normEmail(me.email);
          if (!isAdmin && !(org && self)) return json(req, { error: 'not allowed' }, 403);
          const m = org.members.find(x => x.email === email); if (!m) return json(req, { error: 'not on the team' }, 404);
          if (m.role === 'coowner' && !isMain && !self) return json(req, { error: 'only the main owner can remove a co-owner' }, 403);
          org.members = org.members.filter(x => x !== m); if (m.token) await env.AMOVA.delete('inv:' + m.token); if (m.uid) await env.AMOVA.delete('orgof:' + m.uid);
          await save(org); return json(req, { ok: true, org: self ? null : orgOut(org, uid) });
        }
        if (p === '/org/coowner' && req.method === 'POST') {   // the main owner makes a joined traveller a co-owner, or back to a traveller
          if (!isMain) return json(req, { error: 'only the main owner can change co-owners' }, 403);
          const m = org.members.find(x => x.email === normEmail(body.email)); if (!m || m.status !== 'active') return json(req, { error: 'they need to join the team first' }, 409);
          m.role = body.coowner === false ? 'traveller' : 'coowner'; await save(org);
          if (m.role === 'coowner') await sendMail(env, m.email, M.bizCoowner({ name: m.name, by: me.name, co: org.name || 'your company', link: back }));
          return json(req, { ok: true, org: orgOut(org, uid) });
        }
        if (p === '/org/transfer' && req.method === 'POST') {   // the main owner hands the account to a co-owner and stays on as a co-owner
          if (!isMain) return json(req, { error: 'only the main owner can hand over the account' }, 403);
          const m = org.members.find(x => x.email === normEmail(body.email) && x.role === 'coowner' && x.status === 'active'); if (!m) return json(req, { error: 'make them a co-owner first' }, 409);
          org.members = org.members.filter(x => x !== m);
          org.members.push({ email: org.ownerEmail || normEmail(me.email), name: org.ownerName || me.name || 'Former owner', status: 'active', role: 'coowner', uid, joinedAt: org.created || Date.now() });
          Object.assign(org, { owner: m.uid, ownerEmail: m.email, ownerName: m.name }); await save(org);
          await sendMail(env, m.email, M.bizOwner({ name: m.name, by: me.name, co: org.name || 'your company', link: back }));
          return json(req, { ok: true, org: orgOut(org, uid), role: 'coowner' });
        }
        if (p === '/org/join' && req.method === 'POST') {   // a traveller accepts the invitation with the work email it was sent to
          const inv = JSON.parse(await env.AMOVA.get('inv:' + String(body.token || '').slice(0, 60)) || 'null'); if (!inv) return json(req, { error: 'this invitation has expired or was withdrawn; ask your company for a new one' }, 404);
          const o = JSON.parse(await env.AMOVA.get('org:' + inv.org) || 'null'); if (!o) return json(req, { error: 'this company account no longer exists' }, 404);
          if (normEmail(me.email) !== inv.email) return json(req, { error: `this invitation is for ${inv.email}; sign in with that work account`, email: inv.email }, 403);
          if (org && org.id !== o.id) return json(req, { error: 'you are already on another company account; leave it first' }, 409);
          const m = o.members.find(x => x.email === inv.email); if (!m) return json(req, { error: 'this invitation was withdrawn' }, 404);
          Object.assign(m, { status: 'active', uid, joinedAt: Date.now(), name: m.name || me.name }); delete m.token;
          await env.AMOVA.delete('inv:' + body.token); await env.AMOVA.put('orgof:' + uid, o.id); await save(o);
          await sendMail(env, adminEmails(o), M.bizJoined({ name: m.name, email: m.email, co: o.name || 'your company', link: back }));
          return json(req, { ok: true, org: orgOut(o, uid), role: 'member' });
        }
        if (!org) return json(req, { error: 'not on a company account' }, 404);
        if (p === '/org/trips' && req.method === 'GET') {   // the team's business trips (owners only): only each person's Business section
          if (!isAdmin) return json(req, { error: 'only the owners can see team trips' }, 403);
          const people = [{ uid: org.owner, name: org.ownerName || 'Owner', email: org.ownerEmail || '' }, ...org.members.filter(m => m.status === 'active').map(m => ({ uid: m.uid, name: m.name, email: m.email }))];
          const out = [];
          for (const x of people) { const bt = JSON.parse(await env.AMOVA.get('btrip:' + x.uid) || 'null')?.trip, lt = bt ? null : JSON.parse(await env.AMOVA.get('trip:' + x.uid) || 'null')?.trip, t = bt || (lt && lt.business ? lt : null);
            if (!t || !(t.cities || []).length) continue;
            out.push({ name: x.name, email: x.email, cities: t.cities.map(c => ({ name: c.name, nights: c.nights })), start: t.settings?.startDate || '', purpose: String(t.purpose || '').slice(0, 200) }); }
          return json(req, { trips: out });
        }
        const BK = 'obook:' + org.id, books = JSON.parse(await env.AMOVA.get(BK) || '[]'), myEmail = normEmail(me.email);
        if (p === '/org/bookings' && req.method === 'GET') return json(req, { bookings: isAdmin ? books : books.filter(b => b.email === myEmail) });
        if (p === '/org/bookings' && req.method === 'POST') {   // an owner records a flight, stay or car booked for a traveller; the plan itself stays the traveller's
          if (!isAdmin) return json(req, { error: 'only the owners can book for travellers' }, 403);
          const email = normEmail(body.email), who = email === org.ownerEmail ? { name: org.ownerName, email } : org.members.find(m => m.email === email); if (!who) return json(req, { error: 'choose a traveller on the team' }, 400);
          const kind = ['flight', 'hotel', 'car', 'train', 'other'].includes(body.kind) ? body.kind : 'other', S2 = v => String(v || '').slice(0, 160);
          const b = { id: b64u(crypto.getRandomValues(new Uint8Array(9))), email, name: who.name, kind, title: S2(body.title), city: S2(body.city), from: S2(body.from), to: S2(body.to), start: S2(body.start).slice(0, 16), end: S2(body.end).slice(0, 16), ref: S2(body.ref), provider: S2(body.provider), address: S2(body.address), cost: Math.round((+body.cost || 0) * 100) / 100, cur: String(body.cur || 'USD').slice(0, 3).toUpperCase(), notes: String(body.notes || '').slice(0, 400), by: me.name || '', at: Date.now(), added: false };
          if (!b.title) return json(req, { error: 'add what was booked' }, 400);
          books.unshift(b); await env.AMOVA.put(BK, JSON.stringify(books.slice(0, 1000)));
          const what = { flight: 'a flight', hotel: 'a stay', car: 'a rental car', train: 'a train', other: 'travel' }[kind];
          await sendMail(env, email, M.bizBooked({ name: who.name, co: org.name || 'Your company', what, title: b.title, start: b.start, end: b.end, ref: b.ref, provider: b.provider, link: back }));
          return json(req, { ok: true, booking: b });
        }
        const bm = p.match(/^\/org\/bookings\/([\w-]{6,20})$/);
        if (bm && (req.method === 'PUT' || req.method === 'DELETE')) { const b = books.find(x => x.id === bm[1]); if (!b) return json(req, { error: 'booking not found' }, 404);
          if (req.method === 'DELETE') { if (!isAdmin) return json(req, { error: 'not allowed' }, 403); await env.AMOVA.put(BK, JSON.stringify(books.filter(x => x !== b))); return json(req, { ok: true }); }
          if (b.email !== myEmail && !isAdmin) return json(req, { error: 'not allowed' }, 403); b.added = !!body.added; await env.AMOVA.put(BK, JSON.stringify(books)); return json(req, { ok: true, booking: b }); }
        if (p === '/org/receipts' && req.method === 'POST') {   // a receipt photo or PDF for a cost report (up to about 1.5 MB)
          const d = String(body.data || ''); if (!/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 2100000) return json(req, { error: 'a receipt must be a photo or PDF under 1.5 MB' }, 400);
          const id = b64u(crypto.getRandomValues(new Uint8Array(12))); await env.AMOVA.put('rcpt:' + id, JSON.stringify({ org: org.id, uid, data: d, name: String(body.name || 'receipt').slice(0, 80), at: Date.now() })); return json(req, { ok: true, id });
        }
        const rcm = p.match(/^\/org\/receipts\/([\w-]{10,24})$/);
        if (rcm && req.method === 'GET') { const r = JSON.parse(await env.AMOVA.get('rcpt:' + rcm[1]) || 'null'); if (!r || r.org !== org.id || (!isAdmin && r.uid !== uid)) return json(req, { error: 'not found' }, 404); return json(req, { data: r.data, name: r.name }); }
        const RK = 'orep:' + org.id, reps = JSON.parse(await env.AMOVA.get(RK) || '[]');
        if (p === '/org/reports' && req.method === 'GET') return json(req, { reports: isAdmin ? reps : reps.filter(r => r.uid === uid) });
        if (p === '/org/reports' && req.method === 'POST') {   // a traveller submits a trip cost report to the company
          const items = (Array.isArray(body.items) ? body.items : []).slice(0, 200).map(i => ({ date: String(i.date || '').slice(0, 10), cat: String(i.cat || 'Other').slice(0, 30), desc: String(i.desc || '').slice(0, 160), amount: Math.round((+i.amount || 0) * 100) / 100, cur: String(i.cur || 'USD').slice(0, 3).toUpperCase(), card: String(i.card || '').slice(0, 40), tax: Math.round((+i.tax || 0) * 100) / 100, receipt: /^[\w-]{10,24}$/.test(i.receipt || '') ? i.receipt : '' })).filter(i => i.amount > 0);
          if (!items.length) return json(req, { error: 'add at least one expense' }, 400);
          const r = { id: b64u(crypto.getRandomValues(new Uint8Array(9))), uid, name: me.name || '', email: me.email || '', title: String(body.title || 'Business trip').slice(0, 120), purpose: String(body.purpose || '').slice(0, 300), from: String(body.from || '').slice(0, 10), to: String(body.to || '').slice(0, 10), cities: String(body.cities || '').slice(0, 200), currency: String(body.currency || items[0].cur).slice(0, 3).toUpperCase(), items, status: 'submitted', submitted: Date.now(), note: '' };
          r.total = Math.round(items.filter(i => i.cur === r.currency).reduce((a, i) => a + i.amount, 0) * 100) / 100;
          reps.unshift(r); await env.AMOVA.put(RK, JSON.stringify(reps.slice(0, 500)));
          const to = [...new Set([org.approver, ...adminEmails(org)].map(normEmail).filter(okEmail))];
          await sendMail(env, to, M.reportSubmitted({ name: r.name, co: org.name || 'your company', title: r.title, from: r.from, to: r.to, count: items.length, total: r.total, currency: r.currency, purpose: r.purpose, link: back }));
          return json(req, { ok: true, report: r });
        }
        const rm = p.match(/^\/org\/reports\/([\w-]{6,20})$/);
        if (rm && req.method === 'PUT') {   // an owner approves, marks paid or returns a report
          if (!isAdmin) return json(req, { error: 'only the owners can review reports' }, 403);
          const r = reps.find(x => x.id === rm[1]); if (!r) return json(req, { error: 'report not found' }, 404);
          if (!['approved', 'paid', 'returned'].includes(body.status)) return json(req, { error: 'unknown status' }, 400);
          r.status = body.status; r.note = String(body.note || '').slice(0, 300); r.reviewed = Date.now(); r.reviewer = me.name || ''; await env.AMOVA.put(RK, JSON.stringify(reps));
          await sendMail(env, r.email, M.reportReviewed({ name: r.name, co: org.name || 'your company', title: r.title, status: r.status, total: r.total, currency: r.currency, note: r.note, by: me.name, link: back }));
          return json(req, { ok: true, report: r });
        }
        return json(req, { error: 'not found' }, 404);
      }
      if (p === '/me/dates') {   // special dates for trip ideas: month-day only, with the occasion and who (no names, no years)
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        if (req.method === 'GET') return json(req, JSON.parse(await env.AMOVA.get('dates:' + uid) || 'null') || { on: false, dates: [] });
        if (req.method !== 'PUT' || !okOrigin(req)) return json(req, { error: 'not found' }, 404);
        let b = {}; try { b = await req.json(); } catch (x) {}
        const dates = (Array.isArray(b.dates) ? b.dates : []).slice(0, 20).map(x => ({ k: String(x.k || '').slice(0, 24).replace(/[^\w-]/g, ''), occ: ['anniversary', 'birthday', 'mybirthday', 'petday', 'graduation', 'milestone', 'other'].includes(x.occ) ? x.occ : 'other', what: String(x.what || '').replace(/[^a-z]/g, '').slice(0, 16), who: ['me', 'partner', 'child', 'pet', 'adult', 'elder'].includes(x.who) ? x.who : 'adult', md: /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x.md || '') ? x.md : '' })).filter(x => x.k && x.md);
        const was = JSON.parse(await env.AMOVA.get('dates:' + uid) || 'null') || { on: false, dates: [] };
        if (was.on === !!b.on && JSON.stringify(was.dates) === JSON.stringify(dates)) return json(req, { ok: true, count: dates.length, same: true });   // unchanged: no write (free plan: 1,000 a day)
        await env.AMOVA.put('dates:' + uid, JSON.stringify({ on: !!b.on, dates, updated: Date.now() })); return json(req, { ok: true, count: dates.length });
      }
      if (p === '/fam/invite') {   // a traveller invites a fellow adult traveller by email to add their own preferences (the address is used once, not kept)
        if (overCap(req, 'invite')) return tooMany(req, 'invite');
        const t = url.searchParams.get('t') || '';
        if (t) {   // the invited person's side: no account needed, the token is the key
          if (!/^[\w-]{12,40}$/.test(t)) return json(req, { error: 'This link is not valid.' }, 404);
          const inv = JSON.parse(await env.AMOVA.get('inv:' + t) || 'null'); if (!inv) return json(req, { error: 'This link has expired. Ask for a new one.' }, 404);
          if (req.method === 'GET') return json(req, { by: inv.by, role: inv.role, done: !!inv.done });
          if (req.method !== 'POST') return json(req, { error: 'not found' }, 404);
          if (inv.done) return json(req, { error: 'These answers were already sent. Thank you!' }, 409);
          let a = {}; try { a = await req.json(); } catch (x) {}
          const L = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).map(x => String(x).slice(0, 24).replace(/[^\w-]/g, '')).filter(Boolean);
          const ans = { age: ['teen', 'adult', 'senior'].includes(a.age) ? a.age : '', int: L(a.int, 16), foods: L(a.foods, 16), needs: L(a.needs, 8), walk: ['easy', 'moderate', 'strong'].includes(a.walk) ? a.walk : '', pace: ['relaxed', 'balanced', 'packed'].includes(a.pace) ? a.pace : '', chrono: ['early', 'either', 'late'].includes(a.chrono) ? a.chrono : '', md: /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(a.md || '') ? a.md : '', note: String(a.note || '').slice(0, 300) };
          const list = JSON.parse(await env.AMOVA.get('invans:' + inv.uid) || '[]').filter(x => x.mid !== inv.mid); list.push({ mid: inv.mid, ans, at: Date.now() });
          await env.AMOVA.put('invans:' + inv.uid, JSON.stringify(list.slice(-20))); await env.AMOVA.put('inv:' + t, JSON.stringify({ ...inv, done: Date.now() }), { expirationTtl: 7 * 86400 });
          return json(req, { ok: true });
        }
        if (req.method !== 'POST' || !okOrigin(req)) return json(req, { error: 'not found' }, 404);
        const uid = await session(req, env); if (!uid) return json(req, { error: 'Sign in to invite a fellow traveler.' }, 401);
        let b = {}; try { b = await req.json(); } catch (x) {}
        const to = String(b.email || '').trim().slice(0, 200), mid = String(b.mid || '').replace(/[^\w-]/g, '').slice(0, 24); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || !mid) return json(req, { error: 'Check the email address.' }, 400);
        const me = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}, tok = b64u(crypto.getRandomValues(new Uint8Array(18)));
        await env.AMOVA.put('inv:' + tok, JSON.stringify({ uid, mid, role: ['partner', 'adult', 'elder'].includes(b.role) ? b.role : 'adult', by: String(me.name || '').split(/\s+/)[0] || 'A friend', at: Date.now() }), { expirationTtl: 30 * 86400 });
        const ok = await sendMail(env, to, M.travelerInvite({ by: me.name || 'A friend', link: 'https://amovatravel.com/invite.html?t=' + tok }), 'invite:' + tok);
        return ok ? json(req, { ok: true }) : json(req, { error: 'Could not send the email right now.' }, 502);
      }
      if (p === '/me/invites') {   // answers from invited travellers, collected by the app and then cleared
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        if (req.method === 'GET') return json(req, { answers: JSON.parse(await env.AMOVA.get('invans:' + uid) || '[]') });
        if (req.method === 'DELETE') { await env.AMOVA.delete('invans:' + uid); return json(req, { ok: true }); }
        return json(req, { error: 'not found' }, 404);
      }
      if (p === '/me/invite' && req.method === 'GET') {   // the signed-in account's invitation link and wallet (shown on staging only; credit waits for WALLET_ON)
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        const [code, w, all] = await Promise.all([myRefCode(env, uid), walOf(env, uid), env.AMOVA.get('walall')]);
        return json(req, { code, link: REF_LINK + code, invited: w.invited, rewarded: w.rewarded, cents: w.cents, each: REF_CENTS, max: 0, paused: false, cashout: false, on: WALLET_ON, ...(imOn(env) ? { mail: true, from: fullName((JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {}).name) } : {}) });   // max 0: no cap; mail: Share can send the link by email, from: the name the email will carry ('' = the app asks for it)
      }
      if (p === '/invite-mail/stop' && (req.method === 'GET' || req.method === 'POST')) return overCap(req, 'invmail-stop') ? tooMany(req, 'invmail-stop') : await stopInvites(req, env, url, { hash: imHash(env) });   // the stop link in every emailed invitation
      if (p === '/trip-mail/stop' && (req.method === 'GET' || req.method === 'POST')) return overCap(req, 'tripmail-stop') ? tooMany(req, 'tripmail-stop') : await tripMailStop(req, env, url, { hash: imHash(env) });   // the stop links in every trip email
      if (p === '/me/trip-mail' && (req.method === 'GET' || req.method === 'PUT')) {   // Settings > Trips: which trips get emails (triprun.js)
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401); if (overCap(req, 'trip-mail')) return tooMany(req, 'trip-mail');
        const out = await tripMailApi(req, env, uid); return json(req, out.body, out.status);
      }
      if (p === '/me/invite/email' && req.method === 'POST') {   // Share > Send: one emailed invitation with the person's own note and link (rules and limits: invitemail.js)
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        if (overCap(req, 'invmail-try')) return tooMany(req, 'invmail-try');
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        const t = await req.text(); if (t.length > 6000) return json(req, { error: 'long', why: 'long' }, 413);
        let b = {}; try { b = JSON.parse(t) || {}; } catch (x) {}
        const me = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null');
        const out = await sendInvite(env, uid, me, b, { sendMail, hash: imHash(env), origin: url.origin, refLink: async () => REF_LINK + await myRefCode(env, uid) });
        const e = 'invmail:' + (out.body.ok ? 'sent' : out.body.why); EV[e] = (EV[e] || 0) + 1; return json(req, out.body, out.status);
      }
      if (p === '/me/ref' && req.method === 'POST') {   // a new account tells which invitation link brought it (the app sends it once, right after sign-in); recorded once, never credited here
        if (overCap(req, 'ref')) return tooMany(req, 'ref');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        await userRepair(env, uid, later);   // the app sends this right after sign-in: write an account record a busy day couldn't write
        const b = await req.json().catch(() => ({})), code = String(b.code || '').toLowerCase();
        if (!/^[0-9a-f]{8}([0-9a-f]{4})?$/.test(code)) return json(req, { ok: false, why: 'bad code' });
        const by = await env.AMOVA.get('refcode:' + code); if (!by) return json(req, { ok: false, why: 'unknown' });
        if (by === uid) return json(req, { ok: false, why: 'self' });
        const wait = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') ? null : await userWaiting(uid);   // still waiting: a new account all the same
        const had = JSON.parse(await env.AMOVA.get('ref:' + uid) || 'null') || wait?.ref; if (had) return json(req, had.by === by ? { ok: true, already: true } : { ok: false, why: 'already' });
        const u = wait || JSON.parse(await env.AMOVA.get('user:' + uid) || 'null'), t = JSON.parse(await env.AMOVA.get('trip:' + uid) || 'null');
        // only a new account counts: first sign-in within REF_NEW_MS, and no trip kept on the account from before it (older accounts got `since` on a later sign-in)
        if (!u || !(Date.now() - (u.since || 0) <= REF_NEW_MS) || (t?.saved && t.saved < (u.since || 0) - 60000)) return json(req, { ok: false, why: 'not new' });
        const back = JSON.parse(await env.AMOVA.get('ref:' + by) || 'null'); if (back && back.by === uid) return json(req, { ok: false, why: 'loop' });
        if (wait) { await userLater({ ...wait, ref: { by, at: Date.now() } }); return json(req, { ok: true, waiting: true }); }   // kept with the waiting record; recorded and credited when it is written (refApply)
        await env.AMOVA.put('ref:' + uid, JSON.stringify({ by, at: Date.now() }));
        const w = await walOf(env, by); w.invited++; await env.AMOVA.put('wal:' + by, JSON.stringify(w));
        await refSaved(env, uid);   // signed up from the link: the person who invited them gets the credit now (once; refdone guards repeats)
        return json(req, { ok: true });
      }
      if (p === '/me/start') {   // the first trip in four steps and its reward: GET says which steps the account has done, POST asks for the reward (start.js decides)
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        if (req.method === 'GET') return json(req, await startState(env, uid, sha));
        if (req.method === 'POST') { if (overCap(req, 'start')) return tooMany(req, 'start'); if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
          const r = await startFinish(env, uid, sha); if (r.now) EV['start:done'] = (EV['start:done'] || 0) + 1; return json(req, r); }
        return json(req, { error: 'not found' }, 404);
      }
      if (p === '/me/pro') {
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        await userRepair(env, uid, later);   // an account record a busy day couldn't write at sign-in
        const who = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {};   // Amova's own accounts get Pro (testing, demos, app review)
        if (await compPro(env, uid)) return json(req, { pro: true, plan: 'yearly', until: Date.now() + 365 * 864e5, canceled: false, comp: true });
        const r = JSON.parse(await env.AMOVA.get('pro:' + uid) || 'null'); if (r && r.until > Date.now()) return json(req, { pro: true, plan: r.plan, until: r.until, canceled: !!r.canceled });
        const og = await orgOf(env, uid); if (og) { const b = await bizPlan(env, og); if (b.active) return json(req, { pro: true, plan: og.owner === uid && (og.payer || og.owner) === uid ? 'business' : 'team', until: b.until, org: og.name || 'your company' }); }
        return json(req, r ? { pro: false, plan: r.plan, until: r.until, canceled: !!r.canceled } : { pro: false });
      }
      if (p === '/me' && req.method === 'DELETE') {
        const uid = await session(req, env); if (!uid) return json(req, { error: 'not signed in' }, 401);
        await userForget(uid);   // an account record still waiting to be written (a busy day's sign-in) is never written now
        const og = await orgOf(env, uid); if (og && og.owner !== uid) { og.members = og.members.filter(m => m.uid !== uid); await env.AMOVA.put('org:' + og.id, JSON.stringify(og)); }
        const gone = JSON.parse(await env.AMOVA.get('user:' + uid) || 'null') || {};
        if (env.FB) await forgetFeedback({ FB: env.FB, AMOVA: raw }, uid, gone.email);   // before the account record: if it fails, the account is still there and the person can try again
        await Promise.all(['trip:', 'trip-prev:', 'btrip:', 'btrip-prev:', 'user:', 'orgof:', 'ogr:', 'mem:', 'trips:', 'btrips:', 'cust:', 'dates:', 'invans:', 'wal:'].map(k => env.AMOVA.delete(k + uid)));   // ogr: apps connected through the connector lose access   // Pro purchase records (pro:, cus:) are kept for refunds and tax records
        later(forgetTripMail({ AMOVA: raw }, uid));   // trip emails stop and their notes go too
        await startForget(env, uid, gone.email, sha);   // the first-trip reward goes with the account
        if (gone.email) { const ak = await acctKey(gone.email); if (ak && await env.AMOVA.get(ak) === uid) await env.AMOVA.delete(ak); }   // the address no longer leads to this account
        if (gone.email) later(sendMail(env, gone.email, M.accountDeleted({ name: gone.name })));
        return json(req, { ok: true, deleted: true });
      }
      if (p === '/cache/overpass' && req.method === 'POST') {
        if (overCap(req, 'overpass')) return tooMany(req, 'overpass');
        if (!okOrigin(req)) return json(req, { error: 'not allowed' }, 403);
        const q = await req.text(); if (q.length > 20000 || !/^\s*\[out:json\]/.test(q)) return json(req, { error: 'bad query' }, 400);
        // kept 14 days in the edge cache (no KV write per look-up: the free plan has 1,000 a day); KV still serves answers it kept before 31 Dec 2026
        const qh = await sha(q), key = 'op:' + qh, ek = 'op/' + qh, near = await edgeGet(ek), hit = near || await env.AMOVA.get(key);
        if (hit) { if (!near) later(edgePut(ek, hit, 60 * 60 * 24 * 14, 'application/json')); return new Response(hit, { headers: { 'Content-Type': 'application/json', 'X-Cache': 'hit', ...cors(req) } }); }
        const body = 'data=' + encodeURIComponent(q);
        // Look up and store in the background too, so a slow Overpass answer is still cached when the app has stopped waiting: its "Try again" is then instant
        // every mirror gets 45 s; once one answers, the others are stopped so they don't use up the Worker's time
        const stops = OVERPASS.map(() => new AbortController()), stopAll = () => stops.forEach(a => { try { a.abort(); } catch (e) {} }), tm = setTimeout(stopAll, 45000);
        const job = Promise.any(OVERPASS.map((u, i) => fetch(u, { method: 'POST', body, signal: stops[i].signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Amova/1.0 (+https://amovatravel.com/)', Accept: 'application/json' } }).then(async r => { const t = await r.text(); return r.ok && t.trimStart().startsWith('{') ? t : Promise.reject(r.status); })))
          .then(async r => { clearTimeout(tm); stopAll(); if (r.length < 1000000) await edgePut(ek, r, 60 * 60 * 24 * 14, 'application/json'); return r; });
        later(job); let r; try { r = await job; } catch (e) { clearTimeout(tm); return json(req, { error: 'map data is busy, try again' }, 504); }   // every mirror failed or stalled: say so, rather than a server error
        return new Response(r, { headers: { 'Content-Type': 'application/json', 'X-Cache': 'miss', ...cors(req) } });
      }
      return json(req, { error: 'not found' }, 404);
    } catch (e) { return json(req, { error: 'server error' }, 500); }
    finally { later(flushUse({ AMOVA: raw, noEdge })); }   // after the request, so its own counts are kept even when it is the copy's last
  }
};
