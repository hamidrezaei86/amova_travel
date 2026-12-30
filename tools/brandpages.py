"""Bring the static pages (About, Help, Privacy, Terms, guides, language pages, sign-in) into the Bento Pass look:
Manrope, deep teal ink, lagoon links, coral main buttons, cream paper. Safe to run again; build.py runs it every build.

  python3 tools/brandpages.py        -> rewrites the pages in place and prints how many changed
"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SKIP = {'index.html', 'staging/index.html'}   # the app itself is styled by tools/bentopass.py

COLORS = [
    (r'#(14204a|18244a|0c1633|2b3558|1d2b5c)\b', '#0F4C52'), (r'#(6f7894|5d6788|55607f)\b', '#5B7176'),
    (r'#(0b7d70|0b6f64|2f7f76|2f6bff)\b', '#0F7A74'), (r'#2a3a6b\b', '#0F7A74'), (r'#24356a\b', '#0F4C52'), (r'rgba\(\s*36\s*,\s*53\s*,\s*106\s*,', 'rgba(15,76,82,'), (r'#e3f3ef\b', '#E2F3F1'),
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
        'box-shadow:0 16px 36px rgba(15,76,82,.16)}'
        'body>.hero,body>section,body>footer{max-width:1120px;margin-left:auto;margin-right:auto;padding-left:16px;padding-right:16px;box-sizing:border-box}'
        '.steps{list-style:none;padding:0;margin:14px 0 0;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));counter-reset:st}'
        '.steps li{counter-increment:st;background:#fff;border:1px solid #ECE3D6;border-radius:18px;padding:16px 16px 14px;box-shadow:0 6px 16px rgba(15,76,82,.06)}'
        '.steps li::before{content:counter(st);display:inline-flex;width:28px;height:28px;border-radius:50%;align-items:center;justify-content:center;'
        'background:#E2F3F1;color:#0F7A74;font-weight:800;margin-bottom:8px}.steps li p{margin:6px 0 0;color:#5B7176}'
        '.plan.hl{background:linear-gradient(160deg,#1B9C94,#0F4C52)!important}</style>')
# Farsi and Arabic pages keep their own script font, after the Manrope rule
RTLFONT = {'Vazirmatn': '<style id="amova-rtlfont">body,h1,h2,h3{font-family:Vazirmatn,Manrope,system-ui,sans-serif}</style>',
           'Noto Sans Arabic': '<style id="amova-rtlfont">body,h1,h2,h3{font-family:"Noto Sans Arabic",Manrope,system-ui,sans-serif}</style>'}


def brand(s):
    s = s.replace('family=Albert+Sans', 'family=Manrope').replace('"Albert Sans"', 'Manrope').replace('Albert Sans', 'Manrope')
    for a, b in COLORS:
        s = re.sub(a, b, s, flags=re.I)
    if '</head>' in s and 'id="amova-brand"' not in s:
        s = s.replace('</head>', STYLE + '</head>', 1)
    if '</head>' in s and 'class="phones"' in s:
        s = re.sub(r'<style id="amova-lang">.*?</style>', '', s, flags=re.S).replace('</head>', LANG + '</head>', 1)
    for f, tag in RTLFONT.items():
        if 'family=' + f.replace(' ', '+') in s and 'id="amova-rtlfont"' not in s and '</head>' in s:
            s = s.replace('</head>', tag + '</head>', 1)
    if 'id="amova-brand"' in s and 'footer a{display:inline-block}' not in s:
        s = re.sub(r'(<style id="amova-brand">.*?)</style>', lambda m: m.group(1) + 'footer a{display:inline-block}</style>', s, count=1, flags=re.S)
    return s


# Paper look (cream page, borderless white tiles) for About and the language pages. Staging copies get it
# (staging/about.html) straight away; the live pages only once PAPER_LIVE is True (needs the owner's sign-off on the look).
PAPER_LIVE = True
PAPER_PAGES = {'about.html', 'tools/about-soft.body.html', 'fr/index.html', 'es/index.html', 'fa/index.html', 'ar/index.html', 'zh/index.html', 'ru/index.html', 'it/index.html'}
MANROPE = ('<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&amp;display=swap" '
           'rel="stylesheet" id="amova-manrope">')


def paper(s, rel):
    s = re.sub(r'<style id="amova-paper">.*?</style>', '', s, flags=re.S)
    on = rel == 'staging/about.html' or (PAPER_LIVE and rel in PAPER_PAGES)
    if not on or '</head>' not in s:
        return s
    css = re.sub(r'/\*.*?\*/', '', (ROOT / 'tools' / 'paper.css').read_text(encoding='utf-8'), flags=re.S)
    css = re.sub(r'\s*\n\s*', '', css)
    if 'family=Manrope' not in s:   # before the brand block, so later re-appended blocks never move it
        s = s.replace('<style id="amova-brand">', MANROPE + '<style id="amova-brand">', 1) if 'id="amova-brand"' in s else s.replace('</head>', MANROPE + '</head>', 1)
    return s.replace('</head>', '<style id="amova-paper">' + css + '</style></head>', 1)


def run():
    n = 0
    files = [p for p in ROOT.rglob('*.html') if '.git' not in p.parts and 'node_modules' not in p.parts and 'assets' not in p.parts]
    files += [ROOT / 'tools' / 'about-soft.body.html']
    for p in set(files):
        rel = p.relative_to(ROOT).as_posix()
        if rel in SKIP or not p.exists():
            continue
        s = p.read_text(encoding='utf-8')
        t = paper(brand(s), rel)
        if t != s:
            p.write_text(t, encoding='utf-8'); n += 1
    return n


if __name__ == '__main__':
    print('brandpages: changed', run())
