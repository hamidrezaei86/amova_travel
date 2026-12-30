"""Dec 23 2026 review round (Hamid's call): staging only until the owner says to put it live.
1. Minimal look: no solid outlines around cards, chips and badges; surfaces are told apart by tone and a soft shadow.
2. Side panel: a collapse button (map only, with a tab to reopen it) and, on a computer, an edge to drag its width (remembered).
3. Settings icon: four cleaner options to pick from (a picker on staging).
4. Trip checklist: one sheet of real paper (texture, ruled lines, margin line, pen ticks, soft shadow).
5. Wide side panel (owner's ask, Dec 29): hotels go from one column to two and places from two to three to four as the panel widens.
   The columns follow the room the list really has (container queries), on computers only; phones keep their layout."""

CSS = r'''
/* ===== review Dec 23 (staging) ===== */
/* 1. minimal: no outlines; tone and a soft shadow separate the surfaces */
#tripBar .tripbar,#budBar>*,.endcard,.citycard,.card,.hcard,.bookban,.wcard,#whoBox .wcard,.bp-tile,.bp-etile,.bp-wt,.dcard,.ti .bx,#planOut .ti:not(.bp-now) .bx,#v-go [class*="stat"]>div,#v-go .statc,.scard,.steps{border-color:transparent!important;border-style:none!important}
.dcard{border-top:4px solid var(--c,var(--bp-teal))!important}
.card,.hcard,.citycard,.wcard,.dcard,.bp-tile,.bp-etile,.endcard,.ti .bx,.scard{box-shadow:0 1px 2px rgba(15,76,82,.04),0 6px 18px -6px rgba(15,76,82,.12)!important}
.bp-tile,.bp-wt{background:var(--bp-cream)!important;box-shadow:none!important}
.pill:not(.on),.chip:not(.on),.tag,.badge,.bp-arr,.hbtns .mini:not(.teal),.cta.ghost,.bp-ghost{border:0!important;background:var(--bp-teal-tint)!important;color:var(--bp-text)!important;box-shadow:none!important}
.hero .hstats span,.hero .hstats .mini{border:0!important;background:rgba(255,255,255,.2)!important}
#body{scrollbar-width:thin}
/* 2. side panel: collapse and resize */
#rvCol{position:absolute;z-index:6;top:50%;transform:translateY(-50%);left:calc(var(--rvw,410px) + 18px);width:22px;height:56px;border:0;border-radius:0 14px 14px 0;background:var(--bp-card,#fff);color:var(--bp-text,#0F4C52);box-shadow:4px 0 14px -4px rgba(15,76,82,.25);cursor:pointer;display:grid;place-items:center;padding:0;transition:left .28s ease}
#rvCol svg{width:14px;height:14px;transition:transform .28s ease}
#rvGrip{position:absolute;z-index:6;top:40px;bottom:40px;left:calc(var(--rvw,410px) + 14px);width:10px;cursor:ew-resize;touch-action:none}
#rvGrip::after{content:"";position:absolute;left:4px;top:50%;height:36px;margin-top:-18px;width:2px;border-radius:2px;background:rgba(15,76,82,.0);transition:background .2s}
#rvGrip:hover::after,body.rvdrag #rvGrip::after{background:rgba(15,76,82,.35)}
body.rvdrag{cursor:ew-resize;user-select:none}
@media (min-width:821px){
  #panel{width:var(--rvw,410px)!important;transition:transform .28s ease,opacity .2s ease}
  body.rvcol #panel{transform:translateX(calc(-100% - 24px));opacity:0;pointer-events:none}
  body.rvcol #rvCol{left:0;border-radius:0 14px 14px 0}
  body.rvcol #rvCol svg{transform:rotate(180deg)}
  body.rvcol #rvGrip{display:none}
}
@media (max-width:820px){#rvCol,#rvGrip{display:none}}
/* 5. wide side panel: more columns */
@media (min-width:821px){
  #exList,#stayList{container-type:inline-size}
  #stayList .hgrid{margin-bottom:-14px}   /* the last card's own margin; a container keeps it inside */
  @container (min-width:450px){#exList .grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
  @container (min-width:565px){#exList .grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 8px}}
  @container (min-width:450px){#exList .card .t>b{overflow-wrap:anywhere;-webkit-line-clamp:3}#exList .card .t>small{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.35;overflow-wrap:anywhere}}   /* narrower cards: a long name may take three rows and the line under it two */
  @container (min-width:535px){
    #stayList .hgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 12px;grid-auto-flow:row dense;margin-bottom:0}
    #stayList .hgrid>.hcard{margin:0;display:flex;flex-direction:column;min-width:0}
    #stayList .hgrid>.skel{margin:0!important}
    #stayList .hgrid>.hcard>.himg{flex:none}
    #stayList .hgrid>.bp-mate>.himg{height:184px}   /* level with the photo beside it, which has the "Best match" or "Your stay pass" band above */
    #stayList .hgrid>.hcard>.hb>.hfit{align-self:flex-start}
    #stayList .hgrid>.cmprow{align-self:start}
    #stayList .hgrid .hrate em{margin-left:0;margin-right:0}
    #stayList .hgrid>.hcard>.hb{flex:1;display:flex;flex-direction:column;overflow-wrap:anywhere;min-width:0}
    #stayList .hgrid>.hcard>.hb>.hbtns{margin-top:auto;padding-top:10px}
    /* the strip about the whole list goes under the first pair; what it says about one hotel is on that hotel's card already */
    #stayList .hgrid>.bp-tiles{grid-column:1/-1;margin:0;grid-template-columns:repeat(2,minmax(0,1fr))!important}
    #stayList .hgrid>.bp-tiles>.own{display:none}
    #stayList .hgrid>.bp-tiles>.wide{grid-column:auto}
  }
}
/* 3. settings icon picker (staging only) */
#rvIco{position:fixed;z-index:20;right:16px;top:70px;display:flex;gap:6px;align-items:center;background:#fff;border-radius:999px;padding:6px 8px 6px 12px;box-shadow:0 10px 30px rgba(15,76,82,.22);font:700 12px Manrope,sans-serif;color:#0F4C52}
#rvIco button{width:36px;height:36px;border-radius:50%;border:0;background:var(--bp-teal-tint,#E2F3F1);color:#0F4C52;display:grid;place-items:center;cursor:pointer;position:relative}
#rvIco button.on{background:#0F4C52;color:#fff}
#rvIco button i{position:absolute;bottom:-3px;right:-3px;font:800 9px Manrope,sans-serif;font-style:normal;background:#EE6A50;color:#fff;border-radius:8px;padding:1px 4px}
#rvIco .x{background:none;width:24px;height:24px;color:#5B7176}
#gear svg{stroke:currentColor}
/* 4. trip checklist on paper */
html body #checkSheet #checkIn .rvpaper{position:relative;margin:14px 2px 8px;padding:26px 18px 22px 58px;border-radius:4px 4px 10px 10px;color:#1f3b3e;
  background:
    linear-gradient(90deg,transparent 44px,rgba(238,106,80,.45) 44px,rgba(238,106,80,.45) 45.5px,transparent 45.5px),
    repeating-linear-gradient(180deg,transparent 0 33px,rgba(27,156,148,.22) 33px 34px),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .45  0 0 0 0 .38  0 0 0 0 .25  0 0 0 .07 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"),
    #FFFCF4;
  background-position:0 0,0 18px,0 0,0 0;
  box-shadow:0 1px 1px rgba(80,60,30,.08),0 12px 28px -8px rgba(80,60,30,.28),inset 0 0 40px rgba(180,150,100,.08)}
html body #checkSheet #checkIn .rvpaper::before{content:"";position:absolute;left:16px;top:22px;bottom:22px;width:12px;background:radial-gradient(circle,var(--bp-cream,#FBF5EC) 5px,rgba(80,60,30,.18) 5.5px,transparent 6.5px) 0 0/12px 120px repeat-y}
html body #checkSheet #checkIn .rvpaper>.lbl{font:700 22px/1 "Caveat",cursive!important;color:#B23A22!important;text-transform:none!important;letter-spacing:0!important;margin:14px 0 4px!important}
html body #checkSheet #checkIn .rvpaper>.lbl:first-child{margin-top:0!important}
html body #checkSheet #checkIn .rvpaper .chk{background:none!important;box-shadow:none!important;border:0!important;border-radius:0!important;margin:0!important;padding:5px 0 6px!important;gap:12px!important;min-height:34px}
html body #checkSheet #checkIn .rvpaper .chk b{font-weight:600!important;color:#1f3b3e!important}
html body #checkSheet #checkIn .rvpaper .chk small{color:#5d6f70!important}
html body #checkSheet #checkIn .rvpaper .chk input[type=checkbox]{width:20px!important;height:20px!important;border:1.8px solid #3c5b5e!important;border-radius:3px 5px 4px 6px!important;background:transparent!important;transform:rotate(-2deg);margin-top:1px!important}
html body #checkSheet #checkIn .rvpaper .chk input[type=checkbox]:checked{background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3.5 12.8c2.4 1.6 3.8 3.4 5.2 6.2C11.8 11.4 16 6.4 22 2.8' fill='none' stroke='%231B6FA8' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") 2px -3px/24px no-repeat!important;border-color:#3c5b5e!important}
html body #checkSheet #checkIn .rvpaper .chk.done b{text-decoration:none!important;color:#7d8c8c!important;background:linear-gradient(180deg,transparent 52%,rgba(27,111,168,.55) 52%,rgba(27,111,168,.55) 62%,transparent 62%) no-repeat 0 0/100% 100%}
html[data-theme="dark"] body #checkSheet #checkIn .rvpaper{filter:brightness(.92)}
html body #checkSheet #checkIn .rvpaper a{color:#0F7A74!important}
html[data-theme="dark"] .pill:not(.on),html[data-theme="dark"] .chip:not(.on),html[data-theme="dark"] .tag,html[data-theme="dark"] .badge,html[data-theme="dark"] .cta.ghost,html[data-theme="dark"] .bp-ghost{background:rgba(220,240,240,.08)!important;color:#EAF4F2!important}
html[data-theme="dark"] #rvCol{background:#173A37;color:#EAF4F2}

/* 1b. no outlines, made to win over the theme rules (light and dark); found in QC on staging Dec 23 */
html body .steps,html body .tripbar,html body .tbname,html body .mini,html body .pill,html body #q.input,html body #panel .card,html body #panel .card.on,html body .add,html body .tourbox,html body a.mini,html body .cta{border-color:transparent!important}
html body .pill:not(.on),html body .mini:not(.teal):not(.coral),html body .tbname,html body .add{border:0!important;box-shadow:none!important}
html body .pill:not(.on),html body .mini:not(.teal):not(.coral){background:#E3F4F2!important;color:#0F4C52!important}
html body #q.input{border:0!important;box-shadow:none!important;background:#EEF6F4!important}
html body #panel .card,html body .tourbox,html body .tripbar{border:0!important;box-shadow:0 1px 2px rgba(15,76,82,.05),0 8px 20px -8px rgba(15,76,82,.16)!important}
html body #panel .card.on{border:0!important;box-shadow:0 8px 22px -8px rgba(15,122,116,.35)!important}
html body .steps{border:0!important}
html[data-theme="dark"] body .pill:not(.on),html[data-theme="dark"] body .mini:not(.teal):not(.coral){background:rgba(220,240,240,.08)!important;color:#EAF4F2!important}
html[data-theme="dark"] body #q.input{background:rgba(220,240,240,.06)!important;color:#EAF4F2!important}
html[data-theme="dark"] body #panel .card,html[data-theme="dark"] body .tourbox,html[data-theme="dark"] body .tripbar{background-color:rgba(220,240,240,.05)!important;box-shadow:0 8px 22px -10px rgba(0,0,0,.55)!important}
html[data-theme="dark"] body #panel .card.on{background-color:rgba(92,198,189,.12)!important}
html[data-theme="dark"] body .add,html[data-theme="dark"] body .tbname{background:rgba(220,240,240,.08)!important}
#rvIco button,html[data-theme="dark"] #rvIco button{background:#E3F4F2!important;color:#0F4C52!important}
#rvIco button.on,html[data-theme="dark"] #rvIco button.on{background:#0F4C52!important;color:#fff!important}
html[data-theme="dark"] #rvIco{background:#173A37;color:#EAF4F2}
@media (max-width:820px){#rvIco{top:auto;bottom:calc(150px + env(safe-area-inset-bottom));right:50%;transform:translateX(50%)}}
'''

