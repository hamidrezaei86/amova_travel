"""Ask Amova button glow (staging until the owner says live; Dec 29 2026, owner: "Ask AMova button is kind of hidden.
There should be a glowing ring around the button that glows like a start periodically, or make it look slightly more highlighted.")
Two options on the same button around the Peak icon (the icon stays as he picked it); no border lines, only light:
- A (default here): a soft lagoon glow swells around the button every 7 seconds and a small star twinkles at its corner.
  Only opacity and transform move, so phones keep it cheap. It rests while Ask Amova is open or while someone types,
  and people whose device asks for less motion get a still, soft glow instead.
- B: a steady highlight: a lagoon-to-coral tint on the button and a soft halo, no motion.
  Shown with ?glow=steady, or localStorage amova.glow = 'steady' (for the owner to compare)."""

CSS = r"""
/* Ask Amova glow (staging) */
#acAsk{position:relative;overflow:visible;isolation:isolate}
#acAsk::before{content:"";position:absolute;inset:-2px;border-radius:20px;pointer-events:none;z-index:-1;opacity:0;
  box-shadow:0 0 18px 5px rgba(27,156,148,.55),0 0 5px 1px rgba(238,106,80,.30);animation:askGlow 7s ease-in-out 1.5s infinite;will-change:opacity}
#acAsk::after{content:"";position:absolute;top:-6px;right:-6px;width:15px;height:15px;pointer-events:none;opacity:0;
  background:#FFD27A;clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%);
  filter:drop-shadow(0 0 3px rgba(255,210,122,.9));animation:askStar 7s ease-in-out 1.5s infinite;will-change:transform,opacity}
html[data-theme="dark"] body:not(.nodark) #acAsk::before{box-shadow:0 0 20px 6px rgba(92,198,189,.55),0 0 6px 1px rgba(238,106,80,.35)}
@keyframes askGlow{0%,60%,100%{opacity:0}72%{opacity:1}84%{opacity:.25}92%{opacity:0}}
@keyframes askStar{0%,62%,100%{opacity:0;transform:scale(.2) rotate(0deg)}74%{opacity:1;transform:scale(1) rotate(45deg)}86%{opacity:0;transform:scale(.5) rotate(90deg)}}
/* rests while Ask Amova is open or someone is typing */
body:has(#askSheet.on) #acAsk::before,body:has(#askSheet.on) #acAsk::after,
body:has(input:focus,textarea:focus,[contenteditable="true"]:focus) #acAsk::before,body:has(input:focus,textarea:focus,[contenteditable="true"]:focus) #acAsk::after{animation:none;opacity:0}
@media (prefers-reduced-motion:reduce){#acAsk::before{animation:none;opacity:.5}#acAsk::after{display:none}}
/* B: steady highlight, no motion */
body.glowB #acAsk::before,body.glowB #acAsk::after{display:none}
body.glowB #acAsk{background:linear-gradient(135deg,rgba(27,156,148,.24),rgba(238,106,80,.18))!important;box-shadow:0 0 16px 2px rgba(27,156,148,.32)}
html[data-theme="dark"] body.glowB:not(.nodark) #acAsk{background:linear-gradient(135deg,rgba(92,198,189,.26),rgba(238,106,80,.20))!important;box-shadow:0 0 16px 2px rgba(92,198,189,.30)}
"""

JS = r"""
(function () { try { if (/[?&]glow=steady/.test(location.search)) localStorage.setItem('amova.glow', 'steady'); if (/[?&]glow=ring/.test(location.search)) localStorage.removeItem('amova.glow');
  if (localStorage.getItem('amova.glow') === 'steady') document.body.classList.add('glowB'); } catch (e) {} })();
"""


def convert(s):
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('askglow: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
