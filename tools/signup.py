"""Sign-up round (staging until the owner says live; Dec 25 goal: 50 users by the end of January).
- A shared plan (Hamid's ready-made plans, the city guides) opens with "Save this plan": it becomes the visitor's own trip,
  then a short sheet offers an account so it stays on every device; right after signing in, "Invite your travel companions".
- On Plan, someone who isn't signed in sees one quiet line offering the same, which they can close for that trip.
Nothing here asks for anything new: the sign-in buttons, the trip copy and the share link are the app's own.
"""

CSS = r"""
.svsheet h2{margin:4px 0 6px}.svsheet p{margin:0 0 14px;color:var(--soft,#5B7176)}.svsheet .linkbtn{margin-top:10px}
.svsheet .svgo{display:block;width:100%;border:0;border-radius:999px;padding:14px 18px;font:inherit;font-weight:800;background:#C2503A;color:#fff;cursor:pointer;transition:scale .15s}.svsheet .svgo:hover{scale:1.03}
#planOut .svnudge{display:flex;align-items:center;gap:10px;margin:10px 0 4px;padding:10px 12px 10px 16px;border-radius:16px;background:var(--bp-teal-tint,#E2F3F1);color:#0F4C52;font-size:14px}
#planOut .svnudge span{flex:1}#planOut .svnudge .svb{border:0;border-radius:999px;padding:8px 14px;font:inherit;font-weight:800;background:#C2503A;color:#fff;cursor:pointer;white-space:nowrap;transition:scale .15s}#planOut .svnudge .svb:hover{scale:1.04}
#planOut .svnudge .svx{border:0;background:none;color:inherit;font-size:18px;line-height:1;cursor:pointer;opacity:.6;padding:4px}
html[data-theme="dark"] #planOut .svnudge{background:rgba(43,211,192,.14);color:#EAF4F2}
/* the save and invite sheets are solid, so the page never shows through the text (light and dark) */
html body:not(#_):not(#__) #welSheet>.in:has(.svsheet){background:rgba(251,246,237,.97)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #welSheet>.in:has(.svsheet){background:rgba(12,30,33,.97)!important}
html body:not(#_):not(#__) #welSheet .svsheet h2{color:#0F4C52}html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #welSheet .svsheet h2{color:#EAF4F2}
"""

JS = r"""
(function () {   // sign-up round (staging)
  const IK = 'amova.invite', sheet = () => document.getElementById('welSheet'), inn = () => document.getElementById('welIn');
  const signed = () => { try { return !!cloudSess(); } catch (e) { return false; } };
  function saveSheet() {
    if (signed() || !sheet() || typeof signBtns !== 'function') return;
    try { sessionStorage.setItem(IK, '1'); } catch (e) {}
    inn().innerHTML = `<div class="wel svsheet"><img src="icons/amova-192.png" alt="" class="welic"><h2>Keep this plan</h2><p>Sign in and it stays on your phone and every device. You can invite the people you're travelling with next.</p>${signBtns()}<button class="linkbtn" id="svLater">Not now</button></div>`;
    sheet().classList.add('on'); track('save:sheet');
    document.getElementById('svLater').onclick = () => { sheet().classList.remove('on'); try { sessionStorage.removeItem(IK); } catch (e) {} };
  }
  async function inviteSheet() {
    if (!sheet() || !cities().length) return;
    if (sheet().classList.contains('on')) return setTimeout(inviteSheet, 1500);   // the location question can come first
    inn().innerHTML = `<div class="wel svsheet"><img src="icons/amova-192.png" alt="" class="welic"><h2>Invite your travel companions</h2><p>They open the same plan, and changes reach everyone within about a minute.</p><button class="svgo" id="svShare">Share the invite link</button><button class="linkbtn" id="svLater">Later</button></div>`;
    sheet().classList.add('on'); track('invite:sheet');
    document.getElementById('svLater').onclick = () => sheet().classList.remove('on');
    document.getElementById('svShare').onclick = async () => { const u = await shareLink('edit'), t = 'Our trip plan on Amova';
      try { if (navigator.share) { await navigator.share({ title: t, url: u }); } else { await navigator.clipboard.writeText(u); toast('Invite link copied'); } } catch (e) { if (!navigator.share) prompt('Copy this link', u); }
      track('invite:share'); sheet().classList.remove('on'); };
  }
  if (typeof afterSignIn === 'function') { const a = afterSignIn; afterSignIn = function () { const r = a.apply(this, arguments); let go = false; try { go = sessionStorage.getItem(IK) === '1'; sessionStorage.removeItem(IK); } catch (e) {} if (go) setTimeout(inviteSheet, 1500); return r; }; }
  // shared plan: "Save this plan"
  const relabel = () => { const b = document.getElementById('roCopy'); if (!b || b.dataset.sv) return; b.dataset.sv = '1'; b.textContent = 'Save this plan'; b.classList.add('teal');
    b.addEventListener('click', () => setTimeout(() => { if (!document.body.classList.contains('ro')) saveSheet(); }, 300)); };
  // Plan: one quiet line for someone not signed in, closable for that trip
  const out = document.getElementById('planOut');
  const nudge = () => { if (!out || signed() || out.querySelector('.svnudge') || document.body.classList.contains('ro')) return; const hero = out.querySelector('.hero'); if (!hero) return;
    let off = false; try { off = localStorage.getItem('amova.svoff') === (S.tripId || cities().map(c => c.id).join()); } catch (e) {} if (off) return;
    const d = document.createElement('div'); d.className = 'svnudge'; d.innerHTML = '<span>Save this plan to open it on your phone</span><button type="button" class="svb">Save</button><button type="button" class="svx" aria-label="Close">×</button>';
    hero.after(d); d.querySelector('.svb').onclick = () => { try { tbSave(); } catch (e) {} saveSheet(); };
    d.querySelector('.svx').onclick = () => { try { localStorage.setItem('amova.svoff', S.tripId || cities().map(c => c.id).join()); } catch (e) {} d.remove(); }; };
  new MutationObserver(() => { relabel(); nudge(); }).observe(document.body, { childList: true, subtree: true }); relabel(); nudge();
})();
"""

def convert(s):
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('signup: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
