"""Feedback card after the first saved trip (Dec 26 2026, owner on the call: "Implement it then.").
After someone saves their first trip, a small card slides up: "How was planning this?" with a quick reply box.
It waits until any other sheet (Keep this plan, Invite your travel companions, sign-in) is closed, uses the same
/feedback route and the same thank-you note, shows once per person and never again after it is sent or closed."""

CSS = r"""
#fbCard{position:fixed;z-index:40;right:24px;bottom:24px;width:min(360px,calc(100vw - 24px));padding:16px 16px 14px;border-radius:22px;background:rgba(251,246,237,.97);color:#0F4C52;box-shadow:0 18px 48px rgba(10,30,32,.22);font-family:inherit;transform:translateY(24px);opacity:0;transition:transform .4s cubic-bezier(.2,.8,.2,1),opacity .3s ease}
#fbCard.on{transform:none;opacity:1}
html[data-theme="dark"] body:not(.nodark) #fbCard{background:rgba(16,34,38,.97);color:#EAF4F2;box-shadow:0 18px 48px rgba(0,0,0,.45)}
#fbCard .fch{display:flex;align-items:center;gap:10px;margin:0 0 10px}
#fbCard .fch b{flex:1;font-size:16px}
#fbCard .fcx{border:0;background:none;color:inherit;font-size:20px;line-height:1;opacity:.55;cursor:pointer;padding:4px 6px;border-radius:50%;transition:opacity .2s,background-color .2s}
#fbCard .fcx:hover{opacity:.9;background:rgba(15,76,82,.08)}
#fbCard textarea{display:block;width:100%;box-sizing:border-box;min-height:64px;resize:vertical;border:0;border-radius:14px;padding:10px 12px;font:inherit;font-size:14.5px;background:rgba(27,156,148,.10);color:inherit;outline:none}
#fbCard textarea:focus{background:rgba(27,156,148,.16)}
html[data-theme="dark"] body:not(.nodark) #fbCard textarea{background:rgba(92,198,189,.14)}
#fbCard .fcn{display:block;margin:8px 2px 0;font-size:12px;line-height:1.4;opacity:.75}
#fbCard .fcn a{color:inherit}
#fbCard .fcb{display:flex;justify-content:flex-end;margin-top:10px}
#fbCard .fcsend{border:0;border-radius:999px;padding:9px 18px;font:inherit;font-weight:800;background:#C2503A;color:#fff;cursor:pointer;transition:transform .15s}
#fbCard .fcsend:hover{transform:scale(1.04)}
#fbCard .fcsend:disabled{opacity:.6;cursor:default;transform:none}
@media (max-width:820px){#fbCard{right:12px;left:12px;width:auto;bottom:calc(env(safe-area-inset-bottom) + 92px)}}
@media (prefers-reduced-motion:reduce){#fbCard{transition:none}}
/* the card steps aside while a sheet (trip menu, Settings, sign-in) is open, so it never covers that sheet's buttons; it comes back when the sheet closes */
.sheet.on~#fbCard{opacity:0!important;visibility:hidden;pointer-events:none}
body:has(.sheet.on) #fbCard,body:has(#fbThanks) #fbCard{opacity:0!important;visibility:hidden;pointer-events:none}
"""

JS = r"""
(function () {   // feedback card after the first saved trip
  const K = 'amova.fbask';
  const done = () => { try { return !!localStorage.getItem(K); } catch (e) { return true; } };
  const mark = v => { try { localStorage.setItem(K, v); } catch (e) {} };
  const busy = () => !!document.querySelector('.sheet.on, #fbThanks') || !!window.ftGuiding?.();   // the first-trip steps come first (tools/firsttrip.py)
  let shown = false;
  function show() {
    if (shown || done() || document.getElementById('fbCard')) return; shown = true;
    const c = document.createElement('div'); c.id = 'fbCard'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-labelledby', 'fcH');
    c.innerHTML = '<div class="fch"><b id="fcH">How was planning this?</b><button class="fcx" type="button" aria-label="Close">×</button></div>'
      + '<textarea id="fcMsg" rows="2" maxlength="2000" placeholder="A few words: what worked, what didn\'t"></textarea>'
      + '<small class="fcn">' + fbNoteHtml() + '</small>'
      + '<div class="fcb"><button class="fcsend" type="button">Send</button></div>';
    document.body.appendChild(c); requestAnimationFrame(() => c.classList.add('on'));
    const close = () => { c.classList.remove('on'); setTimeout(() => c.remove(), 320); };
    c.querySelector('.fcx').onclick = () => { mark('closed'); close(); };
    const send = c.querySelector('.fcsend'), nt = c.querySelector('.fcn'); let told = fbSentWith();
    const tick = setInterval(() => { if (!c.isConnected) return clearInterval(tick); const n = fbSentWith(); if (n !== told) { told = n; nt.innerHTML = fbNoteHtml(); } }, 1000);   // the page stays usable behind the card: keep the line true if the person signs in or changes the trip
    send.onclick = async () => { const m = c.querySelector('#fcMsg').value.trim(); if (m.length < 3) return toast('Write a few words first');
      send.disabled = true;
      try { const r = await sendFeedback('[first trip] ' + m, (fbSigned() && S.account && S.account.email) || '', 'typed');   // no address box here, so the address goes only when the line says so
        if (!r.ok) throw 0; mark('sent'); close(); if (typeof window.fbThanks === 'function') window.fbThanks(); else toast('Thanks — feedback sent'); }
      catch (e) { send.disabled = false; toast('Could not send. Check your connection and try again.'); } };
  }
  function later(tries) {   // wait until the save and invite sheets (or any other sheet) are closed
    if (done() || shown) return;
    if (busy()) { if (tries > 0) setTimeout(() => later(tries - 1), 1500); return; }
    setTimeout(() => { if (!busy()) show(); else later(tries - 1); }, 900);
  }
  if (typeof tbSave === 'function') { const t = tbSave; tbSave = function () { const r = t.apply(this, arguments);
    try { if (tbSaved() && !done()) setTimeout(() => later(120), 1200); } catch (e) {} return r; }; }   // the first save this person makes (the card itself is once per person)
  window.fbCardShow = show;   // for checks
})();
"""


def convert(s):
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('fbcard: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
