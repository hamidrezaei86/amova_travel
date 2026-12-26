"""Design round, Dec 26 2026 (staging only until Hamid's yes):
1. Founding traveler card in Settings for early accounts (name is one setting: FOUNDING_TOP), no date, no Billing, no outline.
2. Profile row at the bottom of the side panel: picture or initial, name, email, a small gold star; a tap opens Settings.
   Signed out it reads "Sign up". Collapsed, the picture sits at the bottom of the rail. On a phone it sits at the bottom of the panel.
3. A Send feedback button at the top of the panel, between Ask Amova and Settings (and on the collapsed rail), quieter than Ask Amova.
4. A thank-you note after feedback is stored, with a small soft animation (none with reduced motion), closed by one button.
5. A clear collapse button: a coral circle with a white arrow on the panel's right edge near the top, at the same height when collapsed."""

FOUNDING_TOP = 'Founding traveler'   # Hamid picks: Founding traveler / Early explorer / First class

CSS = r"""
/* 1. founding card */
.memcard.found{background:linear-gradient(135deg,#fbf1dc,#f3e3c0)!important;border:0!important}
html[data-theme="dark"] .memcard.found{background:linear-gradient(135deg,rgba(214,170,80,.22),rgba(214,170,80,.12))!important}
html[data-theme="dark"] .memcard.found .ml{color:#e9c983}
.memcard.found .mi{color:#c9962c}
/* 2. profile row */
#pRow{order:6;display:flex;align-items:center;gap:12px;width:calc(100% - 24px);margin:10px 12px 12px;padding:10px 12px;border:0;border-radius:18px;background:var(--g-tile,rgba(255,255,255,.55));color:var(--g-ink,#0F4C52);font:inherit;text-align:left;cursor:pointer;transition:background-color .2s,transform .2s;flex:none}
#pRow:hover{background:var(--g-tileh,rgba(255,255,255,.75))}
#pRow .pav{flex:none;position:relative;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:#0F4C52;color:#fff;font-weight:700;font-size:15px;overflow:visible}
#pRow .pav img{width:38px;height:38px;border-radius:50%;object-fit:cover;display:block}
#pRow .pstar,#gRail .pstar{position:absolute;right:-3px;bottom:-3px;width:17px;height:17px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 1px 4px rgba(0,0,0,.18)}
#pRow .pstar svg,#gRail .pstar svg{width:11px;height:11px;fill:#d9a22e}
#pRow .ptx{flex:1;min-width:0;display:flex;flex-direction:column}
#pRow .ptx b,#pRow .ptx small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pRow .ptx b{font-size:14.5px}#pRow .ptx small{font-size:12.5px;opacity:.75}
#pRow .pgo{flex:none;opacity:.55}
#pRow.out .pav{background:#EE6A50}
#gRail .gMe{position:relative;width:40px;height:40px;opacity:1!important}
#gRail .gMe .pav{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#0F4C52;color:#fff;font-weight:700;font-size:13px;position:relative}
#gRail .gMe img{width:34px;height:34px;border-radius:50%;object-fit:cover;display:block}
/* 3. feedback button at the top: same size as Settings, quieter than Ask Amova */
#fbTop{width:40px;height:40px;border:0;border-radius:50%;display:grid;place-items:center;cursor:pointer;background:transparent;color:var(--g-ink,#0F4C52);transition:background-color .2s,transform .2s}
#fbTop:hover{background:var(--g-tileh,rgba(255,255,255,.6));transform:scale(1.06)}
#fbTop svg{width:20px;height:20px}
@media (max-width:820px){body>#wsBtn{padding-left:162px!important}}
#fbTop.floatfb{position:fixed;z-index:12;top:max(12px,env(safe-area-inset-top));background:var(--g-tile,rgba(255,255,255,.8));box-shadow:0 4px 14px rgba(0,0,0,.12)}
/* 4. thank-you note */
#fbThanks{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:rgba(10,30,32,.28);opacity:0;transition:opacity .25s ease}
#fbThanks.on{opacity:1}
#fbThanks .tk{width:min(380px,calc(100vw - 40px));padding:30px 26px 22px;border-radius:28px;background:#fffaf2;color:#0F4C52;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.25);transform:translateY(14px) scale(.97);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
html[data-theme="dark"] #fbThanks .tk{background:#15282c;color:#eaf4f2}
#fbThanks.on .tk{transform:none}
#fbThanks .tki{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#ffd9a8,#EE6A50);color:#fff}
#fbThanks .tki svg{width:30px;height:30px;animation:tkbeat 1.6s ease-in-out 2}
@keyframes tkbeat{30%{transform:scale(1.14)}60%{transform:scale(.98)}}
#fbThanks h2{margin:0 0 10px;font-size:22px}
#fbThanks .tk h2,#fbThanks .tk p{color:#0F4C52!important}html[data-theme="dark"] #fbThanks .tk h2,html[data-theme="dark"] #fbThanks .tk p{color:#eaf4f2!important}
#fbThanks p{margin:0 0 20px;font-size:15px;line-height:1.55;opacity:.9}
@media (prefers-reduced-motion:reduce){#fbThanks,#fbThanks .tk{transition:none}#fbThanks .tki svg{animation:none}}
/* 5. collapse button: coral circle on the panel's right edge, near the top (two ids so the glass look's own button style yields) */
@media (min-width:821px){
  html body #panel ~ #rvCol{top:96px!important;transform:none!important;left:calc(var(--rvw,410px) + 18px - 17px)!important;width:34px!important;height:34px!important;border-radius:50%!important;background:#EE6A50!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;color:#fff!important;box-shadow:0 6px 18px rgba(238,106,80,.38)!important;z-index:8!important;transition:left .28s ease,transform .2s ease,background-color .2s}
  html body #panel ~ #rvCol:hover{transform:scale(1.08)!important;background:#e25a40!important}
  html body #panel ~ #rvCol svg{width:16px!important;height:16px!important;stroke:#fff!important}
  html body.rvcol #panel ~ #rvCol{left:86px!important}   /* just outside the rail, clear of its icons */
  html.glass body.rvcol #panel ~ #rvCol{display:grid!important}
  html.glass body.rvcol #gRail .gOpen{display:none}
  html.glass body.rvcol #gRail{top:18px;transform:none}   /* the rail starts where the panel starts, so the coral button sits on its edge */
}
"""

