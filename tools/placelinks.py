#!/usr/bin/env python3
"""The place's own website and its own ticket page on place cards (owner, Dec 29: "show their website and Buy ticket link
in their card. It should be only from their original website not 3rd parties").

- place-links.json (site root) is a hand-checked list, keyed by English Wikipedia page id, which is the app's `wid`:
  n name, w website, t ticket page (always on the same site as w), b 1 = a visit is reserved, not bought.
  A place that isn't in the list shows no link: automatic sources mix in private sites that only look official.
- Amova's server checks the addresses in turn (server/linkcheck.js); one that is dead or leads to another site is hidden.
- Shown on the small map card, the larger card and the place sheet. Plain links in a new tab: no partner code, no referrer.

Used by build.py: placelinks.convert(page) after pincards and review23 (staging only until the owner says live).
"""
import sys

JS_AT = 'initMap(); let _ws1 = false;'
CLICK_OLD = "if (e.target.closest('button[disabled]')) return; ppOpen(PP); }, true);"
CLICK_NEW = "if (e.target.closest('button[disabled],.plk a')) return; ppOpen(PP); }, true);"
WIKI_OLD = "url: pg.fullurl || '', lang: l }; } catch (e) {} }"
WIKI_NEW = "url: pg.fullurl || '', lang: l, pid: l === 'en' ? pg.pageid : 0 }; } catch (e) {} }"
BIG_OLD = "${chips ? `<div class=\"pbchips\">${chips}</div>` : ''}${body}</div>"
BIG_NEW = "${chips ? `<div class=\"pbchips\">${chips}</div>` : ''}${plkHtml(o)}${body}</div>"

CSS = r'''
/* ===== official website and ticket links on place cards (tools/placelinks.py) ===== */
.plk{display:flex;flex-wrap:wrap;gap:8px}
.plk a{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:36px;box-sizing:border-box;padding:8px 14px;border-radius:999px;background:#E3F4F2;color:#0F4C52!important;font:700 13px/1.1 Manrope,system-ui,sans-serif;text-decoration:none!important;white-space:nowrap;transition:scale .2s cubic-bezier(.2,.7,.3,1),background-color .2s ease-out}
.plk a svg{flex:0 0 auto;width:16px;height:16px;color:#0F7A74}
.plk a:focus-visible{outline:3px solid #1B9C94;outline-offset:2px}
.plk a:active{scale:.97}
@media (hover:hover){.plk a:hover{scale:1.04;background:#D3EDEA}}
.pprev .plk{padding:0 13px 10px}
.pprev .plk a{flex:1 1 auto;min-height:36px;padding:7px 10px;font-size:12.5px;gap:6px}
.ppbig .plk{margin-top:14px}
.ppbig .plk a{min-height:40px;padding:10px 16px}
#placeIn .plk{margin:2px 0 14px}
html[data-theme="dark"] .plk a{background:#1D3A3E;color:#EAF4F2!important}
html[data-theme="dark"] .plk a svg{color:#5ED1C6}
@media (hover:hover){html[data-theme="dark"] .plk a:hover{background:#264A4F}}
@media (prefers-reduced-motion:reduce){.plk a{transition-duration:.15s}}
'''

