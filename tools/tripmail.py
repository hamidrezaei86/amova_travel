"""Trip emails, Dec 30 2026 (off everywhere until the owner says yes: server/triprun.js TRIP_MAIL_LIVE).

Owner's words: "the platform should send messages and nice and interesting visuals when user arrives to the 1st destination, 2nd destination etc.
and also going back to home." and, on the samples, "Build them".

- A trip gets emails only after "Yes, I'm going". Asked once per trip, for the nearest coming one: under it in Settings > Trips, and at the end of the day on the Plan screen.
- Settings > Trips also has the main switch, and a small on/off button on every answered trip.
- While the server says it is off (GET /me/trip-mail has no `mail`), signed out, in the Business section and inside Claude or ChatGPT, none of this shows.
- The "See today's plan" button in the emails opens /?trip=<id>: that trip, on this device or from the account.
- No borders, fills only; light, dark and glass; phone and desktop; all languages, right to left too."""
import json

I18N = {
 "Trip emails": ["E-mails de voyage", "Correos de viaje", "ایمیل‌های سفر", "رسائل الرحلة"],
 "A note and a stamp when you reach each stop, and one when you're back home. You choose for each trip.": ["Un mot et un timbre à chaque étape, et un dernier au retour. Vous choisissez pour chaque voyage.", "Una nota y un sello al llegar a cada parada, y otra al volver a casa. Tú eliges en cada viaje.", "یک یادداشت و یک تمبر در هر مقصد، و یکی وقتی به خانه برگشتید. برای هر سفر خودتان انتخاب می‌کنید.", "رسالة وطابع عند وصولك إلى كل محطة، ورسالة عند عودتك إلى البيت. تختار لكل رحلة على حدة."],
 "Are you going on this trip?": ["Vous partez pour ce voyage ?", "¿Vas a hacer este viaje?", "به این سفر می‌روید؟", "هل ستذهب في هذه الرحلة؟"],
 "We'll email you a note and a stamp when you reach each stop, and one when you're back home. It follows your plan's dates, never your location.": ["Nous vous enverrons un mot et un timbre à chaque étape, puis un dernier au retour. Tout suit les dates de votre programme, jamais votre position.", "Te enviaremos una nota y un sello al llegar a cada parada, y otra al volver a casa. Sigue las fechas de tu plan, nunca tu ubicación.", "در هر مقصد یک یادداشت و یک تمبر برایتان ایمیل می‌کنیم و یکی هم وقتی به خانه برگشتید. از روی تاریخ‌های برنامه‌تان است، نه موقعیت مکانی شما.", "سنرسل إليك رسالة وطابعًا عند وصولك إلى كل محطة، ورسالة عند عودتك إلى البيت. نعتمد على تواريخ خطتك، لا على موقعك أبدًا."],
 "Yes, I'm going": ["Oui, je pars", "Sí, voy", "بله، می‌روم", "نعم، سأذهب"],
 "Emails on": ["E-mails activés", "Correos activados", "ایمیل‌ها روشن", "الرسائل مفعّلة"],
 "Emails off": ["E-mails désactivés", "Correos desactivados", "ایمیل‌ها خاموش", "الرسائل متوقفة"],
 "Trip emails are on for this trip. You can turn them off in Settings, Trips.": ["Les e-mails sont activés pour ce voyage. Vous pouvez les désactiver dans Réglages, Voyages.", "Los correos están activados para este viaje. Puedes desactivarlos en Ajustes, Viajes.", "ایمیل‌های این سفر روشن است. می‌توانید در تنظیمات، بخش سفرها خاموششان کنید.", "رسائل هذه الرحلة مفعّلة. يمكنك إيقافها من الإعدادات، قسم الرحلات."],
 "That wasn't saved. Please try again in a moment.": ["Ce n'est pas enregistré. Réessayez dans un instant.", "No se guardó. Inténtalo de nuevo en un momento.", "ذخیره نشد. کمی بعد دوباره امتحان کنید.", "لم يُحفظ ذلك. حاول مرة أخرى بعد لحظات."],
 "Sign in to see this trip.": ["Connectez-vous pour voir ce voyage.", "Inicia sesión para ver este viaje.", "برای دیدن این سفر وارد شوید.", "سجّل الدخول لرؤية هذه الرحلة."],
 "This trip isn't in your account anymore.": ["Ce voyage n'est plus dans votre compte.", "Este viaje ya no está en tu cuenta.", "این سفر دیگر در حساب شما نیست.", "لم تعد هذه الرحلة في حسابك."],
}
# the question with the trip's cities in it; the names go where {c} is
ASK = {"en": "Going to {c}?", "fr": "{c} : vous partez ?", "es": "¿Vas a {c}?", "it": "{c}: parti?", "ru": "{c}: едете?", "zh": "要去{c}吗？", "fa": "به {c} می‌روید؟", "ar": "هل ستسافر إلى {c}؟"}

