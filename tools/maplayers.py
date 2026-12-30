"""Map layers button (Dec 29 2026, live only on the owner's yes to the pictures: "there should be a layer button on map
that user can add/remove layers from map details. up to 4-5 layers").
- One small button under the map's zoom buttons opens a menu of five switches. Each switch shows or hides one kind of
  map detail at once; the open place card, the trip's pins, the route and the map position stay as they are.
    Other days     the lighter routes of the trip's other days (Plan and Go only)      on at first
    Sights         museums, churches, castles, viewpoints, parks; the best known first   on at first
    Food and shops restaurants, cafes, bars, bakeries, shops, markets                   off at first
    Transit        metro, tram and train lines with their stations, stops and piers     off at first
    Useful stops   toilets, drinking water, pharmacies, cash, hospitals, tourist offices off at first
- Everything is drawn by the map itself (no DOM pins that could trail behind) from the OpenFreeMap tiles the map has
  already loaded, so a switch asks no server for anything and costs nothing. The icons are drawn here.
- These layers take the place of the map's own mixed place names (poi_r1, poi_r7), which put every kind of place,
  hairdressers and offices included, on the map at once.
- The choice is kept on this device (localStorage amova.layers)."""

CSS = r"""
/* the map layers button and its menu */
#mlBtn{display:grid;place-items:center;color:#0F4C52}
#mlBtn svg{width:18px;height:18px;display:block}
html[data-theme="dark"] body:not(.nodark) #mlBtn{color:#EAF4F2}
#mlMenu{position:fixed;z-index:70;width:300px;max-width:calc(100vw - 16px);overflow:auto;overscroll-behavior:contain;padding:8px;border-radius:20px;background:rgba(251,246,237,.98);color:#0F4C52;box-shadow:0 18px 50px rgba(10,30,32,.24);transform:translateY(-8px) scale(.98);opacity:0;transform-origin:top right;transition:transform .2s cubic-bezier(.2,.8,.2,1),opacity .18s}
#mlMenu.low{padding-bottom:calc(8px + env(safe-area-inset-bottom));width:auto;max-width:none;transform:translateY(12px);transform-origin:bottom center;box-shadow:0 10px 44px rgba(10,30,32,.3)}
#mlMenu.on{transform:none;opacity:1}
html[data-theme="dark"] body:not(.nodark) #mlMenu{background:rgba(16,34,38,.98);color:#EAF4F2;box-shadow:0 18px 50px rgba(0,0,0,.5)}
html body:not(#_):not(#__) #mlMenu:is(:focus,:focus-visible){outline:none!important;box-shadow:0 18px 50px rgba(10,30,32,.24)!important}
#mlMenu h2{margin:6px 12px 4px;font-size:15px;font-weight:800;letter-spacing:0;color:inherit}
#mlMenu button{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;border:0;background:none;color:inherit;font:inherit;text-align:start;padding:7px 10px;border-radius:14px;cursor:pointer;transition:background-color .15s}
#mlMenu button:hover,#mlMenu button:focus-visible{background:rgba(27,156,148,.1);outline:none}
html[data-theme="dark"] body:not(.nodark) #mlMenu button:hover,html[data-theme="dark"] body:not(.nodark) #mlMenu button:focus-visible{background:rgba(92,198,189,.14)}
#mlMenu .mlic{flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:var(--c);color:#fff;transition:opacity .15s}
#mlMenu .mlic svg{width:18px;height:18px;display:block}
#mlMenu [aria-checked="false"] .mlic{opacity:.45}
#mlMenu .mltx{flex:1;min-width:0;display:block}
#mlMenu .mltx b{display:block;font-size:15px;font-weight:700;line-height:1.25}
#mlMenu .mltx small{display:block;margin-top:1px;font-size:12.5px;font-weight:500;line-height:1.3;color:inherit!important;opacity:.78}
#mlMenu .sw{width:42px;height:24px;border-radius:999px;position:relative;flex:none;transition:background-color .2s}
#mlMenu .sw::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:18px;height:18px;border-radius:50%;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s}
#mlMenu [aria-checked="true"] .sw::after{transform:translateX(18px)}
html[dir="rtl"] #mlMenu [aria-checked="true"] .sw::after{transform:translateX(-18px)}
html body:not(#_):not(#__) #mlMenu button:is(:focus,:focus-visible){outline:none!important;box-shadow:none!important}
html body:not(#_):not(#__) #mlMenu button:focus-visible{background:rgba(27,156,148,.16)!important;box-shadow:inset 0 0 0 2px #1B9C94!important}
html body:not(#_):not(#__) #mlMenu .sw{background:rgba(15,76,82,.18)!important}
html[data-theme="dark"] body:not(#_):not(#__):not(.nodark) #mlMenu .sw{background:rgba(234,244,242,.22)!important}
html body:not(#_):not(#__) #mlMenu [aria-checked="true"] .sw,html[data-theme] body:not(#_):not(#__):not(.nodark) #mlMenu [aria-checked="true"] .sw{background:#1B9C94!important}
html body:not(#_):not(#__) #mlMenu .sw::after{background:#fff!important}
html body:not(#_):not(#__) #mlMenu .mlic{background:var(--c)!important;color:#fff!important}
@media (max-width:820px){#mlMenu button{min-height:48px;padding:5px 10px}}
@media (prefers-reduced-motion:reduce){#mlMenu,#mlMenu .sw::after{transition:none}}
"""

