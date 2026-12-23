"""Ask Amova as one glowing button beside Settings (Hamid, Dec 23 call). Staging only until the owner says live.
The big Ask Amova and Talk to Amova boxes leave the screens; the button opens the same assistant from every tab,
which first shows suggestions for the tab you are on and your trip, and still does anything you ask from any tab."""

CSS = r'''
/* ===== Ask Amova button (staging) ===== */
#exAsk,.askbar,#voiceOpen{display:none!important}
@property --ag{syntax:'<angle>';inherits:false;initial-value:0deg}
#askTop{position:relative;width:40px;height:40px;flex:none;border:0;padding:0;border-radius:14px;background:transparent;display:grid;place-items:center;cursor:pointer;isolation:isolate;box-shadow:0 0 16px rgba(92,198,189,.45);transition:scale .2s cubic-bezier(.2,.7,.3,1)}
#askTop::before,#askTop::after{content:"";position:absolute;border-radius:16px;background:conic-gradient(from var(--ag),#5CC6BD,#F6DC98,#EE6A50,#1B9C94,#5CC6BD);animation:agspin 3.6s linear infinite;z-index:-1}
#askTop::before{inset:-2.5px;z-index:-2}
#askTop::after{inset:0;border-radius:14px;background:#0F4C52!important;animation:none!important;z-index:-1}   /* the deep-teal face sits over the spinning ring; the ring shows only at the edge */
#askTop .aorb{pointer-events:none}
@media (hover:hover){#askTop:hover{scale:1.08}}
#askTop:active{scale:.95}
#askTop:focus-visible{outline:3px solid #EE6A50;outline-offset:4px}
#askTop.floatask{position:fixed;left:66px;top:calc(13px + env(safe-area-inset-top));z-index:30}
@keyframes agspin{to{--ag:360deg}}
@media (prefers-reduced-motion:reduce){#askTop::before,#askTop::after{animation:none}}
.asktips.ctx{display:flex;flex-direction:column;gap:6px;margin-top:6px}
.asktips.ctx .askcap{font:800 11px/1.2 Manrope,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--bp-sub,#5B7176);margin:6px 2px 2px}
.asktips.ctx .asktip{justify-content:flex-start;text-align:left;border:0!important;background:var(--bp-teal-tint,#E2F3F1)!important;border-radius:14px!important;padding:11px 13px!important;transition:scale .2s cubic-bezier(.2,.7,.3,1)}
@media (hover:hover){.asktips.ctx .asktip:hover{scale:1.02}}
.asktips.ctx .asktip.offer{background:var(--bp-coral-tint,#FDE7DF)!important}
#askTalk{display:inline-flex;align-items:center;gap:6px;border:0;background:none;color:var(--bp-ink,#0F7A74);font:700 13px Manrope,sans-serif;cursor:pointer;padding:6px 2px;margin-top:6px}
'''

