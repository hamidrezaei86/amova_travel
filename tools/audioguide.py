#!/usr/bin/env python3
"""Audio Guide in Explore and the trip (staging first; the owner signs off on the look before it goes live).

What it adds to the app page:
- a headphones button on every Explore card (hear the guide before you pick a place)
- a city "Audio Guide" strip above the Explore cards: add the city's checked guides to the trip in one tap
- an "Audio guide in my trip" switch in a place's card, and an "Add to my trip" button in the player
- an Audio Guide summary in Plan, with the stops that have a guide and "Save guides offline"
- checked guides first: audio-guides/<city>.json (written to Amova's script standard and fact-checked twice;
  master copies in Google Drive, Amova Travel/Audio Guides/<city>). Places without one keep the existing
  guide (Wikipedia facts written up on the server).

Used by build.py: audioguide.convert(page) after bentopass.convert and before darkmode.build.
"""
import json, pathlib, re, sys, unicodedata, hashlib

root = pathlib.Path(__file__).resolve().parent.parent
JS_AT = 'initMap(); let _ws1 = false;'


def norm(s):
    s = unicodedata.normalize('NFD', str(s or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()
    s = re.sub(r'^the ', '', s)
    s = re.sub(r',.*$', '', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def index():
    out, h = [], hashlib.sha256()
    for f in sorted((root / 'audio-guides').glob('*.json')):
        raw = f.read_bytes(); h.update(raw)
        for gid, g in json.loads(raw).items():
            keys = sorted({norm(x) for x in [g['name'], *g.get('aliases', [])] if norm(x)})
            out.append({'k': keys, 'w': g.get('wid') or '', 'c': f.stem, 'i': gid, 'n': g['name']})
    return out, h.hexdigest()[:8]


CSS = r'''
/* ===== Audio Guide (tools/audioguide.py) ===== */
#exList .card .agb{position:absolute;left:14px;top:74px;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;background:rgba(255,255,255,.94);color:#0F4C52;box-shadow:0 2px 8px rgba(15,76,82,.22);cursor:pointer;z-index:3;padding:0}
#exList .card .agb svg{width:19px;height:19px}
#exList .card .agb.has::after{content:"";position:absolute;right:1px;top:1px;width:10px;height:10px;border-radius:50%;background:#EE6A50;border:2px solid #fff}
#exList .card .agb.on{background:#1B9C94;color:#fff}
.agpack{display:flex;align-items:center;gap:12px;background:#fff;border-radius:20px;padding:14px 16px;margin:0 0 14px;box-shadow:0 1px 0 rgba(15,76,82,.06),0 6px 18px rgba(15,76,82,.06);border:1px solid #EEE6DA}
.agpack .agi{flex:0 0 46px;height:46px;border-radius:14px;background:#E3F4F2;color:#0F7A74;display:grid;place-items:center}
.agpack .agi svg{width:24px;height:24px}
.agpack .agm{flex:1;min-width:0}
.agpack .agm b{display:block;font:800 15px/1.25 Manrope,system-ui,sans-serif;color:#0F4C52}
.agpack .agm small{display:block;font:500 12.5px/1.35 Manrope,system-ui,sans-serif;color:#5d7477;margin-top:3px}
.agpack button{flex:0 0 auto;border:0;border-radius:999px;padding:10px 14px;font:800 13px/1 Manrope,system-ui,sans-serif;background:#EE6A50;color:#fff;cursor:pointer;white-space:nowrap}
.agpack button.on{background:#E3F4F2;color:#0F7A74}
.agtog{display:flex;align-items:center;gap:12px;margin:12px 0 4px;padding:12px 14px;border-radius:16px;background:#F3FAF9;border:1px solid #D7EEEB;cursor:pointer}
.agtog input{width:20px;height:20px;accent-color:#1B9C94;flex:0 0 auto}
.agtog span{flex:1}
.agtog b{display:block;font:800 14px/1.3 Manrope,system-ui,sans-serif;color:#0F4C52}
.agtog small{display:block;font:500 12px/1.35 Manrope,system-ui,sans-serif;color:#5d7477;margin-top:2px}
#guideBar:not([hidden]){background:#fff;border-radius:22px;padding:8px;box-shadow:0 0 0 1px #EEE6DA,0 14px 34px rgba(15,76,82,.22);bottom:calc(150px + env(safe-area-inset-bottom))}
@media (min-width:900px){#guideBar:not([hidden]){bottom:24px}}
#guideBar .gbar{display:flex!important;align-items:center;gap:10px;height:auto!important;padding:6px 6px 6px 8px!important;margin:0!important;border-radius:16px!important;background:transparent!important;box-shadow:none!important;color:#0F4C52}
#guideBar .gbar .gic{flex:0 0 40px;height:40px;border-radius:12px;background:#E3F4F2;color:#0F7A74;display:grid;place-items:center;font-size:20px}
#guideBar .gbar b{color:#0F4C52;font-weight:800}
#guideBar .gbar small{color:#5d7477}
#guideBar .gbar .mini.teal{background:#EE6A50!important;color:#fff!important;border:0}
#guideBar .gbar .mini:not(.teal){background:#F3FAF9!important;color:#0F7A74!important}
#guideBar .gbar .x{background:#F3FAF9;color:#0F4C52}
#guideBar .gtext{box-shadow:none;border:1px solid #EEE6DA;margin:6px 4px 4px}
#guideBar .gup{color:#0F7A74;text-shadow:none;font-weight:700;margin:2px auto 6px}
#guideBar .agadd{display:block;width:calc(100% - 8px);margin:4px 4px 2px;border:0;border-radius:999px;padding:11px 14px;font:800 13.5px/1 Manrope,system-ui,sans-serif;background:#EE6A50;color:#fff;cursor:pointer}
#guideBar .agadd.on{background:#E3F4F2;color:#0F7A74}
#guideBar .agchk{color:#0F7A74;font-weight:700}
#guideBar .aglook{margin:8px 0 0;padding:0 0 0 18px;font:500 13px/1.45 Manrope,system-ui,sans-serif}
.agplan{display:flex;align-items:center;gap:12px;background:#fff;border-radius:20px;padding:12px 14px;margin:12px 0;border:1px solid #EEE6DA}
.agplan .agi{flex:0 0 40px;height:40px;border-radius:12px;background:#E3F4F2;color:#0F7A74;display:grid;place-items:center}
.agplan .agi svg{width:21px;height:21px}
.agplan .agm{flex:1;min-width:0}
.agplan .agm b{display:block;font:800 14px/1.3 Manrope,system-ui,sans-serif;color:#0F4C52}
.agplan .agm small{display:block;font:500 12px/1.35 Manrope,system-ui,sans-serif;color:#5d7477;margin-top:2px}
.agplan button{border:0;border-radius:999px;padding:9px 12px;font:800 12.5px/1 Manrope,system-ui,sans-serif;background:#E3F4F2;color:#0F7A74;cursor:pointer;white-space:nowrap}
#planOut button[data-guide].agon{background:#1B9C94!important;color:#fff!important;border-color:#1B9C94!important;border-radius:50%}
#guideBar .gtext{white-space:pre-line}
'''

JS = r'''
// ===== Audio Guide (tools/audioguide.py): checked guides first, a headphones button on Explore cards, a city strip, a switch per place, a Plan summary =====
const AG_IDX = __AG_IDX__, AG_V = '__AG_V__', AG_CACHE = {};
const AG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/></svg>';
const agNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^the /, '').replace(/,.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const agSlug = c => agNorm(c?.name || '').replace(/ /g, '-');
function agFind(x) { if (!x) return null; const w = String(x.wid || ''), n = agNorm(x.name), cs = agSlug(cities().find(c => c.id === x.city) || cur());   // by Wikipedia page, else by name within the same city
  return (w && AG_IDX.find(g => String(g.w) === w)) || (n && AG_IDX.find(g => g.c === cs && g.k.includes(n))) || null; }
async function agLoad(e) { if (!e) return null; if (!AG_CACHE[e.c]) AG_CACHE[e.c] = fetchT('audio-guides/' + e.c + '.json?v=' + AG_V, 12000).then(r => r.ok ? r.json() : null).catch(() => null); const all = await AG_CACHE[e.c]; if (!all) delete AG_CACHE[e.c]; return all?.[e.i] || null; }
const agCityGuides = c => AG_IDX.filter(g => g.c === agSlug(c));
const agPack = () => (S.settings.agPack ||= {});
// the words: a checked guide when there is one (English, grown-up version); otherwise the guide Amova already writes from Wikipedia
const _agText = guideText;
guideText = async function (p) {
  if (LANG === 'en' && !guideKids()) { const e = agFind(p); if (e) { const g = await agLoad(e); if (g) { const out = { text: g.script, by: 'amova', source: g.sources?.[0] || '', checked: true, look: g.look_for || [] }; if (GUIDE.id === p.id) GUIDE.ag = out; return out; } } }
  if (GUIDE.id === p.id) GUIDE.ag = null; return _agText(p); };
// hear a place's guide before it is in the trip
let AG_SIGHT = null;
function agPlaySight(s) { if (!s) return; const have = S.places.find(x => x.type !== 'base' && ((s.wid && x.wid === s.wid) || Core.hav(x, s) < 15)); if (have) { AG_SIGHT = null; return playGuide(have.id); }
  const tmp = { id: 'ag_' + s.wid, name: s.name, wid: s.wid, lat: s.lat, lng: s.lng, city: cur()?.id, type: 'sight', emoji: s.emoji };
  AG_SIGHT = s; S.places.push(tmp); try { playGuide(tmp.id); } finally { const k = S.places.indexOf(tmp); if (k >= 0) S.places.splice(k, 1); } }
function agSetGuide(p, on) { if (!p) return; p.guide = !!on; save(); }
// the player: says when a guide is a checked Amova guide, shows what to look for, and adds the place (with its guide) to the trip
const _agRender = renderGuide;
renderGuide = function () { _agRender(); const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show) return; const G = GUIDE, ag = G.ag;
  if (ag && !G.busy) { const sm = el.querySelector('.gmid small'); if (sm) sm.innerHTML = '<span class="agchk">Checked Amova guide</span> · <span>' + (G.voice === 'amova' ? 'Amova voice' : G.voice === 'device' ? 'Phone voice' : 'Audio guide') + '</span>';
    const tx = el.querySelector('.gtext'); if (tx) { const a = tx.querySelector('a'); if (a) a.textContent = 'Facts: Wikipedia'; if (ag.look?.length) tx.insertAdjacentHTML('beforeend', '<ul class="aglook">' + ag.look.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'); } }
  const p = pById(G.id), inTrip = !!p, on = inTrip && p.guide;
  if (String(G.id).startsWith('ag_') || inTrip) el.insertAdjacentHTML('beforeend', `<button class="agadd ${on ? 'on' : ''}" data-agadd="${esc(G.id)}">${on ? 'Audio guide in your trip ✓' : inTrip ? 'Add audio guide to my trip' : 'Add place and audio guide to my trip'}</button>`); };
document.addEventListener('click', e => { const b = e.target.closest('[data-agadd]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const id = b.dataset.agadd;
  let p = pById(id);
  if (!p && id.startsWith('ag_') && AG_SIGHT) { togglePick(AG_SIGHT); p = S.places.find(x => x.wid === AG_SIGHT.wid); if (p) { GUIDE.id = p.id; } }
  if (!p) return; agSetGuide(p, !p.guide); toast(p.guide ? 'Audio guide added for ' + p.name + ' ✓' : 'Audio guide removed for ' + p.name); renderGuide(); if (S.step === 'explore') renderExplore(); }, true);
// Explore: a headphones button on each card, a dot when Amova has a checked guide, and the city's Audio Guide strip
const _agExplore = renderExplore;
renderExplore = function () { _agExplore.apply(this, arguments); try { agDecorate(); } catch (e) { console.warn('audio guide', e); } };
function agDecorate() { const L = $('#exList'); if (!L) return; const c = cur();
  L.querySelectorAll('.card[data-w]').forEach(card => { if (card.querySelector('.agb')) return; const s = SG().find(x => String(x.wid) === card.dataset.w); if (!s) return; const has = LANG === 'en' && !!agFind(s), p = S.places.find(x => (s.wid && x.wid === s.wid)), on = !!p?.guide;
    card.insertAdjacentHTML('beforeend', `<button class="agb ${has ? 'has' : ''} ${on ? 'on' : ''}" data-agw="${esc(String(s.wid))}" title="Audio guide" aria-label="Play the audio guide for ${esc(s.name)}">${AG_SVG}</button>`); });
  if (!c || exCat !== 'all' || L.querySelector('.agpack')) return; const n = agCityGuides(c).length; if (!n || LANG !== 'en') return; const on = !!agPack()[c.id];
  L.insertAdjacentHTML('afterbegin', `<div class="agpack"><span class="agi">${AG_SVG}</span><span class="agm"><b>Audio Guide · ${esc(c.name)}</b><small>${n} checked guides, two to four minutes each. Tap the headphones on any place to listen.</small></span><button class="${on ? 'on' : ''}" data-agpack="${esc(c.id)}">${on ? 'In your trip ✓' : 'Add to my trip'}</button></div>`); }
$('#exList').addEventListener('click', e => { const b = e.target.closest('[data-agw]'); if (b) { e.stopPropagation(); const s = SG().find(x => String(x.wid) === b.dataset.agw); agPlaySight(s); return; }
  const k = e.target.closest('[data-agpack]'); if (k) { e.stopPropagation(); const id = k.dataset.agpack, on = !agPack()[id]; agPack()[id] = on;
    let n = 0; S.places.filter(p => p.city === id && p.type !== 'base' && !p.skip).forEach(p => { if (!on || agFind(p)) { p.guide = on; n++; } }); save();
    toast(on ? `Audio Guide added: ${n} place${n === 1 ? '' : 's'} in your trip ✓` : 'Audio Guide removed from this city'); renderExplore(); } }, true);
// new places in a city whose Audio Guide is in the trip get their guide too
const _agAdd = addPlace;
addPlace = function (p) { const r = _agAdd.apply(this, arguments); try { const q = S.places[S.places.length - 1]; if (q && q.name === p.name && agPack()[q.city] && agFind(q)) { q.guide = true; save(); } } catch (e) {} return r; };
// a place's card: the switch
const _agOpen = openPlace;
openPlace = function (id) { _agOpen.apply(this, arguments); const p = pById(id); if (!p || p.type === 'base') return; const b = $('#placeIn [data-guide]'); if (!b) return; const has = LANG === 'en' && !!agFind(p);
  b.insertAdjacentHTML('afterend', `<label class="agtog"><input type="checkbox" data-agp="${esc(p.id)}" ${p.guide ? 'checked' : ''}><span><b>Audio guide in my trip</b><small>${has ? 'Checked Amova guide, two to four minutes. Saved offline with your map.' : 'Amova writes this guide from Wikipedia facts. Saved offline with your map.'}</small></span></label>`); };
$('#placeIn').addEventListener('change', e => { const t = e.target.closest('[data-agp]'); if (!t) return; e.stopPropagation(); agSetGuide(pById(t.dataset.agp), t.checked); }, true);
// Plan: the trip's Audio Guide at a glance, and the headphones on stops with a guide in the trip stand out
const _agPlan = renderPlan;
renderPlan = async function () { const r = await _agPlan.apply(this, arguments); try { agPlanCard(); } catch (e) { console.warn('audio guide', e); } return r; };
function agPlanCard() { const out = $('#planOut'); if (!out || out.querySelector('.agplan')) return; const tl = out.querySelector('.tl'); if (!tl) return;
  const ps = S.places.filter(p => p.type !== 'base' && !p.skip), on = ps.filter(p => p.guide);
  out.querySelectorAll('.xs[data-guide]').forEach(b => b.classList.toggle('agon', !!pById(b.dataset.guide)?.guide));
  tl.insertAdjacentHTML('beforebegin', `<div class="agplan"><span class="agi">${AG_SVG}</span><span class="agm"><b>Audio Guide${on.length ? ` · ${on.length} of ${ps.length} stops` : ''}</b><small>${on.length ? 'Tap the headphones on a stop to listen. Save them to listen with no signal.' : 'Add guides in Explore, or tap the headphones on any stop to listen.'}</small></span>${on.length ? '<button data-agoff>Save offline</button>' : ''}</div>`); }
// the plan and the Explore cards are redrawn from several places (weather, opening hours, spots): keep the Audio Guide parts on whatever is drawn
{ let qP = 0, qE = 0; const oP = new MutationObserver(() => { if (qP) return; qP = requestAnimationFrame(() => { qP = 0; try { agPlanCard(); } catch (e) {} }); }), oE = new MutationObserver(() => { if (qE) return; qE = requestAnimationFrame(() => { qE = 0; try { agDecorate(); } catch (e) {} }); });
  const pO = $('#planOut'), eL = $('#exList'); if (pO) oP.observe(pO, { childList: true }); if (eL) oE.observe(eL, { childList: true }); }
document.addEventListener('click', async e => { const b = e.target.closest('[data-agoff]'); if (!b) return; e.preventDefault(); b.disabled = true; b.textContent = 'Saving…'; const n = await saveGuidesOffline().catch(() => 0); b.textContent = 'Saved ✓'; toast(n ? `Saved ${n} guide${n === 1 ? '' : 's'} for offline` : 'Your guides are saved for offline'); });
'''


def convert(s):
    idx, v = index()
    if JS_AT not in s:
        sys.exit('audioguide: marker not found: ' + JS_AT)
    i = s.index('</style>')
    s = s[:i] + CSS + s[i:]
    js = JS.replace('__AG_IDX__', json.dumps(idx, separators=(',', ':'), ensure_ascii=False)).replace('__AG_V__', v)
    return s.replace(JS_AT, js + JS_AT, 1)


if __name__ == '__main__':
    idx, v = index()
    print(len(idx), 'guides, version', v)
