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
  if (LANG === 'en' && !guideKids()) { const e = agFind(p); if (e) { const g = await agLoad(e); if (g) { const out = { text: g.script, by: 'amova', source: g.sources?.[0] || '', checked: true, look: g.look_for || [], chapters: g.chapters || [] }; if (GUIDE.id === p.id) GUIDE.ag = out; return out; } } }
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


CSS_PLAYER = r'''
#guideBar .agprog{margin:4px 8px 2px}
#guideBar .agtrack{position:relative;height:22px;cursor:pointer;touch-action:none}
#guideBar .agtrack::before{content:"";position:absolute;left:0;right:0;top:9px;height:4px;border-radius:4px;background:#E3EFEE}
#guideBar .agtrack i{position:absolute;left:0;top:9px;height:4px;border-radius:4px;background:#1B9C94;width:0}
#guideBar .agtrack b{position:absolute;top:4px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#EE6A50;box-shadow:0 1px 4px rgba(15,76,82,.3);left:0}
#guideBar .agtrack s{position:absolute;top:8px;width:2px;height:6px;margin-left:-1px;background:#fff;opacity:.9}
#guideBar .agtime{display:flex;justify-content:space-between;gap:8px;font:600 11.5px/1.2 Manrope,system-ui,sans-serif;color:#5d7477;font-variant-numeric:tabular-nums}
#guideBar .agtime em{font-style:normal;color:#0F4C52;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center;flex:1}
#guideBar .agchips{display:flex;gap:6px;overflow-x:auto;padding:6px 6px 4px;scrollbar-width:none}
#guideBar .agchips::-webkit-scrollbar{display:none}
#guideBar .agchips button{flex:0 0 auto;border:1px solid #D7EEEB;background:#F3FAF9;color:#0F7A74;border-radius:999px;padding:7px 11px;font:700 12px/1 Manrope,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
#guideBar .agchips button span{opacity:.6;margin-right:5px}
#guideBar .agchips button.done{color:#5d7477;background:#fff}
#guideBar .agchips button.on{background:#1B9C94;border-color:#1B9C94;color:#fff}
#guideBar .agchips button.on span{opacity:.85}
#guideBar .gtext .agcht{display:block;margin:10px 0 2px;font:800 12px/1.2 Manrope,system-ui,sans-serif;color:#0F7A74;text-transform:uppercase;letter-spacing:.04em}
#guideBar .gtext .agcht:first-child{margin-top:0}
.agpack .agtier{display:inline-block;vertical-align:2px;margin-left:4px;padding:3px 7px;border-radius:999px;background:#FDEBE6;color:#C2492F;font:800 10.5px/1 Manrope,system-ui,sans-serif;letter-spacing:.02em}
#guideBar .agleft{text-align:center;font:600 11.5px/1.3 Manrope,system-ui,sans-serif;color:#5d7477;margin:2px 0 4px}
'''

