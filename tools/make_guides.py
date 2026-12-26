#!/usr/bin/env python3
"""Build /guides/*.html (city itinerary pages for search engines and AI answers)
from tools/guides_data.py. Existing trip links are reused; run with REFRESH=1 every month or two so
the "Open in Amova" links carry future dates (OFFLINE=1 makes no API calls).
"""
import json, pathlib, html, re, urllib.request, datetime, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from guides_data import GUIDES

ROOT = pathlib.Path(__file__).resolve().parent.parent
import os
STAGE = 'STAGE' in os.environ   # STAGE=1: a preview copy in staging/guides (noindex, sitemap untouched); the live guides stay as they are
LIVE = ROOT / 'guides'
OUT = ROOT / 'staging' / 'guides' if STAGE else LIVE; OUT.mkdir(parents=True, exist_ok=True)
_d = datetime.date.today(); YEAR = _d.year + (1 if _d.month == 12 else 0)   # trips planned in December are for next year
BASE = 'https://amovatravel.com/'
TODAY = datetime.date.today().isoformat()
e = html.escape

def amova_link(g):
    import os, re
    old = LIVE / f"{g['slug']}-{g['days']}-day-itinerary.html"
    if old.exists() and 'REFRESH' not in os.environ:
        m = re.search(r'href="(https://amovatravel\.com/#trip=[^"]+)"', old.read_text(encoding='utf-8'))
        if m: return html.unescape(m.group(1))
    if 'OFFLINE' in os.environ: return BASE
    import time; time.sleep(20)   # be gentle with the server's Wikipedia lookups
    places = [s for _, stops in g['plan'] for s, _ in stops]
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "plan_trip", "arguments": {
        "destinations": [{"city": f"{g['city']}, {g['country']}", "nights": g['days'], "places": places}]}}}
    req = urllib.request.Request('https://api.amovatravel.com/mcp', json.dumps(body).encode(),
        {'content-type': 'application/json', 'accept': 'application/json', 'user-agent': 'amova-guides/1.0 (+https://amovatravel.com)'})
    import time
    for i in range(5):
        try:
            return json.load(urllib.request.urlopen(req, timeout=90))['result']['structuredContent']['open_in_amova']
        except Exception as x:
            err = x; time.sleep(8 * (i + 1))
    print('  no trip link for', g['city'], err); return BASE