JS = r'''
// ===== review Dec 23 (staging): side panel collapse + resize, settings icon options, paper checklist =====
(function () {
  const P = document.getElementById('panel'); if (!P) return;
  const W0 = +localStorage.getItem('amova.panelW') || 410, clampW = w => Math.max(340, Math.min(640, Math.round(w)));
  // when a new width moves cards to other rows, the card the traveller was looking at stays where it is on the screen: the hotel whose prices are open, or else the first card in full view
  const B = document.getElementById('body'), LISTS = '#exList .card,#exList .row,#stayList .hcard'; let hold = null;
  const grab = () => { hold = null; if (!B || B.scrollTop < 8) return; const t = B.getBoundingClientRect(), L = [...B.querySelectorAll(LISTS)].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.height && r.bottom > t.top + 40 && r.top < t.bottom - 40);
    const o = L.find(([e]) => e.querySelector('.hcmp')) || L.find(([, r]) => r.top >= t.top - 4) || L[0]; if (o) hold = { el: o[0], y: o[1].top - t.top }; };
  const keep = () => { if (hold && hold.el.isConnected) B.scrollTop += hold.el.getBoundingClientRect().top - B.getBoundingClientRect().top - hold.y; };
  const setW = w => { document.documentElement.style.setProperty('--rvw', clampW(w) + 'px'); keep(); const gp = document.getElementById('rvGrip'); if (gp) gp.setAttribute('aria-valuenow', String(clampW(w))); };
  setW(W0);
  const col = document.createElement('button'); col.id = 'rvCol'; col.type = 'button'; col.title = 'Hide the panel'; col.setAttribute('aria-label', 'Hide the panel'); col.setAttribute('aria-expanded', 'true');
  col.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  const grip = document.createElement('div'); grip.id = 'rvGrip'; grip.title = 'Drag to resize'; grip.setAttribute('role', 'separator'); grip.setAttribute('aria-orientation', 'vertical'); grip.setAttribute('aria-label', 'Panel width'); grip.setAttribute('aria-valuemin', '340'); grip.setAttribute('aria-valuemax', '640'); grip.setAttribute('aria-valuenow', String(Math.round(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rvw')) || 410))); grip.tabIndex = 0;
  P.after(col, grip);
  const refit = () => { try { map && map.resize(); } catch (e) {} };
  const setCol = on => { document.body.classList.toggle('rvcol', on); col.title = on ? 'Show the panel' : 'Hide the panel'; col.setAttribute('aria-label', col.title); col.setAttribute('aria-expanded', String(!on)); localStorage.setItem('amova.panelCol', on ? '1' : ''); setTimeout(refit, 300); };
  col.onclick = () => setCol(!document.body.classList.contains('rvcol'));
  if (localStorage.getItem('amova.panelCol') === '1' && matchMedia('(min-width:821px)').matches) setCol(true);
  let sx = 0, sw = 0, kT = 0;
  grip.addEventListener('pointerdown', e => { sx = e.clientX; sw = P.offsetWidth; grip.setPointerCapture(e.pointerId); document.body.classList.add('rvdrag'); P.style.transition = 'none'; grab(); if (B) B.style.overflowAnchor = 'none'; });
  grip.addEventListener('pointermove', e => { if (!document.body.classList.contains('rvdrag')) return; setW(sw + e.clientX - sx); });
  const end = () => { if (!document.body.classList.contains('rvdrag')) return; document.body.classList.remove('rvdrag'); P.style.transition = ''; hold = null; if (B) B.style.overflowAnchor = ''; localStorage.setItem('amova.panelW', clampW(P.offsetWidth)); refit(); };
  grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  grip.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); if (!hold) grab(); clearTimeout(kT); kT = setTimeout(() => { hold = null; }, 900); setW(P.offsetWidth + (e.key === 'ArrowRight' ? 20 : -20)); localStorage.setItem('amova.panelW', clampW(P.offsetWidth)); });
  // settings icon: four options
  const I = {
    A: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
    B: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.85 1.85M16.65 16.65l1.85 1.85M5.5 18.5l1.85-1.85M16.65 7.35l1.85-1.85"/></svg>',
    C: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.2"/><circle cx="12" cy="10" r="3.2"/><path d="M6.2 18.6c1.3-2.4 3.4-3.6 5.8-3.6s4.5 1.2 5.8 3.6"/></svg>',
    D: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke-width="2" stroke-linecap="round"><path d="M4.5 7h15M4.5 12h15M4.5 17h9"/></svg>' };
  const g = document.getElementById('gear'), cur0 = localStorage.getItem('amova.rvIcon') || 'A';
  const pick = k => { if (g) g.innerHTML = I[k]; localStorage.setItem('amova.rvIcon', k); bar && bar.querySelectorAll('[data-ri]').forEach(b => b.classList.toggle('on', b.dataset.ri === k)); };
  const bar = document.createElement('div'); bar.id = 'rvIco'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Settings icon options');
  bar.innerHTML = 'Settings icon' + Object.keys(I).map(k => `<button type="button" data-ri="${k}" aria-label="Option ${k}">${I[k].replace('width="20" height="20"', 'width="18" height="18" stroke="currentColor"')}<i>${k}</i></button>`).join('') + '<button type="button" class="x" aria-label="Hide these options">✕</button>';
  bar.addEventListener('click', e => { const b = e.target.closest('[data-ri]'); if (b) return pick(b.dataset.ri); if (e.target.closest('.x')) bar.remove(); });
  if (!navigator.webdriver) document.body.appendChild(bar); pick(cur0);   // the picker is for the owner's eyes; automated tests click the screen under it
  // checklist: put the lists on one sheet of paper
  if (!document.querySelector('link[href*="family=Caveat"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&display=swap'; document.head.appendChild(l); }
  if (typeof renderCheck === 'function') { const rc = renderCheck; renderCheck = function () { rc.apply(this, arguments); try { const el = document.getElementById('checkIn'); const items = el.querySelectorAll(':scope > .lbl, :scope > .chk'); if (!items.length) return; const sh = document.createElement('div'); sh.className = 'rvpaper'; items[0].before(sh); items.forEach(n => sh.appendChild(n)); } catch (e) {} }; }
})();
'''

