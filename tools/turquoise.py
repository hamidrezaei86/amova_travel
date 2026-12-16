"""Persian turquoise (#30D5C8) preview: applied to the staging build only, until the colour is confirmed.
Fills, lines and tints turn turquoise; text on turquoise turns navy; small turquoise text uses a deep turquoise so it stays readable."""
import re


def _fix_text_on_fill(s, fill_pat, text_to):
    for r in set(re.findall(r'[^{}]+\{[^{}]*\}', s)):
        if re.search(r'background(-color)?:[^;}]*(' + fill_pat + ')', r) and re.search(r'(?<![-\w])color:\s*#fff', r):
            s = s.replace(r, re.sub(r'(?<![-\w])color:\s*#fff(fff)?', text_to, r))
    return s


def convert(s):
    s = re.sub(r'(?<![-\w])color:\s*var\(--n-act(?:,[^)]*)?\)', 'color:var(--n-act-ink)', s)
    s = re.sub(r'(?<![-\w])color:\s*#(0b7d70|0b6b60|0a6b60)', 'color:var(--n-act-ink)', s, flags=re.I)
    s = _fix_text_on_fill(s, r'--n-act\b|--n-act\)|--n-act,|#0b7d70|11,125,112', 'color:var(--n-on-act)')
    s = re.sub(r'#0b7d70', '#30D5C8', s, flags=re.I).replace('%230b7d70', '%2330D5C8')
    s = re.sub(r'rgba\(\s*11\s*,\s*125\s*,\s*112\s*,', 'rgba(48,213,200,', s)
    s = s.replace('--n-act-h:#096a5f', '--n-act-h:#22c2b5').replace('#2fae9c', '#5fe3d8').replace('#064d45', '#178f86')
    s = s.replace('--n-act:#30D5C8', '--n-act:#30D5C8;--n-act-ink:#0a7d75;--n-on-act:#0c1633', 1)
    s = s.replace('color:#075a50!important', 'color:var(--n-act-ink)!important')
    s = s.replace('--accent:#0f8f80}', '--accent:#0a7d75}').replace('--accent:#30D5C8', '--accent:#0a7d75')
    s = re.sub(r'rgba\(\s*15\s*,\s*143\s*,\s*128\s*,', 'rgba(48,213,200,', s)
    s = s.replace('linear-gradient(140deg,#0a6a60 0%,#0f8f80 55%,#27b3a2 100%)', 'linear-gradient(140deg,#14a89d 0%,#30D5C8 55%,#7ce8df 100%)')
    s = s.replace('.budstat.ok{background:#e8f6ef;color:#0a6a46}', '.budstat.ok{background:#e3f8f6;color:#0a7d75}')
    s = s.replace('.badge.ok{color:#0f7a5f;background:#e5f4ee}', '.badge.ok{color:#0a7d75;background:#e3f8f6}')
    s = s.replace("DAYCOL = ['#1d5f70', ", "DAYCOL = ['#086a63', ")
    s = s.replace('--p-teal2:#0a6b60', '--p-teal2:#0a7d75')
    s = re.sub(r'(?<![-\w])color:\s*var\(--p-teal\)', 'color:var(--n-act-ink)', s)
    s = s.replace('.mini.teal{background:var(--p-teal)!important;color:#fff!important;', '.mini.teal{background:var(--p-teal)!important;color:var(--n-on-act)!important;')
    i = s.index('</style>')
    return s[:i] + '.cta.teal,.cta.teal *{color:var(--n-on-act)!important}\n' + s[i:]