CSS = """:root{--ink:#14204a;--soft:#55607f;--paper:#f7f3ea;--line:#e3dccb;--teal:#0b7d70;--navy:#0c1633}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.6 "Albert Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}
a{color:var(--teal)}.wrap{max-width:760px;margin:0 auto;padding:0 22px}
header{display:flex;align-items:center;justify-content:space-between;padding:22px 0}
.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:22px;color:var(--ink);text-decoration:none}.brand img{width:36px;height:36px;border-radius:9px}header nav a{white-space:nowrap}@media(max-width:480px){.brand small{display:none}}.brand small{font-size:.55em;font-weight:600;letter-spacing:.12em;color:#b8862f;margin-left:-4px;align-self:flex-end;padding-bottom:5px}
nav a{color:var(--soft);text-decoration:none;margin-left:16px;font-size:15px}
.crumb{font-size:14px;color:var(--soft)}.crumb a{color:var(--soft)}
h1{font-size:clamp(32px,5vw,46px);line-height:1.08;letter-spacing:-.02em;margin:8px 0 14px}
.lead{font-size:19px;color:var(--soft);margin:0 0 22px}
.cta{display:inline-block;background:var(--teal);color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:14px}
.day{background:#fff;border:0;box-shadow:0 18px 40px -30px rgba(12,22,51,.35);border-radius:18px;padding:20px 22px;margin:18px 0}
.day h2{font-size:21px;margin:0 0 10px}.day ol{margin:0;padding-left:22px}.day li{margin:6px 0}.day li span{color:var(--soft)}
h2.s{font-size:24px;margin:34px 0 10px}ul.tips li{margin:6px 0}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;padding:0;list-style:none}
.cards a{display:block;background:#fff;border:0;box-shadow:0 18px 40px -30px rgba(12,22,51,.35);border-radius:16px;padding:16px 18px;text-decoration:none;color:var(--ink)}.cards small{display:block;color:var(--soft)}
footer{padding:30px 0 56px;margin-top:40px;color:var(--soft);font-size:14px;border-top:1px solid var(--line)}footer a{color:var(--soft);margin-right:14px}
.hero{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:22px;margin:6px 0 22px;box-shadow:0 24px 50px -28px rgba(12,22,51,.45)}
.cards a{padding:0 0 14px;overflow:hidden}
.join{background:#fff;border-radius:22px;padding:24px 22px;margin:34px 0 10px;box-shadow:0 18px 40px -30px rgba(12,22,51,.35)}.join h2{font-size:23px;margin:0 0 6px}.join p{margin:0 0 14px;color:var(--soft)}
.join .row{display:flex;gap:10px;margin:16px 0 10px}.join input[type=email]{flex:1;min-width:0;font:inherit;padding:13px 18px;border-radius:999px;border:0;background:#F6F0E6;color:var(--ink)}
.join .ok{display:flex;gap:10px;align-items:flex-start;font-size:14px;color:var(--soft);line-height:1.5;cursor:pointer}.join .ok input{margin-top:4px;width:18px;height:18px;accent-color:#0F7A74;flex:none}
.join .msg{min-height:1.4em;margin:10px 0 0;font-weight:600;color:#075a50}.join .msg.err{color:#b42318}.join .fine{font-size:12.5px;color:var(--soft);margin:10px 0 0}
.join button{font:inherit;font-weight:700;border:0;border-radius:999px;padding:13px 22px;background:#C2503A;color:#fff;cursor:pointer;transition:scale .15s}.join button:hover{scale:1.04}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}@media (max-width:560px){.join .row{flex-direction:column}}.cards a img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;margin-bottom:12px}.cards a b,.cards a small{padding:0 16px}"""

WL_JS = ("""(function(){document.querySelectorAll('form.wl').forEach(function(f){var m=f.querySelector('.msg');
f.addEventListener('submit',function(e){e.preventDefault();var em=f.querySelector('input[type=email]').value.trim(),ok=f.querySelector('input[type=checkbox]').checked;m.className='msg';
if(!/^[^@\\s]+@[^@\\s]+\\.[a-z]{2,}$/i.test(em)){m.className='msg err';m.textContent='Please enter a valid email address.';return;}
if(!ok){m.className='msg err';m.textContent='Please tick the box to agree to receive emails.';return;}
var b=f.querySelector('button');b.disabled=true;m.textContent='Sending\\u2026';
fetch('https://api.amovatravel.com/waitlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:em,consent:true,src:f.dataset.src||'guide',lang:'en'})})
.then(function(r){return r.json().then(function(j){return[r.ok,j]})}).then(function(x){b.disabled=false;if(x[0]){m.textContent=x[1].already?"You're already on the list. Thank you!":'Check your inbox and tap the link to confirm.';f.reset();}else{m.className='msg err';m.textContent=x[1].error||'Something went wrong. Please try again.';}})
.catch(function(){b.disabled=false;m.className='msg err';m.textContent='Could not reach Amova. Please try again.';});});});})();""")

def head(title, desc, url, ld):
    return f"""<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">{'<meta name="robots" content="noindex">' if STAGE else ''}
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Amova Travel"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{BASE}og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="../amova-icon-32.png?v=2"><link rel="apple-touch-icon" href="../amova-icon-180.png?v=2">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False, separators=(',', ':'))}</script>
<style>{CSS}</style><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;700&display=swap" rel="stylesheet"></head><body><div class="wrap">
<header><a class="brand" href="../about.html"><img src="../icons/amova-192.png" alt="">Amova<small>travel</small></a><nav><a href="./">Guides</a><a href="../help.html">Help</a><a href="../">Open Amova</a></nav></header>"""

