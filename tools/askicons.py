"""Ask Amova icon: Peak (owner's pick, Dec 26 2026 call: "Okay, go with pick." for 16 Peak, and
"they should be in two different colors ... dark mode and light mode").
Two blades of light lean into an A under a guiding star. Same shape in both modes; colours switch with
html[data-theme]: light mode is a cream tile with a warm sand glow, deep-teal and coral blades lit toward the apex and a bright coral star (Dec 26 call: "Sure" to a more luminous light mode), dark mode
is the deep-teal tile with glowing aqua and sand-coral blades and a warm white star.
Moves in four states: rest (star breathes), listen (blades open), think (star circles the A), speak
(star pulses, blades shimmer). Respects reduced motion. Replaces the aOrb() orb. Apply after aiorb.lagoon()."""
import json, re

LB = 'M60 330 C60 330 176 80 196 74 C214 70 226 86 218 104 L146 330Z'
RB = 'M340 330 C340 330 224 80 204 74 C186 70 174 86 182 104 L254 330Z'
PEAK = ('<rect class="tile pk-tile" x="10" y="10" width="380" height="380" rx="132" fill="#FBF5EC" stroke="url(#apR)" stroke-width="10"/>'
        '<ellipse class="pkw" cx="200" cy="150" rx="150" ry="140" fill="url(#pkW)"/>'
        '<g transform="translate(4 34) scale(.98)">'
        '<g class="pkl"><path d="' + LB + '" fill="url(#pkL)"/></g>'
        '<g class="pkr"><path d="' + RB + '" fill="url(#pkR)"/></g>'
        '<path class="pkov" d="' + RB + '" clip-path="url(#pkC)" fill="#F6DC98"/></g>'
        '<g class="pko"><g class="pks"><circle class="pkh" cx="200" cy="65" r="44" fill="url(#pkGL)"/><circle class="pkc" cx="200" cy="65" r="11" fill="#EE6A50"/><circle cx="200" cy="65" r="5" fill="#FFF4E0"/></g></g>')

JS = ("const ASK_PEAK = " + json.dumps(PEAK) + ";\n"
      "function aOrb(sz, st) { return `<span class=\"aorb apeak\" data-state=\"${st || 'rest'}\" style=\"width:${sz}px;height:${sz}px\" aria-hidden=\"true\"><svg viewBox=\"0 0 400 400\" width=\"${sz}\" height=\"${sz}\">${ASK_PEAK}</svg></span>`; }")

DEFS = ('<linearGradient id="apR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5CC6BD"/><stop offset=".5" stop-color="#F6DC98"/><stop offset="1" stop-color="#EE6A50"/></linearGradient>'
        '<linearGradient id="pkL" x1="0" y1="1" x2="1" y2="0"><stop class="pkl0" offset="0"/><stop class="pklm" offset=".7"/><stop class="pkl1" offset="1"/></linearGradient>'
        '<linearGradient id="pkR" x1="1" y1="1" x2="0" y2="0"><stop class="pkr0" offset="0"/><stop class="pkrm" offset=".65"/><stop class="pkr1" offset="1"/></linearGradient>'
        '<radialGradient id="pkG"><stop offset="0" stop-color="#FFF4E0"/><stop offset=".35" stop-color="#F6A07F"/><stop offset="1" stop-color="#EE6A50" stop-opacity="0"/></radialGradient><radialGradient id="pkGL"><stop offset="0" stop-color="#FFF4E0"/><stop offset=".16" stop-color="#EE6A50"/><stop offset=".45" stop-color="#EE6A50" stop-opacity=".4"/><stop offset="1" stop-color="#EE6A50" stop-opacity="0"/></radialGradient><radialGradient id="pkW"><stop offset="0" stop-color="#F6DC98" stop-opacity=".75"/><stop offset=".55" stop-color="#F6DC98" stop-opacity=".25"/><stop offset="1" stop-color="#F6DC98" stop-opacity="0"/></radialGradient>'
        '<clipPath id="pkC"><path d="' + LB + '"/></clipPath>')