JS_PLAYER = r'''
// the player: chapters you can pick, a moving progress bar, and the most natural voice the device has, read sentence by sentence with short pauses
const AGP = { key: '', ch: [], total: 1, i: 0, s: 0, tok: 0, pos: 0, cur: null, raf: 0, rate: .95, cps: 13.5, v: undefined };
function agVoice() { if (AGP.v !== undefined) return AGP.v; if (!('speechSynthesis' in window)) return AGP.v = null; const all = speechSynthesis.getVoices(); if (!all.length) return null;
  const vs = all.filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(LANG)); const bad = /compact|eloquence|espeak|fred|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo\b|reed|sandy|eddy/i;
  const score = v => { const n = v.name || ''; let k = 0; if (bad.test(n)) k -= 200; if (/natural|neural/i.test(n)) k += 120; if (/premium/i.test(n)) k += 100; if (/enhanced/i.test(n)) k += 90; if (/siri/i.test(n)) k += 70;
    if (/google (uk|us) english/i.test(n)) k += 60; if (/\b(ava|samantha|daniel|serena|allison|karen|moira|evan|zoe|jamie|libby|sonia|ryan|aria|jenny|guy)\b/i.test(n)) k += 30; if (/en[-_](gb|us)/i.test(v.lang)) k += 10; if (v.default) k += 5; return k; };
  return AGP.v = vs.sort((a, b) => score(b) - score(a))[0] || null; }
if ('speechSynthesis' in window) try { speechSynthesis.addEventListener('voiceschanged', () => { AGP.v = undefined; }); } catch (e) {}
guideVoice = agVoice;
function agChapters(text, curated, titles) { const ps = String(text || '').split(/\n\s*\n/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean); let look = 0, after = false, o = 0;
  return ps.map((t, i) => { const l = t.toLowerCase(); let n;
    if (titles && titles.length === ps.length && titles[i]) n = titles[i];
    else if (!curated) n = ps.length > 1 ? 'Part ' + (i + 1) : 'Guide';
    else if (i === 0) n = 'Welcome';
    else if (i === ps.length - 1 && ps.length > 2) n = 'Before you go';
    else if (/\bmiss\b|never notice|walk straight past|rush past/.test(l)) n = 'The detail most miss';
    else if (/practical tip|^a tip|^tip\b|if you have the energy|if you decide to climb|classic photo|comfortable shoes|after your visit/.test(l)) n = 'Tip';
    else if (/look closely|^now look|^look |^notice|^look up/.test(l)) { n = ++look > 1 ? 'Look closer' : 'Look closely'; after = true; }
    else n = i === 1 ? 'The story' : after ? 'More to see' : 'More of the story';
    const ss = t.match(/[^.!?]+[.!?]+["'\u2019\u201d)]*\s*|[^.!?]+$/g) || [t], off = []; let k = 0; ss.forEach(x => { off.push(k); k += x.length; });
    const c = { n, t, ss: ss.map(x => x.trim()), off, o }; o += t.length + 1; return c; }); }
function agPrep() { const G = GUIDE; if (!G.text) return; const key = G.id + ':' + G.text.length + ':' + G.text.slice(0, 40); if (AGP.key === key) return;
  AGP.key = key; AGP.ch = agChapters(G.text, !!G.ag, G.ag?.chapters); const last = AGP.ch[AGP.ch.length - 1]; AGP.total = last ? last.o + last.t.length : 1; AGP.i = 0; AGP.s = 0; AGP.pos = 0; AGP.cur = null; }
function agSpeak(i, s) { if (!('speechSynthesis' in window)) return false; agPrep(); const tok = ++AGP.tok; try { speechSynthesis.cancel(); } catch (e) {} AGP.i = i; AGP.s = s; const c = AGP.ch[i]; AGP.pos = c ? c.o + (c.off[s] || 0) : 0; AGP.cur = null; agNext(tok); return true; }
function agNext(tok) { if (tok !== AGP.tok) return; const c = AGP.ch[AGP.i];
  if (!c) { AGP.pos = AGP.total; AGP.cur = null; GUIDE.on = false; GUIDE.paused = false; renderGuide(); return; }
  if (AGP.s >= c.ss.length) { AGP.i++; AGP.s = 0; AGP.cur = null; setTimeout(() => agNext(tok), 650); return; }
  const txt = c.ss[AGP.s], base = c.o + c.off[AGP.s], u = new SpeechSynthesisUtterance(txt); u.lang = vLang(); u.rate = AGP.rate; u.pitch = 1; const v = agVoice(); if (v) u.voice = v;
  AGP.cur = { base, len: txt.length, t0: performance.now(), b: 0, tb: 0 };
  u.onboundary = ev => { if (tok === AGP.tok && AGP.cur && ev.charIndex != null) { AGP.cur.b = ev.charIndex; AGP.cur.tb = performance.now(); } };
  const done = () => { if (tok !== AGP.tok) return; AGP.pos = base + txt.length; AGP.cur = null; AGP.s++; setTimeout(() => agNext(tok), 280); };
  u.onend = done; u.onerror = e => { if (tok !== AGP.tok || e?.error === 'interrupted' || e?.error === 'canceled') return; done(); };
  speechSynthesis.speak(u); }
speakGuide = function (text) { if (!('speechSynthesis' in window)) return false; agPrep(); return agSpeak(0, 0); };
const _agStop = stopGuide;
stopGuide = function () { AGP.tok++; AGP.cur = null; return _agStop.apply(this, arguments); };
const agFmt = sec => { sec = Math.max(0, Math.round(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
function agState() { const G = GUIDE, a = G.voice === 'amova' ? (G.a || G.ready) : null;
  if (a && isFinite(a.duration) && a.duration > 0) { const f = Math.min(1, (a.currentTime || 0) / a.duration); return { f, now: a.currentTime, dur: a.duration, at: f * AGP.total }; }
  let at = AGP.pos; const c = AGP.cur; if (c && G.on && !G.paused) at = Math.max(at, c.base + Math.min(c.len, c.b + (performance.now() - (c.tb || c.t0)) / 1000 * AGP.cps * AGP.rate));
  const dur = AGP.total / (AGP.cps * AGP.rate); return { f: Math.min(1, at / AGP.total), now: at / (AGP.cps * AGP.rate), dur, at }; }
function agChAt(at) { let k = 0; AGP.ch.forEach((c, i) => { if (at >= c.o - .5) k = i; }); return k; }
function agTick() { AGP.raf = 0; const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show || !AGP.ch.length) return; const st = agState(), pc = (st.f * 100).toFixed(2) + '%';
  const i = el.querySelector('.agtrack i'), b = el.querySelector('.agtrack b'); if (i) i.style.width = pc; if (b) b.style.left = pc; const tr = el.querySelector('.agtrack'); if (tr) tr.setAttribute('aria-valuenow', Math.round(st.f * 100));
  const now = el.querySelector('.agnow'), dur = el.querySelector('.agdur'), k = agChAt(st.at), nm = el.querySelector('.agtime em'); if (now) now.textContent = agFmt(st.now); if (dur) dur.textContent = agFmt(st.dur); if (nm && nm.dataset.k !== String(k)) { nm.dataset.k = k; nm.textContent = AGP.ch[k].n; }
  el.querySelectorAll('.agchips button').forEach((x, j) => { const on = j === k, dn = j < k; if (x.classList.contains('on') !== on) { x.classList.toggle('on', on); if (on && GUIDE.on) x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } x.classList.toggle('done', dn); });
  if (GUIDE.on && !GUIDE.paused) AGP.raf = requestAnimationFrame(agTick); else AGP.raf = setTimeout(agTick, 500); }
function agKick() { if (AGP.raf) { cancelAnimationFrame(AGP.raf); clearTimeout(AGP.raf); } AGP.raf = requestAnimationFrame(agTick); }
const _agRender2 = renderGuide;
renderGuide = function () { _agRender2(); const el = $('#guideBar'), G = GUIDE; if (!el || el.hidden || !G.show || G.busy || !G.text) return; agPrep(); if (!AGP.ch.length) return;
  const marks = AGP.ch.slice(1).map(c => `<s style="left:${(c.o / AGP.total * 100).toFixed(2)}%"></s>`).join('');
  el.querySelector('.gbar')?.insertAdjacentHTML('afterend', `<div class="agprog"><div class="agtrack" data-agseek role="slider" tabindex="0" aria-label="Where you are in the guide" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">${marks}<i></i><b></b></div><div class="agtime"><span class="agnow">0:00</span><em data-k="">${esc(AGP.ch[0].n)}</em><span class="agdur">0:00</span></div></div>`
    + (AGP.ch.length > 1 ? `<div class="agchips" role="list" aria-label="Chapters">${AGP.ch.map((c, j) => `<button role="listitem" data-agch="${j}"><span>${j + 1}</span>${esc(c.n)}</button>`).join('')}</div>` : ''));
  const tx = el.querySelector('.gtext'); if (tx && AGP.ch.length > 1) { const tail = [...tx.childNodes].filter(n => n.nodeType === 1); tx.innerHTML = AGP.ch.map(c => `<span class="agcht">${esc(c.n)}</span>${esc(c.t)}\n`).join(''); tail.forEach(n => tx.appendChild(n)); }
  agKick(); };
function agJump(at) { const G = GUIDE; agPrep(); at = Math.max(0, Math.min(AGP.total - 1, at)); const i = agChAt(at), c = AGP.ch[i]; let s = 0; c.off.forEach((o, j) => { if (c.o + o <= at + .5) s = j; });
  const a = G.voice === 'amova' ? (G.a || G.ready) : null;
  if (a) { const go = () => { if (isFinite(a.duration)) a.currentTime = a.duration * (c.o + c.off[s]) / AGP.total; }; if (G.ready) { G.a = G.ready; G.ready = null; } go(); a.play().catch(() => {}); G.on = true; G.paused = false; }
  else { agSpeak(i, s); G.voice = 'device'; G.on = true; G.paused = false; }
  renderGuide(); }
window.addEventListener('click', e => { const G = GUIDE; if (!G.show) return;
  const ch = e.target.closest('#guideBar [data-agch]'); if (ch) { e.preventDefault(); e.stopImmediatePropagation(); agPrep(); const c = AGP.ch[+ch.dataset.agch]; if (c) agJump(c.o); return; }
  const sk = e.target.closest('#guideBar [data-agseek]'); if (sk) { e.preventDefault(); e.stopImmediatePropagation(); const r = sk.getBoundingClientRect(); agJump((e.clientX - r.left) / r.width * AGP.total); return; }
  const k = e.target.closest('#guideBar [data-gctl]')?.dataset.gctl; if (!k || G.voice !== 'device') return;
  if (k === 'pause') { e.preventDefault(); e.stopImmediatePropagation(); AGP.tok++; AGP.pos = agState().at; AGP.cur = null; try { speechSynthesis.cancel(); } catch (x) {} G.paused = true; renderGuide(); return; }
  if (k === 'play' && G.paused) { e.preventDefault(); e.stopImmediatePropagation(); agSpeak(AGP.i, AGP.s); G.paused = false; G.on = true; renderGuide(); return; }
  if (k === 'play' && !G.on && G.text) { e.preventDefault(); e.stopImmediatePropagation(); agSpeak(0, 0); G.on = true; renderGuide(); } }, true);
window.addEventListener('keydown', e => { const t = e.target.closest?.('#guideBar [data-agseek]'); if (!t || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const st = agState(), c = agChAt(st.at); agJump(AGP.ch[Math.max(0, Math.min(AGP.ch.length - 1, c + (e.key === 'ArrowRight' ? 1 : -1)))].o); });
// paid feature (owner, Dec 23): the Audio Guide comes with Trip Pass and Pro; free travellers try a few guides a day, then see the plans
const agPaid = () => { try { return !!proNow(); } catch (e) { return false; } };
const agFreeLeft = () => { let g; try { g = JSON.parse(localStorage.getItem(GDAY_KEY) || '{}'); } catch (e) { g = {}; } const d = new Date().toISOString().slice(0, 10); return Math.max(0, GUIDE_FREE - (g.d === d ? (g.ids || []).length : 0)); };
const _agDec = agDecorate;
agDecorate = function () { _agDec.apply(this, arguments); if (agPaid()) return; const k = $('#exList .agpack'); if (!k || k.dataset.free) return; k.dataset.free = 1; const n = agFreeLeft();
  const b = k.querySelector('.agm b'); if (b) b.insertAdjacentHTML('beforeend', ' <span class="agtier">Trip Pass · Pro</span>');
  const sm = k.querySelector('.agm small'); if (sm) sm.textContent = sm.textContent.replace(/ Tap the headphones.*$/, '') + ` Try ${n ? n + ' free today' : 'them with Trip Pass or Pro'}.`;
  const bt = k.querySelector('[data-agpack]'); if (bt) { bt.classList.remove('on'); bt.textContent = 'Get all guides'; } };
const _agRender3 = renderGuide;
renderGuide = function () { _agRender3(); const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show || agPaid()) return; const a = el.querySelector('.agadd'); if (a) { a.classList.remove('on'); a.textContent = 'Get every guide with Trip Pass or Pro'; a.dataset.agpay = 1; }
  if (!GUIDE.busy) el.insertAdjacentHTML('beforeend', `<div class="agleft">${agFreeLeft()} of ${GUIDE_FREE} free guides left today</div>`); };
window.addEventListener('click', e => { if (agPaid()) return; const t = e.target.closest('[data-agpack], [data-agadd]'); if (!t) return; e.preventDefault(); e.stopImmediatePropagation(); openPaywall('guide'); }, true);
window.addEventListener('change', e => { if (agPaid()) return; const t = e.target.closest('[data-agp]'); if (!t) return; e.stopImmediatePropagation(); t.checked = !t.checked; openPaywall('guide'); }, true);
'''

