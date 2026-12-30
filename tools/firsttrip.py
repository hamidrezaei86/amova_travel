"""First trip: four short steps for a new account, and the reward for finishing them (Dec 29 2026).

Owner's words: "Generate an onboarding process that is user completes it, the user will get enough credit in its wallet for
2 more months of free membership. In the future, the user can go to the membership tiers and upgrade and then select the
wallet credit to release the Pro membership."

No new pop-up on arrival. The app's own screens are the steps:
1. A trip pass, "Your first trip", opens the first screen (Where, and Who while that tab exists) for a new signed-in account: the
   reward and the four steps, each one a button. The screen's own bottom button starts the first step.
2. A slim guide at the top of the other screens says the one next thing. It can be closed; the account menu and the wallet keep
   "Your first trip", so it can be picked up any time.
3. "How do you like to travel?": three taps on one sheet (who, pace, what you love), saved where the interview already saves them.
4. When all four are done the server (POST /me/start, server/start.js) checks them again and puts the reward in the wallet,
   then one thank-you sheet shows it.
The steps themselves are decided by server/start.js; this file only shows them. The reward is named in the signed-in app only.
While the steps are open the location question waits for the trip itself (Go), and "How was planning this?" waits for the end."""

CSS = r"""
/* ===== first trip ===== */
#ftPass{display:none;margin:2px 0 16px;overflow:hidden}#ftPass.on{display:block}
#ftPass .ftsample{display:block;width:100%;border:0;background:none;padding:8px 14px 14px;font:inherit;font-size:13.5px;font-weight:700;color:var(--bp-text,#0F4C52);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
html[data-theme="dark"] body:not(.nodark) #ftPass .ftsample{color:#EAF4F2}
#ftPass .bp-wt{position:relative;border:0;font:inherit;text-align:start;cursor:pointer;transition:transform .2s ease,background-color .2s ease}
#ftPass .bp-wt:hover{transform:scale(1.02)}
#ftPass .bp-wtiles{gap:8px;padding:12px 14px 4px}
#ftPass .bp-wt{display:flex;flex-direction:row;align-items:center;gap:8px;min-height:44px;padding:8px 10px}
#ftPass .bp-wt b{font-size:13.5px;line-height:1.25;min-width:0}
#ftPass .bp-wt .n{flex:none;width:22px;height:22px;margin:0;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:800;letter-spacing:0;background:rgba(27,156,148,.16);color:#0F4C52;opacity:1}
html body:not(#_):not(#__) #ftPass .bp-wt .n.ok{background:#1B9C94!important;color:#fff!important}
#ftPass .bp-wt .n svg{width:13px;height:13px}
html[data-theme="dark"] body:not(.nodark) #ftPass .bp-wt .n{background:rgba(92,198,189,.22);color:#EAF4F2}
#ftPass .ftfound{display:inline-flex;align-items:center;gap:5px}#ftPass .ftfound svg{width:12px;height:12px;fill:#ffd98a}
.ftgift{display:flex;align-items:center;gap:13px;margin-top:14px}
.ftg{flex:none;width:46px;height:46px;border-radius:15px;display:grid;place-items:center;background:linear-gradient(135deg,#fbe7bd,#eec56f);color:#7a5410!important}
.ftg svg{width:24px;height:24px;stroke:#7a5410!important}
.ftgift div{display:flex;flex-direction:column;gap:2px;min-width:0}.ftgift b{font-size:18.5px;font-weight:800;line-height:1.2;color:#fff}.ftgift small{font-size:13px;line-height:1.35;color:#fff;opacity:.92}
/* the slim guide */
#ftBar{display:none;position:relative;margin:2px 0 14px;padding:12px 14px 12px 16px;border-radius:20px;background:#E2F3F1;color:#0F4C52}
#ftBar.on{display:block}
#ftBar .ftrow{display:flex;align-items:center;gap:12px}
#ftBar .fttx{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
#ftBar .fttx b{font-size:15px;font-weight:800;line-height:1.3}#ftBar .fttx small{font-size:12.5px;line-height:1.4;color:#28585c}
#ftBar .ftgo{flex:none;border:0;border-radius:999px;padding:9px 16px;font:inherit;font-size:14px;font-weight:800;background:#C2503A;color:#fff;cursor:pointer;transition:transform .2s}
#ftBar .ftgo:hover{transform:scale(1.04)}
#ftBar .ftx{flex:none;width:40px;height:40px;margin:-6px -8px -6px 0;margin-inline:0 -10px;border:0;border-radius:50%;background:none;color:inherit;font-size:19px;line-height:1;opacity:.55;cursor:pointer}
#ftBar .ftx:hover{opacity:.9}
#ftBar .ftdots{display:flex;gap:5px;margin:0 0 9px}#ftBar .ftdots i{flex:1;height:4px;border-radius:9px;background:rgba(15,76,82,.13)}#ftBar .ftdots i.ok{background:#1B9C94}#ftBar .ftdots i.now{background:rgba(27,156,148,.42)}
#ftBar .ftchips{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
#ftBar .ftchips button{border:0;border-radius:999px;min-height:44px;padding:9px 16px;font:inherit;font-size:13.5px;font-weight:700;background:#fff;color:#0F4C52;cursor:pointer;transition:transform .2s}
#ftBar .ftchips button:hover{transform:scale(1.03)}
#ftBar .ftlink{border:0;background:none;min-height:40px;padding:8px 2px 0;font:inherit;font-size:13px;font-weight:700;color:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
/* the sheets: solid, so nothing shows through */
html body:not(#_):not(#__) #ftSheet>.in{background:rgba(251,246,237,.98)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #ftSheet>.in{background:rgba(12,30,33,.98)!important}
.ftask h2{margin:2px 0 4px}.ftask>p{margin:0 0 16px;font-size:14.5px;line-height:1.5;color:#28585c}
.ftask h3{margin:16px 0 9px;font-size:15px;font-weight:800;color:#0F4C52}
.ftask .ftopts{display:flex;flex-wrap:wrap;gap:8px}
.ftask .fto{border:0;border-radius:999px;padding:10px 16px;font:inherit;font-size:14.5px;font-weight:700;background:#fff;color:#0F4C52;cursor:pointer;transition:transform .2s ease,background-color .2s ease}
.ftask .fto:hover{transform:scale(1.03)}
html body:not(#_):not(#__) .ftask .fto[aria-pressed="true"]{background:#0F4C52!important;color:#fff!important}
.ftask .ftend{position:sticky;bottom:-26px;margin:16px -18px -26px;padding:12px 18px 18px;background:linear-gradient(rgba(251,246,237,0),#fbf6ed 22%)}.ftask .cta{margin:0}.ftask .linkbtn{display:block;margin:8px auto 0}.ftask .cta:disabled{opacity:.45;cursor:default}
.ftdone{text-align:center}
.ftdone h2{margin:20px 0 8px;font-size:25px;line-height:1.2;color:#0F4C52}.ftdone>p{margin:0 auto 20px;max-width:360px;font-size:15.5px;line-height:1.55;color:#28585c}
.ftpass{position:relative;margin:4px auto 0;max-width:380px;border-radius:26px;overflow:hidden;background:#fff;text-align:start;box-shadow:0 24px 50px -22px rgba(15,76,82,.5)}
.ftpass .fpb{padding:18px 22px 20px;background:linear-gradient(135deg,#1B9C94,#0F4C52);color:#fff}
.ftpass .fph{display:flex;justify-content:space-between;gap:10px;font-size:11.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.ftpass .fph span:last-child{display:inline-flex;align-items:center;gap:5px;color:#ffe2a3}.ftpass .fph svg{width:13px;height:13px;fill:#ffd98a}
.ftpass .fpm{display:flex;align-items:baseline;gap:10px;margin:16px 0 2px}.ftpass .fpm b{font-size:54px;font-weight:800;line-height:.95;letter-spacing:-.03em}.ftpass .fpm span{font-size:19px;font-weight:800}.ftpass .fpm b.w{font-size:36px;letter-spacing:0;line-height:1.3}
.ftpass .fpn{font-size:14px;font-weight:600;opacity:.92}
.ftpass .fpp{position:relative;height:18px}.ftpass .fpp i{position:absolute;left:20px;right:20px;top:8px;border-top:2px dashed rgba(15,76,82,.16)}
.ftpass .fpp::before,.ftpass .fpp::after{content:"";position:absolute;top:-2px;width:22px;height:22px;border-radius:50%;background:#fbf6ed}.ftpass .fpp::before{left:-11px}.ftpass .fpp::after{right:-11px}
.ftpass .fpf{display:flex;justify-content:space-between;gap:12px;padding:2px 22px 18px}.ftpass .fpf div{display:flex;flex-direction:column;gap:2px;min-width:0}.ftpass .fpf div:last-child{flex:none;text-align:end}
.ftpass .fpf small{font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#4d6f72}.ftpass .fpf b{font-size:14.5px;font-weight:800;color:#0F4C52;line-height:1.3;overflow-wrap:anywhere}.ftpass .fpf div:last-child b{white-space:nowrap}html[dir="rtl"] .ftpass .fpf div:first-child b{text-align:right}
@media (prefers-reduced-motion:no-preference){#ftSheet.on .ftpass{animation:ftin .7s cubic-bezier(.2,.8,.2,1) both}@keyframes ftin{from{transform:translateY(26px) rotate(-3deg) scale(.94);opacity:0}to{transform:none;opacity:1}}}
/* wallet */
.wal .ftw{display:flex;align-items:center;gap:11px}
.wal .ftw .ftt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.wal .ftw .ftt b{font-size:15px;font-weight:800;letter-spacing:-.01em;line-height:1.25}.wal .ftw .ftt small{font-size:13px;line-height:1.4;color:var(--n-muted,#4d6f72)}
.wal .ftw .wbtn{flex:none;width:auto;padding:10px 12px;font-size:14px}
html body:not(#_):not(#__) .wal .ftw .wbtn.pri{background:#C2503A!important;color:#fff!important}
html body:not(#_):not(#__) #ftSheet .cta:hover{background:#A94230!important;color:#fff!important}
#acMenu .ftm svg.mi{color:#c9962c;opacity:1}
/* dark, by hand */
html[data-theme="dark"] body:not(.nodark) #ftBar{background:#16393c;color:#EAF4F2}
html[data-theme="dark"] body:not(.nodark) #ftBar .fttx small{color:rgba(234,244,242,.78)}
html[data-theme="dark"] body:not(.nodark) #ftBar .ftdots i{background:rgba(234,244,242,.16)}html[data-theme="dark"] body:not(.nodark) #ftBar .ftdots i.ok{background:#5CC6BD}html[data-theme="dark"] body:not(.nodark) #ftBar .ftdots i.now{background:rgba(92,198,189,.45)}
html[data-theme="dark"] body:not(.nodark) #ftBar .ftchips button{background:rgba(234,244,242,.13);color:#EAF4F2}
html[data-theme="dark"] body:not(.nodark) :is(.ftask h3,.ftdone h2,.ftask h2){color:#EAF4F2}
html[data-theme="dark"] body:not(.nodark) :is(.ftask>p,.ftdone>p){color:rgba(234,244,242,.8)}
html[data-theme="dark"] body:not(.nodark) .ftask .fto{background:rgba(234,244,242,.10);color:#EAF4F2}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) .ftask .fto[aria-pressed="true"]{background:#5CC6BD!important;color:#0b2427!important}
html[data-theme="dark"] body:not(.nodark) .ftask .ftend{background:linear-gradient(rgba(12,30,33,0),#0c1e21 22%)}
html[data-theme="dark"] body:not(.nodark) .ftpass{background:#17333a}html[data-theme="dark"] body:not(.nodark) .ftpass .fpb{background:linear-gradient(135deg,#1a8a83,#0d3b40)}
html[data-theme="dark"] body:not(.nodark) .ftpass .fpp i{border-color:rgba(234,244,242,.18)}html[data-theme="dark"] body:not(.nodark) .ftpass .fpp::before,html[data-theme="dark"] body:not(.nodark) .ftpass .fpp::after{background:#0c1e21}
html[data-theme="dark"] body:not(.nodark) .ftpass .fpf small{color:rgba(234,244,242,.7)}html[data-theme="dark"] body:not(.nodark) .ftpass .fpf b{color:#EAF4F2}
html[data-theme="dark"] body:not(.nodark) .wal .ftw .ftt small{color:rgba(234,244,242,.78)}
@media (max-width:820px){.ftask .ftend{bottom:calc(-22px - env(safe-area-inset-bottom));margin-bottom:calc(-22px - env(safe-area-inset-bottom))}}
@media (max-width:420px){.ftpass .fpm b{font-size:48px}#ftPass .bp-wtiles{gap:7px;padding:10px 12px 2px}#ftPass .bp-wt{gap:7px;padding:6px 9px}#ftPass .bp-wt b{font-size:13px}#ftPass .ftsample{padding:6px 12px 11px}#ftPass .ftgift{margin-top:10px}#ftBar .ftrow{gap:9px}#ftBar .ftgo{padding:9px 14px}}
@media (prefers-reduced-motion:reduce){#ftPass .bp-wt,#ftBar .ftgo,#ftBar .ftchips button,.ftask .fto{transition:none}#ftPass .bp-wt:hover,.ftask .fto:hover{transform:none}}
"""

