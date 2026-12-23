"""Lagoon Aurora: the Ask Amova / Talk to Amova orb in the Bento Pass palette (owner's pick, Dec 23 2026).
Same shape and animation as aOrb(); only its colours change. Staging only until the owner says to put it live."""

SWAPS = [
    # halo, three colour blobs, soft core (inside aOrb())
    ('<circle cx="200" cy="200" r="150" fill="#30d5c8" opacity=".35" filter="url(#aoG)"/>',
     '<circle cx="200" cy="200" r="150" fill="#1B9C94" opacity=".28" filter="url(#aoG)"/>'),
    ('<g class="b1"><path fill="#30d5c8"', '<g class="b1"><path fill="#5CC6BD"'),
    ('<g class="b2"><path fill="#0F7A74"', '<g class="b2"><path fill="#1B9C94"'),
    ('<path fill="#EE6A50" opacity=".9"', '<path fill="#EE6A50"'),
    ('<circle class="core" cx="200" cy="200" r="34" fill="#fff" opacity=".22"',
     '<circle class="core" cx="200" cy="200" r="34" fill="#FBF5EC" opacity=".3"'),
    ('stroke="url(#aoR)" stroke-width="5"', 'stroke="url(#aoR)" stroke-width="6"'),
    ('<circle cx="200" cy="200" r="152" fill="none" stroke="#8fd9cf"', '<circle cx="200" cy="200" r="152" fill="none" stroke="#7FD3CB"'),
    # shared gradients
    ('<stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient>',
     '<stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient>'),
    ('<linearGradient id="aoR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8fd9cf"/><stop offset=".5" stop-color="#30d5c8" stop-opacity=".2"/><stop offset="1" stop-color="#EE6A50"/></linearGradient>',
     '<linearGradient id="aoR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBF5EC"/><stop offset=".5" stop-color="#1B9C94" stop-opacity=".3"/><stop offset="1" stop-color="#EE6A50"/></linearGradient>'),
]


def lagoon(s):
    """Apply after bentopass.convert (which already turns the body deep teal and the gold blob coral)."""
    for old, new in SWAPS:
        if old not in s:
            raise SystemExit('aiorb: marker not found: ' + old[:70])
        s = s.replace(old, new)
    return s