FOOT = """<footer><a href="./">All guides</a><a href="../about.html">About Amova</a><a href="../help.html">Help</a><a href="../privacy.html">Privacy</a><a href="../terms.html">Terms</a><a href="https://www.instagram.com/amova_travel/" rel="noopener">Instagram</a><a href="https://www.tiktok.com/@amova.travel" rel="noopener">TikTok</a><a href="https://www.facebook.com/profile.php?id=61597282834994" rel="noopener">Facebook</a><br>Amova Travel is made by Amova Solutions Inc., North Vancouver, British Columbia.</footer></div></body></html>"""

# painted city scenes (assets/city/<slug>.webp, same style as the app): a wide picture under the title, and a thumbnail on the index
def art(slug, city):
    return f'<img class="hero" src="../assets/city/{slug}.webp" alt="A painting of {e(city)}" width="1280" height="720" fetchpriority="high">' if (ROOT / 'assets/city' / f'{slug}.webp').exists() else ''
def thumb(fn):
    slug = fn.split('-')[0] if not fn.startswith('new-york') else 'new-york'
    return f'<img src="../assets/city/{slug}-s.webp" alt="" width="480" height="270" loading="lazy">' if (ROOT / 'assets/city' / f'{slug}-s.webp').exists() else ''
ORG = {"@type": "Organization", "@id": BASE + "#org", "name": "Amova Solutions Inc.", "url": BASE, "logo": BASE + "icons/amova-512.png"}
index_items = []
for g in GUIDES:
    city, n = g['city'], g['days']
    fn = f"{g['slug']}-{n}-day-itinerary.html"; url = BASE + 'guides/' + fn
    title = f"{city} Itinerary: {n} Days, Day by Day ({YEAR}) | Amova"
    areas = [t for t, _ in g['plan']]
    desc = f"A free {n}-day {city} itinerary by area: {', '.join(areas)}. Local tips, plus a free planner that sets it to your dates."
    if len(desc) > 158: desc = f"A free {n}-day {city} itinerary by area, with local tips and a free planner that sets each day to your dates and hotel."
    link = amova_link(g)
    src = 'guide-' + g['slug']; link = link.replace('/#', f'/?from={src}#', 1) if '/#' in link else link + f'?from={src}'
    print(city, 'ok')
    ld = {"@context": "https://schema.org", "@graph": [
        ORG,
        {"@type": "Article", "headline": f"{n} days in {city}: a day-by-day itinerary", "description": desc, "url": url, "dateModified": TODAY,
         "author": {"@id": BASE + "#org"}, "publisher": {"@id": BASE + "#org"}, "image": BASE + "og.png", "inLanguage": "en"},
        {"@type": "TouristTrip", "name": f"{n} days in {city}", "touristType": "First-time visitors",
         "itinerary": {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "item": {"@type": "TouristAttraction", "name": s, "description": note,
              "address": {"@type": "PostalAddress", "addressLocality": city, "addressCountry": g['country']}}}
            for i, (s, note) in enumerate([x for _, st in g['plan'] for x in st])]}},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Amova Travel", "item": BASE},
            {"@type": "ListItem", "position": 2, "name": "City guides", "item": BASE + "guides/"},
            {"@type": "ListItem", "position": 3, "name": f"{n} days in {city}", "item": url}]}]}
    days = ''.join(f'<section class="day"><h2>Day {i+1}: {e(t)}</h2><ol>' + ''.join(f'<li><b>{e(s)}</b> <span>— {e(note)}</span></li>' for s, note in st) + '</ol></section>' for i, (t, st) in enumerate(g['plan']))
    tips = ''.join(f'<li>{e(t)}</li>' for t in g['tips'])
    page = head(title, desc, url, ld) + f"""
<div class="crumb"><a href="./">City guides</a> › {e(city)}</div>
<h1>{n} days in {e(city)}: a day-by-day itinerary</h1>
{art(g['slug'], city)}<p class="lead">{e(g['intro'])}</p>
<a class="cta" href="{e(link)}">{"Open this plan in Amova" if "#trip=" in link else f"Plan {e(city)} in Amova"}</a>
{days}
<h2 class="s">Before you go</h2><ul class="tips">{tips}</ul>
<h2 class="s">Make it your own</h2>
<p>Open the plan in Amova and change the first day to your dates. Amova then orders each day around opening hours and travel times, fits in lunch, dinner and breaks, warns you about sights to book ahead, and guides you stop by stop on the day, offline too. Add or remove places, pick your hotel, and compare hotels, tours and rental cars from the same screen.</p>
<p><a class="cta" href="{e(link)}">Plan {e(city)} in Amova, free</a></p>
<section class="join" id="notify"><h2>Not planning yet?</h2><p>Leave your email and we'll tell you when Amova Travel launches on 5 January, with the occasional city tip.</p>
<form class="wl" data-src="{src}" novalidate><label class="vh" for="wlEmail">Email address</label><div class="row"><input id="wlEmail" type="email" autocomplete="email" placeholder="you@example.com" required><button type="submit">Get notified</button></div>
<label class="ok"><input type="checkbox"> <span>Yes, email me when Amova Travel launches, and occasionally with news and travel-planning tips from Amova Solutions Inc. I can unsubscribe at any time.</span></label>
<p class="msg" role="status" aria-live="polite"></p></form>
<p class="fine">We send one email now to confirm your address. Amova Solutions Inc., 1500 Fern Street, North Vancouver, BC V7J 0E6, Canada · <a href="../privacy.html#waitlist">Privacy</a></p></section>
<script>{WL_JS}</script>
""" + FOOT
    (OUT / fn).write_text(page, encoding='utf-8')
    index_items.append((city, g['country'], n, fn, url))