JS = r'''
// ===== official website and ticket links on place cards (tools/placelinks.py) =====
const PLK_V = '1', PLK = { on: null, all: null };   // all: page id -> { n, w, t, b }
function plkLoad() { if (PLK.on) return PLK.on;
  const get = (u, ms) => fetchT(u, ms).then(r => r.ok ? r.json() : null).catch(() => null);
  return (PLK.on = Promise.all([get('place-links.json?v=' + PLK_V, 12000), get(API + '/place-links/off', 4000)]).then(([a, off]) => {
    if (!a?.places) { PLK.on = null; return; }   // offline or an error: no links now, tried again with the next card
    const bad = new Set(off?.off || []), all = {};
    for (const [k, p] of Object.entries(a.places)) { const w = bad.has(p.w) ? '' : p.w, t = p.t && !bad.has(p.t) ? p.t : ''; if (w || t) all[k] = { ...p, w, t }; }
    PLK.all = all; })); }
const plkSafe = u => { try { return new URL(u).protocol === 'https:' ? u : ''; } catch (e) { return ''; } };
const plkNum = w => /^\d+$/.test(String(w || '')) ? String(w) : '';   // places from OpenStreetMap have ids of their own (o123)
const PLK_ID = new WeakMap();   // a stop with no page id: the Wikipedia page found for it by name and spot
function plkOf(x) { return x && x.type !== 'base' && PLK.all?.[String(plkNum(x.wid) || PLK_ID.get(x) || '')] || null; }
const PLK_I = { w: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9s1.3-6.5 3.9-9z"/></svg>',
  t: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1.6a1.9 1.9 0 0 0 0 3.8v1.6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1.6a1.9 1.9 0 0 0 0-3.8z"/><path d="M14.5 7v1.5M14.5 11.25v1.5M14.5 15.5V17"/></svg>' };
const plkSay = t => { if (typeof LX !== 'undefined' && LX) return LX.text?.[t] || t; const L = typeof I18N === 'object' && I18N[t], i = ['fr', 'es', 'fa', 'ar'].indexOf(LANG); return L && i >= 0 && L[i] || t; };   // the link's words with the place's name, for screen readers
function plkRow(p) { if (!p) return ''; const a = (u, i, t) => (u = plkSafe(u)) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(plkSay(t) + ': ' + p.n)}">${PLK_I[i]}<span>${t}</span></a>` : '';
  const h = a(p.w, 'w', 'Website') + a(p.t, 't', p.b ? 'Book a visit' : 'Buy ticket'); return h ? `<div class="plk">${h}</div>` : ''; }
function plkHtml(o) { return o?.pk === 'place' ? plkRow(plkOf(ppSrc(o))) : ''; }
// the small map card: the links sit just above its buttons
const _plkCard = pinCard; pinCard = function (o) { const h = _plkCard.apply(this, arguments), l = plkHtml(o); return l ? h.replace('<div class="ppact">', () => l + '<div class="ppact">') : h; };
const plkWait = (o, redo) => { if (PLK.all || o?.pk !== 'place') return; plkLoad().then(() => { if (plkHtml(o)) redo(); }); };
// the map puts a new card in its place a moment after it is made: measured before that, it seemed to be at the top left and the map moved the wrong way
const _plkFit = ppFit; ppFit = function () { requestAnimationFrame(() => requestAnimationFrame(() => _plkFit())); };
const _plkShow = pinShow; pinShow = function (o) { const r = _plkShow.apply(this, arguments); plkHold(); plkWait(o, () => { ppUpdate(o); ppFit(); }); return r; };
// On a phone the card always hangs above its pin, and is fitted again when it grows (links, a picture or a text that arrives later):
// left to itself a taller card near the top turned under its pin, behind the trip panel.
function plkHold() { if (!popup || !isMobile()) return; const mine = popup, el = mine.getElement(); if (!el || !mine.options) return;
  Object.defineProperty(mine.options, 'anchor', { configurable: true, enumerable: true, get() { const x = map.project(mine.getLngLat()).x, w = el.offsetWidth / 2, W = map.getContainer().clientWidth; return 'bottom' + (x < w ? '-left' : x > W - w ? '-right' : ''); } });
  mine.setOffset(20); if (!window.ResizeObserver) return;
  let h = el.offsetHeight; const ro = new ResizeObserver(() => { if (mine !== popup || !el.isConnected) return ro.disconnect(); if (Math.abs(el.offsetHeight - h) > 1) { h = el.offsetHeight; ppFit(); } }); ro.observe(el); }
// the larger card draws the links itself; when the list comes later they slip in under the name
const _plkOpen = ppOpen; ppOpen = function (o) { const r = _plkOpen.apply(this, arguments);
  plkWait(o, () => { const b = $('#ppIn .pbb'); if (PPB.o !== o || !b || b.querySelector('.plk')) return; (b.querySelector('.pbchips') || b.querySelector('.pbsub') || b.querySelector('h2')).insertAdjacentHTML('afterend', plkHtml(o)); }); return r; };
const _plkWiki = ppWiki; ppWiki = async function (x) { const w = await _plkWiki.apply(this, arguments); if (w?.pid && !plkNum(x.wid)) PLK_ID.set(x, w.pid); return w; };
// the place sheet opened from the plan
const _plkPlace = openPlace; openPlace = function (id) { const r = _plkPlace.apply(this, arguments), p = pById(id);
  const put = () => { const el = $('#placeIn'); if (!p || el.dataset.id !== String(id) || el.querySelector('.plk')) return; const l = plkRow(plkOf(p)); if (l) el.querySelector('h2')?.insertAdjacentHTML('afterend', l); };
  put(); if (!PLK.all) plkLoad().then(put); return r; };
setTimeout(() => (window.requestIdleCallback || setTimeout)(() => plkLoad()), 3000);   // ready before the first card opens
if (typeof I18N === 'object') Object.assign(I18N, { 'Buy ticket': ['Billetterie', 'Entradas', 'خرید بلیت', 'شراء تذكرة'], 'Book a visit': ['Réserver', 'Reservar', 'رزرو بازدید', 'احجز زيارة'] });   // Website is there already
'''


def convert(s):
    def sub(old, new):
        nonlocal s
        if s.count(old) != 1:
            sys.exit('placelinks: marker found %d times: %s' % (s.count(old), old[:70]))
        s = s.replace(old, new, 1)
    sub(CLICK_OLD, CLICK_NEW)
    sub(WIKI_OLD, WIKI_NEW)
    sub(BIG_OLD, BIG_NEW)
    i = s.index('</style>')
    s = s[:i] + CSS + s[i:]
    sub(JS_AT, JS + JS_AT)
    return s
