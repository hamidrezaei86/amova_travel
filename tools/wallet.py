"""Wallet and invitation link, Dec 26 2026 (staging only until Hamid's yes).

Owner's words (Dec 25): "wallet in Settings and one invitation link per user. Every referred user that signed up into the platform,
the referee will receive $5 in their wallet. In the future, they will have the option of either cashing out or use it for their travel purposes."

1. A visit with ?inv=<code> (8 or 12 hex characters) keeps the code on the device (localStorage amova.ref, never overwritten).
   After a sign-in the app tells the server once (POST /me/ref) and forgets the code.
2. Settings > Account gets a Wallet row (signed in only). It opens the Wallet view in the Settings sheet: balance, the person's
   invitation link with Copy and Share, invites rewarded so far, a Cash out row that is not open yet, and How it works.
3. The reward amount is shown here and nowhere else on the site. The server decides it (GET /me/invite: each, max, paused);
   credit is written only once the server's WALLET_ON is true. No real money moves anywhere.
Design rules: no borders or outlines, fills and contrast only; Manrope (the page font); buttons zoom softly on hover;
light, dark and the glass look; works at phone width."""

CSS = r"""
/* ===== wallet (staging) ===== */
#walOpen .hi svg{width:20px;height:20px}
#walView{display:none}
#setSheet.walon #walView{display:block}
#setSheet.walon .in>*:not(#walView){display:none!important}
.wal h2{margin:0 0 14px}
.wal .wback{display:inline-block;margin:0 0 6px;padding:4px 0 8px;border:0;background:none;font:inherit;font-weight:700;font-size:14px;color:var(--n-act,#0F4C52);cursor:pointer}
.wal .wbal{margin:0 0 14px;padding:22px 22px 20px;border:0;border-radius:24px;background:linear-gradient(135deg,#0F4C52,#1B9C94);color:#fff;box-shadow:0 16px 34px -20px rgba(15,76,82,.55)}
.wal .wbal small{display:block;font-size:13px;font-weight:600;opacity:.82}
.wal .wbal b{display:block;margin:4px 0 2px;font-size:42px;line-height:1.05;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.wal .wsec{margin:0 0 12px;padding:16px;border:0;border-radius:20px;background:var(--n-surface,#fff);color:var(--n-text,#0F4C52)}
.wal h3{margin:0 0 6px;font-size:16px;font-weight:800}
.wal .wline{margin:0 0 12px;font-size:14px;line-height:1.5;color:var(--n-muted,#4d6f72)}
.wal .wlink{display:flex;align-items:center;padding:11px 14px;border:0;border-radius:14px;background:var(--n-act-t,rgba(27,156,148,.12));font-size:13.5px;font-weight:600;user-select:all;-webkit-user-select:all}
.wal .wlink span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wal .wbtns{display:flex;gap:8px;margin-top:10px}
.wal .wbtn{flex:1;min-width:0;border:0;outline:0;border-radius:14px;padding:12px 10px;font:inherit;font-size:14.5px;font-weight:700;cursor:pointer;transition:transform .2s ease,background-color .2s ease}
.wal .wbtn:hover{transform:scale(1.04)}
.wal .wbtn:focus-visible{box-shadow:0 0 0 3px rgba(238,106,80,.35)}
.wal .wbtn.pri{background:#EE6A50;color:#fff}
.wal .wbtn.pri:hover{background:#e25a40}
.wal .wbtn.sec{background:var(--n-act-t,rgba(27,156,148,.12));color:var(--n-act,#0F4C52)}
.wal .wprog{height:8px;margin:14px 0 6px;border-radius:99px;background:var(--n-act-t,rgba(27,156,148,.14));overflow:hidden}
.wal .wprog i{display:block;height:100%;min-width:0;border-radius:99px;background:#1B9C94;transition:width .5s ease}
.wal .wcount{font-size:13px;font-weight:600;color:var(--n-muted,#4d6f72)}
.wal .wcash{display:flex;align-items:center;gap:14px;cursor:default}
.wal .wcash .wci{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--n-act-t,rgba(27,156,148,.12));color:var(--n-act,#0F4C52);opacity:.6}
.wal .wcash .wci svg{width:20px;height:20px}
.wal .wcash .wct{flex:1;min-width:0;display:flex;flex-direction:column;opacity:.6}
.wal .wcash b{font-size:15px}.wal .wcash small{font-size:12.5px;color:var(--n-muted,#4d6f72)}
.wal .wsoon{flex:none;padding:5px 10px;border-radius:99px;background:var(--n-act-t,rgba(27,156,148,.12));font-size:12px;font-weight:700;color:var(--n-muted,#4d6f72)}
.wal ol{margin:0;padding-left:20px;font-size:14px;line-height:1.6;color:var(--n-text,#0F4C52)}
.wal ol li{margin:0 0 4px}
.wal .wload{padding:30px 0;text-align:center;font-size:14px;color:var(--n-muted,#4d6f72)}
.wal .cta{margin-top:6px}
@media (max-width:420px){.wal .wbal b{font-size:36px}.wal .wsec{padding:14px}}
@media (prefers-reduced-motion:reduce){.wal .wbtn,.wal .wprog i{transition:none}.wal .wbtn:hover{transform:none}}
/* dark: written by hand, so the generated dark theme leaves it alone */
html[data-theme="dark"] body:not(.nodark) .wal .wbal{background:linear-gradient(135deg,#0d3b40,#167d77);box-shadow:none}
html[data-theme="dark"] body:not(.nodark) .wal .wsec{background:rgba(255,255,255,.06);color:#eaf4f2}
html[data-theme="dark"] body:not(.nodark) .wal :is(.wline,.wcount,.wcash small,.wsoon,.wload){color:rgba(234,244,242,.75)}
html[data-theme="dark"] body:not(.nodark) .wal :is(.wlink,.wbtn.sec,.wprog,.wcash .wci,.wsoon){background:rgba(92,198,189,.16);color:#eaf4f2}
html[data-theme="dark"] body:not(.nodark) .wal ol{color:#eaf4f2}
html[data-theme="dark"] body:not(.nodark) .wal .wback{color:#8fdcd4}
/* glass: fills that show over the frosted sheet */
html.glass body:not(#_):not(#__) .wal .wsec{background:rgba(255,255,255,.92)!important;color:var(--g-ink,#0F4C52)}
html body:not(#_):not(#__) .wal .wbal :is(small,b){color:#fff!important;opacity:1}
html body:not(#_):not(#__) .wal .wbal small{color:rgba(255,255,255,.9)!important}
html.glass body:not(#_):not(#__) #setSheet.walon>.in{background:rgba(251,246,237,.94)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
html.glass[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #setSheet.walon>.in{background:rgba(12,30,33,.95)!important}
html.glass[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .wal .wsec{background:rgba(255,255,255,.07)!important;color:#eaf4f2!important}
html.glass[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .wal :is(.wline,.wcount,.wcash small,.wload){color:rgba(234,244,242,.78)!important}
html.glass[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .wal :is(ol,h3,.wback){color:#eaf4f2!important}
html.glass[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .wal :is(.wlink,.wbtn.sec,.wprog,.wcash .wci,.wsoon){background:rgba(92,198,189,.16)!important;color:#eaf4f2!important}
html.glass body:not(#_):not(#__) .wal :is(.wlink,.wbtn.sec,.wprog,.wcash .wci,.wsoon){background:rgba(27,156,148,.12)!important;color:var(--g-ink,#0F4C52)}
html.glass body:not(#_):not(#__) .wal :is(.wline,.wcount,.wcash small,.wload){color:var(--g-sub,#28585c)!important}
html.glass body:not(#_):not(#__) .wal :is(ol,h3,.wback){color:var(--g-ink,#0F4C52)!important}
html.glass body:not(#_):not(#__) .wal .wbtn.pri{background:#EE6A50!important;color:#fff!important}
"""

