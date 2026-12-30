"""Microsoft sign-in shows as coming soon (Dec 30 2026, owner: "For Microsoft, put a sign of coming soon and the link should be
disabled for now. The button should be there but no backend because Microsoft is not connected yet.")
The Continue with Microsoft button (sign-in sheet) and the Microsoft button under Add account (Settings) stay where they are,
switched off (disabled: no click, tap or keyboard), with a small "Coming soon" label that screen readers read too.
No one had signed in with Microsoft when this went in (checked in the trip store, Dec 30). To switch Microsoft back on,
take mssoon.convert out of the two chains in build.py."""
import sys

CSS = r"""
<style id="amova-mssoon">
.sbtn.soon,.addb.soon{opacity:.6;cursor:default;pointer-events:none}
.soonl{font-style:normal;font-size:11px;font-weight:800;letter-spacing:.02em;padding:2px 8px;border-radius:999px;background:rgba(27,156,148,.12);color:#0F7A74;white-space:nowrap}
html[data-theme="dark"] body:not(.nodark) .soonl{background:rgba(92,198,189,.16);color:#8fe0d6}
.addb.soon{display:inline-flex;align-items:center;gap:6px;width:auto!important;padding:0 10px!important}
.mssr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
</style>
"""

REPL = [
    ('<button class="sbtn" data-sign="microsoft">${ICON.microsoft}<span>Continue with Microsoft</span></button>',
     '<button class="sbtn soon" type="button" disabled aria-disabled="true">${ICON.microsoft}<span>Continue with Microsoft</span><em class="soonl">Coming soon</em></button>'),
    ('<button class="mini addb" data-add="microsoft" aria-label="Add a Microsoft account">${ICON.microsoft}</button>',
     '<button class="mini addb soon" type="button" disabled aria-disabled="true">${ICON.microsoft}<span class="mssr">Add a Microsoft account</span><em class="soonl">Coming soon</em></button>'),
]


def convert(s):
    for old, new in REPL:
        if s.count(old) != 1:
            sys.exit('mssoon: marker not found once: ' + old[:60])
        s = s.replace(old, new)
    i = s.index('</head>')
    return s[:i] + CSS + s[i:]
