"""Trip title, Dec 29 2026 (owner, with a screenshot of "Prague + Brussels / Dec 21 - 28, 2026 / Saved"): "this is supposed to be
the title of this trip that the user is planning. it should have a more official title and nicer title format".
- Automatic names that read like a real trip: one city "Lisbon Getaway", two cities "Lisbon & Porto", three or more in one
  country "Portugal Journey", across countries "Barcelona to Porto", a business trip "Business Trip to Lisbon", in every site language.
- A name the traveler types stays exactly as typed (S.title); Rename sits on the bar itself and in the trip menu.
- Three looks on staging to compare (?title=A, B or C): the name in larger type with the full dates under it, the cities apart
  from the name; the bag, the arrow that opens the trip list and Saved are part of one borderless bar; long names fit on a phone.
- Everywhere the name shows (trip list, shared trips, emails, exports) goes through autoTripName / tripName, so it changes too."""
import sys

CSS = r"""
<style id="amova-triptitle">
#tripBar .tt{display:flex;align-items:center;gap:10px;width:100%;border-radius:20px;padding:10px 12px;background:rgba(255,255,255,.55)}
html[data-theme="dark"] body:not(.nodark) #tripBar .tt{background:rgba(255,255,255,.06)}
html body #tripBar .tt .tbname,html[data-theme="dark"] body:not(.nodark) #tripBar .tt .tbname{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0!important;background:none!important;box-shadow:none!important;padding:0!important;color:inherit;font:inherit;text-align:left;cursor:pointer}
#tripBar .tt .ttic{flex:none;width:40px;height:40px;border-radius:13px;display:grid;place-items:center;background:var(--bp-teal-tint,rgba(27,156,148,.12));color:#0F7A74}
html[data-theme="dark"] body:not(.nodark) #tripBar .tt .ttic{background:rgba(92,198,189,.14);color:#8fe0d6}
#tripBar .tt .ttx{flex:1;min-width:0}
#tripBar .tt .ttn{display:flex;align-items:center;gap:6px;min-width:0}
#tripBar .tt .ttn b{font-size:18px;font-weight:800;letter-spacing:-.01em;line-height:1.2;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
#tripBar .tt .ttn .car{flex:none;font-size:12px;opacity:.55}
#tripBar .tt .ttd{display:block;font-size:13px;font-weight:600;opacity:.8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tripBar .tt .ttc{display:block;font-size:12px;opacity:.6;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tripBar .tt .ttover{display:block;font-size:10.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;opacity:.6;margin-bottom:1px}
#tripBar .tt .ttact{flex:none;display:flex;align-items:center;gap:6px}
#tripBar .tt .ttren{border:0;background:none;color:inherit;opacity:.55;cursor:pointer;width:34px;height:34px;border-radius:50%;display:grid;place-items:center}
#tripBar .tt .ttren:hover{opacity:.9;background:rgba(15,76,82,.07)}
#tripBar .tt .ttsv{border:0;border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;background:var(--bp-teal-tint,rgba(27,156,148,.12));color:#0F7A74;white-space:nowrap}
#tripBar .tt .ttsv.no{background:#C2503A;color:#fff}
html[data-theme="dark"] body:not(.nodark) #tripBar .tt .ttsv:not(.no){background:rgba(92,198,189,.14);color:#8fe0d6}
#tripBar .tt .ttchips{display:flex;gap:5px;margin-top:5px;overflow:hidden}
#tripBar .tt .ttchips span{flex:none;font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:999px;background:rgba(15,76,82,.07)}
html[data-theme="dark"] body:not(.nodark) #tripBar .tt .ttchips span{background:rgba(255,255,255,.08)}
#tripBar .tt.c .ttic{width:auto;height:auto;background:none!important;font-size:18px}
#tripBar .tt.c .ttn b{font-size:17px}
#tripBar .ttedit{display:flex;gap:8px;align-items:center;width:100%;border-radius:20px;padding:8px 10px;background:rgba(255,255,255,.7)}
#tripBar .ttedit input{flex:1;min-width:0;border:0;border-radius:12px;padding:10px 12px;font:inherit;font-size:16px;font-weight:700;background:rgba(27,156,148,.08);color:inherit}
html[data-theme="dark"] body:not(.nodark) #tripBar .ttedit{background:rgba(255,255,255,.06)}
@media (max-width:420px){#tripBar .tt .ttn b{font-size:16.5px}#tripBar .tt .ttic{width:36px;height:36px}}
</style>
"""