JS = r'''
// ===== Ask Amova button (staging) =====
window.askTipsFor = function () {
  const st = S.step || 'where', cs = typeof cities === 'function' ? cities() : [], c = typeof cur === 'function' ? cur() : null, cn = c ? c.name.split(',')[0] : '', last = cs.length ? cs[cs.length - 1].name.split(',')[0] : '';
  const n = (S.plans && PL()?.days?.length) || 0;
  const T = {
    who: [['👨‍👩‍👧', 'Plan for two adults and a 6-year-old'], ['🐶', 'We are bringing our small dog'], ['🧓', 'Keep walking light for my parents']],
    where: cs.length ? [['➕', `Add one more city after ${last}`], ['🌙', `How many nights should we spend in ${cn}?`], ['📅', 'Move the whole trip one week later']]
      : [['🗺️', 'Plan 5 days in Lisbon and Porto in June'], ['☀️', 'Where is warm in February for a week?'], ['🇮🇹', 'Italy for 7 days, first time, by train']],
    explore: [['⭐', `The must-sees in ${cn} I haven't picked`], ['🌧️', `Good picks in ${cn} for a rainy day`], ['🍽️', `Best local food spots in ${cn}`]],
    stay: [['🛏️', `A hotel under $150 near my picks in ${cn}`], ['🤫', 'A quieter area, still walkable'], ['🏙️', `Which area of ${cn} suits us best?`]],
    plan: [['🌿', 'Make day 1 more relaxed'], ['🌅', `Add a sunset spot to day ${Math.min(2, n || 1)}`], ['🍷', 'A dinner place near my last stop']],
    go: [['☕', 'A coffee near me now'], ['😮‍💨', "I'm tired, shorten today"], ['➡️', "What's next and how do I get there?"]] };
  const tips = (T[st] || T.where).slice();
  const offers = cn ? [['🎟️', `Tours and tickets worth booking in ${cn}`, 1]] : [];
  if (st !== 'stay' && cs.length) tips.push(['🛏️', `Change my hotel in ${cn}`]);
  return { tips, offers, cap: { who: 'For your group', where: cs.length ? 'For your route' : 'Start with a sentence', explore: `For ${cn || 'this city'}`, stay: 'For where you stay', plan: 'For your days', go: 'For right now' }[st] || 'Suggestions' };
};
(function () {
  const g = document.getElementById('gear'); if (!g || document.getElementById('askTop')) return;
  const b = document.createElement('button'); b.id = 'askTop'; b.type = 'button'; b.title = 'Ask Amova'; b.setAttribute('aria-label', 'Ask Amova');
  b.innerHTML = typeof aOrb === 'function' ? aOrb(26) : '✨'; b.onclick = () => openAsk();
  g.before(b);
  // on a phone the top bar is hidden and Settings floats top left: the Ask button floats beside it
  const place = () => { const gg = document.getElementById('gear'); if (!gg) return;
    if (gg.classList.contains('floatgear')) { if (b.parentElement !== document.body) document.body.appendChild(b); b.classList.add('floatask'); }
    else if (b.classList.contains('floatask') || b.nextElementSibling !== gg) { gg.before(b); b.classList.remove('floatask'); } };
  if (typeof placeTabs === 'function') { const pt = placeTabs; placeTabs = function () { pt.apply(this, arguments); place(); }; }
  place(); addEventListener('resize', place);
})();
'''

SWAPS = [
    ("${ASK_TIPS.map(([e, t]) => `<button class=\"asktip\" data-tip=\"${t}\"><span aria-hidden=\"true\">${e}</span>${t}</button>`).join('')}</div>`;",
     "${(() => { const A = askTipsFor(); return `<span class=\"askcap\">${esc(A.cap)}</span>` + A.tips.map(([e, t]) => `<button class=\"asktip\" data-tip=\"${esc(t)}\"><span aria-hidden=\"true\">${e}</span>${esc(t)}</button>`).join('') + (A.offers.length ? `<span class=\"askcap\">Offers for your trip</span>` + A.offers.map(([e, t]) => `<button class=\"asktip offer\" data-tip=\"${esc(t)}\"><span aria-hidden=\"true\">${e}</span>${esc(t)}</button>`).join('') : ''); })()}</div>${typeof openVoice === 'function' && SpeechRec ? '<button id=\"askTalk\" type=\"button\" onclick=\"document.getElementById(\\'askSheet\\').classList.remove(\\'on\\');openVoice()\">🎙️ Talk instead</button>' : ''}`;"),
    ('<div class="asktips${started ? \' row\' : \'\'}" aria-label="Try asking">', '<div class="asktips ctx${started ? \' row\' : \'\'}" aria-label="Suggestions">'),
    ("<b>Where are we going?</b><span>Ask for changes, places, hotels or tours. Amova changes the plan for you.</span>",
     "<b>${cities().length ? 'What should I change?' : 'Where are we going?'}</b><span>Ask for anything on any tab: places, hotels, days, tours. Amova does it for you.</span>"),
]

def convert(s):
    for a, b in SWAPS:
        if a not in s:
            raise SystemExit('askbtn: marker not found: ' + a[:70])
        s = s.replace(a, b, 1)
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]   # head style block, not the print template's
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
