"""Minimal pass on the Plan screen (staging until the owner says live; his Dec 23 rule: "a minimal design, yet give all
the required information"). Nothing is removed from the plan itself, only repeated or rarely used pieces are folded:
- the Audio Guide hint card goes (every stop already has its headphones button);
- the weather line joins the day card's chips ("15° / 8° · 6% rain");
- "Add to day N" shows as one button that opens the categories and the search;
- the row of eight plan actions shows Share trip and Add to calendar, with the rest under More.
"""

CSS = r"""
#planOut .agplan{display:none}
#planOut .wxline{display:none}
#planOut .hstats span.mwx{white-space:nowrap}
/* the day card's chips line up: the Tighten this day button is the same height and look as the other chips (white on the photo), in light and dark */
html body:not(#_):not(#__) #planOut .hero .hstats{align-items:center}
html body:not(#_):not(#__) #planOut .hero .hstats span{white-space:nowrap}
html body:not(#_):not(#__) #planOut .hero .hstats .mini{margin:0!important;padding:4px 10px!important;min-height:0!important;height:auto!important;line-height:17px!important;font-size:12px!important;font-weight:700!important;border:0!important;border-radius:999px!important;background:rgba(238,106,80,.85)!important;color:#fff!important;white-space:nowrap;box-shadow:none!important}

#planOut .addbox:not(.mopen)>.chips,#planOut .addbox:not(.mopen)>.field{display:none}
#planOut .addbox:not(.mopen){background:none!important;box-shadow:none!important;padding:4px 0!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
#planOut .addbox>b.mbtn{display:inline-flex;align-items:center;gap:6px;cursor:pointer;border-radius:999px;padding:9px 16px;background:var(--bp-teal-tint,#E2F3F1);color:#0F4C52;font-weight:700;transition:scale .15s}
#planOut .addbox>b.mbtn:hover{scale:1.04}
html[data-theme="dark"] #planOut .addbox>b.mbtn{background:rgba(43,211,192,.14);color:#EAF4F2}
#planOut .seg:not(.mmore)>button:nth-child(n+3):not(.mtog){display:none}
#planOut .seg .mtog{order:99}
"""

JS = r"""
(function () {   // minimal pass (staging)
  const out = document.getElementById('planOut'); if (!out) return;
  let addOpen = false, moreOpen = false;
  const tidy = () => {
    const wx = out.querySelector('.wxline'), hs = out.querySelector('.hero .hstats');
    if (wx && hs && !hs.querySelector('.mwx')) { const t = wx.textContent.replace(/\s+/g, ' ').trim().replace('chance of rain', 'rain'); if (t) { const s = document.createElement('span'); s.className = 'mwx'; s.textContent = t; hs.appendChild(s); } }
    const ab = out.querySelector('.addbox');
    if (ab) { const b = ab.querySelector(':scope > b'); if (b && !b.classList.contains('mbtn')) { b.classList.add('mbtn'); b.setAttribute('role', 'button'); b.tabIndex = 0; b.setAttribute('aria-expanded', String(addOpen)); b.textContent = '+ ' + b.textContent.trim();
        const tg = () => { addOpen = !addOpen; ab.classList.toggle('mopen', addOpen); b.setAttribute('aria-expanded', String(addOpen)); if (addOpen) ab.querySelector('.field input')?.focus(); };
        b.addEventListener('click', tg); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } }); }
      ab.classList.toggle('mopen', addOpen); }
    const seg = out.querySelector('.seg');
    if (seg && seg.children.length > 3 && !seg.querySelector('.mtog')) { const m = document.createElement('button'); m.type = 'button'; m.className = 'pill sm mtog'; m.textContent = moreOpen ? 'Less' : 'More'; m.setAttribute('aria-expanded', String(moreOpen));
      m.addEventListener('click', () => { moreOpen = !moreOpen; seg.classList.toggle('mmore', moreOpen); m.textContent = moreOpen ? 'Less' : 'More'; m.setAttribute('aria-expanded', String(moreOpen)); });
      seg.appendChild(m); seg.classList.toggle('mmore', moreOpen); }
  };
  new MutationObserver(tidy).observe(out, { childList: true, subtree: true }); tidy();
})();
"""

def convert(s):
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('minimal: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