ld = {"@context": "https://schema.org", "@graph": [ORG, {"@type": "CollectionPage", "name": "City itineraries", "url": BASE + "guides/",
      "mainEntity": {"@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": f"{n} days in {c}", "url": u} for i, (c, _, n, _, u) in enumerate(index_items)]}}]}
cards = ''.join(f'<li><a href="{fn}">{thumb(fn)}<b>{e(c)}</b><small>{n}-day itinerary · {e(co)}</small></a></li>' for c, co, n, fn, _ in index_items)
(OUT / 'index.html').write_text(head("City itineraries: day-by-day plans for popular cities | Amova Travel",
    "Free day-by-day itineraries for Paris, Rome, London, Barcelona, Tokyo, New York and more, grouped by area. Open any of them in Amova to plan your own dates.",
    BASE + 'guides/', ld) + f"""
<h1>City itineraries</h1><p class="lead">Day-by-day plans for popular cities, grouped by area so you walk more and ride less. Open any of them in Amova to set your dates, hotel and pace.</p>
<ul class="cards">{cards}</ul>""" + FOOT, encoding='utf-8')

if STAGE: print('staged guides:', len(index_items)); sys.exit(0)
sm = ROOT / 'sitemap.xml'; s = sm.read_text(encoding='utf-8')
s = re.sub(r'[ \t]*<url><loc>https://amovatravel\.com/guides/[^\n]*\n', '', s)  # replace only the guide entries; keep language pages etc.
add = f'  <url><loc>{BASE}guides/</loc><lastmod>{TODAY}</lastmod></url>\n' + ''.join(f'  <url><loc>{u}</loc><lastmod>{TODAY}</lastmod></url>\n' for *_, u in index_items)
sm.write_text(s.replace('</urlset>', add + '</urlset>'), encoding='utf-8')
print('guides:', len(index_items))
