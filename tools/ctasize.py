"""Smaller main coral buttons on phones and inside the Amova window in ChatGPT and Claude (Dec 29 2026, owner: "The main orange
buttons seem to be to large or their font seem to be too large. For computer, it is ok, but too large for mobile or Chatgpt/claude.").
Computers keep the current size. Each button stays at least 44 px tall so it is still easy to tap, and still reads as the main action."""

CSS = r"""
<style id="amova-ctasize">
@media (max-width:820px){
  html body .cta,html body .cta.teal,html body .cta.coral{font-size:15.5px!important;font-weight:700!important;min-height:46px!important;padding:11px 18px!important;line-height:1.25!important}
  html body .bp-btn{font-size:15px!important;font-weight:700!important;min-height:44px!important;padding:8px 14px!important}
  html body .ppbig .pbgo{font-size:14px!important;font-weight:700!important;min-height:44px!important}
}
html.embed body .cta,html.embed body .cta.teal,html.embed body .cta.coral{font-size:15px!important;font-weight:700!important;min-height:44px!important;padding:10px 16px!important;line-height:1.25!important}
html.embed body .bp-btn{font-size:14.5px!important;font-weight:700!important;min-height:44px!important;padding:8px 14px!important}
html.embed body .ppbig .pbgo{font-size:14px!important;font-weight:700!important;min-height:44px!important}
html.embed body .foot .cta{min-height:44px!important}
</style>
"""

def convert(s):
    if '</head>' not in s:
        raise SystemExit('ctasize: marker not found')
    i = s.index('</head>')
    return s[:i] + CSS + s[i:]
