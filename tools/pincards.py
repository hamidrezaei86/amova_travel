#!/usr/bin/env python3
"""Map pin cards you can act on (staging first; the owner signs off on the look before it goes live).

- The small card on a map pin gets its own button: "Add to plan" on places (or "In your plan", which takes it out
  again with Undo), "Stay here" on hotels (or "Your base").
- Tapping the card opens a larger card: a place gets a short description and a short history (Wikipedia; the
  History part falls back to Amova's checked audio guide), a hotel gets its own description and a summary of what
  its guests say (LiteAPI's analysis of the hotel's real reviews, through Amova's server /hotel-info). Nothing is
  made up: a part with no data says so.
- The larger card ends with "Visit here" (places) or "Stay here" (hotels).

Used by build.py: pincards.convert(page) after the other transforms (staging only until the owner says live).
"""
import sys

JS_AT = 'initMap(); let _ws1 = false;'

CSS = r'''
/* ===== Map card actions and the larger card (tools/pincards.py) ===== */
.pprev.ppx{cursor:pointer}
.pprev.ppx:focus-visible{outline:3px solid #1B9C94;outline-offset:-3px;border-radius:18px}
.pprev .ppact{display:flex;align-items:center;gap:8px;padding:0 13px 13px}
.pprev .ppbtn{flex:1;min-height:38px;border:0;border-radius:999px;padding:9px 12px;font:800 13px/1.1 Manrope,system-ui,sans-serif;background:#EE6A50;color:#fff;cursor:pointer;white-space:nowrap}
.pprev .ppbtn.on{background:#E3F4F2;color:#0F7A74}
.pprev .ppbtn[disabled]{cursor:default}
.pprev .ppmore{flex:0 0 auto;min-height:38px;border:1px solid #D7EEEB;border-radius:999px;padding:9px 13px;font:800 13px/1.1 Manrope,system-ui,sans-serif;background:#fff;color:#0F4C52;cursor:pointer}
.pprev .ppmore span{margin-left:3px}
.pprev .ppmore.wide{flex:1}
#ppSheet .in{padding:0!important;background:#FBF5EC!important;overflow:auto;max-width:520px;border:0!important;box-shadow:0 18px 50px rgba(15,76,82,.28)!important}
#ppSheet .in::before{display:none}
.ppbig{font-family:Manrope,system-ui,sans-serif;color:#0F4C52}
.ppbig .pbimg{position:relative;height:220px;background:#E9F4F2 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-size:54px}
.ppbig .pbimg .haer{position:absolute;left:12px;bottom:12px}
.ppbig .pbx{position:absolute;top:12px;right:12px;width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.94);color:#0F4C52;font:700 22px/1 Manrope,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(15,76,82,.25);z-index:2}
.ppbig .pbb{padding:16px 18px 6px}
.ppbig h2{margin:0;font:800 22px/1.2 Manrope,system-ui,sans-serif;color:#0F4C52}
.ppbig .pbsub{display:block;margin-top:4px;font:700 13px/1.35 Manrope,system-ui,sans-serif;color:#1B9C94}
.ppbig .pbchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.ppbig .pbchips span{background:#fff;border:1px solid #EEE6DA;border-radius:999px;padding:6px 10px;font:700 12.5px/1 Manrope,system-ui,sans-serif;color:#0F4C52}
.ppbig .pbchips span.sc{background:#1B9C94;border-color:#1B9C94;color:#fff}
.ppbig .pbsec{background:#fff;border:1px solid #EEE6DA;border-radius:20px;padding:14px 15px;margin-top:12px}
.ppbig h3{margin:0 0 6px;font:800 14px/1.3 Manrope,system-ui,sans-serif;color:#0F4C52}
.ppbig .pbsec p{margin:0;font:500 14px/1.55 Manrope,system-ui,sans-serif;color:#3D5A60}
.ppbig .pbsec p.none{color:#5D7376;font-style:italic}
.ppbig .pbsk{height:11px;border-radius:6px;background:linear-gradient(90deg,#EEF4F3,#E1EDEB,#EEF4F3);background-size:200% 100%;animation:pbsk 1.2s linear infinite;margin:8px 0}
.ppbig .pbsk.s{width:62%}
@keyframes pbsk{to{background-position:-200% 0}}
.ppbig .pbcat{display:grid;grid-template-columns:1fr 92px 30px;align-items:center;gap:8px;margin:7px 0;font:600 13px/1.2 Manrope,system-ui,sans-serif;color:#3D5A60}
.ppbig .pbcat i{display:block;height:7px;border-radius:4px;background:#E3F4F2;overflow:hidden}
.ppbig .pbcat i b{display:block;height:100%;background:#1B9C94;border-radius:4px}
.ppbig .pbcat em{font-style:normal;font-weight:800;color:#0F4C52;text-align:right}
.ppbig .pbpc{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.ppbig .pbpc ul{margin:0;padding:0;list-style:none}
.ppbig .pbpc li{position:relative;padding-left:20px;margin:5px 0;font:500 13px/1.4 Manrope,system-ui,sans-serif;color:#3D5A60}
.ppbig .pbpc li::before{content:"✓";position:absolute;left:0;top:0;font-weight:800;color:#1B9C94}
.ppbig .pbpc ul.con li::before{content:"–";color:#EE6A50}
.ppbig .pbpc b{display:block;font:800 12px/1.2 Manrope,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.04em;color:#5D7376;margin-bottom:2px}
.ppbig blockquote{margin:10px 0 0;padding:10px 12px;border-left:3px solid #1B9C94;background:#F3FAF9;border-radius:0 12px 12px 0;font:500 13.5px/1.5 Manrope,system-ui,sans-serif;color:#3D5A60}
.ppbig blockquote small{display:block;margin-top:5px;font:700 12px/1.3 Manrope,system-ui,sans-serif;color:#5D7376}
.ppbig .pbsrc{margin:10px 2px 0;font:500 12px/1.45 Manrope,system-ui,sans-serif;color:#5D7376}
.ppbig .pbsrc a{color:#0F7A74;font-weight:700}
.ppbig .pbfoot{position:sticky;bottom:0;display:flex;gap:8px;padding:12px 18px calc(16px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(251,245,236,0),#FBF5EC 30%)}
.ppbig .pbgo{flex:1;min-height:48px;border:0;border-radius:999px;font:800 15px/1 Manrope,system-ui,sans-serif;background:#EE6A50;color:#fff;cursor:pointer;box-shadow:0 6px 16px rgba(238,106,80,.32)}
.ppbig .pbgo.on{background:#E3F4F2;color:#0F7A74;box-shadow:none}
.ppbig .pbsub2{flex:0 0 auto;min-height:48px;display:inline-flex;align-items:center;border:1px solid #D7EEEB;border-radius:999px;padding:0 16px;font:800 14px/1 Manrope,system-ui,sans-serif;background:#fff;color:#0F4C52;text-decoration:none;cursor:pointer}
@media (max-width:520px){.ppbig .pbpc{grid-template-columns:1fr}.ppbig .pbimg{height:190px}}
@media (max-width:820px){.pprev .ppimg{height:100px}.pprev p{-webkit-line-clamp:2}}
html[data-theme="dark"] .pprev .ppmore{background:#1D3A3E;border-color:rgba(220,240,240,.14);color:#EAF4F2}
html[data-theme="dark"] .pprev .ppbtn.on{background:#1D3A3E;color:#5ED1C6}
html[data-theme="dark"] #ppSheet .in{background:#10221F!important}
html[data-theme="dark"] .ppbig,html[data-theme="dark"] .ppbig h2,html[data-theme="dark"] .ppbig h3,html[data-theme="dark"] .ppbig .pbcat em{color:#EAF4F2}
html[data-theme="dark"] .ppbig .pbsub{color:#5ED1C6}
html[data-theme="dark"] .ppbig .pbsec,html[data-theme="dark"] .ppbig .pbchips span:not(.sc),html[data-theme="dark"] .ppbig .pbsub2{background:#14282C;border-color:rgba(220,240,240,.12);color:#EAF4F2}
html[data-theme="dark"] .ppbig .pbsec p,html[data-theme="dark"] .ppbig .pbpc li,html[data-theme="dark"] .ppbig .pbcat,html[data-theme="dark"] .ppbig blockquote{color:#B5C9C6}
html[data-theme="dark"] .ppbig blockquote{background:#1D3A3E}
html[data-theme="dark"] .ppbig .pbcat i{background:#1D3A3E}
html[data-theme="dark"] .ppbig .pbimg{background-color:#1D3A3E}
html[data-theme="dark"] .ppbig .pbsk{background:linear-gradient(90deg,#1D3A3E,#264A4F,#1D3A3E);background-size:200% 100%}
html[data-theme="dark"] .ppbig .pbfoot{background:linear-gradient(180deg,rgba(16,34,31,0),#10221F 30%)}
html[data-theme="dark"] .ppbig .pbgo.on{background:#1D3A3E;color:#5ED1C6}
html[data-theme="dark"] .ppbig .pbsrc a{color:#5ED1C6}
html[data-theme="dark"] .ppbig .pbx{background:rgba(255,255,255,.94)!important;color:#0F4C52!important}
'''