JS_MOODS = r'''
// narrators matched to the place (live Dec 29 on Hamid's OK): the checked guide's story script with voice cues goes to the server with the kind of place,
// and the server picks the narrator. The words on screen and the phone voice keep the plain script.
const AG_NARR = { epic: 'George', sacred: 'Lily', lively: 'Chris', art: 'Alice', nature: 'Brian' }, AG_TTS = {};
const _agText2 = guideText;
guideText = async function (p) { const out = await _agText2(p); if (out && out.checked) { const e = agFind(p), g = e ? await agLoad(e) : null; if (g) { AG_TTS[out.text] = { tts: g.tts || '', mood: g.mood || '' }; if (GUIDE.id === p.id) GUIDE.agMood = g.mood || ''; } } else if (GUIDE.id === p?.id) GUIDE.agMood = ''; return out; };
const _agApi = apiFetch;
apiFetch = function (path, init, ms) { if (path === '/guide/audio' && init && typeof init.body === 'string') { try { const b = JSON.parse(init.body), x = AG_TTS[b.text]; if (x && x.mood) { if (x.tts) b.text = x.tts; b.mood = x.mood; init = { ...init, body: JSON.stringify(b) }; } } catch (e) {} } return _agApi(path, init, ms); };
const _agRender4 = renderGuide;
renderGuide = function () { _agRender4(); const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show) return;
  if (GUIDE.voice === 'amova') el.querySelectorAll('.gmid small span').forEach(s => { if (s.textContent === 'Amova voice') s.textContent = 'Narrated by ' + (AG_NARR[GUIDE.agMood] || 'George'); else if (s.textContent === 'AI narration') s.textContent = 'AI voice'; });
  const up = el.querySelector('.gup'); if (up) up.textContent = 'Hear it narrated with Trip Pass or Pro'; };
'''


def convert(s, player=False, moods=False):
    idx, v = index()
    if JS_AT not in s:
        sys.exit('audioguide: marker not found: ' + JS_AT)
    i = s.index('</style>')
    s = s[:i] + CSS + (CSS_PLAYER if player else '') + s[i:]
    js = (JS + (JS_PLAYER if player else '') + (JS_MOODS if moods else '')).replace('__AG_IDX__', json.dumps(idx, separators=(',', ':'), ensure_ascii=False)).replace('__AG_V__', v)
    return s.replace(JS_AT, js + JS_AT, 1)


if __name__ == '__main__':
    idx, v = index()
    print(len(idx), 'guides, version', v)
