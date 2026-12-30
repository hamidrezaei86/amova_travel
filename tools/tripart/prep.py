"""Cuts the photos and paintings to the shapes art.mjs needs, and writes where the plane, pin and postmark go.
python3 prep.py <photo folder> <work folder>; after art.mjs: python3 prep.py --stamps <work folder> makes the stamps small."""
import sys, json, pathlib
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[2]
# photo: file, vertical centre of the arrival crop, vertical centre of the stamp crop. cx: the landmark's place across the painting (0 to 1), for the stamp.
C = {
 'lisbon': dict(photo='lisbon_belem_tower', y=.55, ty=.5, pin=[642, 868], pm=[210, 440], route='M-10 470C60 180 260 90 400 150S560 420 640 828', plane=[232, 166, -28, 1.25]),
 'barcelona': dict(photo='barcelona_park_guell_view', y=.55, ty=.5, pin=[700, 800], pm=[230, 230]),
 'london': dict(photo='london_tower_bridge', y=.42, ty=.42, pin=[620, 640], pm=[190, 300]),
 'paris': dict(photo='paris_eiffel', y=.42, ty=.42, pin=[620, 850], pm=[230, 330]),
 'new-york': dict(photo='newyork_rock_sunset', y=.5, ty=.5, pin=[540, 700], pm=[850, 190]),
 'istanbul': dict(photo='istanbul_suleymaniye', y=.36, ty=.4, pin=[480, 560], pm=[190, 230]),
 'amsterdam': dict(cx=.55, pin=[640, 470], pm=[880, 160]), 'athens': dict(cx=.62, pin=[640, 250], pm=[230, 170]), 'berlin': dict(cx=.36, pin=[390, 560], pm=[880, 150]),
 'budapest': dict(cx=.74, pin=[790, 330], pm=[230, 150]), 'chicago': dict(cx=.42, pin=[480, 600], pm=[880, 160]), 'florence': dict(cx=.75, pin=[800, 330], pm=[240, 170]),
 'kyoto': dict(cx=.68, pin=[520, 600], pm=[500, 170]), 'los-angeles': dict(cx=.62, pin=[640, 400], pm=[860, 150]), 'madrid': dict(cx=.44, pin=[480, 520], pm=[880, 150]),
 'montreal': dict(cx=.6, pin=[590, 540], pm=[250, 160]), 'prague': dict(cx=.68, pin=[760, 300], pm=[250, 170]), 'rome': dict(cx=.44, pin=[480, 350], pm=[860, 160]),
 'san-francisco': dict(cx=.62, pin=[690, 340], pm=[250, 170]), 'tokyo': dict(cx=.16, pin=[640, 420], pm=[480, 150]), 'toronto': dict(cx=.58, pin=[620, 440], pm=[300, 180]),
 'vancouver': dict(cx=.5, pin=[560, 420], pm=[880, 140]), 'venice': dict(cx=.62, pin=[690, 380], pm=[250, 170]), 'vienna': dict(cx=.5, pin=[560, 420], pm=[900, 170]),
}
def cut(im, w, h, fx=.5, fy=.5):
    r = w / h; W, H = im.size
    cw, ch = (W, W / r) if W / H < r else (H * r, H)
    x, y = min(max(fx * W - cw / 2, 0), W - cw), min(max(fy * H - ch / 2, 0), H - ch)
    return im.crop((round(x), round(y), round(x + cw), round(y + ch))).resize((w, h), Image.LANCZOS)
if sys.argv[1] == '--stamps':
    w = pathlib.Path(sys.argv[2]); out = ROOT / 'mail/trip'
    for f in w.glob('stamp-*.png'):
        Image.open(f).resize((248, 298), Image.LANCZOS).quantize(200, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(out / f.name, optimize=True)
    for f in out.glob('*.jpg'):
        Image.open(f).save(f, quality=80, optimize=True, progressive=True)
    sys.exit()
src, w = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); w.mkdir(parents=True, exist_ok=True); plan = {}
for k, c in C.items():
    art = Image.open(ROOT / f'assets/city/{k}.webp').convert('RGB'); tall = 'photo' in c
    ph = Image.open(src / (c['photo'] + '.png')).convert('RGB') if tall else art
    fx = .5 if tall else c['cx']
    (cut(ph, 1080, 1000, .5, c['y']) if tall else cut(art, 1080, 760)).save(w / f'{k}-first.jpg', quality=93)
    cut(ph, 560, 726, fx, c.get('ty', .5)).save(w / f'{k}-tall.jpg', quality=93)
    cut(ph, 456, 456, fx, c.get('ty', .5)).save(w / f'{k}-square.jpg', quality=93)
    cut(art, 1088, 752).save(w / f'{k}-wide.jpg', quality=93)
    plan[k] = dict(tall=tall, **{x: c[x] for x in ('pin', 'pm', 'route', 'plane') if x in c})
(w / 'plan.json').write_text(json.dumps(plan))
