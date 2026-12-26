"""Dark theme for the app, made at build time from the app's own stylesheet.

Every light background becomes a dark surface of the same hue, every dark text colour becomes a light one,
lines follow the text. Each changed declaration is repeated under html[data-theme="dark"], with !important,
in the same order as the original, so the cascade between rules stays the same. Brand colours (teal, gold,
coral) keep their hue; light tints of them become deep tints. The map gets a dark filter.
"""
import colorsys
import re

HEX = re.compile(r'#([0-9a-fA-F]{3,8})\b')
RGB = re.compile(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)')
KEEP_VARS = re.compile(r'(act|teal|gold|coral|accent|sun|lav|peach|grad|tealbtn|float|lift|sh|r)$')


def _parse(c):
    m = HEX.fullmatch(c)
    if m:
        h = m.group(1)
        if len(h) in (3, 4):
            h = ''.join(x * 2 for x in h)
        r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1
        return r, g, b, a
    m = RGB.fullmatch(c)
    if m:
        return float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4)) if m.group(4) else 1
    return None


def _fmt(r, g, b, a):
    r, g, b = (max(0, min(255, round(x))) for x in (r, g, b))
    return f'#{r:02x}{g:02x}{b:02x}' if a >= 1 else f'rgba({r},{g},{b},{a:.3g})'


def _hls(r, g, b):
    return colorsys.rgb_to_hls(r / 255, g / 255, b / 255)


def dark_bg(c):
    p = _parse(c)
    if not p:
        return c
    r, g, b, a = p
    h, l, s = _hls(r, g, b)
    if l < .55:
        return c  # already dark or a brand fill
    if l > .97 and a < 1:
        return _fmt(20, 27, 40, a)  # white glass
    nl = .105 + (1 - l) * .55
    ns = s * (.55 if s > .2 else .35)
    rr, gg, bb = colorsys.hls_to_rgb(h, nl, ns)
    return _fmt(rr * 255, gg * 255, bb * 255, a)


def light_fg(c):
    p = _parse(c)
    if not p:
        return c
    r, g, b, a = p
    h, l, s = _hls(r, g, b)
    if l > .6:
        return c  # already light (white text on a fill)
    if s > .35 and .2 < l < .6:
        nl = min(.78, l + .32)  # brand colour used as text: brighter, same hue
        rr, gg, bb = colorsys.hls_to_rgb(h, nl, min(1, s))
        return _fmt(rr * 255, gg * 255, bb * 255, a)
    nl = .93 - l * .55
    rr, gg, bb = colorsys.hls_to_rgb(h, nl, s * .4)
    return _fmt(rr * 255, gg * 255, bb * 255, a)


def line(c):
    p = _parse(c)
    if not p:
        return c
    r, g, b, a = p
    h, l, s = _hls(r, g, b)
    if l < .45 and a < .5:
        return _fmt(220, 230, 245, min(.3, a * 1.4))  # hairline: light on dark
    if l > .75:
        return _fmt(255, 255, 255, .1 if a >= 1 else min(.18, a))  # light border: soft light line
    return c


def _map_colors(val, fn):
    def sub(m):
        return fn(m.group(0))
    val = HEX.sub(sub, val)
    return RGB.sub(sub, val)


BG_PROPS = ('background', 'background-color', 'background-image')
FG_PROPS = ('color', 'fill', 'caret-color', '-webkit-text-fill-color')
LINE_PROPS = ('border', 'border-color', 'border-top', 'border-bottom', 'border-left', 'border-right', 'border-top-color',
              'border-bottom-color', 'outline', 'outline-color', 'stroke', 'text-decoration-color', 'column-rule')


INK_VAR = re.compile(r'var\(--(ink|n-text|p-ink|s-ink|night|text)\b')