JS = r'''
// ===== Map card actions and the larger card (tools/pincards.py): Add to plan / Stay here on the map card, a larger card with history or guest reviews =====
let PP = null;   // the card shown on the map now
const ppIs = o => o && (o.pk === 'place' || o.pk === 'hotel' || o.pk === 'base');
const ppSrc = o => (o.ref && (o.ref.s || o.ref.p || o.ref.x || o.ref.b)) || o;
function ppHave(o) { const x = ppSrc(o); return S.places.find(q => q.type !== 'base' && q.type !== 'end' && ((x.wid && q.wid === x.wid) || Core.hav(q, x) < 15)) || null; }
function ppIsBase(o) { const x = ppSrc(o); return o.pk === 'base' || basesC().some(b => !b.temp && (Core.hav(b, x) < 60 || sameName(b.name, x.name))); }
// tag each kind of card with what it is, so its buttons know what to do
const _ppSugg = suggInfo; suggInfo = function (s) { const o = _ppSugg.apply(this, arguments); o.pk = 'place'; o.ref = { s }; o.note = ''; return o; };
const _ppPlace = placeInfo; placeInfo = function (p) { const o = _ppPlace.apply(this, arguments); o.pk = 'place'; o.ref = { p }; return o; };
const _ppHotel = hotelInfo; hotelInfo = function (x) { const o = _ppHotel.apply(this, arguments); o.pk = 'hotel'; o.ref = { x }; if (/^(Tap to see it in the list|Your base)$/.test(o.note || '')) o.note = ''; return o; };
const _ppBase = baseInfo; baseInfo = function (b) { const o = _ppBase.apply(this, arguments); o.pk = 'base'; o.ref = { ...(o.ref || {}), b }; o.note = ''; return o; };
const ppCan = () => S.step !== 'go';   // in Go the day is running: the card reads, it doesn't change the plan
function ppActs(o) {
  if (o.pk === 'place' && !ppCan()) return '<div class="ppact"><button class="ppmore wide" data-ppmore>More about this place<span aria-hidden="true">›</span></button></div>';
  if (o.pk === 'place') { const on = !!ppHave(o); return `<div class="ppact"><button class="ppbtn ${on ? 'on' : ''}" data-ppadd aria-label="${on ? 'In your plan. Tap to take it out' : 'Add to plan'}">${on ? '✓ In your plan' : '+ Add to plan'}</button><button class="ppmore" data-ppmore>More<span aria-hidden="true">›</span></button></div>`; }
  const on = ppIsBase(o);
  return `<div class="ppact">${on ? '<button class="ppbtn on" disabled>✓ Your base</button>' : '<button class="ppbtn" data-ppstay>Stay here</button>'}<button class="ppmore" data-ppmore>More<span aria-hidden="true">›</span></button></div>`; }
const _ppCard = pinCard;
pinCard = function (o) { const h = _ppCard.apply(this, arguments); if (!ppIs(o)) return h;
  return h.replace('<div class="pprev"', '<div class="pprev ppx"').replace(/<\/div>$/, ppActs(o) + '</div>'); };
const _ppShow = pinShow; pinShow = function (o) { PP = o || null; const r = _ppShow.apply(this, arguments); ppFit(); return r; };
// on a phone the trip panel covers the lower part of the map: move the map so the whole card, buttons first, sits above it
function ppFit() { const side = () => document.documentElement.classList.contains('emb-side'); if (!map || !popup || !(isMobile() || side())) return; const mine = popup; let tries = 4;   // side: in a chat app the panel is beside the map, not over its lower part
  const place = () => { if (map.isMoving()) return map.once('moveend', place); const el = mine === popup && mine.getElement(); if (!el) return;
    if (side()) { const r = el.getBoundingClientRect(), L = $('#panel').getBoundingClientRect().right + 8, R = innerWidth - 8, B = innerHeight - 34, dx = r.right - r.left > R - L || r.left < L ? r.left - L : r.right > R ? r.right - R : 0, dy = r.top < 52 ? r.top - 52 : r.bottom > B ? r.bottom - B : 0;
      if ((Math.abs(dx) > 2 || Math.abs(dy) > 2) && tries-- > 0) { map.once('moveend', () => requestAnimationFrame(place)); map.panBy([dx, dy], { duration: 250 }); } return; }   // looked at again after the move: the card can turn to the pin's other side on the way
    const r = el.getBoundingClientRect(), pt = $('#panel')?.getBoundingClientRect().top ?? innerHeight, lo = Math.min(pt, innerHeight) - 10, hi = 56;
    const dy = r.bottom > lo ? r.bottom - lo : r.top < hi ? r.top - hi : 0; if (Math.abs(dy) > 2) map.panBy([0, dy], { duration: 250 }); };
  requestAnimationFrame(() => { const el = mine === popup && mine.getElement(); if (!el) return; const pt = $('#panel')?.getBoundingClientRect().top ?? innerHeight;
    if (side()) { place(); let h = el.offsetHeight; const ro = new ResizeObserver(() => { if (mine !== popup || !el.isConnected) return ro.disconnect(); if (el.offsetHeight > h + 2) { h = el.offsetHeight; tries = Math.max(tries, 2); place(); } }); ro.observe(el); return; }   // the photo, text or website row can arrive later and make the card taller
    // the map card doesn't fit above the trip panel: lower the panel to its smallest height first (a tap on a pin means the person is looking at the map)
    if (pt - 66 < el.offsetHeight && typeof SIZES !== 'undefined' && sz !== 0) { sz = 0; $('#panel').style.setProperty('--sheet', SIZES[0]); setTimeout(place, 340); } else place(); }); }
function ppRedraw() { const st = S.step;
  if (st === 'explore') { renderExplore(); drawExplore(false); } else if (st === 'stay') { renderStay(); drawStay(); } else if (st === 'plan') { renderPlan(false); renderBud(); }
  renderFoot(); }
function ppUpdate(o) { if (popup && PP === o && popup.getElement()?.querySelector('.pprev')) popup.setHTML(pinCard(o)); if (PPB.o === o && $('#ppSheet')?.classList.contains('on')) ppFoot(o); }
function ppToggle(o) { if (!ppCan()) return; const have = ppHave(o), x = ppSrc(o);
  if (have) { const k = S.places.indexOf(have); S.places.splice(k, 1); if (have.cat) memLearn('skip', have.cat); changed(); ppRedraw(); toast('Removed ' + have.name, () => { S.places.splice(k, 0, have); changed(); ppRedraw(); ppUpdate(o); }); }
  else { const s = o.ref?.s, rank = s ? SG().indexOf(s) : -1;
    if (!addPlace({ name: x.name, lat: x.lat, lng: x.lng, duration: x.dur || x.duration, priority: rank >= 0 && rank < 8 ? 'must' : 'nice', emoji: x.emoji || o.emoji, img: x.img || o.img || '', wid: x.wid, cat: x.cat })) return ppUpdate(o);
    changed(); if (s) memLearn('pick', s.cat); toast('Added ' + x.name + ' to your plan ✓'); ppRedraw(); }
  ppUpdate(o); }
function ppStay(o) { const x = o.ref?.x; if (!x || ppIsBase(o)) return; setBase(x); ppUpdate(o); }
// ---- the larger card ----
const PPB = { o: null, d: null, back: null };
function ppSheet() { let sh = $('#ppSheet'); if (sh) return sh; document.body.insertAdjacentHTML('beforeend', '<div class="sheet" id="ppSheet" role="dialog" aria-modal="true" aria-label="Place details"><div class="in" id="ppIn"></div></div>'); sh = $('#ppSheet');
  sh.addEventListener('click', e => { if (e.target === sh || e.target.closest('[data-ppclose]')) { e.stopPropagation(); ppClose(); return; }
    if (e.target.closest('[data-ppadd]')) { e.stopPropagation(); ppToggle(PPB.o); return; } if (e.target.closest('[data-ppstay]')) { e.stopPropagation(); ppStay(PPB.o); return; } });
  return sh; }
function ppClose() { $('#ppSheet')?.classList.remove('on'); PPB.o = null; const b = PPB.back; PPB.back = null; try { (b?.isConnected ? b : $('#map'))?.focus?.({ preventScroll: true }); } catch (e) {} }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#ppSheet')?.classList.contains('on')) ppClose(); });
const ppSents = (t, n, max) => { t = String(t || ''); for (let i = 0; i < 4 && /\([^()]*\)/.test(t); i++) t = t.replace(/\s*\([^()]*\)/g, '');   // pronunciations and other asides, nested ones too
  t = t.replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim(); if (!t) return ''; if (/[\u4e00-\u9fff]/.test(t)) { const z = t.match(/[^。！？]+[。！？]+[”’）」]*/g) || [t]; let o = ''; for (const s of z.slice(0, n)) { if ((o + s).length > max / 2 && o) break; o += s; } return o.trim(); }   // Chinese: no space after a full stop, and about half the letters
  const ss = t.match(/[^.!?]+[.!?]+["'\u201d\u2019)\]]*(\s|$)/g) || [t]; if (!t.startsWith(ss[0].trim().slice(0, 12))) return ''; let out = '';   // never start in the middle of a sentence
  for (const s of ss.slice(0, n)) { if ((out + s).length > max && out) break; out += s; } return out.trim(); };
// the page's own title in Chinese, Russian or Italian, from the English page's language links
async function ppLocal(x, l) { try { const j = await (await fetchT(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=langlinks&lllang=${l}&${/^\d+$/.test(String(x.wid || '')) ? 'pageids=' + (+x.wid) : 'titles=' + encodeURIComponent(x.name)}`, 10000)).json(); return Object.values(j.query?.pages || {})[0]?.langlinks?.[0]?.['*'] || ''; } catch (e) { return ''; } }
const PPW = {};
function ppWiki(x) { const k = (x.wid || '') + '|' + x.name; if (PPW[k]) return PPW[k];
  return (PPW[k] = (async () => { const ls = [...new Set([AMOVA_LANGS[LANG] ? LANG : 'en', 'en'])];
    for (const l of ls) { const q = l === 'en' && /^\d+$/.test(String(x.wid || '')) ? 'pageids=' + (+x.wid) : 'titles=' + encodeURIComponent((l === 'zh' || l === 'ru' || l === 'it') && await ppLocal(x, l) || x.name) + (l === 'zh' ? '&variant=zh-cn' : '');
      try { const j = await (await fetchT(`https://${l}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&${q}&prop=extracts%7Cinfo%7Ccoordinates&inprop=url&colimit=1&explaintext=1&exsectionformat=wiki`, 10000)).json();
        const pg = Object.values(j.query?.pages || {})[0]; if (!pg || 'missing' in pg || !pg.extract || /may refer to:?\s*$/m.test(pg.extract.slice(0, 400))) continue;
        const co = pg.coordinates?.[0], byId = q.startsWith('pageids'); if (co ? Core.hav({ lat: co.lat, lng: co.lon }, x) > 1500 : !byId) continue;   // a page found by name counts only when Wikipedia places it here
        const intro = pg.extract.split(/\n==[^=]/)[0], m = pg.extract.match(/\n==\s*(History|Histoire|Historia|Storia|История|历史|歷史|تاریخچه|تاریخ|تاريخ)[^=\n]*==\s*\n([\s\S]*?)(?=\n==[^=]|$)/i);
        const hist = m ? m[2].replace(/^=+[^=\n]+=+\s*$/gm, '') : '';
        return { about: ppSents(intro, 3, 520), history: ppSents(hist, 3, 560), url: pg.fullurl || '', lang: l }; } catch (e) {} }
    return null; })().then(r => { if (!r && !navigator.onLine) delete PPW[k]; return r; })); }
async function ppGuideHistory(x) { try { if (LANG !== 'en' || typeof agFind !== 'function') return ''; const e = agFind({ ...x, city: x.city || cur()?.id }); if (!e) return ''; const g = await agLoad(e); if (!g?.script) return '';
  const ps = g.script.split(/\n\s*\n/).slice(1), score = p => (p.match(/\b(century|centuries|built|founded|BC|AD|emperor|king|queen|pope|rebuilt|ruled|years? ago|medieval|ancient)\b/gi) || []).length;
  const best = ps.sort((a, b) => score(b) - score(a))[0] || ''; return score(best) ? ppSents(best, 3, 560) : ''; } catch (e) { return ''; } }
const PPH = {};
function ppHotelData(x) { const k = (+x.lat).toFixed(4) + ',' + (+x.lng).toFixed(4) + '|' + x.name; if (PPH[k]) return PPH[k];
  return (PPH[k] = fetchT(`${API}/hotel-info?v=3&lat=${(+x.lat).toFixed(5)}&lng=${(+x.lng).toFixed(5)}&name=${encodeURIComponent(x.name || '')}`, 15000).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => { if (!j.found) delete PPH[k]; return j; })); }
const ppSk = '<div class="pbsk"></div><div class="pbsk"></div><div class="pbsk s"></div>';
function ppFoot(o) { const f = $('#ppIn .pbfoot'); if (!f) return; f.innerHTML = ppFootHtml(o); }
function ppFootHtml(o) { const x = ppSrc(o);
  if (o.pk === 'place' && !ppCan()) return ppHave(o) ? '<button class="pbgo on" disabled>✓ In your plan</button>' : '';
  if (o.pk === 'place') { const on = !!ppHave(o); return `<button class="pbgo ${on ? 'on' : ''}" data-ppadd>${on ? '✓ In your plan · Take out' : 'Visit here'}</button>`; }
  const on = ppIsBase(o); return `<button class="pbgo ${on ? 'on' : ''}" ${on ? 'disabled' : 'data-ppstay'}>${on ? '✓ Your base' : 'Stay here'}</button>${o.ref?.x || o.ref?.b ? `<a class="pbsub2" target="_blank" rel="noopener" href="${bookUrl(o.ref?.x || x)}">Book ↗</a>` : ''}`; }
function ppBigHtml(o, d) { const x = ppSrc(o), img = o.img || x.img || x.photos?.[0] || '';
  const bg = img && !/arcgis/.test(img) ? `background-image:url('${esc(img)}')!important` : (o.lat ? aerial(o.lat, o.lng, 18).split(';').map(s => s + '!important').join(';') : '');
  let body = '';
  if (o.pk === 'place') { const w = d?.w;
    body += `<div class="pbsec"><h3>About</h3>${d ? (w?.about ? `<p>${esc(w.about)}</p>` : '<p class="none">We couldn’t find a description of this place yet.</p>') : ppSk}</div>`;
    body += `<div class="pbsec"><h3>History</h3>${d ? (w?.history || d.gh ? `<p>${esc(w?.history || d.gh)}</p>` : '<p class="none">We couldn’t find a short history of this place yet.</p>') : ppSk}</div>`;
    if (d && (w?.about || w?.history || d.gh)) body += `<p class="pbsrc">${w?.about || w?.history ? `Text from <a href="${esc(w.url)}" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA)` : ''}${!w?.history && d.gh ? (w?.about ? ' · ' : '') + 'History from Amova’s checked audio guide' : ''}</p>`; }
  else { const h = d?.h || {}, gr = (o.ref?.x?.reviews || []).filter(v => v.text);
    body += `<div class="pbsec"><h3>About this hotel</h3>${d ? (h.about ? `<p>${esc(h.about)}</p>` : '<p class="none">The hotel’s own description isn’t available yet.</p>') : ppSk}</div>`;
    let rv = '';
    if (d) { const sm = h.summary;
      if (sm?.categories?.length) rv += sm.categories.map(c => `<div class="pbcat"><span>${esc(c.name)}</span><i><b style="width:${Math.max(4, Math.min(100, c.rating * 10))}%"></b></i><em>${c.rating.toFixed(1)}</em></div>`).join('');
      if (sm?.pros?.length || sm?.cons?.length) rv += `<div class="pbpc">${sm.pros?.length ? `<div><b>Guests like</b><ul>${sm.pros.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}${sm.cons?.length ? `<div><b>Guests mention</b><ul class="con">${sm.cons.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}</div>`;
      rv += (h.reviews || []).map(v => `<blockquote>“${esc(v.text)}”<small>${esc(v.who)}${v.country ? ', ' + esc(v.country) : ''}${v.score ? ' · ' + (+v.score).toFixed(0) + '/10' : ''}${v.date ? ' · ' + esc(new Date(v.date + 'T12:00:00Z').toLocaleDateString(typeof LOC !== 'undefined' ? LOC : undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' })) : ''}${v.source ? ' · via ' + esc(v.source) : ''}</small></blockquote>`).join('');
      if (!h.reviews?.length) rv += gr.slice(0, 2).map(v => `<blockquote>“${esc(v.text.slice(0, 220))}${v.text.length > 220 ? '…' : ''}”<small>${esc(v.who || 'A guest')}${v.when ? ' · ' + esc(v.when) : ''} · via Google</small></blockquote>`).join('');
      if (!rv) rv = '<p class="none">No guest reviews are available for this hotel yet.</p>'; }
    body += `<div class="pbsec"><h3>What guests say</h3>${d ? rv : ppSk}</div>`;
    if (d && (h.about || h.summary || h.reviews?.length)) body += `<p class="pbsrc">Description and review summary from Nuitée (LiteAPI)${h.summary ? ', based on the hotel’s recent guest reviews' : ''}.</p>`; }
  const hx = o.ref?.x, rate = hx?.rate && !hx.rate.none ? `${money(hx.rate.night, hx.rate.cur)} per night` : '', hd = d?.h || {};
  const chips = o.pk === 'place' ? '' : [hd.rating ? `<span class="sc">${(+hd.rating).toFixed(1)} / 10</span>` : '', hd.reviewCount ? `<span>${(+hd.reviewCount).toLocaleString()} reviews</span>` : '', rate ? `<span>${esc(rate)}</span>` : '', hx?.walk ? `<span>🚶 ~${Math.max(1, hx.walk)} min to your picks</span>` : ''].filter(Boolean).join('');
  return `<div class="ppbig"><div class="pbimg" style="${bg}">${img ? '' : o.lat ? '<span class="haer">Aerial view</span>' : esc(o.emoji || '📍')}<button class="pbx" data-ppclose aria-label="Close">×</button></div>
    <div class="pbb"><h2>${esc(o.name || '')}</h2>${o.sub ? `<span class="pbsub">${esc(o.sub)}</span>` : ''}${chips ? `<div class="pbchips">${chips}</div>` : ''}${body}</div>
    <div class="pbfoot">${ppFootHtml(o)}</div></div>`; }
async function ppOpen(o) { if (!ppIs(o)) return; const ae = document.activeElement; PPB.back = ae && !ae.closest?.('.pppop') && ae !== document.body ? ae : null; popup?.remove(); const sh = ppSheet(); PPB.o = o; PPB.d = null;
  $('#ppIn').innerHTML = ppBigHtml(o, null); sh.classList.add('on'); $('#ppIn').scrollTop = 0; setTimeout(() => $('#ppIn .pbx')?.focus({ preventScroll: true }), 50);
  const x = ppSrc(o); let d;
  if (o.pk === 'place') { const [w, gh] = await Promise.all([ppWiki(x).catch(() => null), ppGuideHistory(x)]); d = { w, gh: w?.history ? '' : gh }; }
  else { const h = await ppHotelData(o.ref?.x || x); d = { h }; }
  if (PPB.o !== o) return; PPB.d = d; const sc = $('#ppIn').scrollTop; const hadF = $('#ppIn').contains(document.activeElement); $('#ppIn').innerHTML = ppBigHtml(o, d); $('#ppIn').scrollTop = sc; if (hadF) $('#ppIn .pbx')?.focus({ preventScroll: true }); }
// buttons on the map card (the card is inside the map, so these run before the map sees the click)
document.addEventListener('click', e => { const c = e.target.closest('.pppop .pprev.ppx'); if (!c || !PP) return; e.stopPropagation();
  if (e.target.closest('[data-ppadd]')) return ppToggle(PP); if (e.target.closest('[data-ppstay]')) return ppStay(PP); if (e.target.closest('button[disabled]')) return; ppOpen(PP); }, true);
'''


def convert(s):
    if JS_AT not in s:
        sys.exit('pincards: marker not found: ' + JS_AT)
    i = s.index('</style>')
    s = s[:i] + CSS + s[i:]
    return s.replace(JS_AT, JS + JS_AT, 1)
