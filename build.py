#!/usr/bin/env python3
"""Build the app pages from src/app.html.

  python3 build.py staging   -> staging/index.html only
  python3 build.py           -> staging/index.html and index.html (live)

Edit src/app.html, build staging, test, then build live. The iOS/Android
apps copy index.html when they are synced (ios-app, npm run sync).
"""
import sys, re, pathlib, hashlib
root = pathlib.Path(__file__).resolve().parent
raw = (root / 'src/app.html').read_text(encoding='utf-8')
# Chinese, Russian and Italian: src/lang/<code>.json -> assets/lang/<code>.js, loaded only by travellers who use that language.
# The file name stays the same between releases (the copy inside chat apps may be older than the site); ?v= changes with the words.
import json
(root / 'assets/lang').mkdir(parents=True, exist_ok=True); _lx = ''
for f in sorted((root / 'src/lang').glob('*.json')):
    body = 'window.AMOVA_LX=' + json.dumps({'lang': f.stem, **json.loads(f.read_text(encoding='utf-8'))}, ensure_ascii=False, separators=(',', ':')) + ';\n'
    (root / 'assets/lang' / (f.stem + '.js')).write_text(body, encoding='utf-8'); _lx += body
raw = raw.replace("window.AMOVA_LX_V = ''", f"window.AMOVA_LX_V = '{hashlib.sha256(_lx.encode()).hexdigest()[:8]}'", 1)
# error reports carry the build they came from: a stamp made from the app source and the design files, so it changes only when the code does
_v = hashlib.sha256((raw + ''.join((root / 'tools' / f).read_text(encoding='utf-8') for f in ('bentopass.py', 'darkmode.py'))).encode()).hexdigest()[:10]
raw = re.sub(r"window\.AMOVA_V = '[^']*'", f"window.AMOVA_V = 'b-{_v}'", raw, count=1)
sys.path.insert(0, str(root / 'tools'))
import darkmode   # dark theme made from the stylesheet (Settings > Appearance)
import askbtn      # Ask Amova as one glowing button beside Settings, tab-aware suggestions (live Dec 25, 2026)
import signup      # sign-up round, Dec 25 (live Dec 26, 2026: owner said "Yes. Make everything live.")
import round26     # design round Dec 26: founding card, profile row, feedback button and thank-you note, coral collapse button (live Dec 26, 2026: owner said "Yes, right now.")
import fbcard      # "How was planning this?" card after the first saved trip (live Dec 26, 2026: owner said "Implement it then.")
import placelinks  # the place's own website and ticket page on place cards (live Dec 30, 2026: owner said "Put it live")
import maplayers    # map layers button, Dec 29 (goes live with this pull request, merged only on the owner's yes)
import askglow     # Ask Amova button glow, two options (staging only, Dec 29 2026)
import acctmenu    # account button and menu at the bottom, language pop-up with flags, dark mode switch (live Dec 26, 2026: owner said "Yes, put it live")
import firsttrip   # first trip: four steps and the reward in the wallet (live Dec 30, 2026: owner said "Put it live")
import wallet      # wallet in Settings and one invitation link per account, Dec 26 (live Dec 26, 2026: owner said "Yes. Make everything live.")
import invitemail  # Share > invite by email, Dec 30 (shown only once the server's INVITE_POSTAL is set; before that Share works as before)
import minimal     # minimal pass on the Plan screen, Dec 25 (live Dec 26, 2026: owner said "Yes. Make everything live.")
import glass       # Amova Glass look from Hamid's Dec 24 reference (live Dec 25, 2026: "Yes, with icon A"; staging keeps the compare switch)
import review23    # Dec 23 call review round: no outlines, side panel collapse/resize, settings icon A, paper checklist (live Dec 25, 2026)
import aiorb       # Lagoon Aurora AI orb colours (live Dec 26, 2026: owner said "I say yes, put it live")
import askicons    # Ask Amova icon Peak, light and dark versions (live Dec 26, 2026: owner said "Yes, make all of them live.")
import audioguide   # Audio Guide in Explore, the place card and Plan, with checked guides from audio-guides/ (live Dec 23, 2026: owner said "Put it live")
import pincards   # map pin cards: Add to plan / Stay here, a larger card with history or guest reviews (live Dec 23, 2026: owner said "Put it live")
import tripmail   # trip emails: the switch in Settings > Trips and one question per trip (Dec 30, 2026; hidden until the server turns it on, on the owner's yes)
import mssoon   # Microsoft sign-in shows as coming soon, switched off (Dec 30, 2026, owner asked); remove from both chains to switch it back on
import ctasize   # smaller main coral buttons on phones and in the ChatGPT/Claude window (Dec 29, 2026, owner asked)
import triptitle   # trip title: real trip names, rename, look A (Dec 29, 2026, owner asked; live Dec 30, owner: "Put all five live"; ?title=B/C still switch looks on staging)
import nowho   # no Who tab: Who's coming on Where (Dec 29, 2026, owner asked; live Dec 30, owner: "Put all five live")
import bentopass   # Bento Pass design (lagoon, coral, cream; Manrope) and the compass-in-the-o logo: round 1 live Dec 22; rounds 2-4 live Dec 23, 2026 (owner said "Put it live")
src = nowho.convert(triptitle.convert(mssoon.convert(tripmail.convert(ctasize.convert(firsttrip.convert(maplayers.convert(placelinks.convert(askglow.convert(acctmenu.convert(fbcard.convert(invitemail.convert(wallet.convert(round26.convert(signup.convert(minimal.convert(glass.convert(askbtn.convert(review23.convert(pincards.convert(askicons.convert(aiorb.lagoon(bentopass.dark(darkmode.build(audioguide.convert(bentopass.convert(raw, preview=True), player=True, moods=True)))))), live=True)), live=True))))))), social=True))))))))))   # Ask Amova glow A and Follow Amova in the account menu: live on the owner's yes (pending); Dec 30, 2026: owner said "Put it live" to the website and ticket links; Dec 30, 2026: owner said "Put it live" to the map layers button; Dec 26, 2026: owner said "Yes, put it live" to the account button and menu; Dec 25, 2026: owner said "Yes, with icon A": the review round (no outlines, panel collapse/resize, icon A, paper checklist), the Ask Amova button and the glass look go live   # the dark theme is made from the design's own stylesheet; Audio Guide live Dec 23, 2026; player (chapters, progress bar, natural voice, Trip Pass and Pro) live Dec 23; narrators matched to each place (moods) live Dec 29, owner said "Put voices live"
assets = root / 'assets'