CSS = r"""
/* ===== trip emails ===== */
.tmq{--q-ink:#0F4C52;--q-sub:#3F666A;--q-fill:#E6F3F0;--q-soft:rgba(15,76,82,.09);display:flex;gap:13px;margin:8px 0 14px;padding:15px 16px;border-radius:20px;background:var(--q-fill);color:var(--q-ink)}
.tmsw{--q-ink:#0F4C52}
html[data-theme="dark"] body:not(.nodark) .tmq{--q-ink:#EAF4F2;--q-sub:#A9C2C1;--q-fill:#1A363B;--q-soft:rgba(234,244,242,.12)}
.tmq .tmi{flex:none;width:40px;height:40px;border-radius:13px;display:grid;place-items:center;background:#1B9C94;color:#fff}
.tmq .tmi svg{width:21px;height:21px}
.tmq .tmt{flex:1;min-width:0}
.tmq b{display:block;font-size:15.5px;line-height:1.35;font-weight:800;overflow-wrap:anywhere;color:var(--q-ink)}
.tmq p{margin:3px 0 11px!important;font-size:13.5px;line-height:1.5;color:var(--q-sub)!important}
.tmq .tmb{display:flex;flex-wrap:wrap;gap:6px}
.tmq .tmb button{border:0;border-radius:999px;padding:9px 16px;min-height:38px;font:inherit;font-size:14px;font-weight:800;line-height:1.2;cursor:pointer;transition:background-color .15s,transform .15s}
html[data-theme] body:not(#_):not(#__) .tmq .tmb .y{background:#C2503A!important;color:#fff!important;border:0!important}
html[data-theme] body:not(#_):not(#__) .tmq .tmb .n{background:none!important;color:var(--q-ink)!important;border:0!important}
@media (hover:hover){html[data-theme] body:not(#_):not(#__) .tmq .tmb .y:hover{background:#b0462f!important}html[data-theme] body:not(#_):not(#__) .tmq .tmb .n:hover{background:var(--q-soft)!important}}
.tmq.ok{align-items:center}.tmq.ok p{margin:0!important}
.tmon{display:inline-flex;align-items:center;gap:6px;margin:7px 0 0;padding:6px 11px;border:0;border-radius:999px;font:inherit;font-size:12.5px;font-weight:700;line-height:1.2;cursor:pointer}
.tmon svg{width:14px;height:14px;flex:none}
html[data-theme] body:not(#_):not(#__) .tmon{background:rgba(27,156,148,.16)!important;color:#0F4C52!important;border:0!important}
html[data-theme] body:not(#_):not(#__) .tmon[aria-pressed="false"]{background:rgba(15,76,82,.07)!important;color:#4A6B6F!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .tmon{background:rgba(92,198,189,.2)!important;color:#D8F1ED!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .tmon[aria-pressed="false"]{background:rgba(234,244,242,.09)!important;color:#A9C2C1!important}
.tmq button:focus-visible,.tmon:focus-visible{outline:0;box-shadow:0 0 0 3px rgba(27,156,148,.45)}
.tmq [aria-busy="true"],.tmon[aria-busy="true"],#tmTgl[aria-busy="true"]{opacity:.6;pointer-events:none}
#planOut .tmq{margin:16px 0 6px}
@media (max-width:420px){.tmq{padding:14px 13px;gap:11px}.tmq .tmi{width:36px;height:36px;border-radius:12px}}
"""

