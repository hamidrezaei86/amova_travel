"""Renders the compass-in-the-o logo into every app, web and share image (Pillow; no browser needed).
Run from the repo root: python3 tools/render_compass.py"""
import math, os
from PIL import Image, ImageDraw, ImageFont
D, C, L, CR, LN = (15,76,82), (238,106,80), (27,156,148), (251,245,236), (236,227,214)
AND = 'ios-app/android/app/src/main/res'; IOS = 'ios-app/ios/App/App/Assets.xcassets'
def rot(p, a=35):
    r = math.radians(a); x, y = p[0]-256, p[1]-256
    return (256+x*math.cos(r)-y*math.sin(r), 256+x*math.sin(r)+y*math.cos(r))
def mark(d, S, cx=256, cy=256, scale=1.0, ring=D, ro=174, ri=126, needle=((150,286,226),(362,286,226))):
    k = lambda v: v*S
    tr = lambda p: (cx+(p[0]-256)*scale, cy+(p[1]-256)*scale)
    d.ellipse([k(cx-ro*scale), k(cy-ro*scale), k(cx+ro*scale), k(cy+ro*scale)], fill=ring)
    d.ellipse([k(cx-ri*scale), k(cy-ri*scale), k(cx+ri*scale), k(cy+ri*scale)], fill=None if False else CR)
    for tri, col in ((((256,150),(286,256),(226,256)), C), (((256,362),(286,256),(226,256)), L)):
        d.polygon([tuple(v*S for v in tr(rot(p))) for p in tri], fill=col)
def icon(size, kind='tile'):
    S = 4; W = 512*S; im = Image.new('RGBA', (W, W), (0,0,0,0)); d = ImageDraw.Draw(im); k = lambda v: v*S
    if kind == 'tile': d.rounded_rectangle([k(6),k(6),k(506),k(506)], radius=k(110), fill=CR, outline=LN, width=k(12)); mark(d, S)
    elif kind == 'square': d.rectangle([0,0,W,W], fill=CR); mark(d, S)
    elif kind == 'maskable': d.rectangle([0,0,W,W], fill=CR); mark(d, S, scale=.78)
    elif kind == 'round': d.ellipse([0,0,W-1,W-1], fill=CR); mark(d, S, scale=.86)
    elif kind == 'foreground':   # adaptive icon: keep inside the 66/108 safe zone
        im2 = Image.new('RGBA', (W, W), (0,0,0,0)); d = ImageDraw.Draw(im2)
        d.ellipse([k(256-126*.56), k(256-126*.56), k(256+126*.56), k(256+126*.56)], fill=CR); mark(d, S, scale=.56); im = im2
    out = im.resize((size, size), Image.LANCZOS)
    return out
def save(img, path, opaque=False):
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    (img.convert('RGB') if opaque else img).save(path)
def splash(path, w, h):
    im = Image.new('RGB', (w, h), CR); s = round(min(w, h)*.22); ic = icon(s, 'square').convert('RGBA')
    im.paste(ic, ((w-s)//2, (h-s)//2), ic); im.save(path)
# web + PWA (legacy root names kept so old links show the new logo)
for f, w in [('amova-icon-32.png',32),('favicon-32.png',32),('amova-icon-64.png',64),('favicon-64.png',64),('icon-192.png',192),('icon-512.png',512),
             ('brand/amova-icon-1024.png',1024),('brand/amova-icon-256.png',256),('brand/amova-icon-96.png',96),('brand/amova-icon-16.png',16)]:
    save(icon(w), f)
for f in ('amova-icon-180.png','icon-180.png'): save(icon(180,'square'), f, True)
save(icon(512,'maskable'), 'icon-maskable-512.png', True)
ico = icon(256); ico.save('amova-icon.ico', sizes=[(16,16),(32,32),(48,48),(64,64)]); ico.save('favicon.ico', sizes=[(16,16),(32,32),(48,48),(64,64)])
# iOS
save(icon(1024,'square'), f'{IOS}/AppIcon.appiconset/AppIcon-512@2x.png', True)
for f in ('splash-2732x2732.png','splash-2732x2732-1.png','splash-2732x2732-2.png'): splash(f'{IOS}/Splash.imageset/{f}', 2732, 2732)
# Android
for dn, px in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    save(icon(px), f'{AND}/mipmap-{dn}/ic_launcher.png'); save(icon(px,'round'), f'{AND}/mipmap-{dn}/ic_launcher_round.png')
    save(icon(round(px*2.25),'foreground'), f'{AND}/mipmap-{dn}/ic_launcher_foreground.png')
for d, w, h in [('',480,320),('-land-mdpi',480,320),('-land-hdpi',800,480),('-land-xhdpi',1280,720),('-land-xxhdpi',1600,960),('-land-xxxhdpi',1920,1280),
                ('-port-mdpi',320,480),('-port-hdpi',480,800),('-port-xhdpi',720,1280),('-port-xxhdpi',960,1600),('-port-xxxhdpi',1280,1920)]:
    splash(f'{AND}/drawable{d}/splash.png', w, h)
# link-preview image (og.png): cream card, icon, wordmark with the compass o, tagline
og = Image.new('RGB', (1200, 630), CR); d = ImageDraw.Draw(og)
d.rectangle([0, 600, 1200, 630], fill=L)
ic = icon(150).convert('RGBA'); og.paste(ic, (96, 150), ic)
fb = '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'; fm = '/usr/share/fonts/opentype/inter/Inter-Medium.otf'
if not os.path.exists(fm): fm = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
F = ImageFont.truetype(fb, 120); x, y = 280, 158
d.text((x, y), 'am', font=F, fill=D); x += d.textlength('am', font=F) + 6
o = 82; S = 4; om = Image.new('RGBA', (512*S, 512*S), (0,0,0,0)); dd = ImageDraw.Draw(om)
dd.ellipse([56*S, 56*S, 456*S, 456*S], fill=D); dd.ellipse([146*S, 146*S, 366*S, 366*S], fill=(0,0,0,0))
for tri, col in ((((256,120),(300,256),(212,256)), C), (((256,392),(300,256),(212,256)), L)):
    dd.polygon([tuple(v*S for v in rot(p)) for p in tri], fill=col)
om = om.resize((o, o), Image.LANCZOS); og.paste(om, (int(x), y + 38), om); x += o + 6
d.text((x, y), 'va', font=F, fill=D); x += d.textlength('va', font=F) + 22
d.text((x, y + 62), 'travel', font=ImageFont.truetype(fm, 44), fill=(15,122,116))
d.text((96, 360), 'Your trip, planned day by day, and a guide', font=ImageFont.truetype(fm, 44), fill=(91,113,118))
d.text((96, 416), 'that walks it with you.', font=ImageFont.truetype(fm, 44), fill=(91,113,118))
d.text((96, 500), 'amovatravel.com', font=ImageFont.truetype(fb, 34), fill=C)
og.save('og.png'); print('done')