def split(s, prefix):
    """Web pages: move the big style sheet and scripts into content-hashed files under assets/ that browsers keep
    between visits (review AT-19). Same order and same code; only where it lives changes. The iPhone/Android copy
    takes the folder along, and tools/build_widget.py puts the pieces back inline for the chat apps."""
    assets.mkdir(exist_ok=True); used = []
    def put(text, ext):
        name = f'{prefix}.{hashlib.sha256(text.encode()).hexdigest()[:10]}.{ext}'
        (assets / name).write_text(text, encoding='utf-8'); used.append(name); return 'assets/' + name
    def css(m):
        body = m.group(1)
        return m.group(0) if len(body) < 20000 else f'<link rel="stylesheet" href="{put(body, "css")}">'
    h, b = s.split('<body', 1)   # only the page's own style sheet in <head>, never a <style> inside a script's text
    s = re.sub(r'<style>(.*?)</style>', css, h, count=1, flags=re.S) + '<body' + b
    def js(m):
        attrs, body = m.group(1), m.group(2)
        if len(body) < 8000 or 'src=' in attrs or 'ld+json' in attrs: return m.group(0)
        return f'<script{attrs} src="{put(body, "js")}"></script>'
    s = re.sub(r'<script([^>]*)>(.*?)</script>', js, s, flags=re.S)
    return s, used