JS = r"""
<script>
(function () {   // trip title: the look (A, B or C on staging) and Rename
  try { const q = new URLSearchParams(location.search).get('title'); if (/^[abc]$/i.test(q || '')) localStorage.setItem('amova.tt', q.toUpperCase()); } catch (e) {}
  const look = () => { try { return localStorage.getItem('amova.tt') || 'A'; } catch (e) { return 'A'; } };
  const BAG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12h18"/></svg>';
  const PEN = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>';
  let editing = false;
  if (typeof I18N === 'object') Object.assign(I18N, {
    'Rename trip': ['Renommer le voyage', 'Cambiar nombre del viaje', 'تغییر نام سفر', 'إعادة تسمية الرحلة'],
    'Rename this trip': ['Renommer ce voyage', 'Cambiar el nombre de este viaje', 'تغییر نام این سفر', 'إعادة تسمية هذه الرحلة'],
    'Trip renamed': ['Voyage renommé', 'Nombre del viaje cambiado', 'نام سفر تغییر کرد', 'تمت إعادة تسمية الرحلة'],
    'Using the automatic name': ['Nom automatique utilisé', 'Se usa el nombre automático', 'از نام خودکار استفاده می‌شود', 'يُستخدم الاسم التلقائي'],
    'Your trip': ['Votre voyage', 'Tu viaje', 'سفر شما', 'رحلتك'],
    'Business trip': ["Voyage d'affaires", 'Viaje de negocios', 'سفر کاری', 'رحلة عمل'],
    'Trip name': ['Nom du voyage', 'Nombre del viaje', 'نام سفر', 'اسم الرحلة'],
    'New trip': ['Nouveau voyage', 'Viaje nuevo', 'سفر جدید', 'رحلة جديدة'],
    'Start by picking where you are going': ['Commencez par choisir votre destination', 'Empieza eligiendo tu destino', 'با انتخاب مقصدتان شروع کنید', 'ابدأ باختيار وجهتك'],
    night: ['nuit', 'noche', 'شب', 'ليلة'] });
  renderTripBar = function () { const el = $('#tripBar'); if (!el) return; const has = cities().length, sv = has && tbSaved(), L = look();
    if (editing && has) { if ($('#ttIn')) return; el.innerHTML = `<form class="ttedit" data-ttform><input id="ttIn" maxlength="60" value="${esc(S.title || tripTitle(S))}" aria-label="${esc(t('Trip name'))}" placeholder="${esc(tripTitle({ ...S, title: '' }))}"><button class="mini teal" type="submit">${esc(t('Save'))}</button><button class="mini" type="button" data-ttcancel>${esc(t('Cancel'))}</button></form>`;
      setTimeout(() => { const i = $('#ttIn'); if (i) { i.focus(); i.select(); } }, 0); return; }
    const name = has ? tripTitle(S) : t('New trip'), dates = has ? tripDatesLine(S, L !== 'C') : t('Start by picking where you are going'), nights = has ? tripNightsLine(S) : '',
      cs = cities().map(c => c.name), csLine = cs.join(' · '), biz = WS === 'biz';
    const save = has ? `<button class="ttsv${sv ? '' : ' no'}" data-tbsave>${esc(sv ? t('Saved') + ' ✓' : t('Save'))}</button>` : '';
    const ren = has ? `<button class="ttren" data-ttren aria-label="${esc(t('Rename trip'))}" title="${esc(t('Rename trip'))}">${PEN}</button>` : '';
    const showCities = has && cs.length > 1 && !cs.every(c => name.includes(c));   // the cities, apart from the name, when the name doesn't already list them
    let mid;
    if (L === 'B') mid = `<span class="ttx"><span class="ttover">${esc(t(biz ? 'Business trip' : 'Your trip'))}</span><span class="ttn"><b title="${esc(name)}">${esc(name)}</b><span class="car" aria-hidden="true">▾</span></span><span class="ttd">${esc(dates)}</span>${has ? `<span class="ttchips">${nights ? `<span>${esc(nights)}</span>` : ''}${showCities ? cs.slice(0, 2).map(c => `<span>${esc(c)}</span>`).join('') + (cs.length > 2 ? `<span>+${cs.length - 2}</span>` : '') : ''}</span>` : ''}</span>`;
    else if (L === 'C') mid = `<span class="ttx"><span class="ttn"><b title="${esc(name)}">${esc(name)}</b><span class="car" aria-hidden="true">▾</span></span><span class="ttd">${esc([dates, showCities ? csLine : ''].filter(Boolean).join(' · '))}</span></span>`;
    else mid = `<span class="ttx"><span class="ttn"><b title="${esc(name)}">${esc(name)}</b><span class="car" aria-hidden="true">▾</span></span><span class="ttd">${esc(dates)}</span>${has ? `<span class="ttc">${esc([nights, showCities ? csLine : ''].filter(Boolean).join(' · '))}</span>` : ''}</span>`;
    el.innerHTML = `<div class="tt ${L.toLowerCase()}"><button class="tbname" data-tbmenu aria-haspopup="dialog"><span class="ttic" aria-hidden="true">${L === 'C' ? '🧳' : BAG}</span>${mid}</button><span class="ttact">${L === 'C' ? '' : ren}${save}</span></div>`; };
  document.addEventListener('click', e => { if (e.target.closest('[data-ttren]')) { e.preventDefault(); editing = true; renderTripBar(); return; }
    if (e.target.closest('[data-ttcancel]')) { editing = false; renderTripBar(); } });
  document.addEventListener('submit', e => { if (!e.target.closest('[data-ttform]')) return; e.preventDefault(); const v = ($('#ttIn')?.value || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60);
    const auto = tripTitle({ ...S, title: '' }); if (v && v !== auto) S.title = v; else delete S.title; editing = false; save(); try { if (tbSaved()) tlKeep(); } catch (x) {} renderTripBar(); toast(v && v !== auto ? t('Trip renamed') : t('Using the automatic name')); });
  // the trip menu gets Rename too
  if (typeof openTripMenu === 'function') { const o = openTripMenu; openTripMenu = function () { o.apply(this, arguments); try { if (!cities().length) return; const a = $('#tbIn .tbacts'); if (a && !a.querySelector('[data-ttren]')) a.insertAdjacentHTML('beforeend', `<button class="cta ghost" data-ttren>${esc(t('Rename this trip'))}</button>`); } catch (x) {} }; }
  document.addEventListener('click', e => { if (e.target.closest('#tbIn [data-ttren]')) { $('#tbSheet')?.classList.remove('on'); } }, true);
  const fixNames = () => { try { let ch = 0; for (const x of TLIB) { if (!x || x.deleted || !x.trip || !(x.trip.cities || []).length) continue; const n = tripMeta(x.trip).name; if (n && n !== x.name) { x.name = n; ch = 1; } } if (ch) tlSave(false); } catch (e) {} };
  fixNames();
  if (typeof tlPull === 'function') { const p = tlPull; tlPull = async function () { const r = await p.apply(this, arguments); fixNames(); return r; }; }
  try { renderTripBar(); } catch (e) {}
})();
</script>
"""

