# Amova Travel brand mark

The logo is the **Compass**: a gold ring with eight ticks and a gold-and-teal needle on navy.
Colours: navy `#0c1633`, teal `#0b7d70`, gold `#d9a441`. Wordmark: "Amova" with a small gold "travel".

- `make_logo.py` draws the SVGs in this folder from one definition (`mark()`).
- `render.js` turns them into every icon the site, PWA, Android and iOS apps use, the splash screens, `og.png`, and the wordmark PNGs here.

To change the logo, edit `mark()` and run from the repo root:

```
python3 brand/make_logo.py && node brand/render.js
```

The app header in `index.html` / `staging/index.html` carries an inline copy of `amova-icon.svg` (30px); paste the new one there too.

## Compass-in-the-o logo (Dec 22, 2026)

The chosen logo is the compass in the o: deep teal ring, coral and lagoon needle, on cream. Source files are in `compass-o/`. Run `python3 tools/render_compass.py` from the repo root to redraw every web, iPhone, Android, splash and link-preview image from it (no browser needed). `render.js` and `make_logo.py` draw the previous navy and gold logo and are kept for reference only.