JS = r"""
// ===== design round Dec 26 (staging): founding card, profile row, feedback button + thank-you note, coral collapse button =====
(function () {
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
  const CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/><path d="M8.5 9.5h.01M12 9.5h.01M15.5 9.5h.01"/></svg>';
  // 1. founding card for every signed-in account while there is no charge (the name is one setting)
  try { FOUNDING = { top: '__FOUNDING_TOP__', title: 'Amova Pro', line: 'One of the first to travel with Amova' }; renderPro(); } catch (e) {}
  const signedIn = () => { try { return !!cloudSess(); } catch (e) { return false; } };
  const me = () => (typeof S !== 'undefined' && S.account) || {};
  const av = (cls) => { const a = me(), n = String(a.name || a.email || '?').trim(), ini = (n[0] || '?').toUpperCase();
    return `<span class="pav ${cls || ''}" aria-hidden="true">${a.picture ? `<img src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">` : esc(ini)}<span class="pstar">${STAR}</span></span>`; };
  // 2. profile row
  const P = document.getElementById('panel');
  const row = document.createElement('button'); row.id = 'pRow'; row.type = 'button';
  const paint = () => { const a = me(), on = signedIn();
    row.classList.toggle('out', !on);
    if (on) { const name = String(a.name || '').trim() || String(a.email || '').split('@')[0] || 'Your account';
      row.innerHTML = av() + `<span class="ptx"><b>${esc(name)}</b><small>${esc(a.email || 'Settings')}</small></span><svg class="pgo" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
      row.removeAttribute('aria-label'); row.title = 'Your account and settings'; }
    else { row.innerHTML = `<span class="pav" aria-hidden="true">+</span><span class="ptx"><b>Sign up</b><small>Keep your trips on every device</small></span>`; row.removeAttribute('aria-label'); row.title = ''; }
    const g = document.querySelector('#gRail .gMe'); if (g) g.innerHTML = on ? av() : '<span class="pav" style="background:#EE6A50">+</span>'; };
  row.onclick = () => { if (signedIn()) document.getElementById('gear')?.click(); else if (typeof signInSheet === 'function') signInSheet('account'); else document.getElementById('gear')?.click(); };
  if (P) { P.appendChild(row); paint(); setInterval(paint, 4000); addEventListener('storage', paint); }
  // 3. feedback button at the top
  const g = document.getElementById('gear');
  if (g && !document.getElementById('fbTop')) {
    const b = document.createElement('button'); b.id = 'fbTop'; b.type = 'button'; b.title = 'Send feedback'; b.setAttribute('aria-label', 'Send feedback'); b.innerHTML = CHAT;
    b.onclick = () => (typeof openFeedback === 'function' ? openFeedback() : document.getElementById('fbOpen')?.click());
    g.before(b);
    const place = () => { const gg = document.getElementById('gear'); if (!gg) return;
      if (gg.classList.contains('floatgear')) { if (b.parentElement !== document.body) document.body.appendChild(b); b.classList.add('floatfb'); const ak = document.getElementById('askTop'), r = (ak && ak.classList.contains('floatask') ? ak : gg).getBoundingClientRect(); b.style.left = (r.right + 8) + 'px'; }
      else if (b.classList.contains('floatfb') || b.nextElementSibling !== gg) { gg.before(b); b.classList.remove('floatfb'); b.style.left = ''; } };
    if (typeof placeTabs === 'function') { const pt = placeTabs; placeTabs = function () { pt.apply(this, arguments); place(); }; }
    place(); addEventListener('resize', place);
  }
  // the collapsed rail: feedback beside Settings, and the person's picture at the bottom
  const rail = document.getElementById('gRail');
  if (rail && !rail.querySelector('[data-fb]')) { const set = rail.querySelector('[data-set]');
    const fb = document.createElement('button'); fb.type = 'button'; fb.dataset.fb = ''; fb.dataset.tip = 'Send feedback'; fb.setAttribute('aria-label', 'Send feedback'); fb.innerHTML = CHAT;
    fb.onclick = e => { e.stopPropagation(); typeof openFeedback === 'function' && openFeedback(); };
    set ? set.before(fb) : rail.appendChild(fb);
    const m = document.createElement('button'); m.type = 'button'; m.className = 'gMe'; m.dataset.tip = 'Account'; m.setAttribute('aria-label', 'Your account');
    m.onclick = e => { e.stopPropagation(); row.click(); }; rail.appendChild(m); paint(); }
  // 4. thank-you note, only once the message is stored (openFeedback calls this after the server says ok)
  window.fbThanks = () => { const a = me(), first = signedIn() ? String(a.name || '').trim().split(/\s+/)[0] : '';
    const d = document.createElement('div'); d.id = 'fbThanks'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'tkH');
    d.innerHTML = `<div class="tk"><div class="tki"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.7a4.4 4.4 0 0 1 7.5 2.7c0 5.7-7.5 10.1-7.5 10.1z"/></svg></div>
      <h2 id="tkH">${first ? 'Thank you, ' + esc(first) + '.' : 'Thank you.'}</h2><p>You just made Amova better. A real person reads every note, and yours helps decide what we build next. We're so happy you're traveling with us.</p>
      <button class="cta" type="button" data-tkok>You're welcome</button></div>`;
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
    const close = () => { d.classList.remove('on'); setTimeout(() => d.remove(), 260); };
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-tkok]')) close(); });
    addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); removeEventListener('keydown', k); } });
    setTimeout(() => d.querySelector('[data-tkok]')?.focus(), 60); };
})();
"""


def convert(s):
    css = CSS
    js = JS.replace('__FOUNDING_TOP__', FOUNDING_TOP.replace("'", "\\'"))
    assert '</style>' in s and '</body>' in s
    s = s.replace('</style>', css + '\n</style>', 1)
    i = s.rindex('</body>')
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]
