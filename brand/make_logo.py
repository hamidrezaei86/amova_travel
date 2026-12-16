"""Amova Travel logo: the Compass, picked by Hamid on 1 Dec 2026.
Writes the SVG sources in this folder. render.js turns them into every PNG the
site, PWA, Android and iOS apps use.  Run:  python3 brand/make_logo.py && node brand/render.js
"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
NAVY, TEAL, GOLD = '#0c1633', '#0b7d70', '#d9a441'

def defs(p='lg_'):
    return (f'<defs><linearGradient id="{p}bg" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#1b2d63"/><stop offset="1" stop-color="{NAVY}"/></linearGradient>'
            f'<linearGradient id="{p}gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7d58b"/><stop offset="1" stop-color="#d99a2b"/></linearGradient>'
            f'<linearGradient id="{p}tq" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="{TEAL}"/><stop offset="1" stop-color="#5fe0cf"/></linearGradient>'
            f'<radialGradient id="{p}gl" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd98a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>'
            f'<radialGradient id="{p}sh" cx="0.3" cy="0.12" r="0.9"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>'
            f'<clipPath id="{p}r"><rect width="512" height="512" rx="114"/></clipPath></defs>')

def mark(p='lg_', glow=True):
    """Compass: gold ring with eight ticks and a gold/teal needle, on a 512 grid.
    glow=False is the small-size cut (no minor ticks, heavier ring)."""
    ring = 14 if glow else 22
    ticks = ''.join(
        f'<rect x="252" y="92" width="8" height="{26 if i % 2 == 0 else 14}" rx="4" fill="#f4ead8" opacity="{.9 if i % 2 == 0 else .5}" transform="rotate({i*45} 256 256)"/>'
        for i in range(8) if glow or i % 2 == 0)
    return (f'<circle cx="256" cy="256" r="172" fill="none" stroke="url(#{p}gd)" stroke-width="{ring}"/>' + ticks +
            f'<g transform="rotate(35 256 256)"><path d="M256 104 L294 256 L218 256Z" fill="url(#{p}gd)"/><path d="M256 408 L294 256 L218 256Z" fill="url(#{p}tq)"/>'
            f'<path d="M256 104 L256 256 L218 256Z" fill="#fff" opacity=".18"/><path d="M256 408 L256 256 L294 256Z" fill="#000" opacity=".15"/></g>'
            f'<circle cx="256" cy="256" r="20" fill="#f4ead8"/><circle cx="256" cy="256" r="8" fill="{NAVY}"/>')

def icon(shape='rounded', scale=1.0, bg=True, p='lg_', glow=True, size=512):
    """shape: rounded (web), square (iOS / maskable), circle (Android round), none (transparent)."""
    inner = mark(p, glow)
    if scale != 1.0:
        inner = f'<g transform="translate(256 256) scale({scale}) translate(-256 -256)">{inner}</g>'
    back = f'<rect width="512" height="512" fill="url(#{p}bg)"/>' if bg else ''
    shine = f'<rect width="512" height="512" fill="url(#{p}sh)"/>' if bg else ''
    clip = {'rounded': f'<clipPath id="{p}c"><rect width="512" height="512" rx="114"/></clipPath>',
            'circle': f'<clipPath id="{p}c"><circle cx="256" cy="256" r="256"/></clipPath>'}.get(shape, '')
    body = back + inner + shine
    if clip:
        body = f'<defs>{clip}</defs><g clip-path="url(#{p}c)">{body}</g>'
    return f'<svg width="{size}" height="{size}" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">{defs(p)}{body}</svg>'

def write(name, s):
    open(os.path.join(HERE, name), 'w').write(s)

if __name__ == '__main__':
    write('amova-icon.svg', icon('rounded'))                       # web / favicon
    write('amova-icon-square.svg', icon('square'))                 # iOS app icon, apple-touch
    write('amova-icon-maskable.svg', icon('square', scale=.82))    # PWA maskable (safe zone)
    write('amova-icon-round.svg', icon('circle', scale=.9))       # Android legacy round
    write('amova-icon-small.svg', icon('rounded', glow=False))     # 16-32px favicons
    write('amova-icon-foreground.svg', icon('none', scale=.62, bg=False))  # Android adaptive foreground
    write('amova-mark.svg', icon('none', bg=False))                # mark alone, transparent
    print('ok')
