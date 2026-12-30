// First trip: four short steps for a new account, and the reward for finishing them (owner, Dec 29 2026: "Generate an onboarding process that is
// user completes it, the user will get enough credit in its wallet for 2 more months of free membership").
// The server alone decides. It looks at what the account has already saved, never at what the page claims:
//   you     how the person travels: the pace or the interests in their travel memory (mem:)
//   city    a trip of their own with a city (trips: or trip:; the sample trip doesn't count)
//   places  three places they chose themselves in one trip (not Amova's own suggestions, not hotels)
//   ask     they asked Amova something (aitrips:, or the mark their own AI key leaves in the travel memory), or connected Amova to Claude or ChatGPT (ogr:)
// The credit is months of Amova Pro, not dollars, so it is worth the same whatever the price is later and can never be cashed out.
// onb:<uid>        { v, at, months, left, kind, proof }: written once, never added to, so a repeated or simultaneous request can't pay twice
// onbem:<hash>     one reward per email address (across Google and Microsoft) and per sign-in; only one-way codes are kept, never the address
// Nothing here expires and nothing here turns Pro on. Later, when plans open: checkout takes `left` months from onb:, sets it to 0 with usedAt,
// and moves pro:<uid>.until to max(now, pro.until, user.freeUntil) + those months, with no card and nothing that renews by itself.
export const START_ON = true;   // the switch: false stops new rewards and hides the steps in the app; rewards already given stay
export const START_MONTHS = 2, START_PLACES = 3;
export const START_FROM = Date.UTC(2026, 11, 30);   // accounts made since then are new: they are guided from the first screen. Older ones see the steps only while they have no trip, or when they open them
const J = (t, d) => { try { return JSON.parse(t) ?? d; } catch (e) { return d; } };
// the same mailbox written differently is one address: capitals, +tags, and dots in Gmail
export function mailKey(e) { let [n, d] = String(e || '').trim().toLowerCase().split('@'); if (!n || !d) return ''; n = n.split('+')[0]; if (d === 'googlemail.com') d = 'gmail.com'; if (d === 'gmail.com') n = n.replace(/\./g, ''); return n + '@' + d; }
const month = back => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 7); };
export const ownPicks = t => new Set((Array.isArray(t?.places) ? t.places : []).filter(p => p && !p.auto && p.type !== 'base' && p.name && Number.isFinite(+p.lat) && Number.isFinite(+p.lng)).map(p => String(p.name).trim().toLowerCase())).size;   // three different places, not one three times

// one mark for the address and one for the sign-in itself, so neither a second account nor a deleted and reopened one is paid again
async function marksOf(env, uid, email, sha) { const em = mailKey(email), me = await sha('u:' + uid), keys = [em && 'onbem:' + await sha('onb:' + em), 'onbem:' + await sha('onbu:' + uid)].filter(Boolean);
  return { me, keys, em: em ? keys[0] : '', had: (await Promise.all(keys.map(k => env.AMOVA.get(k)))).some(x => x && x !== me) }; }
export async function startState(env, uid, sha) {
  const kv = env.AMOVA, got = J(await kv.get('onb:' + uid), null);
  if (got) return { on: START_ON, done: true, at: got.at, given: got.months, months: got.left, steps: { you: true, city: true, places: true, ask: true } };
  const [mem, lib, one, a0, a1, apps, user] = await Promise.all(['mem:' + uid, 'trips:' + uid, 'trip:' + uid, 'aitrips:' + uid + ':' + month(0), 'aitrips:' + uid + ':' + month(1), 'ogr:' + uid, 'user:' + uid].map(k => kv.get(k)));
  const sig = J(mem, {})?.memory?.sig || {}, own = J(lib, {})?.trips, trips = [...(Array.isArray(own) ? own : []).map(x => x?.trip), J(one, {})?.trip].filter(t => t && Array.isArray(t.cities) && t.cities.length && !t.sample);
  const who = J(user, {}); if ((await marksOf(env, uid, who.email, sha)).had) return { on: false, done: false, months: 0, why: 'already', steps: {} };   // this person already had it: the steps aren't offered, so nothing is promised twice
  const n = Math.max(0, ...trips.map(ownPicks)), asked = J(a0, []).length > 0 || J(a1, []).length > 0 || !!sig.asked, app = J(apps, []).length > 0;
  return { on: START_ON, done: false, months: 0, given: START_MONTHS, places: n, fresh: (+who.since || 0) >= START_FROM,
    steps: { you: !!(sig.start || Object.keys(sig.pace || {}).length || Object.keys(sig.int || {}).length), city: trips.length > 0, places: n >= START_PLACES, ask: asked || app }, via: app && !asked ? 'app' : 'amova' };
}
// finish: checks everything again, then writes the reward once
export async function startFinish(env, uid, sha) {
  const st = await startState(env, uid, sha); if (st.done || !st.on) return st;
  if (!Object.values(st.steps).every(Boolean)) return { ...st, why: 'not finished' };
  const user = J(await env.AMOVA.get('user:' + uid), null); if (!user) return { ...st, why: 'no account' };
  const { me, keys, em, had } = await marksOf(env, uid, user.email, sha); if (had) return { ...st, on: false, why: 'already' };
  for (const k of keys) await env.AMOVA.put(k, me);
  if (em && await env.AMOVA.get(em) !== me) return { ...st, on: false, why: 'already' };   // two accounts with one address at the same moment: the mark says which one it is
  const at = Date.now();
  await env.AMOVA.put('onb:' + uid, JSON.stringify({ v: 1, at, months: START_MONTHS, left: START_MONTHS, kind: 'first-trip', proof: { places: st.places, ask: st.via } }));
  return { on: true, done: true, fresh: st.fresh, now: true, at, given: START_MONTHS, months: START_MONTHS, steps: st.steps };
}
// a deleted account takes its reward with it; the one-way code stays, so deleting and signing up again doesn't pay a second time
export async function startForget(env, uid, email, sha) {
  if (!await env.AMOVA.get('onb:' + uid)) return; await env.AMOVA.delete('onb:' + uid);
  const em = mailKey(email); for (const k of [em && 'onb:' + em, 'onbu:' + uid]) if (k) await env.AMOVA.put('onbem:' + await sha(k), 'gone');
}