TITLE_FN = r"""
// trip title: the name the traveler typed, or one made from where the trip goes (Dec 29 2026)
const TT_W = { en: { get: '{c} Getaway', pair: '{a} & {b}', land: '{k} Journey', route: '{a} to {b}', biz: 'Business Trip to {c}', bizm: 'Business Trip: {a} & {b}', bizr: 'Business Trip: {a} to {b}' },
  fr: { get: 'Escapade à {c}', pair: '{a} et {b}', land: 'Voyage : {k}', route: 'De {a} à {b}', biz: "Voyage d'affaires à {c}", bizm: "Voyage d'affaires : {a} et {b}", bizr: "Voyage d'affaires : de {a} à {b}" },
  es: { get: 'Escapada a {c}', pair: '{a} y {b}', land: 'Viaje por {k}', route: 'De {a} a {b}', biz: 'Viaje de negocios a {c}', bizm: 'Viaje de negocios: {a} y {b}', bizr: 'Viaje de negocios: de {a} a {b}' },
  it: { get: 'Fuga a {c}', pair: '{a} e {b}', land: 'Viaggio: {k}', route: 'Da {a} a {b}', biz: 'Viaggio di lavoro a {c}', bizm: 'Viaggio di lavoro: {a} e {b}', bizr: 'Viaggio di lavoro: da {a} a {b}' },
  ru: { get: '{c}: поездка', pair: '{a} и {b}', land: '{k}: путешествие', route: '{a} — {b}', biz: 'Командировка: {c}', bizm: 'Командировка: {a} и {b}', bizr: 'Командировка: {a} — {b}' },
  zh: { get: '{c}之旅', pair: '{a}和{b}', land: '{k}之旅', route: '{a}至{b}', biz: '{c}商务行', bizm: '{a}和{b}商务行', bizr: '{a}至{b}商务行' },
  fa: { get: 'سفر به {c}', pair: '{a} و {b}', land: 'سفر به {k}', route: 'از {a} تا {b}', biz: 'سفر کاری به {c}', bizm: 'سفر کاری: {a} و {b}', bizr: 'سفر کاری: از {a} تا {b}' },
  ar: { get: 'رحلة إلى {c}', pair: '{a} و{b}', land: 'جولة في {k}', route: 'من {a} إلى {b}', biz: 'رحلة عمل إلى {c}', bizm: 'رحلة عمل: {a} و{b}', bizr: 'رحلة عمل: من {a} إلى {b}' } };
function tripTitle(tr) { if (!tr) return ''; if (tr.title && typeof tr.title === 'string') return tr.title;
  const C = (tr.cities || []).filter(c => c && c.name); if (!C.length) return '';
  const W = TT_W[(typeof LANG === 'string' && LANG) || 'en'] || TT_W.en, f = (k, o) => W[k].replace(/\{(\w)\}/g, (_, x) => o[x] || '');
  // the trip list keeps one list per section, so a trip listed while in Business is a business trip
  const biz = WS === 'biz' || !!tr.purpose, nm = C.map(c => c.name), land = c => String(c.country || String(c.sub || '').split(',').map(x => x.trim()).filter(Boolean).pop() || '').trim();
  const ks = [...new Set(C.map(land))], oneLand = ks.length === 1 && ks[0] && !nm.includes(ks[0]);
  if (biz) return C.length === 1 ? f('biz', { c: nm[0] }) : C.length === 2 ? f('bizm', { a: nm[0], b: nm[1] }) : oneLand ? f('biz', { c: ks[0] }) : f('bizr', { a: nm[0], b: nm[nm.length - 1] });
  if (C.length === 1) return f('get', { c: nm[0] });
  if (C.length === 2) return f('pair', { a: nm[0], b: nm[1] });
  if (oneLand) return f('land', { k: ks[0] });
  return f('route', { a: nm[0], b: nm[nm.length - 1] }); }
function tripDatesLine(tr, noNights) { const d = tr.settings?.startDate || ''; if (!d) return ''; const n = (tr.cities || []).reduce((x, c) => x + Math.max(1, +c.nights || 1), 0), a = new Date(d + 'T12:00:00Z'), b = new Date(a.getTime() + Math.max(0, n) * 864e5);
  // full dates, kept short enough for a phone: the year once, at the end ("Dec 31 – Jan 3, 2027"; "May 10 – 16, 2027")
  let r = d; try { const L = typeof LOC !== 'undefined' ? LOC : 'en', o = { month: 'short', day: 'numeric', timeZone: 'UTC' }, fy = new Intl.DateTimeFormat(L, { ...o, year: 'numeric' });
    if (a.getUTCFullYear() === b.getUTCFullYear()) r = fy.formatRange ? fy.formatRange(a, b) : fy.format(a);
    else r = new Intl.DateTimeFormat(L, o).format(a) + ' – ' + fy.format(b); } catch (e) {}
  return noNights ? r : r + ' · ' + n + ' ' + t(n === 1 ? 'night' : 'nights'); }
function tripNightsLine(tr) { const n = (tr.cities || []).reduce((x, c) => x + Math.max(1, +c.nights || 1), 0); return n ? n + ' ' + t(n === 1 ? 'night' : 'nights') : ''; }
"""

REPL = [
    ("const autoTripName = t => {", TITLE_FN + "const autoTripName = t => {"),
    ("  if (!d) return cs.join(' + '); const n = (t.cities || []).reduce", "  if (!d) return tripTitle(t); const n = (t.cities || []).reduce"),
    ("  return cs.join(' + ') + ' · ' + r; };", "  return tripTitle(t) + ' · ' + r; };"),
]


def convert(s):
    for old, new in REPL:
        if s.count(old) != 1:
            sys.exit('triptitle: marker not found once: ' + old[:60])
        s = s.replace(old, new, 1)
    i = s.index('</head>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + JS + s[i:]