def stage(s):
    s = bentopass.dark(darkmode.build(audioguide.convert(bentopass.convert(s, preview=True), player=True, moods=True)))   # live design plus the next round under review (CSS2/JS2) and the Audio Guide (player=True: chapters, progress bar, natural voice under review)
    s = aiorb.lagoon(s)   # Lagoon Aurora orb under review
    s = askicons.convert(s)   # Ask Amova icon: Peak, light and dark (live too)
    s = pincards.convert(s)   # map pin cards (live too)
    s = review23.convert(s)   # Dec 23 review round (staging only)
    s = askbtn.convert(s)   # Ask Amova button (staging only)
    s = glass.convert(s)   # Amova Glass look, switchable (staging only)
    s = minimal.convert(s)   # minimal pass on the Plan screen (staging until the owner says live)
    s = signup.convert(s)   # sign-up round: save a shared plan, invite companions, quiet save line on Plan (staging until the owner says live)
    s = round26.convert(s)   # design round Dec 26 (live too)
    s = wallet.convert(s)   # wallet and invitation link (staging until the owner says live)
    s = invitemail.convert(s)   # Share > invite by email (live too)
    s = fbcard.convert(s)   # feedback card after the first saved trip (live too)
    s = acctmenu.convert(s, social=True)   # account button and menu (live too); social=True: Follow Amova in the menu, social rows out of Help (live too, on the owner's yes)
    s = placelinks.convert(s)   # official website and ticket links on place cards (live too)
    s = askglow.convert(s)   # Ask Amova button glow: ring with a star (A) or steady highlight (B, ?glow=steady) (live too, on the owner's yes)
    s = maplayers.convert(s)   # map layers button (live too)
    s = firsttrip.convert(s)   # first trip steps and reward (live too)
    s = tripmail.convert(s)   # trip emails (hidden until the server turns them on)
    s = mssoon.convert(s)   # Microsoft coming soon (live too)
    s = ctasize.convert(s)   # smaller main coral buttons on phones and in the ChatGPT/Claude window (live too)
    s = triptitle.convert(s)   # trip title look A, rename (live too)
    s = nowho.convert(s)   # no Who tab, Who's coming on Where (live too)
    def sub(old, new):
        nonlocal s
        if old not in s:
            sys.exit('build: marker not found: ' + old[:60])
        s = s.replace(old, new, 1)
    sub('<title>Amova Travel — day-by-day trip planner and itinerary builder</title>\n', '<title>Amova Travel (staging)</title>\n<base href="../"><meta name="robots" content="noindex">')
    s, n = re.subn(r"(window\.AMOVA_V = '[^']*)';", r"\1-staging';", s, count=1)
    if not n: sys.exit('build: version marker not found')
    sub("'roam_v2';   //", "'roam_v2_staging';   // staging never touches the live trip   //")
    sub("if (!window.AMOVA_EMBED && 'serviceWorker' in navigator && location.protocol === 'https:' && ", "if (false && 'serviceWorker' in navigator && ")
    s, n = re.subn(r'(</body>)', '<div style="position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:99;background:#ffb000;color:#1d1d1f;font:700 11px/1 system-ui;padding:4px 10px;border-radius:0 0 8px 8px;pointer-events:none">STAGING</div>\n\\1', s, count=1)
    return s

st, used_st = split(stage(raw), 'staging')
(root / 'staging/index.html').write_text(st, encoding='utf-8')
print('built staging/index.html')
live_only = len(sys.argv) < 2 or sys.argv[1] != 'staging'
if live_only:
    lv, used_lv = split(src, 'app')
    (root / 'index.html').write_text(lv, encoding='utf-8')
    print('built index.html (live)')
# keep the files the two pages use now, the ones the last five live releases used and the last two test-site builds: a page that a browser tab, its back
# button or the service worker still holds from an earlier release asks for those, and opened without its styling when they
# were gone (Dec 30 2026). Files of those releases that an earlier build already removed are put back from git.
keep = set(re.findall(r'assets/([\w.-]+)', (root / 'index.html').read_text(encoding='utf-8') + st))
def _git(*a):
    import subprocess
    return subprocess.run(['git', *a], cwd=root, capture_output=True, text=True, check=True).stdout
try:
    _revs = [(r, 'index.html') for r in _git('log', '-n5', '--format=%H', 'origin/main', '--', 'index.html').split()] + \
            [(r, 'staging/index.html') for r in _git('log', '-n2', '--format=%H', 'origin/main', '--', 'staging/index.html').split()]
except Exception:
    _revs = None   # no origin/main to read: remove nothing this time
if _revs is None: keep = None
else:
    for _r, _p in _revs:
        if True:
            try: _names = set(re.findall(r'assets/([\w.-]+)', _git('show', _r + ':' + _p)))
            except Exception: continue
            for _n in _names - keep:
                if re.match(r'(app|staging)\.[0-9a-f]{10}\.(js|css)$', _n) and not (assets / _n).exists():
                    try: (assets / _n).write_text(_git('show', _r + ':assets/' + _n), encoding='utf-8')
                    except Exception: pass
            keep |= _names
for f in assets.glob('*'):
    if keep is not None and re.match(r'(app|staging)\.[0-9a-f]{10}\.(js|css)$', f.name) and f.name not in keep: f.unlink()
# the Amova app shown inside Claude (server/mcp-app.js) is generated from the live page; rebuild it with every live build so it never falls behind
if live_only:
    import subprocess
    subprocess.run([sys.executable, str(root / 'tools/build_widget.py')], check=True)
# the static pages (About, Help, Privacy, Terms, guides, language pages) follow the same look as the app
import subprocess as _sp
_sp.run([sys.executable, str(root / 'tools/brandpages.py')], check=True)
