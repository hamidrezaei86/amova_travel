#!/usr/bin/env python3
"""Build the app pages from src/app.html.

  python3 build.py staging   -> staging/index.html only
  python3 build.py           -> staging/index.html and index.html (live)

Edit src/app.html, build staging, test, then build live. The iOS/Android
apps copy index.html when they are synced (ios-app, npm run sync).
"""
import sys, re, pathlib
root = pathlib.Path(__file__).resolve().parent
src = (root / 'src/app.html').read_text(encoding='utf-8')

def stage(s):
    def sub(old, new):
        nonlocal s
        if old not in s:
            sys.exit('build: marker not found: ' + old[:60])
        s = s.replace(old, new, 1)
    sub('<title>Amova Travel — free day-by-day trip planner and itinerary builder</title>\n', '<title>Amova Travel (staging)</title>\n<base href="../"><meta name="robots" content="noindex">')
    s, n = re.subn(r"(window\.AMOVA_V = '[^']*)';", r"\1-staging';", s, count=1)
    if not n: sys.exit('build: version marker not found')
    sub("'roam_v2';   //", "'roam_v2_staging';   // staging never touches the live trip   //")
    sub("if (!window.AMOVA_EMBED && 'serviceWorker' in navigator && location.protocol === 'https:' && ", "if (false && 'serviceWorker' in navigator && ")
    s, n = re.subn(r'(</body>)', '<div style="position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:99;background:#ffb000;color:#1d1d1f;font:700 11px/1 system-ui;padding:4px 10px;border-radius:0 0 8px 8px;pointer-events:none">STAGING</div>\n\\1', s, count=1)
    return s

(root / 'staging/index.html').write_text(stage(src), encoding='utf-8')
print('built staging/index.html')
if len(sys.argv) < 2 or sys.argv[1] != 'staging':
    (root / 'index.html').write_text(src, encoding='utf-8')
    print('built index.html (live)')