JS = r"""
/* ===== wallet and invitation link (staging only until the owner says yes) ===== */
(function () {
  const RK = 'amova.ref', CODE = /^[0-9a-f]{8}([0-9a-f]{4})?$/;
  /* 1. keep an invitation code from the link (never overwrite one already kept) */
  try { const m = /[?&]inv=([0-9a-fA-F]{8}(?:[0-9a-fA-F]{4})?)(?:&|#|$)/.exec(location.search); if (m && !localStorage.getItem(RK)) localStorage.setItem(RK, m[1].toLowerCase()); } catch (e) {}
  const signedIn = () => { try { return !!cloudSess(); } catch (e) { return false; } };
  let sending = false, tries = 0;
  async function sendRef() {
    let c = ''; try { c = localStorage.getItem(RK) || ''; } catch (e) {}
    if (!c || sending || tries >= 5 || !signedIn()) return;
    if (!CODE.test(c)) { try { localStorage.removeItem(RK); } catch (e) {} return; }
    sending = true; tries++;
    try { const r = await apiFetch('/me/ref', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: c }) }, 10000);
      /* the server has answered (counted, or not counted with a reason): sent once, so forget the code; a lost connection or a busy server tries again later */
      if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429)) { try { localStorage.removeItem(RK); } catch (e) {} }
    } catch (e) {}
    sending = false; }
  if (typeof cloudSignIn === 'function') { const cs = cloudSignIn; cloudSignIn = async function () { const out = await cs.apply(this, arguments); sendRef(); return out; }; }
  setTimeout(sendRef, 1500); setInterval(sendRef, 15000);

  /* 2. Wallet row in Settings > Account, signed in only */
  const LINE = p => `<svg class="pi" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${p}</svg>`;
  const IC_WAL = LINE('<path d="M5.5 7.5V7a2.5 2.5 0 0 1 2.5-2.5h8.5V7.5"/><rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M20.5 11.5h-3.5a2 2 0 0 0 0 4h3.5"/><path d="M17 13.5h.01"/>');
  const IC_CASH = LINE('<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 9.5v.01M17.5 14.5v.01"/>');
  const sheet = document.getElementById('setSheet'), acct = document.getElementById('acctBox');
  if (!sheet || !acct || document.getElementById('walOpen')) return;
  const row = document.createElement('button'); row.type = 'button'; row.className = 'hrow'; row.id = 'walOpen'; row.hidden = true;
  row.innerHTML = `<span class="hi">${IC_WAL}</span><span class="ht"><b>Wallet</b><small>Invite friends to Amova</small></span><span class="ha">›</span>`;
  acct.after(row);
  const showRow = () => { const h = !signedIn(); if (row.hidden !== h) row.hidden = h; if (h && sheet.classList.contains('walon')) sheet.classList.remove('walon'); };
  showRow(); setInterval(showRow, 4000); addEventListener('storage', showRow);
  if (typeof renderAccount === 'function') { const ra = renderAccount; renderAccount = function () { const out = ra.apply(this, arguments); showRow(); return out; }; }

  /* 3. Wallet view inside the Settings sheet */
  const inner = sheet.querySelector('.in'); if (!inner) return;
  const view = document.createElement('div'); view.id = 'walView'; view.className = 'wal'; view.setAttribute('aria-live', 'polite'); inner.prepend(view);
  const money = c => '$' + ((+c || 0) / 100).toFixed(2);
  const head = '<button class="wback" type="button" data-walback>‹ Settings</button><h2>Wallet</h2>';
  let data = null;
  function paint() {
    if (!data) { view.innerHTML = head + '<div class="wload">Loading your wallet…</div>'; return; }
    if (data.error) { view.innerHTML = head + '<div class="wsec"><p class="wline">Your wallet could not load right now. Please try again in a moment.</p><div class="wbtns"><button class="wbtn sec" type="button" data-walretry>Try again</button></div></div><button class="cta" type="button" data-close>Done</button>'; return; }
    const d = data, each = (+d.each || 0) % 100 ? money(d.each) : '$' + (+d.each || 0) / 100, max = +d.max || 10, got = Math.min(+d.rewarded || 0, max), pct = Math.round(got / max * 100), share = !!navigator.share;
    const ended = !!d.paused, full = !ended && got >= max, offer = !ended && !full;
    const note = ended ? '<p class="wline">Rewards for invites have ended. You can still share Amova with friends, and what you earned stays in your wallet.</p>'
      : full ? `<p class="wline">You have reached ${max} rewarded invites. Thank you! You can still share Amova with friends.</p>`
      : `<p class="wline">You get ${esc(each)} for each friend who signs up and saves a trip, for up to ${max} friends.</p>`;
    view.innerHTML = head
      + `<div class="wbal"><small>Balance</small><b>${money(d.cents)}</b><small>US dollars</small></div>`
      + `<div class="wsec"><h3>${offer ? 'Invite friends' : 'Share Amova'}</h3>` + note
      + `<div class="wlink"><span>${esc(d.link)}</span></div>`
      + `<div class="wbtns"><button class="wbtn pri" type="button" data-walcopy>Copy link</button>${share ? '<button class="wbtn sec" type="button" data-walshare>Share</button>' : ''}</div>`
      + (offer ? `<div class="wprog" role="progressbar" aria-label="Invites rewarded" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${got}"><i style="width:${pct}%"></i></div><span class="wcount">${got} of ${max} invites rewarded</span>` : (got ? `<span class="wcount" style="display:block;margin-top:10px">${got} invites rewarded</span>` : ''))
      + `</div>`
      + `<div class="wsec wcash" aria-disabled="true"><span class="wci">${IC_CASH}</span><span class="wct"><b>Cash out</b><small>Planned, not open yet</small></span><span class="wsoon">Planned</span></div>`
      + (offer ? `<div class="wsec"><h3>How it works</h3><ol><li>Share your link with a friend.</li><li>They sign up with Google or Microsoft and save a trip.</li><li>${esc(each)} goes to your wallet, for up to ${max} friends.</li><li>We plan to let you cash out or use your balance for your travels.</li></ol></div>`
        : `<div class="wsec"><h3>Your balance</h3><p class="wline" style="margin:0">We plan to let you cash out or use your balance for your travels.</p></div>`)
      + '<button class="cta" type="button" data-close>Done</button>';
  }
  async function load() {
    data = null; paint();
    try { const r = await apiFetch('/me/invite', {}, 10000); const j = r.ok ? await r.json() : null; data = j && j.link ? j : { error: true }; } catch (e) { data = { error: true }; }
    if (sheet.classList.contains('walon')) paint(); }
  const open = () => { if (!signedIn()) return; sheet.classList.add('walon'); sheet.querySelector('.in').scrollTop = 0; load(); setTimeout(() => view.querySelector('[data-walback]')?.focus(), 60); };
  const close = () => { sheet.classList.remove('walon'); setTimeout(() => row.focus(), 30); };
  row.onclick = open;
  async function copy(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    try { const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; } }
  view.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-walback')) close();
    else if (b.hasAttribute('data-walretry')) load();
    else if (b.hasAttribute('data-walcopy') && data && data.link) { const ok = await copy(data.link); try { toast(ok ? 'Link copied' : 'Press and hold the link to copy it'); } catch (x) {} }
    else if (b.hasAttribute('data-walshare') && data && data.link) { try { await navigator.share({ title: 'Amova Travel', text: 'Plan your trip day by day with Amova Travel', url: data.link }); } catch (x) {} }
  });
  /* closing Settings (Done, the backdrop) leaves the wallet, so Settings opens on its own tabs next time */
  try { new MutationObserver(() => { if (!sheet.classList.contains('on') && sheet.classList.contains('walon')) sheet.classList.remove('walon'); }).observe(sheet, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
  addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('walon') && sheet.classList.contains('on')) { e.stopPropagation(); close(); } }, true);
})();
"""


def convert(s):
    assert '</style>' in s and '</body>' in s
    assert 'id="acctBox"' in s and 'id="setSheet"' in s, 'wallet: Settings markers not found'
    s = s.replace('</style>', CSS + '\n</style>', 1)
    i = s.rindex('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