JS = r"""
(function () {   // map layers button
  if (typeof addLayers !== 'function' || typeof amovaPalette !== 'function') return;
  if (typeof I18N === 'object') Object.assign(I18N, {
    'Map layers': ['Calques de la carte', 'Capas del mapa', 'لایه‌های نقشه', 'طبقات الخريطة'],
    'Other days': ['Autres jours', 'Otros días', 'روزهای دیگر', 'الأيام الأخرى'],
    'The rest of your trip': ['Le reste de votre voyage', 'El resto de tu viaje', 'بقیهٔ سفر شما', 'بقية رحلتك'],
    'Sights': ['Lieux à voir', 'Lugares de interés', 'دیدنی‌ها', 'المعالم'],
    'Museums, churches, views': ['Musées, églises, vues', 'Museos, iglesias, vistas', 'موزه‌ها، کلیساها، چشم‌اندازها', 'متاحف وكنائس وإطلالات'],
    'Food and shops': ['Restaurants et boutiques', 'Comida y tiendas', 'غذا و فروشگاه', 'مطاعم ومتاجر'],
    'Restaurants, cafés, stores': ['Restaurants, cafés, magasins', 'Restaurantes, cafés, comercios', 'رستوران‌ها، کافه‌ها، مغازه‌ها', 'مطاعم ومقاهٍ ومتاجر'],
    'Public transit': ['Transports', 'Transporte público', 'حمل‌ونقل عمومی', 'النقل العام'],
    'Metro, tram and train lines': ['Métro, tram et train', 'Metro, tranvía y tren', 'مترو، تراموا و قطار', 'المترو والترام والقطار'],
    'Useful stops': ['Services utiles', 'Servicios útiles', 'خدمات کاربردی', 'خدمات مفيدة'],
    'Toilets, pharmacies, cash': ['Toilettes, pharmacies, distributeurs', 'Baños, farmacias, cajeros', 'سرویس بهداشتی، داروخانه، خودپرداز', 'دورات مياه وصيدليات وصراف آلي'],
    'Zoom in to see these': ['Zoomez pour les voir', 'Acerca el mapa para verlos', 'برای دیدن، بزرگ‌نمایی کنید', 'قرّب الخريطة لرؤيتها'],
    'Zoom in for metro and tram lines': ['Zoomez pour le métro et le tram', 'Acerca el mapa: metro y tranvía', 'برای خطوط مترو و تراموا بزرگ‌نمایی کنید', 'قرّب الخريطة لخطوط المترو والترام'] });
  // ---- the choice, kept on this device ----
  const KEY = 'amova.layers', DEF = { days: true, sights: true, food: false, transit: false, useful: false };
  const ON = (() => { try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'), o = { ...DEF }; for (const k in DEF) if (typeof j[k] === 'boolean') o[k] = j[k]; return o; } catch (e) { return { ...DEF }; } })();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(ON)); } catch (e) {} };
  const COL = { days: '#0F4C52', sights: '#A8740F', food: '#CF5238', transit: '#2F6DB5', useful: '#6A5AA5' };
  // ---- icons: 24-unit line drawings, used on the map and in the menu ----
  const G = {
    museum: 'M4 9.5 12 5l8 4.5M6 10v7M10 10v7M14 10v7M18 10v7M4 19.5h16', church: 'M12 3v5M10 5h4M6 20v-7l6-4.5 6 4.5v7zM12 20v-4', worship: 'M5 20v-7a7 7 0 0 1 14 0v7zM12 6V3.5M12 20v-4',
    castle: 'M5 20V6h3v3h2.5V6h3v3H16V6h3v14zM12 20v-4.5', view: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z', tree: 'M12 21v-6M12 3.5c3.6 0 6 2.6 6 5.9S15.6 15 12 15s-6-2.3-6-5.6 2.4-5.9 6-5.9z',
    star: 'M12 4l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z', mask: 'M5 5h14v7a7 7 0 0 1-14 0zM9 9.5h.01M15 9.5h.01M9 13.5c1.8 1.6 4.2 1.6 6 0',
    fork: 'M8 3.5v17M5.5 3.5v4.5a2.5 2.5 0 0 0 5 0V3.5M16.5 20.5v-17c-2 .8-3 3-3 6.2v3h3', cup: 'M5 9h11v5.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.5h1.6a2.2 2.2 0 0 1 0 4.4H16M8.5 3.5v2M12 3.5v2', glass: 'M5 4.5h14L12 12zM12 12v7.5M8.5 19.5h7', bread: 'M5 12.5C3.5 10 5 6.5 9 6.5h6c4 0 5.5 3.5 4 6V18H5zM9.5 10v4M14.5 10v4', bag: 'M5.5 8.5h13l1 11.5h-15zM9 11V7.5a3 3 0 0 1 6 0V11',
    metro: 'M5 18.5V6l7 8 7-8v12.5', train: 'M7 4.5h10a1.5 1.5 0 0 1 1.5 1.5v8.5a2.5 2.5 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-2.5V6A1.5 1.5 0 0 1 7 4.5zM5.5 11h13M9 14h.01M15 14h.01M8.5 17 6.5 20.5M15.5 17l2 3.5', tram: 'M8 7.5h8a2 2 0 0 1 2 2V16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9.5a2 2 0 0 1 2-2zM6 13h12M12 7.5V4M9 4h6M9 15.5h.01M15 15.5h.01M8.5 18 7 20.5M15.5 18l1.5 2.5', bus: 'M6 5h12a1.5 1.5 0 0 1 1.5 1.5V17h-15V6.5A1.5 1.5 0 0 1 6 5zM4.5 11.5h15M8 14.2h.01M16 14.2h.01M7.5 17v2.5M16.5 17v2.5', boat: 'M4 13.5h16l-2.5 5h-11zM7 13.5V9h10v4.5M12 9V5',
    wc: 'M7.5 6.2a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zM16.5 6.2a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zM5.5 9h4v5.5h-1V20h-2v-5.5h-1zM16.5 9l2.8 6.5h-1.5V20h-2.6v-4.5h-1.5zM12 4v16', drop: 'M12 3.5c3.5 4.2 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.8 5.5-10z', cross: 'M9.5 4.5h5v5h5v5h-5v5h-5v-5h-5v-5h5z', cash: 'M3.5 7h17v10h-17zM12 14.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM6.5 12h.01M17.5 12h.01', hosp: 'M7 4.5v15M17 4.5v15M7 12h10', info: 'M12 10.5v8M12 6h.01',
    days: 'M6 20.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 18.5h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-6.5H16' };
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const BTN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 21 8.5l-9 5-9-5zM3.5 12.7 12 17.4l8.5-4.7M3.5 16.7 12 21.4l8.5-4.7"/></svg>';
  const KIND = {   // which drawing each kind of place gets; anything else in a layer gets the last one
    sights: { museum: 'museum', gallery: 'museum', arts_centre: 'museum', castle: 'castle', fort: 'castle', viewpoint: 'view', park: 'tree', garden: 'tree', christian: 'church', theatre: 'mask', opera: 'mask', muslim: 'worship', jewish: 'worship', buddhist: 'worship', hindu: 'worship', shinto: 'worship', sikh: 'worship', '': 'star' },
    food: { restaurant: 'fork', fast_food: 'fork', food_court: 'fork', cafe: 'cup', bar: 'glass', pub: 'glass', biergarten: 'glass', bakery: 'bread', '': 'bag' },
    transit: { station: 'train', halt: 'train', subway: 'metro', tram_stop: 'tram', bus_stop: 'bus', bus_station: 'bus', ferry_terminal: 'boat', '': 'train' },
    useful: { toilets: 'wc', drinking_water: 'drop', pharmacy: 'cross', atm: 'cash', bank: 'cash', hospital: 'hosp', '': 'info' } };
  function stamp(layer, g) {   // one round map icon as pixels, twice the size for sharp screens
    const n = 44, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
    x.beginPath(); x.arc(22, 22, 21, 0, 7); x.fillStyle = '#fff'; x.fill(); x.beginPath(); x.arc(22, 22, 18.5, 0, 7); x.fillStyle = COL[layer]; x.fill();
    x.translate(9.5, 9.5); x.scale(25 / 24, 25 / 24); x.strokeStyle = '#fff'; x.lineWidth = 2.3; x.lineCap = x.lineJoin = 'round'; x.stroke(new Path2D(G[g])); return x.getImageData(0, 0, n, n); }
  // ---- the map's own layers ----
  const LANGN = window.LANG && window.LANG !== 'en' ? window.LANG : '';
  const NAME = ['coalesce', ...(LANGN ? [['get', 'name:' + LANGN]] : []), ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
  const SUB = ['coalesce', ['get', 'subclass'], ''], CLS = ['coalesce', ['get', 'class'], ''], has = ['any', ['has', 'name'], ['has', 'name:latin']];
  const isIn = (v, l) => ['match', v, l, true, false], POINT = ['==', ['geometry-type'], 'Point'], rank = ['coalesce', ['get', 'rank'], 99];
  // how well known a sight is: map editors translate the names of famous places, so the more languages a name comes in, the earlier the sight shows
  const fame = ['+', ...['de', 'fr', 'es', 'it', 'ja', 'ru', 'zh', 'nl'].map(l => ['case', ['has', 'name:' + l], 1, 0])];
  const SEE = ['any', isIn(CLS, ['museum', 'castle', 'theatre', 'zoo', 'aquarium', 'place_of_worship', 'park', 'garden', 'stadium']), isIn(SUB, ['museum', 'gallery', 'arts_centre', 'viewpoint', 'attraction', 'theme_park', 'monument', 'fort'])];
  const SPEC = {
    sights: [{ id: 'ml-sights', min: 14, f: ['all', has, SEE, ['>=', fame, 3]] }, { id: 'ml-sights2', min: 15.5, f: ['all', has, SEE, ['<', fame, 3], ['any', ['>=', fame, 1], isIn(SUB, ['museum', 'viewpoint'])]] },
      { id: 'ml-sights3', min: 16.5, f: ['all', has, SEE, ['==', fame, 0], ['!', isIn(SUB, ['museum', 'viewpoint'])]] }],
    food: [{ id: 'ml-food', min: 14, f: ['all', has, isIn(CLS, ['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'ice_cream', 'bakery'])] },
      { id: 'ml-food2', min: 15.5, f: ['all', has, isIn(CLS, ['shop', 'grocery', 'clothing_store', 'alcohol_shop', 'butcher', 'gift']), ['!', isIn(SUB, ['beauty', 'hairdresser', 'massage', 'copyshop', 'tattoo', 'estate_agent', 'travel_agency', 'ticket', 'car', 'car_repair', 'car_parts', 'tyres', 'hardware', 'trade', 'mobile_phone', 'computer', 'optician', 'hearing_aids', 'medical_supply', 'dry_cleaning', 'laundry', 'funeral_directors', 'storage_rental', 'vacant', 'pet_grooming', 'nutrition_supplements'])]] }],
    transit: [{ id: 'ml-station', min: 12, f: ['all', isIn(SUB, ['station', 'halt', 'subway', 'ferry_terminal', 'bus_station'])] }, { id: 'ml-stop', min: 15, f: isIn(SUB, ['tram_stop']) }, { id: 'ml-bus', min: 16.5, f: isIn(SUB, ['bus_stop']) }],
    useful: [{ id: 'ml-useful', min: 14, f: ['any', isIn(CLS, ['toilets', 'drinking_water', 'pharmacy', 'atm', 'bank']), isIn(SUB, ['toilets', 'drinking_water', 'pharmacy', 'atm', 'bank', 'hospital']), ['all', isIn(CLS, ['information']), isIn(SUB, ['office'])]] }] };
  const LINES = ['ml-rail-case', 'ml-rail', 'ml-metro-case', 'ml-metro'];
  const OLD = ['poi_r1', 'poi_r7'];   // the style's own mixed place names
  let src = '', ids = {};
  function install() {   // runs each time a map style has loaded
    src = ''; ids = {};
    const st = map.getStyle(), base = st.layers.find(l => l['source-layer'] === 'poi'); ids.days = [];
    if (base) { src = base.source;
      OLD.forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none'); });
      const over = map.getLayer('track-line') ? 'track-line' : undefined, last = st.layers.findLastIndex ? st.layers.findLastIndex(l => /building|^bridge_/.test(l.id)) : -1, firstName = st.layers.find((l, i) => i > last && l.type === 'symbol')?.id || 'route-case';   // icons sit on the route, under the live track; transit lines sit under every name and under the route
      const line = (id, f, paint) => { if (!map.getLayer(id)) map.addLayer({ id, type: 'line', source: src, 'source-layer': 'transportation', filter: f, layout: { 'line-join': 'round', 'line-cap': 'round', visibility: 'none' }, paint }, firstName); };
      const w = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 11, a, 14, b, 17, c];
      const RAIL = ['all', ['==', CLS, 'rail'], ['!', isIn(SUB, ['funicular'])], ['!', ['has', 'service']]], METRO = ['all', ['any', ['==', CLS, 'transit'], isIn(SUB, ['funicular'])], ['!', ['has', 'service']]];
      line('ml-rail-case', RAIL, { 'line-color': '#fff', 'line-width': w(2.5, 5, 7) }); line('ml-rail', RAIL, { 'line-color': '#66788F', 'line-width': w(1.3, 2.6, 4) });
      const thin = isIn(SUB, ['tram', 'light_rail', 'funicular']), mw = (a, b) => ['interpolate', ['linear'], ['zoom'], 11, ['case', thin, a[0], b[0]], 14, ['case', thin, a[1], b[1]], 17, ['case', thin, a[2], b[2]]];
      line('ml-metro-case', METRO, { 'line-color': '#fff', 'line-width': mw([2.4, 3.8, 6], [3, 5.6, 8]) }); line('ml-metro', METRO, { 'line-color': COL.transit, 'line-width': mw([1.2, 1.8, 3.2], [1.6, 3.2, 5]) });
      for (const k of ['useful', 'food', 'transit', 'sights']) { const K = KIND[k];   // the map gives room to the top layer first, so the most important kind, and the best known places in it, are added last
        for (const g of new Set(Object.values(K))) { const n = `ml-${k}-${g}`; if (!map.hasImage(n)) map.addImage(n, stamp(k, g), { pixelRatio: 2 }); }
        const by = v => { const m = {}; Object.entries(K).forEach(([a, g]) => a && (m[g] = m[g] || []).push(a)); return ['match', v, ...Object.entries(m).flatMap(([g, a]) => [a, `ml-${k}-${g}`])]; };
        const icon = [...by(SUB), [...by(CLS), `ml-${k}-${K['']}`]];
        ids[k] = (k === 'transit' ? LINES.slice() : []).concat(SPEC[k].map(p => p.id));
        SPEC[k].slice().reverse().forEach(p => { if (map.getLayer(p.id)) return;
          map.addLayer({ id: p.id, type: 'symbol', source: src, 'source-layer': 'poi', minzoom: p.min, filter: ['all', POINT, p.f], layout: { visibility: 'none', 'icon-image': icon, 'icon-size': ['interpolate', ['linear'], ['zoom'], 12, .8, 16, 1], 'symbol-sort-key': k === 'sights' ? ['-', rank, ['*', fame, 1000]] : rank,
            'icon-padding': ['interpolate', ['linear'], ['zoom'], 14, k === 'food' ? 16 : 8, 16, k === 'food' ? 6 : 3, 17.5, 2],
            ...(k === 'useful' ? {} : { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-anchor': 'top', 'text-offset': [0, 1.05], 'text-max-width': 8, 'text-optional': true }) },
            paint: k === 'useful' ? {} : { 'text-color': { sights: '#6B4A08', food: '#8A3322', transit: '#1F4E86' }[k], 'text-halo-color': '#f7f5ef', 'text-halo-width': 1.4 } }, over); }); } }
    for (const k in DEF) apply(k);
    control();
  }
  function apply(k) { if (!map || !mapOK) return;
    if (k === 'days') { ['route-line', 'route-case'].forEach(id => { if (map.getLayer(id)) map.setFilter(id, ON.days ? null : ['!=', ['get', 'dim'], true]); }); return; }
    (ids[k] || []).forEach(id => { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', ON[k] ? 'visible' : 'none'); }); }
  const _add = addLayers; addLayers = function () { _add(); try { install(); } catch (e) { try { OLD.forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', 'visible')); } catch (x) {} } };
  // ---- the button and its menu ----
  const ROWS = [['days', 'Other days', 'The rest of your trip', 'days', 0], ['sights', 'Sights', 'Museums, churches, views', 'museum', 14], ['food', 'Food and shops', 'Restaurants, cafés, stores', 'fork', 14],
    ['transit', 'Public transit', 'Metro, tram and train lines', 'train', 12], ['useful', 'Useful stops', 'Toilets, pharmacies, cash', 'wc', 14]];
  const FAR = 'Zoom in to see these', METROFAR = 'Zoom in for metro and tram lines';   // the map's data holds stations from zoom 12 and metro and tram lines from 14
  const rows = () => ROWS.filter(r => r[0] === 'days' ? S.step === 'plan' || S.step === 'go' : !!src);   // other days have routes only on Plan and Go; the backup maps have no place details to switch
  let menu = null, btn = null, added = false;
  function control() { if (added) return; added = true;
    map.addControl({ onAdd() { const d = document.createElement('div'); d.className = 'maplibregl-ctrl maplibregl-ctrl-group'; btn = document.createElement('button'); btn.id = 'mlBtn'; btn.type = 'button'; btn.innerHTML = BTN; btn.title = 'Map layers'; btn.setAttribute('aria-label', 'Map layers'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'mlMenu');
      btn.addEventListener('click', e => { e.stopPropagation(); menu ? close() : open(e.detail === 0); }); d.appendChild(btn); return d; }, onRemove() {} }, 'top-right');
    const show = () => { const d = rows().length ? '' : 'none', g = btn.parentElement; if (g.style.display !== d) g.style.display = d; }; show(); map.on('idle', show);   // a backup map has nothing to switch outside Plan and Go
    map.on('zoomend', hint); map.on('click', () => close()); }
  const hint = () => { if (!menu) return; const z = map.getZoom(); ROWS.forEach(([k, , sub, , min]) => { const el = menu.querySelector(`[data-ml="${k}"] small`); if (!el) return; const v = !ON[k] ? sub : z < min ? FAR : k === 'transit' && z < 14 ? METROFAR : sub; if (el.dataset.v !== v) { el.dataset.v = v; el.textContent = v; } }); };
  function close(focus) { if (!menu) return; const m = menu; menu = null; m.classList.remove('on'); btn?.setAttribute('aria-expanded', 'false'); setTimeout(() => m.remove(), 200); if (focus) btn?.focus(); }
  function open(kbd) { const L = rows(); if (!L.length) return;
    const m = document.createElement('div'); m.id = 'mlMenu'; m.setAttribute('role', 'group'); m.setAttribute('aria-label', 'Map layers');
    m.innerHTML = '<h2>Map layers</h2>' + L.map(([k, n, sub, g]) => `<button type="button" role="switch" data-ml="${k}" aria-checked="${ON[k]}" style="--c:${COL[k]}"><span class="mlic" aria-hidden="true">${svg(G[g])}</span><span class="mltx"><b>${n}</b><small>${sub}</small></span><span class="sw" aria-hidden="true"></span></button>`).join('');
    document.body.appendChild(m); menu = m; hint(); btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect(), P = document.getElementById('panel')?.getBoundingClientRect(), low = isMobile() && !document.documentElement.classList.contains('emb-side') && P && P.top > r.bottom;
    if (low) m.classList.add('low');
    const top = Math.max(8, Math.min(low ? P.top + 8 : r.top, innerHeight - m.offsetHeight - 8)); m.style.top = top + 'px'; m.style.maxHeight = innerHeight - top - 8 + 'px';
    if (low) { m.style.left = m.style.right = '8px'; }   // on a phone the menu lies over the panel, so the map above it shows each change
    else if (r.left > innerWidth / 2) m.style.right = innerWidth - r.left + 8 + 'px'; else m.style.left = r.right + 8 + 'px';
    requestAnimationFrame(() => m.classList.add('on'));
    m.addEventListener('click', e => { const b = e.target.closest('[data-ml]'); if (!b) return; const k = b.dataset.ml; ON[k] = !ON[k]; keep(); b.setAttribute('aria-checked', String(ON[k])); apply(k); hint(); });
    m.tabIndex = -1; m.addEventListener('focusout', e => { if (menu === m && e.relatedTarget && !m.contains(e.relatedTarget) && e.relatedTarget !== btn) close(); });
    if (!kbd) m.focus({ preventScroll: true }); else setTimeout(() => { if (menu === m) m.querySelector('button')?.focus({ preventScroll: true }); }, 50); }
  addEventListener('pointerdown', e => { if (menu && !e.target.closest('#mlMenu,#mlBtn,#map')) close(); }, true);   // the menu stays while the map is moved, so the change can be seen
  addEventListener('click', e => { if (menu && e.target.closest('.maplibregl-marker,.maplibregl-popup')) close(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && menu) { e.stopPropagation(); close(true); } }, true);
  addEventListener('resize', () => close());
  const _go = go; go = function () { close(); return _go.apply(this, arguments); };   // another tab has other layers to switch
  new MutationObserver(ms => { if (menu && ms.some(m => m.target.classList?.contains('sheet') && m.target.classList.contains('on'))) close(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });   // never above a dialog
  window.mapLayers = { on: ON, open, close, ids: () => ids };   // for checks
  if (typeof map !== 'undefined' && map && mapOK) try { install(); } catch (e) {}
})();
"""


def convert(s):
    if '</style>' not in s or '</body>' not in s:
        raise SystemExit('maplayers: marker not found')
    i = s.index('</style>'); s = s[:i] + CSS + s[i:]
    # names in Farsi and Arabic need the joined letter shapes too when a map is saved for offline use
    old = "'1536-1791', '8192-8447']"
    if s.count(old) != 1:
        raise SystemExit('maplayers: offline fonts marker not found')
    s = s.replace(old, "'1536-1791', '8192-8447', '64256-64511', '64512-64767', '64768-65023', '65024-65279']")
    i = s.rfind('</body>')
    return s[:i] + '<script>' + JS + '</script>\n' + s[i:]