JS = r"""
/* ===== trip emails (server: /me/trip-mail) ===== */
(function () {
  if (typeof I18N === 'object') Object.assign(I18N, __I18N__);
  if (window.AMOVA_EMBED) return;
  const ASK = __ASK__, MAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M4 8l8 5.6L20 8"/></svg>';
  const NOAC = "This trip isn't in your account anymore.";
  let st = null, whose = '', wait = null, said = '';   // st: what the server says for this account; said: the trip just answered on the Plan screen
  const box = () => $('#tripsBox'), plan = () => $('#planOut'), biz = () => WS_PAGE === 'biz', today = () => isoDay(new Date());
  async function load() { const who = cloudSess(); if (!who || biz()) { st = null; whose = ''; return; } if (whose === who) return wait; whose = who; st = null;
    wait = (async () => { try { const r = await apiFetch('/me/trip-mail'); if (!r.ok) throw 0; const j = await r.json(); if (whose === who) st = j.mail ? { on: j.on, trips: j.trips || {} } : null; } catch (e) { if (whose === who) setTimeout(() => { if (whose === who && !st) whose = ''; }, 60000); } })(); return wait; }
  const on = () => !!(st && cloudSess() && cloudSess() === whose && !biz());
  const coming = x => x.start && tlOut(x) >= today() && (x.trip?.cities || []).length > 0;
  const next = () => TLIB.filter(x => coming(x) && !(x.id in st.trips)).sort((a, b) => a.start.localeCompare(b.start))[0];
  const ask = x => { const n = [...new Set((x.trip?.cities || []).map(c => { try { return t(c.name) || c.name; } catch (e) { return c.name; } }).filter(Boolean))]; if (!n.length || n.length > 3) return '<b>Are you going on this trip?</b>'; let c = n.join(', '); try { c = new Intl.ListFormat(LOC, { type: 'conjunction' }).format(n); } catch (e) {} return `<b data-notr>${esc((ASK[LANG] || ASK.en).replace('{c}', () => c))}</b>`; };
  const card = x => `<div class="tmq" data-tmq="${esc(x.id)}"><span class="tmi">${MAIL}</span><div class="tmt">${ask(x)}<p>We'll email you a note and a stamp when you reach each stop, and one when you're back home. It follows your plan's dates, never your location.</p><div class="tmb"><button type="button" class="y" data-tmy="${esc(x.id)}">Yes, I'm going</button><button type="button" class="n" data-tmn="${esc(x.id)}">Not now</button></div></div></div>`;
  // where "back home" is: the home airport in their travel preferences, or the airport this trip starts from. Neither known: the welcome-home email names no city and uses this device's time zone
  async function home(row) { const T = row.id === S.tripId ? S : row.trip || {}; for (const q of [PREF?.flight?.home, T.inbound?.fromName]) { if (!q || !String(q).trim()) continue; try { const a = await findAirport(String(q).trim()); if (a) return { name: a.city || a.name, lat: a.lat, lng: a.lng }; } catch (e) {} } return undefined; }
  async function put(body) { const who = whose; try { const r = await apiFetch('/me/trip-mail', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, known: st?.trips }) }); if (!r.ok) throw 0; const j = await r.json(); if (who !== whose) return false; st = j.mail ? { on: j.on, trips: j.trips || {} } : null; return true; } catch (e) { toast("That wasn't saved. Please try again in a moment."); return false; } }
  async function answer(id, go, b) { const row = TLIB.find(x => x.id === id), who = cloudSess(); if (!row || !on()) return; b?.setAttribute('aria-busy', 'true'); const body = { trip: id, go };
    if (go) { body.lang = LANG; try { body.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {} const h = await home(row); if (h) body.home = h; try { if (id === S.tripId) tlKeep(); await tlPush(); } catch (e) {} }   // the emails are made from the trip saved in the account
    if (cloudSess() !== who || whose !== who) return false;   // somebody else signed in while this was being saved: their account isn't touched
    const ok = await put(body); b?.removeAttribute('aria-busy'); if (ok) { try { track('tripmail:' + (go ? 'yes' : 'no')); } catch (e) {} } return ok; }
  // Settings > Trips
  function trips() { const el = box(); if (!el || !on()) return; el.querySelectorAll('.tmsw,.tmq,.tmon').forEach(x => x.remove()); const off = st.on === false;
    const sw = document.createElement('div'); sw.className = 'tmsw'; sw.innerHTML = `<div class="tgl" role="switch" tabindex="0" id="tmTgl" aria-checked="${!off}" aria-labelledby="tmL"><div><b id="tmL">Trip emails</b><small>A note and a stamp when you reach each stop, and one when you're back home. You choose for each trip.</small></div><span class="sw"></span></div>`; el.append(sw);
    if (off) return; const rowOf = id => el.querySelector(`[data-tdel="${CSS.escape(id)}"]`)?.closest('.fmem');
    for (const x of TLIB) if (coming(x) && x.id in st.trips) { const mid = rowOf(x.id)?.querySelector('.fmid'); if (mid) mid.insertAdjacentHTML('beforeend', `<button type="button" class="tmon" data-tmon="${esc(x.id)}" aria-pressed="${!!st.trips[x.id]}">${MAIL}<span>${st.trips[x.id] ? 'Emails on' : 'Emails off'}</span></button>`); }
    const q = next(), r = q && rowOf(q.id); if (r) r.insertAdjacentHTML('afterend', card(q)); }
  // the end of the day on the Plan screen: the open trip only
  function planCard() { const el = plan(); if (!el || !on() || st.on === false) return; const tl = el.querySelector('.tl'), x = TLIB.find(t => t.id === S.tripId), was = el.querySelector('.tmq'); if (!tl) return;
    const want = x && coming(x) ? (said === x.id && st.trips[x.id] ? 'ok' : x.id in st.trips ? '' : 'ask') : ''; if (was && (!want || was.dataset.k !== want + x.id)) was.remove(); else if (was) return; if (!want) return;
    tl.insertAdjacentHTML('afterend', want === 'ask' ? card(x) : `<div class="tmq ok" role="status"><span class="tmi">${MAIL}</span><div class="tmt"><p>Trip emails are on for this trip. You can turn them off in Settings, Trips.</p></div></div>`); el.querySelector('.tmq').dataset.k = want + x.id; }
  const paint = () => { try { trips(); } catch (e) {} try { planCard(); } catch (e) {} };
  const seen = el => { if (el) new MutationObserver(ms => { if (!ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && !/\btm(q|sw)\b/.test(n.className)))) return; if (on()) paint(); else load().then(paint); }).observe(el, { childList: true }); };   // right away once the answer is known, so nothing jumps
  seen(box()); seen(plan());
  document.addEventListener('click', async e => { const b = e.target.closest?.('[data-tmy],[data-tmn],[data-tmon],#tmTgl'); if (!b || b.getAttribute('aria-busy')) return; const inPlan = !!b.closest('#planOut');
    if (b.id === 'tmTgl') { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-busy', 'true'); b.setAttribute('aria-checked', v); await put({ on: v }); }
    else { const id = b.dataset.tmy || b.dataset.tmn || b.dataset.tmon, go = b.dataset.tmy ? true : b.dataset.tmn ? false : b.getAttribute('aria-pressed') !== 'true'; said = go && inPlan ? id : ''; await answer(id, go, b); }
    const f = b.id === 'tmTgl' ? '#tmTgl' : `[data-tmon="${CSS.escape(b.dataset.tmy || b.dataset.tmn || b.dataset.tmon)}"]`; paint(); if (!inPlan) box()?.querySelector(f)?.focus({ preventScroll: true }); });
  document.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target.id === 'tmTgl') { e.preventDefault(); e.target.click(); } });
  // a deleted trip: its emails stop at once, not when the trips are next uploaded
  if (typeof tlDelete === 'function') { const del = tlDelete; window.tlDelete = function (id, ...a) { const r = del.call(this, id, ...a), who = cloudSess(); if (who && !biz()) (async () => { await load(); if (on() && st.trips[id] && cloudSess() === who) try { await apiFetch('/me/trip-mail', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trip: id, go: false }) }); delete st.trips[id]; } catch (e) {} })(); return r; }; }
  // the button in the emails: open that trip (they are always personal trips)
  { const m = /[?&]trip=([\w-]{1,40})(?=&|$)/.exec(location.search); if (m && biz()) setTimeout(() => switchWS('me'), 300); else if (m) { const go = async () => { const has = () => TLIB.some(x => x.id === m[1]);
      try { const u = new URL(location.href); u.searchParams.delete('trip'); history.replaceState(history.state, '', u); } catch (e) {}
      if (cloudSess()) await tlPull(); if (!has()) return toast(cloudSess() ? NOAC : 'Sign in to see this trip.');
      document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); if (S.tripId === m[1] && cities().length) window.go('plan'); else tlOpen(m[1]); };
    if (document.readyState === 'complete') setTimeout(go, 300); else addEventListener('load', () => setTimeout(go, 300)); } }
})();
"""


def convert(s):
    assert '</style>' in s and '</body>' in s
    for k in ('id="tripsBox"', 'data-tdel=', 'function tlPush', 'async function findAirport'):
        assert k in s, 'trip emails: not found: ' + k
    a = 'date: f.arrDate || f.date, arr: f.arr ??'
    assert s.count(a) == 1, 'trip emails: the arrival flight'
    s = s.replace(a, 'date: f.arrDate || f.date, noArr: !f.arrDate, arr: f.arr ??')   # so an overnight flight with no landing date isn't taken as landing the day it leaves
    s = s.replace('</style>', CSS + '\n</style>', 1)
    i = s.rindex('</body>')
    js = JS.replace('__I18N__', json.dumps(I18N, ensure_ascii=False)).replace('__ASK__', json.dumps(ASK, ensure_ascii=False))
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]