JS = r"""
(function () {   // first trip: four steps and the reward (tools/firsttrip.py; the server decides, server/start.js)
  if (window.AMOVA_EMBED || typeof cities !== 'function' || typeof cloudSess !== 'function') return;
  if (typeof I18N === 'object') for (const [k, v] of Object.entries(__I18N__)) if (!Object.prototype.hasOwnProperty.call(I18N, k)) I18N[k] = v;   // the app's own words win
  if (typeof I18P === 'object') I18P.push(__I18P__);
  const KEY = 'amova.start', STEPS = ['you', 'city', 'places', 'ask'];
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>';
  const GIFT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M12 9l.9 1.9 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 11.2l2.1-.3z"/></svg>';
  const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const signed = () => { try { return !!cloudSess(); } catch (e) { return false; } };
  const uid = () => { try { return sessUid(); } catch (e) { return ''; } };
  const kept = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); return j && j.u === uid() ? j : {}; } catch (e) { return {}; } };
  const keep = o => { try { localStorage.setItem(KEY, JSON.stringify({ ...kept(), ...o, u: uid() })); } catch (e) {} };
  const first = () => { const n = String((S.account && S.account.name) || '').trim().split(/\s+/)[0]; return n.includes('@') ? '' : n; };
  let st = null, forU = '', busy = false, claiming = false, tries = 0, askedNow = false, wait = 0, fails = 0;
  // a shared device: what another account left here (their trip, their travel memory) is not this person's step
  const DEV = 'amova.start.dev', devOf = v => { try { if (v) localStorage.setItem(DEV, v); return localStorage.getItem(DEV) || ''; } catch (e) { return ''; } }, theirs = () => !!devOf() && devOf() !== uid();
  const readOnly = () => (typeof viewOnly !== 'undefined' && viewOnly) || document.body.classList.contains('ro');
  const open = () => signed() && st && st.on && !st.done && WS !== 'biz' && !readOnly();   // the steps are open for this account
  window.ftOpen = open;
  const picks = t => new Set((t.places || []).filter(p => p && !p.auto && p.type !== 'base').map(p => String(p.name).trim().toLowerCase())).size, mine = () => S.sample ? 0 : picks(S);   // different places, as the server counts them
  const sigs = () => { if (theirs()) return false; const g = (MEM && MEM.sig) || {}; return !!(g.start || Object.keys(g.pace || {}).length || Object.keys(g.int || {}).length); };
  // what is done: what the server already saw, or what is on this screen and about to be saved
  const done = () => ({ you: !!st.steps.you || sigs(), city: !!st.steps.city || (!S.sample && cities().length > 0), places: !!st.steps.places || mine() >= 3, ask: !!st.steps.ask || askedNow });
  const count = d => STEPS.filter(k => d[k]).length, nextOf = d => STEPS.find(k => !d[k] && !(k === 'you' && kept().asked && !(d.city && d.places && d.ask))) || '';   // a skipped first step waits until the others are done
  // the steps may have been done in another trip than the one on the screen: open that one, or ask for a city here
  const other = () => { if (!S.sample && cities().length) return null; const L = TLIB.filter(x => x.trip && !x.trip.sample && (x.trip.cities || []).length); return L.find(x => picks(x.trip) >= 3) || L[0] || null; };
  const step = () => { const k = nextOf(done()); return (k === 'places' || k === 'ask') && (S.sample || !cities().length) && !other() ? 'city' : k; };
  async function load() {
    if (busy || !signed()) return; busy = true; const u = uid(); let ok = false;
    try { const r = await apiFetch('/me/start', {}, 10000); if (r.ok) { const j = await r.json(); if (j && j.steps && typeof j.steps === 'object' && u === uid()) { st = j; forU = u; tries = 0; ok = true; if (!devOf()) devOf(u); if (j.done) keep({ done: 1 }); paint(); } } } catch (e) {}
    fails = ok ? 0 : fails + 1; wait = ok ? 0 : Date.now() + Math.min(300, 5 * 2 ** fails) * 1000; busy = false; }   // no answer: ask again after 10, 20, 40 seconds, up to 5 minutes
  // ---- 1. the pass, first thing on the first screen ----
  const pass = document.createElement('div'); pass.id = 'ftPass'; pass.className = 'bp-pass'; pass.setAttribute('role', 'group'); pass.setAttribute('aria-label', 'Your first trip');
  const passOn = () => stay() && ['who', 'where'].includes(S.step) && !cities().length && !kept().asked && !done().you;
  if (typeof bpWelcome === 'function') { const w = bpWelcome; bpWelcome = function () { return stay() ? '' : w.apply(this, arguments); }; }   // the general welcome pass gives way to this one
  if (typeof renderFoot === 'function') { const f = renderFoot; renderFoot = function () { const r = f.apply(this, arguments); if (passOn()) document.getElementById('foot').innerHTML = '<button type="button" class="cta" data-ftgo="you">Start</button>'; return r; }; }
  const T = [['you', 'How you travel'], ['city', 'Your first city'], ['places', 'Pick 3 places'], ['ask', 'Ask Amova']];
  const passHtml = d => `<div class="bp-band"><div class="bp-bhd"><span>Your first trip</span><span class="ftfound">${STAR}<span>Founding traveler</span></span></div><div class="ftgift"><span class="ftg">${GIFT}</span><div><b>2 months of Amova Pro</b><small>In your wallet when all four steps are done</small></div></div></div>
    <div class="bp-wtiles">${T.map(([k, t], i) => `<button type="button" class="bp-wt" data-ftgo="${k}">${d[k] ? `<span class="n ok" role="img" aria-label="Done">${TICK}</span>` : `<span class="n">${i + 1}</span>`}<b>${t}</b></button>`).join('')}</div><button type="button" class="ftsample" data-bpsample="1">See a sample trip</button>`;
  // ---- 2. the slim guide ----
  const bar = document.createElement('div'); bar.id = 'ftBar'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Your first trip'); document.getElementById('body').prepend(bar, pass);
  const TIPS = () => { const n = cities().reduce((a, c) => a + (+c.nights || 1), 0); return [n > 1 ? ['Relax day 2', 'Make day 2 more relaxed'] : ['Relax this day', 'Make this day more relaxed'], ['Find a dinner spot', 'Find a great dinner nearby']]; };
  const gpt = () => typeof CHATGPT_APP_URL !== 'undefined' && !!CHATGPT_APP_URL, say = x => { try { return t(x); } catch (e) { return x; } };   // ChatGPT is named only once Amova is open there
  function barFor(d) { const k = step(), at = S.step;
    if (S.sample && k) return { b: 'This is a sample trip', s: 'Look around, then start your own.', go: 'Start mine' };
    if (!k) return { b: 'All four steps are done', s: 'Adding your 2 months to your wallet.', go: tries > 4 && !claiming ? 'Try again' : '' };
    if (k === 'you') return { b: 'Tell Amova how you travel', s: 'Three quick taps, and every day fits you.', go: 'Start' };
    if (k === 'city') return at === 'where' ? { b: 'Choose your first city', s: 'Search for it here. You can add more later.' } : { b: 'Choose your first city', s: 'Amova builds the days around it.', go: 'Choose' };
    if (k === 'places') { const m = Math.min(3, mine()); return at === 'explore' ? { b: 'Pick 3 places you love', s: m + ' of 3 picked' } : at === 'where' && cities().length ? { b: 'Pick 3 places you love', s: 'Check your dates here, then explore.' } : { b: 'Pick 3 places you love', s: 'Amova puts them in the best order.', go: 'Explore' }; }
    if (at !== 'plan') return { b: 'See your days', s: 'Your places are in. Amova has planned the rest.', go: 'See my days' };
    return aiOn() ? { b: 'Ask Amova to change something', s: 'Tap one, or ask in your own words.', chips: 1 } : { b: 'Plan with your own AI', s: gpt() ? 'Connect Amova to Claude or ChatGPT.' : 'Connect Amova to your Claude.', go: 'Connect' }; }
  function stay() { return open() && !kept().hide && (st.fresh || kept().show || !done().city); }   // new accounts, anyone who opened it, and accounts with no trip yet
  window.ftGuiding = stay;
  let last = '', lastP = '';
  function paint() {
    if (st && forU !== uid()) { st = null; askedNow = false; }
    if (open()) { const n0 = count(done()); if (n0 === 4 && !claiming) claim(); }
    const po = !!passOn(), on = !!(stay() && !po && S.step !== 'go'); let h = '';
    if (on) { const d = done(), k = step(), v = barFor(d);
      h = `<div class="ftdots" role="img" aria-label="${count(d)} of 4 steps done">${STEPS.map(x => `<i class="${d[x] ? 'ok' : x === k ? 'now' : ''}"></i>`).join('')}</div><div class="ftrow"><div class="fttx"><b>${v.b}</b><small>${v.s}</small></div>${v.go ? `<button type="button" class="ftgo" data-ftgo="${k || 'claim'}">${v.go}</button>` : ''}<button type="button" class="ftx" data-fthide aria-label="Close">×</button></div>`
        + (v.chips ? `<div class="ftchips">${TIPS().map(([l, q]) => `<button type="button" data-ftask="${esc(say(q))}">${l}</button>`).join('')}</div><button type="button" class="ftlink" data-ftconn>${gpt() ? 'Or use Claude or ChatGPT' : 'Or use your own Claude'}</button>` : ''); }
    if (h !== last) { last = h; bar.innerHTML = h; bar.classList.toggle('on', on); }
    const ph = po ? passHtml(done()) : ''; if (ph !== lastP) { lastP = ph; pass.innerHTML = ph; pass.classList.toggle('on', po); try { renderFoot(); if (S.step === 'who') renderWho(); } catch (e) {} }
    walletCard(); }
  function goStep(k) { if (!open()) return; if (k === 'claim') { tries = 0; return void claim(); } if (k === 'next') k = step() || 'ask'; keep({ hide: 0, show: 1, ...(k === 'you' ? {} : { asked: 1 }) });
    document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on'));
    if (k === 'places' || k === 'ask') { const o = other(); if (o) tlOpen(o.id); }
    if (S.sample) tlNew();   // the sample is only for looking: the steps happen in a trip of their own
    if (k === 'you') return askYou();
    if (k === 'city') { go('where'); paint(); setTimeout(() => { const q = document.querySelector('#v-where input[type="search"],#v-where .input,#v-where input'); if (q && !cities().length && innerWidth > 820) q.focus(); }, 80); }
    else if (k === 'places') go(cities().length ? 'explore' : 'where');
    else if (S.step === 'plan' && !aiOn()) connect(); else go(cities().length ? 'plan' : 'where');
    paint(); }
  const connect = () => { document.getElementById('gear')?.click(); try { setTab('int'); } catch (e) {} };
  // ---- 3. how do you like to travel: three taps, saved where the interview saves them ----
  const sheet = document.createElement('div'); sheet.className = 'sheet'; sheet.id = 'ftSheet'; sheet.innerHTML = '<div class="in" id="ftIn"></div>'; document.body.appendChild(sheet);
  const ftIn = sheet.firstChild; let A = {};
  const Q = [['who', 'Who do you usually travel with?', true, [['solo', 'Just me'], ['partner', 'My partner'], ['kids', 'Our kids'], ['friends', 'Friends'], ['parents', 'My parents'], ['pet', 'Our pet']]],
    ['kids', 'How old are the kids?', true, [['baby', 'Under 1'], ['toddler', '1–3'], ['preschool', '4–5'], ['kid', '6–9'], ['tween', '10–12'], ['teen', '13–17']]],
    ['pet', 'Which pet?', false, [['dogs', 'Small dog'], ['dogl', 'Bigger dog'], ['cat', 'Cat'], ['otherpet', 'Another pet']]],
    ['pace', 'How full should a day be?', false, [['relaxed', 'Relaxed'], ['balanced', 'Balanced'], ['packed', 'Packed']]],
    ['int', 'What do you love?', true, () => FINT.map(f => [f[0], f[2]])]];
  const shown = k => k === 'kids' ? (A.who || []).includes('kids') : k === 'pet' ? (A.who || []).includes('pet') : true;
  function drawYou() { const sc = ftIn.scrollTop; ftIn.innerHTML = `<div class="ftask"><h2 id="ftH">How do you like to travel?</h2><p>Amova plans every trip around your answers.</p>${Q.filter(q => shown(q[0])).map(([k, t, many, o]) => `<h3 id="ft-${k}">${t}</h3><div class="ftopts" role="group" aria-labelledby="ft-${k}">${(typeof o === 'function' ? o() : o).map(([v, n]) => `<button type="button" class="fto" data-ftq="${k}" data-ftv="${v}" aria-pressed="${many ? (A[k] || []).includes(v) : A[k] === v}">${n}</button>`).join('')}</div>`).join('')}
      <div class="ftend"><button type="button" class="cta" data-ftsave ${A.pace || (A.int || []).length ? '' : 'disabled'}>${cities().length ? 'Save' : 'Next: choose a city'}</button><button type="button" class="linkbtn" data-ftskip>Skip for now</button></div></div>`; ftIn.scrollTop = sc; }
  function askYou() { try { memPull(); } catch (e) {} if (!A.draft || A.u !== uid()) { A = { u: uid(), pace: S.settings.pace && cities().length ? S.settings.pace : undefined }; const F = (FAM && FAM.members) || [], w = []; if (F.some(m => m.role === 'partner')) w.push('partner'); if (F.some(m => m.role === 'child')) w.push('kids'); if (F.some(m => m.role === 'friend')) w.push('friends'); if (F.some(m => m.role === 'elder' || m.role === 'parent')) w.push('parents'); if (F.some(isPet)) w.push('pet');
    if (w.length) A.who = w; const ages = F.filter(m => m.role === 'child').map(m => m.age); if (ages.length) A.kids = [...new Set(ages)]; const me = F.find(m => m.role === 'me'); if (me?.int?.length) A.int = [...me.int]; }   // answers given before a tap outside are still there
    drawYou(); sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'ftH'); sheet.classList.add('on'); held = 1; try { track('start:you'); } catch (e) {} setTimeout(() => ftIn.querySelector('.fto')?.focus({ preventScroll: true }), 60); }
  function saveYou() { const a = A; A = {}; devOf(uid()); const me = famEnsureMe(), who = a.who || [];
    const add = (role, age, x) => { if (!FAM.members.some(m => m.role === role && (role !== 'child' || m.age === age))) FAM.members.push({ id: 'm' + Math.random().toString(36).slice(2, 9), name: '', role, age, int: [], foods: [], walk: '', needs: famNeeds0(age), ...x }); };
    if (who.includes('partner')) add('partner', 'adult'); if (who.includes('friends')) add('friend', 'adult'); if (who.includes('parents')) add('elder', 'senior');
    if (who.includes('kids')) (a.kids || []).forEach(k => add('child', k));
    if (who.includes('pet') && a.pet) add('pet', a.pet === 'cat' ? 'cat' : a.pet === 'otherpet' ? 'otherpet' : 'dog', { size: a.pet === 'dogs' ? 's' : a.pet === 'dogl' ? 'l' : '', fly: a.pet === 'dogs' || a.pet === 'cat' ? 'cabin' : a.pet === 'dogl' ? 'hold' : '', comes: 'day' });
    if (a.int?.length) me.int = a.int; try { localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); } catch (e) {}
    if (PACE[a.pace]) { S.settings.pace = a.pace; memLearn('pace', a.pace); }
    MEM.sig.start = Date.now(); memSave(); if (who.includes('solo')) memNote('Often travels solo', 'you'); if (who.includes('friends')) memNote('Often travels with friends', 'you'); if (who.includes('kids') && !(a.kids || []).length) memNote('Often travels with kids', 'you'); if (who.includes('pet') && !a.pet) memNote('Often travels with a pet', 'you');
    famApply(); famLimits(); save(); S.plans = cities().length ? S.plans : null; }   // ages, interests and names stay as they always were: people on this device, the rest in the travel memory
  // ---- 4. finish: save what the server hasn't seen, then ask it ----
  // read before writing, always: this device can know less than the account does (a new phone), and must never replace the account's trips or memory with an empty copy
  async function share() { if (STEPS.every(k => st.steps[k])) return;
    if (!st.steps.you || !st.steps.ask) { await memPull(); if (!theirs() && MEM.updated && (MEM.sig.start || MEM.sig.asked || sigs())) await memPush(); }
    if ((!st.steps.city || !st.steps.places) && !S.sample && cities().length) { tlKeep(); await tlPull(); await new Promise(r => setTimeout(r, 1500)); } }   // tlPull merges both lists and sends this device's trip if the account lacks it
  async function claim() { if (claiming || !open() || tries > 4) return; claiming = true; tries++;
    try { await share(); if (!open()) { claiming = false; return; }
      const r = await apiFetch('/me/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }, 15000), j = r.ok ? await r.json() : null;
      if (j && j.done) { st = j; keep({ done: 1 }); const quiet = !st.fresh && !kept().show; paint(); try { track('start:done'); } catch (e) {} if (quiet) toast('2 months of Amova Pro are in your wallet'); else finish(); claiming = false; return; }   // someone who did it all before this existed gets a quiet line, not a sheet
      if (j && j.why === 'already') { st = { ...j, on: false }; keep({ done: 1 }); paint(); toast('Your 2 months were already added with this email'); claiming = false; return; }
      if (j) st = { ...st, steps: { ...st.steps, ...Object.fromEntries(Object.entries(j.steps || {}).filter(([, v]) => v)) } }; } catch (e) {}
    setTimeout(() => { claiming = false; paint(); }, 12000 * tries); }   // storage can take up to a minute to agree with itself: try again a few times, quietly
  const dateOf = t => new Date(t || Date.now()).toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric' });
  function finish(n) { n = n || 0; if (document.querySelector('.sheet.on')) return n < 80 ? void setTimeout(() => finish(n + 1), 1500) : toast('2 months of Amova Pro are in your wallet');   // never on top of another sheet
    const nm = first(); ftIn.innerHTML = `<div class="ftdone"><div class="ftpass"><div class="fpb"><div class="fph"><span data-notr>Amova Pro</span><span>${STAR}<span>Founding traveler</span></span></div><div class="fpm">${LI === 3 ? '<b class="w" data-notr>شهران</b>' : '<b>2</b><span>months</span>'}</div><div class="fpn">In your wallet, for later</div></div><div class="fpp" aria-hidden="true"><i></i></div><div class="fpf"><div><small>Name</small><b data-notr>${esc((S.account && S.account.name) || 'You')}</b></div><div><small>Added on</small><b data-notr>${dateOf(st.at)}</b></div></div></div>
      <h2 id="ftH">${nm ? `Your first trip is ready, ${esc(nm)}` : 'Your first trip is ready'}</h2><p>Thank you for being one of our first travelers. Your 2 months of Amova Pro are in your wallet.</p><button type="button" class="cta" data-ftend>Back to my trip</button><button type="button" class="linkbtn" data-ftwal>See my wallet</button></div>`;
    sheet.setAttribute('aria-labelledby', 'ftH'); sheet.classList.add('on'); setTimeout(() => ftIn.querySelector('[data-ftend]')?.focus({ preventScroll: true }), 80); }
  const openWallet = () => { document.getElementById('gear')?.click(); try { setTab('account'); } catch (e) {} setTimeout(() => document.getElementById('walOpen')?.click(), 60); };
  // ---- 5. the wallet and the account menu keep it ----
  function walletCard() { const v = document.getElementById('walView'), b = v && v.querySelector('.wbal'); if (!b || !st) return; const old = v.querySelector('.ftw'), has = st.done && st.months > 0, show = has || (open());
    const d = open() ? done() : null, key = has ? 'has' + st.at : show ? 'open' + count(d) : ''; if (old && old.dataset.k === key) return; old?.remove(); if (!show) return;
    const c = document.createElement('div'); c.className = 'wsec ftw'; c.dataset.k = key;
    c.innerHTML = `<span class="ftg">${GIFT}</span><span class="ftt"><b>2 months of Amova Pro</b><small>${has ? `Added ${dateOf(st.at)}, for later` : `${count(d)} of 4 steps done`}</small></span>${has ? '' : '<button type="button" class="wbtn pri" data-ftgo="next">Continue</button>'}`; b.after(c); }
  const wv = document.getElementById('walView'); if (wv) new MutationObserver(walletCard).observe(wv, { childList: true });
  new MutationObserver(L => { for (const m of L) for (const x of m.addedNodes) if (x.id === 'acMenu' && open()) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ftm'; b.setAttribute('role', 'menuitem'); b.dataset.ftgo = 'next'; b.innerHTML = `${GIFT.replace('<svg', '<svg class="mi"')}<span>Your first trip</span><span class="mx">${count(done())} of 4</span>`; x.prepend(b); } }).observe(document.body, { childList: true });
  const shut = () => { sheet.classList.remove('on'); held = 1; setTimeout(() => (document.querySelector('#foot .cta:not([disabled])') || document.querySelector('#ftBar.on button'))?.focus({ preventScroll: true }), 30); };
  // ---- taps ----
  let held = 0, tap = { t: 0, x: 0, y: 0 };   // a double tap that opens or closes the sheet must not also press what appears under the finger
  document.addEventListener('click', e => { if (e.detail) { const now = Date.now(), again = held && now - tap.t < 450 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 24; held = 0; if (again) { e.preventDefault(); e.stopPropagation(); return; } tap = { t: now, x: e.clientX, y: e.clientY }; }
    if (e.target === sheet) { e.stopPropagation(); shut(); return paint(); } const g = e.target.closest('[data-ftgo]'); if (g) { e.preventDefault(); e.stopPropagation(); if (g.closest('#acMenu')) document.body.click(); return goStep(g.dataset.ftgo); }
    if (e.target.closest('[data-fthide]')) { keep({ hide: 1 }); paint(); document.querySelector('#foot .cta:not([disabled]),#gear')?.focus({ preventScroll: true }); return toast('You can pick this up any time from your account menu'); }
    const q = e.target.closest('[data-ftask]'); if (q) { openAsk(q.dataset.ftask); return void setTimeout(() => askSend(), 250); }
    if (e.target.closest('[data-ftconn]')) return connect();
    const o = e.target.closest('[data-ftq]'); if (o) { const k = o.dataset.ftq, v = o.dataset.ftv, many = Q.find(x => x[0] === k)[2]; if (many) { let c = A[k] || []; c = c.includes(v) ? c.filter(x => x !== v) : k === 'who' && v === 'solo' ? ['solo'] : [...c.filter(x => !(k === 'who' && x === 'solo')), v]; A[k] = c; } else A[k] = v; A.draft = 1; drawYou(); ftIn.querySelector(`[data-ftq="${k}"][data-ftv="${v}"]`)?.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-ftsave]')) { saveYou(); sheet.classList.remove('on'); held = 1; if (S.step === 'plan') { S.planHash = null; go('plan'); } else goStep('next'); return paint(); }
    if (e.target.closest('[data-ftskip]')) { keep({ asked: 1 }); shut(); if (!cities().length) go('where'); return paint(); }
    if (e.target.closest('[data-ftend]')) { shut(); setTimeout(() => { try { if (!document.querySelector('.sheet.on')) window.fbCardShow?.(); } catch (x) {} }, 9000); return; }
    if (e.target.closest('[data-ftwal]')) { sheet.classList.remove('on'); return openWallet(); } }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('on')) { e.stopPropagation(); shut(); }
    if (e.key === 'Tab' && sheet.classList.contains('on')) { const F = [...ftIn.querySelectorAll('button:not([disabled])')], i = F.indexOf(document.activeElement); if (F.length && (i < 0 || (e.shiftKey ? i === 0 : i === F.length - 1))) { e.preventDefault(); F[e.shiftKey ? F.length - 1 : 0].focus(); } } }, true);
  // ---- hooks into the app ----
  if (typeof go === 'function') { const g = go; go = function () { const r = g.apply(this, arguments); paint(); return r; }; }
  for (const f of ['addCity', 'addPlace']) if (typeof window[f] === 'function') { const o = window[f]; window[f] = function () { const r = o.apply(this, arguments); setTimeout(paint, 30); return r; }; }
  if (typeof aiCall === 'function') { const a = aiCall; aiCall = async function () { const r = await a.apply(this, arguments); if (!askedNow && open()) { askedNow = true; if (userAI()) { MEM.sig.asked = Date.now(); memSave(); }   // their own key never passes our server, so the memory keeps the mark
      setTimeout(paint, 1200); } return r; }; }
  if (typeof askLocation === 'function') { const l = askLocation; askLocation = function () { const me = this, a = arguments, t0 = Date.now(); if (S.step === 'go' || !signed() || kept().done || (st && !stay())) return l.apply(me, a);
    document.getElementById('welSheet')?.classList.remove('on');   // signed in: that sheet is finished either way
    (function w() { if (!st && !fails && Date.now() - t0 < 3000) return void setTimeout(w, 250);   // is this someone being guided?
      if (!stay()) return l.apply(me, a);   // guided: then the location question waits for the trip itself (Go asks it)
      if (S.scanAfterLoc) { S.scanAfterLoc = false; try { scanBookings(null, false); } catch (e) {} } })(); }; }
  const tick = () => { if (signed()) { if (forU !== uid()) { st = null; if (!busy && Date.now() > wait) load(); } } else if (st) { st = null; forU = ''; askedNow = false; wait = 0; } paint(); };
  setTimeout(tick, 700); setInterval(tick, 2500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && open() && step() === 'ask') load(); });   // back from Claude or ChatGPT: was Amova connected there?
})();
"""

