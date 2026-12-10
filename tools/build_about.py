"""Build the soft-redesign landing page.

  python3 tools/build_about.py           -> staging/about.html (preview, noindex, links point one folder up)
  python3 tools/build_about.py live      -> about.html (the live landing page)

The <head> (title, meta, hreflang, JSON-LD) is taken from the current about.html so SEO stays the same;
only the style and body come from tools/about-soft.body.html.
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
live = len(sys.argv) > 1 and sys.argv[1] == 'live'
src = open(os.path.join(ROOT, 'about.html'), encoding='utf-8').read()
body = open(os.path.join(ROOT, 'tools', 'about-soft.body.html'), encoding='utf-8').read()

head = src[:src.index('<style>')] if '<style>' in src[:src.index('<body')] else src[:src.index('</head>')]
if not live:
    head = re.sub(r'(href|src)="(?!https?:|#|/|mailto:)([^"]+)"', r'\1="../\2"', head)
    head = head.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="robots" content="noindex">', 1)
out = head + body.replace('{R}', '' if live else '../')
dst = os.path.join(ROOT, 'about.html' if live else os.path.join('staging', 'about.html'))
open(dst, 'w', encoding='utf-8').write(out)
print('built', os.path.relpath(dst, ROOT))