CSS = r'''
/* ===== Ask Amova icon: Peak, light and dark (staging) ===== */
#askTop .aorb .tile{display:none}
html:not([data-theme="dark"]) #askTop::after{background:#FBF5EC!important}
html:not([data-theme="dark"]) #askTop{box-shadow:0 0 14px rgba(238,106,80,.28)}
.pk-tile{fill:#FBF5EC}
.pkl0{stop-color:#0A3A3F}.pklm{stop-color:#178F89}.pkl1{stop-color:#7FD3CB}
.pkr0{stop-color:#C2412C}.pkrm{stop-color:#EE6A50}.pkr1{stop-color:#F8C99A}
.pkov{fill:#FFF4E0}
.pkc{fill:#EE6A50}
.pkh{fill:url(#pkGL)}
html[data-theme="dark"] .pk-tile{fill:#0F4C52}
html[data-theme="dark"] .pkw{display:none}
html[data-theme="dark"] .pkl0{stop-color:#0E6166}html[data-theme="dark"] .pklm{stop-color:#45A8A3}html[data-theme="dark"] .pkl1{stop-color:#5CC6BD}
html[data-theme="dark"] .pkr0{stop-color:#EE6A50}html[data-theme="dark"] .pkrm{stop-color:#F3B47F}html[data-theme="dark"] .pkr1{stop-color:#F6DC98}
html[data-theme="dark"] .pkov{fill:#FFF1DA}
html[data-theme="dark"] .pkc{fill:#FFF4E0}
html[data-theme="dark"] .pkh{fill:url(#pkG)}
.apeak .pko{transform-origin:200px 190px}
.apeak .pks{transform-origin:200px 65px;animation:pk-breathe 3.2s ease-in-out infinite}
.apeak .pkl,.apeak .pkr{transition:translate .3s}
.apeak .pkov{transition:opacity .3s}
.apeak[data-state="listen"] .pkl{animation:pk-openl .55s ease-in-out infinite alternate}
.apeak[data-state="listen"] .pkr{animation:pk-openr .55s ease-in-out infinite alternate}
.apeak[data-state="listen"] .pkov{opacity:0}
.apeak[data-state="listen"] .pks{animation:pk-breathe .55s ease-in-out infinite alternate}
.apeak[data-state="think"] .pko{animation:pk-orbit 1.6s linear infinite}
.apeak[data-state="think"] .pks{animation:none;scale:.8}
.apeak[data-state="speak"] .pks{animation:pk-pulse .42s ease-in-out infinite alternate}
.apeak[data-state="speak"] .pkl,.apeak[data-state="speak"] .pkr{animation:pk-shim .42s ease-in-out infinite alternate}
.apeak[data-state="speak"] .pkr{animation-delay:-.21s}
@keyframes pk-breathe{0%,100%{scale:1}50%{scale:1.14}}
@keyframes pk-openl{to{translate:-10px 4px}}
@keyframes pk-openr{to{translate:10px 4px}}
@keyframes pk-orbit{to{rotate:360deg}}
@keyframes pk-pulse{from{scale:1}to{scale:1.45}}
@keyframes pk-shim{from{opacity:1}to{opacity:.72}}
@media (prefers-reduced-motion:reduce){.apeak *{animation:none!important;transition:none!important}.apeak[data-state="listen"] .pkov{opacity:1}}
'''

def convert(s):
    s, n = re.subn(r"function aOrb\(sz, st\) \{ return `<span class=\"aorb\".*?</svg></span>`; \}", lambda m: JS, s, count=1, flags=re.S)
    if not n: raise SystemExit('askicons: aOrb not found')
    old = '<radialGradient id="aoL"'
    if old not in s: raise SystemExit('askicons: defs marker not found')
    s = s.replace(old, DEFS + old, 1)
    if '</style>' not in s: raise SystemExit('askicons: no style tag')
    s = s.replace('</style>', CSS + '</style>', 1)
    old_v = "o.dataset.state = phase === 'listening' || phase === 'speaking' ? 'listen' : phase === 'thinking' ? 'think' : 'rest';"
    if old_v not in s: raise SystemExit('askicons: voice state marker not found')
    s = s.replace(old_v, "o.dataset.state = phase === 'listening' ? 'listen' : phase === 'speaking' ? 'speak' : phase === 'thinking' ? 'think' : 'rest';", 1)
    old_a = ".finally(() => { if (ao) ao.dataset.state = 'rest'; })"
    if old_a not in s: raise SystemExit('askicons: answer marker not found')
    s = s.replace(old_a, ".finally(() => { if (ao) { ao.dataset.state = 'speak'; setTimeout(() => { if (ao.dataset.state === 'speak') ao.dataset.state = 'rest'; }, 1300); } })", 1)
    return s