# French, Spanish, Farsi, Arabic (the app's own order)
I18N = {
 'Your first trip': ['Votre premier voyage', 'Tu primer viaje', 'اولین سفر شما', 'رحلتك الأولى'],
 'Founding traveler': ['Membre fondateur', 'Viajero fundador', 'مسافر بنیان\u200cگذار', 'عضوية تأسيسية'],
 'How you travel': ['Votre façon de voyager', 'Cómo viajas', 'سبک سفر شما', 'أسلوبك في السفر'],
 'Your first city': ['Votre première ville', 'Tu primera ciudad', 'اولین شهر شما', 'مدينتك الأولى'],
 'Pick 3 places': ['3 lieux à choisir', 'Elige 3 lugares', 'انتخاب 3 جا', 'اختر 3 أماكن'],
 'Ask Amova': ['Demander à Amova', 'Pregunta a Amova', 'از Amova بپرسید', 'اسأل Amova'],
 '2 months of Amova Pro': ["2 mois d'Amova Pro", '2 meses de Amova Pro', '2 ماه Amova Pro', 'شهران من Amova Pro'],
 'In your wallet when all four steps are done': ['Dans votre portefeuille une fois les quatre étapes terminées', 'En tu cartera cuando completes los cuatro pasos', 'وقتی هر چهار مرحله تمام شود، در کیف پول شماست', 'في محفظتك عند إكمال الخطوات الأربع'],
 'Continue': ['Continuer', 'Continuar', 'ادامه', 'متابعة'],
 'All four steps are done': ['Les quatre étapes sont terminées', 'Has completado los cuatro pasos', 'هر چهار مرحله تمام شد', 'اكتملت الخطوات الأربع'],
 'Adding your 2 months to your wallet.': ['Ajout de vos 2 mois à votre portefeuille.', 'Añadiendo tus 2 meses a tu cartera.', 'در حال افزودن 2 ماه به کیف پول شما.', 'نضيف الشهرين إلى محفظتك.'],
 'Tell Amova how you travel': ['Dites à Amova comment vous voyagez', 'Cuéntale a Amova cómo viajas', 'به Amova بگویید چطور سفر می‌کنید', 'أخبر Amova كيف تسافر'],
 'Three quick taps, and every day fits you.': ['Trois réponses rapides, et chaque journée vous correspond.', 'Tres respuestas rápidas y cada día se adapta a ti.', 'با سه انتخاب سریع، هر روز مطابق سلیقهٔ شما چیده می\u200cشود.', 'ثلاث إجابات سريعة، وكل يوم يناسبك.'],
 'This is a sample trip': ['Ceci est un exemple de voyage', 'Este es un viaje de ejemplo', 'این یک سفر نمونه است', 'هذه رحلة نموذجية'], 'Look around, then start your own.': ['Jetez un œil, puis créez le vôtre.', 'Échale un vistazo y luego empieza el tuyo.', 'نگاهی بیندازید، بعد سفر خودتان را شروع کنید.', 'ألقِ نظرة، ثم ابدأ رحلتك.'], 'Start mine': ['Commencer le mien', 'Empezar el mío', 'شروع سفر من', 'ابدأ رحلتي'],
 'Start': ['Commencer', 'Empezar', 'شروع', 'ابدأ'],
 'Choose your first city': ['Choisissez votre première ville', 'Elige tu primera ciudad', 'اولین شهر خود را انتخاب کنید', 'اختر مدينتك الأولى'],
 'Search for it here. You can add more later.': ["Cherchez-la ici. Vous pourrez en ajouter d'autres.", 'Búscala aquí. Luego puedes añadir más.', 'اینجا جستجو کنید. بعداً می‌توانید شهرهای دیگر را هم اضافه کنید.', 'ابحث عنها هنا. يمكنك إضافة المزيد لاحقًا.'],
 'Amova builds the days around it.': ["Amova organise vos journées autour d'elle.", 'Amova organiza los días en torno a ella.', 'Amova روزها را بر اساس آن می\u200cچیند.', 'يرتّب Amova الأيام حولها.'],
 'Choose': ['Choisir', 'Elegir', 'انتخاب', 'اختيار'],
 'Pick 3 places you love': ['Choisissez 3 lieux que vous aimez', 'Elige 3 lugares que te encanten', '3 جایی را که دوست دارید انتخاب کنید', 'اختر 3 أماكن تحبها'],
 'Check your dates here, then explore.': ['Vérifiez vos dates ici, puis explorez.', 'Revisa tus fechas aquí y luego explora.', 'تاریخ‌ها را اینجا بررسی کنید، بعد کاوش کنید.', 'تحقق من تواريخك هنا، ثم استكشف.'],
 'Amova puts them in the best order.': ['Amova les met dans le meilleur ordre.', 'Amova los pone en el mejor orden.', 'Amova آن‌ها را به بهترین ترتیب می‌چیند.', 'يرتبها Amova بأفضل ترتيب.'],
 'Explore': ['Explorer', 'Explorar', 'کاوش', 'استكشف'],
 'See your days': ['Découvrez vos journées', 'Mira tus días', 'روزهایتان را ببینید', 'شاهد أيامك'],
 'Your places are in. Amova has planned the rest.': ['Vos lieux sont ajoutés. Amova a prévu le reste.', 'Ya están tus lugares. Amova ha planificado el resto.', 'مکان\u200cها اضافه شدند. بقیه را Amova برنامه\u200cریزی کرده است.', 'أُضيفت أماكنك، وخطّط Amova للباقي.'],
 'See my days': ['Voir', 'Ver mis días', 'دیدن روزها', 'عرض أيامي'],
 'Ask Amova to change something': ['Demandez un changement à Amova', 'Pídele un cambio a Amova', 'از Amova بخواهید چیزی را تغییر دهد', 'اطلب من Amova تغيير شيء'],
 'Tap one, or ask in your own words.': ['Touchez une suggestion ou demandez à votre façon.', 'Toca una idea o pídelo con tus palabras.', 'یکی را انتخاب کنید یا خواسته\u200cتان را بنویسید.', 'اختر فكرة أو اكتب طلبك بكلماتك.'],
 'Plan with your own AI': ['Planifiez avec votre propre IA', 'Planifica con tu propia IA', 'با هوش مصنوعی خودتان برنامه‌ریزی کنید', 'خطّط بمساعدك الذكي'],
 'Connect Amova to Claude or ChatGPT.': ['Connectez Amova à Claude ou ChatGPT.', 'Conecta Amova con Claude o ChatGPT.', 'Amova را به Claude یا ChatGPT وصل کنید.', 'اربط Amova بـ Claude أو ChatGPT.'],
 'Connect': ['Connecter', 'Conectar', 'اتصال', 'ربط'],
 'Connect Amova to your Claude.': ['Connectez Amova à votre Claude.', 'Conecta Amova con tu Claude.', 'Amova را به Claude خودتان وصل کنید.', 'اربط Amova بحساب Claude الخاص بك.'],
 'Or use Claude or ChatGPT': ['Ou utilisez Claude ou ChatGPT', 'O usa Claude o ChatGPT', 'یا از Claude یا ChatGPT استفاده کنید', 'أو استخدم Claude أو ChatGPT'],
 'Or use your own Claude': ['Ou utilisez votre propre Claude', 'O usa tu propio Claude', 'یا از Claude خودتان استفاده کنید', 'أو استخدم Claude الخاص بك'],
 'Relax day 2': ['Alléger le jour 2', 'Aligera el día 2', 'روز 2 آرام‌تر', 'خفّف اليوم 2'], 'Relax this day': ['Alléger ce jour', 'Aligera este día', 'این روز آرام‌تر', 'خفّف هذا اليوم'],
 'Find a dinner spot': ['Trouver où dîner', 'Busca dónde cenar', 'جایی برای شام', 'مكان للعشاء'],
 'Make day 2 more relaxed': ['Allège le jour 2', 'Haz que el día 2 sea más tranquilo', 'روز 2 را آرام\u200cتر کن', 'اجعل اليوم 2 أكثر هدوءًا'],
 'Make this day more relaxed': ['Allège cette journée', 'Haz que este día sea más tranquilo', 'این روز را آرام\u200cتر کن', 'اجعل هذا اليوم أكثر هدوءًا'],
 'Find a great dinner nearby': ['Trouve un bon restaurant pour dîner à proximité', 'Busca un buen sitio para cenar cerca', 'یک جای عالی برای شام در نزدیکی پیدا کن', 'اعثر على مكان رائع للعشاء قريب'],
 'How do you like to travel?': ['Comment aimez-vous voyager ?', '¿Cómo te gusta viajar?', 'دوست دارید چطور سفر کنید؟', 'ما أسلوبك المفضل في السفر؟'],
 'Amova plans every trip around your answers.': ['Amova planifie chaque voyage selon vos réponses.', 'Amova planifica cada viaje según tus respuestas.', 'Amova هر سفر را بر اساس پاسخ‌های شما برنامه‌ریزی می‌کند.', 'يخطط Amova كل رحلة وفق إجاباتك.'],
 'Who do you usually travel with?': ['Avec qui voyagez-vous en général ?', '¿Con quién sueles viajar?', 'معمولاً با چه کسی سفر می\u200cکنید؟', 'من يرافقك عادةً في السفر؟'],
 'How old are the kids?': ['Quel âge ont les enfants ?', '¿Qué edad tienen los niños?', 'بچه‌ها چند ساله‌اند؟', 'كم أعمار الأطفال؟'],
 'Which pet?': ['Quel animal ?', '¿Qué mascota?', 'کدام حیوان خانگی؟', 'أي حيوان أليف؟'],
 'How full should a day be?': ['Quel rythme pour vos journées ?', '¿Qué ritmo prefieres cada día?', 'برنامهٔ هر روز چقدر فشرده باشد؟', 'ما الإيقاع الذي يناسب يومك؟'],
 'What do you love?': ["Qu'aimez-vous ?", '¿Qué te encanta?', 'چه چیزهایی دوست دارید؟', 'ما اهتماماتك؟'],
 'Just me': ['Juste moi', 'Solo yo', 'فقط خودم', 'أنا فقط'], 'My partner': ['Mon ou ma partenaire', 'Mi pareja', 'همسر یا شریک زندگی\u200cام', 'شريك/ة حياتي'], 'Our kids': ['Nos enfants', 'Nuestros hijos', 'بچه‌ها', 'أطفالنا'],
 'Friends': ['Des amis', 'Amigos', 'دوستان', 'أصدقاء'], 'My parents': ['Mes parents', 'Mis padres', 'پدر و مادرم', 'والداي'], 'Our pet': ['Notre animal', 'Nuestra mascota', 'حیوان خانگی‌مان', 'حيواننا الأليف'],
 'Under 1': ["Moins d'un an", 'Menos de 1', 'زیر 1 سال', 'أقل من سنة'], 'Small dog': ['Petit chien', 'Perro pequeño', 'سگ کوچک', 'كلب صغير'], 'Bigger dog': ['Grand chien', 'Perro grande', 'سگ بزرگ‌تر', 'كلب أكبر'], 'Cat': ['Chat', 'Gato', 'گربه', 'قطة'], 'Another pet': ['Un autre animal', 'Otra mascota', 'حیوان دیگر', 'حيوان آخر'],
 'Next: choose a city': ['Suivant : choisir une ville', 'Siguiente: elegir ciudad', 'بعدی: انتخاب شهر', 'التالي: اختيار مدينة'],
 'Skip for now': ["Passer pour l'instant", 'Omitir por ahora', 'فعلاً رد کنید', 'تخطَّ الآن'],
 'months': ['mois', 'meses', 'ماه', 'شهران'], 'In your wallet, for later': ['Dans votre portefeuille, pour plus tard', 'En tu cartera, para más adelante', 'در کیف پول شما، برای بعد', 'في محفظتك، لوقت لاحق'],
 'Name': ['Nom', 'Nombre', 'نام', 'الاسم'], 'Added on': ['Ajoutés le', 'Añadidos el', 'تاریخ افزودن', 'تاريخ الإضافة'], 'Try again': ['Réessayer', 'Reintentar', 'تلاش دوباره', 'حاول مجددًا'],
 'Your first trip is ready': ['Votre premier voyage est prêt', 'Tu primer viaje está listo', 'اولین سفر شما آماده است', 'رحلتك الأولى جاهزة'],
 'Thank you for being one of our first travelers. Your 2 months of Amova Pro are in your wallet.': ["Merci d'être parmi nos premiers voyageurs. Vos 2 mois d'Amova Pro sont dans votre portefeuille.", 'Gracias por viajar con Amova desde el principio. Tus 2 meses de Amova Pro están en tu cartera.', 'ممنون که از اولین مسافران ما هستید. 2 ماه Amova Pro در کیف پول شماست.', 'شكرًا لأنك معنا منذ البداية. شهران من Amova Pro في محفظتك.'],
 'Back to my trip': ['Retour à mon voyage', 'Volver a mi viaje', 'بازگشت به سفرم', 'العودة إلى رحلتي'], 'See my wallet': ['Voir mon portefeuille', 'Ver mi cartera', 'دیدن کیف پول', 'عرض محفظتي'],
 '2 months of Amova Pro are in your wallet': ["2 mois d'Amova Pro sont dans votre portefeuille", '2 meses de Amova Pro están en tu cartera', '2 ماه Amova Pro در کیف پول شماست', 'شهران من Amova Pro في محفظتك'],
 'You can pick this up any time from your account menu': ['Vous pouvez reprendre à tout moment depuis le menu de votre compte', 'Puedes retomarlo cuando quieras desde el menú de tu cuenta', 'هر وقت خواستید از منوی حساب ادامه دهید', 'يمكنك المتابعة في أي وقت من قائمة حسابك'],
 'Your 2 months were already added with this email': ['Vos 2 mois ont déjà été ajoutés avec cette adresse', 'Tus 2 meses ya se añadieron con este correo', '2 ماه شما قبلاً با همین ایمیل اضافه شده است', 'سبق أن أُضيف الشهران بهذا البريد'],
}
I18P = r"""[/^Your first trip is ready, (.+)$/, ['Votre premier voyage est prêt, $1', 'Tu primer viaje está listo, $1', '$1، اولین سفر شما آماده است', 'رحلتك الأولى جاهزة يا $1']],
    [/^(\d) of 3 picked$/, ['$1 sur 3 choisis', '$1 de 3 elegidos', '$1 از 3 انتخاب شد', 'اخترت $1 من 3']], [/^(\d) of 4$/, ['$1 sur 4', '$1 de 4', '$1 از 4', '$1 من 4']],
    [/^(\d) of 4 steps done$/, ['$1 étapes sur 4 terminées', '$1 de 4 pasos completados', '$1 از 4 مرحله انجام شد', 'اكتملت $1 من أصل 4 خطوات']],
    [/^Added (.+), for later$/, ['Ajoutés le $1, pour plus tard', 'Añadidos el $1, para más adelante', 'افزوده‌شده در $1، برای بعد', 'أُضيف في $1، لوقت لاحق']]"""


def convert(s):
    import json
    if '</style>' not in s or '</body>' not in s or 'function renderFoot' not in s:
        raise SystemExit('firsttrip: marker not found')
    fr = lambda x: x.replace(' ?', '\u00a0?').replace(' :', '\u00a0:')   # French: the mark never drops to a line of its own
    words = {k: [fr(v[0]), *v[1:]] for k, v in I18N.items()}
    js = JS.replace('__I18N__', json.dumps(words, ensure_ascii=False)).replace('__I18P__', I18P)
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + js + '</script>\n' + s[i:]
