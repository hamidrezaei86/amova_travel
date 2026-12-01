// Rasterises the brand SVGs (from make_logo.py) into every icon/splash/share image.
// Run from the repo root:  node brand/render.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..'), B = __dirname;
const svg = n => fs.readFileSync(path.join(B, n), 'utf8');
const AND = 'ios-app/android/app/src/main/res', IOS = 'ios-app/ios/App/App/Assets.xcassets';
const WM = (dark, h) => `<div style="display:flex;align-items:center;gap:${h*.28}px;font-family:Inter,-apple-system,'SF Pro Display','Helvetica Neue',Arial,sans-serif">
  <div style="width:${h}px;height:${h}px">${svg('amova-icon.svg').replace(/width="512" height="512"/,`width="${h}" height="${h}"`)}</div>
  <div style="font-size:${h*.78}px;font-weight:800;letter-spacing:-.02em;color:${dark?'#fff':'#0c1633'};display:flex;align-items:baseline;gap:${h*.14}px">Amova<span style="font-size:${h*.34}px;font-weight:600;letter-spacing:.08em;color:${dark?'#d9a441':'#b5832a'}">travel</span></div></div>`;
const jobs = [];
const icon = (file, w, src, opaque) => jobs.push({ file, w, h: w, omitBackground: !opaque,
  html: `<body style="margin:0;background:${opaque ? '#0c1633' : 'transparent'}">${svg(src).replace(/width="512" height="512"/, `width="${w}" height="${w}"`)}</body>` });
const splash = (file, w, h) => { const s = Math.round(Math.min(w, h) * .22);
  jobs.push({ file, w, h, html: `<body style="margin:0;width:${w}px;height:${h}px;background:#0c1633;display:flex;align-items:center;justify-content:center">${svg('amova-icon.svg').replace(/width="512" height="512"/, `width="${s}" height="${s}"`)}</body>` }); };
// web + PWA
for (const [f, w, s] of [['amova-icon-32.png', 32, 'amova-icon-small.svg'], ['favicon-32.png', 32, 'amova-icon-small.svg'],
  ['amova-icon-64.png', 64, 'amova-icon.svg'], ['favicon-64.png', 64, 'amova-icon.svg'], ['icon-192.png', 192, 'amova-icon.svg'], ['icon-512.png', 512, 'amova-icon.svg']]) icon(f, w, s);
for (const f of ['amova-icon-180.png', 'icon-180.png']) icon(f, 180, 'amova-icon-square.svg', true);
icon('icon-maskable-512.png', 512, 'amova-icon-maskable.svg', true);
icon('brand/amova-icon-1024.png', 1024, 'amova-icon.svg');
icon('brand/amova-icon-256.png', 256, 'amova-icon.svg');
icon('brand/amova-icon-96.png', 96, 'amova-icon.svg');
icon('brand/amova-icon-16.png', 16, 'amova-icon-small.svg');
// iOS
icon(`${IOS}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 'amova-icon-square.svg', true);
for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) splash(`${IOS}/Splash.imageset/${f}`, 2732, 2732);
// Android
for (const [d, px] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  icon(`${AND}/mipmap-${d}/ic_launcher.png`, px, 'amova-icon.svg');
  icon(`${AND}/mipmap-${d}/ic_launcher_round.png`, px, 'amova-icon-round.svg');
  icon(`${AND}/mipmap-${d}/ic_launcher_foreground.png`, px * 2.25, 'amova-icon-foreground.svg');
}
for (const [d, w, h] of [['', 480, 320], ['-land-mdpi', 480, 320], ['-land-hdpi', 800, 480], ['-land-xhdpi', 1280, 720], ['-land-xxhdpi', 1600, 960], ['-land-xxxhdpi', 1920, 1280],
  ['-port-mdpi', 320, 480], ['-port-hdpi', 480, 800], ['-port-xhdpi', 720, 1280], ['-port-xxhdpi', 960, 1600], ['-port-xxxhdpi', 1280, 1920]]) splash(`${AND}/drawable${d}/splash.png`, w, h);
// wordmark lockups (for emails, docs) and the link-preview image
jobs.push({ file: 'brand/amova-wordmark-dark.png', w: 760, h: 200, html: `<body style="margin:0;background:#0c1633;display:flex;align-items:center;justify-content:center;height:200px">${WM(true, 110)}</body>` });
jobs.push({ file: 'brand/amova-wordmark-light.png', w: 760, h: 200, html: `<body style="margin:0;background:#fff;display:flex;align-items:center;justify-content:center;height:200px">${WM(false, 110)}</body>` });
jobs.push({ file: 'brand/amova-wordmark-transparent-dark-text.png', w: 760, h: 200, omitBackground: true, html: `<body style="margin:0;background:transparent;display:flex;align-items:center;justify-content:center;height:200px">${WM(false, 110)}</body>` });
jobs.push({ file: 'og.png', w: 1200, h: 630, html: `<body style="margin:0;width:1200px;height:630px;background:radial-gradient(120% 120% at 20% 0%,#1b2d63 0%,#0c1633 60%);display:flex;flex-direction:column;justify-content:center;padding:0 96px;box-sizing:border-box;font-family:Inter,-apple-system,'Helvetica Neue',Arial,sans-serif">
  ${WM(true, 150)}<div style="margin-top:44px;color:#c9d2e8;font-size:40px;line-height:1.3;max-width:900px">Your trip, planned day by day, and a guide that walks it with you.</div>
  <div style="margin-top:30px;color:#d9a441;font-size:28px;font-weight:600;letter-spacing:.04em">amovatravel.com</div></body>` });
(async () => {
  const b = await chromium.launch();
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: Math.round(j.w), height: Math.round(j.h) }, deviceScaleFactor: 1 });
    await p.setContent(j.html); await p.waitForTimeout(30);
    await p.screenshot({ path: path.join(R, j.file), omitBackground: !!j.omitBackground, clip: { x: 0, y: 0, width: Math.round(j.w), height: Math.round(j.h) } });
    await p.close();
  }
  await b.close(); console.log(jobs.length, 'images');
})();