def _decls(body):
    out = []
    inv = False
    clip = 'background-clip' in body   # gradient text keeps its own background
    for d in re.split(r';(?![^(]*\))', body):
        if ':' not in d:
            continue
        k, v = d.split(':', 1)
        k = k.strip().lower()
        v = v.strip()
        if not v:
            continue
        imp = v.endswith('!important')
        v0 = v[:-10].strip() if imp else v
        if k.startswith('--'):
            if KEEP_VARS.search(k) and not re.search(r'(-t|tint|t2|bg|surface|line|glass|edge)$', k):
                continue
            p = _parse(v0)
            if p is None and 'gradient' not in v0:
                continue
            if p is not None:
                l = _hls(*p[:3])[1]
                nv = dark_bg(v0) if l > .6 else (line(v0) if 'line' in k or 'edge' in k else light_fg(v0))
            else:
                nv = _map_colors(v0, dark_bg)
        elif k in BG_PROPS:
            if clip or 'url(' in v0:
                continue   # images (select arrows, icons) and gradient text are left as they are
            nv = _map_colors(v0, dark_bg)
            if k == 'background' and _parse(v0) is not None:
                k = 'background-color'   # a plain colour: change only the colour, so another rule's image and repeat stay
        elif k in FG_PROPS:
            nv = _map_colors(v0, light_fg)
        elif k in LINE_PROPS:
            nv = _map_colors(v0, line)
        elif k == 'box-shadow' and 'inset' in v0:
            nv = _map_colors(v0, line)
        else:
            continue
        if nv != v0 or not k.startswith('--'):
            out.append(f'{k}:{nv}!important')   # unchanged ones too, so a later rule still wins over an earlier one
        if k in BG_PROPS and INK_VAR.search(v0):
            inv = True
    if inv:
        out = [d for d in out if not d.startswith('color:')] + ['color:#0c1633!important']   # an ink-coloured fill turns light in the dark theme: its text turns dark
    return out


def _prefix(sel):
    parts = []
    for s in sel.split(','):
        s = s.strip()
        if not s or s.startswith('@') or s.startswith('from') or s.startswith('to') or re.match(r'^\d+%', s):
            return None
        if ':not(.nodark)' in s:   # a rule already written for the dark theme by hand: leave it as it is
            return None
        if s.startswith(':root'):
            parts.append('html[data-theme="dark"]' + s[5:])
        elif re.match(r'^html\b', s):
            parts.append('html[data-theme="dark"]' + s[4:])
        else:
            parts.append('html[data-theme="dark"] ' + s)
    return ','.join(parts)


def _walk(css):
    out = []
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        head = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == '{':
                depth += 1
            elif css[k] == '}':
                depth -= 1
            k += 1
        body = css[j + 1:k - 1]
        head = re.sub(r'/\*.*?\*/', '', head, flags=re.S).strip()
        if head.startswith('@media') or head.startswith('@supports'):
            inner = _walk(body)
            if inner:
                out.append(head + '{' + inner + '}')
        elif head.startswith('@'):
            pass  # keyframes, font-face
        elif head:
            d = _decls(body)
            sel = _prefix(head)
            if d and sel:
                out.append(sel + '{' + ';'.join(d) + '}')
        i = k
    return ''.join(out)


EXTRA = '''
html[data-theme="dark"]{color-scheme:dark}
html[data-theme="dark"] .logo span{background-image:linear-gradient(100deg,#eef2fa 0%,#eef2fa 38%,#e2b65a 50%,#eef2fa 62%,#eef2fa 100%)!important}
html[data-theme="dark"] .maplibregl-ctrl button .maplibregl-ctrl-icon{filter:invert(1) brightness(1.4)}
html[data-theme="dark"] :is(button,a) svg[stroke="#18295c"],html[data-theme="dark"] :is(button,a) svg[stroke="#0c1633"],html[data-theme="dark"] :is(button,a) svg [stroke="#0c1633"]{stroke:currentColor!important}
html[data-theme="dark"] #map canvas{filter:invert(.92) hue-rotate(180deg) brightness(.9) contrast(.92) saturate(.8)}
html[data-theme="dark"] img{filter:none}
html[data-theme="dark"] input::placeholder,html[data-theme="dark"] textarea::placeholder{color:#7d879b!important}
html[data-theme="dark"] .maplibregl-ctrl-attrib{background:rgba(20,27,40,.8)!important;color:#aab3c5!important}
html[data-theme="dark"] .maplibregl-ctrl-attrib a{color:#aab3c5!important}
'''


def build(src):
    head_end = src.index('</head>')
    css = ''.join(re.findall(r'<style[^>]*>(.*?)</style>', src[:head_end], re.S))
    dark = '<style id="amova-dark">/* dark theme: made by tools/darkmode.py at build time */' + _walk(css) + EXTRA + '</style>\n'
    return src[:head_end] + dark + src[head_end:]
