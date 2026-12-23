"""Bring the static pages (About, Help, Privacy, Terms, guides, language pages, sign-in) into the Bento Pass look:
Manrope, deep teal ink, lagoon links, coral main buttons, cream paper. Safe to run again; build.py runs it every build.

  python3 tools/brandpages.py        -> rewrites the pages in place and prints how many changed
"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SKIP = {'index.html', 'staging/index.html'}   # the app itself is styled by tools/bentopass.py

COLORS = [
    (r'#(14204a|18244a|0c1633|2b3558|1d2b5c)\b', '#0F4C52'), (r'#(6f7894|5d6788|55607f)\b', '#5B7176'),
    (r'#(0b7d70|0b6f64|2f7f76|2f6bff)\b', '#0F7A74'), (r'#2a3a6b\b', '#0F7A74'), (r'#e3f3ef\b', '#E2F3F1'),
    (r'#f7f3ea\b', '#FBF5EC'), (r'#e3dccb\b', '#ECE3D6'), (r'#e9b04a\b', '#EE6A50'), (r'#eef0f5\b', '#F6F0E6'),
    (r'rgba\(\s*24\s*,\s*36\s*,\s*74\s*,', 'rgba(15,76,82,'), (r'rgba\(\s*12\s*,\s*22\s*,\s*51\s*,', 'rgba(15,76,82,'),
    (r'rgba\(\s*20\s*,\s*32\s*,\s*74\s*,', 'rgba(15,76,82,'), (r'rgba\(\s*11\s*,\s*125\s*,\s*112\s*,', 'rgba(15,122,116,'),
]
STYLE = ('<style id="amova-brand">body{font-family:Manrope,-apple-system,BlinkMacSystemFont,system-ui,sans-serif}'
         'h1,h2,h3{font-family:Manrope,-apple-system,BlinkMacSystemFont,system-ui,sans-serif;color:#0F4C52}'
         'a{color:#0F7A74}'
         '.btn.p,.btn.n,.cta,.cta.teal,a.open,.open-app{background:#C2503A!important;color:#fff!important;'
         'box-shadow:0 10px 24px rgba(238,106,80,.26)!important;border-color:#C2503A!important}'
         'footer a{display:inline-block}'
         '</style>')
# the language pages (fr, es, fa, ar) share About's stylesheet, which no longer styles their button and phone pictures
LANG = ('<style id="amova-lang">.hero .cta{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 26px;'
        'border-radius:999px;font-weight:700;font-size:16px;text-decoration:none;margin-top:6px}'
        '.hero .note{display:block;margin-top:10px;color:#5B7176;font-size:14px}'
        '.phones{display:flex;gap:12px;justify-content:center;margin:28px auto 0;max-width:640px}'
        '.phones img{display:block;width:31%;max-width:200px;height:auto;border-radius:20px;border:1px solid #ECE3D6;'
        'box-shadow:0 16px 36px rgba(15,76,82,.16)}</style>')


def brand(s):
    s = s.replace('family=Albert+Sans', 'family=Manrope').replace('"Albert Sans"', 'Manrope').replace('Albert Sans', 'Manrope')
    for a, b in COLORS:
        s = re.sub(a, b, s, flags=re.I)
    if '</head>' in s and 'id="amova-brand"' not in s:
        s = s.replace('</head>', STYLE + '</head>', 1)
    if '</head>' in s and 'class="phones"' in s and 'id="amova-lang"' not in s:
        s = s.replace('</head>', LANG + '</head>', 1)
    if 'id="amova-brand"' in s and 'footer a{display:inline-block}' not in s:
        s = re.sub(r'(<style id="amova-brand">.*?)</style>', lambda m: m.group(1) + 'footer a{display:inline-block}</style>', s, count=1, flags=re.S)
    return s


def run():
    n = 0
    files = [p for p in ROOT.rglob('*.html') if '.git' not in p.parts and 'node_modules' not in p.parts and 'assets' not in p.parts]
    files += [ROOT / 'tools' / 'about-soft.body.html']
    for p in set(files):
        rel = p.relative_to(ROOT).as_posix()
        if rel in SKIP or not p.exists():
            continue
        s = p.read_text(encoding='utf-8')
        t = brand(s)
        if t != s:
            p.write_text(t, encoding='utf-8'); n += 1
    return n


if __name__ == '__main__':
    print('brandpages: changed', run())
