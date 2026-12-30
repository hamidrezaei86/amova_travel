"""No Who tab (Dec 29 2026, owner: "Merge Who in the here tab, it already is merged so I want to remove Who tab").
Everything the Who screen did now sits on Where, in a "Who's coming" section under the trip details: the travelers to pick
for this trip, adding a traveler or a colleague, Personal or Business trip, the company and purpose, and colleague invites.
It opens in place from the trip pass tile "Who's coming" (or Step 2 on the welcome card) and closes with Done. The step bar loses Who; every old way into Who (links, the
tile, a new trip, switching Personal/Business) opens Where with the section open. The trip's travelers are kept as they are."""
import sys

CSS = r"""
<style id="amova-nowho">
.steps .step[data-step="who"],#gRail [data-go="who"]{display:none!important}
#v-where #whoBox{margin:14px 0 6px}
#v-where.bp-fold:not(.bp-open)>#whoBox:not(#resume):not(#glance):not([hidden]){display:block!important}
#v-where #whoBox[hidden]{display:none!important}
button.bp-wt{border:0;font:inherit;color:inherit;text-align:inherit;cursor:pointer}
#whoBox .whohd{display:flex;align-items:center;gap:10px;margin:0 0 8px}
#whoBox .whohd h2{font-size:18px;margin:0;flex:1}
#whoBox .whohd .lead{display:none}
#whoBox .whodone{border:0;background:none;color:inherit;font:inherit;font-weight:700;opacity:.75;cursor:pointer;padding:6px 8px;border-radius:12px}
#whoBox .whodone:hover{opacity:1;background:rgba(15,76,82,.06)}
html[data-theme="dark"] body:not(.nodark) </style>
"""

JS = r"""
<script>
(function () {   // Who's coming, on Where
  // the section sits right after the trip details (#glance), never inside it: #glance is redrawn on every change
  const V = () => document.getElementById('v-where'), B = () => document.getElementById('whoBox');
  const place = () => { const v = V(), b = B(); if (!v || !b) return; const at = v.querySelector('#glance');
    if (at && at.nextElementSibling !== b) at.insertAdjacentElement('afterend', b); else if (!at && b.parentElement !== v) v.appendChild(b); };
  const full = renderWho;
  renderWho = function () { const b = B(); if (!b) return; place();
    // closed: nothing extra on Where; the trip pass already shows the travelers, and its Who's coming tile opens this section
    if (!window.whoOpen) { b.innerHTML = ''; b.hidden = true; return; }
    b.hidden = false; full(); b.querySelector('.bp-welcome')?.remove();
    const hd = b.querySelector('.whohd'); if (hd && !hd.querySelector('.whodone')) hd.insertAdjacentHTML('beforeend', '<button type="button" class="whodone" data-whodone aria-expanded="true">Done</button>');
    if (window.whoScroll) { window.whoScroll = false; setTimeout(() => b.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); } };
  document.addEventListener('click', e => { if (e.target.closest('[data-whoopen]')) { window.whoOpen = true; window.whoScroll = true; renderWho(); return; }
    if (e.target.closest('[data-whodone]')) { window.whoOpen = false; renderWho(); B()?.scrollIntoView({ block: 'nearest' }); return; }
    // the welcome card's Start planning goes straight to the city box
    if (e.target.closest('.bp-welcome [data-bpgo="where"]')) setTimeout(() => { const d = document.getElementById('dest'); if (d) { d.scrollIntoView({ behavior: 'smooth', block: 'center' }); d.focus({ preventScroll: true }); } }, 80); });
  try { renderWho(); } catch (e) {}   // the first draw ran before this script: put the section in its place on Where
})();
</script>
"""

REPL = [
    # the step order and every old way into Who open Where, with Who's coming open when it was asked for
    ("const ORDER = ['who', 'where', 'explore', 'stay', 'plan', 'go'];", "const ORDER = ['where', 'explore', 'stay', 'plan', 'go']; window.whoOpen = false; window.whoScroll = false;"),
    ("function go(step) {", "function go(step) { if (step === 'who') { step = 'where'; window.whoOpen = true; window.whoScroll = true; } else if (step !== 'where') window.whoOpen = false;"),
    ("  if (st === 'where') { renderWhere();", "  if (st === 'where') { renderWhere(); renderWho();"),
    ("go(_ws1 || !cities().length ? 'who' : (S.step || 'who'));", "go(_ws1 ? 'who' : !cities().length ? 'where' : (S.step === 'who' ? 'where' : (S.step || 'where')));"),
    ("if (typeof go === 'function') go(cities().length ? (S.step || 'who') : 'who'); }", "if (typeof go === 'function') go(cities().length && S.step && S.step !== 'who' ? S.step : 'where'); }"),
    ("saveNow(); go(S.step || 'where'); });", "saveNow(); go(S.step && S.step !== 'who' ? S.step : 'where'); });"),
    ("saveNow(); go('who'); toast('Account and trip deleted');", "saveNow(); go('where'); toast('Account and trip deleted');"),
    ("if (typeof go === 'function') go(S.step || 'plan'); }", "if (typeof go === 'function') go(S.step === 'who' ? 'where' : (S.step || 'plan')); }"),
    ("$('#setSheet').classList.remove('on'); go('who'); toast(", "$('#setSheet').classList.remove('on'); go('where'); toast("),
    ("toast('A new trip: pick who is coming, then where'); }", "toast('A new trip: pick where you are going, and who is coming'); }"),
    ("Pick who comes on each trip in the Who tab.", "Pick who comes on each trip on the Where screen, under Who's coming."),
    ("Choisissez qui vient dans l'onglet Qui.", "Choisissez qui vient sur l'écran Où, sous Qui vient."),
    ("Elige quién viene en la pestaña Quién.", "Elige quién viene en la pantalla Dónde, en Quién viene."),
    ("در زبانهٔ «چه کسی» انتخاب کنید چه کسی می‌آید.", "در صفحهٔ «کجا»، زیر «چه کسی می‌آید» انتخاب کنید چه کسی می‌آید."),
    ("اختر من يأتي في تبويب «مَن».", "اختر من يأتي في شاشة «أين»، تحت «من سيأتي»."),
    # the new-visitor welcome moves with it: cities first, then who's coming
    ("<div class=\"bp-wt\"><span>Step 1</span><b>Who's coming</b></div><div class=\"bp-wt\"><span>Step 2</span><b>Your cities</b></div>",
     "<div class=\"bp-wt\"><span>Step 1</span><b>Your cities</b></div><button type=\"button\" class=\"bp-wt\" data-whoopen><span>Step 2</span><b>Who's coming</b></button>"),
]


def convert(s):
    for old, new in REPL:
        n = s.count(old)
        if n < 1:
            sys.exit('nowho: marker not found: ' + old[:70])
        s = s.replace(old, new)
    # the welcome pass, shown on Who before, now opens Where when there is no trip yet
    old = "  if (st === 'where') { renderWhere(); renderWho();"
    s = s.replace(old, old + " try { if (!cities().length && !document.querySelector('#v-where .bp-welcome') && typeof bpWelcome === 'function') document.getElementById('v-where').insertAdjacentHTML('afterbegin', bpWelcome()); if (cities().length) document.querySelector('#v-where .bp-welcome')?.remove(); } catch (e) {}", 1)
    i = s.index('</head>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + JS + s[i:]