CARD = [   # the larger map card: one flowing piece and a faint "Source: ..." line (owner's pick, Dec 23 call)
    ("Text from <a href=\"${esc(w.url)}\" target=\"_blank\" rel=\"noopener\">Wikipedia</a> (CC BY-SA)", "Source: <a href=\"${esc(w.url)}\" target=\"_blank\" rel=\"noopener\">Wikipedia</a> · CC BY-SA"),
    ("'History from Amova’s checked audio guide'", "'Source: Amova audio guide'"),
    ("body += `<p class=\"pbsrc\">Description and review summary from Nuitée (LiteAPI)${h.summary ? ', based on the hotel’s recent guest reviews' : ''}.</p>`;", "body += '';"),   # Nuitée's terms ask for no credit line (checked Dec 23), so none
    ("${v.source ? ' · via ' + esc(v.source) : ''}", ""),   # no per-review credit: Nuitée's terms ask for none
    (" · via Google</small></blockquote>", " · Source: Google</small></blockquote>"),
    ('<button class="pbx" data-ppclose aria-label="Close">×</button>', '<button class="pbx" data-ppclose aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'),
]
CARD_CSS = r'''
.ppbig .pbsec{background:none!important;border:0!important;border-radius:0!important;padding:0!important;margin-top:18px!important}
.ppbig .pbchips span{border:0!important;background:var(--bp-teal-tint,#E2F3F1)!important}
.ppbig .pbchips span.sc{background:#1B9C94!important}
.ppbig blockquote{border-left:0!important;background:none!important;padding:0!important;margin:12px 0 0!important;font-style:italic}
.ppbig blockquote small{font-style:normal}
.ppbig .pbsrc{margin:22px 2px 4px!important;font:500 11px/1.4 Manrope,system-ui,sans-serif!important;opacity:.6}
.ppbig .pbsrc a{font-weight:600!important;color:inherit!important}
html[data-theme="dark"] .ppbig .pbchips span:not(.sc){background:#1D3A3E!important}
/* close button: a clean X on a white circle with a soft shadow */
.ppbig .pbx{width:36px!important;height:36px!important;display:grid!important;place-items:center!important;padding:0!important;background:#fff!important;color:#0F4C52!important;box-shadow:0 4px 14px rgba(0,0,0,.18),0 1px 2px rgba(0,0,0,.12)!important;transition:scale .2s ease-out,box-shadow .2s ease-out}
.ppbig .pbx:hover{scale:1.08}
/* card buttons: smooth hover zoom with a slight lift; a press state on touch */
.pprev .ppbtn,.ppbig .pbgo,.ppbig .pbsub2{transition:scale .2s cubic-bezier(.2,.7,.3,1),box-shadow .2s ease-out,background-color .2s ease-out}
@media (hover:hover){.pprev .ppbtn:not([disabled]):hover,.ppbig .pbgo:not([disabled]):hover,.ppbig .pbsub2:hover{scale:1.05;box-shadow:0 8px 20px -6px rgba(238,106,80,.55)}
  .pprev .ppbtn.on:not([disabled]):hover,.ppbig .pbgo.on:not([disabled]):hover{box-shadow:0 8px 20px -6px rgba(15,122,116,.4)}}
.pprev .ppbtn:not([disabled]):active,.ppbig .pbgo:not([disabled]):active,.ppbig .pbsub2:active,.ppbig .pbx:active{scale:.96}
/* reduced motion (Dec 23): keep the small hover zoom and colour fades, short and calm; nothing slides, flies or spins. A 5% zoom under the pointer is not the kind of motion this setting is for, and the owner's own PC has it on. */
@media (prefers-reduced-motion:reduce){.pprev .ppbtn,.pprev .ppmore,.ppbig .pbgo,.ppbig .pbsub2,.ppbig .pbx,.pill,.mini,.cta,.card,.asktip,#askTop,#rvIco button{transition-property:scale,background-color,color,box-shadow,opacity!important;transition-duration:.15s!important;transition-timing-function:ease-out!important}}

/* map card buttons (Dec 23, Hamid): "In your plan" gets a thin sunset-coral outline so its state is clear (the one place an outline is kept); More has no border */
.pprev .ppbtn.on,.ppbig .pbgo.on{box-shadow:inset 0 0 0 1.5px #EE6A50!important}
.pprev .ppmore{border:0!important;background:#E3F4F2!important;color:#0F4C52}
html[data-theme="dark"] .pprev .ppmore{background:#1D3A3E!important;color:#EAF4F2}
.pprev .ppbtn,.pprev .ppmore{transition:scale .2s cubic-bezier(.2,.7,.3,1),box-shadow .2s}
@media (hover:hover){.pprev .ppbtn:not([disabled]):hover,.pprev .ppmore:hover{scale:1.05}}
.pprev .ppbtn:not([disabled]):active,.pprev .ppmore:active{scale:.96}

'''

PAD = ("{ top: 50, left: 450, right: 50, bottom: 50 }", "{ top: 50, left: document.body.classList.contains('rvcol') ? 60 : (document.getElementById('panel')?.offsetWidth || 410) + 40, right: 50, bottom: 50 }")

def convert(s, live=False):
    """live=True (owner's yes Dec 25: "Yes, with icon A"): settings icon A, no picker."""
    js = JS
    if live:
        a = "if (!navigator.webdriver) document.body.appendChild(bar); pick(cur0);"
        if a not in js: raise SystemExit('review23: picker marker not found')
        js = js.replace(a, "pick('A');")
    if PAD[0] not in s:
        raise SystemExit('review23: pad marker not found')
    s = s.replace(PAD[0], PAD[1], 1)
    for a, b in CARD:
        if a not in s:
            raise SystemExit('review23: card marker not found: ' + a[:60])
        s = s.replace(a, b)
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('review23: marker not found')
    i = s.index('</style>')   # the head's style block (the last </style> sits inside a print template in the script)
    s = s[:i] + CSS + CARD_CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]
