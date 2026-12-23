
// ================= resilient geocoding =================
// Photon (komoot) is fast but some networks can't reach it. If it fails, the same requests are answered by
// Nominatim (OpenStreetMap) and converted to Photon's format, so the rest of the app doesn't notice.
(() => {
  const realFetch = window.fetch.bind(window); let photonDown = false, nq = Promise.resolve();
  const WORD = { 'railway:station': 'station', 'aeroway:aerodrome': 'airport', 'amenity:bus_station': 'bus station', 'tourism:hotel': 'hotel', 'tourism:hostel': 'hostel', 'tourism:guest_house': 'guest house',
    'amenity:cafe': 'cafe', 'amenity:restaurant': 'restaurant', 'amenity:bar': 'bar', 'amenity:pub': 'pub', 'amenity:ice_cream': 'ice cream', 'amenity:theatre': 'theatre', 'amenity:cinema': 'cinema', 'amenity:nightclub': 'nightclub',
    'amenity:arts_centre': 'arts centre', 'amenity:marketplace': 'market', 'shop:gift': 'gift shop', 'shop:books': 'bookshop', 'shop:pastry': 'pastry', 'shop:confectionery': 'confectionery', 'leisure:park': 'park', 'leisure:garden': 'garden',
    'tourism:zoo': 'zoo', 'tourism:aquarium': 'aquarium', 'tourism:theme_park': 'theme park', 'leisure:escape_game': 'escape room', 'tourism:viewpoint': 'viewpoint' };
  const nCache = new Map();
  const queued = url => { if (nCache.has(url)) return nCache.get(url).then(r => r.clone()); const p = (nq = nq.then(() => new Promise(r => setTimeout(r, 1050))).then(() => realFetch(url))); nCache.set(url, p); return p.then(r => r.clone()); };   // Nominatim asks for ≤1 request/second
  function toPhoton(j) { return { type: 'FeatureCollection', features: (j.features || []).map(f => { const p = f.properties || {}, a = p.address || {}, b = f.bbox;
    return { type: 'Feature', geometry: f.geometry.type === 'Point' ? f.geometry : { type: 'Point', coordinates: [ (b[0] + b[2]) / 2, (b[1] + b[3]) / 2 ] },
      properties: { name: p.name || (p.display_name || '').split(',')[0], city: a.city || a.town || a.village || a.municipality, state: a.state, country: a.country, street: a.road, housenumber: a.house_number, postcode: a.postcode,
        district: a.suburb || a.city_district || a.neighbourhood, osm_key: p.category, osm_value: p.type, type: p.addresstype, extent: b ? [b[0], b[3], b[2], b[1]] : undefined } }; }) }; }
  async function viaNominatim(u) {
    const q = u.searchParams, n = new URL('https://nominatim.openstreetmap.org/' + (u.pathname.includes('reverse') ? 'reverse' : 'search'));
    n.searchParams.set('format', 'geojson'); n.searchParams.set('addressdetails', '1'); n.searchParams.set('accept-language', 'en');
    if (u.pathname.includes('reverse')) { n.searchParams.set('lat', q.get('lat')); n.searchParams.set('lon', q.get('lon')); n.searchParams.set('zoom', q.get('layer') === 'city' ? '10' : '18'); }
    else {
      const tags = q.getAll('osm_tag'), word = tags.map(t => WORD[t]).find(Boolean), raw = q.get('q') || '';
      n.searchParams.set('q', word ? (raw.length > 2 && !/^(station|airport|hotel|hostel|bus|terminal|central|international|a|e|o)$/i.test(raw) ? word + ' ' + raw : word) : raw);
      n.searchParams.set('limit', Math.min(40, +(q.get('limit') || 10)));
      if (q.getAll('layer').length) n.searchParams.set('featureType', 'settlement');
      const bb = q.get('bbox'); if (bb) { const [W, S0, E, N] = bb.split(',').map(Number); n.searchParams.set('viewbox', [W, N, E, S0].join(',')); n.searchParams.set('bounded', '1'); }
      else if (q.get('lat')) { const la = +q.get('lat'), lo = +q.get('lon'); n.searchParams.set('viewbox', [lo - 0.6, la + 0.6, lo + 0.6, la - 0.6].join(',')); }
    }
    const r = await queued(n.toString()); if (!r.ok) return r; const j = await r.json();
    return new Response(JSON.stringify(toPhoton(j)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (!url.startsWith('https://photon.komoot.io/')) return realFetch(input, init);
    const u = new URL(url);
    // AT-07: Photon gets 4.5 s of its own, even when the caller passed a longer timeout, then Nominatim answers instead
    if (!photonDown) { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4500), outer = init?.signal; if (outer) outer.addEventListener('abort', () => ctl.abort(), { once: true });
      try { const r = await realFetch(url, { ...(init || {}), signal: ctl.signal }); clearTimeout(t); if (r.ok) return r; if (r.status !== 429 && r.status < 500) return r; } catch (e) { clearTimeout(t); if (outer?.aborted) throw e; photonDown = true; setTimeout(() => photonDown = false, 5 * 60000); } }
    return viaNominatim(u);
  };
})();
// ================= state =================
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYCOL = ['#0F4C52', '#1B9C94', '#0F7A74', '#EE6A50', '#EE6A50', '#1B9C94', '#5B7176', '#0F7A74', '#0F7A74', '#0F4C52', '#C2503A', '#0F7A74', '#0F7A74', '#C2503A'];
const isoDay = d => d.toISOString().slice(0, 10);
const T0 = new Date(); const plus = n => isoDay(new Date(Date.UTC(T0.getFullYear(), T0.getMonth(), T0.getDate() + n)));
const PACE = { relaxed: { dayStart: '10:00', dayEnd: '19:00', breakEvery: 90, breakDur: 25, lunchDur: 75 },
  balanced: { dayStart: '09:00', dayEnd: '20:00', breakEvery: 120, breakDur: 20, lunchDur: 60 },
  packed: { dayStart: '08:00', dayEnd: '21:30', breakEvery: 150, breakDur: 15, lunchDur: 45 } };
const DEF = { startDate: plus(14), endDate: plus(16), pace: 'balanced', mode: 'foot', modes: ['walk', 'metro', 'bus', 'taxi', 'uber'], lunch: true, lunchStart: '12:00', lunchEnd: '14:30', dinner: true, dinnerStart: '19:00', dinnerDur: 75, autoAdjust: true, stamina: 'moderate', foods: [], nav: /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'apple' : 'google', arriveRadius: 75, ...PACE.balanced };
const blank = () => ({ v: 2, step: 'who', cities: [], cur: null, legs: {}, hubs: {}, suggBy: {}, hotelBy: {}, dest: null, settings: { ...DEF }, places: [], sugg: [], dayCfg: {}, matrix: null, plans: null, active: 0, planHash: null, picks: {}, track: { points: [], visited: {}, delays: {}, day: 0 } });
const SKEY = /[?&]test=1/.test(location.search) ? 'roam_v2_test' : 'roam_v2';   // ?test=1 keeps test trips away from the real one
let WS = (() => { try { return localStorage.getItem('amova.ws') === 'biz' ? 'biz' : 'me'; } catch (e) { return 'me'; } })();   // each account has a Personal and a Business section, each with its own trip
const TKEY = () => WS === 'biz' ? SKEY + '_biz' : SKEY, tripPath = () => WS === 'biz' ? '/me/trip?ws=biz' : '/me/trip';
let S = (() => { try { const j = JSON.parse(localStorage.getItem(TKEY())); if (j && j.v === 2) { j.settings = { ...DEF, ...j.settings }; return j; } } catch (e) {} return blank(); })();
// migrate single-city trips
if (!S.cities) { const n0 = (() => { const a = S.settings.startDate, b = S.settings.endDate; return a && b ? Math.max(1, Math.round((new Date(b) - new Date(a)) / 864e5) + 1) : 3; })();
  S.cities = S.dest ? [{ id: 'c' + uid(), ...S.dest, nights: n0 }] : []; S.cur = S.cities[0]?.id || null; S.legs = {}; S.hubs = {}; S.suggBy = {}; S.hotelBy = {};
  if (S.cities[0]) { S.suggBy[S.cities[0].id] = S.sugg || []; S.places.forEach(p => p.city = S.cities[0].id); } }
// 7 Dec review: sight lists are now filtered (gone places, venues) and seeded with must-sees, so old cached lists and their auto stops are rebuilt
if (S.suggV !== 3) { S.suggBy = {}; S.suggV = 3; S.hubs = {}; Object.values(S.legs || {}).forEach(L => { if (L && !L.booked) { delete L.dur; delete L._m; } }); S.places = (S.places || []).filter(p => !(p.auto && /^(tuileries palace|bastille|lutetia|palais de la cit[ée]|boulevard du temple|grand guignol|tour de nesle affair|stadio olimpico|accor arena|z[ée]nith paris)$/i.test(p.name || ''))); S.planHash = null; }
// the same sight saved twice (two map points for one monument, a few hundred metres apart) is one stop
const plName = n => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const samePlace = (q, p) => q.type !== 'base' && (p.type || 'stop') === q.type && q.city === p.city && plName(q.name) && plName(q.name) === plName(p.name) && (typeof Core === 'undefined' || Core.hav(q, p) < 800);
function dedupePlaces(t) { const out = []; for (const p of (t.places || [])) { const q = out.find(x => samePlace(x, p)); if (!q) { out.push(p); continue; } if (!q.open && p.open) { q.open = p.open; q.close = p.close; } if ((p.duration || 0) > (q.duration || 0)) q.duration = p.duration; if (!q.wid && p.wid) q.wid = p.wid; } t.places = out; return t; }
try { if (typeof Core !== 'undefined') dedupePlaces(S); } catch (e) {}
const saveNow = () => { if (typeof viewOnly !== 'undefined' && viewOnly) return; clearTimeout(saveT); S.updatedAt = Date.now(); try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {} if (typeof cloudPush === 'function') cloudPush(); if (typeof livePush === 'function') livePush(); };
let saveT; const save = () => { if (typeof viewOnly !== 'undefined' && viewOnly) return; clearTimeout(saveT); saveT = setTimeout(() => { S.updatedAt = Date.now(); try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {} if (typeof cloudPush === 'function') cloudPush(); if (typeof tlKeepSoon === 'function') tlKeepSoon(); if (typeof renderBud === 'function') try { renderBud(); } catch (e) {} }, 250); };
const toast = (t, undo) => { const el = $('#toast'); el.textContent = t; if (undo) { const b = document.createElement('button'); b.className = 'undo'; b.textContent = 'Undo'; b.onclick = ev => { ev.stopPropagation(); el.classList.remove('show'); undo(); }; el.appendChild(b); } el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), undo ? 5000 : 2600); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fetchT(url, ms, init) { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms || 15000); try { return await fetch(url, { ...(init || {}), signal: c.signal }); } finally { clearTimeout(t); } }
const cities = () => S.cities || [];
const cur = () => cities().find(c => c.id === S.cur) || cities()[0] || null;
const nightsOf = c => Math.max(1, +c.nights || 1);
function tripDates() { const a = S.settings.startDate, n = cities().reduce((x, c) => x + nightsOf(c), 0); if (!a || !n) return []; const o = []; let d = new Date(a + 'T00:00:00Z'); for (let i = 0; i < Math.min(n, 30); i++) { o.push(isoDay(d)); d = new Date(d.getTime() + 864e5); } if (S.outbound?.date && S.outbound.date === isoDay(d) && S.outbound.mode !== 'car') o.push(isoDay(d)); return o; }
function dayCity(di) { let n = 0; for (const c of cities()) { n += nightsOf(c); if (di < n) return c; } return cities()[cities().length - 1]; }
const cityIndex = id => cities().findIndex(c => c.id === id);
const SG = () => { let L = (S.suggBy ||= {})[cur()?.id] || []; if (typeof EXCL !== 'undefined') L = L.filter(x => x.core || !(EXCL.test(x.desc || '') || EXCL.test(x.name || '')) || S.places.some(p => !p.auto && p.wid && p.wid === x.wid));   // lists saved before a filter change follow the current rules
  return typeof rankSugg === 'function' ? rankSugg(L) : L; };
const stopsC = () => stops().filter(p => p.city === cur()?.id);
// a website from map data may come without https:// ("www.hotel.com"), which would open as a page on our own site
const webUrl = u => !u ? '' : /^https?:\/\//i.test(u) ? u : /^[\w.-]+\.[a-z]{2,}/i.test(u) ? 'https://' + u.replace(/^\/+/, '') : '';
// typical walk from a hotel to the places picked in its city: the middle value, so one far-off sight (Belém from central Lisbon) doesn't make every hotel look far
function walkToPicks(h, P, c) { P = P || stopsC(); if (!P.length) return Math.round(Core.hav(h, c || cur()) * 1.3 / 75); const d = P.map(p => Core.hav(h, p)).sort((a, b) => a - b), m = d.length >> 1, med = d.length % 2 ? d[m] : (d[m - 1] + d[m]) / 2; return Math.round(med * 1.3 / 75); }
const baseOf = cid => S.places.find(p => p.type === 'base' && p.city === cid);
const hotelOf = cid => S.places.find(p => p.type === 'base' && p.city === cid && !p.temp);   // a hotel the traveller chose (not the stand-in centre)
const dayShort = i => { const ds = tripDates()[i]; return ds ? new Date(ds + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }) : ''; };
const fmtDur = m => { m = Math.round(m); return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m} min`; };
const fmtKm = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
const pById = id => S.places.find(p => p.id === id);
const stops = () => S.places.filter(p => p.type !== 'base');
const bases = () => S.places.filter(p => p.type === 'base');
const basesC = () => bases().filter(p => p.city === cur()?.id);

// ================= map =================
const isMobile = () => matchMedia('(max-width:820px)').matches;
const pad = () => isMobile() ? { top: 60, left: 30, right: 30, bottom: $('#panel').offsetHeight + 110 } : { top: 50, left: 450, right: 50, bottom: 50 };
let map = null, mapOK = false; const DATA = { route: fc([]), track: fc([]) };
function fc(f) { return { type: 'FeatureCollection', features: f }; }
const RASTER = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } }, layers: [{ id: 'osm', type: 'raster', source: 'osm' }] };
// Amova's map palette: warm sand land, Mediterranean water, lush parks, soft roads, terracotta buildings
function amovaPalette() {
  const set = (id, prop, v) => { try { if (map.getLayer(id)) map.setPaintProperty(id, prop, v); } catch (e) {} };
  const each = (re, prop, v) => map.getStyle().layers.forEach(l => { if (re.test(l.id)) set(l.id, prop, v); });
  // Soft, Apple Maps-like palette (redesign Dec 2026): warm beige land, pale green parks, light blue water, white roads with a warm edge
  set('background', 'background-color', '#f4f1e9');
  each(/^water$/, 'fill-color', '#bcdcee'); each(/^waterway/, 'line-color', '#bcdcee');
  each(/^park$/, 'fill-color', '#d3e9c6'); each(/landcover_wood/, 'fill-color', 'rgba(196,224,180,0.8)'); each(/landcover_grass|landuse_pitch/, 'fill-color', '#d8ecca');
  each(/landcover_sand/, 'fill-color', '#f3e8cc'); each(/landuse_residential/, 'fill-color', 'rgba(236,231,220,0.6)');
  each(/^building$/, 'fill-color', '#e9e4d8'); each(/^building$/, 'fill-outline-color', '#ddd6c6'); each(/building-3d/, 'fill-extrusion-color', '#e6e0d2');
  each(/(road|bridge|tunnel)_(secondary_tertiary|trunk_primary|link|minor|service_track)$/, 'line-color', '#fffdf6'); each(/(road|bridge|tunnel)_(motorway|motorway_link)$/, 'line-color', '#fbe7b9');
  each(/(road|bridge|tunnel)_.*casing$/, 'line-color', '#e2d9c4'); each(/(road|bridge)_path_pedestrian$/, 'line-color', '#ffffff');
  each(/^poi_/, 'text-color', '#5B7176'); each(/^(label_|place_|highway-name)/, 'text-color', '#5B7176'); each(/^(label_|place_|highway-name|poi_)/, 'text-halo-color', '#f7f5ef');
  ['poi_transit', 'poi_r20', 'road_one_way_arrow', 'road_one_way_arrow_opposite'].forEach(id => { try { if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none'); } catch (e) {} });
  try { if (map.getLayer('poi_r7')) map.setLayerZoomRange('poi_r7', 16, 24); } catch (e) {}
  ['poi_r1', 'poi_r7'].forEach(id => { try { const f = map.getFilter(id); if (f) map.setFilter(id, ['all', f, ['!', ['match', ['get', 'class'], ['bus', 'railway', 'parking', 'bicycle_rental', 'atm', 'toilets', 'post', 'fuel', 'car'], true, false]]]); } catch (e) {} });
}
// Backups when a free public service is down: a second copy of the map library, a second map style (VersaTiles), then plain OpenStreetMap tiles.
const STYLES = ['https://tiles.openfreemap.org/styles/liberty', 'https://tiles.versatiles.org/assets/styles/colorful/style.json'];
function loadMapLib() { if (window.maplibregl) return Promise.resolve(); if (loadMapLib.p) return loadMapLib.p;
  const add = (src, sri) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.integrity = sri; el.crossOrigin = 'anonymous'; el.onload = ok; el.onerror = no; document.head.appendChild(el); });
  return loadMapLib.p = add('https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.js', 'sha384-KKgyz2mG25bKJ1O2PyqTJPlAF8Kw2BpDmsLTNBXslICOBvhTAyF5F0XhLWF2ZovY')
    .catch(() => add('https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj')).catch(() => {}); }
function noMap() { const el = $('#nomap'); if (!navigator.onLine) el.innerHTML = '<div><h2>You\'re offline</h2><p><span>Your plan and directions list still work.</span> <span>Offline map tiles come with Trip Pass or Pro.</span></p></div>'; el.style.display = 'flex'; }   // AT-18
function initMap() {
  // AT-19: the map library (WebGL, ~180 KB) loads only when it is needed: right after the page for returning travellers,
  // at the first tap or key for a new visitor, so the first screen paints and answers without waiting for it
  if (typeof maplibregl === 'undefined') { if (initMap.state === 'failed') { noMap(); return; } if (initMap.state) return; initMap.state = 'waiting';
    const start = () => { if (initMap.state !== 'waiting') return; initMap.state = 'loading'; ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => removeEventListener(ev, start, true));
      loadMapLib().then(() => { initMap.state = typeof maplibregl === 'undefined' ? 'failed' : 'done'; initMap(); if (map) try { refresh(true); } catch (e) {} }); };
    if (TEST || window.AMOVA_EMBED || cities().length || /trip=|live=/.test(location.hash)) { if (document.readyState === 'complete') setTimeout(start, 0); else addEventListener('load', () => setTimeout(start, 50), { once: true }); }
    else { ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, start, { capture: true, passive: true }));
      const idle = () => setTimeout(() => (window.requestIdleCallback || (f => f()))(start), 1500); if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true }); }   // never leave the map blank
    return; }
  try {
    map = new maplibregl.Map({ container: 'map', style: STYLES[0], center: cur() ? [cur().lng, cur().lat] : [10, 30], zoom: cur() ? 12 : 1.6, attributionControl: { compact: true } });
  } catch (e) { noMap(); return; }
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.touchPitch?.disable?.();
  try { if (maplibregl.getRTLTextPluginStatus?.() === 'unavailable') maplibregl.setRTLTextPlugin('https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js', true); } catch (e) {}   // Arabic / Persian / Hebrew map labels
  let loaded = false, si = 0, fb;
  const next = () => { if (loaded) return; si++; clearTimeout(fb); map.setStyle(si < STYLES.length ? STYLES[si] : RASTER); if (si < STYLES.length) fb = setTimeout(next, 8000); };
  fb = setTimeout(next, 8000);
  let fitted = false;
  map.on('style.load', () => { loaded = true; clearTimeout(fb); amovaPalette(); addLayers();
    if (!fitted) { fitted = true; if (S.step === 'plan' || S.step === 'go') setTimeout(() => drawPlanMap(true), 0); } });   // a cold start can draw Plan before the map exists; fit the picked day once the map is ready, not the city the map opened on
  map.on('error', e => { const u = String(e?.error?.message || '') + ' ' + String(e?.error?.url || ''); if (!loaded && /openfreemap|versatiles/.test(u)) next(); });
}
function addLayers() {
  mapOK = true;
  for (const id of ['route', 'track', 'nav']) if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: DATA[id] });
  if (!map.getLayer('route-case')) map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': 10, 'line-opacity': ['case', ['boolean', ['get', 'dim'], false], 0, 1] } });
  if (!map.getLayer('route-line')) map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['boolean', ['get', 'dim'], false], 3.5, 6], 'line-opacity': ['case', ['boolean', ['get', 'dim'], false], 0.5, 1], 'line-offset': ['coalesce', ['get', 'off'], 0] } });   // today's route sharp on top; other days lighter and nudged apart so shared streets stay readable
  if (!map.getLayer('track-line')) map.addLayer({ id: 'track-line', type: 'line', source: 'track', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 7, 'line-opacity': 0.9 } });
  if (!map.getLayer('nav-case')) map.addLayer({ id: 'nav-case', type: 'line', source: 'nav', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': 11 } });
  if (!map.getLayer('nav-line')) map.addLayer({ id: 'nav-line', type: 'line', source: 'nav', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#129c8c', 'line-width': 6 } });
  setDash();
}
function setData(id, d) { DATA[id] = d; const s = mapOK && map.getSource(id); if (s) s.setData(d); }
function setDash(d) { if (mapOK && map.getLayer('route-line')) map.setPaintProperty('route-line', 'line-dasharray', (d ?? S.step === 'go') ? [1.2, 1.4] : [1, 0]); }
const MK = {};
function clearMk(k) { (MK[k] || []).forEach(m => m.remove()); MK[k] = []; }
function addMk(k, lat, lng, html, cls, style, onClick, tip) {
  if (!map) return; const el = document.createElement('div'); el.className = 'pin ' + (cls || ''); el.innerHTML = html; if (style) el.style.cssText = style;
  if (tip) el.title = tip;
  if (onClick) { el.addEventListener('click', ev => { ev.stopPropagation(); onClick(); }); el.setAttribute('role', 'button'); el.tabIndex = 0; if (tip) { const sr = document.createElement('span'); sr.className = 'srt'; sr.textContent = ' ' + tip; el.appendChild(sr); } else if (!el.textContent.trim()) el.setAttribute('aria-label', 'Map pin');   // AT-26: pins work from the keyboard
    el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onClick(); } }); }
  const m = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map); if (onClick) el.removeAttribute('aria-label'); (MK[k] = MK[k] || []).push(m); return m;
}
function fit(pts, maxZoom) { if (!map || !pts.length) return; if (pts.length === 1) return map.flyTo({ center: [pts[0][1], pts[0][0]], zoom: maxZoom || 15, padding: pad() }); const b = new maplibregl.LngLatBounds(); pts.forEach(p => b.extend([p[1], p[0]])); map.fitBounds(b, { padding: pad(), maxZoom: maxZoom || 16, duration: 700 }); }
let popup = null;
function pop(lat, lng, html) { if (!map) return; popup?.remove(); popup = new maplibregl.Popup({ offset: 18, closeButton: false }).setLngLat([lng, lat]).setHTML(html).addTo(map); }
// ---- pin previews: every pin shows a card with a photo, its name and a short description (hover on a computer, tap on a phone) ----
function pinCard(o) {   // o: { name, img, lat, lng, emoji, sub, desc, note }
  const bg = o.img ? `background-image:url('${esc(o.img)}')!important` : (o.lat ? aerial(o.lat, o.lng, 18).split(';').map(d => d + '!important').join(';') : '');   // !important: the dark theme's placeholder colour must not cover the picture
  return `<div class="pprev" data-pp="${esc(o.name || '')}"><div class="ppimg" style="${bg}">${o.img ? '' : o.lat ? '<span class="haer">Aerial view</span>' : esc(o.emoji || '📍')}</div><div class="pptx"><b>${esc(o.name || '')}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.desc ? `<p>${esc(o.desc)}</p>` : ''}${o.note ? `<em>${esc(o.note)}</em>` : ''}</div></div>`; }
let ppHide = 0;
function pinShow(o) { if (!map || !o) return; clearTimeout(ppHide); popup?.remove();
  popup = new maplibregl.Popup({ offset: 20, closeButton: false, maxWidth: '270px', className: 'pppop' }).setLngLat([o.lng, o.lat]).setHTML(pinCard(o)).addTo(map);
  const pe = popup.getElement(); pe.addEventListener('mouseenter', () => clearTimeout(ppHide)); pe.addEventListener('mouseleave', pinHideSoon);
  if ((!o.img || !o.desc) && o.find) { const mine = popup; o.find().then(r => { if (!r || popup !== mine) return; let ch = 0; if (r.img && !o.img) { o.img = r.img; ch = 1; } if (r.desc && !o.desc) { o.desc = r.desc; ch = 1; } if (ch) mine.setHTML(pinCard(o)); }).catch(() => {}); } }
function pinHideSoon() { clearTimeout(ppHide); ppHide = setTimeout(() => { if (popup?.getElement()?.querySelector('.pprev')) popup.remove(); }, 260); }
function pinPrev(m, info) {   // info() -> the card's content, read when shown so it is always current
  if (!m) return; const el = m.getElement(), show = () => pinShow(info());
  if (matchMedia('(hover:hover)').matches) { el.addEventListener('mouseenter', show); el.addEventListener('mouseleave', pinHideSoon); }
  el.addEventListener('click', ev => { ev.stopPropagation(); show(); }); }
// a photo for a saved place that lost its picture (trips saved to the account keep no pictures): the suggestion it came from, else Wikipedia
async function placePhoto(p) { if (p.img) return p.img;
  for (const L of Object.values(S.suggBy || {})) { const s = (L || []).find(x => (p.wid && x.wid === p.wid) || sameName(x.name, p.name) && Core.hav(x, p) < 120); if (s?.img) return (p.img = s.img); }
  try { if (p.wid) { const j = await (await fetchT(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&pageids=${+p.wid}&prop=pageimages&piprop=thumbnail&pithumbsize=480`, 8000)).json(); const u = j.query?.pages?.[p.wid]?.thumbnail?.source; if (u) return (p.img = u); } } catch (e) {}
  const u = p.type === 'base' ? '' : await coverFor(p.name).catch(() => ''); return u ? (p.img = u) : ''; }
function placeDesc(p) { for (const L of Object.values(S.suggBy || {})) { const s = (L || []).find(x => (p.wid && x.wid === p.wid) || sameName(x.name, p.name) && Core.hav(x, p) < 120); if (s?.desc) return s.desc; } return ''; }
function baseHotel(b) { const Ls = [S.hotelBy?.[b.city], ...Object.values(S.hotelBy || {})]; for (const H of Ls) { const h = (H?.list || []).find(x => Core.hav(x, b) < 40 || (sameName(x.name, b.name) && Core.hav(x, b) < 300)); if (h) return h; } return null; }
function hotelInfo(x, note) { const r = x.rate && !x.rate.none ? `${money(x.rate.night, x.rate.cur)} per night` : '';
  return { name: x.name, img: x.photos?.[0] || (x.img && !/arcgis/.test(x.img) ? x.img : ''), lat: x.lat, lng: x.lng, sub: [x.stars ? '★'.repeat(Math.round(x.stars)) : '', KIND[x.kind] || 'Hotel', x.area || ''].filter(Boolean).join(' · '),
    desc: [r, x.rating ? `Guests rate it ${(+x.rating).toFixed(1)}` : '', x.walk ? `about ${x.walk} min walk to your picks` : ''].filter(Boolean).join(' · '), note }; }
function placeInfo(p, sub, note) { return { name: p.name, img: p.img, lat: p.lat, lng: p.lng, emoji: p.emoji, sub, desc: placeDesc(p), note, find: async () => { const had = p.img, img = await placePhoto(p).catch(() => ''); if (img && !had) save(); return { img, desc: placeDesc(p) || await wikiDesc(p) }; } }; }
const WDESC = {};   // short Wikipedia descriptions, by page id or name, for pins whose city's suggestions aren't loaded
async function wikiDesc(p) { const k = p.wid || p.name; if (WDESC[k] !== undefined) return WDESC[k]; WDESC[k] = '';
  try { const j = await (await fetchT(p.wid ? `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&pageids=${+p.wid}&prop=description` : `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&titles=${encodeURIComponent(p.name)}&prop=description`, 8000)).json();
    const pg = Object.values(j.query?.pages || {})[0]; WDESC[k] = pg?.description || ''; } catch (e) {} return WDESC[k]; }
const PHOTO_TRY = {};   // cities whose hotel photos were looked up in this visit
let placeImgsAt = 0;
async function fillPlaceImgs() {   // saved places that lost their picture get it back (from suggestions, then Wikipedia in one call)
  if (Date.now() - placeImgsAt < 60000) return; placeImgsAt = Date.now();
  const need = S.places.filter(p => !p.img && p.type !== 'base' && p.type !== 'end'); if (!need.length) return; let got = 0;
  need.forEach(p => { for (const L of Object.values(S.suggBy || {})) { const x = (L || []).find(y => (p.wid && y.wid === p.wid) || sameName(y.name, p.name) && Core.hav(y, p) < 120); if (x?.img) { p.img = x.img; got++; break; } } });
  const ids = [...new Set(need.filter(p => !p.img && p.wid).map(p => +p.wid).filter(Boolean))].slice(0, 50);
  if (ids.length && navigator.onLine) try { const j = await (await fetchT(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&pageids=${ids.join('%7C')}&prop=pageimages&piprop=thumbnail&pithumbsize=480&pilimit=50`, 10000)).json();
    need.forEach(p => { const u = !p.img && p.wid && j.query?.pages?.[p.wid]?.thumbnail?.source; if (u) { p.img = u; got++; } }); } catch (e) {}
  if (!got) return; save(); if (S.step === 'plan') renderPlan(false); else if (S.step === 'explore') renderExplore(); }
function baseInfo(b) { const h = baseHotel(b); if (h) return hotelInfo(h, 'Your base'); return { name: b.name, img: b.img, lat: b.lat, lng: b.lng, sub: 'Your base', emoji: '🏠' }; }

// ================= services =================
async function photon(q, n, extra) { const c = cur() || { lat: 0, lng: 0 }; const r = await fetchT(`https://photon.komoot.io/api/?lang=en&q=${encodeURIComponent(q)}&limit=${n || 6}${cur() ? `&lat=${c.lat}&lon=${c.lng}` : ''}${extra || ''}`, 10000); const j = await r.json();
  return (j.features || []).map(f => { const p = f.properties; return { name: p.name || p.street || q, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], sub: [p.city || p.county, p.state, p.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', '), extent: p.extent, type: p.osm_value, country: p.country || '' }; })
    .filter((x, i, a) => !a.slice(0, i).some(y => y.name.toLowerCase() === x.name.toLowerCase() && y.country === x.country && Core.hav(x, y) < 20000)); }   // AT-36: one row per place
// ---- Amova server (Cloudflare): trip sync across devices, account deletion, fast cached map lookups ----
const API = 'https://api.amovatravel.com';
// Anonymous usage counts: an event name only (e.g. "plan"), at most once per kind per visit. No cookies, no IDs, nothing about the trip or the person.
const EV_SENT = new Set(), TEST = /[?&]test=1/.test(location.search);
function track(e) { if (EV_SENT.has(e) || TEST || navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return; EV_SENT.add(e);
  try { navigator.sendBeacon?.(API + '/ev', new Blob([JSON.stringify({ e })], { type: 'text/plain' })); } catch (x) {}
  const r = refCode(); if (r && /^(buy|link|app|open):?/.test(e) && !/^ref/.test(e)) track('ref' + e.split(':')[0] + ':' + r); }
// Creator links: amovatravel.com/?ref=name is remembered on this device and counted with visits, partner clicks, installs and purchases.
function refCode() { try { const m = /[?&]ref=([a-z0-9-]{2,30})(&|$)/i.exec(location.search); if (m) localStorage.setItem('amova_ref', m[1].toLowerCase()); return localStorage.getItem('amova_ref') || ''; } catch (e) { return ''; } }
const SESS_KEY = SKEY + '_sess';
const cloudSess = () => { try { return localStorage.getItem(SESS_KEY) || ''; } catch (e) { return ''; } };
async function apiFetch(path, init, ms) { const sess = cloudSess(); return fetchT(API + path, ms || 15000, { ...(init || {}), headers: { ...(init?.headers || {}), ...(sess ? { Authorization: 'Bearer ' + sess } : {}) } }); }
async function cachedOverpass(q, ms) { const r = await fetchT(API + '/cache/overpass', ms || 20000, { method: 'POST', body: q }); if (!r.ok) throw 0; const j = await r.json(); if (!j.elements) throw 0; return j.elements; }
// What leaves the device: the trip only. Sign-in tokens, the AI key, the Google Places key and the GPS path stay local.
function tripForCloud() { const t = JSON.parse(JSON.stringify(S)); for (const k of ['links', 'mail', 'ai', 'account', 'welcomed', 'locAsked', 'syncedAt', 'syncHash', 'updatedAt', 'step']) delete t[k];
  if (t.settings) t.settings.gkey = ''; if (t.track) { t.track.points = []; delete t.track.near; delete t.track.lastAdj; } return t; }   // live position details change every few seconds in Go; they stay on the device
const hashStr = str => { let h1 = 5381, h2 = 52711; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = (h1 * 33) ^ c; h2 = (h2 * 33) ^ c; } return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + str.length.toString(36); };
const tripHash = () => hashStr(JSON.stringify(tripForCloud()));
const tripEmpty = t => !(t?.cities?.length);
let pushT, pulling = false, pulled = false, lastPush = 0;
async function pushNow() { if (!cloudSess() || pulling || !pulled || (typeof viewOnly !== 'undefined' && viewOnly)) return; const body = tripForCloud(), h = hashStr(JSON.stringify(body)); if (h === S.syncHash || tripEmpty(body)) return;
  const updated = Date.now(); try { const r = await apiFetch(tripPath(), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trip: body, updated }) }); if (r.ok) { S.syncHash = h; S.syncedAt = updated; try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {} } } catch (e) {} }
// at most one trip upload every 2 minutes (the server's free plan allows 1,000 saves a day for everyone); the last change is sent when the page is hidden
function cloudPush() { if (!cloudSess()) return; clearTimeout(pushT); pushT = setTimeout(() => { lastPush = Date.now(); pushNow(); }, Math.max(6000, lastPush + 120000 - Date.now())); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pushT) { clearTimeout(pushT); pushT = null; lastPush = Date.now(); pushNow(); } });
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pushT) { clearTimeout(pushT); pushT = null; pushNow(); } });
function adoptRemote(remote, updated) { const keep = { links: S.links, account: S.account, welcomed: S.welcomed, locAsked: S.locAsked, ai: S.ai, step: S.step }, gk = S.settings?.gkey || '', pts = S.track?.points || [];
  pulling = true; S = { ...blank(), ...cleanTrip(remote), ...keep, updatedAt: updated, syncedAt: updated }; S.settings = { ...DEF, ...S.settings, gkey: gk }; S.track = { points: [], visited: {}, delays: {}, day: 0, ...S.track }; if (!S.track.points.length) S.track.points = pts;
  S.syncHash = tripHash(); try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {} pulling = false; if (typeof go === 'function') go(cities().length ? (S.step || 'who') : 'who'); }
async function cloudPull() {
  if (!cloudSess()) return; let j; try { const r = await apiFetch(tripPath()); if (r.status === 401) { localStorage.removeItem(SESS_KEY); return; } if (!r.ok) return; j = await r.json(); } catch (e) { return; }
  pulled = true; const remote = j?.trip, ru = j?.updated || 0;
  if (!remote || remote.v !== 2 || tripEmpty(remote)) { if (!tripEmpty(S)) cloudPush(); return; }          // nothing useful on the account yet
  const dirty = tripHash() !== S.syncHash, remoteNew = ru > (S.syncedAt || 0);
  if (!remoteNew) { if (dirty) cloudPush(); return; }                                                        // this device already has the account's version
  if (tripEmpty(S) || !dirty) { adoptRemote(remote, ru); if (cities().length) toast('Your trip is here, synced from your account'); return; }
  if (hashStr(JSON.stringify(remote)) === tripHash()) { S.syncHash = tripHash(); S.syncedAt = ru; try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {} return; }   // same trip, nothing to do
  // both changed: take the account's newer version, keep this device's as a backup the user can restore
  const before = JSON.stringify(S); try { localStorage.setItem('roam_v2_backup', before); } catch (e) {}
  adoptRemote(remote, ru); toast('Loaded the newer trip from your other device', () => { const b = JSON.parse(before); b.syncHash = ''; S = b; saveNow(); go(S.step || 'where'); });
}
async function cloudSignIn(prov, token, idt) { track("signin:" + prov);
  if (!token || (prov !== 'google' && prov !== 'microsoft') || (prov === 'microsoft' && !idt)) return;
  try { const r = await fetchT(API + '/auth', 12000, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: prov, token, id_token: idt || undefined }) }); if (!r.ok) return; const j = await r.json(); localStorage.setItem(SESS_KEY, j.session); S.syncHash = ''; S.syncedAt = 0; if (typeof connectGo === 'function' && connectGo()) return; await cloudPull(); } catch (e) {}
}
async function cloudStart() {   // already signed in from before the server existed: connect quietly with a still-valid token
  if (cloudSess()) return cloudPull(); const a = S.account; if (!a || a.provider === 'apple') return;
  const l = links().find(x => x.prov === a.provider && x.email === a.email) || links().find(x => x.prov === a.provider); if (!l) return;
  try { const t = await linkToken(l, false); await cloudSignIn(l.prov, t, l.idt); renderAccount(); } catch (e) {}
}
async function deleteAccount() {
  if (!confirm('Delete your Amova account? Your trip is removed from Amova\'s server and this device. This can\'t be undone.')) return;
  try { if (cloudSess()) { const r = await apiFetch('/me', { method: 'DELETE' }); if (!r.ok && r.status !== 401) throw 0; } } catch (e) { toast('Could not reach Amova. Check your connection and try again.'); return; }
  try { localStorage.removeItem(SESS_KEY); } catch (e) {} signOut(true); S = blank(); saveNow(); go('who'); toast('Account and trip deleted');
}
const freshTrip = () => { const t = { ...blank(), links: S.links, account: S.account, welcomed: S.welcomed, locAsked: S.locAsked, ai: S.ai, settings: { ...DEF, gkey: S.settings?.gkey || '', nav: S.settings?.nav || DEF.nav } }; famSeed(t.settings); return t; };
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function overpass(q) {
  try { return await cachedOverpass(q, 25000); } catch (e) {}
  for (const ep of OVERPASS) { try { const r = await fetchT(ep, 25000, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }); if (r.ok) { const j = await r.json(); if (j.elements) return j.elements; } } catch (e) {} }
  throw new Error('overpass');
}
const OSRM = m => m === 'foot' ? 'https://routing.openstreetmap.de/routed-foot' : 'https://routing.openstreetmap.de/routed-car';
// Road routes: FOSSGIS first; for driving, the OSRM demo server is a second choice. Walking falls back to Amova's own estimates.
async function osrmGet(mode, path, ms) { const urls = [OSRM(mode) + path]; if (mode !== 'foot') urls.push('https://router.project-osrm.org' + path.replace('/v1/foot/', '/v1/driving/'));
  let last; for (const u of urls) { try { const j = await (await fetchT(u, ms)).json(); if (j && j.code === 'Ok') return j; last = j; } catch (e) { last = e; } } if (last instanceof Error) throw last; return last || {}; }

// ================= WHERE =================
const MODES = { train: { e: '🚆', n: 'Train', dep: '09:30', before: 20, after: 10, dur: d => d >= 120 ? 15 + d / 170 * 60 : 25 + d / 105 * 60 },   // AT-29: long hops are mostly high-speed lines flight: { e: '✈️', n: 'Flight', dep: '10:30', before: 120, after: 40, dur: d => 50 + d / 750 * 60 },
  bus: { e: '🚌', n: 'Bus', dep: '09:00', before: 15, after: 10, dur: d => 20 + d / 70 * 60 }, car: { e: '🚗', n: 'Drive', dep: '09:30', before: 0, after: 0, dur: d => d * 1.25 / 85 * 60 } };
const r5 = m => Math.max(15, Math.round(m / 5) * 5);
function legFor(c) { const i = cityIndex(c.id); if (i <= 0) return null; const a = cities()[i - 1], km = Core.hav(a, c) / 1000;
  const L = (S.legs ||= {})[c.id] ||= { mode: km > 700 ? 'flight' : 'train' };
  const M = MODES[L.mode]; if (!L.dep) L.dep = M.dep; if (!L.dur || L._m !== L.mode) { L.dur = r5(M.dur(km)); L._m = L.mode; } return { ...L, from: a, to: c, km, M }; }
// AT-29: the main station of big rail cities, so the plan says "taxi to Roma Termini", not "to Rome"
const MAIN_STATION = { rome: ['Roma Termini', 41.9010, 12.5016], roma: ['Roma Termini', 41.9010, 12.5016], florence: ['Firenze Santa Maria Novella', 43.7764, 11.2480], firenze: ['Firenze Santa Maria Novella', 43.7764, 11.2480],
  venice: ['Venezia Santa Lucia', 45.4410, 12.3210], venezia: ['Venezia Santa Lucia', 45.4410, 12.3210], milan: ['Milano Centrale', 45.4862, 9.2047], milano: ['Milano Centrale', 45.4862, 9.2047], naples: ['Napoli Centrale', 40.8530, 14.2726], napoli: ['Napoli Centrale', 40.8530, 14.2726],
  bologna: ['Bologna Centrale', 44.5058, 11.3430], turin: ['Torino Porta Nuova', 45.0621, 7.6789], london: ['London St Pancras International', 51.5319, -0.1263], amsterdam: ['Amsterdam Centraal', 52.3789, 4.9003],
  barcelona: ['Barcelona Sants', 41.3792, 2.1400], madrid: ['Madrid Puerta de Atocha', 40.4066, -3.6892], prague: ['Praha hlavní nádraží', 50.0831, 14.4353], vienna: ['Wien Hauptbahnhof', 48.1851, 16.3768],
  munich: ['München Hauptbahnhof', 48.1402, 11.5600], berlin: ['Berlin Hauptbahnhof', 52.5251, 13.3694], zurich: ['Zürich HB', 47.3779, 8.5403], brussels: ['Bruxelles-Midi', 50.8357, 4.3360], porto: ['Porto Campanhã', 41.1486, -8.5856], lisbon: ['Lisboa Santa Apolónia', 38.7139, -9.1225], seville: ['Sevilla Santa Justa', 37.3920, -5.9752] };
async function hubList(c, mode) {
  if (mode === 'car') return []; const k = c.id + ':' + mode; S.hubs ||= {}; if (S.hubs[k]) return S.hubs[k];
  const ms = mode === 'train' && MAIN_STATION[String(c.name || '').toLowerCase()]; if (ms) { const x = { name: ms[0], lat: ms[1], lng: ms[2], addr: '' }; S.hubs[k] = [{ ...x, d: Core.hav(c, x), area: 0 }]; save(); return S.hubs[k]; }
  const tag = { train: 'railway:station', bus: 'amenity:bus_station', flight: 'aeroway:aerodrome' }[mode];
  const qs = mode === 'flight' ? ['airport', 'aeroporto', 'aeropuerto', 'aéroport', 'flughafen', 'international', c.name]
    : mode === 'bus' ? ['bus', 'terminal', 'rodoviária', 'autobuses', 'autostazione', 'gare routière', c.name] : ['station', 'estação', 'estación', 'stazione', 'gare', 'bahnhof', 'centraal', c.name];
  const k0 = mode === 'flight' ? 0.6 : 0.15, bb = [c.lng - k0 / Math.cos(c.lat * Math.PI / 180), c.lat - k0, c.lng + k0 / Math.cos(c.lat * Math.PI / 180), c.lat + k0].map(v => v.toFixed(4)).join(',');
  const all = [];   // gentle on the free geocoder: one query at a time, stop once we have enough
  for (const q of (mode === 'flight' ? qs : [c.name, ...qs.slice(0, -1)])) { try { const j = await (await fetchT(`https://photon.komoot.io/api/?lang=en&q=${encodeURIComponent(q)}&osm_tag=${tag}&bbox=${bb}&limit=10`, 10000)).json(); (j.features || []).forEach(f => all.push(f)); } catch (e) {} if (all.length >= (mode === 'flight' ? 4 : 3)) break; await sleep(250); }
  const seen = new Set(), max = mode === 'flight' ? 70000 : 15000;
  let list = all.map(f => { const p = f.properties, x = { name: p.name, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] };
      const ex = p.extent, area = ex ? Math.abs((ex[2] - ex[0]) * (ex[1] - ex[3])) : 0;
      return { ...x, addr: [[p.street, p.housenumber].filter(Boolean).join(' '), [p.postcode, p.city].filter(Boolean).join(' ')].filter(Boolean).join(', '), d: Core.hav(c, x), area }; })
    .filter(x => x.name && x.d < max && !seen.has(x.name) && seen.add(x.name));
  if (mode === 'flight') list = list.filter(x => !/heli|militar|military|aeroclub|aérodrome|aeródromo|airfield|air base|base a|trânsito|urbe/i.test(x.name)).sort((a, b) => b.area - a.area);
  else { const pref = /central|centrale|hbf|hauptbahnhof|termini|santa apol|campanh|atocha|sants|centraal|gare d|intermodal|terminal/i; list.sort((a, b) => (pref.test(b.name) - pref.test(a.name)) || a.d - b.d); }
  S.hubs[k] = list.slice(0, 3); save(); return S.hubs[k];
}
function hubOf(c, mode, which, L) { const list = S.hubs?.[c.id + ':' + mode] || []; return list.find(h => h.name === L?.[which]) || list[0] || null; }

// ================= ARRIVING / LEAVING =================
// Flight number → route (adsbdb, free) → airport on the map → transfer to the hotel on day 1; same for the way home.
const flightCache = {};
async function lookupFlight(no) {
  const k = no.replace(/\s+/g, '').toUpperCase(); if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(k)) return null; if (flightCache[k]) return flightCache[k];
  try { const j = await fetchT('https://api.adsbdb.com/v0/callsign/' + k, 8000).then(r => r.json()), f = j?.response?.flightroute; if (!f) return null;
    const ap = a => ({ code: a.iata_code, name: a.name, city: a.municipality, country: a.country_name, lat: a.latitude, lng: a.longitude });
    return (flightCache[k] = { no: (f.airline?.iata || k.slice(0, 2)) + ' ' + k.replace(/^[A-Z0-9]{2}/, ''), airline: f.airline?.name || '', from: ap(f.origin), to: ap(f.destination) }); } catch (e) { return null; }
}
const END_MODES = { flight: '✈️ Flight', train: '🚆 Train', bus: '🚌 Bus', car: '🚗 Car' };
function endCard(kind) {
  const E = kind === 'in' ? S.inbound : S.outbound, mode = E?.mode || 'flight', ds = tripDates(), dflt = kind === 'in' ? ds[0] : ds.length ? isoDay(new Date(Date.parse(ds[ds.length - 1] + 'T00:00:00Z') + 864e5)) : '';   // you fly home the morning after the last night
  const head = kind === 'in' ? 'Arriving' : 'Going home', tLab = kind === 'in' ? (mode === 'flight' ? 'Lands' : 'Arrives') : (mode === 'flight' ? 'Takes off' : 'Departs');
  const t = kind === 'in' ? E?.arr : E?.dep, hub = E?.hub;
  let sum = '';
  if (E?.no && hub) sum = `<div class="endsum">${mode === 'flight' ? '✈️' : '🚆'} <b>${esc(E.no)}</b>${E.airline ? ' · ' + esc(E.airline) : ''}<br><span>${kind === 'in' ? `${esc(E.fromName || '')} → <b>${esc(hub.name)}</b>` : `<b>${esc(hub.name)}</b> → ${esc(E.toName || '')}`}</span></div>`;
  else if (hub) sum = `<div class="endsum">${mode === 'flight' ? '✈️' : '📍'} <b>${esc(hub.name)}</b>${hub.addr ? `<br><span>${esc(hub.addr)}</span>` : ''}</div>`;
  const tr = transferInfo(kind);
  return `<div class="endhead"><b>${kind === 'in' ? '🛬' : '🛫'} ${head}</b><div class="seg">${Object.entries(END_MODES).map(([k, n]) => `<button class="pill sm ${mode === k && (E || k === 'flight') ? 'on' : ''}" data-endm="${kind}" data-v="${k}">${n}</button>`).join('')}</div></div>
    ${mode === 'car' ? `<small class="endnote">${kind === 'in' ? 'You drive in — your first day starts at the hotel.' : 'You drive home after your last day.'}</small>` : `
    <div class="endrow">${mode === 'flight' ? `<label class="grow">Flight number or airport<input class="input sm" data-endno="${kind}" placeholder="e.g. AC 876 or Rome FCO" value="${esc(E?.no || (hub ? hub.name : ''))}"></label>`
      : `<label class="grow">${mode === 'train' ? 'Station' : 'Bus station'}<input class="input sm" data-endhub="${kind}" placeholder="${mode === 'train' ? 'e.g. Roma Termini' : 'e.g. Tiburtina'}" value="${esc(hub?.name || '')}"></label>`}
      <label>Date<input type="date" class="input sm" data-enddate="${kind}" value="${esc(E?.date || dflt || '')}"></label>
      <label>${tLab}<input type="time" class="input sm" data-endtime="${kind}" value="${t != null ? Core.fmt(t) : ''}"></label></div>
    <div id="endmsg-${kind}">${sum}</div>${tr ? `<div class="endtr">${tr}</div>` : ''}`}`;
}
const xferMin = (a, b) => { const km = Core.hav(a, b) / 1000, d = km * 1.25; if (km > 60) return Math.round(30 + MODES.train.dur(km) + 35); return Math.max(10, Math.round(d < 6 ? 8 + d / 22 * 60 : 12 + d / 50 * 60)); };
function transferInfo(kind) {
  const E = kind === 'in' ? S.inbound : S.outbound, hub = E?.hub; if (!hub || !cities().length) return '';
  const c = kind === 'in' ? cities()[0] : cities()[cities().length - 1], B = baseOf(c.id); const to = B || c, d = Core.hav(hub, to) / 1000;
  const car = xferMin(hub, to), train = d > 8 && (E.mode === 'flight') ? Math.round(25 + d / 55 * 60) : null;
  const opts = [modes().includes('uber') || modes().includes('taxi') ? `🚕 ${modes().includes('uber') ? 'Uber / taxi' : 'Taxi'} ~${car} min` : null, train && (modes().includes('metro') || modes().includes('bus')) ? `🚆 Airport train/bus ~${train} min` : null].filter(Boolean);
  const M = MODES[E.mode] || MODES.flight;
  if (kind === 'in') return `${B ? `To <b>${esc(B.name)}</b>` : `Into ${esc(c.name)}`}: ${opts.join(' · ') || '~' + car + ' min'}${E.arr != null ? ` · at the hotel by ~${Core.fmt(E.arr + M.after + car)}` : ''}`;
  if (d > 60) return `${esc(c.name)} is ${Math.round(d)} km from ${esc(hub.name)} — about ${fmtDur(car)} by train and airport transfer.${E.dep != null && E.dep - M.before - car < 360 ? ` That means leaving before ${Core.fmt(Math.max(0, E.dep - M.before - car))}.` : ''} <button class="mini teal" data-lastnight="1" style="margin-top:6px">Spend the last night near the airport</button>`;
  return `${B ? `From <b>${esc(B.name)}</b>` : `From ${esc(c.name)}`}: ${opts.join(' · ') || '~' + car + ' min'}${E.dep != null ? ` · leave the hotel by <b>${Core.fmt(E.dep - M.before - car)}</b>` : ''}`;
}
function renderEnds() { const a = $('#arriveBox'), b = $('#leaveBox'); if (!a) return; a.innerHTML = endCard('in'); b.innerHTML = cities().length ? endCard('out') : ''; b.style.display = cities().length ? '' : 'none'; }
function setEnd(kind, patch) { const k = kind === 'in' ? 'inbound' : 'outbound'; S[k] = { mode: 'flight', ...(S[k] || {}), ...patch }; S.plans = null; S.planHash = null; save(); }
async function endFlight(kind, no) {
  const msg = $('#endmsg-' + kind); if (!no.trim()) { setEnd(kind, { no: '', hub: null }); renderEnds(); return; }
  if (!/^\s*[A-Z0-9]{2}\s?\d{1,4}[A-Z]?\s*$/i.test(no) || /^\s*[A-Z]{3}\s*$/i.test(no)) return endAirport(kind, no.trim());
  msg.innerHTML = '<div class="endsum"><span class="spin"></span> Finding your flight…</div>';
  const f = await lookupFlight(no);
  if (!f) { msg.innerHTML = `<div class="endsum warnc">Couldn't find ${esc(no)}. Check the number (like AC 876) — or pick the ${kind === 'in' ? 'arrival' : 'departure'} airport in the next step.</div>`; setEnd(kind, { no: no.toUpperCase() }); return; }
  const ap = kind === 'in' ? f.to : f.from, other = kind === 'in' ? f.from : f.to;
  setEnd(kind, { mode: 'flight', no: f.no, airline: f.airline, hub: { name: ap.name.replace(/ International Airport$/, ' Airport'), code: ap.code, lat: ap.lat, lng: ap.lng, addr: [ap.city, ap.country].filter(Boolean).join(', ') }, [kind === 'in' ? 'fromName' : 'toName']: other.city || other.name });
  // first arrival with no cities yet → start the trip in the airport's city
  if (kind === 'in' && !cities().length) { const near = ap.city ? (await photon(ap.city, 3, `&lat=${ap.lat}&lon=${ap.lng}&layer=city`).catch(() => [])).find(x => Core.hav(x, ap) < 60000) : null;
    const c = near ? (cities().push ? (S.cities.push({ id: 'c' + uid(), name: near.name, sub: near.sub || '', lat: near.lat, lng: near.lng, extent: near.extent || null, nights: 2 }), S.cities[S.cities.length - 1]) : null) : await ensureCity({ lat: ap.lat, lng: ap.lng }, ap.city); if (!S.cur) S.cur = c.id; toast(`Trip starts in ${c.name}`); }
  if (kind === 'in' && S.inbound.date) S.settings.startDate = S.inbound.date;
  save(); renderWhere(); if (typeof renderFoot === 'function') renderFoot(); else go('where'); flyToHub(S[kind === 'in' ? 'inbound' : 'outbound'].hub);
}
// Pick-list for typed fields: [data-combo="airport"] searches airports.json, [data-combo="country"] the world's countries.
// Choosing an option fills the field and marks it with a check, so the traveller sees Amova understood it.
const COUNTRIES = (() => { try { const dn = new Intl.DisplayNames(['en'], { type: 'region' }), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', out = [], skip = /^(EU|EZ|UN|QO|ZZ|AA|Q[M-Z]|X[A-JL-Z]|UK|AC|CP|CQ|DG|EA|IC|TA|AN|BU|CS|DD|FX|NT|SU|TP|YU|ZR|YD|DY|HV|NH|RH|VD)$/;
  for (const a of A) for (const b of A) { const c = a + b; if (skip.test(c)) continue; let n; try { n = dn.of(c); } catch (e) { continue; } if (n && n !== c) out.push([c, n]); }
  return out.sort((x, y) => x[1].localeCompare(y[1])); } catch (e) { return []; } })();
const cbNorm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
async function cbSource(kind, q) { const n = cbNorm(q);
  if (kind === 'country') { const flag = c => String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0)));
    return COUNTRIES.filter(([c, nm]) => !n || cbNorm(nm).startsWith(n) || cbNorm(nm).split(/[\s(]+/).some(w => w.startsWith(n)) || c.toLowerCase() === n).slice(0, 40).map(([c, nm]) => ({ v: nm, b: flag(c), t: nm, s: '' })); }
  if (kind === 'airline') { const parts = q.split(','), last = cbNorm(parts[parts.length - 1]), have = parts.slice(0, -1).map(x => cbNorm(x));
    return AIRLINES.filter(([c, nm]) => !have.includes(cbNorm(nm)) && (!last || cbNorm(nm).startsWith(last) || cbNorm(nm).split(/\s+/).some(w => w.startsWith(last)) || c.toLowerCase() === last)).slice(0, 40)
      .map(([c, nm, al]) => ({ v: [...parts.slice(0, -1).map(x => x.trim()).filter(Boolean), nm].join(', ') + ', ', b: c, t: nm, s: al || '', multi: 1 })); }
  if (kind === 'address') { if (q.trim().length < 4) return []; await new Promise(r => setTimeout(r, 280)); if (cbInp && cbInp.value !== q) return [];
    try { const r = await fetchT('https://photon.komoot.io/api/?limit=6&q=' + encodeURIComponent(q.trim()) + (['de', 'fr'].includes(LANG) ? '&lang=' + LANG : '&lang=en'), 8000); if (!r.ok) return [];
      const seen = new Set(); return ((await r.json()).features || []).map(f => { const p = f.properties || {}, street = [p.housenumber, p.street].filter(Boolean).join(' ') || (p.type !== 'city' ? p.name : ''), town = p.city || p.town || p.village || p.county || (p.type === 'city' ? p.name : ''),
        line = [street, town, [p.state, p.postcode].filter(Boolean).join(' '), p.country].filter(Boolean).join(', '); const sub = [town, [p.state, p.postcode].filter(Boolean).join(' '), p.country].filter(Boolean).filter(x => x !== (street || town)).join(', '), key = (street || town || p.name) + '|' + sub;
        return line && !seen.has(key) && seen.add(key) ? { v: line, b: '📍', t: street || town || p.name, s: sub, country: p.country || '' } : null; }).filter(Boolean); } catch (e) { return []; } }
  if (n.length < 2) return [];
  if (!AP_LIST) try { AP_LIST = await (await fetchT('airports.json', 15000)).json(); } catch (e) { return []; }
  const up = q.trim().toUpperCase(), sc = [];
  for (const r of AP_LIST) { let v = 0; if (r[0] === up) v = 100; const tw = cbNorm(r[2]), nm = cbNorm(r[1]);
    if (tw.startsWith(n)) v = Math.max(v, 60); else if (nm.startsWith(n)) v = Math.max(v, 50); else if (n.length > 2 && (tw.includes(n) || nm.includes(n) || cbNorm(r[7]).includes(n))) v = Math.max(v, 30);
    if (v) sc.push([v + r[6] * 8, r]); }
  return sc.sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, r]) => { const town = r[2].replace(/\s*\(.*\)\s*$/, ''); return { v: `${town} (${r[0]})`, b: r[0], t: r[1], s: [town, r[3]].filter(Boolean).join(', ') }; }); }
// every <select> opens Amova's own themed list instead of the browser's grey one; the real <select> stays (keyboard, screen readers, forms)
let slBox = null, slSel = null, slHi = -1, slMap = [];
function slPlace() { if (!slBox || !slSel) return; const r = slSel.getBoundingClientRect(), w = Math.max(r.width, 180), below = innerHeight - r.bottom > 240 || r.top < 240;
  Object.assign(slBox.style, { left: Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px', width: w + 'px', top: below ? r.bottom + 6 + 'px' : '', bottom: below ? '' : innerHeight - r.top + 6 + 'px', maxHeight: Math.max(160, Math.min(320, (below ? innerHeight - r.bottom : r.top) - 20)) + 'px' }); }
function slDraw() { let h = '', gl = null; slMap = [];
  [...slSel.options].forEach((o, i) => { const g = o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : null; if (g && g !== gl) { h += `<div class="slg">${esc(g)}</div>`; } gl = g; if (o.hidden) return;
    slMap.push(i); h += `<button type="button" role="option" aria-selected="${i === slSel.selectedIndex}" data-sli="${i}" class="${i === slSel.selectedIndex ? 'sel' : ''}${i === slHi ? ' hi' : ''}"${o.disabled ? ' disabled' : ''}><span>${esc(o.textContent)}</span></button>`; });
  slBox.innerHTML = h; }
function slOpen(sel) { if (!slBox) { slBox = document.createElement('div'); slBox.className = 'cbx slx'; slBox.setAttribute('role', 'listbox'); document.body.appendChild(slBox);
    slBox.addEventListener('mousedown', e => e.preventDefault()); slBox.addEventListener('click', e => { const b = e.target.closest('[data-sli]'); if (b && !b.disabled) slPick(+b.dataset.sli); }); }
  cbClose?.(); slSel = sel; slHi = sel.selectedIndex; slDraw(); slBox.classList.add('on'); slPlace(); slBox.querySelector('.sel,.hi')?.scrollIntoView({ block: 'nearest' }); }
function slClose() { slBox?.classList.remove('on'); slSel = null; }
function slPick(i) { const s = slSel; if (!s) return; slClose(); if (s.selectedIndex !== i) { s.selectedIndex = i; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); } s.focus({ preventScroll: true }); }
const slOk = s => s && s.tagName === 'SELECT' && !s.multiple && !s.disabled && !s.hasAttribute('data-native') && (s.size || 1) <= 1;
let slTouch = 0;
document.addEventListener('touchend', e => { const s = e.target.closest?.('select'); if (!slOk(s)) return; e.preventDefault(); slTouch = Date.now(); s.focus({ preventScroll: true }); slSel === s ? slClose() : slOpen(s); }, { passive: false });
document.addEventListener('mousedown', e => { const s = e.target.closest?.('select');
  if (slOk(s) && e.button === 0) { e.preventDefault(); if (Date.now() - slTouch < 700) return; s.focus({ preventScroll: true }); slSel === s ? slClose() : slOpen(s); return; }
  if (slSel && !e.target.closest?.('.slx')) slClose(); }, true);
document.addEventListener('keydown', e => { const s = e.target; if (!slOk(s)) return;
  if (slSel !== s) { if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown') || e.key === 'F4') { e.preventDefault(); slOpen(s); } return; }
  const mv = d => { let k = slMap.indexOf(slHi); do { k = Math.max(0, Math.min(slMap.length - 1, k + d)); } while (s.options[slMap[k]]?.disabled && k > 0 && k < slMap.length - 1); slHi = slMap[k]; slDraw(); slBox.querySelector('.hi')?.scrollIntoView({ block: 'nearest' }); };
  if (e.key === 'ArrowDown') { e.preventDefault(); mv(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); mv(-1); } else if (e.key === 'Home') { e.preventDefault(); slHi = slMap[0]; slDraw(); } else if (e.key === 'End') { e.preventDefault(); slHi = slMap[slMap.length - 1]; slDraw(); }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (slHi >= 0 && !s.options[slHi].disabled) slPick(slHi); } else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); slClose(); }
  else if (e.key.length === 1) { const q = e.key.toLowerCase(), k = slMap.findIndex((i, n) => n > slMap.indexOf(slHi) && s.options[i].textContent.trim().toLowerCase().startsWith(q)), j = k >= 0 ? k : slMap.findIndex(i => s.options[i].textContent.trim().toLowerCase().startsWith(q)); if (j >= 0) { slHi = slMap[j]; slDraw(); slBox.querySelector('.hi')?.scrollIntoView({ block: 'nearest' }); } } }, true);
addEventListener('resize', slClose); document.addEventListener('scroll', e => { if (slSel && !e.target.closest?.('.slx')) slPlace(); }, true);
const AIRLINES = [["AC","Air Canada","Star Alliance"],["WS","WestJet",""],["PD","Porter Airlines",""],["TS","Air Transat",""],["F8","Flair Airlines",""],["AA","American Airlines","oneworld"],["DL","Delta Air Lines","SkyTeam"],["UA","United Airlines","Star Alliance"],["AS","Alaska Airlines","oneworld"],["B6","JetBlue",""],["WN","Southwest Airlines",""],["NK","Spirit Airlines",""],["F9","Frontier Airlines",""],["HA","Hawaiian Airlines",""],["AM","Aeroméxico","SkyTeam"],["Y4","Volaris",""],["CM","Copa Airlines","Star Alliance"],["AV","Avianca","Star Alliance"],["LA","LATAM Airlines",""],["AR","Aerolíneas Argentinas","SkyTeam"],["G3","GOL",""],["AD","Azul",""],["BA","British Airways","oneworld"],["VS","Virgin Atlantic","SkyTeam"],["EI","Aer Lingus",""],["AF","Air France","SkyTeam"],["KL","KLM","SkyTeam"],["LH","Lufthansa","Star Alliance"],["LX","SWISS","Star Alliance"],["OS","Austrian Airlines","Star Alliance"],["SN","Brussels Airlines","Star Alliance"],["IB","Iberia","oneworld"],["VY","Vueling",""],["UX","Air Europa","SkyTeam"],["TP","TAP Air Portugal","Star Alliance"],["AZ","ITA Airways","SkyTeam"],["SK","SAS","SkyTeam"],["AY","Finnair","oneworld"],["LO","LOT Polish Airlines","Star Alliance"],["OK","Czech Airlines",""],["A3","Aegean Airlines","Star Alliance"],["TK","Turkish Airlines","Star Alliance"],["PC","Pegasus Airlines",""],["FR","Ryanair",""],["U2","easyJet",""],["W6","Wizz Air",""],["DY","Norwegian",""],["EW","Eurowings",""],["DE","Condor",""],["LG","Luxair",""],["JU","Air Serbia",""],["RO","TAROM",""],["EK","Emirates",""],["EY","Etihad Airways",""],["QR","Qatar Airways","oneworld"],["GF","Gulf Air",""],["WY","Oman Air","oneworld"],["SV","Saudia","SkyTeam"],["RJ","Royal Jordanian","oneworld"],["MS","EgyptAir","Star Alliance"],["FZ","flydubai",""],["G9","Air Arabia",""],["ME","Middle East Airlines","SkyTeam"],["IR","Iran Air",""],["W5","Mahan Air",""],["ET","Ethiopian Airlines","Star Alliance"],["KQ","Kenya Airways","SkyTeam"],["SA","South African Airways","Star Alliance"],["AT","Royal Air Maroc","oneworld"],["AI","Air India","Star Alliance"],["6E","IndiGo",""],["UL","SriLankan Airlines","oneworld"],["SQ","Singapore Airlines","Star Alliance"],["TR","Scoot",""],["CX","Cathay Pacific","oneworld"],["JL","Japan Airlines","oneworld"],["NH","ANA","Star Alliance"],["KE","Korean Air","SkyTeam"],["OZ","Asiana Airlines","Star Alliance"],["CI","China Airlines","SkyTeam"],["BR","EVA Air","Star Alliance"],["CA","Air China","Star Alliance"],["MU","China Eastern","SkyTeam"],["CZ","China Southern",""],["HU","Hainan Airlines",""],["TG","Thai Airways","Star Alliance"],["VN","Vietnam Airlines","SkyTeam"],["MH","Malaysia Airlines","oneworld"],["GA","Garuda Indonesia","SkyTeam"],["PR","Philippine Airlines",""],["5J","Cebu Pacific",""],["AK","AirAsia",""],["QF","Qantas","oneworld"],["VA","Virgin Australia",""],["JQ","Jetstar",""],["NZ","Air New Zealand","Star Alliance"],["FJ","Fiji Airways",""],["PK","Pakistan International Airlines",""],["BG","Biman Bangladesh Airlines",""]];
let cbBox, cbInp, cbOpts = [], cbHi = -1, cbSeq = 0;
function cbPlace() { if (!cbBox || !cbInp) return; const r = cbInp.getBoundingClientRect(), below = innerHeight - r.bottom > 220;
  Object.assign(cbBox.style, { left: r.left + 'px', width: r.width + 'px', top: below ? r.bottom + 6 + 'px' : '', bottom: below ? '' : innerHeight - r.top + 6 + 'px' }); }
function cbDraw() { cbBox.innerHTML = cbOpts.length ? cbOpts.map((o, i) => `<button type="button" data-cbi="${i}" class="${i === cbHi ? 'hi' : ''}"><b>${esc(o.b)}</b><span>${esc(o.t)}</span>${o.s ? `<small>${esc(o.s)}</small>` : ''}</button>`).join('')
    : `<div class="cbe">${cbInp.dataset.combo === 'airline' ? 'Not in the list. What you typed is kept' : cbInp.dataset.combo === 'address' ? (cbInp.value.trim().length < 4 ? 'Type the street and city' : 'No suggestion. What you typed is kept') : cbInp.dataset.combo === 'airport' && cbNorm(cbInp.value).length < 2 ? 'Type a city, airport or code' : 'No match. Check the spelling'}</div>`;
  cbBox.classList.add('on'); cbPlace(); }
async function cbOpen(inp) { if (!cbBox) { cbBox = document.createElement('div'); cbBox.className = 'cbx'; cbBox.setAttribute('role', 'listbox'); document.body.appendChild(cbBox);
    cbBox.addEventListener('mousedown', e => e.preventDefault()); cbBox.addEventListener('click', e => { const b = e.target.closest('[data-cbi]'); if (b) cbPick(+b.dataset.cbi); }); }
  cbInp = inp; const seq = ++cbSeq, list = await cbSource(inp.dataset.combo, inp.value); if (seq !== cbSeq || cbInp !== inp) return; cbOpts = list; cbHi = list.length ? 0 : -1; cbDraw(); }
function cbClose() { cbBox?.classList.remove('on'); cbInp = null; }
function cbPick(i) { const o = cbOpts[i], inp = cbInp; if (!o || !inp) return;
  if (o.multi) { inp.value = o.v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); cbOpen(inp); return; }
  inp.value = o.v; inp.classList.add('cbok'); inp.dataset.cbv = o.v;
  if (o.country) { const f = inp.closest('form, .in, .sheet, div')?.parentElement?.querySelector('input[data-combo="country"]') || document.querySelector('#bizSheet input[data-combo="country"]'); if (f && !f.value) { f.value = o.country; f.classList.add('cbok'); f.dataset.cbv = o.country; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); } }
  inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); cbClose(); }
document.addEventListener('focusin', e => { const i = e.target.closest?.('input[data-combo], textarea[data-combo]'); if (i) { if (i.value && !i.dataset.cbv) { i.dataset.cbv = i.value; i.classList.add('cbok'); } cbOpen(i); } });
document.addEventListener('input', e => { const i = e.target.closest?.('input[data-combo], textarea[data-combo]'); if (!i || i.dataset.cbv === i.value) return; i.classList.remove('cbok'); delete i.dataset.cbv; cbOpen(i); });
document.addEventListener('keydown', e => { if (!cbInp || e.target !== cbInp || !cbBox?.classList.contains('on')) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!cbOpts.length) return; cbHi = (cbHi + (e.key === 'ArrowDown' ? 1 : -1) + cbOpts.length) % cbOpts.length; cbDraw(); cbBox.querySelector('.hi')?.scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter' && cbHi >= 0) { e.preventDefault(); cbPick(cbHi); } else if (e.key === 'Escape') cbClose(); });
document.addEventListener('focusout', e => { if (e.target === cbInp) setTimeout(() => { if (document.activeElement !== cbInp) cbClose(); }, 120); });
addEventListener('resize', cbPlace); addEventListener('scroll', cbPlace, true);
let AP_LIST, AP_TOWNS;   // [iata, name, town, country, lat, lng, size 1–3, keywords] — airports with scheduled flights (OurAirports, public domain)
async function findAirport(q) {
  const norm = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), town = r => r[2].replace(/\s*\(.*\)\s*$/, '');
  if (!AP_LIST) try { AP_LIST = await (await fetchT('airports.json', 15000)).json(); AP_TOWNS = new Set(AP_LIST.map(r => norm(town(r)))); } catch (e) { return null; }
  const words = norm(q).replace(/\b(international|airport|aeroporto|aeropuerto|aeroport|flughafen|intl)\b/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 2);
  const code = q.match(/\b[A-Za-z]{3}\b/g)?.map(x => x.toUpperCase()).find(x => AP_LIST.some(r => r[0] === x)); let best = null, bs = 0;
  for (const r of AP_LIST) { let sc = 0; if (code && r[0] === code) sc += words.length > 1 ? 50 : 100; const nm = norm(r[1]), tw = norm(town(r)), hay = nm + ' ' + tw + ' ' + norm(r[7]);
    for (const w of words) if (hay.includes(w)) sc += 10 + (tw.split(/[^a-z]+/).includes(w) ? 6 : nm.startsWith(w) ? 5 : 0); if (!sc) continue; sc += r[6] * 2; if (sc > bs) { bs = sc; best = r; } }
  if (!best || bs < 12) return null;
  const first = best[1].split(/[–\- ]/)[0], nf = norm(first), city = norm(best[1]).includes(norm(town(best))) ? town(best) : AP_LIST.some(r => r !== best && norm(r[1]).startsWith(nf + ' ') && Math.abs(r[4] - best[4]) + Math.abs(r[5] - best[5]) < 1.2) || /\([A-Z]{2}\)\s*$/.test(best[2]) ? first : town(best);
  return { code: best[0], name: best[1], city, lat: best[4], lng: best[5], sub: [city, best[3]].filter(Boolean).join(', ') };
}
async function endAirport(kind, q) {   // the traveller typed an airport (name, city or code) instead of a flight number
  const msg = $('#endmsg-' + kind); msg.innerHTML = '<div class="endsum"><span class="spin"></span> Finding the airport…</div>';
  let a = await findAirport(q), city = a?.city;
  if (!a) { const qq = /airport|aeroporto|aeropuerto|aéroport|flughafen/i.test(q) ? q : q + ' airport'; const r = await photon(qq, 5, '&osm_tag=aeroway:aerodrome').catch(() => []); if (r[0]) { a = { ...r[0], code: '' }; city = (r[0].sub || '').split(',')[0]; } }
  if (!a) { msg.innerHTML = `<div class="endsum warnc">Couldn't find that airport. Try its city and code, like "Rome FCO", or the flight number.</div>`; return; }
  const name = a.name.replace(/ International Airport$/, ' Airport').replace(/ International$/, '');
  setEnd(kind, { mode: 'flight', no: '', airline: '', hub: { name, code: a.code || '', lat: a.lat, lng: a.lng, addr: a.sub || '' } });
  if (kind === 'in' && !cities().length) { const near = city ? (await photon(city, 3, `&lat=${a.lat}&lon=${a.lng}&layer=city`).catch(() => [])).find(x => Core.hav(x, a) < 60000) : null;
    const c = near ? (S.cities.push({ id: 'c' + uid(), name: near.name, sub: near.sub || '', lat: near.lat, lng: near.lng, extent: near.extent || null, nights: 2 }), S.cities[S.cities.length - 1]) : await ensureCity({ lat: a.lat, lng: a.lng }, city); if (!S.cur) S.cur = c.id; toast(`Trip starts in ${c.name}`); }
  if (kind === 'in' && S.inbound.date) S.settings.startDate = S.inbound.date;
  save(); renderWhere(); if (typeof renderFoot === 'function') renderFoot(); flyToHub(S[kind === 'in' ? 'inbound' : 'outbound'].hub);
}
function flyToHub(h) { if (!map || !h) return; clearMk('end'); addMk('end', h.lat, h.lng, '✈️', 'pin hub'); map.flyTo({ center: [h.lng, h.lat], zoom: 9.5, duration: 900 }); }
async function endStation(kind, q) { const E = kind === 'in' ? S.inbound : S.outbound, mode = E?.mode || 'train', c = kind === 'in' ? cities()[0] : cities()[cities().length - 1];
  const r = await photon(q, 1, `&osm_tag=${mode === 'bus' ? 'amenity:bus_station' : 'railway:station'}${c ? `&lat=${c.lat}&lon=${c.lng}` : ''}`).catch(() => []);
  if (!r[0]) { $('#endmsg-' + kind).innerHTML = `<div class="endsum warnc">Couldn't find that station.</div>`; return; }
  setEnd(kind, { hub: { name: r[0].name, lat: r[0].lat, lng: r[0].lng, addr: r[0].sub } }); if (kind === 'in' && !cities().length) await ensureCity(r[0], r[0].sub?.split(',')[0]); save(); renderWhere(); flyToHub(r[0]); }
document.addEventListener('click', e => { const b = e.target.closest('[data-endm]'); if (!b) return; const kind = b.dataset.endm; setEnd(kind, { mode: b.dataset.v, ...(b.dataset.v !== (kind === 'in' ? S.inbound : S.outbound)?.mode ? { no: '', hub: null } : {}) }); renderEnds(); });
document.addEventListener('change', e => { const t = e.target;
  if (t.dataset.endno) endFlight(t.dataset.endno, t.value);
  else if (t.dataset.endhub) endStation(t.dataset.endhub, t.value);
  else if (t.dataset.enddate) { const kind = t.dataset.enddate; setEnd(kind, { date: t.value });
    if (kind === 'in' && t.value) S.settings.startDate = t.value;
    if (kind === 'out' && t.value && cities().length) { const tot = Math.max(1, dayDiff(S.settings.startDate, t.value)), others = cities().slice(0, -1).reduce((x, c) => x + nightsOf(c), 0), last = cities()[cities().length - 1]; last.nights = Math.max(1, tot - others); }
    save(); renderWhere(); }
  else if (t.dataset.endtime) { const kind = t.dataset.endtime; setEnd(kind, kind === 'in' ? { arr: Core.toMin(t.value) } : { dep: Core.toMin(t.value) }); renderEnds(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.endno) e.target.blur(); });

// last night near the departure airport when the last city is too far away
async function lastNightNearHub() {
  const O = S.outbound; if (!O?.hub) return; const near = (await photon(O.hub.addr?.split(',')[0] || O.hub.name, 3, `&lat=${O.hub.lat}&lon=${O.hub.lng}&layer=city`).catch(() => [])).find(x => Core.hav(x, O.hub) < 60000);
  const last = cities()[cities().length - 1]; let c = cities().find(x => Core.hav(x, O.hub) < 60000 && x !== last);
  if (last && nightsOf(last) > 1) last.nights = nightsOf(last) - 1;
  const nc = { id: 'c' + uid(), name: near?.name || (O.hub.addr || 'Airport').split(',')[0], sub: near?.sub || '', lat: near?.lat ?? O.hub.lat, lng: near?.lng ?? O.hub.lng, nights: 1 };
  S.cities.push(nc); S.legs[nc.id] = { mode: 'train', dep: '10:00' }; S.plans = null; S.planHash = null; save(); toast(`Last night in ${nc.name} added — pick a hotel there`); S.cur = nc.id; go('stay');
}
document.addEventListener('click', e => { if (e.target.closest('[data-lastnight]')) lastNightNearHub(); });
// Home (Dec 2026 redesign): on an empty trip the search sits right under the heading, like Airbnb; once cities exist it goes back under the list
function placeDest() { const f = $('#destField'), h = $('#v-where h1'), l = $('#cityList'); if (!f || !h || !l) return;
  if (!cities().length) { if (h.nextElementSibling !== f) h.after(f); } else if (l.nextElementSibling !== f) l.after(f); }
// painted city scenes (Dec 2026, same style as the interview): the trip's first city that has one, else a painted old-town view
const CITY_ART = [['rome', /\b(rome|roma)\b/i], ['paris', /\bparis\b/i], ['london', /\blondon\b/i], ['tokyo', /\b(tokyo|tōkyō|東京)\b/i], ['new-york', /\b(new york|nyc|manhattan|brooklyn)\b/i], ['barcelona', /\bbarcelona\b/i], ['lisbon', /\b(lisbon|lisboa)\b/i], ['istanbul', /\b(istanbul|İstanbul)\b/i], ['amsterdam', /\bamsterdam\b/i], ['prague', /\b(prague|praha|prag)\b/i], ['venice', /\b(venice|venezia)\b/i], ['florence', /\b(florence|firenze)\b/i], ['vancouver', /\bvancouver\b/i], ['toronto', /\btoronto\b/i], ['montreal', /\b(montreal|montréal)\b/i], ['san-francisco', /\bsan francisco\b/i], ['los-angeles', /\b(los angeles|santa monica|hollywood)\b/i], ['chicago', /\bchicago\b/i], ['madrid', /\bmadrid\b/i], ['vienna', /\b(vienna|wien)\b/i], ['berlin', /\bberlin\b/i], ['budapest', /\bbudapest\b/i], ['athens', /\b(athens|athína)\b/i], ['kyoto', /\b(kyoto|kyōto|京都)\b/i]];
const cityArt = (name, small) => { const s = String(name || ''); let best = null, at = 1e9; for (const [k, re] of CITY_ART) { const m = re.exec(s); if (m && m.index < at) { at = m.index; best = k; } }
  return (window.AMOVA_EMBED ? 'https://amovatravel.com/' : '') + 'assets/city/' + (best || 'generic') + (small ? '-s' : '') + '.webp'; };
function renderTripCards() { const el = $('#tripCards'); if (!el) return; let L = []; try { if (!cities().length) L = TLIB.filter(x => x.id !== S.tripId).slice(0, 8); } catch (e) {}   // TLIB is declared later in the file
  if (!L.length) { el.innerHTML = ''; return; }
  const day = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  el.innerHTML = `<div class="tchead"><h2>${t('Your trips')}</h2></div><div class="tcards">${L.map((x, i) => `<button class="tcard" data-topen="${esc(x.id)}"><span class="tcimg" aria-hidden="true"><img src="${cityArt(x.name || '', true)}" alt="" loading="lazy" decoding="async"></span><b>${esc(x.name || t('Trip'))}</b><small>${x.start ? `${day(x.start)} – ${day(x.end)}` : `${x.nights || 0} ${t('nights')}`}</small></button>`).join('')}</div>`; }
function renderWhere() {
  renderEnds(); $('#glance').innerHTML = bpGlance(); if (cities().length) setTimeout(() => { $('#resume').innerHTML = ''; }, 0); $('#v-where h1').style.display = cities().length ? 'none' : ''; placeDest(); renderTripCards();
  $('#d1').value = S.settings.startDate; const ds = tripDates();
  $('#d2').textContent = ds.length ? new Date(Date.parse(ds[ds.length - 1] + 'T12:00:00Z') + 864e5).toLocaleDateString(LOC, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) + ` · ${ds.length} night${ds.length > 1 ? 's' : ''}` : '—';   // the day you leave, as on the trip pass and the trip bar
  $('#dest').value = ''; $('#dest').placeholder = cities().length ? 'Add another city' : 'Where are you going?';
  try { $('#voiceOpen')?.classList.toggle('needpro', aiLocked()); } catch (e) {}   // AT-08: Pro features say so before the tap
  if ($('#samples')) $('#samples').hidden = !!cities().length;
  $$('#pace .pill').forEach(b => b.classList.toggle('on', b.dataset.v === S.settings.pace));
  $$('#mode .pill').forEach(b => b.classList.toggle('on', modes().includes(b.dataset.v))); renderCar();
  $('#resume').innerHTML = cities().length && stops().length ? `<div class="resume" data-go="plan"><div style="width:44px;height:44px;border-radius:14px;background:var(--coral2);display:flex;align-items:center;justify-content:center;font-size:22px">🧳</div><div><b>${cities().map(c => esc(c.name)).join(' → ')}</b><small>${stops().length} places picked — continue</small></div></div>` : '';
  let h = '';
  cities().forEach((c, i) => {
    const L = legFor(c);
    if (L) { const ha = hubOf(L.from, L.mode, 'fromHub', S.legs[c.id]), hb = hubOf(c, L.mode, 'toHub', S.legs[c.id]);
      h += `<div class="legcard"><div class="seg">${Object.entries(MODES).map(([k, m]) => `<button class="pill sm ${L.mode === k ? 'on' : ''}" data-lm="${c.id}" data-v="${k}">${m.n}</button>`).join('')}</div>
        <div class="legrow"><label>Departs <input type="time" data-ld="${c.id}" value="${L.dep}"></label><label>Takes <input type="number" step="15" min="15" data-lt="${c.id}" value="${L.dur}"> min</label><a class="mini" target="_blank" rel="noopener" href="${ticketUrl(L)}">Find tickets ↗</a></div>
        ${L.mode === 'car' ? '' : `<div class="hubs">${hubChips(L.from, L.mode, 'fromHub', c.id, ha)}<span class="arrow">→</span>${hubChips(c, L.mode, 'toHub', c.id, hb)}</div>`}</div>`; }
    h += `<div class="citycard"><span class="cnum" style="background:${DAYCOL[i % 14]}">${i + 1}</span><div class="mid"><b>${esc(c.name)}</b><small>${esc(c.sub || '')}</small></div>
      <div class="stepper"><button data-cn="${c.id}" data-by="-1">−</button><span>${nightsOf(c)} night${nightsOf(c) > 1 ? 's' : ''}</span><button data-cn="${c.id}" data-by="1">+</button></div><button class="x" data-crm="${c.id}">×</button></div>`;
  });
  $('#cityList').innerHTML = h;
  cities().forEach(c => { const L = legFor(c); if (L && L.mode !== 'car' && (!S.hubs?.[L.from.id + ':' + L.mode] || !S.hubs?.[c.id + ':' + L.mode])) Promise.all([hubList(L.from, L.mode), hubList(c, L.mode)]).then(() => { if (S.step === 'where') { renderWhere(); drawWhere(false); } }); });
}
function hubChips(c, mode, which, legId, sel) { const list = S.hubs?.[c.id + ':' + mode]; if (!list) return '<span class="hub">finding…</span>'; if (!list.length) return `<span class="hub">${esc(c.name)}</span>`;
  return `<span class="hubwrap">${list.map(h => `<button class="hub ${sel && sel.name === h.name ? 'on' : ''}" data-hub="${legId}" data-w="${which}" data-n="${esc(h.name)}" title="${esc(h.addr)}">${esc(h.name.replace(/^(Lisboa|Porto|Roma|Madrid|Milano|Paris)\s*[-–]\s*/, ''))}</button>`).join('')}</span>`; }
// ---- partner programs: Amova earns a commission when a traveller books through these links ----
// IDs are public partner codes (not secrets). The owner pastes them in the owner dashboard (admin.html → Partner codes); the app loads them from
// the server's /partners at start, so a newly approved program earns from the next app open, with no rebuild. Empty = plain link, no commission.
const AFF_DEFAULT = {
  booking:  { aid: '', awinmid: '', awinaffid: '' },   // Booking.com: direct Affiliate Partner Programme (aid) or via Awin; ~4% on stays
  expedia:  { camref: '', creativeref: '', params: '' },   // Expedia: Expedia Group Affiliate Program link builder (camref + creativeref; params = older tracking-part format)
  hotels:   { camref: '', creativeref: '' },        // Hotels.com: same program, its own camref + creativeref from the link builder
  trip:     { allianceid: '', sid: '' },            // Trip.com direct affiliate programme (hotels, flights, cars); Travelpayouts below is the other way in
  dcars:    { aid: '' },                            // Discover Cars: 70% of its rental profit, 365-day cookie
  viator:   { pid: '', mcid: '42383' },             // Viator: 8% on tours and tickets, 30 days
  gyg:      { pid: '' },                            // GetYourGuide: ~8% on tours and tickets
  kiwi:     { awinmid: '19859', awinaffid: '3174242' },   // Kiwi.com flights via Awin (Kiwi CA approved 17 Dec 2026; ~3% per booking, 30-day cookie)
  tp:       { marker: '815320', kiwi: '', trip: '', klook: '4110', tiqets: '2074' },   // Travelpayouts (marker 815320): Klook and Tiqets approved 13 Dec 2026; Kiwi.com gives ready-made links only; Trip.com declined
  uber:     { client_id: '' },                      // Uber affiliate: a bounty for each new rider's first trip (apply after launch)
};
let AFF = JSON.parse(JSON.stringify(AFF_DEFAULT));
function setPartners(p) { const a = JSON.parse(JSON.stringify(AFF_DEFAULT)); if (p && typeof p === 'object') for (const k in a) for (const f in a[k]) { const v = p[k]?.[f]; if (typeof v === 'string' && v && /^[\w.:=&%-]{1,200}$/.test(v)) a[k][f] = v; } AFF = a; }
try { setPartners(JSON.parse(localStorage.getItem('amova_partners') || 'null')); } catch (e) {}
fetchT(API + '/partners', 8000).then(r => r.ok ? r.json() : null).then(j => { if (!j?.partners) return; setPartners(j.partners); try { localStorage.setItem('amova_partners', JSON.stringify(j.partners)); } catch (e) {} }).catch(() => {});
function aff(brand, url) { try {
  if (brand === 'booking' && AFF.booking.awinaffid) return `https://www.awin1.com/cread.php?awinmid=${AFF.booking.awinmid}&awinaffid=${AFF.booking.awinaffid}&ued=${encodeURIComponent(url)}`;
  if ((brand === 'expedia' || brand === 'hotels') && AFF[brand].camref) { const c = AFF[brand], o = new URL(url).origin;   // Expedia Group link-builder format: <site>/affiliate?landingPage=…&camref=…&creativeref=…
    return `${o}/affiliate?${brand === 'expedia' ? 'siteid=1&' : ''}landingPage=${encodeURIComponent(url)}&camref=${c.camref}${c.creativeref ? '&creativeref=' + c.creativeref : ''}`; }
  const u = new URL(url);
  if (brand === 'booking' && AFF.booking.aid) { u.searchParams.set('aid', AFF.booking.aid); u.searchParams.set('label', 'amova'); }
  if ((brand === 'expedia' || brand === 'hotels') && AFF.expedia.params) new URLSearchParams(AFF.expedia.params.replace(/^[?&]/, '')).forEach((v, k) => u.searchParams.set(k, v));
  if (brand === 'trip' && AFF.trip.allianceid && AFF.trip.sid) { u.searchParams.set('Allianceid', AFF.trip.allianceid); u.searchParams.set('SID', AFF.trip.sid); u.searchParams.set('trip_sub1', 'amova'); return u.toString(); }
  if (brand === 'dcars' && AFF.dcars.aid) u.searchParams.set('a_aid', AFF.dcars.aid);
  if (brand === 'viator' && AFF.viator.pid) { u.searchParams.set('pid', AFF.viator.pid); u.searchParams.set('mcid', AFF.viator.mcid); u.searchParams.set('medium', 'link'); }
  if (brand === 'gyg' && AFF.gyg.pid) { u.searchParams.set('partner_id', AFF.gyg.pid); u.searchParams.set('utm_medium', 'online_publisher'); }
  if (brand === 'kiwi' && AFF.kiwi.awinmid && AFF.kiwi.awinaffid) return `https://www.awin1.com/cread.php?awinmid=${AFF.kiwi.awinmid}&awinaffid=${AFF.kiwi.awinaffid}&clickref=amova&ued=${encodeURIComponent(u.toString())}`;
  if (['kiwi', 'trip', 'klook', 'tiqets'].includes(brand) && AFF.tp.marker && AFF.tp[brand]) { const cid = { klook: '137', tiqets: '89' }[brand];   // Travelpayouts brand ids and the amovatravel project (trs), as its own link builder makes them (same as server/partners.js)
    return `https://tp.media/r?${cid ? 'campaign_id=' + cid + '&' : ''}marker=${AFF.tp.marker}&p=${AFF.tp[brand]}&trs=610013&u=${encodeURIComponent(u.toString())}`; }
  return u.toString(); } catch (e) { return url; } }
const affOn = () => !!(AFF.booking.awinaffid || AFF.booking.aid || AFF.expedia.camref || AFF.expedia.params || AFF.hotels.camref || (AFF.trip.allianceid && AFF.trip.sid) || AFF.dcars.aid || AFF.viator.pid || AFF.gyg.pid || AFF.tp.marker);
const AFF_NOTE = '<p class="affnote">Some links are partner links: Amova may earn a small commission at no cost to you.</p>';
// tours and tickets for a place or a city (Viator, GetYourGuide, Klook, Tiqets)
function tourLinks(q) { const t = encodeURIComponent(q); return [['Viator', aff('viator', `https://www.viator.com/searchResults/all?text=${t}`)], ['GetYourGuide', aff('gyg', `https://www.getyourguide.com/s/?q=${t}`)], ['Tiqets', aff('tiqets', `https://www.tiqets.com/en/search?q=${t}`)], ['Klook', aff('klook', `https://www.klook.com/search/result/?query=${t}`)]]; }
// flights: Google Flights for the overview, plus partners that pay (Kiwi.com, Trip.com, Expedia)
function flightLinks(from, to, d) { const code = x => x?.code || x?.name || '', ds = d || '';
  return [['Kiwi.com', aff('kiwi', `https://www.kiwi.com/deep?from=${encodeURIComponent(code(from))}&to=${encodeURIComponent(code(to))}${ds ? '&departure=' + ds : ''}`)],
    ['Trip.com', aff('trip', `https://www.trip.com/flights/showfarefirst?dcity=${encodeURIComponent(code(from))}&acity=${encodeURIComponent(code(to))}${ds ? '&ddate=' + ds : ''}`)],
    ['Expedia', aff('expedia', `https://www.expedia.com/Flights-Search?leg1=${encodeURIComponent(`from:${code(from)},to:${code(to)}${ds ? ',departure:' + ds.slice(5, 7) + '/' + ds.slice(8) + '/' + ds.slice(0, 4) + 'TANYT' : ''}`)}&mode=search&trip=oneway&passengers=adults:1`)]]; }
function ticketUrl(L) { const d = tripDates()[dayIndexOfCity(L.to.id)] || ''; const a = encodeURIComponent(L.from.name), b = encodeURIComponent(L.to.name);
  if (L.mode === 'flight') return `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${L.from.name} to ${L.to.name} on ${d} ${flightPrefWords()}`.trim())}`;
  if (L.mode === 'car') return `https://www.google.com/maps/dir/?api=1&origin=${L.from.lat},${L.from.lng}&destination=${L.to.lat},${L.to.lng}&travelmode=driving`;
  return `https://www.rome2rio.com/map/${a}/${b}`; }
function dayIndexOfCity(cid) { let n = 0; for (const c of cities()) { if (c.id === cid) return n; n += nightsOf(c); } return 0; }
$('#cityList').addEventListener('click', e => {
  const n = e.target.closest('[data-cn]'); if (n) { const c = cities().find(x => x.id === n.dataset.cn); c.nights = Math.max(1, Math.min(14, nightsOf(c) + (+n.dataset.by))); save(); renderWhere(); return; }
  const rm = e.target.closest('[data-crm]'); if (rm) { const id = rm.dataset.crm; S.cities = cities().filter(c => c.id !== id); S.places = S.places.filter(p => p.city !== id); delete S.legs[id]; if (S.cur === id) S.cur = cities()[0]?.id || null; S.plans = null; save(); renderWhere(); renderFoot(); drawWhere(true); return; }
  const m = e.target.closest('[data-lm]'); if (m) { S.legs[m.dataset.lm].mode = m.dataset.v; save(); renderWhere(); drawWhere(false); return; }
  const hb = e.target.closest('[data-hub]'); if (hb) { S.legs[hb.dataset.hub][hb.dataset.w] = hb.dataset.n; save(); renderWhere(); drawWhere(false); }
});
$('#cityList').addEventListener('change', e => { const d = e.target.dataset.ld, t = e.target.dataset.lt; if (d) S.legs[d].dep = e.target.value; if (t) { S.legs[t].dur = Math.max(15, +e.target.value); S.legs[t]._m = S.legs[t].mode; } save(); });
let dT; $('#dest').addEventListener('input', e => { clearTimeout(dT); const q = e.target.value.trim(); if (q.length < 2) return $('#destDrop').style.display = 'none';
  dT = setTimeout(async () => { const D = $('#destDrop'), my = (D._q = q), msg = t => { if (D._q !== my) return; D.innerHTML = `<div><small>${t}</small></div>`; D.style.display = 'block'; D._r = []; };
    const spin = setTimeout(() => msg('Searching…'), 300), slow = setTimeout(() => msg('Search is slow — still trying…'), 6000);
    try { const r = await photon(q, 6, '&layer=city&layer=state&layer=county&layer=district'); clearTimeout(spin); clearTimeout(slow); if (D._q !== my) return;
      D.innerHTML = r.map((x, i) => `<div data-i="${i}"><b>${esc(x.name)}</b> <small>${esc(x.sub)}</small></div>`).join('') || '<div><small>No place by that name. Check the spelling, or try the nearest city.</small></div>'; D.style.display = 'block'; D._r = r; }
    catch (err) { clearTimeout(spin); clearTimeout(slow); msg(navigator.onLine ? 'Search is slow — try again' : 'You\'re offline — connect to search'); } }, 300); });
$('#destDrop').addEventListener('click', e => { const d = e.target.closest('[data-i]'); if (!d) return; const r = $('#destDrop')._r[+d.dataset.i]; $('#destDrop').style.display = 'none'; addCity(r); });
function addCity(r) {
  if (cities().some(c => Core.hav(c, r) < 20000)) return toast(r.name + ' is already on your trip');
  const c = { id: 'c' + uid(), name: r.name, sub: r.sub || '', lat: r.lat, lng: r.lng, extent: r.extent || null, nights: cities().length ? 2 : 3 };
  S.cities.push(c); if (!S.cur) S.cur = c.id; S.plans = null; save(); renderWhere(); renderFoot(); drawWhere(true); toast('📍 ' + r.name + ' added');
}
function drawWhere(fitIt) {
  if (!map || S.step !== 'where') return; clearMk('city'); clearMk('hub'); const feats = [];
  cities().forEach((c, i) => { addMk('city', c.lat, c.lng, i + 1, 'num', `background:${DAYCOL[i % 14]};width:34px;height:34px;font-size:15px`, null, c.name);
    const L = legFor(c); if (!L) return;
    const ha = L.mode === 'car' ? L.from : hubOf(L.from, L.mode, 'fromHub', S.legs[c.id]) || L.from, hb = L.mode === 'car' ? c : hubOf(c, L.mode, 'toHub', S.legs[c.id]) || c;
    if (L.mode !== 'car') { [ha, hb].forEach(h => h !== L.from && h !== c && addMk('hub', h.lat, h.lng, L.M.e, 'cafe', 'background:#fff', () => pop(h.lat, h.lng, `<b>${esc(h.name)}</b><br>${esc(h.addr || '')}`), h.name)); }
    feats.push({ type: 'Feature', properties: { color: '#1B9C94', dim: false }, geometry: { type: 'LineString', coordinates: arc(ha, hb) } }); });
  setData('route', fc(feats)); setDash(true);
  if (fitIt && cities().length) { if (cities().length === 1 && cities()[0].extent) { const x = cities()[0].extent; map.fitBounds([[x[0], x[3]], [x[2], x[1]]], { padding: pad(), duration: 900 }); } else fit(cities().map(c => [c.lat, c.lng]), 11); }
}
function arc(a, b) { const pts = [], n = 32, dx = b.lng - a.lng, dy = b.lat - a.lat, k = 0.18; for (let i = 0; i <= n; i++) { const t = i / n, h = Math.sin(Math.PI * t) * k; pts.push([a.lng + dx * t - dy * h, a.lat + dy * t + dx * h]); } return pts; }
$('#d1').onchange = e => { S.settings.startDate = e.target.value; save(); renderWhere(); };
$('#pace').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; S.settings.pace = b.dataset.v; Object.assign(S.settings, PACE[b.dataset.v]); famLimits(); memLearn('pace', b.dataset.v); save(); renderWhere(); };


// ================= feedback =================
function openFeedback() {
  $('#fbIn').innerHTML = `<h2>Send feedback</h2><p style="color:var(--soft);margin-top:-4px">Tell us what worked, what broke or what you wish Amova did. It goes straight to the person who builds it.</p>
    <div class="frm"><label class="full">Your message<textarea id="fbMsg" rows="5" maxlength="2000" style="font:inherit;font-size:16px;border:1px solid var(--line);border-radius:12px;padding:10px;resize:vertical"></textarea></label>
    <label class="full">Email, if you'd like a reply (optional)<input id="fbMail" type="email" autocomplete="email" value="${esc(S.account?.email || '')}"></label></div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="cta teal" id="fbSend">Send</button><button class="cta ghost" data-close>Cancel</button></div>`;
  $('#fbSend').onclick = async () => { const m = $('#fbMsg').value.trim(); if (m.length < 3) return toast('Write a few words first');
    $('#fbSend').disabled = true;
    try { const r = await fetchT(API + '/feedback', 15000, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ m, mail: $('#fbMail').value.trim().slice(0, 120), v: window.AMOVA_V, step: S.step, cities: cities().length }) });
      if (!r.ok) throw 0; $('#fbSheet').classList.remove('on'); toast('Thanks — feedback sent'); }
    catch (e) { $('#fbSend').disabled = false; toast('Could not send. Check your connection and try again.'); } };
  $('#fbSheet').classList.add('on'); setTimeout(() => $('#fbMsg')?.focus(), 80);
}
// which outside sites people use (host name only)
document.addEventListener('click', e => { const a = e.target.closest('a[href^="http"]'); if (!a) return; try { const h = new URL(a.href).hostname.replace(/^www\./, ''); if (!/github\.io$/.test(h)) track('link:' + h.split('.').slice(-2).join('.')); } catch (x) {} }, true);
track('open');
// ---- settings tabs ----
function setTab(k, focus) { if (k === 'rhythm') k = 'prefs'; if (k === 'map') k = 'int'; if (k === 'pay') k = 'account'; document.querySelectorAll('#setSheet .stb').forEach(b => { const on = b.dataset.stab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); document.querySelectorAll('#setSheet .stab').forEach(p => p.hidden = p.id !== 'stab-' + k); if ((k === 'prefs' || k === 'rhythm') && typeof renderRhythm === 'function') renderRhythm(); if (k === 'family' && typeof renderFamily === 'function') renderFamily(); if (k === 'trips' && typeof renderTrips === 'function') try { renderTrips(); } catch (e) {} if (k === 'pay' && typeof renderCards === 'function') renderCards(); if (k === 'memory' && typeof renderMemory === 'function') try { renderMemory(); } catch (e) {} try { localStorage.setItem('amova_stab', k); } catch (e) {} }
document.addEventListener('click', e => { const b = e.target.closest('#setSheet .stb'); if (b) setTab(b.dataset.stab); });
document.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('#setSheet .stb'); if (!b || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) return; const all = [...document.querySelectorAll('#setSheet .stb')], i = all.indexOf(b), rtl = document.dir === 'rtl'; let n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : i + ((e.key === 'ArrowRight') !== rtl ? 1 : -1); n = (n + all.length) % all.length; e.preventDefault(); setTab(all[n].dataset.stab, true); });
try { const k = localStorage.getItem('amova_stab'); if (k && document.getElementById('stab-' + k)) setTab(k); } catch (e) {}
{ const t = $('#agTgl'), sync = () => t.setAttribute('aria-checked', S.settings.autoGuide !== false); t.onclick = () => { S.settings.autoGuide = S.settings.autoGuide === false; save(); sync(); }; t.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); t.click(); } }; $('#gear').addEventListener('click', sync); }
{ const CN = { USD: 'US dollar', CAD: 'Canadian dollar', EUR: 'Euro', GBP: 'British pound', AUD: 'Australian dollar', NZD: 'New Zealand dollar', CHF: 'Swiss franc', JPY: 'Japanese yen', INR: 'Indian rupee', AED: 'UAE dirham', SEK: 'Swedish krona', NOK: 'Norwegian krone', DKK: 'Danish krone', MXN: 'Mexican peso', TRY: 'Turkish lira' };
  const cs = $('#curSel'), fill = () => { let fx; try { fx = FX; } catch (e) { return setTimeout(fill, 0); } const c = myCurrency(); cs.innerHTML = Object.keys(fx).map(k => `<option value="${k}" ${k === c ? 'selected' : ''}>${k} · ${CN[k] || k}</option>`).join(''); };
  fill(); $('#gear').addEventListener('click', fill);
  cs.onchange = () => { try { localStorage.setItem('amova.currency', cs.value); } catch (e) {} S.settings.currency = cs.value; for (const k in spotCache) delete spotCache[k]; save(); track('currency:' + cs.value); toast('Prices now in ' + cs.value); renderPrefSum(); if (S.step === 'stay') renderStay(); renderBud(); }; }
$('#fbOpen').onclick = () => { $('#setSheet').classList.remove('on'); openFeedback(); };
// ================= rental car =================
// Compare rental cars for the trip (prefilled with pick-up place and dates), or add a car already booked; the plan shows pick-up and return.
const CAR_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14M3 17v-4l2.2-5.2A2 2 0 0 1 7 6.5h10a2 2 0 0 1 1.8 1.3L21 13v4"/><path d="M3 13h18"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>';
let carDraft = { open: false };
function carSpots() { const L = []; if (S.inbound?.hub) L.push({ k: 'in', name: S.inbound.hub.name, code: S.inbound.hub.code || '', lat: S.inbound.hub.lat, lng: S.inbound.hub.lng });
  cities().forEach(c => L.push({ k: 'c:' + c.id, name: c.name, sub: c.sub || '', lat: c.lat, lng: c.lng }));
  if (S.outbound?.hub && S.outbound.hub.name !== S.inbound?.hub?.name) L.push({ k: 'out', name: S.outbound.hub.name, code: S.outbound.hub.code || '', lat: S.outbound.hub.lat, lng: S.outbound.hub.lng });
  return L; }
function carCfg() { const ds = tripDates(), sp = carSpots(), C = S.car || {}, two = n => String(Math.floor(((n % 1440) + 1440) % 1440 / 60)).padStart(2, '0') + ':00';
  const from = sp.find(x => x.k === C.from) || sp[0], to = sp.find(x => x.k === C.to) || sp.find(x => x.k === 'out') || from;
  return { ...C, from, to, d1: C.d1 || ds[0] || '', d2: C.d2 || ds[ds.length - 1] || '', t1: C.t1 || (S.inbound?.arr != null ? two(S.inbound.arr + 90) : '10:00'), t2: C.t2 || (S.outbound?.dep != null ? two(S.outbound.dep - 180) : '10:00') }; }
function carLinks(c) { if (!c.from) return []; const lk = x => x.code || (x.name + (x.sub ? ',' + x.sub.split(',').pop().trim() : '')).replace(/\s+/g, '-'), hh = t => String(+String(t).split(':')[0]).padStart(2, '0') + 'h';
  const oneWay = c.to && c.to.k !== c.from.k, us = d => d ? d.slice(5, 7) + '/' + d.slice(8, 10) + '/' + d.slice(0, 4) : '', at = t => { const h = +String(t).split(':')[0]; return (h % 12 || 12) + '00' + (h < 12 ? 'AM' : 'PM'); };
  return [
    ['Discover Cars', aff('dcars', `https://www.discovercars.com/search?location=${encodeURIComponent(c.from.code || c.from.name)}${oneWay ? '&dropoff=' + encodeURIComponent(c.to.code || c.to.name) : ''}&pickup_date=${c.d1}&pickup_time=${c.t1}&dropoff_date=${c.d2}&dropoff_time=${c.t2}`)],
    ['KAYAK', `https://www.kayak.com/cars/${encodeURIComponent(lk(c.from))}${oneWay ? '/' + encodeURIComponent(lk(c.to)) : ''}/${c.d1}-${hh(c.t1)}/${c.d2}-${hh(c.t2)}`],
    ['Expedia', aff('expedia', `https://www.expedia.com/carsearch?locn=${encodeURIComponent(c.from.code || c.from.name)}${oneWay ? '&loc2=' + encodeURIComponent(c.to.code || c.to.name) : ''}&date1=${us(c.d1)}&date2=${us(c.d2)}&time1=${at(c.t1)}&time2=${at(c.t2)}`)],
    ['Turo', `https://turo.com/us/en/search?location=${encodeURIComponent(c.from.name)}&startDate=${us(c.d1)}&startTime=${c.t1}&endDate=${us(c.d2)}&endTime=${c.t2}`],
    ['Map', `https://www.google.com/maps/search/car+rental/@${c.from.lat},${c.from.lng},14z`]]; }
function carWanted() { return modes().includes('drive') || Object.values(S.legs || {}).some(l => l?.mode === 'car') || S.car; }
function renderCar() {
  const el = $('#carBox'); if (!el) return; if (!cities().length) { el.innerHTML = ''; return; }
  if (!carWanted()) {   // a one-city trip without driving rarely needs a car: offer it only on multi-city trips (road-trip days)
    el.innerHTML = cities().length > 1 ? `<button class="carask" data-car="want">${CAR_ICON}<span><b>Need a rental car?</b><small>Compare Sixt, Avis, Budget, Enterprise and more for your dates</small></span></button>` : ''; return; }
  const c = carCfg(), sp = carSpots(), opt = sel => sp.map(x => `<option value="${x.k}" ${sel?.k === x.k ? 'selected' : ''}>${esc(x.name)}</option>`).join(''), day = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  if (c.booked && !carDraft.open) { el.innerHTML = `<div class="carcard booked"><div class="abh"><span class="carico">${CAR_ICON}</span><div class="abm"><b>${esc(c.company || 'Rental car')} · booked</b><small>${esc(c.from?.name || '')} ${day(c.d1)} ${hm12(toM(c.t1))} → ${c.to?.k !== c.from?.k ? esc(c.to?.name || '') + ' ' : ''}${day(c.d2)} ${hm12(toM(c.t2))}${c.conf ? ' · ref ' + esc(c.conf) : ''}</small></div><button class="mini" data-car="edit">Edit</button></div></div>`; return; }
  const ds = tripDates(), dsel = (k, v) => `<select data-carf="${k}">${ds.map(d => `<option value="${d}" ${d === v ? 'selected' : ''}>${day(d)}</option>`).join('')}</select>`;
  const tsel = (k, v) => `<select data-carf="${k}">${Array.from({ length: 18 }, (_, i) => String(i + 6).padStart(2, '0') + ':00').map(t => `<option value="${t}" ${t === v ? 'selected' : ''}>${hm12(toM(t))}</option>`).join('')}</select>`;
  el.innerHTML = `<div class="carcard"><div class="abh"><span class="carico">${CAR_ICON}</span><div class="abm"><b>Rental car</b><small>Compare all major rental companies (Sixt, Avis, Budget, Enterprise and more). Live prices open on the partner site${c.from?.k === 'in' ? '; pick-up at your arrival airport' : ''}</small></div><button class="x" data-car="off" aria-label="Hide rental car">×</button></div>
    <div class="frm carfrm"><label>Pick up<select data-carf="from">${opt(c.from)}</select></label><label>Return<select data-carf="to">${opt(c.to)}</select></label>
      <label>On${dsel('d1', c.d1)}</label><label>At${tsel('t1', c.t1)}</label><label>Until${dsel('d2', c.d2)}</label><label>At${tsel('t2', c.t2)}</label></div>
    <div class="carlinks">${carLinks(c).map(([n, u], i) => `<a class="mini${i === 0 ? ' teal' : ''}" target="_blank" rel="noopener sponsored" href="${esc(u)}">${n === 'Map' ? 'Rental desks on map' : i === 0 ? 'Compare prices on ' + n : n} ↗</a>`).join('')}</div>${affOn() ? AFF_NOTE : ''}
    ${carDraft.open ? `<div class="frm" style="margin-top:8px"><label>Company<input data-cardr="company" placeholder="e.g. Hertz" value="${esc(carDraft.company || c.company || '')}"></label><label>Booking ref (optional)<input data-cardr="conf" value="${esc(carDraft.conf || c.conf || '')}"></label></div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="mini teal" data-car="save">Save booking</button><button class="mini" data-car="cancel">Cancel</button>${c.booked ? '<button class="mini" data-car="remove">Remove</button>' : ''}</div>`
      : `<button class="linkbtn" data-car="book" style="margin-top:8px">Already booked? Add your rental</button>`}</div>`;
}
$('#carBox').addEventListener('change', e => { const f = e.target.dataset.carf; if (!f) return; S.car = { ...(S.car || {}), [f]: e.target.value }; save(); renderCar(); });
$('#carBox').addEventListener('input', e => { const f = e.target.dataset.cardr; if (f) carDraft[f] = e.target.value; });
$('#carBox').addEventListener('click', e => { const b = e.target.closest('[data-car]'); if (!b) return; const a = b.dataset.car;
  if (a === 'want') { if (!modes().includes('drive')) { S.settings.modes = [...modes(), 'drive']; S.matrix = null; } S.car = S.car || {}; save(); renderWhere(); }
  else if (a === 'off') { S.car = null; carDraft = { open: false }; S.settings.modes = modes().filter(m => m !== 'drive'); if (!S.settings.modes.length) S.settings.modes = ['walk']; S.matrix = null; save(); renderWhere(); }
  else if (a === 'book' || a === 'edit') { carDraft = { open: true, company: S.car?.company || '', conf: S.car?.conf || '' }; renderCar(); $('[data-cardr="company"]')?.focus(); }
  else if (a === 'cancel') { carDraft = { open: false }; renderCar(); }
  else if (a === 'remove') { S.car = { ...S.car, booked: false, company: '', conf: '' }; carDraft = { open: false }; save(); renderCar(); }
  else if (a === 'save') { const c = carCfg(); S.car = { ...(S.car || {}), from: c.from?.k, to: c.to?.k, d1: c.d1, d2: c.d2, t1: c.t1, t2: c.t2, company: (carDraft.company || '').trim().slice(0, 60), conf: (carDraft.conf || '').trim().slice(0, 40), booked: true }; carDraft = { open: false }; save(); renderCar(); toast('🚗 Rental car added to your plan'); }
});
function carLine(di) { if (!S.car || !(S.car.booked || S.car.d1)) return ''; const c = carCfg(), d = tripDates()[di]; if (!d || !c.from) return '';
  const out = []; if (d === c.d1) out.push(`🚗 Pick up ${c.booked && c.company ? esc(c.company) + ' ' : 'rental '}car ${hm12(toM(c.t1))} · ${esc(c.from.name)}`); if (d === c.d2) out.push(`🚗 Return car by ${hm12(toM(c.t2))} · ${esc(c.to.name)}`);
  return out.map(t => `<div class="carline">${t}${c.booked ? '' : ' <small>(not booked yet)</small>'}</div>`).join(''); }
$('#mode').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const v = b.dataset.v, m = modes().slice(), i = m.indexOf(v);
  if (i >= 0) { if (m.length === 1) return toast('Keep at least one way to get around'); m.splice(i, 1); } else m.push(v);
  S.settings.modes = m; S.settings.mode = m.includes('walk') || !m.includes('drive') && !m.includes('taxi') && !m.includes('uber') ? 'foot' : 'car'; S.matrix = null; save(); renderWhere(); };
$('#impWhere').onclick = () => links().some(l => l.prov !== 'apple') ? scanBookings() : ($('#gear').click(), toast('Sign in with Google or Microsoft to find your bookings'));
$('#resume').onclick = e => { if (e.target.closest('[data-go]')) go('plan'); };
function cityTabs(el, fn) { $(el).innerHTML = cities().length > 1 ? cities().map((c, i) => `<button class="pill sm ${c.id === cur()?.id ? 'on' : ''}" data-city="${c.id}">${i + 1} · ${esc(c.name)}</button>`).join('') : ''; $(el).onclick = e => { const b = e.target.closest('[data-city]'); if (!b) return; S.cur = b.dataset.city; save(); fn(); if (typeof renderFoot === 'function') renderFoot(); }; }   // the bottom button names the next city, so redraw it too

// Wikipedia short descriptions are sometimes just a list name ("Squares", "Monuments") or a slogan ("Welcome To Portugal"): show nothing rather than that
const goodDesc = d => { d = String(d || '').trim(); if (!d || /^welcome to\b/i.test(d) || /^wikimedia\b/i.test(d)) return ''; const w = d.split(/\s+/); return w.length <= 3 && w.every(x => /^[A-Z]/.test(x)) ? '' : d; };
// ================= EXPLORE =================
const CATS = [
  { k: 'kids', e: '🎠', n: 'For kids', re: /\bzoo\b|zoolog|aquarium|acquario|aquarium|playground|children'?s museum|museum for children|science (museum|cent(re|er))|planetarium|theme park|amusement park|water ?park|luna park|legoland|toy museum|puppet|carousel|petting|bioparco|explora\b/i, d: 120 },
  { k: 'museum', e: '🏛️', n: 'Museums', re: /museum|gallery|galleria|musée|museo/i, d: 120 },
  { k: 'church', e: '⛪', n: 'Churches', re: /church|basilica|cathedral|chapel|abbey|mosque|synagogue|temple|monastery|shrine/i, d: 40 },
  { k: 'park', e: '🌳', n: 'Parks', re: /\bpark\b|garden|gardens|botanical|\bvilla\b|zoo|beach/i, d: 60 },
  { k: 'view', e: '🌅', n: 'Views', re: /viewpoint|\bhill\b|terrace|belvedere|lookout|tower|summit|mount/i, d: 35 },
  { k: 'square', e: '⛲', n: 'Squares', re: /square|piazza|plaza|place\b|fountain|platz|market/i, d: 25 },
  { k: 'landmark', e: '🏰', n: 'Landmarks', re: /.*/, d: 60 } ];
const CK = k => CATS.find(c => c.k === k), catOf = (t, d) => CATS.find(c => c.re.test(t + ' ' + (d || ''))) || CK('landmark');
const EVT_T = /\b(ceiling|fire|medal)$|^(siege|battle|history|timeline|demographics|economy|culture|geography|politics|collapse|destruction|bombing|fire|attack|sack|construction|list) of\b|\b(marriott|hilton|hyatt|sheraton|ritz|four seasons|kempinski|intercontinental|radisson|novotel|westin|fairmont|mandarin oriental)\b|^(holy see|jesuits)$|\b(commune|empire|republic|revolution|kingdom|dynasty)$/i;
const EXCL = /station|district|neighbou?rhood|quarter of|\brione\b|street in|road in|avenue|company|school|university|college|hospital|hotel|airport|municipality|frazione|comune|embassy|ministry|football|sports club|politician|footballer|\bbank\b|newspaper|metro|railway|bus |census|electoral|constituency|suburb|\bzone\b|diocese|parish|institute|library|cemetery|prison|barracks|court|office|headquarters|human settlement|village in|town in|city in|capital of|region of|province|county|bridge over|road |\bline\b|tram|highway|motorway|building in .* used|apartment|residential|shopping centre|theatre company|record label|band|film|album|song|novel|television|radio|military unit|research cent(?:er|re)|street circuit|racing circuit|archival institution|national archive|convention cent(?:er|re)|congress cent(?:er|re)|under construction|^river in |^river of |in roman times|^ancient (?:town|city|settlement|port)\b/i;
// Review 7 Dec (AT-01/02): places that no longer exist or aren't places, venues that aren't sights, and each big city's must-sees.
const GONE_TITLE = /^(tuileries palace|bastille|centre pompidou|lutetia|palais de la cit[ée]|boulevard du temple|grand guignol|tour de nesle affair|old st\.? peter'?s basilica|ch[âa]teau des tuileries)$|\baffair$|\b(scandal|legend|photograph)\b/i;
const VENUE = /\b(arena|stadium|concert hall|music venue|nightclub|night club|restaurant|brasserie|bistro|caf[ée]|coffeehouse|bar|cabaret|indoor sports|multi-purpose|sports venue|cinema|movie theat(er|re)|state theat(er|re)|theat(er|re) company|shopping mall|department store)\b/i;
const CORE = {
  "paris": ["Eiffel Tower", "Louvre", "Musée d'Orsay", "Notre-Dame de Paris", "Sainte-Chapelle", "Sacré-Cœur, Paris", "Montmartre", "Jardin du Luxembourg", "Arc de Triomphe", "Champs-Élysées", "Panthéon", "Musée de l'Orangerie", "Palais Garnier", "Les Invalides", "Musée Rodin", "Place des Vosges", "Tuileries Garden", "Conciergerie"],
  "rome": ["Colosseum", "Roman Forum", "Pantheon, Rome", "Trevi Fountain", "Vatican Museums", "St. Peter's Basilica", "Sistine Chapel", "Piazza Navona", "Galleria Borghese", "Spanish Steps", "Palatine Hill", "Castel Sant'Angelo", "Capitoline Museums", "Trastevere", "Campo de' Fiori", "Villa Borghese gardens", "Santa Maria Maggiore", "Baths of Caracalla"],
  "florence": ["Florence Cathedral", "Uffizi", "Galleria dell'Accademia", "Ponte Vecchio", "Palazzo Vecchio", "Piazzale Michelangelo", "Palazzo Pitti", "Boboli Gardens", "Santa Croce, Florence", "Piazza della Signoria", "Bargello", "San Miniato al Monte", "Santa Maria Novella", "Medici Chapels"],
  "venice": ["St Mark's Basilica", "Piazza San Marco", "Doge's Palace", "Rialto Bridge", "Grand Canal", "Gallerie dell'Accademia", "Santa Maria della Salute", "Bridge of Sighs", "Peggy Guggenheim Collection", "Murano", "Burano"],
  "london": ["British Museum", "Tower of London", "Westminster Abbey", "Palace of Westminster", "Buckingham Palace", "Tower Bridge", "National Gallery", "Tate Modern", "St Paul's Cathedral", "London Eye", "Natural History Museum, London", "Victoria and Albert Museum", "Hyde Park, London", "Trafalgar Square", "Covent Garden", "Borough Market"],
  "barcelona": ["Sagrada Família", "Park Güell", "Casa Batlló", "La Pedrera", "Gothic Quarter, Barcelona", "Barcelona Cathedral", "La Rambla, Barcelona", "La Boqueria", "Museu Picasso", "Palau de la Música Catalana", "Montjuïc", "Santa Maria del Mar, Barcelona"],
  "amsterdam": ["Rijksmuseum", "Van Gogh Museum", "Anne Frank House", "Dam Square", "Royal Palace of Amsterdam", "Vondelpark", "Jordaan", "Canals of Amsterdam", "Stedelijk Museum Amsterdam", "Oude Kerk, Amsterdam", "Rembrandt House Museum"],
  "prague": ["Prague Castle", "Charles Bridge", "Old Town Square", "Prague astronomical clock", "St. Vitus Cathedral", "Church of Our Lady before Týn", "Josefov", "Malá Strana", "Petřín", "Golden Lane", "Wenceslas Square"],
  "porto": ["Livraria Lello", "Clérigos Church", "Dom Luís I Bridge", "Porto Cathedral", "São Bento railway station", "Palácio da Bolsa", "Church of São Francisco (Porto)", "Ribeira Square", "Serralves", "Casa da Música"],
  "madrid": ["Royal Palace of Madrid", "Museo del Prado", "Retiro Park", "Plaza Mayor, Madrid", "Puerta del Sol", "Museo Reina Sofía", "Thyssen-Bornemisza Museum", "Almudena Cathedral", "Temple of Debod", "Gran Vía"],
  "seville": ["Seville Cathedral", "Alcázar of Seville", "Plaza de España, Seville", "Giralda", "Metropol Parasol", "Torre del Oro", "Santa Cruz, Seville"],
  "vienna": ["Schönbrunn Palace", "St. Stephen's Cathedral, Vienna", "Hofburg", "Belvedere, Vienna", "Kunsthistorisches Museum", "Vienna State Opera", "Prater", "Naschmarkt"],
  "berlin": ["Brandenburg Gate", "Reichstag building", "Museum Island", "Berlin Wall Memorial", "East Side Gallery", "Checkpoint Charlie", "Berlin Cathedral", "Memorial to the Murdered Jews of Europe", "Charlottenburg Palace"],
  "athens": ["Acropolis of Athens", "Parthenon", "Acropolis Museum", "Ancient Agora of Athens", "Plaka", "Temple of Olympian Zeus, Athens", "Panathenaic Stadium", "National Archaeological Museum, Athens"],
  "budapest": ["Hungarian Parliament Building", "Buda Castle", "Fisherman's Bastion", "Széchenyi Chain Bridge", "St. Stephen's Basilica", "Széchenyi thermal bath", "Heroes' Square (Budapest)", "Dohány Street Synagogue"],
  "lisbon": ["Belém Tower", "Jerónimos Monastery", "Alfama", "São Jorge Castle", "Praça do Comércio", "Lisbon Cathedral", "Santa Justa Lift", "Calouste Gulbenkian Museum", "Bairro Alto"],
  "istanbul": ["Hagia Sophia", "Blue Mosque", "Topkapı Palace", "Basilica Cistern", "Grand Bazaar", "Galata Tower", "Süleymaniye Mosque", "Spice Bazaar", "Dolmabahçe Palace", "Istanbul Archaeology Museums"],
  "new york": ["Statue of Liberty", "Central Park", "Metropolitan Museum of Art", "Empire State Building", "Times Square", "Brooklyn Bridge", "Museum of Modern Art", "American Museum of Natural History", "High Line", "One World Trade Center", "Rockefeller Center", "Grand Central Terminal"],
  "tokyo": ["Sensō-ji", "Meiji Shrine", "Shibuya Crossing", "Tokyo Skytree", "Tokyo Tower", "Shinjuku Gyo-en", "Tokyo National Museum", "Tokyo Imperial Palace", "Ueno Park"],
  "new york city": ["Statue of Liberty", "Central Park", "Metropolitan Museum of Art", "Empire State Building", "Times Square", "Brooklyn Bridge", "Museum of Modern Art", "American Museum of Natural History", "High Line", "One World Trade Center", "Rockefeller Center", "Grand Central Terminal"]
};
const CORE_ALIAS = { roma: 'rome', firenze: 'florence', venezia: 'venice', praha: 'prague', lisboa: 'lisbon', oporto: 'porto', sevilla: 'seville', wien: 'vienna', 'athína': 'athens', 'αθήνα': 'athens', 'new york': 'new york city', nyc: 'new york city', 'londres': 'london', 'parigi': 'paris', 'barcelone': 'barcelona', 'tōkyō': 'tokyo', 'i̇stanbul': 'istanbul' };
const coreOf = name => { const k = String(name || '').toLowerCase().replace(/^city of /, '').replace(/,.*$/, '').trim(); return CORE[CORE_ALIAS[k] || k] || []; };
// Wikidata: destroyed buildings, former theatres, defunct organisations, legends, scandals, Roman/ancient cities, events,
// and anything with a dissolved/closed date (P576/P3999) unless it is a visitable archaeological site or ruin.
const GONE_SPARQL = ids => `SELECT DISTINCT ?item WHERE { VALUES ?item { ${ids.map(i => 'wd:' + i).join(' ')} }
 { ?item wdt:P31 ?c . VALUES ?c { wd:Q19860854 wd:Q64654999 wd:Q55097243 wd:Q44342 wd:Q192909 wd:Q2144279 wd:Q2202509 wd:Q15661340 wd:Q13418847 wd:Q1190554 wd:Q11514315 wd:Q19953632 wd:Q15893266 } }
 UNION { ?item ?closed [] . VALUES ?closed { wdt:P576 wdt:P3999 } FILTER NOT EXISTS { ?item wdt:P31/wdt:P279* ?k . VALUES ?k { wd:Q839954 wd:Q109607 } } } }`;
async function goneIds(qids, fetchFn = fetch, ms = 8000, headers = {}) {
  const ids = [...new Set(qids.filter(q => /^Q\d+$/.test(q || '')))]; if (!ids.length) return new Set();
  try { const r = await fetchFn('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(GONE_SPARQL(ids)), { headers: { Accept: 'application/sparql-results+json', ...headers }, signal: AbortSignal.timeout(ms) });
    const j = await r.json(); return new Set((j.results?.bindings || []).map(b => b.item.value.split('/').pop())); } catch (e) { return new Set(); }
}
// some must-see articles carry no map point on Wikipedia (Sacré-Cœur, Paris; Champs-Élysées): take it from Wikidata (P625)
async function wdCoords(qids, fetchFn = fetch, ms = 8000, headers = {}) {
  const ids = [...new Set(qids.filter(q => /^Q\d+$/.test(q || '')))].slice(0, 50), out = new Map(); if (!ids.length) return out;
  try { const r = await fetchFn('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=' + ids.join('%7C'), { headers, signal: AbortSignal.timeout(ms) });
    const j = await r.json(); for (const [id, e] of Object.entries(j.entities || {})) { const v = e.claims?.P625?.[0]?.mainsnak?.datavalue?.value; if (v && isFinite(v.latitude)) out.set(id, { lat: v.latitude, lon: v.longitude }); } } catch (e) {}
  return out;
}
// a saved sight list made before a city got its must-see list is fetched again once, so the must-sees show up
const CORE_V = 1, coreKey = n => String(n || '').toLowerCase().replace(/\s*\(.*\)$/, '').replace(/,.*$/, '').trim();
const coreStale = c => { const L = S.suggBy?.[c?.id]; if (!c || !L?.length || (S.coreV ||= {})[c.id] === CORE_V) return false; S.coreV[c.id] = CORE_V; const have = new Set(L.map(x => coreKey(x.name))); return coreOf(c.name).some(n => !have.has(coreKey(n))); };
// suggested stops (never the traveller's own picks) that today's filters leave out, like an ancient town, come out of the plan
function dropFiltered(t) { const ex = new Set(); for (const L of Object.values(t.suggBy || {})) for (const x of L || []) if (x && !x.core && x.wid && (EXCL.test(x.desc || '') || EXCL.test(x.name || ''))) ex.add(x.wid);
  const n = (t.places || []).length; t.places = (t.places || []).filter(p => !(p.auto && p.wid && ex.has(p.wid))); if (t.places.length !== n) t.planHash = null; return n - t.places.length; }
try { if (dropFiltered(S)) save(); } catch (e) {}
let exCat = 'all', exLoading = false;
// Visit lengths by kind and fame (AT-05): a column is a 10-minute look, a tower with a lift or a major museum is half a day's anchor.
const DUR_FIX = [[/^(eiffel tower|tokyo skytree|empire state building|one world trade center|galata tower|cn tower)$/i, 120], [/^(louvre|vatican museums|british museum|metropolitan museum of art|rijksmuseum|uffizi|prado museum|museo del prado|hermitage museum)$/i, 180],
  [/^(musée d'orsay|galleria borghese|galleria dell'accademia|van gogh museum|national gallery|tate modern|natural history museum, london|victoria and albert museum|topkap[ıi] palace|palazzo pitti|doge's palace|capitoline museums|museum of modern art|american museum of natural history)$/i, 120],
  [/^arc de triomphe$/i, 45], [/^(colosseum)$/i, 90], [/^(roman forum|palatine hill|pompeii|acropolis of athens|park güell|alhambra)$/i, 120], [/^(sagrada fam[íi]lia|st\.? peter'?s basilica|hagia sophia|tower of london|prague castle)$/i, 90], [/^sistine chapel$/i, 45]];
const DUR_KIND = [[/\b(column|obelisk|statue|arch|gate|porta|plaque|monument to|memorial to)\b/i, 10], [/\b(fountain|fontana|steps)\b/i, 15], [/\b(square|piazza|plaza|place|platz)\b/i, 20]];
function durOf(name, desc, d0) { const n = String(name || '').trim(), f = DUR_FIX.find(([re]) => re.test(n)); if (f) return f[1];
  const k = DUR_KIND.find(([re]) => re.test(n) || re.test(String(desc || '').split(/[,;]/)[0])); return k && !/museum|basilica|cathedral|palace|church/i.test(n + ' ' + desc) ? k[1] : d0; }
// what is already inside a picked place (AT-05): the David is in the Accademia, the Sistine Chapel is part of the Vatican Museums visit
const PART_OF = { 'david': "galleria dell'accademia", "michelangelo's david": "galleria dell'accademia", 'sistine chapel': 'vatican museums', 'raphael rooms': 'vatican museums', 'pietà': "st. peter's basilica", 'mona lisa': 'louvre', 'venus de milo': 'louvre', 'winged victory of samothrace': 'louvre', 'the birth of venus': 'uffizi', 'night watch': 'rijksmuseum', 'clérigos tower': 'clérigos church' };
const partOf = (a, b) => { const x = String(a || '').toLowerCase().trim(), y = String(b || '').toLowerCase().trim(); return PART_OF[x] === y || PART_OF[y] === x || (PART_OF[x] && PART_OF[x] === PART_OF[y]); };
const NO_FILL = /\b(stadium|stadio|arena|station|stazione|gare|bahnhof|airport|terminal|port of|column|obelisk|statue|arch of|plaque|sculpture|painting|fresco|artwork|basilica of saint paul outside|outside the walls)\b/i;
// Fill thin days: add the city's best-rated sights (marked "Suggested") until each day can reach the pace target.
const DAY_TARGET = { relaxed: 3, balanced: 5, packed: 6 };
async function fillWithSuggestions() {
  S.places = S.places.filter(p => !(p.auto && p.skip && !p.dismissed));   // drop leftovers from an earlier fill (keep ones the user removed, so they don't come back)
  if (S.settings.autoFill === false) { S.places = S.places.filter(p => !(p.auto && p.type !== 'base' && !p.dismissed)); return; }
  const want = Math.min(DAY_TARGET[S.settings.pace] || 5, S.settings.famOn && +S.settings.famTarget || 9), ds = tripDates();
  for (const c of cities()) {
    const nDays = ds.filter((d, i) => dayCity(i)?.id === c.id).length, mine = S.places.filter(p => p.type !== 'base' && p.city === c.id && !p.skip), picks = mine.filter(p => !p.auto);
    if (S.settings.autoFill == null && picks.length >= 2 * nDays) continue;   // default: fill only when the traveller picked fewer than 2 places a day
    let need = nDays * want - mine.length; if (need <= 0) continue;
    if (coreStale(c)) delete S.suggBy[c.id];
    let list = S.suggBy?.[c.id] || [];
    if (!list.length) { const keep = S.cur; S.cur = c.id; await loadSuggestions(); S.cur = keep; list = S.suggBy?.[c.id] || []; }
    const base = baseOf(c.id) || c, anchors = picks.length ? picks : [base], R = picks.length ? 1500 : 2500;
    const near = x => Math.min(...anchors.map(a => Core.hav(a, x)));
    // AT-04/05: only real sights, near what the traveller already picked (so days stay in one area), nothing that is part of a pick, nothing closed for good
    const cand = list.filter(x => !S.places.some(p => p.city === c.id && (p.wid === x.wid || Core.hav(p, x) < 60 || partOf(p.name, x.name))) && Core.hav(base, x) < 12000 && near(x) < R
        && !NO_FILL.test(x.name + ' ' + (x.desc || '')) && !hoursRule(x)?.gone)
      .map((x, i) => ({ x, sc: i + near(x) / 150 - (x.core ? 30 : 0) })).sort((a, b) => a.sc - b.sc).map(o => o.x);
    for (const x of cand.slice(0, Math.ceil(need * 1.4))) addPlace({ name: x.name, lat: x.lat, lng: x.lng, duration: durOf(x.name, x.desc, famDur(x)), priority: 'nice', emoji: x.emoji, img: x.img, wid: x.wid, cat: x.cat, city: c.id, auto: true });
  }
  S.places.forEach(p => { if (p.auto && p.type !== 'base' && p.auto !== true) p.auto = true; });
}
async function loadSuggestions() {
  if (!cur() || exLoading) return; exLoading = true; renderExplore();
  const c = cur(); let out = [];
  try {
    const W = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*';
    const dLat = 0.032, dLng = 0.032 / Math.cos(c.lat * Math.PI / 180);   // dense centres hide famous sights a few km out, so also look around 3.5 km away
    const h = 0.45, pts = [[c.lat, c.lng], [c.lat + dLat, c.lng], [c.lat - dLat, c.lng], [c.lat, c.lng + dLng], [c.lat, c.lng - dLng], [c.lat + dLat * h, c.lng + dLng * h], [c.lat - dLat * h, c.lng - dLng * h], [c.lat + dLat * h, c.lng - dLng * h], [c.lat - dLat * h, c.lng + dLng * h]];
    const gsAll = await Promise.all(pts.map(([la, lo], i) => sleep(i * 120).then(() => fetchT(`${W}&list=geosearch&gscoord=${la}%7C${lo}&gsradius=${i ? (i > 4 ? 2500 : 4000) : 10000}&gslimit=500`, 15000)).then(r => r.json()).then(j => j?.query?.geosearch || []).catch(() => [])));
    // the best-known places first: Wikipedia's own search, nearest 7 km, ordered by how many articles link to each
    const famous = await fetchT(`${W}&list=search&srsearch=${encodeURIComponent(`nearcoord:7km,${c.lat},${c.lng}`)}&srsort=incoming_links_desc&srlimit=500&srprop=&srnamespace=0`, 12000).then(r => r.json()).then(j => j?.query?.search || []).catch(() => []);
    const small = famous.length < 60;   // a small town: look further out (the coast, parks and villages around it)
    if (small) famous.push(...await fetchT(`${W}&list=search&srsearch=${encodeURIComponent(`nearcoord:30km,${c.lat},${c.lng}`)}&srsort=incoming_links_desc&srlimit=200&srprop=&srnamespace=0`, 12000).then(r => r.json()).then(j => j?.query?.search || []).catch(() => []));
    const seenId = new Set(), gs = famous.concat(gsAll.flat()).filter(g => !seenId.has(g.pageid) && seenId.add(g.pageid));
    // Wikipedia answers long "prop" requests in pieces, so coordinates come from the search itself and each batch is read to the end.
    const geo = new Map(gs.filter(g => g.lat != null).map(g => [g.pageid, g]));
    const ids = gs.filter(g => !EXCL.test(g.title) && !EVT_T.test(g.title) && !GONE_TITLE.test(g.title)).map(g => g.pageid), batches = []; for (let i = 0; i < ids.length && batches.length < 24; i += 50) batches.push(ids.slice(i, i + 50));
    const readAll = async (url, max) => { const acc = {}; let cont = ''; for (let n = 0; n < (max || 4); n++) { const j = await fetchT(url + cont, 15000).then(r => r.json()); for (const [id, pg] of Object.entries(j?.query?.pages || {})) acc[id] = { ...(acc[id] || {}), ...pg, pageviews: { ...(acc[id]?.pageviews || {}), ...(pg.pageviews || {}) } }; if (!j.continue) break; cont = '&' + Object.entries(j.continue).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&'); } return Object.values(acc); };
    const pages = (await Promise.all(batches.map((b, i) => sleep(i * 90).then(() => readAll(`${W}&pageids=${b.join('%7C')}&prop=pageimages%7Cdescription%7Cinfo%7Ccoordinates%7Cpageprops&ppprop=wikibase_item&piprop=thumbnail&pithumbsize=480&pilimit=50&colimit=max&coprimary=primary`, 3)).catch(() => [])))).flat()
      .map(p => ({ ...p, coordinates: geo.has(p.pageid) ? [{ lat: geo.get(p.pageid).lat, lon: geo.get(p.pageid).lon }] : (p.coordinates?.length ? p.coordinates : null) }))
      .filter(p => !p.coordinates || Core.hav(c, { lat: p.coordinates[0].lat, lng: p.coordinates[0].lon }) < (small ? 32000 : 14000));
    const EVENT = /\b(siege|battle|war|revolution|commune|empire|republic|kingdom|regime|government|dynasty|period|era|epoch|treaty|riot|uprising|massacre|attack|bombing|shooting|fire of|flood|protest|election|referendum|coup|history of|timeline|demographics|economy of|culture of|arrondissement|administrative|prefecture|police|academy|académie|learned society|society|association|organi[sz]ation|agency|council|parliament|senate|assembly|legislature|tribunal|archdiocese|order of|festival|event|tournament|championship|exhibition of|world'?s fair|olympics|born|died|writer|painter|architect|sculptor|composer|poet|philosopher|actor|actress|king of|queen of|emperor of|pope|sculpture|statue by|painting|fresco|artwork|mural by|religious order|religious institute|prelature|dicastery|congregation|canons regular|clerics regular|broadcaster|radio|statistics|chamber of|senate of|assassination|frescoes|cycle of|jurisdiction|sovereign|defunct|former|demolished|destroyed|hotel)\b/i;
    const PLACE = /\b(playground|amusement park|theme park|water park|science|cathedral|church|chapel|basilica|abbey|monastery|convent|mosque|synagogue|temple|shrine|museum|musée|museo|gallery|galleria|palace|palazzo|palais|château|castle|fort|fortress|citadel|tower|torre|tour|bridge|pont|ponte|square|piazza|plaza|place|park|parc|parco|garden|gardens|jardin|fountain|fontana|monument|memorial|statue|column|obelisk|arch|arco|gate|porta|ruins?|ancient|roman|amphitheat(re|er)|theat(re|er)|opera|forum|bath|baths|thermae|villa|mansion|landmark|skyscraper|building|hall|market|bazaar|souk|island|île|isola|hill|mount|beach|harbou?r|pier|waterfront|promenade|boulevard|viewpoint|observation|zoo|aquarium|botanical|cemetery|catacomb|necropolis|stadium|arena|café|cafe|restaurant|library|bibliothèque|lighthouse|canal|lake|river|quarter|old town|medina|souq|mausoleum|tomb|pyramid|cave|wall|aqueduct|steps|street|lane|alley|district of shops|art|cultural cent(re|er)|centre|center|observatory|planetarium)\b/i;
    const RANGE = /\b1\d{3}\b.*[–-].*\b(1\d{3}|20\d{2})\b/;
    // the city's must-sees (curated, AT-02) come in even when the search misses them or files them as districts
    const core = coreOf(c.name), coreRank = new Map(core.map((t, i) => [t.toLowerCase(), i])); const coreIds = new Set();
    if (core.length) { try { const cp = await readAll(`${W}&redirects=1&titles=${core.map(encodeURIComponent).join('%7C')}&prop=pageimages%7Cdescription%7Cinfo%7Ccoordinates%7Cpageprops&ppprop=wikibase_item&piprop=thumbnail&pithumbsize=480&pilimit=50&colimit=max&coprimary=primary`, 3);
      const pts = await wdCoords(cp.filter(p => p.pageid > 0 && !p.coordinates?.length).map(p => p.pageprops?.wikibase_item)); cp.forEach(p => { const w = pts.get(p.pageprops?.wikibase_item); if (w && !p.coordinates?.length) p.coordinates = [w]; });
      for (const p of cp) if (p.pageid > 0 && p.coordinates?.length) { coreIds.add(p.pageid); if (!pages.some(q => q.pageid === p.pageid)) pages.push(p); } } catch (e) {} }
    // a must-see whose title redirects (Sacré-Cœur, Paris) still counts as one; it ranks after the ones matched by name
    const isCore = p => coreRank.has(p.title.toLowerCase()) || coreIds.has(p.pageid);
    out = pages.filter(p => p.coordinates && p.title.toLowerCase() !== c.name.toLowerCase() && (isCore(p) || (!EXCL.test(p.description || '') && !EXCL.test(p.title) && !EVENT.test(p.description || '') && !EVT_T.test(p.title) && !GONE_TITLE.test(p.title) && !VENUE.test(p.description || '') && PLACE.test((p.description || '') + ' ' + p.title))))
      .map(p => { const cat = catOf(p.title, p.description);
        return { wid: p.pageid, qid: p.pageprops?.wikibase_item || '', core: isCore(p) ? 1 + (coreRank.get(p.title.toLowerCase()) ?? core.length) : 0, name: p.title.replace(/\s*\(.*\)$/, '').replace(/,\s*[A-Z][\w ]+$/, m => m.trim().slice(1).trim().toLowerCase() === c.name.toLowerCase() ? '' : m), lat: p.coordinates[0].lat, lng: p.coordinates[0].lon, desc: goodDesc(p.description), img: p.thumbnail?.source || '', cat: cat.k, emoji: cat.e, dur: durOf(p.title.replace(/\s*\(.*\)$/, ''), p.description, cat.d), views: 0, len: p.length || 0 }; })
      .sort((a, b) => (b.core ? 1e9 - b.core : b.len) - (a.core ? 1e9 - a.core : a.len)).slice(0, 150);
    // AT-01: drop what no longer exists (demolished, closed, events, legends, ancient cities), checked on Wikidata
    const gone = await goneIds(out.filter(x => !x.core).map(x => x.qid)); out = out.filter(x => x.core || !gone.has(x.qid));
    // popularity: real reader counts for the strongest candidates (article length stands in when a count is missing)
    const vb = []; for (let i = 0; i < out.length; i += 30) vb.push(out.slice(i, i + 30).map(x => x.wid));
    const pv = (await Promise.all(vb.map((b, i) => sleep(i * 120).then(() => readAll(`${W}&pageids=${b.join('%7C')}&prop=pageviews&pvipdays=14`, 5)).catch(() => [])))).flat();
    const vmap = new Map(pv.map(p => [p.pageid, Object.values(p.pageviews || {}).reduce((a, b) => a + (b || 0), 0)]));
    out.forEach(x => { x.views = vmap.get(x.wid) || 0; x.rank = x.core ? 1e12 - x.core : (x.views || x.len / 300); delete x.len; });
    out = out.sort((a, b) => b.rank - a.rank).filter(x => !hoursRule(x)?.gone).slice(0, 60).map(({ rank, qid, ...x }) => x);
  } catch (e) {}
  if (out.length < 8) { try { const more = await suggOverpass(c); const have = new Set(out.map(x => x.name.toLowerCase())); out = out.concat(more.filter(x => !have.has(x.name.toLowerCase()))).slice(0, 48); } catch (e) {} }
  if (!out.length) toast('Couldn\'t load suggestions — search instead');
  S.suggBy[c.id] = out; (S.coreV ||= {})[c.id] = CORE_V; exLoading = false; save(); renderExplore(); drawExplore(true);
}
async function suggOverpass(c) {
  const el = await overpassFast(`[out:json][timeout:20];(nwr["tourism"~"^(attraction|museum|viewpoint|gallery|zoo)$"]["name"](around:7000,${c.lat},${c.lng});nwr["historic"~"^(monument|castle|ruins|memorial|palace)$"]["name"]["wikidata"](around:7000,${c.lat},${c.lng}););out center tags 400;`, 15000);
  const seen = new Set();
  return el.map(x => { const t = x.tags, name = t['name:en'] || t.name, kind = t.tourism || t.historic;
      const cat = kind === 'zoo' || kind === 'aquarium' || CK('kids').re.test(name) ? CK('kids') : /museum|gallery/.test(kind) ? CK('museum') : kind === 'viewpoint' ? CK('view') : catOf(name, kind);
      return { wid: 'o' + x.id, name, lat: x.lat ?? x.center?.lat, lng: x.lon ?? x.center?.lon, desc: kind.replace(/_/g, ' '), img: '', cat: cat.k, emoji: cat.e, dur: cat.d, views: (t.wikidata ? 5 : 0) + (t.wikipedia ? 5 : 0) + (t['name:en'] ? 1 : 0) + (kind === 'museum' ? 1 : 0) }; })
    .filter(x => x.lat && !seen.has(x.name) && seen.add(x.name)).sort((a, b) => b.views - a.views).slice(0, 48);
}
// a sight counts as picked when it is the same article, the same spot, or the same name (or a part of it) close by: plan stops can carry slightly different map points
function isPicked(s) { return S.places.some(p => (s.wid && p.wid === s.wid) || Core.hav(p, s) < 15 || (p.type !== 'base' && Core.hav(p, s) < 400 && (plName(p.name) === plName(s.name) || partOf(p.name, s.name) || (Core.hav(p, s) < 250 && plName(p.name).length > 3 && plName(s.name).length > 3 && (plName(s.name).startsWith(plName(p.name) + ' ') || plName(p.name).startsWith(plName(s.name) + ' ')))))); }
function renderExplore() {
  fillPlaceImgs();
  cityTabs('#exCities', () => { exCat = 'all'; refresh(true); });
  $('#exTitle').textContent = cur() ? cur().name : 'Explore';
  $('#exAsk').innerHTML = !aiOn() ? '' : `<button class="askbar" onclick="openAsk()">${aOrb(26)}<span>Ask Amova</span><small>${aiOn() ? aiName() : 'connect Claude or ChatGPT'}</small></button>`;
  const present = new Set(SG().map(s => s.cat));
  $('#cats').innerHTML = [`<button class="pill sm ${exCat === 'all' ? 'on' : ''}" data-c="all">Top picks</button>`, `<button class="pill sm ${exCat === 'mine' ? 'on' : ''}" data-c="mine">Saved ${stopsC().length || ''}</button>`]
    .concat(CATS.filter(c => present.has(c.k)).map(c => `<button class="pill sm ${exCat === c.k ? 'on' : ''}" data-c="${c.k}">${c.n}</button>`)).join('');
  const L = $('#exList'); renderTours();
  if (exCat === 'mine') { L.innerHTML = stopsC().length ? stopsC().map(placeRow).join('') : '<p style="color:var(--soft)">Nothing picked yet.</p>'; return; }
  if (exLoading) { L.innerHTML = '<div class="grid">' + '<div class="skel"></div>'.repeat(6) + '</div>'; return; }
  if (!SG().length) { L.innerHTML = '<p style="color:var(--soft)">No suggestions yet — search above.</p>'; return; }
  const list = SG().filter(s => exCat === 'all' || s.cat === exCat);
  L.innerHTML = '<div class="grid">' + list.map((s, i) => { const on = isPicked(s); const rank = SG().indexOf(s);
    return `<div class="card ${on ? 'on' : ''}" data-w="${s.wid}"><div class="img" style="${s.img ? `background-image:url('${esc(s.img)}')!important` : ''}">${s.img ? '' : s.emoji}</div>${rank < 5 ? '<span class="hot">Popular</span>' : ''}<button class="add" data-add="${s.wid}">${on ? '✓' : '+'}</button><div class="t"><b>${esc(s.name)}</b><small>${s.emoji} ${esc(goodDesc(s.desc) || CATS.find(c => c.k === s.cat).n)}</small></div></div>`; }).join('') + '</div>';
}
// Explore: tours and tickets for the city (live from Viator's API when Amova's server has the key; links otherwise)
const TOURS = { city: '', items: null, busy: false };
async function renderTours() { const el = $('#exTours'), c = cur(); if (!el) return; if (!c) { el.innerHTML = ''; return; }
  const links = tourLinks(c.name).map(([n, u]) => `<a class="mini" target="_blank" rel="noopener sponsored" href="${u}">${n} ↗</a>`).join('');
  const it = TOURS.city === c.id ? TOURS.items : null;
  el.innerHTML = `<div class="tourbox"><div class="tbh"><b>🎟️ Tours and tickets in ${esc(c.name)}</b></div>${it?.length ? `<div class="tlist">${it.slice(0, 4).map(t => `<a class="tour" target="_blank" rel="noopener sponsored" href="${esc(t.url)}">${t.img ? `<span class="ti" style="background-image:url('${esc(t.img)}')!important"></span>` : ''}<span class="tt"><b>${esc(t.title)}</b><small>${t.rating ? '★ ' + t.rating.toFixed(1) + (t.reviews ? ' (' + t.reviews + ')' : '') + ' · ' : ''}${t.price ? 'from ' + money(t.price, t.cur) : ''}${t.dur ? ' · ' + esc(t.dur) : ''}</small></span></a>`).join('')}</div>` : ''}<div class="ra">${links}</div>${affOn() || it?.length ? AFF_NOTE : ''}</div>`;
  if (TOURS.city === c.id || TOURS.busy) return; TOURS.busy = true; TOURS.city = c.id; TOURS.items = null;
  try { const r = await apiFetch('/tours?q=' + encodeURIComponent(c.name) + '&cur=' + myCurrency(), {}, 8000); const j = r.ok ? await r.json() : {}; TOURS.items = j.enabled ? (j.tours || []) : []; } catch (e) { TOURS.items = []; }
  TOURS.busy = false; if (cur()?.id === c.id && TOURS.items.length) renderTours(); }
function placeRow(p) {
  return `<div class="row" data-pid="${p.id}"><div class="em" style="${p.img ? `background-image:url('${esc(p.img)}')!important` : ''}">${p.img ? '' : (p.emoji || '📍')}</div>
  <div class="mid"><b>${esc(p.name)}</b><small>${p.fixed ? '🎟️ ' + p.fixed + ' · ' : ''}${p.open ? p.open + '–' + (p.close || '') : ''}</small></div>
  <button class="star ${p.priority === 'must' ? 'on' : ''}" data-star="${p.id}" title="Must-see">⭐</button>
  <div class="stepper"><button data-dd="${p.id}" data-by="-15">−</button><span>${fmtDur(p.duration)}</span><button data-dd="${p.id}" data-by="15">+</button></div>
  <button class="x" data-rm="${p.id}">×</button></div>`;
}
$('#cats').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; exCat = b.dataset.c; renderExplore(); drawExplore(false); };
$('#exList').addEventListener('click', e => {
  const a = e.target.closest('[data-add]'); if (a) { const s = SG().find(x => String(x.wid) === a.dataset.add); togglePick(s); return; }
  const st = e.target.closest('[data-star]'); if (st) { const p = pById(st.dataset.star); p.priority = p.priority === 'must' ? 'nice' : 'must'; changed(); renderExplore(); return; }
  const dd = e.target.closest('[data-dd]'); if (dd) { const p = pById(dd.dataset.dd); p.duration = Math.max(10, (+p.duration || 60) + (+dd.dataset.by)); changed(); renderExplore(); return; }
  const rm = e.target.closest('[data-rm]'); if (rm) { const k = S.places.findIndex(p => p.id === rm.dataset.rm), gone = S.places[k]; S.places = S.places.filter(p => p.id !== rm.dataset.rm); changed(); renderExplore(); drawExplore(false); if (gone) toast(`Removed ${gone.name}`, () => { S.places.splice(k, 0, gone); changed(); renderExplore(); drawExplore(false); }); return; }
  const row = e.target.closest('[data-pid]'); if (row) { openPlace(row.dataset.pid); return; }
  const card = e.target.closest('[data-w]'); if (card) { const s = SG().find(x => String(x.wid) === card.dataset.w); focusSugg(s); }
});
function focusSugg(s) { if (!map) return; map.flyTo({ center: [s.lng, s.lat], zoom: Math.max(map.getZoom(), 15), padding: pad() }); pinShow(suggInfo(s)); }
function suggInfo(s) { return { name: s.name, img: s.img, lat: s.lat, lng: s.lng, emoji: s.emoji, sub: CATS.find(c => c.k === s.cat)?.n || '', desc: s.desc, note: isPicked(s) ? 'In your trip ✓' : 'Tap + on its card to add it', find: s.img ? null : () => coverFor(s.name).then(u => ({ img: u ? (s.img = u) : '' })) }; }
function togglePick(s) {
  if (isPicked(s)) { S.places = S.places.filter(p => !(p.wid === s.wid || Core.hav(p, s) < 15)); toast('Removed ' + s.name); memLearn('skip', s.cat); }
  else { const rank = SG().indexOf(s); addPlace({ name: s.name, lat: s.lat, lng: s.lng, duration: s.dur, priority: rank >= 0 && rank < 8 ? 'must' : 'nice', emoji: s.emoji, img: s.img, wid: s.wid, cat: s.cat }); toast('Added ' + s.name + ' ✓'); memLearn('pick', s.cat); }
  changed(); renderExplore(); drawExplore(false); renderFoot();
}
function addPlace(p) {
  if (p.type !== 'base' && S.places.some(q => samePlace(q, { ...p, city: p.city || cur()?.id }))) return false;
  if (p.type === 'base' && !p.temp) S.places = S.places.filter(q => !(q.temp && q.city === (p.city || cur()?.id)));   // a real hotel replaces the stand-in centre
  if (S.places.some(q => Core.hav(q, p) < 15 && q.type === (p.type || 'stop') && (q.type !== 'base' || q.city === (p.city || cur()?.id)))) return false;
  S.places.push({ id: uid(), city: p.city || cur()?.id, name: p.name, lat: +p.lat, lng: +p.lng, type: p.type || 'stop', duration: p.duration || 60, priority: p.priority || 'must', open: p.open || '', close: p.close || '', fixed: p.fixed || '', pin: '', emoji: p.emoji || '📍', img: p.img || '', wid: p.wid || null, cat: p.cat || '', auto: !!p.auto, ...(p.airbnb ? { airbnb: true } : {}), ...(p.addr ? { addr: String(p.addr).slice(0, 200) } : {}), ...(p.booked ? { booked: true } : {}), ...(p.temp ? { temp: true } : {}) });
  return true;
}
function drawExplore(fitAll) {
  if (!map) return; clearMk('sugg'); clearMk('pick'); clearMk('plan'); clearMk('hotel'); clearMk('cafe'); setData('route', fc([]));
  if (S.step !== 'explore') return;
  const list = exCat === 'mine' ? [] : SG().filter(s => exCat === 'all' || s.cat === exCat);
  list.forEach(s => { if (!isPicked(s)) pinPrev(addMk('sugg', s.lat, s.lng, s.emoji, 'sugg', '', () => { focusSugg(s); }, s.name), () => suggInfo(s)); });
  stopsC().forEach(p => pinPrev(addMk('pick', p.lat, p.lng, '❤', 'pick', '', () => pinShow(placeInfo(p, 'Saved to your trip')), p.name), () => placeInfo(p, 'Saved to your trip')));
  basesC().filter(b => !b.temp).forEach(b => pinPrev(addMk('hotel', b.lat, b.lng, '🏠', 'home', '', () => pinShow(baseInfo(b)), b.name), () => baseInfo(b)));
  if (fitAll) fit(list.map(s => [s.lat, s.lng]).concat(stopsC().map(p => [p.lat, p.lng])));
}
// search & links
function nameFromPath(u) { const m = /\/place\/([^/@]+)/.exec(u.pathname); return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null; }
function parseLink(s) {
  s = s.trim(); let m; if (!/^https?:\/\//.test(s)) return null; let u; try { u = new URL(s); } catch (e) { return null; }
  if (/(^|\.)goo\.gl$/.test(u.host)) return { short: true };
  const q = k => u.searchParams.get(k), cre = /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/;
  const nm = () => { const qq = q('q'); return q('name') || (qq && !cre.test(qq) ? qq : null) || nameFromPath(u) || q('address') || 'Pinned place'; };
  if ((m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s))) return { lat: +m[1], lng: +m[2], name: nm() };
  for (const k of ['coordinate', 'll', 'q', 'query', 'destination', 'daddr', 'sll', 'center']) { const v = q(k); if (v && (m = cre.exec(v))) return { lat: +m[1], lng: +m[2], name: nm() }; }
  if ((m = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s))) return { lat: +m[1], lng: +m[2], name: nm() };
  const n = q('name') || q('q') || nameFromPath(u); return n ? { name: n } : null;
}
$('#q').addEventListener('keydown', e => { const v = e.target.value.trim(); if (e.key === 'Enter' && v.length > 2 && !/^https?:\/\//.test(v)) memSearch(v); if (e.key === 'Enter' && aiOn() && v.length > 2 && !/^https?:\/\//.test(v)) { clearTimeout(qT); aiFind(v); } });
let qT; $('#q').addEventListener('input', e => { clearTimeout(qT); const v = e.target.value.trim(); const D = $('#qDrop');
  if (/^https?:\/\//.test(v)) { const r = parseLink(v); D._r = r && r.lat != null ? [{ ...r, sub: 'from link' }] : []; D.innerHTML = r?.short ? '<div><small>Short links can\'t be read — open it and copy the full URL</small></div>' : r && r.lat != null ? `<div data-i="0">➕ <b>${esc(r.name)}</b> <small>from link</small></div>` : r?.name ? `<div><small>Searching “${esc(r.name)}”…</small></div>` : '<div><small>Couldn\'t read that link</small></div>'; D.style.display = 'block'; if (r?.name && r.lat == null) { e.target.value = r.name; e.target.dispatchEvent(new Event('input')); } return; }
  if (v.length < 3) return D.style.display = 'none';
  qT = setTimeout(async () => { try { const r = await photon(v); D._r = r; D.innerHTML = r.map((x, i) => `<div data-i="${i}">➕ <b>${esc(x.name)}</b> <small>${esc(x.sub)}</small></div>`).join('') || '<div><small>Nothing by that name here. Try another spelling.</small></div>'; D.style.display = 'block'; } catch (err) {} }, 300); });
$('#qDrop').addEventListener('click', e => { const d = e.target.closest('[data-i]'); if (!d) return; memSearch($('#q').value); const r = $('#qDrop')._r[+d.dataset.i]; $('#qDrop').style.display = 'none'; $('#q').value = '';
  if (addPlace({ ...r, emoji: r.emoji || '📍', duration: r.dur || 60 })) { toast('Added ' + r.name + ' ✓'); changed(); renderExplore(); drawExplore(false); renderFoot(); map?.flyTo({ center: [r.lng, r.lat], zoom: 15, padding: pad() }); } else toast('Already in your list'); });

// ================= STAY =================
let hotelsLoading = false, hFilter = 'all';
function picksCentre() { const s = stopsC(); if (!s.length) return cur(); return { lat: s.reduce((a, p) => a + p.lat, 0) / s.length, lng: s.reduce((a, p) => a + p.lng, 0) / s.length }; }
const HB = () => (S.hotelBy ||= {})[cur()?.id];
async function overpassFast(q, ms) {   // server cache first (instant on repeats), then race the public mirrors
  const ctrl = OVERPASS.map(() => new AbortController()); const tm = setTimeout(() => ctrl.forEach(c => c.abort()), ms || 12000);
  try { return await Promise.any([cachedOverpass(q, ms || 12000).then(e => { ctrl.forEach(c => c.abort()); return e; }), ...OVERPASS.map(async (ep, i) => { const r = await fetch(ep, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctrl[i].signal }); if (!r.ok) throw 0; const j = await r.json(); if (!j.elements) throw 0; ctrl.forEach((c, k) => k !== i && c.abort()); return j.elements; })]); }
  catch (e) { throw new Error('overpass'); } finally { clearTimeout(tm); }
}
async function loadHotels(force) {
  const c = picksCentre(), city = cur(); if (!c || !city) return; const key = c.lat.toFixed(3) + c.lng.toFixed(3);
  if (!force && HB() && HB().key === key && HB().list.length) { hotelRates(city.id); return; } if (hotelsLoading === city.id && !force) return; hotelsLoading = city.id; if (!HB()?.list?.length) renderStay();
  const P = stopsC(), finish = res => { res.forEach(h => { h.d = Core.hav(h, c); h.walk = walkToPicks(h, P, c);
      h.score = -(h.walk || 0) + (h.stars || 0) * 0.8 + (h.wd ? 1.5 : 0) + (h.web ? 0.5 : 0) + (h.img || h.commons ? 0.5 : 0) - h.d / 1500; });   // AT-10: best location for your picks first
    const list = res.sort((a, b) => b.score - a.score).slice(0, 30); (S.hotelBy ||= {})[city.id] = { key, list }; save(); if (cur()?.id === city.id && S.step === 'stay') { renderStay(); drawStay(); } };
  // 1) fast list: two independent sources in parallel (≈1 s), each retried once
  const k = 0.02, kx = k / Math.cos(c.lat * Math.PI / 180), box = [c.lng - kx, c.lat - k, c.lng + kx, c.lat + k];
  const retry = async (fn, n = 2) => { for (let i = 0; i < n; i++) { try { const r = await fn(); if (r.length) return r; } catch (e) {} if (i < n - 1) await sleep(1200); } return []; };
  const viaPhoton = () => retry(async () => { const bb = box.map(v => v.toFixed(4)).join(','); const out = [];
    for (const [q, t] of [['hotel', 'tourism:hotel'], ['a', 'tourism:hotel'], ['hostel', 'tourism:hostel']]) { try { const j = await (await fetchT(`https://photon.komoot.io/api/?lang=en&q=${encodeURIComponent(q)}&osm_tag=${t}&bbox=${bb}&limit=25`, 7000)).json();
      (j.features || []).forEach(f => { const p = f.properties; out.push({ name: p.name, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], kind: p.osm_value, area: p.district || p.street || '' }); }); } catch (e) {} await sleep(150); }
    return out; });
  const viaNominatim = () => retry(async () => { const vb = [box[0], box[3], box[2], box[1]].map(v => v.toFixed(4)).join(','); const out = [];
    for (const q of ['hotel', 'hostel']) { const j = await (await fetchT(`https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&accept-language=en&viewbox=${vb}&bounded=1&limit=40&extratags=1&addressdetails=1`, 8000)).json();
      (j || []).forEach(x => { const t = x.extratags || {}; if (x.name) out.push({ name: x.name, lat: +x.lat, lng: +x.lon, kind: x.type, stars: parseFloat(t.stars) || 0, web: t.website || '', wd: t.wikidata || '', area: x.address?.suburb || x.address?.road || '' }); }); await sleep(1100); }
    return out; });
  const seen = new Map(); let res = [];
  const merge = arr => { arr.forEach(h => { if (!h.name || !h.lat) return; const key = h.name.toLowerCase(); const old = seen.get(key); if (old) { for (const f in h) if (h[f] && !old[f]) old[f] = h[f]; } else { const n = { stars: 0, web: '', img: '', ...h }; seen.set(key, n); res.push(n); } }); if (res.length) finish(res); };
  await Promise.all([viaPhoton().then(merge), viaNominatim().then(merge)]);
  // 2) enrich with stars, Wi-Fi, website, photos from OpenStreetMap (slower; skipped if it times out)
  try { const el = await overpassFast(`[out:json][timeout:12];nwr["tourism"~"^(hotel|guest_house|hostel|apartment)$"]["name"](around:1800,${c.lat},${c.lng});out center tags 200;`, 12000);
    const byName = new Map(res.map(h => [h.name.toLowerCase(), h]));
    el.forEach(x => { const t = x.tags, nm = (t['name:en'] || t.name || '').toLowerCase(); if (!nm) return; let h = byName.get(nm) || byName.get((t.name || '').toLowerCase());
      if (!h) { h = { name: t['name:en'] || t.name, lat: x.lat ?? x.center?.lat, lng: x.lon ?? x.center?.lon, kind: t.tourism }; if (!h.lat) return; res.push(h); byName.set(nm, h); }
      Object.assign(h, { stars: parseFloat(t.stars) || h.stars || 0, web: t.website || t['contact:website'] || h.web || '', rooms: +t.rooms || 0, wifi: /yes|wlan|wifi/.test(t.internet_access || ''), access: t.wheelchair === 'yes', pets: /yes|leashed/.test(t.dog || t.pets || '') ? 'yes' : /^no/.test(t.dog || t.pets || '') ? 'no' : '',
        area: t['addr:suburb'] || h.area || t['addr:street'] || '', brand: t.brand || '', img: h.img || (t.image && /^https?:/.test(t.image) ? t.image : ''), commons: t.wikimedia_commons || '', wd: t.wikidata || '' }); });
  } catch (e) {}
  hotelsLoading = false;
  if (res.length) { finish(res); hotelPhotos(city.id); gHotels(city.id); hotelRates(city.id); }
  else { (S.hotelBy ||= {})[city.id] = { key, list: [], failed: true }; if (S.step === 'stay') renderStay();
    if (!force) setTimeout(() => { if (cur()?.id === city.id && S.step === 'stay' && !HB()?.list?.length) { delete S.hotelBy[city.id]; loadHotels(true); } }, 2500); }
}
async function hotelPhotos(cid) {   // the hotel's own photos (LiteAPI hotel list, through Amova's server), then Wikimedia where it has one
  const L = S.hotelBy[cid]?.list || [], cc = cities().find(x => x.id === cid);
  if (cc && navigator.onLine) { const pts = [cc]; try { const pc = picksCentre(); if (pc) pts.push(pc); } catch (e) {} S.places.filter(p => p.type === 'base' && p.city === cid).forEach(b => pts.push(b));
    const near = []; pts.forEach(p => { if (!near.some(q => Core.hav(q, p) < 900)) near.push(p); });
    for (const at of near.slice(0, 4)) try { const r = await fetchT(`${API}/hotel-photos?lat=${(+at.lat).toFixed(2)}&lng=${(+at.lng).toFixed(2)}`, 12000); const j = r.ok ? await r.json() : {};
      (j.hotels || []).forEach(x => { const h = L.find(y => (!y.img || /arcgis/.test(y.img)) && ((sameName(y.name, x.name) && Core.hav(y, x) < 250) || Core.hav(y, x) < 20)); if (h) { h.img = x.img; delete h.noPhoto; } }); } catch (e) {}
    if (cur()?.id === cid && S.step === 'stay') { renderStay(); drawStay(); } } L.forEach(h => { if (!h.img && h.commons) h.img = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(h.commons.replace(/^File:/, '')) + '?width=640'; });
  const ids = L.filter(h => !h.img && h.wd).map(h => h.wd).slice(0, 40);
  if (ids.length) { try { const j = await (await fetchT(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=claims&format=json&origin=*`, 12000)).json();
    L.forEach(h => { const f = j.entities?.[h.wd]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value; if (f) h.img = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=640'; }); } catch (e) {} }
  save(); if (cur()?.id === cid && S.step === 'stay') renderStay();
  // photos on Wikimedia Commons taken right at the hotel whose title names it
  const GENERIC = /^(hotel|hostel|the|and|des|del|della|di|de|la|le|el|al|rome|roma|paris|lisbon|lisboa|dubai|city|suites?|inn|resort|boutique|palace|grand|house|residence|apartments?|rooms?|b&b)$/i;
  for (const h of L.filter(x => !x.img && !x.noPhoto).slice(0, 16)) {
    const words = (h.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !GENERIC.test(w));
    if (!words.length) { h.noPhoto = true; continue; }
    try { const j = await (await fetchT(`https://commons.wikimedia.org/w/api.php?action=query&list=geosearch&gscoord=${h.lat}%7C${h.lng}&gsradius=80&gsnamespace=6&gslimit=12&format=json&origin=*`, 8000)).json();
      const hit = (j.query?.geosearch || []).find(f => { const t = f.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return words.some(w => t.includes(w)) && /\.(jpe?g|png|webp)$/i.test(f.title); });
      if (hit) { h.img = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(hit.title.replace(/^File:/, '')) + '?width=640'; if (cur()?.id === cid && S.step === 'stay') renderStay(); } else h.noPhoto = true;
    } catch (e) {}
    await sleep(120);
  }
  save();
}
// satellite view of the exact building (Esri World Imagery) — used when no photo exists
function aerial(lat, lng, z = 18) {
  const n = 2 ** z, xt = (lng + 180) / 360 * n, la = lat * Math.PI / 180, yt = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n;
  const x0 = Math.floor(xt), y0 = Math.floor(yt), fx = (xt - x0) * 256, fy = (yt - y0) * 256, im = [], pos = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { im.push(`url('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y0 + dy}/${x0 + dx}')`); pos.push(`calc(50% + ${Math.round(dx * 256 - fx + 128)}px) calc(50% + ${Math.round(dy * 256 - fy + 128)}px)`); }
  return `background-image:${im.join(',')};background-position:${pos.join(',')};background-size:256px 256px;background-repeat:no-repeat;background-color:#cfd6df`;
}
const ABNB = `<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><path fill="#FF385C" d="M16 1c2 0 3.5 1.1 4.6 3.2l.2.4 6.6 13.6.2.4c1.6 3.4 1.6 6.1.1 8.6C26.3 29.6 23.9 31 21.1 31c-2 0-3.6-.8-5.1-2.3-1.5 1.5-3.1 2.3-5.1 2.3-2.8 0-5.2-1.4-6.6-3.8-1.5-2.5-1.5-5.2.1-8.6l.2-.4 6.6-13.6.2-.4C12.5 2.1 14 1 16 1zm0 2c-1.2 0-2.1.6-2.9 2.1l-.2.4-6.6 13.6-.2.4c-1.3 2.8-1.3 4.8-.2 6.6 1 1.7 2.7 2.8 4.8 2.8 1.6 0 2.8-.6 4.1-2-2.3-3-3.6-5.6-3.6-7.6 0-2.7 1.8-4.4 4.8-4.4s4.8 1.7 4.8 4.4c0 2-1.3 4.6-3.6 7.6 1.3 1.4 2.5 2 4.1 2 2.1 0 3.8-1.1 4.8-2.8 1.1-1.8 1.1-3.8-.2-6.6l-.2-.4-6.6-13.6-.2-.4C18.1 3.6 17.2 3 16 3zm0 12.4c-1.8 0-2.8.8-2.8 2.4 0 1.5 1 3.6 2.8 6 1.8-2.4 2.8-4.5 2.8-6 0-1.6-1-2.4-2.8-2.4z"/></svg>`;
function cityStay(cid) { const c = cities().find(x => x.id === cid) || cur(), i0 = dayIndexOfCity(c?.id), ds = tripDates(), ci = ds[i0] || S.settings.startDate;
  return { c, ci, co: ci ? isoDay(new Date(new Date(ci + 'T00:00:00Z').getTime() + nightsOf(c) * 864e5)) : '' }; }
const abDraft = { open: false, addr: '', name: '' };   // survives the list refreshing while hotels load
function airbnbCard(base) {
  if (base?.airbnb) return '';
  const { ci, co } = cityStay(cur()?.id), dt = ci ? new Date(ci + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', timeZone: 'UTC' }) + ' – ' + new Date(co + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  return `<div class="abnb"><div class="abh">${ABNB}<div class="abm"><b>Staying in an Airbnb?</b><small>Add it as your base in ${esc(cur()?.name || '')}${dt ? ' · ' + dt : ''}</small></div></div>
    <div class="abadd" id="abAdd">${abDraft.open ? `<div class="frm" style="margin-top:8px"><label class="full">Address from your booking<input id="abAddr" placeholder="Street, number, city" autocomplete="street-address" value="${esc(abDraft.addr)}"></label><label class="full">Name (optional)<input id="abName" placeholder="e.g. Sunny loft in Trastevere" value="${esc(abDraft.name)}"></label></div><div style="display:flex;gap:8px;margin-top:8px"><button class="mini teal" id="abSave" style="flex:1;padding:10px">Add</button><button class="mini" data-abcancel style="padding:10px">Cancel</button></div><small style="display:block;color:var(--soft);font-size:12px;margin-top:6px">Airbnb shows the exact address in your trip details once the booking is confirmed.</small>` : '<button class="linkb" data-abopen>Booked an Airbnb? Add it to your trip</button>'}</div></div>`;
}
async function addAirbnb() {
  const addr = abDraft.addr.trim(), nm = abDraft.name.trim(); if (addr.length < 5) return toast('Type the address from your Airbnb booking');
  const btn = $('#abSave'); btn.disabled = true; btn.textContent = 'Finding it…';
  const g = await placeOf(addr).catch(() => null) || await placeOf(addr + ', ' + (cur()?.name || '')).catch(() => null);
  if (!g) { btn.disabled = false; btn.textContent = 'Add'; return toast('Couldn\'t find that address — check the street and number'); }
  if (Core.hav(g, cur()) > 60000) { btn.disabled = false; btn.textContent = 'Add'; return toast(`That address is far from ${cur().name} — check it`); }
  const cid = cur().id; S.places = S.places.filter(p => !(p.type === 'base' && p.city === cid));
  addPlace({ name: nm ? 'Airbnb · ' + nm : 'Your Airbnb', lat: g.lat, lng: g.lng, type: 'base', emoji: '🏡', city: cid, airbnb: true, addr, booked: true }); Object.assign(abDraft, { open: false, addr: '', name: '' });
  changed(); renderStay(); drawStay(); renderFoot(); toast('🏡 Your Airbnb is your base in ' + cur().name);
}
// ---- travel preferences: hotel and flight defaults on this device, used by every hotel and flight search ----
const PREF_KEY = 'amova.prefs', PREF0 = { hotel: { stars: 0, min: '', max: '', am: [], type: 'any', chains: '', loyalty: '' }, flight: { home: '', cabin: 'economy', stops: 'any', bags: '1', seat: 'any', airlines: '', avoid: '', alliance: 'any', time: 'any', loyalty: '', ktn: '' } };
let PREF = (() => { try { const j = JSON.parse(localStorage.getItem(PREF_KEY) || 'null'); if (j) return { hotel: { ...PREF0.hotel, ...j.hotel }, flight: { ...PREF0.flight, ...j.flight } }; } catch (e) {} return JSON.parse(JSON.stringify(PREF0)); })();
const AMEN = [['breakfast', '🍳 Breakfast', 'mealplan=1'], ['cancel', '↩️ Free cancellation', 'fc=2'], ['wifi', '📶 Wi-Fi', 'hotelfacility=107'], ['parking', '🅿️ Parking', 'hotelfacility=2'], ['pool', '🏊 Pool', 'hotelfacility=433'], ['gym', '🏋️ Gym', 'hotelfacility=11'], ['spa', '💆 Spa', 'hotelfacility=54'], ['ac', '❄️ Air conditioning', 'hotelfacility=109'], ['pets', '🐾 Pets allowed', 'hotelfacility=4'], ['kitchen', '🍽️ Kitchen', ''], ['access', '♿ Accessible', ''], ['family', '👨‍👩‍👧 Family rooms', 'hotelfacility=28']];
const HTYPES = [['any', 'Any'], ['hotel', 'Hotel', 204], ['apartment', 'Apartment', 201], ['bnb', 'B&B / guesthouse', 208], ['hostel', 'Hostel', 203]];
const CABIN = [['economy', 'Economy'], ['premium', 'Premium economy'], ['business', 'Business'], ['first', 'First']];
const FTIME = [['any', 'Any time'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['noredeye', 'No red-eyes']];
function savePref() { try { localStorage.setItem(PREF_KEY, JSON.stringify(PREF)); } catch (e) {} renderPrefSum(); }
const hotelPrefSet = () => { const H = PREF.hotel; return !!(H.stars || H.min || H.max || H.am.length || H.type !== 'any' || H.chains.trim()); };
function hotelPrefText() { const H = PREF.hotel, c = myCurrency(), t = [];
  if (H.stars) t.push(H.stars + '★ and up'); if (H.min || H.max) t.push(H.min && H.max ? `${money(+H.min, c)}–${money(+H.max, c)}/night` : H.max ? `up to ${money(+H.max, c)}/night` : `from ${money(+H.min, c)}/night`);
  if (H.type !== 'any') t.push(HTYPES.find(x => x[0] === H.type)[1]); H.am.forEach(a => { const m = AMEN.find(x => x[0] === a); if (m) t.push(m[1].replace(/^\S+\s/, '')); }); if (H.chains.trim()) t.push(H.chains.trim());
  return t.join(' · '); }
function flightPrefText() { const F = { ...PREF.flight, stops: 'any', time: 'any' }, t = [];
  if (F.home.trim()) t.push('From ' + F.home.trim().toUpperCase()); t.push(CABIN.find(x => x[0] === F.cabin)[1]); if (F.stops === '0') t.push('Nonstop'); if (F.stops === '1') t.push('1 stop max');
  t.push(F.bags === '0' ? 'No checked bag' : F.bags + ' checked bag' + (F.bags === '1' ? '' : 's')); if (F.seat !== 'any') t.push(F.seat === 'aisle' ? 'Aisle' : 'Window');
  if (F.airlines.trim()) t.push(F.airlines.trim()); if (F.alliance !== 'any') t.push(F.alliance); if (F.time !== 'any') t.push(FTIME.find(x => x[0] === F.time)[1]); return t.join(' · '); }
function renderPrefSum() { const pb = $('#prefBudSum'); if (pb && BSTYLE) pb.textContent = (BSTYLE[S.settings.style] || BSTYLE.comfort).n + (+S.settings.budget ? ' · ' + money(+S.settings.budget, myCurrency()) : ''); const a = $('#prefHotelSum'), b = $('#prefFlightSum'); if (a) a.textContent = hotelPrefSet() ? hotelPrefText() : 'Not set'; if (b) b.textContent = flightPrefText(); }
function bookingFilters() { const H = PREF.hotel, f = [];   // Booking.com search filters (nflt) built from the hotel preferences
  if (H.stars) for (let k = H.stars; k <= 5; k++) f.push('class=' + k);
  if (H.min || H.max) f.push(`price=${myCurrency()}-${+H.min || 0}-${+H.max || 'max'}-1`); else if (budNightCap()) f.push(`price=${myCurrency()}-0-${budNightCap()}-1`);   // no price set: stay inside the trip budget
  H.am.forEach(a => { const m = AMEN.find(x => x[0] === a); if (m?.[2]) f.push(m[2]); }); if (!H.am.includes('pets') && famParty().some(isPet)) f.push('hotelfacility=4'); const t = HTYPES.find(x => x[0] === H.type); if (t?.[2]) f.push('ht_id=' + t[2]);
  return f.length ? '&nflt=' + encodeURIComponent(f.join(';')) : ''; }
function hotelPrefWords() { const H = PREF.hotel, w = []; if (H.stars) w.push(H.stars + '-star'); if (H.type !== 'any') w.push(HTYPES.find(x => x[0] === H.type)[1].toLowerCase());
  const am = H.am.map(a => AMEN.find(x => x[0] === a)?.[1].replace(/^\S+\s/, '').toLowerCase()).filter(Boolean); if (am.length) w.push('with ' + am.join(', ')); if (H.max) w.push('under ' + money(+H.max, myCurrency()) + ' a night'); return w.join(' '); }
function hotelFits(x) {   // does a hotel in the list match the saved preferences? (unknown details don't count against it)
  if (!hotelPrefSet()) return false; const H = PREF.hotel;
  if (H.stars && x.stars && x.stars < H.stars) return false; if (H.stars && !x.stars && !/hotel/.test(x.kind || 'hotel')) return false;
  const n = x.rate?.night; if (n && ((H.min && n < +H.min) || (H.max && n > +H.max))) return false;
  if (H.type === 'apartment' && !/apartment/.test(x.kind || '')) return false; if (H.type === 'hostel' && !/hostel/.test(x.kind || '')) return false; if (H.type === 'bnb' && !/guest_house|bnb/.test(x.kind || '')) return false; if (H.type === 'hotel' && /hostel|apartment|guest_house/.test(x.kind || '')) return false;
  if (H.chains.trim() && x.brand) { const ok = H.chains.toLowerCase().split(/[,;]/).map(s => s.trim()).filter(Boolean); if (ok.length && !ok.some(c => x.brand.toLowerCase().includes(c) || x.name.toLowerCase().includes(c))) return false; }
  return true; }
function flightPrefWords() { const F = { ...PREF.flight, stops: S.settings.fstops || 'any', time: S.settings.ftime || 'any' }, w = []; if (F.cabin !== 'economy') w.push(CABIN.find(x => x[0] === F.cabin)[1].toLowerCase() + ' class'); if (F.stops === '0') w.push('nonstop'); if (F.stops === '1') w.push('1 stop or fewer');
  if (F.airlines.trim()) w.push('on ' + F.airlines.trim()); if (F.avoid.trim()) w.push('not ' + F.avoid.trim()); if (F.alliance !== 'any') w.push(F.alliance + ' airlines');
  if (F.time === 'morning') w.push('departing in the morning'); if (F.time === 'afternoon') w.push('departing in the afternoon'); if (F.time === 'evening') w.push('departing in the evening'); if (F.time === 'noredeye') w.push('no red-eye flights');
  if (F.bags !== '0') w.push('with ' + F.bags + ' checked bag' + (F.bags === '1' ? '' : 's')); return w.join(' '); }
let prefTab = 'hotel';
function openPrefs(tab) { prefTab = tab || prefTab; renderTravelPrefs(); $('#setSheet').classList.remove('on'); $('#prefSheet').classList.add('on'); }
function renderTravelPrefs() { const H = PREF.hotel, F = PREF.flight, c = myCurrency();
  const seg = (key, opts, val) => `<div class="seg">${opts.map(([v, n]) => `<button class="pill sm ${String(val) === String(v) ? 'on' : ''}" data-ps="${key}" data-v="${v}">${n}</button>`).join('')}</div>`;
  let h = prefTab === 'hotel' ? `<h2>🏨 Hotel preferences</h2><p style="color:var(--soft);margin:-4px 0 8px;font-size:14px">Amova uses these in every hotel search, and marks the hotels that fit.</p>`
    : `<h2>✈️ Flight preferences</h2><p style="color:var(--soft);margin:-4px 0 8px;font-size:14px">What stays the same from trip to trip. Amova puts these into every flight search it opens; stops and departure times you choose for each trip, in Confirm and book.</p>`;
  if (prefTab === 'hotel') h += `<div class="pf"><span class="pl">Minimum star rating</span>${seg('hotel.stars', [[0, 'Any'], [2, '2★'], [3, '3★'], [4, '4★'], [5, '5★']], H.stars)}</div>
    <div class="pf"><span class="pl">Price per night (${c})</span><div class="two"><input class="input" inputmode="numeric" data-pi="hotel.min" placeholder="Min" value="${esc(H.min)}"><span>–</span><input class="input" inputmode="numeric" data-pi="hotel.max" placeholder="Max" value="${esc(H.max)}"></div></div>
    <div class="pf"><span class="pl">Must-haves</span><div class="seg">${AMEN.map(([k, n]) => `<button class="pill sm ${H.am.includes(k) ? 'on' : ''}" data-pam="${k}">${n}</button>`).join('')}</div></div>
    <div class="pf"><span class="pl">Type of stay</span>${seg('hotel.type', HTYPES, H.type)}</div>
    <div class="pf"><label for="pfCh">Preferred hotel chains</label><input class="input" id="pfCh" data-pi="hotel.chains" placeholder="e.g. Marriott, Hilton" value="${esc(H.chains)}"></div>
    <div class="pf"><label for="pfLy">Loyalty programs</label><input class="input" id="pfLy" data-pi="hotel.loyalty" placeholder="e.g. Marriott Bonvoy 123456789" value="${esc(H.loyalty)}"><small class="h">Kept on this device only, for your reference at booking.</small></div>`;
  else h += `<div class="pf"><label for="pfHome">Home airport</label><input class="input" id="pfHome" data-pi="flight.home" data-combo="airport" autocomplete="off" placeholder="Type a city or code, then pick" value="${esc(F.home)}"></div>
    <div class="pf"><span class="pl">Cabin</span>${seg('flight.cabin', CABIN, F.cabin)}</div>
    <div class="pf"><span class="pl">Checked bags</span>${seg('flight.bags', [['0', 'None'], ['1', '1'], ['2', '2']], F.bags)}</div>
    <div class="pf"><span class="pl">Seat</span>${seg('flight.seat', [['any', 'Any'], ['aisle', 'Aisle'], ['window', 'Window']], F.seat)}</div>
    <div class="pf"><label for="pfAir">Preferred airlines</label><input class="input" id="pfAir" data-pi="flight.airlines" data-combo="airline" autocomplete="off" placeholder="Type an airline, then pick" value="${esc(F.airlines)}"></div>
    <div class="pf"><label for="pfAv">Airlines to avoid</label><input class="input" id="pfAv" data-pi="flight.avoid" data-combo="airline" autocomplete="off" placeholder="Type an airline, then pick" value="${esc(F.avoid)}"></div>
    <div class="pf"><label for="pfFf">Frequent flyer numbers</label><input class="input" id="pfFf" data-pi="flight.loyalty" autocomplete="off" placeholder="e.g. Aeroplan 123456789, Miles &amp; More 9920…" value="${esc(F.loyalty)}"></div>
    <div class="pf"><label for="pfKtn">Trusted traveler number</label><input class="input" id="pfKtn" data-pi="flight.ktn" autocomplete="off" placeholder="NEXUS, Global Entry or TSA PreCheck (KTN)" value="${esc(F.ktn)}"><small class="h">Program numbers are kept on this device only, and shown in Confirm and book when you book a flight.</small></div>
    <div class="pf"><span class="pl">Alliance</span>${seg('flight.alliance', [['any', 'Any'], ['Star Alliance', 'Star Alliance'], ['oneworld', 'oneworld'], ['SkyTeam', 'SkyTeam']], F.alliance)}</div>`;
  h += `<div style="display:flex;gap:8px;margin-top:6px"><button class="cta" data-pdone style="flex:1">Save</button><button class="pill" data-preset>Reset ${prefTab === 'hotel' ? 'hotels' : 'flights'}</button></div>`;
  $('#prefIn').innerHTML = h; }
$('#prefHotels').onclick = () => openPrefs('hotel'); $('#prefFlights').onclick = () => openPrefs('flight');
$('#prefIn').addEventListener('click', e => {
  const t = e.target.closest('[data-ptab]'); if (t) { prefTab = t.dataset.ptab; renderTravelPrefs(); return; }
  const s = e.target.closest('[data-ps]'); if (s) { const [g, k] = s.dataset.ps.split('.'); PREF[g][k] = k === 'stars' ? +s.dataset.v : s.dataset.v; savePref(); renderTravelPrefs(); return; }
  const a = e.target.closest('[data-pam]'); if (a) { const k = a.dataset.pam, L = PREF.hotel.am; PREF.hotel.am = L.includes(k) ? L.filter(x => x !== k) : [...L, k]; savePref(); renderTravelPrefs(); return; }
  if (e.target.closest('[data-preset]')) { PREF[prefTab] = JSON.parse(JSON.stringify(PREF0[prefTab])); savePref(); renderTravelPrefs(); return; }
  if (e.target.closest('[data-pdone]')) { savePref(); $('#prefSheet').classList.remove('on'); if (prefFrom === 'fam' && famEd) { prefFrom = ''; renderFamEd(); $('#famSheet').classList.add('on'); } else { $('#setSheet').classList.add('on'); setTab('prefs'); } renderPrefSum(); toast('Saved ✓'); if (S.step === 'stay') renderStay(); }
});
$('#prefIn').addEventListener('input', e => { const i = e.target.closest('[data-pi]'); if (!i) return; const [g, k] = i.dataset.pi.split('.'); PREF[g][k] = /min|max/.test(k) ? i.value.replace(/[^\d]/g, '') : i.value; if (i.value !== PREF[g][k]) i.value = PREF[g][k]; savePref(); });
renderPrefSum();
// ================= travelers & family =================
// Settings → Travelers: the people this account travels with. Each has an age group, interests, how far they like to walk and any needs
// (stroller, naps, step-free access, early bedtime). There is deliberately no gender field: plans follow age, interests and needs, never boy or girl.
// The list, with optional first names, stays on this device. A trip keeps only who's coming as age groups, interests and needs (no names),
// so companions and other devices build the same plan.
var FAM = null;
const FAM_KEY = 'amova.family';
const FROLES = [['me', 'You'], ['partner', 'Partner or spouse'], ['child', 'Child'], ['parent', 'Parent'], ['sibling', 'Brother or sister'], ['elder', 'Grandparent'], ['relative', 'Other relative'], ['friend', 'Friend'], ['colleague', 'Colleague'], ['adult', 'Another adult'], ['pet', 'Pet']];
const FAGES = [['baby', 'Baby', 'under 1', '👶'], ['toddler', 'Toddler', '1–3', '👶'], ['preschool', 'Preschooler', '4–5', '🧒'], ['kid', 'Child', '6–9', '🧒'], ['tween', 'Pre-teen', '10–12', '🧒'], ['teen', 'Teen', '13–17', '🧑'], ['adult', 'Adult', '18–64', '🧑'], ['senior', 'Senior', '65+', '🧓'], ['dog', 'Dog', '', '🐕'], ['cat', 'Cat', '', '🐈'], ['otherpet', 'Other pet', '', '🐾']];
const PETA = ['dog', 'cat', 'otherpet'], isPet = m => PETA.includes(m?.age), humans = P => P.filter(m => !isPet(m)), petsOut = P => P.filter(m => isPet(m) && m.pet?.comes !== 'hotel');
const AVATARS = ['🧑', '🧒', '👶', '🧓', '🙂', '😎', '🤓', '🥳', '🧑‍🎨', '🧑‍🚀', '🦸', '🐕', '🐈', '🐦', '🐇', '🐠', '🐾', '⭐'];
const KIDA = ['baby', 'toddler', 'preschool', 'kid', 'tween', 'teen'], YOUNG = ['baby', 'toddler', 'preschool', 'kid'], FAGE_N = { baby: 0, toddler: 2, preschool: 4, kid: 7, tween: 11, teen: 15 };
const FINT = [['history', '🏛️', 'History', /histor|ancient|roman|ruin|castle|fort|palace|monument|memorial|archaeolog|forum|colosse|amphitheat/i],
  ['art', '🎨', 'Art', /\bart\b|gallery|galleria|musée|museo|painting|sculpt|fresco/i], ['architecture', '🏰', 'Architecture', /cathedral|basilica|palace|palazzo|tower|bridge|architect|skyscraper|castle/i],
  ['nature', '🌳', 'Nature and parks', /\bpark\b|garden|botanical|lake|nature|forest|river|\bvilla\b/i], ['animals', '🦁', 'Animals', /\bzoo\b|zoolog|aquarium|acquario|safari|farm|wildlife|bioparco|bird/i],
  ['science', '🔭', 'Science', /science|planetarium|observatory|natural history|technolog|space|dinosaur/i], ['beach', '🏖️', 'Beaches', /beach|coast|\bbay\b|harbou?r|pier|seaside|promenade/i],
  ['play', '🎠', 'Playgrounds and rides', /playground|amusement|theme park|water ?park|carousel|luna park|legoland|toy|explora\b/i], ['food', '🍝', 'Food', /market|food|bazaar|souk|mercato|marché/i],
  ['shopping', '🛍️', 'Shopping', /market|shopping|bazaar|souk|arcade|galleria|department store/i], ['sports', '⚽', 'Sports', /stadium|arena|sport|olympic/i],
  ['music', '🎭', 'Music and shows', /opera|theat|concert|music|auditorium/i], ['photo', '📸', 'Views and photos', /view|lookout|terrace|belvedere|\bhill\b|panoram|tower/i]];
const FNEEDS = [['stroller', 'Stroller'], ['nap', 'Naps'], ['stepfree', 'Step-free access'], ['early', 'Early bedtime']];
// The gentlest needs win: the latest start, earliest finish, most frequent breaks, shortest walks and fewest sights of anyone coming.
const FRULE = { baby: { start: '09:30', end: '18:00', be: 75, bd: 30, lunch: 75, dinner: '17:30', walk: 15, target: 3 }, toddler: { start: '09:30', end: '18:30', be: 75, bd: 25, lunch: 75, dinner: '17:30', walk: 15, target: 3 },
  preschool: { start: '09:30', end: '19:00', be: 90, bd: 25, dinner: '18:00', walk: 20, target: 3 }, kid: { end: '19:30', be: 105, bd: 20, dinner: '18:30', walk: 25, target: 4 },
  tween: { end: '20:00', be: 120, walk: 30, target: 4 }, teen: { start: '09:30' }, senior: { be: 90, bd: 25, walk: 20, target: 4 } };
const PETRULE = { dog: { be: 150, target: 4 }, cat: {}, otherpet: {} };
const famWalk0 = a => ['baby', 'toddler', 'preschool', 'senior'].includes(a) ? 'easy' : 'moderate';
const famNeeds0 = a => a === 'baby' || a === 'toddler' ? ['stroller', 'nap'] : a === 'preschool' ? ['nap'] : [];
const famAge = k => FAGES.find(a => a[0] === k) || FAGES[6];
function famLoad() { try { const j = JSON.parse(localStorage.getItem(FAM_KEY) || 'null'); if (j && Array.isArray(j.members)) return j; } catch (e) {} return { members: [] }; }
FAM = famLoad();
// The signed-in person is always traveler #1 ("You"): edited in their own card, never added like the others. Food choices live with each traveler.
function famEnsureMe() { let me = FAM.members.find(m => m.role === 'me'); if (!me) { me = { id: 'me', role: 'me', age: 'adult', int: [], walk: '', needs: [] }; FAM.members.unshift(me); }
  FAM.members = [me, ...FAM.members.filter(m => m !== me && m.role !== 'me')]; if (!Array.isArray(me.foods)) me.foods = (S.settings?.foods || []).slice(); return me; }
famEnsureMe();
const famReal = () => FAM.members.some(m => m.role !== 'me') || (me => !!(me && ((me.int || []).length || (me.needs || []).length || me.walk || me.age === 'senior')))(FAM.members[0]);
const famFoods = list => [...new Set(list.filter(m => !isPet(m)).flatMap(m => m.foods || []))];
const famParty = st => (st || S.settings).party || [];
const famKids = () => famParty().map(m => m.age).filter(a => KIDA.includes(a));
const famOf = m => isPet(m) ? { age: m.age, int: [], walk: 'moderate', needs: [], pet: { size: m.size || '', comes: m.comes || 'day', fly: m.fly || '' } } : { age: m.age, int: [...(m.int || [])], walk: m.walk || famWalk0(m.age), needs: [...(m.needs || [])] };
function famWho() { const w = S.settings.who; return FAM.members.filter(m => !Array.isArray(w) || w.includes(m.id)); }
function famRule(P) { const r = {}, tm = v => Core.toMin(v) ?? 0;
  const add = o => { for (const [k, v] of Object.entries(o)) { if (v == null) continue; if (r[k] == null) { r[k] = v; continue; }
    if (k === 'start') r[k] = tm(v) > tm(r[k]) ? v : r[k]; else if (k === 'end' || k === 'dinner') r[k] = tm(v) < tm(r[k]) ? v : r[k];
    else if (k === 'be' || k === 'walk' || k === 'target') r[k] = Math.min(r[k], v); else r[k] = Math.max(r[k], v); } };
  P.forEach(m => { if (isPet(m)) { if (m.pet?.comes !== 'hotel') add(PETRULE[m.age] || {}); return; } add(FRULE[m.age] || {}); const n = m.needs || [];
    if (m.walk === 'easy') add({ walk: 20 }); if (n.includes('nap')) add({ rest: m.age === 'baby' || m.age === 'toddler' ? 90 : 60 });
    if (n.includes('stroller')) add({ walk: 20 }); if (n.includes('stepfree')) add({ walk: 15, be: 90 }); if (n.includes('early')) add({ end: '18:30', dinner: '17:30' }); });
  return r; }
// Apply the family's limits on top of the chosen pace (Relaxed / Balanced / Packed). Turning it off puts the pace's own times back.
// Morning person or night owl moves the chosen pace's day earlier or later (and dinner with it); family limits still apply on top.
const DAYPREF = { chrono: [['either', 'Either'], ['early', 'Morning person'], ['late', 'Night owl']], crowds: [['fine', "Don't mind crowds"], ['avoid', 'Avoid crowds']], nightlife: [['either', 'Either'], ['out', 'Nightlife'], ['quiet', 'Quiet evenings']] };
function dayBase(st) { const b = { ...(PACE[st.pace] || PACE.balanced), dinnerStart: DEF.dinnerStart }, sh = (t, m) => Core.fmt(Math.max(360, Math.min(23 * 60 + 30, (Core.toMin(t) ?? 540) + m)));
  if (st.chrono === 'early') Object.assign(b, { dayStart: sh(b.dayStart, -60), dayEnd: sh(b.dayEnd, -60), dinnerStart: '18:30' });
  if (st.chrono === 'late') Object.assign(b, { dayStart: sh(b.dayStart, 60), dayEnd: sh(b.dayEnd, 90), dinnerStart: '20:00' });
  if (st.nightlife === 'out' && st.chrono !== 'early') b.dayEnd = sh(b.dayEnd, 30);
  return b; }
function famLimits(st) { st = st || S.settings; const P = famParty(st), base = dayBase(st), tm = v => Core.toMin(v) ?? 0;
  const r = famRule(P); st.famOn = !!(P.length && st.famAuto !== false && Object.keys(r).length);   // adults with no special needs: nothing to change
  if (!st.famOn) { if (st.famSet || st.chrono) { Object.assign(st, base); st.restDur = 0; st.famSet = false; } st.walkCap = 0; st.famTarget = 0; return; }
  Object.assign(st, base);
  if (r.start && tm(r.start) > tm(st.dayStart)) st.dayStart = r.start; if (r.end && tm(r.end) < tm(st.dayEnd)) st.dayEnd = r.end;
  if (r.be) st.breakEvery = Math.min(+st.breakEvery || 999, r.be); if (r.bd) st.breakDur = Math.max(+st.breakDur || 0, r.bd); if (r.lunch) st.lunchDur = Math.max(+st.lunchDur || 0, r.lunch);
  st.dinnerStart = r.dinner && tm(r.dinner) < tm(base.dinnerStart) ? r.dinner : base.dinnerStart; st.restDur = r.rest || 0; st.walkCap = r.walk || 0; st.famTarget = r.target || 0; st.famSet = true; }
function famSeed(st) { if (!FAM?.members.length) return; const F = famFoods(FAM.members); if (F.length) st.foods = F; if (!famReal()) return; st.party = FAM.members.map(famOf); if (humans(st.party).length) st.guests = humans(st.party).length; famLimits(st); }
// day preferences belong to each traveler; the trip follows the people on it (anyone avoiding crowds wins; mornings and evenings when they agree)
const FDAY = [['chrono', 'Mornings', [['early', 'Early riser'], ['either', 'Either'], ['late', 'Night owl']]], ['crowds', 'Crowds', [['fine', 'Fine'], ['avoid', 'Avoid']]], ['nightlife', 'Evenings', [['quiet', 'Quiet'], ['either', 'Either'], ['out', 'Going out']]]];
let prefFrom = '';
const famDayPref = (m, k) => m[k] || (m.role === 'me' ? S.settings[k] : '') || (k === 'crowds' ? 'fine' : 'either');
function famDays(list) { const H = humans(list); if (!H.length) return; const st = S.settings, v = k => H.map(m => famDayPref(m, k));
  st.crowds = v('crowds').includes('avoid') ? 'avoid' : 'fine';
  for (const k of ['chrono', 'nightlife']) { const a = v(k).filter(x => x !== 'either'), u = [...new Set(a)]; st[k] = u.length === 1 ? (k === 'nightlife' && a.length < H.length && u[0] === 'out' ? 'either' : u[0]) : u.includes('quiet') ? 'quiet' : 'either'; }
  const me = H.find(m => m.role === 'me'); if (me?.walk) st.stamina = me.walk; }
function famApply() { const st = S.settings; st.party = famReal() ? famWho().map(famOf) : []; if (humans(st.party).length && famReal()) st.guests = humans(st.party).length; st.foods = famFoods(famWho()); try { famDays(famWho()); } catch (e) {}
  famLimits(); for (const k in spotCache) delete spotCache[k]; save(); }
function famSave() { try { localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); } catch (e) {} famApply(); }
// what the family settings change, in short phrases (each its own line so it can be translated)
function famSummary(st) { st = st || S.settings; if (!st.famOn) return []; const o = [`Days ${st.dayStart}–${st.dayEnd}`];
  if (+st.restDur) o.push(`Rest after lunch (${st.restDur} min)`); if (+st.breakEvery) o.push(`A break every ${st.breakEvery} min`);
  if (st.dinnerStart !== dayBase(st).dinnerStart) o.push(`Dinner around ${st.dinnerStart}`); if (+st.walkCap) o.push(`Walks up to ${st.walkCap} min`); if (+st.famTarget) o.push(`About ${st.famTarget} sights a day`); return o; }
function petFlag(p) { if (!petsOut(famParty()).length || !p) return ''; return ['museum', 'church', 'kids'].includes(p.cat) || /museum|gallery|cathedral|basilica|church|zoo|aquarium/i.test(p.name) ? ' · <span class="petno">🐾 <span>Pets usually not allowed</span></span>' : ''; }
const famSpans = st => famSummary(st).map(x => `<span>${esc(x)}</span>`).join(' · ');
function famNote() { if (!S.settings.famOn) return ''; return `<div class="famnote"><span><b>👨‍👩‍👧 <span>Planned around your travelers</span></b><br><small>${famSpans()}</small></span><button class="mini" onclick="openFamily()">Change</button></div>`; }
function openFamily() { $('#gear').click(); setTab('family'); }
// Suggestions: young children lift playgrounds, zoos, aquariums, parks and science museums and lower long art galleries and churches; everyone's interests add up.
function famScore(x, P) { const txt = x.name + ' ' + (x.desc || ''), play = x.cat === 'kids' || CK('kids').re.test(txt), ages = P.map(m => m.age); let f = 1;
  if (ages.some(a => YOUNG.includes(a))) f *= play ? 3 : x.cat === 'park' ? 1.8 : x.cat === 'square' ? 1.2 : x.cat === 'museum' ? (/science|natural history|technolog|children|toy|railway|transport|dinosaur/i.test(txt) ? 2 : .55) : x.cat === 'church' ? .5 : 1;
  else if (ages.includes('tween')) f *= play ? 1.8 : x.cat === 'park' ? 1.3 : x.cat === 'church' ? .75 : 1;
  if (petsOut(P).length) f *= x.cat === 'park' ? 1.8 : x.cat === 'view' ? 1.3 : x.cat === 'square' ? 1.2 : /beach|promenade|waterfront/i.test(txt) ? 1.6 : x.cat === 'museum' ? .5 : x.cat === 'church' ? .6 : x.cat === 'kids' ? .6 : 1;
  for (const [k, , , re] of FINT) { const n = P.filter(m => (m.int || []).includes(k)).length; if (n && re.test(txt + ' ' + x.cat)) f *= 1 + .45 * n; }
  return Math.log10(10 + (x.views || 0)) * Math.min(f, 6); }
function famRank(L) { const P = famParty(); if (!P.length) return L; const sc = new Map(L.map(x => [x, famScore(x, P)])); return [...L].sort((a, b) => sc.get(b) - sc.get(a)); }
function famDur(x) { if (!S.settings.famOn) return x.dur; const ages = famKids(); if (x.cat === 'kids') return 120; if (x.cat === 'museum' && ages.some(a => YOUNG.includes(a))) return Math.max(45, Math.round(x.dur * .6 / 15) * 15); return x.dur; }
// Booking.com counts children separately and asks for each child's age
// how many people travel: the Who party when it has people, else the older guests number
function pplCount() { const P = humans(famParty()); return P.length ? P.length : Math.max(1, +S.settings.guests || 1); }
function adultCount() { const P = humans(famParty()); return P.length ? Math.max(1, P.filter(m => !KIDA.includes(m.age)).length) : Math.max(1, +S.settings.guests || 1); }
function famBookingParty() { const P = humans(famParty()), kids = P.filter(m => KIDA.includes(m.age)), ad = adultCount();
  return `&group_adults=${ad}&group_children=${kids.length}` + kids.map(m => '&age=' + FAGE_N[m.age]).join(''); }
function famForAI() { const P = famParty(); if (!P.length) return null; return P.map(m => { const a = famAge(m.age); if (isPet(m)) return { pet: a[1], size: m.pet?.size || undefined, comesOnDayTrips: m.pet?.comes !== 'hotel' }; return { age: a[1] + ' (' + a[2] + ')', interests: (m.int || []).map(k => FINT.find(f => f[0] === k)?.[2]).filter(Boolean), walking: m.walk, needs: (m.needs || []).map(k => FNEEDS.find(f => f[0] === k)?.[1]).filter(Boolean) }; }); }
function famAvatar(m) { return m.photo ? `<img src="${esc(m.photo)}" alt="">` : m.icon ? esc(m.icon) : m.role === 'me' && S.account?.picture ? `<img src="${esc(S.account.picture)}" alt="" referrerpolicy="no-referrer">` : esc(famAge(m.age)[3]); }
function famLine(m) { const a = famAge(m.age), ints = (m.int || []).map(k => FINT.find(f => f[0] === k)).filter(Boolean);
  if (isPet(m)) return `<span>${a[1]}</span>${m.size ? ` · <span>${{ s: 'Small', m: 'Medium', l: 'Large' }[m.size]}</span>` : ''} · <span>${m.comes === 'hotel' ? 'Stays at the hotel' : 'Comes along'}</span>`;
  return `<span>${a[1]}</span> · <span>${a[2]}</span>${ints.length ? ' · ' + ints.slice(0, 3).map(f => `<span>${f[2]}</span>`).join(', ') + (ints.length > 3 ? ' +' + (ints.length - 3) : '') : ''}`; }
function renderFamily() { const el = $('#famBox'); if (!el || !FAM) return; const st = S.settings, M = FAM.members, who = famWho().map(m => m.id), kids = famKids();
  let h = `<div class="fam"><p class="lead">Everyone you travel with, saved once for all your trips. Pick who comes on each trip in the Who tab. Amova plans every day around them: shorter walks and more breaks for little legs, nap time after lunch, earlier dinners, and sights and food each person will enjoy.</p>`;
  if (!M.length && famParty().length) h += `<div class="famfx"><b>This trip is planned for ${famParty().length} travelers</b><span>Add them here to change who's coming on this device.</span></div>`;
  h += M.map(m => `<div class="fmem${m.role === 'me' ? ' fhl' : ''}"><span class="fav" aria-hidden="true">${famAvatar(m)}</span><div class="fmid"><b>${m.role === 'me' ? esc(m.name || S.account?.name || 'You') : m.name ? esc(m.name) : FROLES.find(r => r[0] === m.role)?.[1] || 'Traveler'}</b><small>${m.role === 'me' ? '<span>You</span> · ' : ''}${famLine(m)}</small></div>
    <button class="mini" data-fedit="${m.id}">Edit</button></div>`).join('');
  h += `<button class="cta ghost" data-fedit="new" style="margin:4px 0 14px">+ Add a traveler</button>`;
  if (M.length) {
    h += `<div class="tgl" role="switch" tabindex="0" aria-checked="${st.famAuto !== false}" data-famauto><div><b>Plan around everyone</b><small>Adjust the pace, breaks, walking and suggestions to who's coming</small></div><span class="sw"></span></div>`;
    if (M.some(m => (m.dates || []).length || m.md)) h += `<div class="tgl" role="switch" tabindex="0" aria-checked="${FAM.ideas !== false}" data-fideas><div><b>Trip ideas before special dates</b><small>An email three months and one month before birthdays and anniversaries${cloudSess() ? '' : ' (sign in to get them)'}</small></div><span class="sw"></span></div>`;
    if (st.famOn) h += `<div class="famfx"><b>What changes in your days</b>${famSpans()}</div>`;
    if (kids.length) h += `<div class="lbl">Tips for traveling with children</div><div class="famfx" style="background:#fff;border:1px solid rgba(0,0,0,.08);color:var(--ink)"><ul style="margin:0;padding-inline-start:18px">
      <li>Ask for a crib or a family room: turn on Family rooms in Hotel preferences and Amova filters hotels for you. <a href="#" data-fhotel>Hotel preferences</a></li>
      ${kids.some(a => a === 'baby' || a === 'toddler') ? '<li>On most airlines, children under 2 can fly on a lap; from age 2 they need their own seat.</li>' : ''}
      <li>Bring or book a car seat: rental companies can add one, but most taxis don't carry them.</li>
      <li>Many museums and sights are free or cheaper for children. Check before buying tickets.</li></ul></div>`;
  }
  if (famParty().some(isPet)) h += `<div class="lbl">Tips for traveling with a pet</div><div class="famfx" style="background:#fff;border:1px solid rgba(0,0,0,.08);color:var(--ink)"><ul style="margin:0;padding-inline-start:18px">
      <li>Hotel searches only show places that allow pets. Tell the hotel about your pet when you book.</li>
      ${famParty().some(m => isPet(m) && m.pet?.fly === 'cabin') ? "<li>In the cabin: book your pet's place when you book your seat (each flight takes only a few), and bring a soft carrier that fits under the seat.</li>" : ''}
      ${famParty().some(m => isPet(m) && m.pet?.fly === 'hold') ? "<li>In the hold: use an airline-approved hard crate, choose a direct flight, and avoid the hottest months, when many airlines don't fly pets in the hold.</li>" : ''}
      <li>Check the airline's pet rules early: cabin space for pets is limited and sells out.</li>
      <li>Crossing a border needs papers: usually a microchip, a rabies vaccination and a health certificate. Check the rules of each country.</li>
      <li>Ask before you book a taxi or ride: not every driver takes pets.</li></ul></div>`;
  h += `<p class="lead" style="margin-top:12px">Names and photos stay on this device. Trips keep only age groups, interests and needs. <a href="privacy.html#travelers" target="_blank" rel="noopener">Privacy</a></p></div>`;
  el.innerHTML = h; }
let famEd = null;
function openFamEd(id, role) { const m = FAM.members.find(x => x.id === id);
  famEd = m ? { ...JSON.parse(JSON.stringify(m)), isNew: false } : { id: uid(), name: '', role: role || (FAM.members.some(x => x.role === 'partner') ? 'child' : 'partner'), age: '', int: [], foods: [], walk: '', needs: [], isNew: true };
  if (!famEd.age) { famEd.age = famEd.role === 'child' ? 'kid' : 'adult'; famEd.needs = famNeeds0(famEd.age); }
  renderFamEd(); $('#setSheet').classList.remove('on'); $('#famSheet').classList.add('on'); }
// travel details for bookings: legal name, date of birth, address and passport. Kept on this device only: never uploaded, never sent to Amova AI, left out of exports.
const famMe = () => FAM.members.find(x => x.role === 'me');
function famPassWarn(m) { const e = m.doc?.passExp; if (!/^\d{4}-\d{2}-\d{2}$/.test(e || '')) return ''; const end = tripDates().slice(-1)[0], six = d => isoDay(new Date(new Date(d + 'T12:00:00Z').getTime() + 182 * 864e5));
  if (e < isoDay(new Date())) return 'This passport has expired.'; if (end && e < six(end)) return 'This passport expires less than 6 months after this trip. Many countries refuse entry then.'; return ''; }
function famDocBox(m) { if (m.role === 'pet') return ''; const D = m.doc || {}, me = m.role === 'me', same = !me && D.addrSame !== false, myAddr = famMe()?.doc?.addr || '';
  const f = (k, label, extra = '', type = 'text') => `<label>${label}<input type="${type}" data-fd="${k}" value="${esc(D[k] || '')}" autocomplete="off" ${extra}></label>`;
  return `<details class="docbox"${D.first || D.passNo ? ' open' : ''}><summary><b>Travel details</b><small>Name as on passport, birthday, address and passport, for bookings. Kept on this device only.</small></summary>
    <div class="frm docgrid">${f('first', 'Given names')}${f('last', 'Surname')}${f('dob', 'Date of birth', 'max="' + isoDay(new Date()) + '"', 'date')}
      ${f('passNo', 'Passport number', 'inputmode="text" spellcheck="false"')}${f('passCountry', 'Passport country', 'data-combo="country" placeholder="Country"')}${f('passExp', 'Passport expiry', '', 'date')}</div>
    <p class="docwarn" id="famDocWarn">${esc(famPassWarn(m))}</p>
    ${me ? `<div class="frm"><label class="full">Home address<input data-fd="addr" data-combo="address" autocomplete="off" placeholder="Start typing the street and city" value="${esc(D.addr || '')}"></label></div>`
      : `<button type="button" class="pill sm ${same ? 'on' : ''}" data-fdsame aria-pressed="${same}">Same address as me${same && myAddr ? '' : ''}</button>${same ? (myAddr ? `<small class="docsm">${esc(myAddr)}</small>` : '<small class="docsm">Add your address in About you.</small>') : `<div class="frm" style="margin-top:8px"><label class="full">Address<input data-fd="addr" data-combo="address" autocomplete="off" placeholder="Start typing the street and city" value="${esc(D.addr || '')}"></label></div>`}`}</details>`; }
function renderFamEd() { const m = famEd, kid = m.role === 'child', pet = m.role === 'pet', ages = FAGES.filter(a => pet ? PETA.includes(a[0]) : kid ? KIDA.includes(a[0]) : !KIDA.includes(a[0]) && !PETA.includes(a[0])), walk = m.walk || famWalk0(m.age);
  if (!Array.isArray(m.foods)) m.foods = [];
  $('#famIn').innerHTML = `<h2>${m.isNew ? 'Add a traveler' : m.role === 'me' ? 'About you' : 'Edit traveler'}</h2>
    <div class="frm"><label class="full">Name or nickname (optional)<input data-fe="name" maxlength="30" autocomplete="off" value="${esc(m.name)}" placeholder="Only you see this"></label></div>
    ${m.role === 'me' ? '' : `<div class="lbl">Relationship to you</div><div class="fchips">${FROLES.filter(r => r[0] !== 'me').map(([k, n]) => `<button class="pill sm ${m.role === k ? 'on' : ''}" data-frole="${k}">${n}</button>`).join('')}</div>`}
    ${famDocBox(m)}
    <div class="lbl">Picture</div><div class="favpick"><span class="fav big" aria-hidden="true">${famAvatar(m)}</span><div class="fchips" style="margin:0">${AVATARS.map(a => `<button class="pill sm av ${!m.photo && m.icon === a ? 'on' : ''}" data-ficon="${a}" aria-label="Use ${a}">${a}</button>`).join('')}</div></div>
    <div class="fchips"><label class="mini" style="cursor:pointer">📷 <span>${m.photo ? 'Change photo' : 'Add a photo'}</span><input type="file" accept="image/*" data-fphoto hidden></label>${m.photo ? '<button class="mini" data-fnophoto>Remove photo</button>' : ''}</div>
    <div class="lbl">${pet ? 'Kind of pet' : 'Age group'}</div><div class="fchips">${ages.map(([k, n, r, e]) => `<button class="pill sm ${m.age === k ? 'on' : ''}" data-fage="${k}">${e} <span>${n}</span>${r ? ` <span style="font-weight:500">${r}</span>` : ''}</button>`).join('')}</div>
    ${pet ? `${m.age === 'dog' ? `<div class="lbl">Size</div><div class="fchips">${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([k, n]) => `<button class="pill sm ${m.size === k ? 'on' : ''}" data-fsize="${k}">${n}</button>`).join('')}</div>` : ''}
    <div class="lbl">During the day</div><div class="fchips">${[['day', 'Comes along'], ['hotel', 'Stays at the hotel']].map(([k, n]) => `<button class="pill sm ${(m.comes || 'day') === k ? 'on' : ''}" data-fcomes="${k}">${n}</button>`).join('')}</div>
    ${m.age !== 'otherpet' ? `<div class="lbl">On the plane</div><p class="lead" style="margin:-2px 0 8px;font-size:12.5px">Most airlines take a pet in the cabin only if it weighs about 8 kg or less together with its carrier and the carrier fits under the seat in front. Heavier pets fly in the hold or as cargo.</p>
    <div class="fchips">${[['cabin', 'Under 8 kg with carrier: cabin'], ['hold', 'Heavier: hold or cargo'], ['none', 'Not flying']].map(([k, n]) => `<button class="pill sm ${m.fly === k ? 'on' : ''}" data-ffly="${k}">${n}</button>`).join('')}</div>` : ''}` : `
    <div class="lbl">Loves</div><div class="fchips">${FINT.map(([k, e, n]) => `<button class="pill sm ${m.int.includes(k) ? 'on' : ''}" data-fint="${k}">${e} <span>${n}</span></button>`).join('')}</div>
    <div class="lbl">Food you love</div><div class="fchips">${FOODS.map(([k, n]) => `<button class="pill sm ${m.foods.includes(k) ? 'on' : ''}" data-ffood="${k}">${n}</button>`).join('')}</div>
    <div class="lbl">Days</div><div class="fprow"><span>Walking</span><div class="segc fseg" role="radiogroup" aria-label="Walking">${Object.entries(STAMINA).map(([k, v]) => `<button class="pill${walk === k ? ' on' : ''}" role="radio" aria-checked="${walk === k}" data-fwalk="${k}">${v.n}</button>`).join('')}</div></div>${FDAY.map(([k, n, O]) => { const v = famDayPref(m, k); return `<div class="fprow"><span>${n}</span><div class="segc fseg" role="radiogroup" aria-label="${n}">${O.map(([o, t]) => `<button class="pill${v === o ? ' on' : ''}" role="radio" aria-checked="${v === o}" data-fday="${k}:${o}">${t}</button>`).join('')}</div></div>`; }).join('')}
    ${m.role === 'me' ? `<div class="lbl">Hotels and flights</div><div class="prefrow"><button class="prefbtn" data-fpref="hotel"><span class="pi">🏨</span><span class="pt"><b>Hotels</b><small>${esc($('#prefHotelSum')?.textContent || 'Any')}</small></span><span class="pa">›</span></button><button class="prefbtn" data-fpref="flight"><span class="pi">✈️</span><span class="pt"><b>Flights</b><small>${esc($('#prefFlightSum')?.textContent || 'Any')}</small></span><span class="pa">›</span></button></div>` : ''}
    <div class="lbl">Needs</div><div class="fchips">${FNEEDS.map(([k, n]) => `<button class="pill sm ${m.needs.includes(k) ? 'on' : ''}" data-fneed="${k}">${n}</button>`).join('')}</div>`}
    ${famDateBox(m)}${famInviteBox(m)}
    <p class="lead" style="color:var(--soft);font-size:12.5px">Amova plans by age, interests and needs.</p>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="cta" data-fsave>Save</button>${m.isNew || m.role === 'me' ? '' : '<button class="cta ghost" data-fdel style="color:#d9472b">Remove</button>'}</div>
    <button class="cta ghost" data-fback style="margin-top:8px">Cancel</button>`; }
// special dates (month and day only) and, for adults, an email invite to add their own preferences
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE_T = { birthday: 'Birthday', anniversary: 'Anniversary', firstdate: 'First date', engagement: 'Engagement', valentine: "Valentine's Day", graduation: 'Graduation', schoolbreak: 'School break', nameday: 'Name day', joined: 'Joined the family', workanniv: 'Work anniversary', retirement: 'Retirement', other: 'Other special day' };
const DATE_OPTS = { me: ['birthday', 'anniversary', 'workanniv', 'retirement', 'other'], partner: ['anniversary', 'birthday', 'firstdate', 'engagement', 'valentine', 'other'], child: ['birthday', 'graduation', 'schoolbreak', 'nameday', 'other'], pet: ['joined', 'birthday', 'other'], adult: ['birthday', 'anniversary', 'retirement', 'other'], elder: ['birthday', 'anniversary', 'retirement', 'other'] };
const DATE_DEF = { me: ['birthday'], partner: ['anniversary', 'birthday'], child: ['birthday'], pet: ['joined'], adult: ['birthday'], elder: ['birthday'] };
const famRoleKey = m => m.role === 'pet' ? 'pet' : DATE_OPTS[m.role] ? m.role : 'adult';
// the traveler's dates: [{t, md}]; the defaults for the role are always shown, plus one open row to add another
function famDates(m) { if (!Array.isArray(m.dates)) { m.dates = []; if (/^\d{2}-\d{2}$/.test(m.md || '')) m.dates.push({ t: DATE_DEF[famRoleKey(m)][0], md: m.md }); delete m.md; }
  const rows = m.dates.filter(d => d.t).map(d => ({ ...d })); for (const t of DATE_DEF[famRoleKey(m)]) if (!rows.some(d => d.t === t)) rows.push({ t, md: '' });
  rows.push({ t: '', md: '' }); return rows; }
const famOcc = (m, t) => t === 'birthday' ? (m.role === 'me' ? 'mybirthday' : 'birthday') : t === 'joined' ? 'petday' : ['anniversary', 'firstdate', 'engagement', 'valentine'].includes(t) ? 'anniversary' : t === 'graduation' ? 'graduation' : t === 'workanniv' || t === 'retirement' ? 'milestone' : 'other';
function famDateBox(m) { const rows = famDates(m), opts = DATE_OPTS[famRoleKey(m)], days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
  return `<div class="lbl">Special dates <span style="font-weight:500;text-transform:none;letter-spacing:0">(optional)</span></div>
    ${rows.map((d, i) => { const [mm, dd] = (d.md || '-').split('-'), fixed = !!d.t && DATE_DEF[famRoleKey(m)].includes(d.t) && i < DATE_DEF[famRoleKey(m)].length;
      return `<div class="fdate" data-fdi="${i}">${fixed ? `<span class="fdt" data-fdt="${d.t}">${DATE_T[d.t]}</span>` : `<select class="input" data-fdt aria-label="Kind of date"><option value="" hidden>Add a date…</option>${opts.map(o => `<option value="${o}" ${d.t === o ? 'selected' : ''}>${DATE_T[o]}</option>`).join('')}</select>`}
        <select class="input" data-fdm aria-label="${esc(DATE_T[d.t] || 'Date')}: month"><option value="" hidden>Month</option>${MONTHS.map((n, k) => `<option value="${String(k + 1).padStart(2, '0')}" ${mm === String(k + 1).padStart(2, '0') ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <select class="input" data-fdd aria-label="${esc(DATE_T[d.t] || 'Date')}: day"><option value="" hidden>Day</option>${days.map(x => `<option value="${x}" ${dd === x ? 'selected' : ''}>${+x}</option>`).join('')}</select></div>`; }).join('')}
    <p class="lead" style="margin:2px 0 0;font-size:12.5px;color:var(--soft)">Amova sends trip ideas three months and one month before each date. Only the month and day are kept.</p>`; }
function famReadDates(m) { const out = []; $$('#famIn .fdate').forEach(r => { const t = r.querySelector('[data-fdt]')?.dataset?.fdt || r.querySelector('select[data-fdt]')?.value || '', mm = r.querySelector('[data-fdm]').value, dd = r.querySelector('[data-fdd]').value;
    if (t && mm && dd && !out.some(x => x.t === t && x.md === mm + '-' + dd)) out.push({ t, md: mm + '-' + dd }); }); m.dates = out.slice(0, 8); }
function famInviteBox(m) { if (!['partner', 'adult', 'elder', 'colleague', 'parent', 'sibling', 'relative', 'friend'].includes(m.role) || (m.isNew && m.role !== 'colleague')) return '';
  const st = m.answered ? `<small style="color:#0F7A74;font-weight:600">✓ Their answers are in (${new Date(m.answered).toLocaleDateString()})</small>` : m.invited ? `<small style="color:var(--soft)">Invite sent ${new Date(m.invited).toLocaleDateString()}. Their answers appear here when they reply.</small>` : '';
  return `<div class="lbl">Let them add their own preferences</div><p class="lead" style="margin:-2px 0 6px;font-size:12.5px">Amova emails them a 2-minute form: pace, food, what they love and what makes travel easier. No account needed.</p>
    <div class="budin"><input class="input" type="email" data-femail maxlength="200" autocomplete="off" placeholder="Their email address" value="${esc(m.email || '')}" aria-label="Their email address"><button class="mini teal" data-finvite>${m.invited ? 'Send again' : 'Send invite'}</button></div>${st}`; }
$('#famIn').addEventListener('change', e => { const m = famEd; if (!m || !e.target.closest('.fdate')) return; famReadDates(m);
  const last = $$('#famIn .fdate'); const lr = last[last.length - 1]; if (e.target.closest('.fdate') === lr && lr.querySelector('select[data-fdt]')?.value) { const box = e.target.closest('.fdate').parentElement; const tmp = document.createElement('div'); tmp.innerHTML = famDateBox(m); const nrows = tmp.querySelectorAll('.fdate'); lr.after(nrows[nrows.length - 1]); } });
$('#famIn').addEventListener('input', e => { if (e.target.dataset.femail != null && famEd) famEd.email = e.target.value.trim().slice(0, 200); });
$('#famIn').addEventListener('click', async e => { const b = e.target.closest('[data-finvite]'); if (!b || !famEd) return; const m = famEd;
  if (!cloudSess()) return toast('Sign in first, so their answers can reach you');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.email || '')) { $('#famIn [data-femail]')?.focus(); return toast('Check the email address'); }
  b.disabled = true; try { const r = await apiFetch('/fam/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: m.email, mid: m.id, role: m.role }) }, 20000); const j = await r.json().catch(() => ({}));
    if (r.ok) { m.invited = Date.now(); famCommit(m); track('fam:invite'); toast('✉️ Invite sent'); renderFamEd(); return; } toast(j.error || 'Could not send the invite'); } catch (x) { toast('Could not send the invite'); } b.disabled = false; }, true);
function famCommit(m) { const i = FAM.members.findIndex(x => x.id === m.id); if (i >= 0) { FAM.members[i] = { ...FAM.members[i], ...m }; delete FAM.members[i].isNew; try { localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); } catch (e) {} } }
// the dates go to the server (month-day, occasion, who: no names) so trip ideas can be emailed; answers from invited travelers come back
let datesT; function datesPushSoon() { clearTimeout(datesT); datesT = setTimeout(datesPush, 1500); }
async function datesPush() { if (!cloudSess()) return; const dates = FAM.members.flatMap(m => { famDates(m); return m.dates.filter(d => /^\d{2}-\d{2}$/.test(d.md || '')).map(d => ({ k: (String(m.id).replace(/[^\w-]/g, '').slice(0, 14) + '-' + d.t).slice(0, 24), occ: famOcc(m, d.t), what: d.t, who: m.role === 'elder' ? 'elder' : m.role, md: d.md })); }).slice(0, 20);
  try { await apiFetch('/me/dates', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: FAM.ideas !== false, dates }) }, 15000); } catch (e) {} }
async function invPull() { if (!cloudSess()) return; let j; try { j = await (await apiFetch('/me/invites', {}, 12000)).json(); } catch (e) { return; } const A = j.answers || []; if (!A.length) return; let n = 0;
  for (const { mid, ans, at } of A) { const m = FAM.members.find(x => x.id === mid); if (!m) continue; n++;
    if (ans.int?.length) m.int = ans.int; if (ans.foods?.length) m.foods = ans.foods; if (ans.needs?.length) { m.needs = ans.needs; m.nt = 1; } if (ans.walk) m.walk = ans.walk; if (['adult', 'senior', 'teen'].includes(ans.age)) m.age = ans.age; if (ans.md) { famDates(m); const t = m.role === 'partner' ? 'anniversary' : 'birthday'; m.dates = m.dates.filter(d => d.t !== t).concat({ t, md: ans.md }); } if (ans.pace) m.pace = ans.pace; if (ans.chrono) m.chrono = ans.chrono; if (ans.note) m.note = ans.note; m.answered = at || Date.now(); }
  try { localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); } catch (e) {} if (n) { toast(`✓ ${n === 1 ? 'A fellow traveler' : n + ' fellow travelers'} added their preferences`); try { famApply(); } catch (e) {} datesPushSoon(); }
  try { await apiFetch('/me/invites', { method: 'DELETE' }, 12000); } catch (e) {} }
setTimeout(invPull, 4000);
document.addEventListener('click', e => { if (e.target.closest('#famIn [data-fsave], #famIn [data-fdel], [data-fideas]')) setTimeout(datesPushSoon, 200); });
function famBack() { $('#famSheet').classList.remove('on'); famEd = null; if (famFromWho) { famFromWho = false; refresh(); return; } openFamily(); }
let famFromWho = false;
$('#famIn').addEventListener('change', e => { const f = e.target.closest('[data-fphoto]')?.files?.[0]; if (!f || !famEd) return;   // a photo is shrunk to a small square on the phone and kept on this device only
  const img = new Image(), url = URL.createObjectURL(f); img.onload = () => { const c = document.createElement('canvas'), n = 160, sz = Math.min(img.width, img.height); c.width = c.height = n;
    c.getContext('2d').drawImage(img, (img.width - sz) / 2, (img.height - sz) / 2, sz, sz, 0, 0, n, n); famEd.photo = c.toDataURL('image/jpeg', .82); URL.revokeObjectURL(url); renderFamEd(); }; img.onerror = () => toast('That picture could not be read'); img.src = url; });
$('#famIn').addEventListener('input', e => { if (e.target.dataset.fe === 'name' && famEd) famEd.name = e.target.value.slice(0, 30);
  const k = e.target.dataset.fd; if (k && famEd) { famEd.doc = famEd.doc || {}; famEd.doc[k] = e.target.value.slice(0, k === 'addr' ? 300 : 80); if (k === 'passExp' || k === 'dob') { const w = $('#famDocWarn'); if (w) w.textContent = famPassWarn(famEd) || ''; } } });
$('#famIn').addEventListener('click', e => { const m = famEd; if (!m) return; const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.frole) { m.role = d.frole; const kid = m.role === 'child', pet = m.role === 'pet';
    if (pet) { if (!isPet(m)) { m.age = 'dog'; m.needs = []; m.int = []; m.comes = m.comes || 'day'; } }
    else if (isPet(m) || kid !== KIDA.includes(m.age)) { m.age = kid ? 'kid' : m.role === 'elder' ? 'senior' : 'adult'; if (!m.nt) m.needs = famNeeds0(m.age); } else if (m.role === 'elder' && m.age === 'adult') m.age = 'senior'; }
  else if (d.ficon) { m.icon = d.ficon; delete m.photo; }
  else if ('fnophoto' in d) delete m.photo;
  else if (d.fsize) m.size = d.fsize;
  else if (d.fcomes) m.comes = d.fcomes;
  else if (d.ffly) m.fly = d.ffly;
  else if (d.ffood) m.foods = m.foods.includes(d.ffood) ? m.foods.filter(x => x !== d.ffood) : [...m.foods, d.ffood];
  else if (d.fage) { m.age = d.fage; if (!m.nt) m.needs = famNeeds0(m.age); }
  else if (d.fint) m.int = m.int.includes(d.fint) ? m.int.filter(x => x !== d.fint) : [...m.int, d.fint];
  else if (d.fwalk) m.walk = d.fwalk;
  else if ('fdsame' in d) { m.doc = m.doc || {}; m.doc.addrSame = m.doc.addrSame === false; }
  else if (d.fday) { const [k, v] = d.fday.split(':'); m[k] = v; if (m.role === 'me') memLearn(k, v); }
  else if (d.fpref) { prefFrom = 'fam'; $('#famSheet').classList.remove('on'); openPrefs(d.fpref); return; }
  else if (d.fneed) { m.nt = 1; m.needs = m.needs.includes(d.fneed) ? m.needs.filter(x => x !== d.fneed) : [...m.needs, d.fneed]; }
  else if ('fsave' in d) { if (m.doc?.dob && /^\d{4}-\d{2}-\d{2}$/.test(m.doc.dob)) { m.dates = (m.dates || []).filter(x => x.t); if (!m.dates.some(x => x.t === 'birthday' && x.md)) { m.dates = m.dates.filter(x => x.t !== 'birthday'); m.dates.push({ t: 'birthday', md: m.doc.dob.slice(5) }); } }
    const { isNew, nt, ...keep } = m; keep.name = (keep.name || '').trim(); const i = FAM.members.findIndex(x => x.id === m.id); if (i >= 0) FAM.members[i] = keep; else { FAM.members.push(keep); if (Array.isArray(S.settings.who)) S.settings.who.push(keep.id); }
    famSave(); track('family:save'); famBack(); return; }
  else if ('fdel' in d) { FAM.members = FAM.members.filter(x => x.id !== m.id); if (Array.isArray(S.settings.who)) S.settings.who = S.settings.who.filter(x => x !== m.id); famSave(); famBack(); return; }
  else if ('fback' in d) { famBack(); return; }
  else return;
  renderFamEd(); });
$('#famBox').addEventListener('change', e => { const id = e.target.dataset.fwho; if (!id) return; const now = famWho().map(m => m.id); S.settings.who = e.target.checked ? [...new Set([...now, id])] : now.filter(x => x !== id); famApply(); renderFamily(); });
$('#famBox').addEventListener('click', e => { const ed = e.target.closest('[data-fedit]'); if (ed) { openFamEd(ed.dataset.fedit); return; }
  if (e.target.closest('[data-fhotel]')) { e.preventDefault(); openPrefs('hotel'); return; }
  if (e.target.closest('[data-famauto]')) { S.settings.famAuto = S.settings.famAuto === false; famLimits(); save(); renderFamily(); }
  if (e.target.closest('[data-fideas]')) { FAM.ideas = FAM.ideas === false; try { localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); } catch (x) {} renderFamily(); } });
$('#famBox').addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target.closest('[data-famauto],[data-fideas]')) { e.preventDefault(); e.target.click(); } });
if (famReal() && S.settings.party === undefined) { famSeed(S.settings); setTimeout(save, 0); }   // trips made before the family was set up
function bookUrl(h) { const cid = h.city || cur()?.id, i0 = dayIndexOfCity(cid), c = cities().find(x => x.id === cid) || cur(), ds = tripDates(); const ci = ds[i0] || S.settings.startDate;
  const co = isoDay(new Date(new Date(ci + 'T00:00:00Z').getTime() + nightsOf(c) * 864e5)); return aff('booking', `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(h.name + ', ' + (c?.name || ''))}&checkin=${ci}&checkout=${co}${famBookingParty()}&no_rooms=1${bookingFilters()}`); }
// ---- hotel prices: dated links to compare sites (always), live prices from Amova's server (when its hotel-rates key is set) ----
function stayOf(h) { const cid = h.city || cur()?.id, c = cities().find(x => x.id === cid) || cur(), ds = tripDates(), ci = ds[dayIndexOfCity(cid)] || S.settings.startDate, n = nightsOf(c) || 1;
  return { c, ci, co: ci ? isoDay(new Date(new Date(ci + 'T00:00:00Z').getTime() + n * 864e5)) : '', n, ad: adultCount() }; }
function compareLinks(h) { const { c, ci, co, ad } = stayOf(h), q = encodeURIComponent(h.name + ', ' + (c?.name || '')), d = ci ? new Date(ci + 'T12:00:00Z').toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) + ' to ' + new Date(co + 'T12:00:00Z').toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  return [['Booking.com', bookUrl(h)], ['Expedia', aff('expedia', `https://www.expedia.com/Hotel-Search?destination=${q}&startDate=${ci}&endDate=${co}&adults=${ad}&rooms=1`)], ['Hotels.com', aff('hotels', `https://www.hotels.com/Hotel-Search?destination=${q}&startDate=${ci}&endDate=${co}&adults=${ad}&rooms=1`)], ['Trip.com', aff('trip', `https://www.trip.com/hotels/list?keyword=${q}&checkin=${ci}&checkout=${co}&adult=${ad}`)],
    ['Agoda', `https://www.agoda.com/search?textToSearch=${q}&checkIn=${ci}&checkOut=${co}&adults=${ad}&rooms=1`], ['Google Hotels', `https://www.google.com/travel/search?q=${encodeURIComponent(h.name + ' ' + (c?.name || '') + (d ? ' ' + d : ''))}`]]; }
var CURR = { CA: 'CAD', US: 'USD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', CH: 'CHF', JP: 'JPY', IN: 'INR', AE: 'AED', SE: 'SEK', NO: 'NOK', DK: 'DKK', MX: 'MXN', TR: 'TRY' }; var EURO = /^(AT|BE|CY|DE|EE|ES|FI|FR|GR|HR|IE|IT|LT|LU|LV|MT|NL|PT|SI|SK)$/;
function myCurrency() { try { const c = localStorage.getItem('amova.currency'); if (c && typeof FX !== 'undefined' && FX[c]) return c; } catch (e) {} if (S.settings.currency) return S.settings.currency; const r = (navigator.language || 'en-CA').split('-')[1]?.toUpperCase() || 'CA'; if (!CURR) return 'CAD'; return CURR[r] || (EURO.test(r) ? 'EUR' : 'USD'); }
function money(v, c) { try { return new Intl.NumberFormat(typeof LOC !== 'undefined' ? LOC : undefined, { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(v); } catch (e) { return Math.round(v) + ' ' + c; } }   // function declaration: hoisted, so early callers (hotelPrefText at start-up) work
async function hotelRates(cid, force) {
  const H = S.hotelBy?.[cid]; if (!H?.list?.length || !navigator.onLine) return; const c = picksCentre(), st = stayOf({ city: cid });
  const key = [c.lat.toFixed(3), c.lng.toFixed(3), st.ci, st.co, st.ad, myCurrency()].join('|'); if (!force && H.rateKey === key) return;
  try { const j = await (await fetchT(API + '/hotel-rates', 15000, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: c.lat, lng: c.lng, checkin: st.ci, checkout: st.co, adults: st.ad, currency: myCurrency(), country: (navigator.language || '').split('-')[1]?.toUpperCase() || '' }) })).json();
    H.rateKey = key; H.rated = !!j.enabled; if (!j.enabled || !Array.isArray(j.hotels)) return save();
    const at = Date.now(), n = st.n;
    H.list.forEach(h => delete h.rate);
    j.hotels.forEach(r => { const rate = r.available ? { total: r.total, cur: r.cur || j.currency, night: r.total / n, refundable: !!r.refundable, at } : { none: true, at };
      const h = H.list.find(y => sameName(y.name, r.name) || (r.lat && Core.hav(y, r) < 70));
      if (h) { h.rate = rate; if (r.img && (!h.img || /arcgis/.test(h.img)) && Core.hav(h, r) < 250) h.img = r.img; } else if (r.available && r.lat) H.list.push({ name: r.name, lat: r.lat, lng: r.lng, kind: 'hotel', stars: r.stars || 0, web: '', img: r.img || '', d: Core.hav(c, r), walk: Math.round(Core.hav(c, r) * 1.3 / 75), score: (r.stars || 0) * 2 - Core.hav(c, r) / 400, rate }); });
    save(); if (cur()?.id === cid && S.step === 'stay') { renderStay(); drawStay(); }
  } catch (e) {}
}
function rateLine(x) { const r = x.rate; if (!r) return '<div class="hnoprice"><span>Price on partner sites — tap Compare prices</span></div>';
  if (r.none) return '<div class="hrate none"><span>No rooms left for your dates</span></div>';
  return `<div class="hrate"><b>${money(r.night, r.cur)}</b> <span>per night</span> <small>· ${money(r.total, r.cur)} <span>total</span></small>${r.refundable ? ' <em>Free cancellation</em>' : ''}</div>`; }
let cmpOpen = '';   // the hotel whose price comparison is open (by name, so it stays put when the list re-sorts)
const KIND = { hotel: 'Hotel', guest_house: 'Guesthouse', hostel: 'Hostel', apartment: 'Apartment' };
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
function hotelCard(x, i, sel) {
  if (x.airbnb) return `<div class="hcard abase sel"><div class="abh">${ABNB}<div class="abm"><b>${esc(x.name)}</b><small>${esc(x.addr || 'Your base')}</small></div><span class="mainb">Your base</span></div><div class="hbtns"><a class="mini" target="_blank" rel="noopener" href="https://www.airbnb.com/trips">Trip details ↗</a></div></div>`;
  const bg = x.img ? `background-image:url('${esc(x.img)}')!important` : aerial(x.lat, x.lng);
  return `<div class="hcard ${sel ? 'sel' : ''}" data-h="${i}"><div class="himg" style="${bg}">${x.img ? '' : '<span class="hpinc"></span><span class="haer">Aerial view</span>'}${x.stars ? `<span class="hstar">${'★'.repeat(Math.round(x.stars))}</span>` : ''}${sel ? '<span class="hsel">Your base</span>' : ''}</div>
    <div class="hb"><b>${esc(x.name)}</b><small>${KIND[x.kind] || 'Stay'}${x.area ? ' · ' + esc(x.area) : ''}${x.brand && x.brand !== x.name ? ' · ' + esc(x.brand) : ''}</small>
    ${x.rating ? `<div class="smeta" style="margin-top:4px">${stars(x.rating)}${x.reviewsN ? `<span>(${x.reviewsN.toLocaleString()} reviews)</span>` : ''}${x.price ? `<span>· ${x.price}</span>` : ''}</div>` : ''}
    ${x.reviews?.[0]?.text ? `<p class="rev">“${esc(x.reviews[0].text.slice(0, 140))}${x.reviews[0].text.length > 140 ? '…' : ''}” <span>— ${esc(x.reviews[0].who)}</span></p>` : ''}
    <div class="hchips"><span>🚶 ~${Math.max(1, x.lat != null ? walkToPicks(x) : x.walk || 1)} min to your picks</span>${x.wifi ? '<span>📶 Wi-Fi</span>' : ''}${x.access ? '<span>♿ Accessible</span>' : ''}${famParty().some(isPet) && x.pets ? (x.pets === 'yes' ? '<span>🐾 Pets welcome</span>' : '<span>🐾 No pets</span>') : ''}${x.rooms ? `<span>🛏️ ${x.rooms} rooms</span>` : ''}</div>
    ${hotelFits(x) ? '<span class="hfit">✓ Fits your preferences</span>' : ''}${(b => b ? b.ok ? '<span class="hfit">💰 <span>Within your budget</span></span>' : `<span class="hfit over">💰 <span>Over budget by</span> ${money(b.by, myCurrency())} <span>a night</span></span>` : '')(hotelBud(x))}
    ${rateLine(x)}
    <div class="hbtns"><a class="mini" target="_blank" rel="noopener" href="${bookUrl(x)}">Book ↗</a><button class="mini" data-cmp="${esc(x.name)}" aria-expanded="${cmpOpen === x.name}">Compare prices</button>${x.gurl ? `<a class="mini" target="_blank" rel="noopener" href="${esc(x.gurl)}">Reviews</a>` : ''}${x.web ? `<a class="mini" target="_blank" rel="noopener" href="${esc(webUrl(x.web))}">Website</a>` : ''}<button class="mini teal" data-base="${i}">${sel ? 'Chosen ✓' : 'Stay here'}</button></div>
    ${cmpOpen === x.name ? `<div class="hcmp">${compareLinks(x).map(([n, u]) => `<a target="_blank" rel="noopener sponsored" href="${esc(u)}">${n} ↗</a>`).join('')}${affOn() ? AFF_NOTE : ''}<small>Opens each site with your dates and ${stayOf(x).ad} ${stayOf(x).ad === 1 ? 'guest' : 'guests'}</small></div>` : ''}</div></div>`;
}
function renderStay() {
  cityTabs('#stCities', () => refresh(true));
  { const cid = cur()?.id, H = HB(); if (cid && H?.list?.length && !PHOTO_TRY[cid] && H.list.some(h => !h.img || /arcgis/.test(h.img))) { PHOTO_TRY[cid] = 1; setTimeout(() => hotelPhotos(cid), 0); } }
  $('#stTitle').innerHTML = cities().length > 1 ? `Where will you stay in ${esc(cur()?.name)}?` : 'Where will you stay?';
  const base = basesC().filter(b => !b.temp)[0], H = HB(); let h = airbnbCard(base);
  const isBase = x => base && !base.airbnb && (Core.hav(base, x) < 60 || base.name.toLowerCase() === (x.name || '').toLowerCase());
  if (base && !(H?.list || []).some(isBase)) h += hotelCard({ ...base, kind: 'hotel', walk: 0, img: base.img || '' }, -1, true);
  h += (hotelPrefSet() ? `<div class="prefnote" style="font-size:13px;color:var(--soft);margin:2px 0 6px">Your preferences: ${esc(hotelPrefText())} · <a href="#" data-editpref>Edit</a></div>` : '') + `<div class="chips" style="margin-top:4px">${[['all', 'Recommended'], ...(hotelPrefSet() ? [['mine', 'Fits my preferences']] : []), ['lux', '4★ and up'], ['budget', 'Budget'], ['near', 'Closest'], ...((H?.list || []).some(x => x.rate?.night) ? [['cheap', 'Cheapest']] : [])].map(([k, n]) => `<button class="pill sm ${hFilter === k ? 'on' : ''}" data-hf="${k}">${n}</button>`).join('')}</div>`;
  if (!H) h += '<div class="skel" style="height:220px;margin-bottom:12px"></div>'.repeat(3);
  else if (!H.list.length) h += hotelsLoading ? '<div class="skel" style="height:220px;margin-bottom:12px"></div>'.repeat(2) : `<div class="warn">Hotel listings are busy right now. <a href="#" data-hretry>Try again</a> — or search your hotel above.</div>`;
  else {
    let L = H.list.map((x, i) => ({ x, i }));
    if (hotelPrefSet() && hFilter === 'all') L = L.slice().sort((a, b) => hotelFits(b.x) - hotelFits(a.x));
    if (+S.settings.budget && hFilter === 'all') L = L.slice().sort((a, b) => (hotelBud(b.x)?.ok ? 1 : 0) - (hotelBud(a.x)?.ok ? 1 : 0)); if (hFilter === 'mine') L = L.filter(o => hotelFits(o.x)); if (hFilter === 'lux') L = L.filter(o => o.x.stars >= 4); if (hFilter === 'budget') L = L.filter(o => /hostel|guest_house|apartment/.test(o.x.kind) || (o.x.stars && o.x.stars <= 3)); if (hFilter === 'near') L = L.slice().sort((a, b) => a.x.walk - b.x.walk); if (hFilter === 'cheap') L = L.filter(o => o.x.rate?.night).sort((a, b) => a.x.rate.night - b.x.rate.night);
    h += L.length ? L.slice(0, 12).map(o => hotelCard(o.x, o.i, isBase(o.x))).join('') : '<p style="color:var(--soft)">Nothing matches — try another filter, or search above.</p>';
  }
  $('#stayList').innerHTML = h; bpStay();
}
let hotelMk = {}, hiIdx = -1;
function hiHotel(i, open) {   // highlight one hotel on both the list and the map
  if (hiIdx === i && !open) return; hiIdx = i;
  Object.entries(hotelMk).forEach(([k, m]) => m.getElement().classList.toggle('hl', +k === i));
  $$('.hcard').forEach(c => c.classList.toggle('hl', +c.dataset.h === i));
  if (i < 0) { pinHideSoon(); return; } const x = HB()?.list?.[i]; if (!x || !map) return;
  pinShow(hotelInfo(x, basesC().some(b => sameName(b.name, x.name)) ? 'Your base' : 'Tap to see it in the list'));
  const b = map.getBounds(); if (open || !b.contains([x.lng, x.lat])) map.easeTo({ center: [x.lng, x.lat], zoom: Math.max(map.getZoom(), 15), padding: pad(), duration: 500 });
}
function setBase(x) {
  const cid = cur()?.id; if (!x.airbnb) memLearn('hotel', { stars: +x.stars || 0, night: x.rate && !x.rate.none ? Math.round(x.rate.night || 0) : 0, cur: x.rate?.cur || myCurrency() }); S.places = S.places.filter(p => !(p.type === 'base' && p.city === cid)); addPlace({ name: x.name, lat: x.lat, lng: x.lng, type: 'base', emoji: '🏠', img: x.img || '', city: cid });
  changed(); renderStay(); drawStay(); renderFoot(); toast('🏠 ' + x.name + ' is your base');
}
$('#stayList').addEventListener('input', e => { if (e.target.id === 'abAddr') abDraft.addr = e.target.value; if (e.target.id === 'abName') abDraft.name = e.target.value; });
$('#stayList').addEventListener('click', e => {
  if (e.target.closest('[data-abopen]')) { abDraft.open = true; renderStay(); $('#abAddr')?.focus(); return; }
  if (e.target.closest('#abSave')) { addAirbnb(); return; }
  if (e.target.closest('[data-abcancel]')) { abDraft.open = false; renderStay(); return; }
  const f = e.target.closest('[data-hf]'); if (f) { hFilter = f.dataset.hf; renderStay(); return; }
  if (e.target.closest('[data-editpref]')) { e.preventDefault(); openPrefs('hotel'); return; }
  const cm = e.target.closest('[data-cmp]'); if (cm) { cmpOpen = cmpOpen === cm.dataset.cmp ? '' : cm.dataset.cmp; renderStay(); return; }
  if (e.target.closest('[data-hretry]')) { e.preventDefault(); delete S.hotelBy[cur().id]; loadHotels(true); renderStay(); return; }
  const b = e.target.closest('[data-base]'); if (b) { if (+b.dataset.base >= 0) setBase(HB().list[+b.dataset.base]); return; }
  const r = e.target.closest('[data-h]'); if (r && !e.target.closest('a,button') && +r.dataset.h >= 0) hiHotel(+r.dataset.h, true);
});
$('#stayList').addEventListener('mouseover', e => { const c = e.target.closest('.hcard'); if (c && +c.dataset.h >= 0 && matchMedia('(hover:hover)').matches) hiHotel(+c.dataset.h); });
$('#stayList').addEventListener('mouseleave', () => hiHotel(-1));
let hT; $('#hq').addEventListener('input', e => { clearTimeout(hT); const v = e.target.value.trim(); if (v.length < 3) return $('#hqDrop').style.display = 'none';
  hT = setTimeout(async () => { try { const r = await photon(v); $('#hqDrop')._r = r; $('#hqDrop').innerHTML = r.map((x, i) => `<div data-i="${i}">🏠 <b>${esc(x.name)}</b> <small>${esc(x.sub)}</small></div>`).join(''); $('#hqDrop').style.display = 'block'; } catch (err) {} }, 300); });
$('#hqDrop').onclick = e => { const d = e.target.closest('[data-i]'); if (!d) return; $('#hqDrop').style.display = 'none'; $('#hq').value = ''; setBase($('#hqDrop')._r[+d.dataset.i]); };
function drawStay() {
  if (!map || S.step !== 'stay') return; clearMk('sugg'); clearMk('pick'); clearMk('plan'); clearMk('hotel'); clearMk('cafe'); setData('route', fc([]));
  stopsC().forEach(p => pinPrev(addMk('pick', p.lat, p.lng, '❤', 'pick', 'width:22px;height:22px;font-size:10px', () => pinShow(placeInfo(p, 'Saved to your trip')), p.name), () => placeInfo(p, 'Saved to your trip')));
  hotelMk = {}; (HB()?.list || []).forEach((x, i) => { const m = addMk('hotel', x.lat, x.lng, x.stars ? Math.round(x.stars) + '★' : '🛏', 'hotel hpin', '', () => { hiHotel(i, true); document.querySelector(`.hcard[data-h="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }); if (m) { hotelMk[i] = m; m.getElement().addEventListener('mouseenter', () => hiHotel(i)); m.getElement().addEventListener('mouseleave', () => hiHotel(-1)); } });
  basesC().filter(b => !b.temp).forEach(b => pinPrev(addMk('hotel', b.lat, b.lng, '🏠', 'home', '', () => pinShow(baseInfo(b)), b.name), () => baseInfo(b)));
}

// ================= PLAN =================
function planHash() { return JSON.stringify([S.places.map(p => [p.id, p.lat, p.lng, p.type, p.duration, p.priority, p.open, p.close, p.fixed, p.pin, !!p.skip]), ['mode', 'modes', 'stamina', 'dayStart', 'dayEnd', 'breakEvery', 'breakDur', 'lunch', 'lunchStart', 'lunchEnd', 'lunchDur', 'startDate', 'dinnerStart', 'restDur', 'famOn', 'walkCap'].map(k => S.settings[k]), cities().map(c => [c.id, nightsOf(c)]), S.legs, S.inbound || null]); }
function changed() { save(); }
async function getMatrix() {
  const pts = S.places, mode = S.settings.mode, key = mode + modes().join() + walkMax() + '|' + pts.map(p => p.lat.toFixed(5) + ',' + p.lng.toFixed(5)).join(';');
  if (S.matrix && S.matrix.key === key) return S.matrix;
  const m = Core.estimateMatrix(pts, mode); let src = 'est'; const groups = {};
  pts.forEach((p, i) => (groups[p.city || '_'] ||= []).push(i));
  await Promise.all(Object.values(groups).filter(g => g.length >= 2 && g.length <= 100).map(async g => { try {
    const j = await osrmGet(mode, `/table/v1/driving/${g.map(i => pts[i].lng + ',' + pts[i].lat).join(';')}?annotations=duration,distance`, 25000);
    if (j.code === 'Ok') { g.forEach((a, x) => g.forEach((b, y) => { const v = j.durations[x][y], d = j.distances?.[x]?.[y]; if (v != null) m.dur[a][b] = v; if (d != null) m.dist[a][b] = d; })); src = 'road'; } } catch (e) {} }));
  m.tr = m.dur.map(r => r.map(() => 0)); m.lm = m.dur.map(r => r.map(() => mode === 'foot' ? 'walk' : 'drive'));
  m.dur = m.dur.map((r, i) => r.map((v, k) => { if (i === k) return v; const L = mode === 'foot' ? pickLeg(v, m.dist[i][k]) : pickLeg(Infinity, m.dist[i][k], v); m.lm[i][k] = L.mode; if (L.mode !== 'walk') m.tr[i][k] = 1; return L.sec; }));
  m.key = key; m.src = src; S.matrix = m; return m;
}
// long walks (> 35 min) are assumed to be done by metro/bus/taxi instead
const STAMINA = { easy: { e: '🐢', n: 'Easy', walk: 20, note: 'short walks' }, moderate: { e: '🙂', n: 'Moderate', walk: 35, note: '~10 km a day' }, strong: { e: '💪', n: 'Strong', walk: 55, note: 'happy to walk' } };
const walkMax = () => Math.min((STAMINA[S.settings.stamina] || STAMINA.moderate).walk, S.settings.famOn && +S.settings.walkCap || 99);
const MODES_T = { walk: { e: '🚶', n: 'walk' }, metro: { e: '🚇', n: 'metro' }, bus: { e: '🚌', n: 'bus' }, taxi: { e: '🚕', n: 'taxi' }, uber: { e: '🚘', n: 'Uber' }, drive: { e: '🚗', n: 'drive' } };
const modes = () => { const m = S.settings.modes; return Array.isArray(m) && m.length ? m : S.settings.mode === 'car' ? ['drive'] : ['walk', 'metro', 'bus', 'taxi', 'uber']; };
// best way for one hop, from the walking time/distance (or driving time when walking isn't allowed)
function pickLeg(sec, dist, carSec) {
  const m = modes(), car = carSec ?? (180 + dist / 8.5), walkOk = m.includes('walk') && sec <= walkMax() * 60;
  if (walkOk) return { mode: 'walk', sec };
  const c = [];
  if (m.includes('metro') && dist > 1200) c.push({ mode: 'metro', sec: 420 + 240 + dist / 9, pen: 0 });
  if (m.includes('bus') && dist > 700) c.push({ mode: 'bus', sec: 240 + 360 + dist / 5.5, pen: 60 });
  if (m.includes('taxi')) c.push({ mode: 'taxi', sec: 300 + car, pen: 420 });
  if (m.includes('uber')) c.push({ mode: 'uber', sec: 360 + car, pen: 300 });
  if (m.includes('drive')) c.push({ mode: 'drive', sec: 300 + car, pen: 120 });
  if (m.includes('walk')) c.push({ mode: 'walk', sec, pen: (sec - walkMax() * 60) * 1.5 });
  if (!c.length) return { mode: 'walk', sec };
  return c.sort((a, b) => (a.sec + a.pen) - (b.sec + b.pen))[0];
}
const transitAdj = (sec, dist) => pickLeg(sec, dist).sec;
const isTr = (from, to) => from >= 0 && S.matrix?.tr?.[from]?.[to] === 1;
const legMode = (from, to) => from >= 0 && S.matrix?.lm?.[from]?.[to] || (S.settings.mode === 'foot' ? 'walk' : 'drive');
function buildCtx() {
  const st = S.settings, s = { breakEvery: +st.breakEvery || 0, breakDur: +st.breakDur || 0, lunch: !!st.lunch, lunchStart: Core.toMin(st.lunchStart) ?? 720, lunchEnd: Core.toMin(st.lunchEnd) ?? 870, lunchDur: +st.lunchDur || 60,
    dinner: st.dinner !== false, dinnerStart: Core.toMin(st.dinnerStart) ?? 1140, dinnerDur: +st.dinnerDur || 75, restDur: st.famOn ? +st.restDur || 0 : 0 };
  const stp = []; S.places.forEach((p, i) => { if (p.type === 'base') return; const fx = Core.toMin(p.fixed), op = Core.toMin(p.open);
    stp.push({ id: p.id, idx: i, dur: Math.max(5, +p.duration || 60), es: fx != null ? Math.max(fx, op ?? 0) : op, ls: fx != null ? fx + 15 : null, lf: Core.toMin(p.close) ?? (fx == null ? ({ museum: 18 * 60, church: 18 * 60 + 30 })[p.cat] ?? null : null), must: p.priority === 'must', pin: p.pin === '' || p.pin == null ? null : +p.pin });
    const st0 = stp[stp.length - 1], byDay = {}, closed = []; tripDates().forEach((ds, di) => { if (p.city && dayCity(di)?.id !== p.city) return; const h = hoursFor(p, ds); if (!h) return;   // per-day hours (AT-03): closed days are never planned, open times are respected
      if (h.closed) { if (String(p.pin) !== String(di)) closed.push(di); return; } const es = fx != null ? Math.max(fx, h.open) : h.open, lf = h.close >= 1440 ? null : h.close, ls = fx != null ? fx + 15 : h.last ?? (lf != null ? lf - Math.min(60, st0.dur) : null);
      byDay[di] = { es, lf, ls }; });
    if (closed.length) st0.closed = closed; if (Object.keys(byDay).length) st0.byDay = byDay; });
  return { dur: S.matrix.dur, dist: S.matrix.dist, stops: stp, s };
}
const activeKeys = ctx => ctx.stops.map((s, k) => k).filter(k => !pById(ctx.stops[k].id)?.skip);
function travelFor(di) {
  if (di === 0) { let I = S.inbound, c = dayCity(0); if (!I || !c || !I.hub || I.mode === 'car' || (I.date && I.date !== tripDates()[0])) return null; I = { ...I, arr: I.arr ?? 720 }; const B = baseOf(c.id), M = MODES[I.mode] || MODES.flight;
    const tB = B ? xferMin(I.hub, B) : 30, atHotel = I.arr + M.after + tB;
    return { inbound: true, L: { mode: I.mode, M, dur: I.dep != null ? I.arr - I.dep : 0, no: I.no }, from: { name: I.fromName }, to: c, A: null, B, ha: null, hb: I.hub, tA: 0, tB, dep: I.dep ?? I.arr, arr: I.arr, leave: I.arr, atHotel, ready: atHotel + 20 }; } const c = dayCity(di), p = dayCity(di - 1); if (!c || !p || c.id === p.id) return null;
  const L = legFor(c), A = baseOf(p.id), B = baseOf(c.id), car = L.mode === 'car';
  const ha = car ? null : hubOf(p, L.mode, 'fromHub', S.legs[c.id]), hb = car ? null : hubOf(c, L.mode, 'toHub', S.legs[c.id]);
  const taxi = (x, y) => x && y ? Math.max(5, Math.round(Core.estimate(x, y, 'car').dur / 60)) : 25;
  const dep = Core.toMin(L.dep) ?? 570, tA = car ? 0 : taxi(A, ha), tB = car ? 0 : taxi(hb, B);
  const leave = dep - L.M.before - tA, arr = dep + L.dur, atHotel = arr + L.M.after + tB; L.no = S.legs[c.id]?.no;
  return { L, from: p, to: c, A, B, ha, hb, tA, tB, dep, arr, leave, atHotel, ready: atHotel + 20 };
}
function buildDays() { const dS = Core.toMin(S.settings.dayStart) ?? 540, dE = Core.toMin(S.settings.dayEnd) ?? 1200;
  return tripDates().map((ds, di) => { const c = dayCity(di), tv = travelFor(di); let start = dS; if (tv) start = Math.min(dE, Math.max(dS, tv.ready));
    let end = dE, out = null; const O = S.outbound;
    if (di === tripDates().length - 1 && O?.hub && O.mode !== 'car' && O.dep != null && (!O.date || O.date === ds)) { const M = MODES[O.mode] || MODES.flight, B = baseOf(c?.id), car = B ? xferMin(B, O.hub) : 40;
      const leave = O.dep - M.before - car, far = Core.hav(B || c, O.hub) > 60000; if (leave < dS - 90 || far) out = { O, M, B, car, leave, far, impossible: leave < dS - 90 };
      if (!out?.impossible) { end = Math.max(start + 60, Math.min(dE, leave - 15)); out = { O, M, B, car, leave, far }; } }
    return { date: ds, di, city: c?.id, baseIdx: S.places.findIndex(p => p.type === 'base' && p.city === c?.id), start, end, travel: tv, out }; }); }
let planDay = 0;
const PL = () => S.plans[0];

// ================= opening hours (OpenStreetMap, free) =================
// Before planning, Amova looks up each stop's opening hours. They set the visit window, and the plan warns when a stop is closed that day.
const OHD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
function ohDay(oh, date) {           // → {closed:true} | {open, close} (minutes) | null when unknown
  if (!oh || !date) return null; if (/24\/7/.test(oh)) return { open: 0, close: 1440 };
  const wd = new Date(date + 'T12:00:00Z').getUTCDay(); let res = null;
  for (const rule of oh.split(';').map(x => x.trim()).filter(Boolean)) {
    if (/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|PH|SH|week|easter)\b/.test(rule)) continue;   // seasonal and holiday rules: not read
    const m = rule.match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?,?\s*)+)?\s*(.*)$/); if (!m) continue; const days = (m[1] || '').replace(/\s/g, ''), times = m[2].trim();
    let applies = !days; if (days) for (const part of days.split(',').filter(Boolean)) { const [a, b] = part.split('-'); const ia = OHD.indexOf(a), ib = b ? OHD.indexOf(b) : ia; if (ia < 0) continue; if (ia <= ib ? wd >= ia && wd <= ib : wd >= ia || wd <= ib) applies = true; }
    if (!applies) continue;
    if (/^(off|closed)/i.test(times)) { res = { closed: true }; continue; }
    const sp = [...times.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)].map(t => [+t[1] * 60 + +t[2], (+t[3] * 60 + +t[4]) || 1440]); if (!sp.length) continue;
    res = { open: Math.min(...sp.map(x => x[0])), close: Math.max(...sp.map(x => x[1] > x[0] ? x[1] : 1440)) };
  }
  return res;
}
async function fetchHours() {
  const need = S.places.filter(p => p.type !== 'base' && !p.ohChk).slice(0, 60); if (!need.length) return;
  const q = `[out:json][timeout:15];(${need.map(p => `nwr(around:70,${p.lat.toFixed(5)},${p.lng.toFixed(5)})["opening_hours"]["name"];`).join('')});out center tags 400;`;
  let el = []; try { el = await overpassFast(q, 9000); } catch (e) { return; }
  const words = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 3);
  const ds = tripDates();
  for (const p of need) { p.ohChk = 1; const pw = words(p.name);
    const best = el.map(x => ({ x, d: Core.hav(p, { lat: x.lat ?? x.center?.lat, lng: x.lon ?? x.center?.lon }) })).filter(o => isFinite(o.d) && o.d < 80 && (o.d < 25 || words(o.x.tags.name + ' ' + (o.x.tags['name:en'] || '')).some(w => pw.includes(w)))).sort((a, b) => a.d - b.d)[0];
    if (!best) continue; p.oh = String(best.x.tags.opening_hours).slice(0, 200);
    if (!p.open && !p.close) { const hs = ds.map(d => ohDay(p.oh, d)).filter(h => h && !h.closed); if (hs.length) { p.open = Core.fmt(Math.min(...hs.map(h => h.open))); const c = Math.max(...hs.map(h => h.close)); p.close = c >= 1440 ? '' : Core.fmt(c); p.ohAuto = 1; } } }
  save();
}
// Curated opening hours for the best-known sights (review AT-03). Typical hours; the stop links to the official site to check.
// d: weekdays closed (0 = Sunday), o/c: open/close, last: last entry, hol: closed on these MM-DD, lastSun: open only the last Sunday of the month (o2/c2 that day)
const HOURS = [
  { re: /^(vatican museums|sistine chapel|musei vaticani)$/i, d: [0], lastSun: { o: '09:00', c: '14:00', last: '12:30' }, o: '08:00', c: '19:00', last: '17:00', hol: ['01-01', '01-06', '02-11', '03-19', '05-01', '06-29', '08-14', '08-15', '11-01', '12-08', '12-25', '12-26'], easterMon: true, url: 'https://www.museivaticani.va' },
  { re: /^st\.? peter'?s basilica$/i, o: '07:00', c: '19:00', url: 'https://www.basilicasanpietro.va' },
  { re: /^(uffizi|uffizi gallery)$/i, d: [1], o: '08:15', c: '18:30', last: '17:30', url: 'https://www.uffizi.it' },
  { re: /^(galleria dell'accademia|accademia gallery)$/i, d: [1], o: '08:15', c: '18:50', last: '18:20', url: 'https://www.galleriaaccademiafirenze.it' },
  { re: /^(palazzo pitti|pitti palace)$/i, d: [1], o: '08:15', c: '18:30', last: '17:30', url: 'https://www.uffizi.it/en/pitti-palace' },
  { re: /^(galleria borghese|borghese gallery)$/i, d: [1], o: '09:00', c: '19:00', last: '17:00', url: 'https://galleriaborghese.beniculturali.it' },
  { re: /^castel sant'angelo$/i, d: [1], o: '09:00', c: '19:30', last: '18:30', url: 'https://castelsantangelo.cultura.gov.it' },
  { re: /^(colosseum|roman forum|palatine hill)$/i, o: '08:30', c: '19:00', last: '18:00', hol: ['01-01', '12-25'], url: 'https://colosseo.it' },
  { re: /^pantheon(, rome)?$/i, o: '09:00', c: '19:00', last: '18:30', url: 'https://www.pantheonroma.com' },
  { re: /^capitoline museums$/i, o: '09:30', c: '19:30', last: '18:30', url: 'https://www.museicapitolini.org' },
  { re: /^(palazzo vecchio)$/i, o: '09:00', c: '19:00', url: 'https://www.musefirenze.it' },
  { re: /^(louvre|musée du louvre)$/i, d: [2], o: '09:00', c: '18:00', last: '17:00', url: 'https://www.louvre.fr' },
  { re: /^musée d'orsay$/i, d: [1], o: '09:30', c: '18:00', last: '17:00', url: 'https://www.musee-orsay.fr' },
  { re: /^musée de l'orangerie$/i, d: [2], o: '09:00', c: '18:00', last: '17:15', url: 'https://www.musee-orangerie.fr' },
  { re: /^musée rodin$/i, d: [1], o: '10:00', c: '18:30', last: '17:45', url: 'https://www.musee-rodin.fr' },
  { re: /^palais garnier$/i, o: '10:00', c: '17:00', last: '16:15', url: 'https://www.operadeparis.fr' },
  { re: /^sainte-chapelle$/i, o: '09:00', c: '19:00', last: '18:20', url: 'https://www.sainte-chapelle.fr' },
  { re: /^conciergerie$/i, o: '09:30', c: '18:00', last: '17:30', url: 'https://www.paris-conciergerie.fr' },
  { re: /^panthéon$/i, o: '10:00', c: '18:30', last: '17:45', url: 'https://www.paris-pantheon.fr' },
  { re: /^arc de triomphe$/i, o: '10:00', c: '22:30', last: '21:45', url: 'https://www.paris-arc-de-triomphe.fr' },
  { re: /^eiffel tower$/i, o: '09:30', c: '23:00', last: '22:15', url: 'https://www.toureiffel.paris' },
  { re: /^les invalides$/i, o: '10:00', c: '18:00', last: '17:30', url: 'https://www.musee-armee.fr' },
  { re: /^centre pompidou$/i, gone: 'Closed for renovation until 2030', url: 'https://www.centrepompidou.fr' },
  { re: /^westminster abbey$/i, d: [0], o: '09:30', c: '15:30', url: 'https://www.westminster-abbey.org' },
  { re: /^tower of london$/i, o: '09:00', c: '17:30', last: '17:00', url: 'https://www.hrp.org.uk/tower-of-london' },
  { re: /^british museum$/i, o: '10:00', c: '17:00', url: 'https://www.britishmuseum.org' },
  { re: /^national gallery$/i, o: '10:00', c: '18:00', url: 'https://www.nationalgallery.org.uk' },
  { re: /^rijksmuseum$/i, o: '09:00', c: '17:00', url: 'https://www.rijksmuseum.nl' },
  { re: /^van gogh museum$/i, o: '09:00', c: '18:00', url: 'https://www.vangoghmuseum.nl' },
  { re: /^sagrada fam[íi]lia$/i, o: '09:00', c: '19:00', last: '18:00', url: 'https://sagradafamilia.org' },
  { re: /^topkap[ıi] palace$/i, d: [2], o: '09:00', c: '18:00', last: '17:00', url: 'https://muze.gov.tr' },
  { re: /^dolmabah[çc]e palace$/i, d: [1], o: '09:00', c: '18:00', last: '17:00', url: 'https://www.millisaraylar.gov.tr' },
  { re: /^grand bazaar$/i, d: [0], o: '08:30', c: '19:00', url: 'https://www.kapalicarsi.com.tr' },
  { re: /^st\.? mark'?s basilica$/i, o: '09:30', c: '17:15', url: 'https://www.basilicasanmarco.it' },
  { re: /^doge'?s palace$/i, o: '09:00', c: '18:00', last: '17:00', url: 'https://palazzoducale.visitmuve.it' },
  { re: /^(jer[óo]nimos monastery|bel[ée]m tower)$/i, d: [1], o: '09:30', c: '18:00', last: '17:30', url: 'https://www.museusemonumentos.pt' },
  { re: /^metropolitan museum of art$/i, d: [3], o: '10:00', c: '17:00', url: 'https://www.metmuseum.org' },
  { re: /^tokyo national museum$/i, d: [1], o: '09:30', c: '17:00', last: '16:30', url: 'https://www.tnm.jp' } ];
const hoursRule = p => HOURS.find(h => h.re.test(String(p?.name || '').trim()));
function easterMonday(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, mo - 1, da + 1)).toISOString().slice(0, 10); }
const isItFr = p => /\b(Italy|Italia|France)\b/i.test(cities().find(c => c.id === p?.city)?.sub || '');
// → {closed:true} | {open, close, last} (minutes) | null; src: 'curated' | 'osm' | 'guess'
function hoursFor(p, date) {
  if (!p || !date) return null; const r = hoursRule(p), wd = new Date(date + 'T12:00:00Z').getUTCDay(), md = date.slice(5);
  if (r) { if (r.gone) return { closed: true, src: 'curated' };
    if (r.hol?.includes(md) || (r.easterMon && date === easterMonday(+date.slice(0, 4)))) return { closed: true, src: 'curated' };
    if (r.lastSun && wd === 0) { const nx = new Date(Date.parse(date + 'T12:00:00Z') + 7 * 864e5); return nx.getUTCMonth() !== new Date(date + 'T12:00:00Z').getUTCMonth() ? { open: Core.toMin(r.lastSun.o), close: Core.toMin(r.lastSun.c), last: Core.toMin(r.lastSun.last), src: 'curated' } : { closed: true, src: 'curated' }; }
    if (r.d?.includes(wd)) return { closed: true, src: 'curated' };
    if (ohDay(p.oh, date)?.closed) return { closed: true, src: 'osm' };   // never plan a visit on a day any source says it's closed
    return { open: Core.toMin(r.o), close: Core.toMin(r.c), last: r.last ? Core.toMin(r.last) : null, src: 'curated' }; }
  const o = ohDay(p.oh, date); if (o) return { ...o, src: 'osm' };
  if (p.cat === 'museum' && !p.open && !p.close) return isItFr(p) && wd === 1 ? { closed: true, src: 'guess' } : { open: 570, close: 1020, src: 'guess' };   // unknown museum hours: a safe window, and no Mondays in Italy/France
  return null;
}
const hoursChecked = p => !!(hoursRule(p) || p.oh || p.fixed || p.open || p.close || p.type === 'base' || !/^(museum|church|landmark|kids)$/.test(p.cat || 'landmark'));
const closedOn = (p, di) => { if (!p) return false; const h = hoursFor(p, tripDates()[di]); return !!h?.closed; };
async function ensurePlan() {
  if (S.plans && S.planHash === planHash() && PL().days.length === tripDates().length) return true;
  if (!stops().length) { $('#planOut').innerHTML = `<h2>Your days</h2><p style="color:var(--soft)">Pick a few places first.</p>`; return false; }
  const noBase = cities().filter(c => !baseOf(c.id));
  for (const c of noBase) { const cs = stops().filter(p => p.city === c.id), n = cs.length;   // no hotel yet: plan from the middle of the city's sights for now
    addPlace({ name: `${c.name} city centre`, lat: n ? cs.reduce((a, p) => a + p.lat, 0) / n : c.lat, lng: n ? cs.reduce((a, p) => a + p.lng, 0) / n : c.lng, type: 'base', emoji: '📍', city: c.id, temp: true }); }
  if (!tripDates().length) { $('#planOut').innerHTML = '<div class="warn">Set your dates first.</div>'; return false; }
  if (S.places.some(p => p.type !== 'base' && !p.ohChk)) { $('#planOut').innerHTML = `<h2>Checking opening hours…</h2><div class="skel" style="height:150px"></div>`; await Promise.race([fetchHours(), sleep(9000)]); if (S.plans && S.planHash === planHash() && PL().days.length === tripDates().length) return true; }
  $('#planOut').innerHTML = `<h2>Building your days…</h2><div class="skel" style="height:150px;margin-bottom:10px"></div><div class="skel" style="height:80px;margin-bottom:10px"></div><div class="skel" style="height:80px"></div>`;
  await fillWithSuggestions();
  await getMatrix(); await sleep(30);
  const ctx = buildCtx(), days = buildDays();
  const routes = days.map(() => []); let un = [];
  for (const c of cities()) {                       // each city is planned on its own days
    const idx = days.map((d, i) => i).filter(i => days[i].city === c.id); const keys = activeKeys(ctx).filter(k => pById(ctx.stops[k].id)?.city === c.id);
    if (!keys.length) continue; if (!idx.length) { un = un.concat(keys); continue; }
    const off = idx[0], ctxC = { ...ctx, stops: ctx.stops.map(st => ({ ...st, pin: st.pin == null ? null : (st.pin >= off && st.pin < off + idx.length ? st.pin - off : -1) })) };
    const r = Core.optimize(ctxC, idx.map(i => days[i]), 'smart', { runs: keys.length > 40 ? 5 : 10, seed: 11, keys });
    r.routes.forEach((seq, j) => routes[idx[j]] = seq); un = un.concat(r.unassigned);
  }
  // suggested stops that didn't fit anywhere are quietly left out (not listed as "saved for later")
  un.forEach(k => { const p = pById(ctx.stops[k].id); if (p?.auto) p.skip = true; }); un = un.filter(k => !pById(ctx.stops[k].id)?.auto);
  const skipped = S.places.filter(p => p.skip && p.type !== 'base' && !p.auto).map(p => p.id);
  S.plans = [{ days: routes.map(seq => ({ seq: seq.map(k => ctx.stops[k].id), replan: null })), unassigned: un.map(k => ctx.stops[k].id).concat(skipped) }];
  S.active = 0; S.planHash = planHash(); save(); rainShuffle(); nameDays();
  if (!TEST && !ivOffered && ivDue()) { ivOffered = true; setTimeout(() => { if (!document.querySelector('.sheet.on')) openInterview(true); }, 6000); }   // AT-09: 'make it fit you better' comes after the first plan
  return true;
}
let ivOffered = false;
// re-order one day after adding/removing a stop
async function replanDay(di, extra) {
  await getMatrix(); const ctx = buildCtx(), days = buildDays(), pl = PL(), pd = pl.days[di];
  const ids = [...new Set(pd.seq.concat(extra || []))].filter(id => !pById(id)?.skip);
  const r = Core.optimize(ctx, [days[di]], 'least', { runs: 6, seed: 3, keys: ids.map(id => kOf(ctx, id)).filter(k => k >= 0) });
  pd.seq = r.routes[0].map(k => ctx.stops[k].id); pd.replan = null; pd.area = undefined;
  const dropped = r.unassigned.map(k => ctx.stops[k].id);
  pl.unassigned = [...new Set(pl.unassigned.filter(id => !pd.seq.includes(id)).concat(dropped))];
  S.planHash = planHash(); save(); nameDays(); return dropped;
}
const kOf = (ctx, id) => ctx.stops.findIndex(s => s.id === id);
function curLegFrom(pos) { return S.places.map(p => { const e = Core.estimate(pos, p, S.settings.mode); return (S.settings.mode === 'foot' ? pickLeg(e.dur, e.dist) : pickLeg(Infinity, e.dist, e.dur)).sec / 60; }); }
function daySim(ctx, days, di) {
  const pd = PL().days[di];
  if (pd.replan) { const seq = pd.replan.seq.map(id => kOf(ctx, id)).filter(k => k >= 0); const opts = { startLoc: -1, startTime: pd.replan.time, curLeg: curLegFrom(pd.replan.pos), lunchDone: pd.replan.lunchDone };
    const s = Core.simulateDay(ctx, days[di], seq, opts); return { sim: s.ok ? s : Core.simulateDay(ctx, { ...days[di], end: 1e6, di: null }, seq, opts), late: !s.ok }; }
  const seq = pd.seq.map(id => kOf(ctx, id)).filter(k => k >= 0); const s = Core.simulateDay(ctx, days[di], seq);
  return { sim: s.ok ? s : Core.simulateDay(ctx, { ...days[di], end: 1e6, di: null }, seq), late: !s.ok };
}
// day names: neighbourhood + highlights --------------------------------
function dayPlaces(di) { const pd = PL().days[di]; return (pd.replan ? pd.replan.done.concat(pd.replan.seq) : pd.seq).map(pById).filter(Boolean); }
// the hero's second line: what else the day holds, so it doesn't repeat the title
function highlights(di) { const ps = dayPlaces(di).filter(p => p.type !== 'base' && p.name), title = dayTitle(di).toLowerCase();
  const rest = ps.filter(p => !title.includes(shortName(p.name).toLowerCase())); if (!ps.length) return '';
  if (!rest.length) return '';   // the title already names every stop, and the day card shows the count
  const names = rest.slice(0, 2).map(p => shortName(p.name)), more = rest.length - names.length; return more > 0 ? `Also ${names.join(', ')} and ${more} more` : `Also ${names.join(' & ')}`; }
const shortName = n => (n || '').split(/[,(–—]/)[0].replace(/^(The|Basilica of|Church of|Museum of)\s+/i, '').trim();
function dayTitle(di) { const a = dayPlaces(di).filter(p => p.type !== 'base' && !p.auto)   // AT-12: one stable title everywhere — the day's two biggest picks, never a suggestion
    .map((p, i) => ({ p, i, w: (p.priority === 'must' ? 1000 : 0) + (+p.duration || 60) })).sort((x, y) => y.w - x.w || x.i - y.i), top = a.slice(0, 2).map(o => shortName(o.p.name)).filter(Boolean);
  if (top.length === 2 && (top[0] + top[1]).length > 30) top.length = 1; return top.join(' & ') || PL().days[di]?.area || (dayCity(di)?.name ?? 'Free day'); }
async function nameDays() {
  for (let di = 0; di < (S.plans ? PL().days.length : 0); di++) {
    const pd = PL().days[di], ps = dayPlaces(di); if (pd.area !== undefined || !ps.length) continue; pd.area = '';
    const c = { lat: ps.reduce((a, p) => a + p.lat, 0) / ps.length, lng: ps.reduce((a, p) => a + p.lng, 0) / ps.length };
    try { const j = await (await fetchT(`https://photon.komoot.io/reverse?lang=en&lat=${c.lat}&lon=${c.lng}`, 8000)).json(); const p = j.features?.[0]?.properties || {};
      const nm = p.district || p.locality || p.suburb || ''; if (nm && nm !== dayCity(di)?.name) pd.area = nm; } catch (e) {}
    save();
  }
  if (S.step === 'plan') { const hs = $$('.dcard b'); PL().days.forEach((_, i) => { if (hs[i]) hs[i].textContent = dayTitle(i); }); const t = $('.hero h3'); if (t) t.textContent = dayTitle(planDay); }
}
// food & break spots ---------------------------------------------------
const spotCache = {};
const atPos = (e, pd) => e.at === -1 ? pd.replan.pos : S.places[e.at];
const brkKey = (di, e) => `${di}:${e.rest ? 'rest' : e.type}@${e.at === -1 ? 'here' : S.places[e.at]?.id}`;
const isMeal = t => t === 'lunch' || t === 'dinner';
const brkTitle = e => e.type === 'lunch' ? 'Lunch' : e.type === 'dinner' ? 'Dinner' : e.rest ? 'Rest and nap time' : 'Coffee break';
function spotsFor(e, pd) { const p = atPos(e, pd); return spotCache[e.type + '|' + p.lat.toFixed(4) + ',' + p.lng.toFixed(4)]; }
// fast fallback: places of a given OSM type around a point via Photon (≈1 s)
async function nearbyFast(p, tags, r = 0.004, qs) { const kx = r / Math.cos(p.lat * Math.PI / 180), bb = [p.lng - kx, p.lat - r, p.lng + kx, p.lat + r].map(v => v.toFixed(5)).join(','), out = [], seen = new Set();
  const WORDS = { 'amenity:cafe': ['cafe', 'coffee', 'pastelaria', 'a'], 'amenity:ice_cream': ['gelato', 'ice cream', 'a'], 'amenity:restaurant': ['restaurant', 'restaurante', 'tasca', 'pizzeria', 'bistro', 'a'] };
  const jobs = []; for (const t of tags) for (const q of (qs || WORDS[t] || ['a', 'e', 'o'])) jobs.push(fetchT(`https://photon.komoot.io/api/?lang=en&q=${encodeURIComponent(q)}&osm_tag=${t}&bbox=${bb}&limit=15`, 7000).then(r => r.json()).catch(() => ({})));
  for (const j of await Promise.all(jobs)) { try {
    (j.features || []).forEach(f => { const pr = f.properties; if (!pr.name || seen.has(pr.name) || (pr.osm_key && !/^(amenity|shop|tourism|leisure)$/.test(pr.osm_key))) return; seen.add(pr.name); out.push({ name: pr.name, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], kind: pr.osm_value, cuisine: '', good: false, like: 0, sub: (pr.osm_value || '').replace(/_/g, ' ') }); }); } catch (e) {} if (out.length >= 12) return out; }
  return out; }
const FINE_RE = /\b(alain ducasse|ducasse|l'arp[eè]ge|guy savoy|le meurice|[ée]picure|pierre gagnaire|le cinq|ledoyen|tour d'argent|le grand v[ée]four|robuchon|kei\b|plaza ath[ée]n[ée]e|le pr[ée] catelan|gordon ramsay|la pergola|enoteca pinchiorri|il pagliaccio|osteria francescana|noma|the fat duck|core by clare smyth|sketch)\b/i;
const FINE_DINE = t => !!(t && (FINE_RE.test(t.name || '') || /fine_dining/.test(t.cuisine || '') || t['michelin'] || t['michelin:stars'] || t.stars || t['fine_dining'] === 'yes'));
async function loadSpots(evs, pd) {
  const need = evs.filter(e => (e.type === 'break' || isMeal(e.type)) && !spotsFor(e, pd)); if (!need.length) return false;
  const q = '[out:json][timeout:25];(' + need.map(e => { const p = atPos(e, pd); return isMeal(e.type)
    ? `nwr["amenity"~"^(restaurant|cafe)$"]["name"](around:1000,${p.lat},${p.lng});` : `nwr["amenity"~"^(cafe|ice_cream|bakery)$"]["name"](around:1000,${p.lat},${p.lng});nwr["shop"~"^(bakery|pastry)$"]["name"](around:600,${p.lat},${p.lng});`; }).join('') + ');out center tags 900;';
  let el = []; try { el = await overpassFast(q, 25000); } catch (err) { el = []; }   // a fresh day's café and lunch lookup takes 10–15 s on Overpass (measured 22 Dec 2026); 6 s gave "no spots found" on new trips
  const lux = S.settings.style === 'luxury';   // AT-11: no Michelin-star or fine-dining picks unless the traveller chose Luxury
  const items = el.filter(x => lux || !FINE_DINE(x.tags)).map(x => ({ name: x.tags.name, lat: x.lat ?? x.center?.lat, lng: x.lon ?? x.center?.lon, kind: x.tags.amenity || (x.tags.shop ? 'cafe' : ''), cuisine: (x.tags.cuisine || '').replace(/_/g, ' ').split(';')[0], hours: x.tags.opening_hours || '', web: x.tags.website || x.tags['contact:website'] || '', phone: x.tags.phone || x.tags['contact:phone'] || '', outdoor: x.tags.outdoor_seating === 'yes', veg: /yes|only/.test(x.tags['diet:vegetarian'] || '') , vegan: /yes|only/.test(x.tags['diet:vegan'] || ''), wifi: /wlan|yes/.test(x.tags.internet_access || ''), takeaway: x.tags.takeaway === 'yes', good: !!(x.tags.website || x.tags.wikidata || x.tags.cuisine), like: foodScore(x.tags) })).filter(x => x.lat);
  for (const e of need) { const p = atPos(e, pd), want = isMeal(e.type) ? ['restaurant'] : ['cafe', 'ice_cream'];
    let c = items.filter(x => want.includes(x.kind)); if (isMeal(e.type) && c.length < 3) c = c.concat(items.filter(x => x.kind === 'cafe'));
    c = c.map(x => ({ ...x, d: Core.hav(p, x) })).filter(x => x.like > -9);
    for (const R of [300, 600, 1000]) { const w = c.filter(x => x.d < R); if (w.length >= 2 || R === 1000) { c = w; break; } }   // widen 300 → 600 → 1000 m before giving up
    c = c.sort((a, b) => (a.d - (a.good ? 120 : 0) - a.like * 200) - (b.d - (b.good ? 120 : 0) - b.like * 200));
    if (c.length < 2) { const more = await nearbyFast(p, isMeal(e.type) ? ['amenity:restaurant', 'amenity:cafe'] : ['amenity:cafe', 'amenity:ice_cream'], 0.018); c = c.concat(more.filter(x => lux || !FINE_DINE({ name: x.name })).map(x => ({ ...x, d: Core.hav(p, x) })).filter(x => x.d < 2000).sort((a, b) => a.d - b.d)); }   // up to ~2 km: quiet areas (hilltops, parks) often have no café within 1 km
    const seen = new Set(); c = c.filter(x => !seen.has(x.name) && seen.add(x.name)).slice(0, 4);
    spotCache[e.type + '|' + p.lat.toFixed(4) + ',' + p.lng.toFixed(4)] = c; }
  return true;
}
const lunchOf = {};   // the day's lunch pick, so dinner doesn't default to the same restaurant
function pickFor(di, e, pd) { const list = spotsFor(e, pd) || []; const sel = S.picks[brkKey(di, e)]; if (sel === 'none') return null;
  let pk = list.find(x => x.name === sel); if (!pk) pk = e.type === 'dinner' ? list.find(x => x.name !== lunchOf[di]) || list[0] : list[0];
  if (e.type === 'lunch' && pk) lunchOf[di] = pk.name; return pk || null; }
const FOODS = [['local', 'Local dishes', /regional|local|portuguese|italian|spanish|french|greek|traditional/], ['seafood', 'Seafood', /seafood|fish/], ['italian', 'Italian & pizza', /italian|pizza|pasta/], ['asian', 'Asian', /asian|japanese|sushi|chinese|thai|vietnamese|korean|indian|ramen/],
  ['veg', 'Vegetarian', null], ['vegan', 'Vegan', null], ['halal', 'Halal', null], ['street', 'Street food', /burger|kebab|taco|sandwich|street|falafel/], ['fine', 'Fine dining', /fine_dining|gourmet/], ['sweet', 'Desserts & coffee', /coffee|cake|dessert|ice_cream|pastry/]];
function foodScore(t) { const f = S.settings.foods || [], cu = (t.cuisine || '').toLowerCase(); let sc = 0;
  if (f.includes('veg') && /yes|only/.test(t['diet:vegetarian'] || '')) sc += 2; if (f.includes('vegan') && /yes|only/.test(t['diet:vegan'] || '')) sc += 2; if (f.includes('halal') && /yes|only/.test(t['diet:halal'] || '')) sc += 2;
  for (const [k, , re] of FOODS) if (re && f.includes(k) && re.test(cu)) sc += 1.5;
  if (famParty().some(isPet) && (/yes/.test(t.dog || '') || /yes/.test(t.outdoor_seating || ''))) sc += 1.5;   // dogs welcome, or tables outside
  if (S.settings.famOn && famKids().some(a => a !== 'teen') && (/yes/.test(t.highchair || '') || /yes/.test(t.kids_area || '') || /yes/.test(t['changing_table'] || ''))) sc += 1.5;   // high chairs, play corners, changing tables
  return sc; }
const walkMin = d => Math.max(1, Math.round(d * 1.3 / 75));
// add-ons ("make it more fun") ------------------------------------------
const ADDS = [
  { k: 'shows', e: '🎭', n: 'Shows & music', q: '["amenity"~"^(theatre|cinema|arts_centre|music_venue|nightclub)$"]', d: 120, open: '19:00', kw: /show|theat|music|jazz|concert|live|cinema|movie|club|dance|opera|fado|flamenco/i },
  { k: 'drinks', e: '🍷', n: 'Drinks', q: '["amenity"~"^(bar|pub|biergarten)$"]', d: 60, open: '17:00', kw: /bar|pub|drink|wine|beer|cocktail|rooftop|aperitivo/i },
  { k: 'food', e: '🍝', n: 'Food spots', q: '["amenity"="restaurant"]', d: 75, kw: /food|eat|restaurant|dinner|tapas|pizza|sushi|local dish|street food/i },
  { k: 'sweet', e: '🍰', n: 'Sweet treats', q: '["amenity"~"^(ice_cream)$"]', q2: '["shop"~"^(pastry|confectionery|chocolate)$"]', d: 20, kw: /sweet|dessert|cake|gelato|ice cream|pastry|chocolate|bakery/i },
  { k: 'shop', e: '🛍️', n: 'Shopping', q: '["amenity"="marketplace"]', q2: '["shop"~"^(gift|souvenir|books|antiques|art|craft)$"]', d: 45, kw: /shop|market|souvenir|book|antique|vintage|flea/i },
  { k: 'green', e: '🌳', n: 'Green escape', q: '["leisure"~"^(park|garden)$"]', d: 45, kw: /park|garden|green|nature|walk|picnic/i },
  { k: 'fun', e: '🎡', n: 'Fun & kids', q: '["tourism"~"^(theme_park|zoo|aquarium)$"]', q2: '["leisure"~"^(amusement_arcade|escape_game|water_park|miniature_golf|playground)$"]', d: 90, kw: /fun|kid|child|family|zoo|aquarium|game|escape|playground/i },
  { k: 'views', e: '📸', n: 'Viewpoints', q: '["tourism"="viewpoint"]', d: 25, kw: /view|sunset|photo|panorama|lookout|miradouro|belvedere/i } ];
let addSt = { di: -1, key: '', items: null, loading: false, label: '' };
function dayAnchors(di) { const ps = dayPlaces(di); const b = S.places[buildDays()[di].baseIdx]; return ps.length ? ps : (b ? [b] : []); }
async function findAdds(di, k, text) {
  const A = ADDS.find(a => a.k === k) || (text ? ADDS.find(a => a.kw.test(text)) : null);
  addSt = { di, key: k || text, items: null, loading: true, label: A ? A.e + ' ' + A.n : '🔎 ' + text }; renderAdds();
  const anc = dayAnchors(di); let items = [];
  try {
    if (A) {
      const parts = anc.flatMap(p => [A.q, A.q2].filter(Boolean).map(f => `nwr${f}["name"](around:600,${p.lat},${p.lng});`));
      let el = []; try { el = await overpassFast('[out:json][timeout:20];(' + parts.join('') + ');out center tags 300;', 12000); } catch (e) {}
      if (!el.length) { const TAGS = { shows: ['amenity:theatre', 'amenity:cinema', 'amenity:arts_centre', 'amenity:nightclub'], drinks: ['amenity:bar', 'amenity:pub'], food: ['amenity:restaurant'], sweet: ['amenity:ice_cream', 'shop:pastry', 'shop:confectionery'], shop: ['amenity:marketplace', 'shop:gift', 'shop:books'], green: ['leisure:park', 'leisure:garden'], fun: ['tourism:zoo', 'tourism:aquarium', 'tourism:theme_park', 'leisure:escape_game'], views: ['tourism:viewpoint'] }[A.k] || [];
        for (const p of anc.slice(0, 4)) { (await nearbyFast(p, TAGS, 0.006, ['a', 'e'])).forEach(x => el.push({ tags: { name: x.name, [x.kind === 'viewpoint' ? 'tourism' : 'amenity']: x.kind }, lat: x.lat, lon: x.lng })); if (el.length > 20) break; } }
      items = el.map(x => ({ name: x.tags['name:en'] || x.tags.name, lat: x.lat ?? x.center?.lat, lng: x.lon ?? x.center?.lon, e: A.e, dur: A.d, open: A.open || '', cat: A.k, sub: (x.tags.cuisine || x.tags.amenity || x.tags.shop || x.tags.leisure || x.tags.tourism || '').replace(/_/g, ' ').split(';')[0], score: (x.tags.wikidata ? 3 : 0) + (x.tags.website ? 1 : 0) + (x.tags.opening_hours ? 1 : 0) }))
        .filter(x => x.lat).map(x => { const sp = text && text.match(/jazz|fado|flamenco|rooftop|wine|beer|cocktail|gelato|pizza|sushi|tapas|vintage|flea|book|chocolate/i); return sp && new RegExp(sp[0], 'i').test(x.name + ' ' + x.sub) ? { ...x, score: x.score + 4 } : x; });
    } else {
      const c = anc[0] || dayCity(di); const r = await photon(text, 10, `&lat=${c.lat}&lon=${c.lng}`);
      items = r.filter(x => Core.hav(x, c) < 5000).map(x => ({ name: x.name, lat: x.lat, lng: x.lng, e: '📍', dur: 45, open: '', cat: 'custom', sub: x.type ? x.type.replace(/_/g, ' ') : '', score: 0 }));
    }
  } catch (e) { items = []; }
  const have = new Set(S.places.map(p => p.name)); const seen = new Set();
  items = items.filter(x => !have.has(x.name) && !seen.has(x.name) && seen.add(x.name))
    .map(x => { let best = null; for (const p of anc) { const d = Core.hav(p, x); if (!best || d < best.d) best = { d, p }; } return { ...x, near: best }; })
    .sort((a, b) => (a.near.d - a.score * 150) - (b.near.d - b.score * 150)).slice(0, 6);
  if (addSt.key === (k || text)) { addSt.items = items; addSt.loading = false; renderAdds(); }
}
function renderAdds() {
  const el = $('#addRes'); if (!el || addSt.di !== planDay) { if (el) el.innerHTML = ''; return; }
  if (addSt.loading) { el.innerHTML = '<div class="skel" style="height:58px;margin:8px 0"></div>'.repeat(3); return; }
  if (!addSt.items) { el.innerHTML = ''; return; }
  el.innerHTML = addSt.items.length ? addSt.items.map((x, i) => `<div class="row"><div class="em">${x.e}</div><div class="mid"><b>${esc(x.name)}</b><small>${esc(x.sub)}${x.near ? ` · ${walkMin(x.near.d)} min from ${esc(x.near.p.name)}` : ''}</small></div><button class="mini coral" data-addp="${i}">+ Add</button></div>`).join('')
    : '<p style="color:var(--soft);font-size:13px">Nothing nearby for that — try another idea.</p>';
}
async function addToDay(di, x) {
  addPlace({ name: x.name, lat: x.lat, lng: x.lng, duration: x.dur, priority: 'must', emoji: x.e, cat: x.cat, open: x.open, city: dayCity(di).id });
  const p = S.places[S.places.length - 1]; p.pin = di;
  toast('Adding ' + x.name + '…'); const dropped = await replanDay(di, [p.id]);
  addSt.items = addSt.items.filter(y => y.name !== x.name);
  toast(dropped.includes(p.id) ? `No room on Day ${di + 1} — saved for later` : `${x.e} ${x.name} added to Day ${di + 1}`);
  renderPlan(false);
}
// render ----------------------------------------------------------------
function logFor(di) { S.track.log = S.track.log || {}; return S.track.log[di] = S.track.log[di] || { v: {}, x: [] }; }
async function renderPlan(fitIt = true) {
  fillPlaceImgs();
  remSoon();
  if (!(await ensurePlan())) { drawPlanMap(); return; }
  if (spotView) { await drawPlanMap(false); return renderSpot(); }
  const ctx = buildCtx(), days = buildDays(), pl = PL(); planDay = Math.min(planDay, days.length - 1);
  const di = planDay, pd = pl.days[di], { sim, late } = daySim(ctx, days, di), col = DAYCOL[di % 14], LG = logFor(di);
  let h = (aiOn() ? `<button class="askbar" onclick="openAsk()">${aOrb(26)}<span>Ask Amova</span><small>${aiOn() ? aiName() : 'connect Claude or ChatGPT'}</small></button>` : '') + '<div class="dcards">' + days.map((d, i) => `<button class="dcard ${i === di ? 'on' : ''}" data-day="${i}" style="--c:${DAYCOL[i % 14]}"><span>${days[i].travel ? days[i].travel.L.M.e + ' ' : ''}Day ${i + 1} · ${dayShort(i)}${wxTag(i)}</span><b>${esc(dayTitle(i))}</b></button>`).join('') + '</div>';
  const img = dayPlaces(di).find(p => p.img)?.img;
  const nV = sim.ev.filter(e => e.type === 'visit').length;
  h += `<div class="hero" style="--c:${col};${img ? `background-image:linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(40,25,40,.6)),url('${esc(img)}')` : ''}"><small>Day ${di + 1} · ${dayShort(di)}</small><h3>${esc(dayTitle(di))}</h3><span>${days[di].travel ? `${days[di].travel.L.M.e} <bdi>${days[di].travel.from?.name ? 'Travel day from ' + esc(days[di].travel.from.name) : 'Arrival day'}</bdi>${highlights(di) ? ' · <bdi>' + esc(highlights(di)) + '</bdi>' : ''}` : esc(highlights(di) || (dayPlaces(di).some(p => p.type !== 'base') ? '' : 'A slow day — add something below'))}</span>
    <div class="hstats"><span>${nV} stop${nV === 1 ? '' : 's'}</span><span${sim.travel > 75 ? ' class="closedw" title="A lot of travel for one day"' : ''}>${fmtDur(sim.travel)} getting around</span>${sim.travel > 75 && dayPlaces(di).some(p => p.auto) ? `<button class="mini" id="tightB" style="margin-left:6px">Tighten this day</button>` : ''}<span>Back ${Core.fmt(sim.end)}</span></div></div>${wxLine(di)}${carLine(di)}`;
  { const OUT = days[di].out; if (OUT?.impossible) h += `<div class="warn tip">✈️ Your flight leaves ${esc(OUT.O.hub.name)} at ${Core.fmt(OUT.O.dep)} — from ${esc(dayCity(di)?.name || 'here')} you'd have to leave at ${Core.fmt(((OUT.leave % 1440) + 1440) % 1440)}.<button class="mini teal" data-lastnight="1">Spend the last night near the airport</button></div>`; }
  if (!wxBusy && !wxOf(di)) setTimeout(loadWx, 50);
  h += (di === 0 ? bookBanner() + famNote() : '') + rainNote(di) + bookNote(di);
  h = `<div class="plantabs" role="toolbar" aria-label="Trip tools"><button class="pill sm on" aria-pressed="true">📅 <span>Days</span></button><button class="pill sm" onclick="openCheck()">✅ <span>Checklist</span></button><button class="pill sm" onclick="openBook()">🧾 <span>Book</span></button><button class="pill sm" onclick="openCosts()">💰 <span>Costs</span></button></div>` + h;
  { const c = dayCity(di), b = c && baseOf(c.id); if (b?.temp) h += `<div class="navnote" style="margin:10px 0;display:flex;gap:10px;align-items:center;justify-content:space-between">Days in ${esc(c.name)} start from the city centre until you choose a hotel.<button class="mini teal" style="flex-shrink:0;white-space:nowrap" onclick="S.cur='${c.id}';go('stay')">Choose a hotel</button></div>`; }
  if (late) h += '<div class="warn">A bit too full — tap × on a stop to lighten it.</div>';
  h += '<div class="tl">';
  if (days[di].travel) h += travelBlock(days[di].travel, col);
  const leg = (min, d, lm, a, b) => lm === 'uber' && b ? `<div class="leg ride"><span></span><span class="ln" style="background:${col}"></span><span class="ridecard"><span class="rlogo">Uber</span><span class="rtx"><b>${S.track.ride?.to === b.id ? 'Ride booked ✓' : 'Uber to ' + esc(b.name)}</b><small>~6 min pickup · ${fmtDur(Math.max(1, min - 6))} ride · ${fmtKm(d)}</small></span><a class="uberbtn" data-ride="${b.id}" href="${uberUrl(a, b)}" target="_blank" rel="noopener">Book</a></span></div>` : `<div class="leg"><span></span><span class="ln" style="background:${col}"></span><span>${MODES_T[lm]?.e || '🚶'} ${fmtDur(min)} · ${fmtKm(d)}${lm !== 'walk' ? ' · ' + MODES_T[lm].n : ''}${lm === 'taxi' && a && b && modes().includes('uber') ? ` <a class="uberbtn" data-ride="${b.id}" href="${uberUrl(a, b)}" target="_blank" rel="noopener">Book Uber</a>` : ''}</span></div>`;
  let n = 0, prev = null, prevTr = false;
  pd.replan?.done.forEach(id => { const lv = LG.v[id]; h += `<div class="ti done"><span class="tm">${lv ? Core.fmt(lv.a) : '✓'}</span><span class="nd" style="background:${col}">✓</span><div class="bx"><b>${esc(pById(id)?.name)}</b><small>visited${lv?.d ? ' · ' + Math.round(lv.d - lv.a) + ' min' : ''}</small></div><span></span></div>`; });
  for (const e of sim.ev) {
    if (e.type === 'start') { prev = e.at === -1 ? pd.replan.pos : S.places[e.at]; h += `<div class="ti"><span class="tm">${Core.fmt(e.time)}</span><span class="nd" style="background:var(--lav)">${e.at === -1 ? '📍' : '🏠'}</span><div class="bx"><b>${e.at === -1 ? 'Re-planned from here' : esc(S.places[e.at].name)}</b></div><span></span></div>`; }
    else if (e.type === 'leg') { const d = e.from === -1 ? Core.estimate(pd.replan.pos, S.places[e.to], S.settings.mode).dist : ctx.dist[e.from][e.to]; const lm = e.from === -1 ? pickLeg(d / 1.3, d).mode : legMode(e.from, e.to), tr = lm; h += leg(e.min, d, lm, e.from === -1 ? pd.replan.pos : e.from >= 0 ? S.places[e.from] : null, e.to >= 0 ? S.places[e.to] : null); if (e.to >= 0) prevTr = tr; }
    else if (e.type === 'visit') { n++; const p = S.places[e.idx], lv = LG.v[p.id];
      if (e.wait > 45 && !lv) h += freeRow(e.arrive, e.wait, col);
      h += `<div class="ti ${lv ? 'done' : ''}" data-focus="${p.id}"><span class="tm">${Core.fmt(e.start)}</span><span class="nd" style="background:${col}">${lv ? '✓' : n}</span><div class="bx"><b>${p.emoji && p.emoji !== '📍' ? p.emoji + ' ' : ''}${esc(p.name)}${p.auto ? ' <span class="sug">Suggested</span>' : ''}${bookInfo(p) && !lv ? ' <span class="sug" style="color:#9a5b00;background:rgba(238,106,80,.18)">Book ahead</span>' : ''}</b><small>${fmtDur(p.duration)}${petFlag(p)}${e.wait > 1 && e.wait <= 45 ? ` · ⏳ ${Math.round(e.wait)} min wait` : ''}${p.fixed ? ' · 🎟️ ' + p.fixed : ''}${!lv && closedOn(p, di) ? ` · <span class="closedw">Closed on ${new Date(tripDates()[di] + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'long', timeZone: 'UTC' })}s</span>` : ''}${!lv && !closedOn(p, di) && !hoursChecked(p) ? ` · <span class="hrsq" title="Opening hours couldn't be confirmed — check before you go">Hours not checked</span>` : ''}${!lv && hoursRule(p)?.url ? ` · <span class="hrsq" style="font-weight:500"><a href="${hoursRule(p).url}" target="_blank" rel="noopener">Official hours ↗</a></span>` : ''}${lv ? ` · <span class="okc">✓ arrived ${Core.fmt(lv.a)}</span>` : ''}</small></div>
      <span class="acts"><a class="nav" target="_blank" rel="noopener" href="${navUrl(prev, p, prevTr)}" title="Directions">🧭</a>${lv ? '' : `<button class="xs" data-drop="${p.id}" title="Remove from this day" aria-label="Remove ${esc(p.name)} from day ${di + 1}">×</button>`}<button class="xs" data-guide="${p.id}" title="Audio guide" aria-label="Audio guide for ${esc(p.name)}">🎧</button></span></div>`; prev = p; }
    else if (e.type === 'break' || isMeal(e.type)) {
      if (e.type === 'dinner' && e.free > 20) h += freeRow(e.start - e.free, e.free, col);
      const list = spotsFor(e, pd), pk = pickFor(di, e, pd), k = brkKey(di, e), ic = e.type === 'lunch' ? '🍝' : e.type === 'dinner' ? '🍷' : e.rest ? '😴' : '☕', title = brkTitle(e);
      h += `<div class="leg"><span></span><span class="ln" style="background:${col}"></span><span></span></div><div class="ti brk"><span class="tm">${Core.fmt(e.start)}</span><span class="nd" style="background:var(--sun)">${ic}</span><div class="bx"><b class="pkopen" data-pko="${esc(k)}" title="See and compare options"><span>${title}</span>${pk ? ' · ' + esc(pk.name) : ''} <span class="seeopt">Change ›</span></b><small><span>${Math.round(e.end - e.start)} min</span>${pk ? ` · <span>${walkMin(pk.d)} min walk</span>${pk.rating ? ' · ★ ' + pk.rating.toFixed(1) : ''}${pk.price ? ' · ' + pk.price : ''}${pk.cuisine ? ' · ' + esc(pk.cuisine) : ''}` : ''}</small>
        <div class="opts">${list == null ? '<span class="opt">finding spots…</span>' : list.length ? list.map(x => `<button class="opt ${pk && pk.name === x.name ? 'on' : ''}" data-pick="${esc(k)}" data-name="${esc(x.name)}">${isMeal(e.type) ? (x.kind === 'cafe' ? '☕' : '🍽️') : (x.kind === 'ice_cream' ? '🍦' : '☕')} ${esc(x.name)}</button>`).join('') + `<button class="opt ${S.picks[k] === 'none' ? 'on' : ''}" data-pick="${esc(k)}" data-name="none">Skip</button>` : '<span class="opt">no spots found nearby</span><button class="opt" data-spotretry>Try again</button>'}</div></div><span></span></div>`;
    }
    else if (e.type === 'end' && nV && !sim.ev.some(x => x.type === 'dinner') && days[di].end - e.time > 150) h += freeRow(e.time, days[di].end - e.time, col, true) + `<div class="ti"><span class="tm">${Core.fmt(e.time)}</span><span class="nd" style="background:var(--lav)">🏠</span><div class="bx"><b>Back at ${esc(S.places[e.at].name)}</b></div><span></span></div>`;
    else if (e.type === 'end') h += `<div class="ti"><span class="tm">${Core.fmt(e.time)}</span><span class="nd" style="background:var(--lav)">🏠</span><div class="bx"><b>Back at ${esc(S.places[e.at].name)}</b></div><span></span></div>`;
  }
  const OUT = days[di].out;
  if (OUT?.impossible) {}
  else if (OUT) h += `<div class="leg"><span></span><span class="ln" style="background:#1B9C94"></span><span></span></div><div class="ti trv"><span class="tm">${Core.fmt(OUT.leave)}</span><span class="nd" style="background:var(--lav)">🧳</span><div class="bx"><b>Leave ${esc(OUT.B?.name || 'the hotel')}</b><small>${modes().includes('uber') ? '🚘 Uber' : '🚕 Taxi'} ${OUT.car} min to ${esc(OUT.O.hub.name)}</small>${OUT.B && modes().includes('uber') ? `<div class="opts"><a class="opt" target="_blank" rel="noopener" href="${uberUrl(OUT.B, { ...OUT.O.hub })}">Book Uber ↗</a></div>` : ''}</div><span></span></div>
    <div class="leg"><span></span><span class="ln" style="background:#1B9C94"></span><span></span></div><div class="ti trv"><span class="tm">${Core.fmt(OUT.O.dep)}</span><span class="nd" style="background:#1B9C94">${OUT.M.e}</span><div class="bx"><b>${OUT.O.no ? esc(OUT.O.no) + ' · ' : ''}Home${OUT.O.toName ? ' to ' + esc(OUT.O.toName) : ''}</b><small>${esc(OUT.O.hub.name)} · be there by ${Core.fmt(OUT.O.dep - OUT.M.before)}</small></div><span></span></div>`;
  h += '</div>';
  if (!nV && !pd.replan && !days[di].travel) h = h.replace('<div class="tl">', '<div class="tl" style="display:none">');
  if (LG.x.length) h += `<div class="lbl">📍 Also on your way</div>` + LG.x.map(x => `<div class="row"><div class="em">📍</div><div class="mid"><b>${esc(x.name)}</b><small>${Core.fmt(x.a)}${x.d ? ' · ' + Math.round(x.d - x.a) + ' min' : ''} · unplanned</small></div></div>`).join('');
  // add-ons
  h += `<div class="addbox"><b>Add to day ${di + 1}</b><div class="chips">${ADDS.map(a => `<button class="pill sm ${addSt.di === di && addSt.key === a.k ? 'on' : ''}" data-adds="${a.k}">${a.n}</button>`).join('')}</div>
    <div class="field"><span class="ic">💬</span><input class="input" id="ask" placeholder="${aiOn() ? 'Ask: a jazz bar near the last stop…' : 'Search: jazz bar, rooftop, flea market…'}" autocomplete="off"></div><div id="addRes"></div></div>`;
  const dc = dayCity(di), spare = pl.unassigned.map(pById).filter(p => p && !p.auto && (!p.city || !dc || p.city === dc.id));   // AT-06: only this city's saved places
  const wdN = d => new Date(tripDates()[d] + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'long', timeZone: 'UTC' });
  if (spare.length) h += `<div class="lbl">Saved for later</div>` + spare.map(p => { const shut = closedOn(p, di), open = tripDates().map((_, d) => d).filter(d => dayCity(d)?.id === p.city && !closedOn(p, d));
    return `<div class="row"><div class="em" style="${p.img ? `background-image:url('${esc(p.img)}')!important` : ''}">${p.img ? '' : p.emoji || '📍'}</div><div class="mid"><b>${esc(p.name)}</b><small>${fmtDur(p.duration)}${shut ? ` · <span class="closedw"><span>Closed</span> ${wdN(di)}${open.length ? ' — <span>try day</span> ' + open.map(d => d + 1).join(' / ') : ''}</span>` : ''}</small></div>${shut ? (open.length ? `<button class="mini" data-spare="${p.id}" data-spared="${open[0]}">+ Day ${open[0] + 1}</button>` : '') : `<button class="mini" data-spare="${p.id}">+ Day ${di + 1}</button>`}</div>`; }).join('');
  h += `<div class="seg" style="margin-top:14px"><button class="pill sm on" id="shareB">Share trip</button><button class="pill sm" id="ics">Add to calendar</button><button class="pill sm" id="copy">Copy plan</button><button class="pill sm" id="costB">Trip costs</button><button class="pill sm" id="printB">Print day sheets</button><button class="pill sm" id="redo">Rebuild plan</button><button class="pill sm" id="sugB" title="Add suggested sights near your picks to fill free time">Fill free time: ${S.settings.autoFill === false ? "Off" : S.settings.autoFill ? "On" : "Auto"}</button><button class="pill sm" id="offl">${OFFL_LABEL || (S.offline?.at ? "Map saved offline ✓" : "Save map offline")}${!S.offline?.at && payOn() && !isPro() ? ' <span class="protag">Pro</span>' : ''}</button></div>`;
  $('#planOut').innerHTML = h; renderAdds(); bpPlan(); centerDay('#planOut');
  $('#shareB').onclick = openShare; $('#ics').onclick = addToCalendar; $('#offl').onclick = saveOffline; $('#copy').onclick = copyPlan; $('#printB').onclick = printDays; $('#costB').onclick = openCosts; if ($('#tightB')) $('#tightB').onclick = async () => { const pd = PL().days[planDay], ps = pd.seq.map(pById).filter(Boolean), mine = ps.filter(p => !p.auto), cen = (mine.length ? mine : ps).reduce((a, p, _, A) => ({ lat: a.lat + p.lat / A.length, lng: a.lng + p.lng / A.length }), { lat: 0, lng: 0 });
    const far = ps.filter(p => p.auto).sort((a, b) => Core.hav(cen, b) - Core.hav(cen, a)); let n = 0;
    for (const p of far) { const c2 = buildCtx(), sm = daySim(c2, buildDays(), planDay).sim; if (sm.travel <= 60) break; p.skip = true; p.dismissed = true; pd.seq = pd.seq.filter(x => x !== p.id); n++; await replanDay(planDay); }
    renderPlan(false); toast(n ? `Removed ${n} far-off suggestion${n > 1 ? 's' : ''}` : 'This day is already as tight as it gets'); }; $('#sugB').onclick = () => { const v = S.settings.autoFill; S.settings.autoFill = v == null ? true : v === true ? false : null; S.plans = null; S.planHash = null; save(); renderPlan(); toast('Fill free time: ' + (S.settings.autoFill === false ? 'off' : S.settings.autoFill ? 'on' : 'auto (only when you picked few places)')); }; $('#redo').onclick = () => { S.planHash = null; S.places.forEach(p => { if (p.type !== 'base') p.skip = false; }); renderPlan(); };
  $('#ask').addEventListener('keydown', ev => { if (ev.key !== 'Enter' || !ev.target.value.trim()) return; const v = ev.target.value.trim();
    if (aiOn()) { openAsk(`Add to day ${di + 1}: ${v}`); askSend(); } else findAdds(di, null, v); });
  setData('track', trackFeatures(di)); drawExtras(di);
  drawPlanMap(fitIt);
  const spotsT = setTimeout(() => { if (S.step === 'plan' && planDay === di && sim.ev.some(e => (e.type === 'break' || isMeal(e.type)) && !spotsFor(e, pd))) { sim.ev.forEach(e => { if ((e.type === 'break' || isMeal(e.type)) && !spotsFor(e, pd)) { const p = atPos(e, pd); spotCache[e.type + '|' + p.lat.toFixed(4) + ',' + p.lng.toFixed(4)] = []; } }); renderPlan(false); } }, 26000);   // AT-11: 'finding spots…' never hangs; just past loadSpots' 25 s wait, because a fresh lookup takes 10–15 s and 10 s showed "no spots found" before the answer came (22 Dec 2026)
  if (await loadSpots(sim.ev, pd)) { clearTimeout(spotsT); if (S.step === 'plan' && planDay === di) renderPlan(false); }
}
function travelBlock(T, col) {
  const M = T.L.M, mapL = h => navTo(h), ln = `<div class="leg"><span></span><span class="ln" style="background:#1B9C94"></span><span></span></div>`;
  if (T.inbound) return `<div class="ti trv"><span class="tm">${Core.fmt(T.arr)}</span><span class="nd" style="background:var(--lav)">${M.e}</span><div class="bx"><b>Land in ${esc(T.to.name)}${T.L.no ? ' · ' + esc(T.L.no) : ''}</b><small>${esc(T.hb?.name || '')}${T.L.dur > 0 ? ' · from ' + esc(T.from.name) : ''}</small></div><span></span></div>` + `<div class="leg"><span></span><span class="ln" style="background:var(--lav)"></span><span>🚕 ${T.tB} min to ${T.B && !T.B.temp ? 'your hotel' : 'the centre'}</span></div>`;
  let h = `<div class="ti trv"><span class="tm">${Core.fmt(T.leave)}</span><span class="nd" style="background:var(--lav)">🧳</span><div class="bx"><b>Check out · ${esc(T.A?.name || T.from.name)}</b><small>${T.L.mode === 'car' ? 'Hit the road' : `🚕 ${T.tA} min to ${esc(T.ha?.name || 'the ' + (T.L.mode === 'flight' ? 'airport' : 'station'))}`}</small></div><span></span></div>` + ln;
  h += `<div class="ti trv"><span class="tm">${Core.fmt(T.dep)}</span><span class="nd" style="background:#1B9C94">${M.e}</span><div class="bx"><b>${T.L.no ? esc(T.L.no) + ' · ' : M.n + ' to '}${T.L.no ? esc(T.to.name) : esc(T.to.name)} · ${Core.fmt(T.dep)}–${Core.fmt(T.arr)}${S.legs[T.to.id]?.booked ? ' <span class="okc">· booked</span>' : T.L.no ? '' : ' <span style="font-weight:500;opacity:.75">· times estimated</span>'}</b>
    ${T.ha ? `<small>📍 ${esc(T.ha.name)}${T.ha.addr ? ' · ' + esc(T.ha.addr) : ''}</small><br><small>🏁 ${esc(T.hb?.name || T.to.name)}${T.hb?.addr ? ' · ' + esc(T.hb.addr) : ''}</small>` : `<small>${fmtDur(T.L.dur)} ${T.L.mode === 'car' ? 'drive' : 'ride'}</small>`}
    <div class="opts"><a class="opt" target="_blank" rel="noopener" href="${ticketUrl(T.L)}">${T.L.mode === 'car' ? '🧭 Route' : '🎟️ Find tickets'} ↗</a>${T.L.mode === 'flight' ? flightLinks(T.L.from, T.L.to, tripDates()[dayIndexOfCity(T.L.to.id)]).map(([n, u]) => `<a class="opt" target="_blank" rel="noopener sponsored" href="${u}">✈️ ${n} ↗</a>`).join('') : ''}${T.ha ? `<a class="opt" target="_blank" rel="noopener" href="${mapL(T.ha)}">🧭 To ${T.L.mode === 'flight' ? 'airport' : 'station'} ↗</a>` : ''}</div></div><span></span></div>` + ln;
  if (T.L.mode !== 'car') h += `<div class="leg"><span></span><span class="ln" style="background:#1B9C94"></span><span>🚕 ${T.tB} min to ${T.B && !T.B.temp ? 'your hotel' : 'the centre'}</span></div>`;
  return h;
}
function freeRow(t, len, col, after) { return `<div class="leg"><span></span><span class="ln" style="background:${col}"></span><span></span></div><div class="ti free"><span class="tm">${Core.fmt(t)}</span><span class="nd" style="background:#9FDCD5">${after ? '🌿' : '🌇'}</span><div class="bx"><b><span>${after ? 'Free afternoon' : 'Free time'}</span> · <span>${fmtDur(len)}</span></b><small>${after ? 'Rest up, or add ' : 'Wander, or '}<a href="#" data-fill="drinks">a drink</a> · <a href="#" data-fill="views">a view</a> · <a href="#" data-fill="shows">a show</a></small></div><span></span></div><div class="leg"><span></span><span class="ln" style="background:${col}"></span><span></span></div>`; }
function navUrl(a, b, tr) { const lm = typeof tr === 'string' ? tr : tr ? 'metro' : S.settings.mode === 'foot' ? 'walk' : 'drive';
  if (lm === 'uber') return uberUrl(a, b);
  const g = { walk: 'walking', metro: 'transit', bus: 'transit', taxi: 'driving', drive: 'driving' }[lm] || 'walking', ap = { walk: 'w', metro: 'r', bus: 'r', taxi: 'd', drive: 'd' }[lm] || 'w';
  return S.settings.nav === 'google' ? `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}&travelmode=${g}` : `https://maps.apple.com/?saddr=${a.lat},${a.lng}&daddr=${b.lat},${b.lng}&dirflg=${ap}`; }
// directions from where the traveller is now, in the map app they chose in Settings
const navTo = h => S.settings.nav === 'google' ? `https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}&travelmode=transit` : `https://maps.apple.com/?daddr=${h.lat},${h.lng}&dirflg=r`;
const uberUrl = (a, b) => `https://m.uber.com/ul/?action=setPickup${a ? `&pickup[latitude]=${a.lat}&pickup[longitude]=${a.lng}` : '&pickup=my_location'}&dropoff[latitude]=${b.lat}&dropoff[longitude]=${b.lng}&dropoff[nickname]=${encodeURIComponent(b.name || 'Destination')}`;
$('#planOut').addEventListener('click', async e => {
  const d = e.target.closest('[data-day]'); if (d) { planDay = +d.dataset.day; renderPlan(); $('#body').scrollTop = 0; return; }
  const po = e.target.closest('[data-pko]'); if (po) { openSpot(po.dataset.pko); return; }
  const k = e.target.closest('[data-pick]'); if (k) { S.picks[k.dataset.pick] = k.dataset.name; save(); renderPlan(false); return; }
  const a = e.target.closest('[data-adds]'); if (a) { findAdds(planDay, a.dataset.adds); $$('[data-adds]').forEach(b => b.classList.toggle('on', b === a)); return; }
  const f0 = e.target.closest('[data-fill]'); if (f0) { e.preventDefault(); findAdds(planDay, f0.dataset.fill); $('.addbox')?.scrollIntoView({ behavior: 'smooth' }); return; }
  const ap = e.target.closest('[data-addp]'); if (ap) { ap.disabled = true; await addToDay(planDay, addSt.items[+ap.dataset.addp]); return; }
  const dr = e.target.closest('[data-drop]'); if (dr) { const p = pById(dr.dataset.drop), pd = PL().days[planDay]; p.skip = true; p.pin = ''; if (p.auto) p.dismissed = true; pd.seq = pd.seq.filter(x => x !== p.id); if (pd.replan) pd.replan.seq = pd.replan.seq.filter(x => x !== p.id); PL().unassigned.push(p.id); pd.area = undefined; S.planHash = planHash(); save(); const dd = planDay; toast('Moved ' + p.name + ' to “Saved for later”', async () => { p.skip = false; p.pin = dd; PL().unassigned = PL().unassigned.filter(x => x !== p.id); await replanDay(dd, [p.id]); renderPlan(false); }); renderPlan(false); nameDays(); return; }
  if (e.target.closest('[data-spotretry]')) { for (const k of Object.keys(spotCache)) if (!spotCache[k]?.length) delete spotCache[k]; renderPlan(false); return; }
  const sp = e.target.closest('[data-spare]'); if (sp) { const p = pById(sp.dataset.spare), td = sp.dataset.spared != null ? +sp.dataset.spared : planDay; p.skip = false; p.pin = td; const dropped = await replanDay(td, [p.id]); toast(dropped.includes(p.id) ? `Doesn't fit on Day ${td + 1}` : `Added to Day ${td + 1} ✓`); if (td !== planDay && !dropped.includes(p.id)) planDay = td; renderPlan(false); return; }
  const fo = e.target.closest('[data-focus]'); if (fo && !e.target.closest('a,button')) { const pl = pById(fo.dataset.focus); map?.flyTo({ center: [pl.lng, pl.lat], zoom: 16, padding: pad() }); }
});
// route geometry ---------------------------------------------------------
const geomCache = {}; const dayLines = {};
async function routeGeom(ll) {
  const key = S.settings.mode + ll.map(p => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join(';'); if (geomCache[key]) return geomCache[key];
  let g = null;
  if (ll.length >= 2 && S.matrix?.src === 'road') { try { const j = await osrmGet(S.settings.mode, `/route/v1/driving/${ll.map(p => p[1] + ',' + p[0]).join(';')}?overview=full&geometries=geojson&steps=false`, 20000);
    if (j.code === 'Ok') g = { line: j.routes[0].geometry.coordinates.map(c => [c[1], c[0]]), wps: j.waypoints.map(w => [w.location[1], w.location[0]]) }; } catch (e) {} }
  if (!g) g = { line: ll.slice(), wps: ll.slice() }; geomCache[key] = g; return g;
}
function dayWaypoints(ctx, days, di) {
  const pd = PL().days[di], { sim } = daySim(ctx, days, di), b = S.places[days[di].baseIdx];
  const ll = [pd.replan ? [pd.replan.pos.lat, pd.replan.pos.lng] : [b.lat, b.lng]], visitWp = [], spots = [];
  for (const e of sim.ev) {
    if (e.type === 'visit') { visitWp.push(ll.length); ll.push([S.places[e.idx].lat, S.places[e.idx].lng]); }
    else if (e.type === 'break' || isMeal(e.type)) { const pk = pickFor(di, e, pd); if (pk) { ll.push([pk.lat, pk.lng]); spots.push({ ...pk, type: e.type, key: brkKey(di, e), list: spotsFor(e, pd) }); } }
  }
  ll.push([b.lat, b.lng]); return { ll, visitWp, sim, spots };
}
let drawN = 0;
async function drawPlanMap(fitIt = true) {
  if (!map) return; const my = ++drawN; clearMk('sugg'); clearMk('pick'); clearMk('hotel'); clearMk('plan'); clearMk('cafe');
  if (!S.plans || S.planHash !== planHash()) { setData('route', fc([])); return; }
  const ctx = buildCtx(), days = buildDays(), feats = [], pts = [];
  const sel = S.step === 'go' ? S.track.day : planDay;
  for (let di = 0; di < days.length; di++) {
    const { ll, visitWp, sim, spots } = dayWaypoints(ctx, days, di); const g = await routeGeom(ll); if (my !== drawN) return;
    dayLines[di] = { ...g, visitWp, spots };
    const on = di === sel, col = DAYCOL[di % 14];
    feats.push({ type: 'Feature', properties: { color: col, dim: !on, off: on ? 0 : ((di % 3) - 1) * 4 }, geometry: { type: 'LineString', coordinates: g.line.map(p => [p[1], p[0]]) } });
    if (!on) continue;
    sim.ev.filter(e => e.type === 'visit').forEach((e, i) => { const p = S.places[e.idx]; pts.push([p.lat, p.lng]);
      pinPrev(addMk('plan', p.lat, p.lng, logFor(di).v[p.id] ? '✓' : PL().days[di].replan ? '•' : i + 1, 'num', `background:${col}`, () => pinShow(placeInfo(p, `${Core.fmt(e.start)}–${Core.fmt(e.end)}`)), p.name), () => placeInfo(p, `${Core.fmt(e.start)}–${Core.fmt(e.end)}`)); });
    spots.forEach(s => { const m = addMk('cafe', s.lat, s.lng, s.type === 'lunch' ? '🍝' : s.type === 'dinner' ? '🍷' : '☕', 'cafe', 'width:30px;height:30px;font-size:15px', () => openSpot(s.key));
      if (m && matchMedia('(hover:hover)').matches) { m.getElement().addEventListener('mouseenter', () => pop(s.lat, s.lng, `<b>${esc(s.name)}</b>${s.rating ? '<br>★ ' + s.rating.toFixed(1) + (s.price ? ' · ' + s.price : '') : ''}<br><small>Click to see other options</small>`)); m.getElement().addEventListener('mouseleave', () => popup?.remove()); } });
    PL().days[di].replan?.done.forEach(id => { const p = pById(id); if (p) addMk('plan', p.lat, p.lng, '✓', 'num', `background:${col}`); });
    const T = days[di].travel;
    if (T) { const a = T.ha || T.A, b = T.hb || T.B; if (a && b) feats.push({ type: 'Feature', properties: { color: '#1B9C94', dim: false }, geometry: { type: 'LineString', coordinates: arc(a, b) } });
      if (T.hb) pts.push([T.hb.lat, T.hb.lng]); }
  }
  feats.sort((a, b) => (b.properties.dim ? 1 : 0) - (a.properties.dim ? 1 : 0));
  setData('route', fc(feats)); setDash();
  clearMk('hub'); const T = days[sel]?.travel; if (T) [T.ha, T.hb].forEach(hh => hh && addMk('hub', hh.lat, hh.lng, T.L.M.e, 'cafe', 'background:#fff;width:30px;height:30px', () => pop(hh.lat, hh.lng, `<b>${esc(hh.name)}</b><br>${esc(hh.addr || '')}`), hh.name));
  const sb = S.places[days[sel]?.baseIdx]; if (sb) { pinPrev(addMk('hotel', sb.lat, sb.lng, '🏠', 'home', '', () => pinShow(baseInfo(sb)), sb.name), () => baseInfo(sb)); pts.push([sb.lat, sb.lng]); }
  if (fitIt) fit(pts);
}
// picker: alternatives for one coffee/lunch/dinner slot, shown on the map
function spotPicker(key, lat, lng) {
  const di = +key.split(':')[0], ctx = buildCtx(), days = buildDays(), pd = PL().days[di];
  const e = (daySim(ctx, days, di).sim.ev || []).find(x => (x.type === 'break' || isMeal(x.type)) && brkKey(di, x) === key); if (!e) return;
  const list = spotsFor(e, pd) || [], pk = pickFor(di, e, pd), title = e.type === 'lunch' ? '🍝 Lunch' : e.type === 'dinner' ? '🍷 Dinner' : e.rest ? '😴 Rest and nap time' : '☕ Coffee break';
  const html = `<div class="pk"><b>${title} · ${Core.fmt(e.start)}</b>${list.map(x => `<button class="pkrow ${pk && pk.name === x.name ? 'on' : ''}" data-pk="${esc(key)}" data-name="${esc(x.name)}"><span>${x.kind === 'restaurant' ? '🍽️' : x.kind === 'ice_cream' ? '🍦' : '☕'}</span><span><b>${esc(x.name)}</b><small>${x.cuisine ? esc(x.cuisine) + ' · ' : ''}${walkMin(x.d)} min walk</small></span>${pk && pk.name === x.name ? '<i>✓</i>' : ''}</button>`).join('')}<button class="pkrow" data-pk="${esc(key)}" data-name="none"><span>🚫</span><span><b>Skip this stop</b></span></button></div>`;
  pop(lat, lng, html); hoverSpots(list, key);
}
function hoverSpots(list, key) { clearMk('alt'); list.forEach(x => addMk('alt', x.lat, x.lng, x.kind === 'restaurant' ? '🍽️' : '☕', 'cafe', 'opacity:.75;width:22px;height:22px;font-size:11px', () => { S.picks[key] = x.name; save(); popup?.remove(); clearMk('alt'); if (S.step === 'plan') renderPlan(false); else drawPlanMap(false); toast('Switched to ' + x.name); }, x.name)); }
document.addEventListener('click', e => { const b = e.target.closest('[data-pk]'); if (!b) return; S.picks[b.dataset.pk] = b.dataset.name; save(); popup?.remove(); clearMk('alt'); if (S.step === 'plan') renderPlan(false); else drawPlanMap(false); toast(b.dataset.name === 'none' ? 'Skipped' : 'Switched to ' + b.dataset.name); });
function drawExtras(di) { clearMk('extra'); logFor(di).x.forEach(x => addMk('extra', x.lat, x.lng, '📍', 'cafe', 'background:#efeaff', () => pop(x.lat, x.lng, `<b>${esc(x.name)}</b><br>unplanned stop`), x.name)); }
// exports
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
async function exportIcs() {   // AT-20: times in each city's own time zone, with place, link and notes
  const ctx = buildCtx(), days = buildDays(), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//amova//EN', 'CALSCALE:GREGORIAN'], dt = (ds, m) => ds.replace(/-/g, '') + 'T' + Core.fmt(m).replace(':', '') + '00';
  const tx = v => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'), tzs = {};
  for (const c of cities()) tzs[c.id] = await cityTz(c);
  const off = (tz, ds) => { try { const m = /GMT([+-]\d{1,2})(?::?(\d{2}))?/.exec(new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(ds + 'T12:00:00Z')).find(x => x.type === 'timeZoneName')?.value || '') || [];
    const h = +(m[1] || 0), mm = +(m[2] || 0); return (h < 0 || Object.is(h, -0) ? '-' : '+') + String(Math.abs(h)).padStart(2, '0') + String(mm).padStart(2, '0'); } catch (e) { return '+0000'; } };
  const used = new Set(); days.forEach(d => { const tz = tzs[d.city]; if (tz && !used.has(tz)) { used.add(tz); const o = off(tz, d.date); L.push('BEGIN:VTIMEZONE', 'TZID:' + tz, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:' + o, 'TZOFFSETTO:' + o, 'TZNAME:' + tz.split('/').pop(), 'END:STANDARD', 'END:VTIMEZONE'); } });
  const stamp = 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  days.forEach((d, di) => { const tz = tzs[d.city], T = (k, m) => tz ? `${k};TZID=${tz}:${dt(d.date, m)}` : `${k}:${dt(d.date, m)}`;
    (daySim(ctx, days, di).sim.ev || []).forEach(e => {
      if (e.type === 'visit') { const p = S.places[e.idx], bi = typeof bookInfo === 'function' ? bookInfo(p) : null;
        L.push('BEGIN:VEVENT', 'UID:' + p.id + di + '@amovatravel.com', stamp, T('DTSTART', e.start), T('DTEND', e.end), 'SUMMARY:' + tx(p.name), 'LOCATION:' + tx([p.name, p.addr, cities().find(c => c.id === p.city)?.name].filter(Boolean).join(', ')), 'GEO:' + p.lat + ';' + p.lng, 'URL:https://amovatravel.com/',
          'DESCRIPTION:' + tx(['Day ' + (di + 1) + ' · ' + dayTitle(di), bi ? 'Book ahead: tickets often sell out.' : '', p.fixed ? 'Ticket time ' + p.fixed : '', 'Planned with Amova'].filter(Boolean).join('\n')), 'END:VEVENT'); }
      else if (isMeal(e.type)) { const pk = pickFor(di, e, PL().days[di]);
        L.push('BEGIN:VEVENT', 'UID:' + e.type + di + '@amovatravel.com', stamp, T('DTSTART', e.start), T('DTEND', e.end), 'SUMMARY:' + tx((e.type === 'lunch' ? 'Lunch' : 'Dinner') + (pk ? ' · ' + pk.name : '')), 'TRANSP:TRANSPARENT', 'END:VEVENT'); } }); });
  L.push('END:VCALENDAR'); download('trip.ics', L.join('\r\n'), 'text/calendar'); }

// Add to calendar: writes the plan straight into the signed-in Google or Outlook calendar (replacing what Amova added before); otherwise downloads a calendar file.
async function cityTz(c) { if (c?.tz) return c.tz;
  try { const j = await fetchT(`${API}/wx?k=forecast&latitude=${c.lat}&longitude=${c.lng}&timezone=auto&forecast_days=1&daily=weather_code`, 8000).then(r => r.json()); if (j.timezone) { c.tz = j.timezone; save(); } } catch (e) {}
  return c?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone; }
async function addToCalendar() {
  const l = links().find(x => x.calw && S.account && x.prov === S.account.provider && x.email === S.account.email) || links().find(x => x.calw);
  if (!l) return exportIcs();
  if (!needPro('calendar')) return;   // writing into the calendar is Pro; the calendar file stays free
  const btn = $('#ics'); btn.disabled = true; const old = btn.textContent; btn.textContent = 'Adding…';
  try {
    const tok = await linkToken(l, true), H = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, ctx = buildCtx(), days = buildDays(), evs = [];
    for (let di = 0; di < days.length; di++) { const c = dayCity(di), tz = await cityTz(c), d = days[di];
      (daySim(ctx, days, di).sim.ev || []).forEach(e => { if (e.type !== 'visit') return; const p = S.places[e.idx];
        evs.push({ title: p.name, start: d.date + 'T' + Core.fmt(e.start) + ':00', end: d.date + 'T' + Core.fmt(e.end) + ':00', tz, where: p.addr || `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`, note: `Day ${di + 1} in ${c?.name || ''} · planned with Amova` }); }); }
    if (!evs.length) { toast('Make a plan first'); return; }
    const key = l.prov + ':' + l.email; S.calAdded ||= {}; const prev = S.calAdded[key] || [];
    const G = 'https://www.googleapis.com/calendar/v3/calendars/primary/events', M = 'https://graph.microsoft.com/v1.0/me/events';
    for (const id of prev) await fetch((l.prov === 'google' ? G : M) + '/' + encodeURIComponent(id), { method: 'DELETE', headers: H }).catch(() => {});
    const ids = [];
    for (const [i, e] of evs.entries()) { if (i) await sleep(120);
      const body = l.prov === 'google'
        ? { summary: e.title, location: e.where, description: e.note, start: { dateTime: e.start, timeZone: e.tz }, end: { dateTime: e.end, timeZone: e.tz }, extendedProperties: { private: { amova: '1', amova_trip: S.tripId || '' } }, reminders: { useDefault: false } }
        : { subject: e.title, location: { displayName: e.where }, body: { contentType: 'text', content: e.note }, start: { dateTime: e.start, timeZone: e.tz }, end: { dateTime: e.end, timeZone: e.tz }, isReminderOn: false };
      const r = await fetch(l.prov === 'google' ? G : M, { method: 'POST', headers: H, body: JSON.stringify(body) }).then(r => r.json());
      if (r.error) throw new Error(r.error.message || 'Calendar refused the event'); ids.push(r.id); }
    S.calAdded[key] = ids; saveNow(); track('calendar:' + l.prov);
    toast(`📅 ${ids.length} stops added to ${l.prov === 'google' ? 'Google Calendar' : 'Outlook'} (${l.email})${prev.length ? ', replacing the earlier plan' : ''}`);
  } catch (e) { toast((e.message || 'Could not add to your calendar') + ' — downloading a calendar file instead'); exportIcs(); }
  finally { btn.disabled = false; btn.textContent = old; }
}

// ================= offline maps =================
// Saves the street map for every city on the trip (plus the map library, fonts and icons) so the map, plan and navigation work with no signal.
const OFF_CACHE = 'amova-offline-v1';
const lon2t = (lng, z) => Math.floor((lng + 180) / 360 * 2 ** z), lat2t = (lat, z) => Math.floor((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z);
function cityBox(c) { const pts = [c, ...S.places.filter(p => p.city === c.id)], pad = 0.02;
  let [w, so, e, n] = [Math.min(...pts.map(p => p.lng)), Math.min(...pts.map(p => p.lat)), Math.max(...pts.map(p => p.lng)), Math.max(...pts.map(p => p.lat))];
  w -= pad; e += pad; so -= pad; n += pad; const cx = (w + e) / 2, cy = (so + n) / 2, mw = 0.04, mh = 0.03;
  if (e - w < mw * 2) { w = cx - mw; e = cx + mw; } if (n - so < mh * 2) { so = cy - mh; n = cy + mh; } return [w, so, e, n]; }
let OFFL_LABEL = '';   // progress label while saving, kept across plan re-renders
const offlSet = t => { OFFL_LABEL = t; const b = $('#offl'); if (b) b.textContent = t; };
async function saveOffline() {
  if (!S.offline?.at && !needPro('offline')) return;
  if (!('caches' in window)) return toast('This browser cannot save maps offline');
  const btn = $('#offl'); if (OFFL_LABEL) return; btn.disabled = true; offlSet('Saving map… 0%');
  try {
    const tj = await fetchT('https://tiles.openfreemap.org/planet', 15000).then(r => r.json()), tpl = tj.tiles[0], maxz = Math.min(14, tj.maxzoom || 14);
    const urls = new Set([STYLES[0], 'https://tiles.openfreemap.org/planet', 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.css']);
    const st = await fetchT(STYLES[0], 15000).then(r => r.json());
    if (st.sprite) ['', '@2x'].forEach(x => ['.json', '.png'].forEach(ext => urls.add(st.sprite + x + ext)));
    const fonts = new Set(); st.layers.forEach(l => (l.layout?.['text-font'] || []).forEach(f => fonts.add(f)));
    fonts.forEach(f => ['0-255', '256-511', '512-767', '768-1023', '1536-1791', '8192-8447'].forEach(r => urls.add(st.glyphs.replace('{fontstack}', encodeURIComponent(f)).replace('{range}', r))));
    // OpenFreeMap's terms: at most 3,000 tiles and 50 MB per download, at most 4 requests at once. Big trips drop the closest zoom levels to fit.
    let tiles; for (let top = maxz; top >= 10; top--) { tiles = new Set();
      for (const c of cities()) { const [w, so, e, n] = cityBox(c);
        for (let z = 4; z <= top; z++) for (let x = lon2t(w, z); x <= lon2t(e, z); x++) for (let y = lat2t(n, z); y <= lat2t(so, z); y++) tiles.add(tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y)); }
      if (tiles.size <= 3000) break; }
    [...tiles].slice(0, 3000).forEach(u => urls.add(u));
    const list = [...urls], cache = await caches.open(OFF_CACHE); let done = 0, bytes = 0, fail = 0;
    const worker = async () => { while (list.length && bytes < 50 * 1048576) { const u = list.shift(); try { const r = await fetchT(u, 20000); if (r.ok) { bytes += +(r.headers.get('content-length') || 0) || (await r.clone().arrayBuffer()).byteLength; await cache.put(u, r); } else fail++; } catch (x) { fail++; }
      if (++done % 20 === 0) offlSet(`Saving map… ${Math.round(done / urls.size * 100)}%`); } };
    await Promise.all(Array.from({ length: 4 }, worker));
    navigator.storage?.persist?.().catch(() => {});
    offlSet('Saving audio guides…'); await saveGuidesOffline().catch(() => 0);
    S.offline = { at: Date.now(), cities: cities().map(c => c.id), mb: Math.round(bytes / 1048576 * 10) / 10 }; saveNow(); track('offline');
    OFFL_LABEL = ''; offlSet('Map saved offline ✓'); OFFL_LABEL = ''; toast(`🗺️ Map saved for offline use (${S.offline.mb} MB${fail ? `, ${fail} pieces missed — try again on Wi-Fi` : ''})`);
  } catch (e) { OFFL_LABEL = ''; offlSet('Save map offline'); OFFL_LABEL = ''; toast('Could not save the map — check your connection and try again'); }
  finally { OFFL_LABEL = ''; const b = $('#offl'); if (b) b.disabled = false; }
}
function copyPlan() { const ctx = buildCtx(), days = buildDays(); let t = cities().map(c => c.name).join(' → ') + '\n';
  days.forEach((d, di) => { t += `\nDay ${di + 1} · ${dayTitle(di)} (${dayShort(di)})\n`; const pd = PL().days[di]; (daySim(ctx, days, di).sim.ev || []).forEach(e => { if (e.type === 'visit') t += `${Core.fmt(e.start)}  ${S.places[e.idx].name}\n`; else if (e.type === 'break' || isMeal(e.type)) { const pk = pickFor(di, e, pd); t += `${Core.fmt(e.start)}  ${e.type === 'break' ? 'Coffee' : e.type === 'lunch' ? 'Lunch' : 'Dinner'}${pk ? ' at ' + pk.name : ''}\n`; } }); });
  navigator.clipboard.writeText(t).then(() => toast('Copied ✓'), () => toast('Copy blocked')); }


// printable day sheets: one page per day with a route sketch, times, addresses, meals and the hotel; uses the browser's Print / Save as PDF
function routeSketch(pts, col) { if (pts.length < 2) return ''; const W = 300, H = 170, P = 14, la = pts.map(p => p.lat), lo = pts.map(p => p.lng), k = Math.cos(la[0] * Math.PI / 180);
  const x0 = Math.min(...lo), x1 = Math.max(...lo), y0 = Math.min(...la), y1 = Math.max(...la), sc = Math.min((W - 2 * P) / (((x1 - x0) * k) || 1e-6), (H - 2 * P) / ((y1 - y0) || 1e-6));
  const X = p => P + (p.lng - x0) * k * sc + ((W - 2 * P) - (x1 - x0) * k * sc) / 2, Y = p => H - P - (p.lat - y0) * sc - ((H - 2 * P) - (y1 - y0) * sc) / 2;
  return `<svg viewBox="0 0 ${W} ${H}" class="psk" role="img" aria-label="Route sketch"><polyline points="${pts.map(p => X(p).toFixed(1) + ',' + Y(p).toFixed(1)).join(' ')}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/>${pts.map(p => `<g><circle cx="${X(p).toFixed(1)}" cy="${Y(p).toFixed(1)}" r="${p.n ? 9 : 7}" fill="${p.n ? col : '#fff'}" stroke="${col}" stroke-width="2"/><text x="${X(p).toFixed(1)}" y="${(Y(p) + 3.5).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="${p.n ? '#fff' : col}">${p.n || 'H'}</text></g>`).join('')}</svg>`; }
function printDays() {
  if (!S.plans || S.planHash !== planHash()) return toast('Open Plan first so the days are built');
  const ctx = buildCtx(), days = buildDays(); let h = '';
  days.forEach((d, di) => { const pd = PL().days[di], { sim } = daySim(ctx, days, di), col = DAYCOL[di % 14], c = dayCity(di), w = wxOf(di), pts = [], rows = []; let n = 0;
    if (d.travel?.from?.name) rows.push(['', `<b>${d.travel.L?.M?.e || ''} Travel day from ${esc(d.travel.from.name)}</b>`, '']);
    for (const e of sim.ev) {
      if (e.type === 'start' && e.at >= 0) { const b = S.places[e.at]; pts.push({ lat: b.lat, lng: b.lng }); rows.push([Core.fmt(e.time), `<b>Leave ${esc(b.name)}</b>`, '']); }
      else if (e.type === 'visit') { n++; const p = S.places[e.idx], bk = bookInfo(p); pts.push({ lat: p.lat, lng: p.lng, n });
        rows.push([Core.fmt(e.start), `<span class="pn" style="background:${col}">${n}</span><b>${esc(p.name)}</b>${bk ? ' <i>· book ahead: ' + esc(bk.url.replace(/^https:\/\/(www\.)?/, '')) + '</i>' : ''}${p.addr ? `<small>${esc(p.addr)}</small>` : ''}`, `${Math.round(e.end - e.start)} min`]); }
      else if (e.type === 'break' || isMeal(e.type)) { const pk = pickFor(di, e, pd); rows.push([Core.fmt(e.start), `${brkTitle(e)}${pk ? ' · ' + esc(pk.name) : ''}`, `${Math.round(e.end - e.start)} min`]); }
      else if (e.type === 'end' && e.at >= 0) { pts.push({ lat: S.places[e.at].lat, lng: S.places[e.at].lng }); rows.push([Core.fmt(e.time), `<b>Back at ${esc(S.places[e.at].name)}</b>`, '']); }
    }
    h += `<section class="psheet"><header><div><small>Day ${di + 1} · ${esc(dayShort(di))} · ${esc(c?.name || '')}</small><h1>${esc(dayTitle(di))}</h1></div>${w ? `<span class="pw">${w.hi}° / ${w.lo}°${w.typical ? '' : w.rain != null ? ` · ${w.rain}% rain` : ''}</span>` : ''}</header>
      ${routeSketch(pts, col)}<table>${rows.map(r => `<tr><td class="pt">${r[0]}</td><td>${r[1]}</td><td class="pd">${r[2]}</td></tr>`).join('')}</table>
      <footer>Planned with Amova · ${n} stop${n === 1 ? '' : 's'} · ${fmtDur(sim.travel)} getting around</footer></section>`; });
  let box = $('#printBox'); if (!box) { box = document.createElement('div'); box.id = 'printBox'; box.setAttribute('aria-hidden', 'true'); document.body.appendChild(box); }
  box.innerHTML = h; track('print'); setTimeout(() => window.print(), 60);
}
// ================= GO =================
let watchId = null, sim = null, simTimer = null;
const nowClock = () => sim ? sim.clock : (new Date().getHours() * 60 + new Date().getMinutes() + new Date().getSeconds() / 60);
function dayOrder(di) { if (!S.plans || S.planHash !== planHash()) return []; const ctx = buildCtx(), days = buildDays(); if (!days[di]) return [];
  return (daySim(ctx, days, di).sim.ev || []).filter(e => e.type === 'visit').map(e => ({ id: S.places[e.idx].id, arrive: e.arrive, start: e.start, end: e.end, idx: e.idx })); }
// keep the picked day tile in the middle of its strip, without moving the page
function centerDay(sel) { requestAnimationFrame(() => { const on = document.querySelector(sel + ' .dcard.on'), st = on?.parentElement; if (!on || !st || st.scrollWidth <= st.clientWidth) return;
  const a = on.getBoundingClientRect(), b = st.getBoundingClientRect(); st.scrollLeft += (a.left - b.left) - (st.clientWidth - a.width) / 2; }); }
function renderGo() {
  if (!S.plans || S.planHash !== planHash()) { $('#goOut').innerHTML = `<h2>Ready when you are</h2><p style="color:var(--soft)">Make a plan first.</p>`; return; }
  const days = buildDays(); let di = S.track.day;
  if (!navOn && !navOff && todayIdx() >= 0) { navOn = true; setTimeout(startNav, 0); }
  if (navOn) { $('#goOut').innerHTML = `<div class="navhead"><span>Day ${di + 1} · ${dayShort(di)}</span><button class="mini" id="navExit">Day overview</button></div><div id="navBox"></div>`; navPanel(); return; }
  $('#goOut').innerHTML = `${todayIdx() >= 0 || sim ? '' : '<div class="navnote" style="margin-bottom:10px">Navigation starts by itself on trip days. Try it now with the demo walk.</div>'}<button class="cta teal" id="navStart" style="margin-bottom:10px">Navigate to next stop</button><div class="dcards">${days.map((d, i) => `<button class="dcard ${i === di ? 'on' : ''}" data-gday="${i}" style="--c:${DAYCOL[i % 14]}"><span>Day ${i + 1} · ${dayShort(i)}</span><b>${esc(dayTitle(i))}</b></button>`).join('')}</div>
   <div class="big"><small>Next stop</small><b id="gNext">—</b><span class="tag" id="gTag">not started</span></div>
   <div class="stats"><div class="stat"><b id="gVis">—</b><span>visited</span></div><div class="stat"><b id="gDist">—</b><span>covered</span></div><div class="stat"><b id="gX">—</b><span>extra stops</span></div></div>
   <div class="btn2"><button class="cta teal" id="gps">${watchId != null ? 'Stop tracking' : 'Live tracking'}</button><button class="cta ghost" id="simB">${sim ? 'Stop demo' : 'Demo walk'}</button></div>
   <div class="seg" style="justify-content:center;margin:4px 0 8px"><button class="pill sm ${S.settings.autoAdjust !== false ? 'on' : ''}" id="auto">Auto-adjust: ${S.settings.autoAdjust !== false ? 'On' : 'Off'}</button><button class="pill sm" id="replan">Re-plan now</button></div>
   <div class="legend"><span><i style="background:repeating-linear-gradient(90deg,#1B9C94 0 5px,transparent 5px 9px)"></i>plan</span><span><i style="background:#1B9C94"></i>your path</span><span><i style="background:#EE6A50"></i>detour</span></div>
   <div class="seg" style="justify-content:center"><button class="pill sm" id="gpx">Export path</button><button class="pill sm" id="clr">Clear day</button></div>`;
  updateStatus(); centerDay('#goOut');
}
$('#goOut').addEventListener('click', async e => {
  const d = e.target.closest('[data-gday]'); if (d) { S.track.day = +d.dataset.gday; save(); renderGo(); redrawTrack(); drawPlanMap(); drawExtras(S.track.day); return; }
  const id = e.target.closest('button')?.id;
  if (id === 'gps') { if (watchId != null) stopGps(); else startGps(); renderGo(); }
  if (id === 'simB') { if (sim) stopSim(); else await startSim(); renderGo(); }
  if (id === 'auto') { S.settings.autoAdjust = S.settings.autoAdjust === false; save(); renderGo(); }
  if (id === 'replan') replan(false);
  if (id === 'navStart') startNav();
  if (id === 'rideDone' || id === 'rideCancel') { const r = activeRide(); S.track.ride = null; if (id === 'rideDone' && r) { const o = dayOrder(S.track.day).find(o => S.places[o.idx]?.id === r.to); if (o) markVisited(o, nowClock()); toast('Welcome to ' + (pById(r.to)?.name || 'your stop')); } else toast('Ride cleared'); saveNow(); nav.to = null; if (nav.here) navUpdate(nav.here); else navPanel(); }
  if (id === 'navExit') stopNav();
  if (id === 'navSkip' || id === 'navHere') { const t = navTarget(); if (t) { if (id === 'navHere') { markVisited(t.o, nowClock()); if (S.settings.autoGuide !== false) playGuide(t.p.id); } else { S.track.visited[t.o.id] = -1; toast('Skipped ' + t.p.name); } nav.to = null; save(); if (nav.here) navUpdate(nav.here); else navPanel(); updateStatus(); } }
  if (id === 'gpx') exportGpx();
  if (id === 'clr') clearTrack();
});
function trackFeatures(di) { di = di ?? S.track.day; const pts = S.track.points.filter(p => p.d === di), F = []; let cur = null;
  for (const p of pts) { if (!cur || cur.on !== p.on) { const last = cur ? cur.c[cur.c.length - 1] : null; cur = { on: p.on, c: last ? [last] : [] }; F.push(cur); } cur.c.push([p.lng, p.lat]); }
  return fc(F.filter(f => f.c.length > 1).map(f => ({ type: 'Feature', properties: { color: f.on ? '#1B9C94' : '#EE6A50' }, geometry: { type: 'LineString', coordinates: f.c } }))); }
let meMk = null;
function redrawTrack() { setData('track', trackFeatures()); const pts = S.track.points.filter(p => p.d === S.track.day), last = pts[pts.length - 1];
  if (!map) return; if (!last) { meMk?.remove(); meMk = null; return; }
  if (!meMk) { const el = document.createElement('div'); el.className = 'me'; meMk = new maplibregl.Marker({ element: el }).setLngLat([last.lng, last.lat]).addTo(map); } else meMk.setLngLat([last.lng, last.lat]); }
let drawTick = 0;
function onPos(lat, lng, t, clock) {
  const di = S.track.day, line = dayLines[di]?.line, off = line ? Core.distToLine({ lat, lng }, line) > 120 : false, here = { lat, lng };
  const pts = S.track.points, last = pts[pts.length - 1];
  if (last && last.d === di && !sim && Core.hav(last, here) < 8) return;
  pts.push({ lat: +lat.toFixed(6), lng: +lng.toFixed(6), t, on: !off, d: di, c: clock });
  if (++drawTick % 2 === 0 || !sim) redrawTrack();
  const R = +S.settings.arriveRadius || 75, LG = logFor(di), order = dayOrder(di);
  const nextO = order.find(o => !S.track.visited[o.id]); S.track.near = S.track.near || {};
  for (const o of order) { if (S.track.visited[o.id]) continue; const inR = Core.hav(S.places[o.idx], here) <= R;
    if (!inR) { delete S.track.near[o.id]; continue; } S.track.near[o.id] ??= clock;
    if ((o === nextO && clock >= o.start - 60) || clock - S.track.near[o.id] >= 5) markVisited(o, S.track.near[o.id]); }
  for (const id in LG.v) { const p = pById(id); if (p && LG.v[id].d == null && Core.hav(p, here) > R * 1.6) LG.v[id].d = clock; }
  dwellCheck(di, here, clock);
  if (S.settings.autoAdjust !== false) autoAdjust(di, clock, order);
  updateStatus(); rideCheck(here); navUpdate(here); save();
}
function markVisited(o, clock) { S.track.visited[o.id] = clock; S.track.delays[o.id] = Math.round(clock - o.arrive); logFor(S.track.day).v[o.id] = { a: clock, d: null }; toast('✓ ' + S.places[o.idx].name); drawPlanMap(false); }
// unplanned stops: staying ~60 m for 12+ minutes away from any planned place
function dwellCheck(di, here, clock) {
  const st = S.track.stay;
  if (!st || st.d !== di || Core.hav(st, here) > 60) {
    if (st?.saved) { const x = logFor(st.d).x.find(x => x.id === st.saved); if (x) x.d = clock; }
    S.track.stay = { lat: here.lat, lng: here.lng, a: clock, d: di }; return;
  }
  if (st.saved || clock - st.a < 12) return;
  const known = S.places.concat(dayLines[di]?.spots || []).some(p => Core.hav(p, st) < 90); if (known) { st.saved = 'known'; return; }
  const x = { id: uid(), name: 'Unplanned stop', lat: st.lat, lng: st.lng, a: st.a, d: null }; logFor(di).x.push(x); st.saved = x.id;
  fetchT(`https://photon.komoot.io/reverse?lang=en&lat=${st.lat}&lon=${st.lng}`, 8000).then(r => r.json()).then(j => { const p = j.features?.[0]?.properties; if (p) x.name = p.name || p.street || x.name; save(); toast('📍 Saved: ' + x.name); drawExtras(di); }).catch(() => { toast('📍 Saved an unplanned stop'); drawExtras(di); });
}
// keep the plan honest: running late, or visiting out of order → re-plan the rest
function autoAdjust(di, clock, order) {
  if (clock - (S.track.lastAdj ?? -999) < 15) return;
  const next = order.find(o => !S.track.visited[o.id]); if (!next) return;
  const ni = order.indexOf(next), outOfOrder = order.slice(ni + 1).some(o => S.track.visited[o.id]);
  const late = clock - next.arrive > 20 && !S.track.visited[next.id];
  if (late || outOfOrder) { S.track.lastAdj = clock; replan(true, late ? 'Running late' : 'New order'); }
}
function updateStatus() {
  if (!$('#gNext')) return; const di = S.track.day, order = dayOrder(di), pts = S.track.points.filter(p => p.d === di), clock = nowClock();
  const next = order.find(o => !S.track.visited[o.id]);
  $('#gNext').textContent = next ? S.places[next.idx].name : order.length ? 'All done 🎉' : '—';
  const done = (PL().days[di].replan?.done.length || 0) + order.filter(o => S.track.visited[o.id]).length, total = (PL().days[di].replan?.done.length || 0) + order.length;
  $('#gVis').textContent = total ? `${done}/${total}` : '—';
  let dist = 0; for (let i = 1; i < pts.length; i++) dist += Core.hav(pts[i - 1], pts[i]);
  $('#gDist').textContent = pts.length ? fmtKm(dist) : '—'; $('#gX').textContent = logFor(di).x.length || '0';
  const lastV = order.filter(o => S.track.visited[o.id]).pop(); let delay = lastV ? S.track.delays[lastV.id] : null;
  if (next && pts.length && clock > next.arrive) delay = Math.max(delay ?? 0, Math.round(clock - next.arrive));
  const tag = $('#gTag'), clk = pts.length ? Core.fmt(clock) + ' · ' : '';
  if (delay == null) { tag.className = 'tag'; tag.textContent = pts.length ? clk + 'on the way' : (next ? 'planned ' + Core.fmt(next.start) : 'not started'); }
  else if (Math.abs(delay) <= 5) { tag.className = 'tag ok'; tag.textContent = clk + 'on time'; }
  else if (delay > 0) { tag.className = 'tag bad'; tag.textContent = clk + delay + ' min behind'; }
  else { tag.className = 'tag ok'; tag.textContent = clk + (-delay) + ' min ahead'; }
}

// ================= NAVIGATION MODE =================
// On a trip day, Go turns into a guide to the next stop: route from where you are, the next turn, distance, ETA and a live arrow.
let navOn = false, navOff = false, nav = { to: null, route: null, step: 0, at: 0, busy: false, heading: null, here: null };
const todayIdx = () => tripDates().indexOf(new Date().toLocaleDateString('en-CA'));
const brg = (a, b) => { const r = Math.PI / 180, y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r), x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r); return (Math.atan2(y, x) / r + 360) % 360; };
const compass = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
function navTarget() { const di = S.track.day, order = dayOrder(di), n = order.find(o => !S.track.visited[o.id]); return n ? { o: n, p: S.places[n.idx] } : null; }
function stepText(st) {
  const m = st.maneuver || {}, mod = (m.modifier || '').replace('slight ', 'slightly '), on = st.name ? ` onto <b>${esc(st.name)}</b>` : '';
  if (m.type === 'depart') return `Head ${compass(m.bearing_after || 0)}${st.name ? ' on <b>' + esc(st.name) + '</b>' : ''}`;
  if (m.type === 'arrive') return 'You\'ve arrived';
  if (m.type === 'roundabout' || m.type === 'rotary') return `At the roundabout, take exit ${m.exit || 1}${on}`;
  if (mod === 'straight') return `Continue straight${on}`;
  if (mod === 'uturn') return 'Turn around';
  return `${m.type === 'fork' ? 'Keep' : 'Turn'} ${mod || 'ahead'}${on}`;
}
const turnIcon = st => { const m = (st?.maneuver?.modifier || 'straight'); return m.includes('left') ? (m.includes('slight') ? '↖' : m.includes('sharp') ? '↰' : '←') : m.includes('right') ? (m.includes('slight') ? '↗' : m.includes('sharp') ? '↱' : '→') : m === 'uturn' ? '↶' : '↑'; };
async function navRoute(here, to) {
  if (nav.busy) return; nav.busy = true;
  try {
    const dd = Core.hav(here, to) * 1.25, L = S.settings.mode === 'foot' ? pickLeg(dd / 1.3, dd) : pickLeg(Infinity, dd), far = L.mode !== 'walk';
    const prof = L.mode === 'walk' || L.mode === 'metro' || L.mode === 'bus' ? 'foot' : 'car'; nav.lm = L.mode; nav.lsec = L.sec;
    const r = await osrmGet(prof === 'car' ? 'car' : 'foot', `/route/v1/${prof === 'car' ? 'driving' : 'foot'}/${here.lng},${here.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`, 10000);
    const rt = r.routes?.[0]; if (!rt) throw 0;
    nav.route = { line: rt.geometry.coordinates, steps: rt.legs[0].steps, dist: rt.distance, dur: L.mode === 'walk' ? rt.duration : L.mode === 'metro' || L.mode === 'bus' ? L.sec : rt.duration + (L.mode === 'drive' ? 300 : 360), car: prof === 'car', far, lm: L.mode }; nav.step = 0; nav.at = Date.now();
  } catch (e) { nav.route = null; }
  nav.busy = false; navDraw(); navPanel();
}
function navDraw() { setData('nav', fc(nav.route ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[nav.here.lng, nav.here.lat], ...nav.route.line] } }] : [])); }
function navUpdate(here) {
  if (!navOn) return; nav.here = here; const t = navTarget();
  if (!t) { nav.to = null; nav.route = null; navDraw(); return navPanel(); }
  const line = nav.route?.line, offRoute = line && Core.distToLine(here, line.map(c => [c[1], c[0]])) > 50;
  if (!nav.route || nav.to !== t.o.id || offRoute || Date.now() - nav.at > 120000) { nav.to = t.o.id; navRoute(here, t.p); }
  else { const st = nav.route.steps; while (nav.step < st.length - 1) { const ml = st[nav.step + 1].maneuver.location; if (Core.hav(here, { lat: ml[1], lng: ml[0] }) < 18) nav.step++; else break; } navDraw(); }
  if (!sim) map?.easeTo({ center: [here.lng, here.lat], zoom: Math.max(map.getZoom(), 16.5), bearing: nav.heading ?? 0, duration: 600 });
  navPanel();
}
// ---- iPhone lock screen and Dynamic Island (Live Activity) while Go navigation runs; only in the iOS app ----
const LA = { on: false, last: '', at: 0 };
const laPlugin = () => isNative() && window.Capacitor?.Plugins?.AmovaLiveActivity;
function liveSync(x) {
  const P = laPlugin(); if (!P) return;
  clearTimeout(LA.tm);
  if (!x) { if (LA.on) { LA.on = false; LA.last = ''; P.end().catch(() => {}); } return; }
  const sig = [x.stop, x.instruction, x.distance, Math.round(x.arrive / 60000)].join('|');
  if (sig === LA.last) return;
  if (LA.on && Date.now() - LA.at < 10000 && x.stop === LA.stop && x.instruction === LA.ins) { LA.tm = setTimeout(() => { if (LA.on) liveSync(x); }, 10050 - (Date.now() - LA.at)); return; }   // a new stop or turn goes out at once; distance-only changes at most every 10 s, the latest one when the 10 s are up (no stale lock screen if the phone stops moving)
  const di = S.track.day; LA.last = sig; LA.at = Date.now(); LA.stop = x.stop; LA.ins = x.instruction;
  const body = { day: `Day ${di + 1} · ${dayShort(di)}`, city: (cities().find(c => c.id === x.city) || cur())?.name || '', ...x };
  (LA.on ? P.update(body) : P.start(body)).then(r => { LA.on = !!(r?.started ?? r?.updated ?? LA.on); }).catch(() => {});
}
function stopsLeftToday() { return dayOrder(S.track.day).filter(o => !S.track.visited[o.id]).length; }
// ---- live public transport near you (Transit API, through Amova's server; off until the server has a Transit key) ----
const TR = { at: 0, key: '', busy: false, data: null, off: !location.pathname.includes('/staging/') && Date.now() < Date.UTC(2026, 11, 10, 17) };   // live departures go public on 10 Dec 2026, 10 business days after Amova's notice to Transit (their API terms)
function transitFetch(here) {
  if (TR.off || TR.busy || !here) return; const key = here.lat.toFixed(3) + ',' + here.lng.toFixed(3);
  if (key === TR.key && Date.now() - TR.at < 120000) return;
  TR.busy = true; TR.key = key; TR.at = Date.now();
  fetchT(`${API}/transit/near?lat=${here.lat.toFixed(5)}&lon=${here.lng.toFixed(5)}`, 9000).then(r => r.json()).then(j => { if (j.enabled === false) TR.off = true; else if (Array.isArray(j.routes)) TR.data = j; })
    .catch(() => {}).finally(() => { TR.busy = false; if (navOn) navPanel(); });
}
function transitCard(rt, here) {
  if (!rt || (rt.lm !== 'metro' && rt.lm !== 'bus') || TR.off) return ''; transitFetch(here);
  const R = (TR.data?.routes || []).slice(0, 5); if (!R.length) return TR.data ? '<div class="navnote">No public transport departures found near you right now.</div>' : '';
  const now = Date.now() / 1000, mins = t => Math.max(0, Math.round((t - now) / 60));
  return `<div class="trcard"><b>Departures near you</b>${R.map(r => `<div class="trrow"><span class="trln" style="background:#${esc(r.color || '444')};color:#${esc(r.text || 'fff')}">${esc(r.name)}</span><span class="trto">${esc(r.headsign || '')}<small>${esc(r.stop || '')}${r.dist ? ' · ' + fmtKm(r.dist) : ''}</small></span><span class="trt">${r.times.slice(0, 2).map(x => `${mins(x.t) ? mins(x.t) + ' min' : 'now'}${x.rt ? '<i title="live">•</i>' : ''}`).join(', ')}</span></div>`).join('')}<div class="trby"><img src="/img/powered-by-transit.svg" alt="Powered by Transit" width="112" height="37"><small>Times can change</small></div></div>`;
}
function navPanel() {
  const box = $('#navBox'); if (!box) return; const t = navTarget(), here = nav.here;
  if (!t) { liveSync(null); box.innerHTML = Object.keys(S.track.visited).length ? dayDoneCard(S.track.day) : `<div class="navdone"><b>That's everything for today 🎉</b><span>Head back to your hotel whenever you like.</span></div>`; return; }
  const ride = activeRide();
  if (ride && ride.to === t.p.id) { const dd = here ? Core.hav(here, t.p) : null, eta = dd != null ? Core.fmt(nowClock() + (dd * 1.3 / 8.5) / 60) : '—';
    liveSync({ stop: t.p.name, emoji: t.p.emoji || '📍', instruction: 'Riding with Uber', arrow: '🚘', distance: dd != null ? fmtKm(dd) : '', arrive: Date.now() + (dd != null ? dd * 1.3 / 8.5 : 900) * 1000, planned: Core.fmt(t.o.start), mode: 'Uber', stopsLeft: stopsLeftToday(), late: false, city: t.p.city });
    box.innerHTML = `<div class="navcard"><div class="navtop">${t.p.img ? `<img src="${esc(t.p.img)}" alt="">` : `<span class="navem">${t.p.emoji || '📍'}</span>`}<div><small>Riding with Uber to</small><b>${esc(t.p.name)}</b></div></div>
      <div class="navturn"><div class="navarrow rlogo2">Uber</div><div><b>Enjoy the ride</b><span>Amova follows your trip and picks up the guide when you arrive.</span></div></div>
      <div class="navstats"><div><b>${dd != null ? fmtKm(dd) : '—'}</b><span>to go</span></div><div><b>${eta}</b><span>arrive about</span></div><div><b>${Core.fmt(t.o.start)}</b><span>planned</span></div></div>
      <div class="navbtns"><a class="cta ghost" href="uber://" target="_blank" rel="noopener">Open Uber</a><button class="mini" id="rideDone">I've arrived</button><button class="mini" id="rideCancel">Cancel ride</button></div></div>`; return; }
  const p = t.p, rt = nav.route, d = here ? (rt ? rt.dist : Core.hav(here, p)) : null;
  const mins = rt ? rt.dur / 60 : d != null ? d / 1.3 / 60 : null, eta = mins != null ? Core.fmt(nowClock() + mins) : '—';
  const st = rt?.steps?.[nav.step + 1] || rt?.steps?.[nav.step], toTurn = st && here ? Core.hav(here, { lat: st.maneuver.location[1], lng: st.maneuver.location[0] }) : null;
  const b = here ? brg(here, st && rt ? { lat: st.maneuver.location[1], lng: st.maneuver.location[0] } : p) : 0, rot = b - (nav.heading ?? 0);
  const leave = t.o.start - (mins || 0), late = mins != null && nowClock() + mins > t.o.start + 5;
  liveSync({ stop: p.name, emoji: p.emoji || '📍', instruction: !here ? 'Finding you…' : rt && rt.lm !== 'walk' && rt.lm !== 'drive' ? `${rt.lm === 'metro' ? 'Take the metro' : rt.lm === 'bus' ? 'Take the bus' : rt.lm === 'uber' ? 'Take an Uber' : 'Take a taxi'} to ${p.name}` : st ? stepText(st).replace(/<[^>]+>/g, '') + (toTurn != null && nav.step < rt.steps.length - 1 ? ` in ${fmtKm(toTurn)}` : '') : `Head ${compass(b)}`,
    arrow: rt && rt.lm !== 'walk' && rt.lm !== 'drive' ? (MODES_T[rt.lm]?.e || '↑') : st ? turnIcon(st) : '↑', distance: d != null ? fmtKm(d) : '', arrive: Date.now() + (mins != null ? mins : 15) * 60000, planned: Core.fmt(t.o.start),
    mode: rt ? (rt.lm === 'walk' ? 'walking' : MODES_T[rt.lm]?.n || 'walking') : 'walking', stopsLeft: stopsLeftToday(), late, city: p.city });
  box.innerHTML = `<div class="navcard">
     <div class="navtop">${p.img ? `<img src="${esc(p.img)}" alt="">` : `<span class="navem">${p.emoji || '📍'}</span>`}<div><small>Next stop · planned ${Core.fmt(t.o.start)}</small><b>${esc(p.name)}</b></div></div>
     <div class="navturn"><div class="navarrow" style="transform:rotate(${Math.round(rot)}deg)">➤</div>
       <div>${!here ? '<b>Finding you…</b><span>Allow location when asked</span>' : rt && rt.lm !== 'walk' && rt.lm !== 'drive' ? `<b>${rt.lm === 'metro' ? 'Take the metro' : rt.lm === 'bus' ? 'Take the bus' : rt.lm === 'uber' ? 'Take an Uber' : 'Take a taxi'} to ${esc(p.name)}</b><span>${rt.lm === 'metro' || rt.lm === 'bus' ? 'Tap Route for the line, stop and times' : 'About ' + fmtDur(rt.dur / 60) + ' including pickup'}</span>` : rt ? `<b>${toTurn != null && nav.step < rt.steps.length - 1 ? fmtKm(toTurn) + ' · ' : ''}${stepText(st)}</b><span>${turnIcon(st)} then ${rt.steps[nav.step + 2] ? stepText(rt.steps[nav.step + 2]).replace(/<[^>]+>/g, '') : 'arrive'}</span>` : `<b>${fmtKm(d)} ${compass(b)}</b><span>Getting directions…</span>`}</div></div>
     <div class="navstats"><div><b>${d != null ? fmtKm(d) : '—'}</b><span>to go</span></div><div><b>${mins != null ? fmtDur(mins) : '—'}</b><span>${rt ? (MODES_T[rt.lm]?.e || '') + ' ' + (rt.lm === 'walk' ? 'walking' : 'by ' + MODES_T[rt.lm].n) : 'walking'}</span></div><div><b class="${late ? 'bad' : ''}">${eta}</b><span>arrive</span></div></div>
     ${transitCard(rt, here)}
     ${rt?.far ? `<div class="navnote">Too far to walk comfortably — ${rt.lm === 'uber' ? 'an Uber' : rt.lm === 'taxi' ? 'a taxi' : rt.lm === 'drive' ? 'driving' : 'the ' + MODES_T[rt.lm].n} is best here.${rt.lm === 'metro' || rt.lm === 'bus' ? ' The map app shows the line and stop.' : ''}</div>` : mins != null && nowClock() < leave - 5 ? `<div class="navnote">${Core.hav(here || p, p) > 30 && nav.route ? `You'll be about ${fmtDur(leave - nowClock())} early — no rush.` : `You have time — leave by ${Core.fmt(leave)}.`}</div>` : ''}
     <div class="navbtns">${rt && (rt.lm === 'uber' || rt.lm === 'taxi') && modes().includes('uber') ? `<a class="cta uber" data-ride="${p.id}" href="${uberUrl(here, p)}" target="_blank" rel="noopener">Book Uber</a>` : ''}<a class="cta ${rt && (rt.lm === 'uber' || rt.lm === 'taxi') && modes().includes('uber') ? 'ghost' : 'teal'}" href="${here ? navUrl(here, p, rt?.lm === 'uber' ? 'taxi' : rt?.lm) : '#'}" target="_blank" rel="noopener">${rt && rt.lm !== 'walk' && rt.lm !== 'drive' ? 'Route' : 'Open in ' + (S.settings.nav === 'google' ? 'Google' : 'Apple') + ' Maps'}</a><button class="mini" id="navHere">I'm here</button><button class="mini" id="navSkip">Skip</button></div>
   </div>`;
}
async function startNav() {
  navOn = true; navOff = false; nav = { ...nav, to: null, route: null, step: 0 };
  if (todayIdx() >= 0) S.track.day = todayIdx();
  if (!sim && watchId == null) startGps();
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch (e) {}
  window.addEventListener('deviceorientation', onHeading, true); renderGo();
  const last = S.track.points.filter(p => p.d === S.track.day).pop(); if (last) navUpdate(last);
}
function onHeading(e) { const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null); if (h == null) return; if (nav.heading == null || Math.abs(h - nav.heading) > 8) { nav.heading = h; navPanel(); } }
function stopNav() { liveSync(null); navOn = false; navOff = true; window.removeEventListener('deviceorientation', onHeading, true); setData('nav', fc([])); map?.easeTo({ bearing: 0, duration: 400 }); renderGo(); drawPlanMap(true); }

// ================= SHARING =================
// A share link carries the whole trip (compressed) plus the access level. Live co-editing between accounts needs the Amova server.
const ROLES = { view: 'Can view', edit: 'Can edit' };
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function packTrip(role, from) {
  const t = JSON.parse(JSON.stringify(S)); t.suggBy = {}; t.hotelBy = {}; t.matrix = null; t.plans = null; t.planHash = null; t.track = { points: [], visited: {}, delays: {}, day: 0 }; t.ai = null; t.share = null; for (const k of ['links', 'mail', 'account', 'welcomed', 'locAsked', 'syncedAt', 'syncHash']) delete t[k];
  t.settings = { ...t.settings, gkey: '' }; t.places.forEach(p => { delete p.img; });
  const body = JSON.stringify({ trip: t, role, from: from || '', at: Date.now() });
  try { const cs = new Blob([body]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(await new Response(cs).arrayBuffer()); }
  catch (e) { return 'j' + b64u(new TextEncoder().encode(body)); }
}
async function unpackTrip(code) {
  const raw = unb64u(code.slice(1));
  const txt = code[0] === 'z' ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw);
  return JSON.parse(txt);
}
const autoTripName = t => { const cs = (t.cities || []).map(c => c.name); if (!cs.length) return ''; const d = t.settings?.startDate || (t.created ? isoDay(new Date(t.created)) : '');   // AT-14: "Paris · May 12–15, 2027"
  if (!d) return cs.join(' + '); const n = (t.cities || []).reduce((x, c) => x + Math.max(1, +c.nights || 1), 0), a = new Date(d + 'T12:00:00Z'), b = new Date(a.getTime() + Math.max(0, n) * 864e5);
  let r = ''; try { const f = new Intl.DateTimeFormat(typeof LOC !== 'undefined' ? LOC : 'en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); r = f.formatRange ? f.formatRange(a, b) : f.format(a); } catch (e) { r = d; }
  if (typeof LI === 'number' && LI >= 2 && r && r !== d) r = '\u2067' + r + '\u2069';
  return cs.join(' + ') + ' · ' + r; };
const tripName = () => autoTripName(S) || 'my trip';
// ---- Trip costs (checklist #66): what the trip will cost, split by category, and ways to save ----
// Free: the trip total and the cost per day. Pro: the breakdown, ways to save and a CSV export.
// Figures are marked "live" (a live hotel rate), "booked" or "estimate" (typical prices; FX rates are approximate).
const FX = { USD: 1, CAD: 1.38, EUR: 0.92, GBP: 0.79, AUD: 1.52, NZD: 1.68, CHF: 0.88, JPY: 152, INR: 84, AED: 3.67, SEK: 10.6, NOK: 10.9, DKK: 6.9, MXN: 18, TRY: 34 };
const fxTo = (v, from, to) => (FX[from] && FX[to]) ? v / FX[from] * FX[to] : v;
const COST_USD = { night: 140, food: 55, transit: 8, taxi: 30, ticket: 25, sight: 6, carDay: 55, fuelKm: 0.12,
  leg: { flight: d => 60 + d * 0.11, train: d => 15 + d * 0.14, bus: d => 8 + d * 0.07, ferry: d => 20 + d * 0.15, car: d => d * 0.12 } };
// ================= trip budget =================
// Each trip can have a budget. A meter at the top of every step compares it with the estimated cost (green under, red over),
// hotels show whether they fit, and "Fit my budget" changes the plan to come in under it. Trip style (budget / comfort / luxury)
// sets the typical hotel and food prices the estimate uses.
var BSTYLE = { budget: { n: 'Budget', night: 80, food: 32, e: '🎒' }, comfort: { n: 'Comfort', night: 140, food: 55, e: '🧳' }, luxury: { n: 'Luxury', night: 320, food: 120, e: '✨' } };
const bStyle = () => BSTYLE[S.settings.style] || BSTYLE.comfort;
function budState() { const b = +S.settings.budget || 0; if (!cities().length) return null; const T = tripCosts(); return { b, T, left: b - T.total, over: b > 0 && T.total > b }; }
// what a hotel may cost per room per night to stay inside the budget, after everything else
function budNightCap() { const s = budState(); if (!s || !s.b) return 0; const stay = s.T.by.Stay || 0, rest = s.T.total - stay, nights = cities().reduce((n, c) => n + nightsOf(c), 0) || 1, rooms = Math.ceil(pplCount() / 2);
  return Math.max(0, Math.floor((s.b - rest) / nights / rooms)); }
function hotelBud(x) { const cap = budNightCap(), n = x.rate && !x.rate.none ? fxTo(x.rate.night || 0, x.rate.cur || myCurrency(), myCurrency()) : 0; if (!cap || !n) return null; return n <= cap ? { ok: true } : { ok: false, by: Math.round(n - cap) }; }
function renderBud() { try { renderTripBar(); } catch (e) {} const el = $('#budBar'); if (!el) return; const s = cities().length && S.step !== 'go' ? budState() : null; if (!s) { el.innerHTML = ''; return; }
  const m = v => money(Math.abs(Math.round(v)), s.T.cur);
  if (!s.b) { el.innerHTML = `<button class="budbar unset" data-bud><span class="bi" aria-hidden="true">💰</span><span class="bt"><b>Set a trip budget</b><small>${S.places.some(p => p.type === 'base' && !p.temp) || stops().length ? `<span>Estimated so far</span> ${m(s.T.total)}` : '<span>Add a hotel or places to estimate</span>'}</small></span><span class="pa">›</span></button>`; return; }
  const pct = Math.min(100, s.T.total / s.b * 100);
  el.innerHTML = `<button class="budbar ${s.over ? 'over' : 'ok'}" data-bud aria-label="Budget: ${m(s.T.total)} of ${m(s.b)}"><span class="bi" aria-hidden="true">${s.over ? '⚠️' : '✓'}</span><span class="bt"><b>${m(s.T.total)} <span>of</span> ${m(s.b)}</b><small>${s.over ? `<span>${m(-s.left)} over budget</span>` : `<span>${m(s.left)} under budget</span>`}</small><i class="bm"><i style="width:${pct}%"></i></i></span><span class="pa">›</span></button>`; }
// Fit my budget: the changes Amova can make by itself, cheapest pain first; it says what it changed
document.addEventListener('click', e => { if (e.target.closest('[data-bud]')) { track('budget:open'); openCosts(); } });
function fitBudget() { const s0 = budState(); if (!s0?.b) return []; const done = []; let s = s0;
  const again = () => (s = budState());
  if (s.over && modes().some(m => m === 'taxi' || m === 'uber') && modes().some(m => m === 'metro' || m === 'bus')) { S.settings.modes = modes().filter(m => m !== 'taxi' && m !== 'uber'); S.matrix = null; done.push('Metro and buses instead of taxis'); again(); }
  if (s.over) { const paid = S.places.filter(p => p.auto && !p.skip && p.type !== 'base' && bookInfo(p)); if (paid.length) { paid.forEach(p => { p.skip = true; p.dismissed = true; }); done.push(`${paid.length} suggested paid sights left out`); again(); } }
  if (s.over && S.settings.style === 'luxury') { S.settings.style = 'comfort'; done.push('Comfort hotels and restaurants instead of luxury'); again(); }
  if (s.over && (S.settings.style || 'comfort') === 'comfort') { S.settings.style = 'budget'; done.push('Simpler hotels and restaurants'); again(); }
  const cap = budNightCap(); if (cap && !PREF.hotel.min && (!PREF.hotel.max || +PREF.hotel.max > cap)) { PREF.hotel.max = String(cap); savePref(); done.push(`Hotels up to ${money(cap, myCurrency())} a night`); }
  save(); track('budget:fit'); return done; }
function budEditor(T) { const st = S.settings, s = budState(), m = v => money(Math.abs(Math.round(v)), T.cur);
  return `<div class="budbox"><div class="lbl" style="margin-top:0">Trip budget</div>
    <div class="budin"><input class="input" id="budAmt" inputmode="numeric" placeholder="e.g. 3000" value="${st.budget || ''}" aria-label="Trip budget"><span>${esc(T.cur)}</span><button class="mini teal" id="budSave">Save</button></div>
    <div class="lbl">Trip style</div><div class="fchips">${Object.entries(BSTYLE).map(([k, v]) => `<button class="pill sm ${(st.style || 'comfort') === k ? 'on' : ''}" data-bstyle="${k}">${v.e} <span>${v.n}</span></button>`).join('')}</div>
    ${s?.b ? `<div class="budstat ${s.over ? 'over' : 'ok'}"><b>${s.over ? `<span>${m(-s.left)} over budget</span>` : `<span>${m(s.left)} under budget</span>`}</b>${budNightCap() ? `<small><span>Hotels up to</span> ${m(budNightCap())} <span>a night keep you on budget</span></small>` : ''}</div>${s.over ? `<button class="cta teal" id="budFit" style="margin-top:8px">Fit my budget${proNow() ? '' : ' <span class="probadge">PRO</span>'}</button>` : ''}` : ''}</div>`; }
// ================= confirm and book =================
// After the traveller is happy with the plan: one list of everything the trip still needs to book (flights, a hotel per city, trains,
// the rental car, timed tickets). Each opens the partner already filled in with the dates, travellers, children's ages and budget.
// Items tick off when marked booked or when a confirmation email is imported. (Booking and paying inside Amova needs partner booking APIs: not yet.)
// Google Flights takes the whole search in words, so stops, times, cabin, bags and airlines all apply
const gFlights = (a, b, d) => `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${a} to ${b}${d ? ' on ' + d : ''} ${flightPrefWords()}`.trim())}`;
// Travel insurance: SafetyWing Nomad Insurance through Amova's Ambassador link (10% referral, joined 13 Dec 2026).
// CJ applications (World Nomads, Heymondo, Travel Guard) are pending; Insurance is sold by the partner, never by Amova.
// eSIM: Simbye through Awin (advertiser 107814, joined 15 Dec 2026; 15-20% commission, 30-day cookie, deep links).
const ESIM_URL = () => 'https://www.awin1.com/cread.php?awinmid=107814&awinaffid=3174242&ued=' + encodeURIComponent('https://simbye.com/');
const INS_URL = () => 'https://safetywing.com/nomad-insurance?referenceID=26656793&utm_source=26656793&utm_medium=Ambassador';
// SafetyWing's own price calculator (loaded only when the traveller taps "See price"), filled in with the trip dates and US travel.
const SW_JS = 'https://storage.googleapis.com/safetywing-static/widget/safetywing-price-widget-v2.js';
const inUS = c => /united states|^usa?$/i.test(c.country || '') || (c.lat > 24 && c.lat < 50 && c.lng > -125 && c.lng < -66) || (c.lat > 51 && c.lng < -130) || (c.lat > 18 && c.lat < 23 && c.lng < -154 && c.lng > -161);
function showInsPrice(box) { const iso = tripDates();
  box.innerHTML = '<div class="safetywing-price-widget" data-safetywingaffiliateid="26656793"></div><p class="cnote">Price from SafetyWing Nomad Insurance for your trip dates. Pick your age band, then Buy now to finish on SafetyWing; Amova may earn a referral.</p>';
  const host = box.firstChild, ev = (el, t) => el.dispatchEvent(new Event(t, { bubbles: true }));
  const fill = (n = 0) => { const r = host.shadowRoot; if (!r) return n < 40 && setTimeout(() => fill(n + 1), 150);
    const st = r.querySelector('.sw-start'), en = r.querySelector('.sw-end'), dt = r.querySelector('.sw-dates'), us = r.querySelector('.sw-us');
    if (iso.length && st && en && dt) { dt.checked = true; ev(dt, 'change'); st.value = iso[0]; ev(st, 'change'); en.value = iso[iso.length - 1]; ev(en, 'change'); }
    if (us && cities().some(inUS)) { us.checked = true; ev(us, 'change'); } };
  const s = document.createElement('script'); s.src = SW_JS; s.async = true; s.onload = () => fill(); s.onerror = () => { box.innerHTML = '<p class="cnote">SafetyWing\'s price calculator did not load. Use Book ↗ to get a quote on their site.</p>'; }; document.head.appendChild(s); track('ins:price'); }
function bookItems() { const cs = cities(), ds = tripDates().map(d => new Date(d + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })), iso = tripDates(), O = [], B = S.booked || {}, home = PREF.flight.home.trim().toUpperCase();
  const add = (k, ic, t, sub, url, done, go) => O.push({ k, ic, t, sub, url, done: !!(done || B[k]), go });
  if (cs.length) { const I = S.inbound, c0 = cs[0], last = cs[cs.length - 1], Ob = S.outbound;
    const progs = [PREF.flight.loyalty, PREF.flight.ktn ? 'KTN ' + PREF.flight.ktn : ''].map(x => (x || '').trim()).filter(Boolean).join(' · ');
    add('in', I?.mode === 'train' ? '🚆' : '✈️', `Getting to ${c0.name}`, (I?.no ? `${I.no} · ${I.date || ds[0] || ''}` : ds[0] || '') + (progs && I?.mode !== 'train' ? ' · ' + progs : ''), I?.no ? '' : gFlights(home || 'my home airport', I?.hub?.code || I?.hub?.name || c0.name, iso[0]), !!I?.no);
    cs.forEach((c, i) => { const L = i ? S.legs?.[c.id] : null; if (L && L.mode !== 'car') add('leg:' + c.id, MODES[L.mode]?.e || '🚆', `${cs[i - 1].name} → ${c.name}`, ds[dayIndexOfCity(c.id)] || '', ticketUrl({ ...L, from: cs[i - 1], to: c }), L.booked);
      const h = hotelOf(c.id); add('stay:' + c.id, '🏨', h ? h.name : `Hotel in ${c.name}`, `${nightsOf(c)} nights · ${ds[dayIndexOfCity(c.id)] || ''}`, h && !h.airbnb ? bookUrl({ ...h, city: c.id }) : '', h?.booked || h?.airbnb, h ? '' : c.id); });
    if (S.car && !S.car.booked) { const cc = carCfg(); add('car', '🚗', 'Rental car', `${cc.d1} → ${cc.d2}`, carLinks(cc)[0]?.[1] || '', false); } else if (S.car?.booked) add('car', '🚗', 'Rental car', S.car.company || '', '', true);
    add('ins', '🛡️', 'Travel insurance', 'Medical and trip cover for these dates', INS_URL(iso[0], iso[iso.length - 1]), false);
    add('esim', '📶', 'eSIM for mobile data', 'Data plans in 190+ countries, set up before you fly', ESIM_URL(), false);
    S.places.filter(p => !p.skip && bookInfo(p)).forEach(p => add('tix:' + p.id, '🎟️', shortName(p.name), 'Timed tickets sell out', bookInfo(p).url, false));
    const outIso = Ob?.date || (iso.length ? isoDay(new Date(Date.parse(iso[iso.length - 1] + 'T00:00:00Z') + 864e5)) : ''), outDs = outIso ? new Date(outIso + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';   // the day you fly home is the morning after the last night
    add('out', Ob?.mode === 'train' ? '🚆' : '✈️', `Home from ${last.name}`, Ob?.no ? Ob.no : outDs, Ob?.no ? '' : gFlights(Ob?.hub?.code || Ob?.hub?.name || last.name, home || 'my home airport', outIso), !!Ob?.no); }
  return O; }
function openBook() { if (!cities().length) return toast('Add a city first'); const L = bookItems(), left = L.filter(x => !x.done).length, s = budState(), m = v => money(Math.abs(Math.round(v)), s.T.cur);
  track('book:open');
  $('#bookIn').innerHTML = `<h2>Confirm and book</h2><p style="color:var(--soft);margin-top:-4px">${left ? `<span>${left} to book</span> · ` : ''}<span>Each opens with your dates and travelers filled in.</span></p>
    ${s ? `<div class="budstat ${s.b ? (s.over ? 'over' : 'ok') : ''}" style="background:${s.b ? '' : '#fff'}"><b><span>Estimated total</span> ${m(s.T.total)}</b>${s.b ? `<small>${s.over ? `<span>${m(-s.left)} over budget</span>` : `<span>${m(s.left)} under budget</span>`}</small>` : ''}</div>` : ''}
    <div class="lbl">Flight search for this trip</div><div class="fchips">${[['any', 'Any stops'], ['0', 'Nonstop only'], ['1', '1 stop max']].map(([k, n]) => `<button class="pill sm ${(S.settings.fstops || 'any') === k ? 'on' : ''}" data-fs="fstops:${k}">${n}</button>`).join('')}</div>
    <div class="fchips">${FTIME.map(([k, n]) => `<button class="pill sm ${(S.settings.ftime || 'any') === k ? 'on' : ''}" data-fs="ftime:${k}">${n}</button>`).join('')}</div>
    <div class="blist">${L.map(x => `<div class="bitem ${x.done ? 'done' : ''}"><span class="bico" aria-hidden="true">${x.done ? '✓' : x.ic}</span><div class="bmid"><b>${esc(x.t)}</b><small>${esc(x.sub)}</small></div>
      ${x.done ? '<span class="badge ok">Booked</span>' : x.go ? `<button class="mini teal" data-bgo="${x.go}">Choose</button>` : `${x.k === 'ins' ? '<button class="mini" data-insp>See price</button>' : ''}${x.url ? `<a class="mini teal" target="_blank" rel="noopener sponsored" href="${esc(x.url)}">Book ↗</a>` : ''}<button class="mini" data-bdone="${esc(x.k)}">Mark booked</button>`}</div>${x.k === 'ins' && !x.done ? '<div id="insBox" class="insbox"></div>' : ''}`).join('')}</div>
    ${affOn() ? AFF_NOTE : ''}
    <button class="cta ghost" id="bookScan" style="margin-top:10px">Find my bookings in my calendar</button>
    <p class="cnote">Already booked something? Tap Booked, or find it in your calendar and Amova adds it to your plan.</p>
    <div style="margin-top:10px"><button class="cta" data-close>Done</button></div>`;
  $('#bookSheet').classList.add('on'); }
$('#bookIn').addEventListener('click', e => { const fs = e.target.closest('[data-fs]'); if (fs) { const [k, v] = fs.dataset.fs.split(':'); S.settings[k] = v; save(); openBook(); return; } const d = e.target.closest('[data-bdone]'); if (d) { (S.booked ||= {})[d.dataset.bdone] = Date.now(); save(); track('book:done'); openBook(); return; }
  const g = e.target.closest('[data-bgo]'); if (g) { $('#bookSheet').classList.remove('on'); S.cur = g.dataset.bgo; go('stay'); return; }
  const ip = e.target.closest('[data-insp]'); if (ip) { const b = $('#insBox'); if (b.innerHTML) { b.innerHTML = ''; ip.textContent = 'See price'; } else { showInsPrice(b); ip.textContent = 'Hide price'; } return; }
  if (e.target.closest('#bookScan')) { $('#bookSheet').classList.remove('on'); $('#impWhere')?.click(); } });
function bookBanner() { const L = cities().length ? bookItems() : [], left = L.filter(x => !x.done).length; if (!left) return '';
  return `<div class="bookban"><span><b>Happy with the plan?</b><small><span>${left} to book</span> · <span>flights, hotels and tickets in one list</span></small></span><button class="mini teal" onclick="openBook()">Confirm and book</button></div>`; }
// ================= travel memory =================
// Amova's memory of each traveller, like Claude's or ChatGPT's: notes they keep ("we hate early starts"), things they said to Amova,
// notes imported from Claude or ChatGPT, and preferences learned from their choices (the sights they pick or skip, the hotels they choose,
// pace and style). It shapes suggestions and goes with every request to the connected AI, so one sentence is enough to plan a trip.
// Kept on this device and, when signed in, on Amova's server (/me/memory). Settings → Memory shows every item; each can be deleted.
const MEM_KEY = 'amova.memory', MEM0 = () => ({ notes: [], sig: { pick: {}, skip: {}, hotels: [], pace: {}, style: {} }, off: [], updated: 0 });
let MEM = (() => { try { const j = JSON.parse(localStorage.getItem(MEM_KEY) || 'null'); if (j && Array.isArray(j.notes)) return { ...MEM0(), ...j, sig: { ...MEM0().sig, ...(j.sig || {}) } }; } catch (e) {} return MEM0(); })();
let memT;
let memRT; function memSave(push = true) { MEM.updated = Date.now(); try { localStorage.setItem(MEM_KEY, JSON.stringify(MEM)); } catch (e) {} if ($('#stab-memory') && !$('#stab-memory').hidden && $('#setSheet')?.classList.contains('on') && !['memPaste', 'memAdd'].includes(document.activeElement?.id) && !memBusyEdit()) { clearTimeout(memRT); memRT = setTimeout(() => { if (['memPaste', 'memAdd'].includes(document.activeElement?.id) || memBusyEdit()) return; try { renderMemory(); } catch (e) {} }, 400); } if (push && cloudSess()) { clearTimeout(memT); memT = setTimeout(memPush, 4000); } }
async function memPush() { if (!cloudSess()) return; try { await apiFetch('/me/memory', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ memory: MEM, updated: MEM.updated }) }); } catch (e) {} }
async function memPull() { if (!cloudSess()) return; try { const r = await apiFetch('/me/memory'); if (!r.ok) return; const j = await r.json(); const R = j?.memory;
  if (R && Array.isArray(R.notes) && (+j.updated || 0) > (MEM.updated || 0)) { MEM = { ...MEM0(), ...R, sig: { ...MEM0().sig, ...(R.sig || {}) } }; memSave(false); if ($('#memBox') && !$('#stab-memory').hidden) renderMemory(); }
  else if (MEM.updated && (MEM.notes.length || Object.keys(MEM.sig.pick).length)) memPush(); } catch (e) {} }
function memNote(text, src) { text = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 200); if (text.length < 3) return false;
  if (MEM.notes.some(n => n.text.toLowerCase() === text.toLowerCase())) return false; MEM.notes.unshift({ id: uid(), text, src: src || 'you', at: Date.now() }); MEM.notes = MEM.notes.slice(0, 80); memSave(); return true; }
// learning from choices: small counters, never the places themselves
function memSearch(q) { const t = String(q || ''); if (t.length < 3) return; const hit = FINT.filter(f => f[3].test(t)).map(f => f[0]); if (!hit.length) return; MEM.sig.int = MEM.sig.int || {}; hit.forEach(k => MEM.sig.int[k] = (MEM.sig.int[k] || 0) + 1); memSave(); }
const memIntF = x => { const I = MEM.sig.int || {}; let f = 1; for (const [k, , , re] of FINT) if (I[k] >= 2 && re.test(x.name + ' ' + (x.desc || '') + ' ' + x.cat)) f *= 1.25; return Math.min(f, 2); };
function memLearn(kind, v) { const g = MEM.sig; if (v == null || v === '') return;
  if (kind === 'pick' || kind === 'skip') g[kind][v] = (g[kind][v] || 0) + 1;
  else if (kind === 'hotel') { g.hotels.unshift(v); g.hotels = g.hotels.slice(0, 20); }
  else if (['pace', 'style', 'chrono', 'crowds', 'nightlife'].includes(kind)) { g[kind] = g[kind] || {}; g[kind][v] = (g[kind][v] || 0) + 1; }
  memSave(); }
const CATNAME = k => (CATS.find(c => c.k === k)?.n || k).toLowerCase();
function memLearned() { const g = MEM.sig, o = [], top = obj => Object.entries(obj).sort((a, b) => b[1] - a[1])[0];
  for (const k of new Set([...Object.keys(g.pick), ...Object.keys(g.skip)])) { const p = g.pick[k] || 0, s = g.skip[k] || 0;
    if (p >= 3 && p >= 2 * s) o.push({ k: 'pick:' + k, t: `Often picks ${CATNAME(k)}` }); else if (s >= 3 && s > p) o.push({ k: 'skip:' + k, t: `Usually skips ${CATNAME(k)}` }); }
  const st = g.hotels.map(h => +h.stars).filter(Boolean); if (st.length >= 2) o.push({ k: 'stars', t: `Usually chooses ${Math.round(st.reduce((a, b) => a + b, 0) / st.length)}★ hotels` });
  const nt = g.hotels.filter(h => +h.night && h.cur).map(h => fxTo(+h.night, h.cur, myCurrency())).sort((a, b) => a - b); if (nt.length >= 2) o.push({ k: 'night', t: `Hotels around ${money(Math.round(nt[nt.length >> 1]), myCurrency())} a night` });
  const pc = top(g.pace); if (pc && pc[1] >= 2) o.push({ k: 'pace', t: `Likes ${pc[0]} days` });
  const sy = top(g.style); if (sy && sy[1] >= 1) o.push({ k: 'style', t: `Prefers ${BSTYLE[sy[0]]?.n.toLowerCase() || sy[0]} travel` });
  const ch = top(g.chrono || {}); if (ch && ch[0] !== 'either') o.push({ k: 'chrono', t: ch[0] === 'early' ? 'A morning person' : 'A night owl' });
  const cr = top(g.crowds || {}); if (cr && cr[0] === 'avoid') o.push({ k: 'crowds', t: 'Prefers to avoid crowds' });
  const nl = top(g.nightlife || {}); if (nl && nl[0] !== 'either') o.push({ k: 'nightlife', t: nl[0] === 'out' ? 'Enjoys nightlife' : 'Likes quiet evenings' });
  const it = Object.entries(g.int || {}).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3); it.forEach(([k]) => o.push({ k: 'int:' + k, t: `Interested in ${(FINT.find(f => f[0] === k)?.[2] || k).toLowerCase()}` }));
  return o.filter(x => !MEM.off.includes(x.k)); }
function memForAI() { return [...MEM.notes.map(n => n.text), ...memLearned().map(x => x.t)].slice(0, 40); }
function memFactor(x) { const g = MEM.sig, p = g.pick[x.cat] || 0, s = g.skip[x.cat] || 0; if (MEM.off.includes('pick:' + x.cat) && MEM.off.includes('skip:' + x.cat)) return 1; return Math.max(.5, Math.min(2.5, (1 + .15 * p) / (1 + .25 * s))); }
// suggestions ranked for who's coming and what this traveller tends to pick
function rankSugg(L) { const P = S.settings.party?.length && S.settings.famAuto !== false ? famParty() : [], learn = Object.keys(MEM.sig.pick).length || Object.keys(MEM.sig.skip).length;
  const calm = S.settings.crowds === 'avoid'; if (!P.length && !learn && !calm) return L; const sc = new Map(L.map(x => [x, famScore(x, P) * memFactor(x) * (calm ? (x.views > 100000 ? .65 : x.views > 40000 ? .8 : 1.05) : 1) * memIntF(x) * (x.core ? 4 : 1)])); return [...L].sort((a, b) => sc.get(b) - sc.get(a)); }   // a city's must-sees stay near the top; what this traveller likes orders them and the rest
// the living memory: one written page about the traveller, rebuilt from everything Amova knows (notes, choices, travelers, trips)
// every time something changes, like Claude's or ChatGPT's memory. New things are marked for a few days.
const memTripCities = x => (x.trip?.cities || []).map(c => c.name).join(' · ');
const MEM_ME = /^(home airport|passport|lives|based|name)/i;
function memStory() { const out = [], sec = (h, L) => { L = L.filter(Boolean); if (L.length) out.push({ h, L }); }, today = isoDay(new Date());
  const notes = MEM.notes.map(n => n.text), learned = memLearned().map(x => x.t), M = (FAM && FAM.members) || [];
  sec('About you', [S.account?.name ? 'Name: ' + S.account.name : '', ...notes.filter(t => MEM_ME.test(t))]);
  sec('Who you travel with', M.filter(m => m.role !== 'me').map(m => isPet(m) ? 'Pet' + (m.name ? ': ' + m.name : '') + (m.age ? ' (' + m.age.replace('otherpet', 'pet') + ')' : '')
    : (FROLES.find(r => r[0] === m.role)?.[1] || 'Traveler') + (m.name ? ': ' + m.name : '') + ' (' + famAge(m.age)[1].toLowerCase() + ')'));
  sec('How you like to travel', [...learned, ...notes.filter(t => !MEM_ME.test(t))]);
  sec('Coming up', TLIB.filter(x => x.start && x.start >= today).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 4).map(x => memTripCities(x) + ' · ' + new Date(x.start + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })));
  sec('Trips you have taken', TLIB.filter(x => x.end && x.end < today).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 8).map(x => memTripCities(x) + (x.start ? ' · ' + new Date(x.start + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '')));
  // when each line first appeared, so new ones can be marked
  const first = !MEM.seen, seen = MEM.seen || (MEM.seen = {}), now = Date.now(); let add = first; out.forEach(g => g.L.forEach(t => { if (!seen[t]) { seen[t] = first ? 1 : now; add = true; } }));
  if (add) { const keep = new Set(out.flatMap(g => g.L)); for (const k in seen) if (!keep.has(k)) delete seen[k]; try { localStorage.setItem(MEM_KEY, JSON.stringify(MEM)); } catch (e) {} }
  return out; }
function memText(forAI) { const st = memStory(); if (!st.length) return '';
  return (forAI ? 'Please remember these things about me and how I travel (from my Amova Travel memory):\n\n' : '# My travel memory (Amova Travel)\n\n') + st.map(g => (forAI ? g.h + ':\n' : '## ' + g.h + '\n') + g.L.map(t => '- ' + t).join('\n')).join('\n\n') + (forAI ? '' : '\n\nExported ' + new Date().toISOString().slice(0, 10) + ' from amovatravel.com\n'); }
function memDownload(name, text, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
// a short written note in Amova's own words, when Amova AI is on; rewritten when the memory changes, at most every 6 hours
async function memProse(force) { if (!aiOn()) return; const txt = memText(true); if (!txt) return; const h = txt.length + ':' + [...txt].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 0);
  const P = MEM.prose; if (P && P.h === h) return; if (!force && P && Date.now() - P.at < 6 * 3600e3) return;
  try { const raw = await aiCall([{ role: 'user', content: txt.slice(0, 5000) }], 'You are Amova, a trip planner. Write 2 to 4 warm, plain sentences in the second person that sum up how this person travels, as a note you keep about them. No lists, no names of other people, no health details, no flattery. Reply with the sentences only.');
    const t = String(raw || '').trim().slice(0, 700); if (t) { MEM.prose = { h, t, at: Date.now() }; memSave(); if ($('#memBox') && !$('#stab-memory').hidden) renderMemory(); } } catch (e) {} }
const MEM_PROMPT = 'Please list everything you remember about how I like to travel: places and kinds of trips I enjoy, pace, budget, hotels, flights, food and diet, who I travel with (ages only, no names), things I avoid, and accessibility needs. One short line each, no names, no contact details.';
const MEM_SRC = { you: 'You added', said: 'You told Amova', import: 'From another AI', iv: 'From an interview' };
// standard form for anything typed into memory: short, no subject, present tense ("Avoids early flights", "Home airport: Vancouver (YVR)")
const memCap = x => { x = String(x || '').trim(); return x ? x[0].toUpperCase() + x.slice(1) : ''; };
const mem3s = v => { const w = v.toLowerCase(), irr = { have: 'has', do: 'does', go: 'goes', be: 'is', are: 'is', am: 'is' }; return irr[w] || (/(s|x|z|ch|sh|o)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's'); };
function memRule(x) { let s = String(x || '').trim().replace(/^[-*•\d.)\s]+/, '').replace(/[.!]+$/, '').replace(/\s+/g, ' '); if (s.length < 3) return ''; let m;
  if ((m = s.match(/^(?:my\s+|our\s+)?home airport(?:\s+is|:)?\s+(.+)$/i))) return 'Home airport: ' + memCap(m[1]);
  if ((m = s.match(/^(?:my\s+|our\s+)?passport(?:\s+is|:)?\s+(?:from\s+)?(.+)$/i))) return 'Passport: ' + memCap(m[1]);
  if ((m = s.match(/^(?:my\s+)?(home|budget|currency)(?:\s+is|:)\s+(.+)$/i))) return memCap(m[1]) + ': ' + m[2];
  if ((m = s.match(/^(?:i|we)(?:'m|'re| am| are)\s+(?:a |an )?(.+)$/i))) return memCap(m[1]);
  if ((m = s.match(/^(?:i|we)\s+(?:don't|dont|do not)\s+(.+)$/i))) return "Doesn't " + m[1];
  if ((m = s.match(/^(?:i|we)\s+(never|always|usually|often|rarely|sometimes)\s+(\S+)(.*)$/i))) return memCap(m[1].toLowerCase()) + ' ' + mem3s(m[2]) + m[3];
  if ((m = s.match(/^(?:i|we)\s+(\S+)(.*)$/i))) return memCap(mem3s(m[1])) + m[2];
  return memCap(s.replace(/^(please\s+)?(remember\s+(that\s+)?)/i, '')); }
async function memStd(t) { t = String(t || '').trim(); if (!t) return [];
  if (aiOn()) { try { const raw = await aiCall([{ role: 'user', content: t.slice(0, 6000) }], 'Rewrite what a traveller told their trip planner as memory notes in a standard form: short, no subject, present tense, capitalised, no full stop. Examples: "Avoids early flights", "Home airport: Vancouver (YVR)", "Vegetarian", "Prefers boutique hotels". One fact per note. Leave out names of other people, contact details and health details. Reply ONLY with JSON {"notes":["..."]}, at most 25 notes.');
    const n = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] || '{}').notes; if (Array.isArray(n) && n.length) return n.map(memRule).filter(Boolean).slice(0, 25); } catch (e) {} }
  return t.split(/\n+|;\s*|(?<=[.!?])\s+/).map(memRule).filter(x => x && x.length < 200).slice(0, 25); }
// adds notes, replacing a note about the same thing ("Home airport: …") instead of keeping both
function memUpsert(list, src) { let n = 0; for (const t of list) { const k = (t.match(/^([^:]{2,28}):\s/) || [])[1]; if (k) MEM.notes = MEM.notes.filter(x => !x.text.toLowerCase().startsWith(k.toLowerCase() + ':') || x.text.toLowerCase() === t.toLowerCase()); if (memNote(t, src)) n++; } return n; }
function memForgetLearned(k) { MEM.off.push(k); if (k.startsWith('int:')) delete (MEM.sig.int || {})[k.slice(4)]; else if (k.includes(':')) { const c = k.split(':')[1]; delete MEM.sig.pick[c]; delete MEM.sig.skip[c]; } else if (k === 'stars' || k === 'night') MEM.sig.hotels = []; else MEM.sig[k] = {}; MEM.off = MEM.off.filter(x => x !== k); }
let memEdit = null; const memBusyEdit = () => !!memEdit || !!($('#memAdd')?.value || $('#memPaste')?.value);   // { id } of a note, or { lk } of something learned, while it is being changed
function renderMemory() { const el = $('#memBox'); if (!el) return; const st = memStory(), seen = MEM.seen || {}, fresh = t => Date.now() - (seen[t] || 0) < 3 * 864e5;
  const noteBy = new Map(MEM.notes.map(n => [n.text, n])), learnBy = new Map(memLearned().map(x => [x.t, x]));
  const edTxt = memEdit ? (memEdit.id ? MEM.notes.find(n => n.id === memEdit.id)?.text : memLearned().find(x => x.k === memEdit.lk)?.t) : ''; if (memEdit && !edTxt) memEdit = null;
  el.innerHTML = `<div class="fam">
    <div class="livemem"><div class="lmhd"><span class="lmdot" aria-hidden="true"></span><b>Amova's memory of you</b><small>${MEM.updated ? 'Updated ' + ago(MEM.updated) : 'Starts as you plan'}</small></div>
      ${MEM.prose?.t ? `<p class="lmprose">${esc(MEM.prose.t)}</p>` : ''}
      ${st.length ? st.map(g => `<div class="lmsec"><h4>${esc(g.h)}</h4><ul>${g.L.map(t => { const n = noteBy.get(t), l = learnBy.get(t), ed = n ? `data-medit="${n.id}"` : l ? `data-medit="L:${esc(l.k)}"` : '';
          return `<li${ed && edTxt === t ? ' class="ed"' : ''}>${ed ? `<button class="lmitem" ${ed} aria-label="Change: ${esc(t)}">${esc(t)}<span class="lmpen" aria-hidden="true">✏️</span></button>` : esc(t)}${fresh(t) ? ' <span class="lmnew">New</span>' : ''}</li>`; }).join('')}</ul></div>`).join('')
        : '<p class="lead" style="margin:4px 0 0">Amova writes this page as it gets to know you: who you travel with, how you like your days, the places you choose and the trips you take. Tell it something below, or take an interview.</p>'}
      <small class="lmhint">${st.length ? 'Tap a line to change or remove it. Travelers and trips change in their own tabs.' : ''}</small>
    </div>
    <div class="memtell">${memEdit ? `<div class="lmedchip"><span>Changing: <b>${esc(edTxt)}</b></span><button class="mini" data-medrm>Remove</button><button class="x" data-medx aria-label="Stop changing">×</button></div>` : '<div class="lbl" style="margin-top:14px">Tell Amova something</div>'}
      <div class="budin" style="margin:6px 0 4px"><input class="input" id="memAdd" maxlength="400" placeholder="${memEdit ? 'Type the new version' : 'e.g. We never take red-eye flights'}" value="${memEdit ? esc(edTxt) : ''}" aria-label="${memEdit ? 'New version' : 'Something to remember'}"><button class="mini teal" id="memAddB">${memEdit ? 'Update' : 'Add'}</button></div>
      <small class="lmhint">Write it any way you like: Amova saves it in its own short form.</small></div>
    <div class="lbl">Interviews</div><p class="lead" style="margin:-2px 0 8px">Each one teaches Amova a different side of how you travel.</p>
    <div class="ivcards">${Object.entries(IVSETS).map(([k, v]) => { const dn = ivSetDone(k); return `<button class="ivcard${dn ? ' done' : ''}" data-ivset="${k}"><span class="ivcimg"><img src="${ivArt(v.art)}" alt="" loading="lazy"></span><span class="ivclv">Level ${v.lvl}</span><b>${esc(v.n)}</b><small>${esc(v.sub)}</small><span class="ivcst">${dn ? '✓ Done · Redo' : v.time}</span></button>`; }).join('')}</div>
    <div class="lbl">Bring your memory from another AI</div>
    <div class="budbox"><p class="lead" style="margin:0 0 8px">ChatGPT, Claude, Gemini, Grok and other assistants don't let apps read their memory. Copy this question, ask it in the assistant you use, and paste the answer here. Amova merges it with what it already knows.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="mini" id="memCopy">Copy the question</button><label class="mini" style="cursor:pointer">Open a file<input type="file" id="memFileIn" accept=".json,.txt,.md,application/json,text/plain,text/markdown" hidden></label></div>
      <textarea class="input" id="memPaste" rows="4" style="width:100%;margin-top:8px;box-sizing:border-box" placeholder="Paste the answer" aria-label="Paste the answer from another AI"></textarea>
      <button class="mini teal" id="memImp" style="margin-top:6px">Merge into my memory</button></div>
    <div class="lbl">Take your memory with you</div>
    <div class="budbox"><p class="lead" style="margin:0 0 8px">Copy it into another AI so it knows how you travel too, or save it as a file to keep or move.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="mini teal" id="memExpCopy"${st.length ? '' : ' disabled'}>Copy for another AI</button><button class="mini" id="memExpTxt"${st.length ? '' : ' disabled'}>Save as text</button><button class="mini" id="memExpJson"${st.length ? '' : ' disabled'}>Save a backup file</button></div></div>
    <p class="lead" style="margin-top:10px">${cloudSess() ? 'Saved to your Amova account so it follows you to every device.' : 'Saved on this device. Sign in to keep it on every device.'} <a href="privacy.html#memory" target="_blank" rel="noopener">Privacy</a></p></div>`;
  memProse(); }
$('#memBox').addEventListener('click', async e => { const t = e.target;
  const iv = t.closest('[data-ivset]'); if (iv) { $('#setSheet').classList.remove('on'); openInterview(true, iv.dataset.ivset); return; }
  const me = t.closest('[data-medit]'); if (me) { const v = me.dataset.medit; memEdit = v.startsWith('L:') ? { lk: v.slice(2) } : { id: v }; renderMemory(); const i = $('#memAdd'); i?.focus(); i?.select(); return; }
  if (t.closest('[data-medx]')) { memEdit = null; renderMemory(); return; }
  if (t.closest('[data-medrm]')) { if (memEdit.id) MEM.notes = MEM.notes.filter(n => n.id !== memEdit.id); else memForgetLearned(memEdit.lk); memEdit = null; memSave(); renderMemory(); toast('Removed from memory'); return; }
  if (t.closest('#memAddB')) { const b = t.closest('#memAddB'), raw = $('#memAdd').value.trim(); if (!raw) return; b.disabled = true;
    const list = await memStd(raw); if (memEdit) { if (memEdit.id) MEM.notes = MEM.notes.filter(n => n.id !== memEdit.id); else memForgetLearned(memEdit.lk); }
    const n = memUpsert(list, 'you'); track(memEdit ? 'memory:edit' : 'memory:add'); toast(memEdit ? 'Updated' : n ? (n > 1 ? n + ' things saved' : 'Saved: ' + list[0]) : 'Amova already knows that'); memEdit = null; memSave(); renderMemory(); return; }
  if (t.closest('#memCopy')) { try { await navigator.clipboard.writeText(MEM_PROMPT); toast('Copied. Paste it into the assistant you use'); } catch (x) { toast(MEM_PROMPT); } return; }
  if (t.closest('#memImp')) { const txt = $('#memPaste').value.trim(); if (!txt) return; const b = t.closest('#memImp'); b.disabled = true; b.textContent = 'Merging…';
    const n = memUpsert(await memStd(txt), 'import'); track('memory:import'); toast(n ? `Merged: ${n} new thing${n > 1 ? 's' : ''} in your memory` : 'Nothing new: Amova already knew all of it'); renderMemory(); return; }
  const d = t.closest('[data-mdel]'); if (d) { MEM.notes = MEM.notes.filter(n => n.id !== d.dataset.mdel); memSave(); renderMemory(); return; }
  const o = t.closest('[data-moff]'); if (o) { const k = o.dataset.moff; MEM.off.push(k); if (k.startsWith('int:')) delete (MEM.sig.int || {})[k.slice(4)]; else if (k.includes(':')) { const c = k.split(':')[1]; delete MEM.sig.pick[c]; delete MEM.sig.skip[c]; } else if (k === 'stars' || k === 'night') MEM.sig.hotels = []; else MEM.sig[k] = {}; MEM.off = MEM.off.filter(x => x !== k); memSave(); renderMemory(); return; }
  if (t.closest('#memAddB')) { if (memNote($('#memAdd').value, 'you')) { track('memory:add'); renderMemory(); } return; }
  if (t.closest('#memCopy')) { try { await navigator.clipboard.writeText(MEM_PROMPT); toast('Copied — paste it into Claude or ChatGPT'); } catch (x) { toast(MEM_PROMPT); } return; }
  if (t.closest('#memImp')) { const txt = $('#memPaste').value.trim(); if (!txt) return; let lines = [];
    if (aiOn()) { try { const raw = await aiCall([{ role: 'user', content: txt.slice(0, 6000) }], 'Turn this description of a traveller into short memory notes for a trip planner. Reply ONLY with JSON {"notes":["one preference per note, max 15 words, no names, no contact details, no health details"]}, at most 25 notes.'); lines = (JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] || '{}').notes || []); } catch (x) {} }
    if (!lines.length) lines = txt.split(/\n+|(?<=[.!?])\s+/).map(s => s.replace(/^[-*•\d.)\s]+/, '')).filter(s => s.length > 3 && s.length < 200);
    let n = 0; lines.slice(0, 30).forEach(l => { if (memNote(l, 'import')) n++; }); track('memory:import'); toast(n ? `${n} notes added to your memory` : 'Nothing new to add'); renderMemory(); return; }
  if (t.closest('#memExpCopy')) { const x = memText(true); try { await navigator.clipboard.writeText(x); toast('Copied. Paste it into the assistant you use and ask it to remember.'); } catch (er) { memDownload('Amova travel memory.txt', x, 'text/plain'); } track('memory:export'); return; }
  if (t.closest('#memExpTxt')) { memDownload('Amova travel memory.md', memText(false), 'text/markdown'); track('memory:export'); return; }
  if (t.closest('#memExpJson')) { memDownload('Amova travel memory.json', JSON.stringify({ amovaMemory: 1, exported: new Date().toISOString(), memory: { notes: MEM.notes, sig: MEM.sig, off: MEM.off }, travelers: (FAM?.members || []).map(m => ({ ...m, photo: undefined, doc: undefined })) }, null, 1), 'application/json'); track('memory:export'); return; }
  });
$('#memBox').addEventListener('change', async e => { if (e.target.id !== 'memFileIn') return; const f = e.target.files[0]; if (!f || f.size > 2e6) return toast('That file is too big');
  let txt = ''; try { txt = await f.text(); } catch (er) { return toast('That file could not be read'); } let j = null; try { j = JSON.parse(txt); } catch (er) {}
  if (j && j.amovaMemory && j.memory) { let n = 0; (j.memory.notes || []).forEach(x => { if (memNote(x.text, x.src === 'import' ? 'import' : 'you')) n++; });
    const g = j.memory.sig || {}; ['pick', 'skip'].forEach(k => Object.entries(g[k] || {}).forEach(([c, v]) => MEM.sig[k][c] = Math.max(MEM.sig[k][c] || 0, +v || 0)));
    ['pace', 'style', 'chrono', 'crowds', 'nightlife', 'int'].forEach(k => { if (g[k]) MEM.sig[k] = { ...(MEM.sig[k] || {}), ...g[k] }; }); if (Array.isArray(g.hotels) && !MEM.sig.hotels.length) MEM.sig.hotels = g.hotels.slice(0, 20);
    let tv = 0; if (Array.isArray(j.travelers)) j.travelers.forEach(m => { if (m && m.role !== 'me' && m.id && !FAM.members.some(x => x.id === m.id || (x.name && x.name === m.name))) { FAM.members.push(m); tv++; } }); if (tv) famSave();
    memSave(); track('memory:restore'); toast(`Memory restored: ${n} notes${tv ? `, ${tv} travelers` : ''}`); renderMemory(); return; }
  $('#memPaste').value = txt.replace(/^#.*$/gm, '').replace(/^Exported .*$/m, '').trim().slice(0, 6000); $('#memImp').click(); });
$('#memBox').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'memAdd') $('#memAddB').click(); });
setTimeout(memPull, 2500);
// ================= audio guide =================
// 🎧 on every place in the plan and in its card, and on arrival in Go: a 2-3 minute story about the place, written for whoever is coming
// (a story with a small game when young children are), in the app's language. Words: Amova's server (Wikipedia facts, written up by Claude
// when it has a key; Wikipedia's own summary otherwise). Voice: Amova Pro hears it in Amova's own ElevenLabs voice (voiced once per text on the
// server and kept); everyone else hears the phone's own voice, free and offline.
const GUIDE = { a: null, on: false, paused: false, voice: '', name: '', id: '', text: '', busy: false, show: false, ready: null };
const guideKids = () => (S.settings.party || []).some(m => YOUNG.includes(m.age));
const GOFF_KEY = 'amova.guides', goff = () => { try { return JSON.parse(localStorage.getItem(GOFF_KEY) || '{}'); } catch (e) { return {}; } };
async function guideText(p) { const city = cities().find(c => c.id === p.city)?.name || '', k = p.id + ':' + LANG + ':' + (guideKids() ? 'k' : 'a'), off = goff()[k]; if (off && !navigator.onLine) return off;
  try { const r = await fetchT(API + '/guide', 20000, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: p.name, wid: p.wid || '', lang: LANG, kids: guideKids(), city }) }); if (r.ok) { const j = await r.json(); if (j.text) return j; } } catch (e) {}
  if (off) return off;
  for (const l of [...new Set([LANG, 'en'])]) { try { const r = await fetchT(`https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(p.name.replace(/ /g, '_'))}`, 10000); if (r.ok) { const j = await r.json(); if (j.extract && j.type !== 'disambiguation') return { text: j.extract, by: 'wikipedia', source: j.content_urls?.desktop?.page || '' }; } } catch (e) {} }
  return null; }
function guideVoice() { const vs = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(LANG)); return vs.find(v => /premium|enhanced|natural|neural/i.test(v.name)) || vs.find(v => /google|siri|samantha|daniel/i.test(v.name)) || vs[0] || null; }
function stopGuide(hide) { try { GUIDE.a?.pause(); } catch (e) {} try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) {} GUIDE.on = false; GUIDE.paused = false; GUIDE.ready = null; if (hide) { GUIDE.id = ''; GUIDE.show = false; } renderGuide(); }
function speakGuide(text) { if (!('speechSynthesis' in window)) return false; const u = new SpeechSynthesisUtterance(text); u.lang = vLang(); u.rate = .97; const v = guideVoice(); if (v) u.voice = v;
  u.onend = () => { if (GUIDE.voice === 'device') { GUIDE.on = false; renderGuide(); } }; speechSynthesis.cancel(); speechSynthesis.speak(u); return true; }
const GDAY_KEY = 'amova.guideday', GUIDE_FREE = 3;
function guideAllowed(id) { if (proNow()) return true; let g; try { g = JSON.parse(localStorage.getItem(GDAY_KEY) || '{}'); } catch (e) { g = {}; } const d = new Date().toISOString().slice(0, 10); if (g.d !== d) g = { d, ids: [] };
  if (g.ids.includes(id)) return true; if (g.ids.length >= GUIDE_FREE) return false; g.ids.push(id); try { localStorage.setItem(GDAY_KEY, JSON.stringify(g)); } catch (e) {} return true; }
async function playGuide(id) { const p = pById(id); if (!p || p.type === 'base') return; if (!guideAllowed(id)) { toast('Free plan: 3 audio guides a day. Amova Pro has a guide at every stop.'); openPaywall('guide'); return; }
  if ('speechSynthesis' in window) try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {}   // phones only let sound start from a tap: unlock now, speak when the words arrive
  stopGuide(); Object.assign(GUIDE, { id, name: p.name, busy: true, show: true, text: '', voice: '' }); renderGuide();
  const g = await guideText(p); if (GUIDE.id !== id) return;
  if (!g) { GUIDE.busy = false; renderGuide(); toast('No guide for this place yet'); return; }
  GUIDE.text = g.text; GUIDE.src = g.source || ''; let used = '';
  const offA = !navigator.onLine && isPro() && 'caches' in window ? await caches.open(OFF_CACHE).then(c => c.match(guideAudioUrl(g.text))).catch(() => null) : null;
  if (offA) { const a = new Audio(URL.createObjectURL(await offA.blob())); a.onended = () => { GUIDE.on = false; renderGuide(); }; GUIDE.a = a; used = 'amova'; try { await a.play(); } catch (e) { GUIDE.ready = a; } }
  if (!used && isPro() && cloudSess() && !isNative()) { try { const r = await apiFetch('/guide/audio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: g.text, lang: LANG }) }, 60000);
    if (GUIDE.id !== id) return;
    if (r.ok && /audio/.test(r.headers.get('Content-Type') || '')) { const a = new Audio(URL.createObjectURL(await r.blob())); a.onended = () => { GUIDE.on = false; renderGuide(); }; GUIDE.a = a; used = 'amova';
      try { await a.play(); } catch (e) { GUIDE.ready = a; } } } catch (e) {} }
  if (!used && speakGuide(g.text)) used = 'device';
  Object.assign(GUIDE, { busy: false, on: !!used && !GUIDE.ready, voice: used }); renderGuide(); track('guide:' + (used || 'text')); }
const guideAudioUrl = text => 'https://amova.offline/guide/' + hashStr(text) + '.mp3';
// with the offline map: every planned place's guide text (and, with Pro, its recording) is kept on the phone
async function saveGuidesOffline() { const store = goff(), ps = S.places.filter(p => p.type !== 'base' && !p.skip).slice(0, 60); let n = 0; const cache = 'caches' in window ? await caches.open(OFF_CACHE) : null;
  for (const p of ps) { const k = p.id + ':' + LANG + ':' + (guideKids() ? 'k' : 'a'); let g = store[k], fetched = false;
    if (!g) { g = await guideText(p).catch(() => null); if (g) { store[k] = { text: g.text, source: g.source || '' }; n++; fetched = true; } }
    if (g && cache && isPro() && cloudSess() && !(await cache.match(guideAudioUrl(g.text)))) { try { const r = await apiFetch('/guide/audio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: g.text, lang: LANG }) }, 60000); if (r.ok && /audio/.test(r.headers.get('Content-Type') || '')) await cache.put(guideAudioUrl(g.text), new Response(await r.blob(), { headers: { 'Content-Type': 'audio/mpeg' } })); } catch (e) {} }
    if (fetched) await sleep(150); }   // be gentle with the guide service only when it was actually asked
  try { localStorage.setItem(GOFF_KEY, JSON.stringify(store)); } catch (e) {} return n; }
function renderGuide() { let el = $('#guideBar'); if (!el) { el = document.createElement('div'); el.id = 'guideBar'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Audio guide'); document.body.appendChild(el); }
  if (!GUIDE.show) { el.innerHTML = ''; el.hidden = true; return; } el.hidden = false; const G = GUIDE;
  el.innerHTML = `<div class="gbar"><span class="gic" aria-hidden="true">🎧</span><div class="gmid"><b>${esc(G.name)}</b><small>${G.busy ? '<span>Preparing your guide…</span>' : G.voice === 'amova' ? '<span>Amova voice</span> · <span>AI narration</span>' : G.voice === 'device' ? '<span>Phone voice</span>' : '<span>Audio guide</span>'}</small></div>
    ${G.busy ? '<span class="gspin" aria-hidden="true"></span>' : `<button class="mini teal" data-gctl="${G.ready || !G.on || G.paused ? 'play' : 'pause'}">${G.ready || !G.on || G.paused ? '▶ <span>Play</span>' : '❚❚ <span>Pause</span>'}</button>`}
    <button class="mini" data-gctl="text" aria-expanded="${!!G.textOpen}">Read</button><button class="x" data-gctl="close" aria-label="Close the audio guide">×</button></div>
    ${G.textOpen && G.text ? `<div class="gtext">${esc(G.text)}${G.src ? ` <a href="${esc(G.src)}" target="_blank" rel="noopener">Wikipedia</a>` : ''}</div>` : ''}${G.voice === 'device' && payOn() && !isPro() ? '<button class="linkbtn gup" data-gctl="pro">Hear it in the Amova voice with Pro</button>' : ''}`; }
document.addEventListener('click', e => { const b = e.target.closest('[data-guide]'); if (b) { e.preventDefault(); e.stopPropagation(); playGuide(b.dataset.guide); return; }
  const c = e.target.closest('[data-gctl]'); if (!c) return; const k = c.dataset.gctl, G = GUIDE;
  if (k === 'close') return stopGuide(true);
  if (k === 'text') { G.textOpen = !G.textOpen; return renderGuide(); }
  if (k === 'pro') return needPro('guide');
  if (k === 'pause') { if (G.voice === 'amova') G.a?.pause(); else speechSynthesis.pause(); G.paused = true; return renderGuide(); }
  if (k === 'play') { if (G.ready) { G.a = G.ready; G.ready = null; G.a.play().catch(() => {}); G.on = true; }
    else if (G.paused) { if (G.voice === 'amova') G.a?.play(); else speechSynthesis.resume(); G.paused = false; }
    else if (G.voice === 'amova' && G.a) { G.a.currentTime = 0; G.a.play(); G.on = true; } else if (G.text) { speakGuide(G.text); G.voice = 'device'; G.on = true; } else playGuide(G.id);
    return renderGuide(); } }, true);
// ================= welcome interview =================
// Optional, about two minutes, once for each new traveller (and any time from Settings → Memory). Every answer goes where Amova uses it:
// travelers, trip style and budget, pace, day rhythm, interests, food, crowds, evenings, home airport, passport and currency, plus memory notes.
const IV_KEY = 'amova.interview';
const IVQ_BASE = [
  { k: 'who', q: 'Who do you usually travel with?', sub: 'Pick all that apply.', many: true, opts: [['solo', '🧳 Just me'], ['partner', '💑 My partner'], ['kids', '👨‍👩‍👧 Our kids'], ['friends', '🧑‍🤝‍🧑 Friends'], ['parents', '🧓 My parents'], ['pet', '🐾 Our pet']] },
  { k: 'kids', q: 'How old are the kids?', sub: 'Pick each age group you have.', many: true, show: a => (a.who || []).includes('kids'), opts: [['baby', '👶 Under 1'], ['toddler', '👶 1–3'], ['preschool', '🧒 4–5'], ['kid', '🧒 6–9'], ['tween', '🧒 10–12'], ['teen', '🧑 13–17']] },
  { k: 'pet', q: 'Tell us about your pet', many: false, show: a => (a.who || []).includes('pet'), opts: [['dogs', '🐕 Small dog (under 8 kg with carrier)'], ['dogl', '🐕 Bigger dog'], ['cat', '🐈 Cat'], ['otherpet', '🐾 Another pet']] },
  { k: 'style', q: 'What kind of trips feel right?', many: false, opts: [['budget', '🎒 Budget: smart and simple'], ['comfort', '🧳 Comfort: good value, no stress'], ['luxury', '✨ Luxury: the best there is']] },
  { k: 'pace', q: 'How full should a day be?', many: false, opts: [['relaxed', '🌿 Relaxed: a few things, done well'], ['balanced', '⚖️ Balanced'], ['packed', '⚡ Packed: see it all']] },
  { k: 'chrono', q: 'Are you a morning person or a night owl?', many: false, opts: [['early', '🌅 Morning person'], ['either', '🙂 Either'], ['late', '🌙 Night owl']] },
  { k: 'int', q: 'What do you love most when you travel?', sub: 'Pick as many as you like.', many: true, opts: FINT.map(([k, e, n]) => [k, e + ' ' + n]) },
  { k: 'food', q: 'What do you love to eat?', sub: 'Diets count too.', many: true, opts: () => FOODS.map(([k, n]) => [k, n]) },
  { k: 'crowds', q: 'How do you feel about crowds?', many: false, opts: [['avoid', '🤫 I avoid them'], ['fine', "😄 Don't mind them"]] },
  { k: 'night', q: 'And your evenings?', many: false, opts: [['out', '🍸 Out: bars, music, nightlife'], ['quiet', '🕯️ Quiet dinners'], ['either', '🙂 Depends on the day']] },
  { k: 'home', q: 'A few practical things', sub: 'They make flight searches and travel checklists right for you.', text: true }];
// three levels of interviews in Settings → Memory: each adds a different side of how the person travels
const IVQ_STYLE = [
  { k: 'move', art: 'pace', q: 'How do you like to get around?', n: 'Gets around by', many: true, opts: [['walk', '🚶 Walking'], ['transit', '🚇 Metro and buses'], ['taxi', '🚕 Taxi and ride apps'], ['car', '🚗 A rental car'], ['bike', '🚲 Bikes and scooters'], ['train', '🚆 Trains between cities']] },
  { k: 'stay', art: 'style', q: 'Where do you like to stay?', n: 'Likes to stay in', many: true, opts: [['central', '🏙️ Central hotels'], ['boutique', '🏨 Boutique hotels'], ['apartment', '🏠 Apartments'], ['resort', '🌴 Resorts'], ['hostel', '🎒 Hostels'], ['quiet', '🌿 Quiet areas']] },
  { k: 'fly', art: 'home', q: 'When you fly, what matters most?', n: 'Flights: cares most about', many: false, opts: [['price', '💰 The price'], ['fast', '⏱️ The shortest trip'], ['comfort', '💺 Comfort and legroom'], ['times', '🕘 Good departure times']] },
  { k: 'pack', art: 'style', q: 'How do you pack?', n: 'Packs', many: false, opts: [['carry', '🎒 Carry-on only'], ['one', '🧳 One checked bag'], ['more', '🧳 More than one bag']] },
  { k: 'plan', art: 'pace', q: 'How planned should a trip be?', n: 'Planning', many: false, opts: [['tight', '🗓️ Every hour planned'], ['mixed', '⚖️ A plan with free time'], ['loose', '🍃 Keep it loose']] },
  { k: 'tours', art: 'int', q: 'Guided tours?', n: 'Guided tours', many: false, opts: [['love', '👍 Love them'], ['some', '🙂 Now and then'], ['no', '🧭 Prefer exploring alone']] }];
const IVQ_TASTE = [
  { k: 'sights', art: 'int', q: 'Which places do you seek out?', n: 'Seeks out', many: true, opts: [['museum', '🏛️ Museums'], ['landmark', '📸 Famous landmarks'], ['hidden', '🗝️ Hidden gems'], ['hoods', '🏘️ Local neighbourhoods'], ['markets', '🧺 Markets'], ['views', '🌄 Viewpoints'], ['sacred', '⛪ Churches, temples and mosques']] },
  { k: 'outdoor', art: 'pace', q: 'Time outdoors?', n: 'Outdoors', many: true, opts: [['hike', '🥾 Hiking'], ['beach', '🏖️ Beaches'], ['swim', '🏊 Swimming'], ['cycle', '🚴 Cycling'], ['ski', '⛷️ Skiing'], ['wild', '🦌 Wildlife']] },
  { k: 'eat', art: 'food', q: 'How do you like to eat out?', n: 'Eating out', many: true, opts: [['street', '🌮 Street food'], ['local', '🍝 Where locals eat'], ['fine', '🍷 Fine dining'], ['cafe', '☕ Cafés'], ['foodtour', '🍴 Food tours'], ['cook', '👩‍🍳 Cooking classes']] },
  { k: 'diet', art: 'food', q: 'Anything you don’t eat?', n: 'Does not eat', many: true, opts: [['meat', '🥦 Meat'], ['pork', '🐖 Pork'], ['seafood', '🦐 Seafood'], ['alcohol', '🚫 Alcohol'], ['dairy', '🥛 Dairy'], ['gluten', '🌾 Gluten']] },
  { k: 'shop', art: 'crowds', q: 'Shopping on a trip?', n: 'Shopping', many: false, opts: [['love', '🛍️ Love it'], ['some', '🙂 A little'], ['skip', '🙅 Skip it']] }];
const IVQ_DEEP = [
  { k: 'when', art: 'chrono', q: 'When do you like to travel?', n: 'Likes to travel in', many: true, opts: [['spring', '🌸 Spring'], ['summer', '☀️ Summer'], ['autumn', '🍂 Autumn'], ['winter', '❄️ Winter'], ['school', '🎒 School holidays'], ['off', '🧘 Off-season']] },
  { k: 'len', art: 'pace', q: 'How long is a usual trip?', n: 'Usual trip length', many: false, opts: [['weekend', '🗓️ A long weekend'], ['week', '📅 About a week'], ['two', '🗓️ Two weeks'], ['long', '🌍 Longer']] },
  { k: 'climate', art: 'chrono', q: 'Weather you enjoy?', n: 'Enjoys weather that is', many: true, opts: [['hot', '🌞 Hot and sunny'], ['mild', '🌤️ Mild'], ['cool', '🧥 Cool'], ['snow', '🏔️ Snowy']] },
  { k: 'access', art: 'who', q: 'Anything that makes a day easier?', n: 'Days are easier with', many: true, opts: [['stepfree', '♿ Step-free access'], ['stairs', '🪜 Few stairs'], ['rest', '🪑 Regular rest stops'], ['quiet', '🤫 Quiet places']] },
  { k: 'dream', art: 'intro', q: 'Where would you love to go next?', n: 'Dreams of going to', free: 'e.g. Japan in cherry blossom season, Patagonia' },
  { k: 'loved', art: 'done', q: 'A trip you loved, and why?', n: 'Loved', free: 'e.g. Lisbon: walkable, great food, not too busy' },
  { k: 'never', art: 'crowds', q: 'Anything you never want on a trip?', n: 'Never wants', free: 'e.g. 5 am starts, long bus rides' }];
const IVSETS = { basics: { n: 'The basics', lvl: 1, sub: 'Who comes, pace, style, food', art: 'who', time: 'About 2 min', q: IVQ_BASE },
  style: { n: 'Travel style', lvl: 2, sub: 'Getting around, stays, flights, planning', art: 'home', time: 'About 1 min', q: IVQ_STYLE },
  taste: { n: 'Places and food', lvl: 2, sub: 'Sights, outdoors, eating out', art: 'food', time: 'About 1 min', q: IVQ_TASTE },
  deep: { n: 'Deep dive', lvl: 3, sub: 'Seasons, dream trips, what to avoid', art: 'intro', time: 'About 2 min', q: IVQ_DEEP } };
let IVQ = IVQ_BASE, IVSET = 'basics';
const ivSetDone = k => { try { return k === 'basics' ? /^\d/.test(localStorage.getItem(IV_KEY) || '') : !!localStorage.getItem('amova.iv.' + k); } catch (e) { return false; } };
let IV = { i: 0, a: {} };
const ivList = () => IVQ.filter(q => !q.show || q.show(IV.a));
// new travellers (also those who signed in straight away, skipping the welcome steps) get the invitation once the screen is free;
// "Maybe later" asks again after a week, twice at most
// the interview is offered once per account (it builds the travel memory); after that it only opens from Settings → Memory
function ivDue() { return false; }   // interviews open only from Settings → Memory now
function ivDueOld() { let v = ''; try { v = localStorage.getItem(IV_KEY) || ''; } catch (e) { return false; } if (v) return false;
  try { if ((MEM?.notes || []).length >= 3) { localStorage.setItem(IV_KEY, 'mem:' + Date.now()); return false; } } catch (e) {} return true; }
new MutationObserver(() => { const sh = $('#ivSheet'); if (sh && !sh.classList.contains('on')) try { if (!localStorage.getItem(IV_KEY)) localStorage.setItem(IV_KEY, 'closed:' + Date.now()); } catch (e) {} }).observe(document.getElementById('ivSheet') || document.body, { attributes: true, attributeFilter: ['class'] });
(function ivOffer(tries) { setTimeout(() => { if (TEST || window.AMOVA_EMBED || !ivDue() || !S.plans) return; if (document.querySelector('.sheet.on')) { if (tries < 24) ivOffer(tries + 1); return; } openInterview(true); }, tries ? 5000 : 4000); })(0);
function openInterview(force, set) { if (!force) { try { if (localStorage.getItem(IV_KEY)) return; } catch (e) {} }
  IVSET = IVSETS[set] ? set : 'basics'; IVQ = IVSETS[IVSET].q; IV = { i: IVSET === 'basics' ? -1 : 0, a: {} }; renderInterview(); $('#ivSheet').classList.add('on'); track('interview:open:' + IVSET); }

// Interview scenes (Dec 2026): a small animated travel picture for each question, drawn in code so it works offline and stays light.
// Calm motion only; with "reduce motion" on, the pictures stay still.
const IVMOTION = (() => { try { return !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } })();
const ivA = s => IVMOTION ? s : '';
const ivSky = (id, a, b) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="390" height="230" fill="url(#${id})"/>`;
const ivCloud = (x, y, s, d) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".92">${ivA(`<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;${d} 0;0 0" dur="${Math.abs(d) / 2 + 9}s" repeatCount="indefinite"/>`)}<ellipse cx="0" cy="0" rx="26" ry="11"/><ellipse cx="-14" cy="-6" rx="14" ry="11"/><ellipse cx="10" cy="-9" rx="16" ry="13"/><ellipse cx="0" cy="5" rx="24" ry="5" fill="#b9cfe0" opacity=".45"/></g>`;
const ivStar = (x, y, r, d) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff">${ivA(`<animate attributeName="opacity" values="1;.25;1" dur="${d}s" repeatCount="indefinite"/>`)}</circle>`;
const ivPlane = (fill = '#0F4C52') => `<g fill="${fill}"><path d="M-14 0 L10 -2.5 Q16 -2.5 16 0 Q16 2.5 10 2.5 L-14 0Z"/><path d="M-2 -1 L-8 -11 L-4 -11 L5 -1Z"/><path d="M-2 1 L-8 11 L-4 11 L5 1Z"/><path d="M-12 -1 L-15 -6 L-12.5 -6 L-9 -1Z"/></g>`;
const ivBag = (x, y, c, h = 34) => `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="5" rx="19" ry="4" fill="#0F4C52" opacity=".18"/><rect x="-14" y="${-h}" width="28" height="${h}" rx="5" fill="${c}"/><rect x="-14" y="${-h}" width="28" height="${h}" rx="5" fill="url(#ivShade)"/><rect x="-11" y="${-h + 3}" width="5" height="${h - 8}" rx="2.5" fill="#fff" opacity=".28"/><rect x="-6" y="${-h - 7}" width="12" height="8" rx="3" fill="none" stroke="#0F4C52" stroke-width="2.2"/><path d="M-14 ${-h * .45}H14" stroke="rgba(255,255,255,.55)" stroke-width="2"/><circle cx="-8" cy="2" r="2.6" fill="#0F4C52"/><circle cx="8" cy="2" r="2.6" fill="#0F4C52"/></g>`;
const ivPerson = (x, y, c, s = 1, bob = 0) => `<g transform="translate(${x} ${y}) scale(${s})">${bob ? ivA(`<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 -3;0 0" dur="${bob}s" repeatCount="indefinite"/>`) : ''}<ellipse cx="0" cy="1" rx="14" ry="3.5" fill="#0F4C52" opacity=".18"/><circle cx="0" cy="-46" r="9" fill="url(#ivSkin)"/><path d="M-9 -49 Q0 -60 9 -49 Q8 -55 0 -56 Q-8 -55 -9 -49Z" fill="#3a2b25"/><path d="M-12 -34 Q0 -40 12 -34 L10 -6 H-10Z" fill="${c}"/><path d="M-12 -34 Q0 -40 12 -34 L10 -6 H-10Z" fill="url(#ivShade)"/><rect x="-9" y="-7" width="7" height="7" rx="2" fill="#0F4C52"/><rect x="2" y="-7" width="7" height="7" rx="2" fill="#0F4C52"/></g>`;
const IVSCENE = {
  intro: () => `${ivSky('sk0', '#cfe6f1', '#f8f1e4')}${ivCloud(70, 52, 1, 30)}${ivCloud(320, 40, .8, -26)}
    <g transform="translate(195 168)" filter="url(#ivDrop)"><circle r="78" fill="url(#ivSea)"/><path d="M-60 -28 Q-40 -50 -12 -40 Q0 -20 -24 -8 Q-40 4 -58 -6Z M8 -62 Q34 -58 44 -36 Q30 -24 14 -32 Q2 -44 8 -62Z M18 4 Q46 -2 62 18 Q54 44 30 40 Q14 26 18 4Z M-44 26 Q-24 18 -12 34 Q-20 54 -40 50Z" fill="#cfe7c2"/><ellipse rx="78" ry="26" fill="none" stroke="rgba(255,255,255,.25)"/><path d="M0 -78 V78" stroke="rgba(255,255,255,.2)"/><circle r="78" fill="url(#ivLit)"/></g>
    <ellipse cx="195" cy="150" rx="150" ry="52" fill="none" stroke="#0F4C52" stroke-opacity=".28" stroke-width="1.6" stroke-dasharray="4 7"/>
    <g>${ivA('<animateMotion dur="9s" repeatCount="indefinite" rotate="auto" path="M45 150 A150 52 0 1 0 345 150 A150 52 0 1 0 45 150"/>')}<g transform="${IVMOTION ? '' : 'translate(330 128) rotate(-20)'}">${ivPlane()}</g></g>
    ${[[60, 120], [320, 96], [140, 70], [262, 66]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><path d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2Z" fill="#EE6A50">${ivA(`<animate attributeName="opacity" values="1;.3;1" dur="${2.4 + i * .5}s" repeatCount="indefinite"/>`)}</path></g>`).join('')}`,
  who: () => `${ivSky('sk1', '#f9dcb8', '#f7efe2')}<circle cx="300" cy="70" r="46" fill="#ffd27a" opacity=".45" filter="url(#ivGlow)"/><circle cx="300" cy="70" r="30" fill="#ffd27a"/>${ivCloud(90, 56, .9, 24)}
    <path d="M0 196 Q120 176 200 190 T390 184 V230 H0Z" fill="#e8d3ad"/><path d="M0 206 H390" stroke="#cfb88f" stroke-dasharray="10 10" stroke-width="2">${ivA('<animate attributeName="stroke-dashoffset" values="0;-40" dur="2s" repeatCount="indefinite"/>')}</path>
    ${ivPerson(120, 204, '#0F7A74', 1.25, 1.1)}${ivBag(150, 204, '#EE6A50', 30)}${ivPerson(200, 204, '#c95d63', 1.25, 1.3)}${ivPerson(250, 206, '#5876c0', .95, .9)}${ivBag(282, 206, '#0F7A74', 24)}
    <path d="M196 120 c-6 -10 -20 -6 -18 6 c2 9 18 16 18 16 s16 -7 18 -16 c2 -12 -12 -16 -18 -6z" fill="#e2627a">${ivA('<animateTransform attributeName="transform" type="translate" values="0 6;0 -10;0 6" dur="3.6s" repeatCount="indefinite"/><animate attributeName="opacity" values=".4;1;.4" dur="3.6s" repeatCount="indefinite"/>')}</path>`,
  kids: () => `${ivSky('sk2', '#cde9f6', '#f6f3ea')}${ivCloud(300, 46, .9, -20)}<path d="M0 200 Q100 182 200 196 T390 190 V230 H0Z" fill="#bfe0b0"/>
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 0;6 -8;0 0" dur="4s" repeatCount="indefinite"/>')}<path d="M110 60 L140 40 L162 74 L130 96Z" fill="#e2627a"/><path d="M110 60 L162 74 M140 40 L130 96" stroke="#fff" stroke-width="1.5"/><path d="M130 96 Q150 140 160 190" fill="none" stroke="#0F4C52" stroke-width="1.4"/><path d="M134 104 l8 2 M138 116 l8 2 M142 128 l8 2" stroke="#EE6A50" stroke-width="3" stroke-linecap="round"/></g>
    ${ivPerson(168, 202, '#EE6A50', .8, .7)}${ivPerson(212, 202, '#0F7A74', 1.2, 1.2)}
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 0;0 -12;0 0" dur="3s" repeatCount="indefinite"/>')}<ellipse cx="290" cy="96" rx="18" ry="22" fill="#5876c0"/><path d="M290 118 q-4 30 -30 72" fill="none" stroke="#0F4C52" stroke-width="1.2"/><ellipse cx="284" cy="88" rx="5" ry="7" fill="rgba(255,255,255,.4)"/></g>`,
  pet: () => `${ivSky('sk3', '#d6ecdf', '#f7f2e6')}${ivCloud(80, 50, .8, 18)}<path d="M0 196 Q150 184 390 196 V230 H0Z" fill="#c9e3b8"/>
    ${[0, 1, 2, 3].map(i => `<g transform="translate(${60 + i * 46} ${214 - (i % 2) * 6})" fill="#0F4C52" opacity="0">${ivA(`<animate attributeName="opacity" values="0;.35;0" dur="4s" begin="${i * .5}s" repeatCount="indefinite"/>`)}<circle r="4"/><circle cx="-5" cy="-6" r="2"/><circle cx="0" cy="-8" r="2"/><circle cx="5" cy="-6" r="2"/></g>`).join('')}
    <g transform="translate(220 176)"><ellipse cx="0" cy="0" rx="40" ry="20" fill="#c8915a"/><circle cx="40" cy="-18" r="17" fill="#c8915a"/><path d="M48 -32 Q58 -40 56 -22Z" fill="#8a5a33"/><circle cx="46" cy="-21" r="2.4" fill="#0F4C52"/><circle cx="56" cy="-14" r="3" fill="#0F4C52"/>
      <rect x="-30" y="12" width="8" height="18" rx="3" fill="#c8915a"/><rect x="20" y="12" width="8" height="18" rx="3" fill="#c8915a"/>
      <path d="M-38 -4 Q-58 -20 -54 -34" fill="none" stroke="#c8915a" stroke-width="7" stroke-linecap="round">${ivA('<animateTransform attributeName="transform" type="rotate" values="-12 -38 -4;14 -38 -4;-12 -38 -4" dur=".6s" repeatCount="indefinite"/>')}</path>
      <path d="M30 -8 Q-10 -60 -70 -70" fill="none" stroke="#0F7A74" stroke-width="2"/></g>`,
  style: () => `${ivSky('sk4', '#f3e3c7', '#f8f3ea')}<path d="M0 200 H390 V230 H0Z" fill="#e4d2b0"/>
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 0;0 -8;0 0" dur="2.6s" repeatCount="indefinite"/>')}${ivBag(110, 198, '#5876c0', 46)}</g>
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 0;0 -8;0 0" dur="2.6s" begin=".4s" repeatCount="indefinite"/>')}${ivBag(195, 198, '#0F7A74', 62)}</g>
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 0;0 -8;0 0" dur="2.6s" begin=".8s" repeatCount="indefinite"/>')}${ivBag(280, 198, '#EE6A50', 76)}</g>
    ${[[280, 100], [262, 112], [298, 112]].map(([x, y], i) => `<path transform="translate(${x} ${y})" d="M0 -6 L1.8 -1.8 L6 0 L1.8 1.8 L0 6 L-1.8 1.8 L-6 0 L-1.8 -1.8Z" fill="#fff">${ivA(`<animate attributeName="opacity" values="1;.2;1" dur="${1.6 + i * .4}s" repeatCount="indefinite"/>`)}</path>`).join('')}`,
  pace: () => `${ivSky('sk5', '#d4ebf3', '#f6f1e5')}<circle cx="80" cy="70" r="24" fill="#ffd27a">${ivA('<animateTransform attributeName="transform" type="translate" values="0 10;220 -10;0 10" dur="16s" repeatCount="indefinite"/>')}</circle>
    <path d="M0 170 Q70 120 140 160 T290 150 T390 140 V230 H0Z" fill="#bfe0b0"/><path d="M0 196 Q100 170 200 190 T390 182 V230 H0Z" fill="#a6d39a"/>
    <path d="M30 210 C90 170 150 210 210 180 S320 160 370 150" fill="none" stroke="#0F4C52" stroke-width="2.4" stroke-dasharray="6 8" stroke-linecap="round"/>
    <path d="M30 210 C90 170 150 210 210 180 S320 160 370 150" fill="none" stroke="#0F7A74" stroke-width="3" stroke-linecap="round" stroke-dasharray="420" stroke-dashoffset="${IVMOTION ? 420 : 0}">${ivA('<animate attributeName="stroke-dashoffset" values="420;0;0" dur="5s" repeatCount="indefinite"/>')}</path>
    ${[[30, 210], [210, 180], [370, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#EE6A50" stroke="#fff" stroke-width="2.5"/>`).join('')}`,
  chrono: () => `<defs><linearGradient id="sk6" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd8a8"/><stop offset=".5" stop-color="#f3b8b0"/><stop offset=".5" stop-color="#0F4C52"/><stop offset="1" stop-color="#0F4C52"/></linearGradient></defs><rect width="390" height="230" fill="url(#sk6)"/>
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 18;0 0;0 18" dur="6s" repeatCount="indefinite"/>')}<circle cx="98" cy="130" r="34" fill="#ffd27a"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M98 130 m0 -46 v-10" stroke="#ffb84d" stroke-width="3" stroke-linecap="round" transform="rotate(${a} 98 130)"/>`).join('')}</g>
    <g>${ivA('<animateTransform attributeName="transform" type="translate" values="0 0;0 14;0 0" dur="6s" repeatCount="indefinite"/>')}<circle cx="292" cy="108" r="30" fill="#f6efd8"/><circle cx="306" cy="98" r="28" fill="#0F4C52"/></g>
    ${ivStar(240, 50, 1.6, 2.2)}${ivStar(340, 60, 1.4, 3)}${ivStar(270, 170, 1.2, 2.6)}${ivStar(360, 150, 1.6, 3.4)}
    <path d="M0 190 Q100 176 195 186 V230 H0Z" fill="#e9b97f"/><path d="M195 186 Q290 172 390 186 V230 H195Z" fill="#0F4C52"/>`,
  int: () => `${ivSky('sk7', '#d9e9f5', '#f8f2e6')}
    <g transform="translate(195 128)"><circle r="56" fill="#fff" stroke="#0F4C52" stroke-opacity=".12" stroke-width="2"/><circle r="46" fill="none" stroke="#0F7A74" stroke-opacity=".25" stroke-dasharray="3 5"/>
      <g>${ivA('<animateTransform attributeName="transform" type="rotate" values="-25;35;-10;20;-25" dur="7s" repeatCount="indefinite"/>')}<path d="M0 -40 L9 0 L0 40 L-9 0Z" fill="#EE6A50"/><path d="M0 0 L9 0 L0 40 L-9 0Z" fill="#0F7A74"/></g><circle r="5" fill="#0F4C52"/></g>
    ${[['landmark', 70, 70, '#5876c0'], ['food', 320, 72, '#EE6A50'], ['tree', 64, 180, '#3f9a5b'], ['palette', 326, 182, '#c95d63']].map(([n, x, y, c], i) => `<g transform="translate(${x} ${y})">${ivA(`<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 -6;0 0" dur="${3 + i * .4}s" repeatCount="indefinite"/>`)}<circle r="24" fill="#fff"/><g transform="translate(-12 -12)" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${IVICON[n]}</g></g>`).join('')}`,
  food: () => `${ivSky('sk8', '#fbe3c4', '#f8f1e4')}<rect x="0" y="176" width="390" height="54" fill="#e2c79c"/><path d="M0 176 H390" stroke="#cdb183" stroke-width="2"/>
    ${[0, 1, 2].map(i => `<path d="M${170 + i * 22} 112 c-8 -12 8 -18 0 -30 c-8 -12 8 -18 0 -30" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".85">${ivA(`<animate attributeName="opacity" values="0;.9;0" dur="2.6s" begin="${i * .5}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 6;0 -8" dur="2.6s" begin="${i * .5}s" repeatCount="indefinite"/>`)}</path>`).join('')}
    <path d="M130 130 H260 Q256 178 195 182 Q134 178 130 130Z" fill="#0F7A74"/><ellipse cx="195" cy="130" rx="65" ry="12" fill="#f3d38b"/><path d="M150 126 q20 -8 40 0 q20 8 40 0" fill="none" stroke="#e08a3c" stroke-width="3" stroke-linecap="round"/><circle cx="176" cy="128" r="4" fill="#3f9a5b"/><circle cx="214" cy="126" r="4" fill="#c95d63"/>
    <g transform="translate(300 160) rotate(-12)"><path d="M0 0 L40 -10 L36 14Z" fill="#f3c46b"/><circle cx="22" cy="-2" r="3" fill="#c95d63"/><circle cx="30" cy="5" r="2.6" fill="#c95d63"/></g>
    <g transform="translate(60 150)"><path d="M0 0 h26 v26 q-13 8 -26 0Z" fill="#fff"/><path d="M26 6 q10 0 10 8 q0 8 -10 8" fill="none" stroke="#fff" stroke-width="3"/><ellipse cx="13" cy="2" rx="12" ry="3" fill="#7a4a2a"/></g>`,
  crowds: () => `${ivSky('sk9', '#d8e8f3', '#f7f2e8')}<path d="M40 176 V96 L70 76 L100 96 V176Z M290 176 V90 Q320 60 350 90 V176Z" fill="#e7d9c2"/><rect x="150" y="70" width="90" height="106" rx="4" fill="#efe3cf"/><path d="M150 70 L195 44 L240 70Z" fill="#d9c7a8"/>
    <rect x="0" y="176" width="390" height="54" fill="#ddd0b8"/>
    ${Array.from({ length: 14 }, (_, i) => { const x = 30 + (i * 53) % 330, y = 186 + (i * 7) % 26, c = ['#0F7A74', '#EE6A50', '#5876c0', '#c95d63'][i % 4]; return `<g transform="translate(${x} ${y})">${ivA(`<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;${i % 2 ? 26 : -26} 0;0 0" dur="${6 + (i % 5)}s" repeatCount="indefinite"/>`)}<circle cy="-14" r="4" fill="#f1c9a5"/><rect x="-4" y="-10" width="8" height="12" rx="3" fill="${c}"/></g>`; }).join('')}
    <g transform="translate(330 150)"><circle r="16" fill="#fff"/><path d="M-6 0 h12" stroke="#0F4C52" stroke-width="2.2" stroke-linecap="round"/></g>`,
  night: () => `${ivSky('sk10', '#0F4C52', '#0F4C52')}${ivStar(40, 30, 1.4, 2.4)}${ivStar(120, 50, 1.2, 3.1)}${ivStar(220, 26, 1.6, 2.7)}${ivStar(350, 44, 1.3, 3.6)}<circle cx="310" cy="64" r="34" fill="#f6efd8" opacity=".35" filter="url(#ivGlow)"/><circle cx="310" cy="64" r="18" fill="#f6efd8"/>
    ${[[20, 120, 40], [64, 90, 36], [104, 130, 44], [152, 70, 40], [196, 110, 48], [248, 84, 38], [290, 124, 44], [338, 100, 46]].map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="${230 - y}" fill="${i % 2 ? '#0F4C52' : '#0F4C52'}"/>` + Array.from({ length: 6 }, (_, j) => `<rect x="${x + 6 + (j % 2) * (w / 2 - 2)}" y="${y + 10 + Math.floor(j / 2) * 22}" width="${w / 2 - 12}" height="9" rx="1.5" fill="#ffd27a" opacity=".15">${ivA(`<animate attributeName="opacity" values=".12;.95;.12" dur="${3 + ((i + j) % 4)}s" begin="${(i * 3 + j) % 5 * .4}s" repeatCount="indefinite"/>`)}</rect>`).join('')).join('')}`,
  home: () => `${ivSky('sk11', '#cfe6f1', '#f6f1e6')}${ivCloud(300, 60, 1, -22)}${ivCloud(80, 40, .7, 18)}
    <path d="M0 196 H390 V230 H0Z" fill="#9aa7b8"/><path d="M0 212 H390" stroke="#fff" stroke-width="3" stroke-dasharray="18 14">${ivA('<animate attributeName="stroke-dashoffset" values="0;-64" dur="1.2s" repeatCount="indefinite"/>')}</path>
    <g>${ivA('<animateMotion dur="6s" repeatCount="indefinite" rotate="auto" keyPoints="0;1" keyTimes="0;1" path="M40 192 C140 190 200 170 380 60"/>')}<g transform="${IVMOTION ? 'scale(1.6)' : 'translate(250 120) rotate(-30) scale(1.6)'}">${ivPlane('#0F7A74')}</g></g>
    <g transform="translate(70 150) rotate(-10)"><rect x="-22" y="-28" width="44" height="56" rx="5" fill="#0F4C52"/><circle cy="-6" r="10" fill="none" stroke="#EE6A50" stroke-width="2"/><path d="M-10 -6 h20 M0 -16 v20" stroke="#EE6A50" stroke-width="1.4"/><rect x="-12" y="12" width="24" height="3" rx="1.5" fill="#EE6A50"/></g>`,
  done: () => `${ivSky('sk12', '#cfe6f1', '#fbf1df')}
    ${Array.from({ length: 22 }, (_, i) => { const x = 20 + (i * 37) % 350, c = ['#0F7A74', '#EE6A50', '#c95d63', '#5876c0'][i % 4]; return `<rect x="${x}" y="-10" width="7" height="11" rx="2" fill="${c}" transform="rotate(${i * 23} ${x} 0)">${ivA(`<animate attributeName="y" values="-10;240" dur="${3 + (i % 5) * .6}s" begin="${(i % 7) * .35}s" repeatCount="indefinite"/>`)}</rect>`; }).join('')}
    <g transform="translate(195 122)"><circle r="54" fill="#0F7A74"/><path d="M-22 2 l14 14 l30 -32" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="80" stroke-dashoffset="${IVMOTION ? 80 : 0}">${ivA('<animate attributeName="stroke-dashoffset" values="80;0" dur=".9s" begin=".2s" fill="freeze"/>')}</path></g>`
};
const IVICON = { landmark: '<path d="M3 21h18M5 21V10M19 21V10M9.5 21V10M14.5 21V10M2.5 10 12 4l9.5 6z"/>', food: '<path d="M7 3v8M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 3c-2.2 1.6-2.4 6.4 0 8v10"/>', tree: '<path d="M12 21v-6"/><path d="M7 15h10a5 5 0 0 0-1-9.9A4.5 4.5 0 0 0 7.5 7 4 4 0 0 0 7 15z"/>', palette: '<path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-1 1.5-2.2-.6-1.4.4-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>' };
const IVDEFS = `<defs>
  <linearGradient id="ivShade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#0F4C52" stop-opacity=".28"/></linearGradient>
  <radialGradient id="ivSkin" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f8dcc2"/><stop offset="1" stop-color="#d9a581"/></radialGradient>
  <radialGradient id="ivSea" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#2fae9c"/><stop offset=".6" stop-color="#0F7A74"/><stop offset="1" stop-color="#064d45"/></radialGradient>
  <radialGradient id="ivLit" cx=".3" cy=".25" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#0F4C52" stop-opacity=".25"/></radialGradient>
  <radialGradient id="ivSunlight" cx=".18" cy=".05" r=".9"><stop offset="0" stop-color="#fff6dc" stop-opacity=".55"/><stop offset=".45" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>
  <linearGradient id="ivHaze" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#0F4C52" stop-opacity="0"/><stop offset="1" stop-color="#0F4C52" stop-opacity=".16"/></linearGradient>
  <filter id="ivDrop" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#0F4C52" flood-opacity=".25"/></filter>
  <filter id="ivGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
</defs>`;
// every scene gets the same light: warm sunlight from the top left, a soft haze at the foot, and soft shadows under things
// painted scenes (Dec 2026, made for Amova): one per question, slow zoom, fading softly into the card
const IVART = ['intro', 'who', 'kids', 'pet', 'style', 'pace', 'chrono', 'int', 'food', 'crowds', 'night', 'home', 'done'];
const ivArt = k => (window.AMOVA_EMBED ? 'https://amovatravel.com/' : '') + 'assets/iv/' + (IVART.includes(k) ? k : 'intro') + '.webp';
const ivScene = k => { const L = ivList(), nx = L[IV.i + 1]; if (nx) { try { new Image().src = ivArt(nx.k); } catch (e) {} }
  return `<div class="ivscene" aria-hidden="true"><img src="${ivArt(k)}" alt="" decoding="async" onload="this.classList.add('on')" onerror="this.parentNode.classList.add('none')"></div>`; };

const IVLEAD = { who: 'Amova paces every day for the people with you.', kids: 'Naps, early dinners and places they will love.', pet: 'Pet-friendly stays and parks move up.', style: 'Hotels, food and transport follow your style.', pace: 'How many stops fit in a day.', chrono: 'When your days start and end.', int: 'What Amova suggests first in every city.', food: 'Lunch and dinner picks that suit you.', crowds: 'Quieter times and places when it matters.', night: 'What your evenings look like.', home: 'For flight searches, prices and travel checklists.' };
const ivOptLabel = (q, k) => { const o = (typeof q.opts === 'function' ? q.opts() : q.opts || []).find(x => x[0] === k); return o ? o[1] : ''; };
function renderInterview() { const L = ivList(), q = L[IV.i], box = $('#ivIn'); box.classList.add('ivx');
  const shell = (scene, body) => `${ivScene(scene)}<div class="ivbody">${body}</div>`;
  if (IV.done) { const L2 = ivList(), chips = []; L2.forEach(x => { const v = IV.a[x.k]; if (!v || x.text) return; (Array.isArray(v) ? v : [v]).slice(0, 3).forEach(k => { const t = ivOptLabel(x, k); if (t) chips.push(t); }); });
    box.innerHTML = shell('done', `<h2>You're all set</h2><p class="lead">${IVSET === 'basics' ? 'Amova will plan every trip around you.' : 'Added to your memory.'} See and change it any time in Settings → Memory.</p>${chips.length ? `<div class="ivsum">${chips.slice(0, 12).map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}<button class="cta" data-iv="close">${IVSET === 'basics' ? 'Start planning' : 'Done'}</button>`); return; }
  if (IV.inst) { const os = IV.os || (isIOS() ? 'ios' : 'android'), canPrompt = !!(INST && INST.ev);
    box.innerHTML = shell('home', `<div class="ivtop"><span>Last step</span><i class="ivbar"><i style="width:100%"></i></i></div><h2>Keep Amova on your phone</h2><p class="lead">Add it to your home screen. It opens full screen like an app and works offline. No app store needed.</p>
      <div class="ivseg" role="group" aria-label="Phone type"><button data-ivos="ios" aria-pressed="${os === 'ios'}">iPhone</button><button data-ivos="android" aria-pressed="${os === 'android'}">Android</button></div>
      <ol class="ivsteps">${os === 'ios' ? '<li><span>1</span><div>Open <b>amovatravel.com</b> in <b>Safari</b></div></li><li><span>2</span><div>Tap <b>Share</b> at the bottom of the screen</div></li><li><span>3</span><div>Tap <b>Add to Home Screen</b>, then <b>Add</b></div></li>'
        : '<li><span>1</span><div>Open <b>amovatravel.com</b> in <b>Chrome</b></div></li><li><span>2</span><div>Tap the menu <b>⋮</b> at the top right</div></li><li><span>3</span><div>Tap <b>Install app</b> or <b>Add to Home screen</b></div></li>'}</ol>
      ${os === 'android' && canPrompt ? '<button class="cta" data-iv="install">Install Amova now</button>' : ''}<button class="cta ${os === 'android' && canPrompt ? 'ghost' : ''}" data-iv="next">${os === 'android' && canPrompt ? 'Not now' : 'Done, continue'}</button>`); return; }
  if (IV.i < 0) { box.innerHTML = shell('intro', `<h2>Make your plans fit you better?</h2>
    <p class="lead">Tell Amova how you like to travel and it plans every trip around you: your pace, your food, your people, your budget.</p>
    <p class="ivnote">About two minutes. Skip any question, and change your answers any time in Settings.</p>
    <button class="cta" data-iv="start">Let's do it</button><button class="linkbtn" data-iv="later">Maybe later</button>`); return; }
  const opts = typeof q.opts === 'function' ? q.opts() : q.opts || [], cur = IV.a[q.k];
  box.innerHTML = shell(q.art || q.k, `<div class="ivtop"><span>${IV.i + 1} / ${L.length}</span><i class="ivbar"><i style="width:${(IV.i + 1) / L.length * 100}%"></i></i></div><h2>${esc(q.q)}</h2><p class="lead">${esc(q.sub || IVLEAD[q.k] || '')}</p>
    ${q.free ? `<div class="frm"><label class="full"><textarea id="ivFree" class="input" rows="3" maxlength="300" placeholder="${esc(q.free)}" style="padding-left:14px">${esc(IV.a[q.k] || '')}</textarea></label></div>` : q.text ? `<div class="frm"><label class="full">Home airport<input id="ivHome" data-combo="airport" autocomplete="off" placeholder="Type a city or code, then pick" value="${esc(IV.a.home || PREF.flight.home || '')}"></label>
      <label class="full">Passport country<input id="ivPass" data-combo="country" autocomplete="off" placeholder="Type a country, then pick" value="${esc(IV.a.pass || localStorage.getItem('amova.passport') || '')}"></label>
      <label class="full">Currency<select id="ivCur">${Object.keys(FX).map(k => `<option ${k === (IV.a.cur || myCurrency()) ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label class="full">Your birthday (optional, for trip ideas)<span style="display:flex;gap:8px"><select id="ivBm" aria-label="Birthday month"><option value="">Month</option>${MONTHS.map((n, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${(IV.a.md || '').startsWith(String(i + 1).padStart(2, '0') + '-') ? 'selected' : ''}>${n}</option>`).join('')}</select><select id="ivBd" aria-label="Birthday day"><option value="">Day</option>${Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map(d => `<option value="${d}" ${(IV.a.md || '').endsWith('-' + d) ? 'selected' : ''}>${+d}</option>`).join('')}</select></span></label></div>`
    : `<div class="ivopts ${opts.length > 6 ? 'many' : ''}">${opts.map(([k, n]) => { const on = q.many ? (cur || []).includes(k) : cur === k; const m = String(n).match(/^([^\p{L}\p{N}(]+)\s+(.+)$/u), ic = m ? Array.from(m[1].trim())[0] : '', tx = m ? m[2] : n;
      return `<button class="ivc ${on ? 'on' : ''}" aria-pressed="${on}" data-ivo="${esc(k)}">${ic ? `<span class="ivi" aria-hidden="true">${ic}</span>` : ''}<span>${esc(tx)}</span></button>`; }).join('')}</div>`}
    <div class="ivnav">${IV.i > 0 ? '<button class="cta ghost" data-iv="back">Back</button>' : ''}<button class="cta" data-iv="next">${IV.i === L.length - 1 ? 'Finish' : 'Continue'}</button></div>
    <button class="linkbtn" data-iv="skip">Skip this question</button>`); }
function ivFinishSet() { const notes = [];
  for (const q of IVQ) { const v = IV.a[q.k]; if (!v || (Array.isArray(v) && !v.length)) continue;
    const words = q.free ? [String(v)] : (Array.isArray(v) ? v : [v]).map(k => ivOptLabel(q, k).replace(/^[^\p{L}\p{N}]+\s*/u, '')).filter(Boolean);
    if (words.length) notes.push(q.n + ': ' + words.join(', ').replace(/^./, c => q.free ? c : c.toLowerCase())); }
  memUpsert(notes, 'iv'); if (IV.a.diet?.includes('meat')) memUpsert(['Vegetarian'], 'iv');
  try { localStorage.setItem('amova.iv.' + IVSET, String(Date.now())); } catch (e) {} memSave(); track('interview:done:' + IVSET); IV.done = true; renderInterview(); }
function ivFinish() { const a = IV.a, st = S.settings, me = famEnsureMe(), notes = [];
  const add = (role, age, extra) => { if (!FAM.members.some(m => m.role === role && m.age === age)) FAM.members.push({ id: uid(), name: '', role, age, int: [], foods: [], walk: '', needs: famNeeds0(age), ...extra }); };
  const who = a.who || []; if (who.includes('partner')) add('partner', 'adult'); if (who.includes('parents')) add('elder', 'senior');
  (a.kids || []).forEach(k => add('child', k)); if (a.pet) add('pet', a.pet === 'cat' ? 'cat' : a.pet === 'otherpet' ? 'otherpet' : 'dog', { size: a.pet === 'dogs' ? 's' : a.pet === 'dogl' ? 'l' : '', fly: a.pet === 'dogs' || a.pet === 'cat' ? 'cabin' : a.pet === 'dogl' ? 'hold' : '', comes: 'day' });
  if (a.int?.length) me.int = a.int; if (a.food?.length) me.foods = a.food; if (a.md) { famDates(me); me.dates = me.dates.filter(d => d.t !== 'birthday').concat({ t: 'birthday', md: a.md }); setTimeout(datesPushSoon, 500); }
  try { localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); } catch (e) {}
  if (BSTYLE[a.style]) { st.style = a.style; memLearn('style', a.style); } if (PACE[a.pace]) { st.pace = a.pace; memLearn('pace', a.pace); }
  if (a.chrono) { st.chrono = a.chrono; memLearn('chrono', a.chrono); } if (a.crowds) { st.crowds = a.crowds; memLearn('crowds', a.crowds); } if (a.night) { st.nightlife = a.night; memLearn('nightlife', a.night); }
  if (a.home) { PREF.flight.home = a.home; savePref(); } if (a.pass) try { localStorage.setItem('amova.passport', a.pass); } catch (e) {}
  if (a.cur && FX[a.cur]) { try { localStorage.setItem('amova.currency', a.cur); } catch (e) {} st.currency = a.cur; }
  if (who.includes('solo')) notes.push('Often travels solo'); if (who.includes('friends')) notes.push('Often travels with friends');
  if (a.home) notes.push('Home airport: ' + a.home); if (a.pass) notes.push('Passport: ' + a.pass);
  notes.forEach(n => memNote(n, 'you')); famApply(); famLimits(); save(); try { localStorage.setItem(IV_KEY, String(Date.now())); } catch (e) {}
  track('interview:done'); IV.done = true; IV.inst = false; if ($('#ivSheet').classList.contains('on')) renderInterview(); }
$('#ivIn').addEventListener('click', e => { const L = ivList(), q = L[IV.i], o = e.target.closest('[data-ivo]'), b = e.target.closest('[data-iv]');
  const os = e.target.closest('[data-ivos]'); if (os) { IV.os = os.dataset.ivos; return renderInterview(); }
  if (b && b.dataset.iv === 'close') { $('#ivSheet').classList.remove('on'); toast('Thanks! Amova will plan around you from now on'); return; }
  if (b && IV.inst) { if (b.dataset.iv === 'install' && INST.ev) { INST.ev.prompt(); try { INST.ev.userChoice.then(r => { try { track('app:install-' + r.outcome); } catch (x) {} }); } catch (x) {} INST.ev = null; }
    try { track('interview:install-' + b.dataset.iv); } catch (x) {} IV.inst = false; return ivFinish(); }
  if (o && q) { const k = o.dataset.ivo; if (q.many) { const c = IV.a[q.k] || []; IV.a[q.k] = c.includes(k) ? c.filter(x => x !== k) : [...c, k]; } else IV.a[q.k] = IV.a[q.k] === k ? undefined : k; return renderInterview(); }
  if (!b) return; const v = b.dataset.iv;
  if (q?.free) IV.a[q.k] = ($('#ivFree')?.value || '').trim().slice(0, 300) || undefined;
  if (q?.text) { IV.a.home = $('#ivHome').value.trim().slice(0, 40); IV.a.pass = $('#ivPass').value.trim().slice(0, 60); IV.a.cur = $('#ivCur').value; IV.a.md = $('#ivBm').value && $('#ivBd').value ? $('#ivBm').value + '-' + $('#ivBd').value : ''; }
  if (v === 'later') { try { const o = String(localStorage.getItem(IV_KEY) || '').split(':'); localStorage.setItem(IV_KEY, 'later:' + Date.now() + ':' + ((+o[2] || 0) + 1)); } catch (x) {} $('#ivSheet').classList.remove('on'); toast('You can do it any time in Settings → Memory'); return; }
  if (v === 'start') IV.i = 0; else if (v === 'back') IV.i = Math.max(0, IV.i - 1);
  else if (v === 'skip' && q && !q.text) { delete IV.a[q.k]; IV.i++; } else { IV.i++; }
  if (IV.i >= ivList().length && IVSET !== 'basics') return ivFinishSet();
  if (IV.i >= ivList().length) { let inApp = true; try { inApp = standalone(); } catch (x) {} if (!inApp) { IV.inst = true; return renderInterview(); } return ivFinish(); } renderInterview(); });
// ================= trips library =================
// Settings → Trips: every trip kept with everything it had (cities, dates, places, hotels, travelers, budget, bookings), grouped as planned,
// happening now and past. The open trip is saved into the library as it changes; signed in, the library also lives on Amova's server (/me/trips).
const TL_KEY = WS === 'biz' ? 'amova.trips.biz' : 'amova.trips';
let TLIB = (() => { try { const j = JSON.parse(localStorage.getItem(TL_KEY) || '[]'); return Array.isArray(j) ? j : []; } catch (e) { return []; } })();
let tlT, tlK, tlLast = 0;
function tlKeepSoon() { clearTimeout(tlK); tlK = setTimeout(() => { try { tlKeep(); } catch (e) {} }, 3000); }
function tripSnap() { const t = tripForCloud(); (t.places || []).forEach(p => delete p.img); delete t.sugg; t.suggBy = {}; t.hotelBy = {}; t.matrix = null; t.plans = null; return t; }
// the day you leave (check-out), shown in trip lists so the range matches the trip title
const tlOut = x => x.start ? isoDay(new Date(new Date(x.start + 'T00:00:00Z').getTime() + Math.max(1, +x.nights || 1) * 864e5)) : x.end;
function tripMeta(t) { const st = t.settings || {}, cs = t.cities || [], n = cs.reduce((x, c) => x + (+c.nights || 1), 0), start = st.startDate || '';
  const end = start ? isoDay(new Date(new Date(start + 'T00:00:00Z').getTime() + Math.max(0, n - 1) * 864e5)) : ''; return { name: autoTripName(t) || 'New trip', start, end, nights: n }; }
function tlSave(push = true) { try { localStorage.setItem(TL_KEY, JSON.stringify(TLIB)); } catch (e) { TLIB = TLIB.slice(0, 10); try { localStorage.setItem(TL_KEY, JSON.stringify(TLIB)); } catch (x) {} } if (push && cloudSess()) { clearTimeout(tlT); tlT = setTimeout(() => { tlLast = Date.now(); tlT = null; tlPush(); }, Math.max(5000, tlLast + 120000 - Date.now())); } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && tlT) { clearTimeout(tlT); tlT = null; tlLast = Date.now(); tlPush(); } });   // library uploads: at most every 2 minutes, last change sent when the page is hidden
const TL_FREE = 2, tlFull = () => !proNow() && TLIB.length >= TL_FREE;
const tlSameAs = () => { const k = cities().map(c => c.name.toLowerCase()).sort().join('|'), d = S.settings.startDate || ''; return TLIB.find(x => x.id !== S.tripId && (x.trip?.cities || []).map(c => c.name.toLowerCase()).sort().join('|') === k && (!d || !x.start || x.start === d)); };
function tlCreatedNote(name) { const T = window.AITRIPS; let extra = '';
  if (proNow() && T) extra = T.pass ? ' Your Trip Pass covers one trip with Amova AI.' : ` ${Math.max(0, T.cap - T.used)} of ${T.cap} Amova AI trips left this month.`;
  else if (!proNow()) extra = ` Free plan: trip ${Math.min(TLIB.length, TL_FREE)} of ${TL_FREE}.`;
  toast('🧳 New trip created: ' + name + '.' + extra); track('trip:created'); }
function tlKeep() { if (!cities().length) return; let isNew = false;
  // a sample trip is a preview: it isn't kept in the trip list (and never hits the free-plan limit) until its cities are changed
  if (S.sample) { if (cities().map(c => c.id).join('|') === S.sample) return; delete S.sample; }
  if (!S.tripId || !TLIB.some(x => x.id === S.tripId)) { const same = tlSameAs(); if (same) { if (!S.tripId || S.tripId !== same.id) { S.tripId = same.id; toast('📂 Back to your trip: ' + same.name); } } else isNew = true; }
  if (!S.tripId) S.tripId = 't' + uid(); if (!S.created) S.created = Date.now(); if (!TLIB.some(x => x.id === S.tripId) && tlFull()) { if (!tlKeep.told && (() => { try { const d = new Date().toISOString().slice(0, 10); if (localStorage.getItem('amova_tltold') === d) return false; localStorage.setItem('amova_tltold', d); } catch (e) {} return true; })()) { tlKeep.told = 1; toast('The free plan keeps 2 trips. Delete one in Settings → Trips, or get Amova Pro to keep them all.'); } return; } const snap = tripSnap(), m = tripMeta(snap), i = TLIB.findIndex(x => x.id === S.tripId), row = { id: S.tripId, ...m, updated: Date.now(), trip: snap };
  if (i >= 0) TLIB[i] = row; else TLIB.unshift(row); TLIB = TLIB.slice(0, 40); tlSave(); if (isNew && i < 0) tlCreatedNote(m.name); }
async function tlPush() { if (!cloudSess()) return; try { await apiFetch('/me/trips' + (WS === 'biz' ? '?ws=biz' : ''), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trips: TLIB, updated: Date.now() }) }, 20000); } catch (e) {} }
async function tlPull() { if (!cloudSess()) return; try { const r = await apiFetch('/me/trips' + (WS === 'biz' ? '?ws=biz' : '')); if (!r.ok) return; const j = await r.json(); const R = Array.isArray(j.trips) ? j.trips : [];
  const by = new Map(TLIB.map(x => [x.id, x])); let changed = false; for (const x of R) { const mine = by.get(x.id); if (!mine || (+x.updated || 0) > (+mine.updated || 0)) { by.set(x.id, x); changed = true; } }
  TLIB = [...by.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0)); tlSave(false); if (TLIB.length > R.length || changed) tlPush(); if (!$('#stab-trips')?.hidden) renderTrips(); } catch (e) {} }
function tlOpen(id) { const row = TLIB.find(x => x.id === id); if (!row) return; tlKeep();
  let t; try { t = cleanTrip(JSON.parse(JSON.stringify(row.trip))); } catch (e) { return toast('That trip could not be opened'); } dedupePlaces(t);
  const keep = { links: S.links, account: S.account, welcomed: S.welcomed, locAsked: S.locAsked, ai: S.ai };
  S = { ...blank(), ...t, ...keep, tripId: row.id, settings: { ...DEF, ...t.settings, gkey: S.settings?.gkey || '' }, step: 'plan', planHash: null, syncHash: '' }; saveNow(); track('trips:open');
  $('#setSheet').classList.remove('on'); go(cities().length ? 'plan' : 'where'); toast('🧳 ' + row.name); }
function tlNew() { tlKeep(); if (tlFull()) { toast('The free plan keeps 2 trips: delete one first, or get Amova Pro'); openPaywall('trips'); return; } S = freshTrip(); S.tripId = 't' + uid(); saveNow(); track('trips:new'); $('#setSheet').classList.remove('on'); go('who'); toast('A new trip: pick who is coming, then where'); }
function renderTrips() { const el = $('#tripsBox'); if (!el) return; if (cities().length) { const i = TLIB.findIndex(x => x.id === S.tripId); if (i < 0) tlKeep(); }
  const today = isoDay(new Date()), grp = { now: [], next: [], past: [], undated: [] };
  TLIB.forEach(x => (!x.start ? grp.undated : x.end && x.end < today ? grp.past : x.start <= today ? grp.now : grp.next).push(x));
  grp.next.sort((a, b) => a.start.localeCompare(b.start)); grp.past.sort((a, b) => b.start.localeCompare(a.start));
  const day = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
  const row = x => `<div class="fmem trip${x.id === S.tripId ? ' fhl' : ''}"><span class="tcov" data-tcov="${esc(x.id)}" aria-hidden="true">${coverImg(x)}</span><div class="fmid"><b>${esc(x.name)}</b><small>${x.start ? `${day(x.start)} – ${day(tlOut(x))} · ` : ''}<span>${x.nights} ${x.nights === 1 ? 'night' : 'nights'}</span>${x.id === S.tripId ? ' · <span>open now</span>' : ''}</small></div>
    <div class="tact">${x.start && x.start <= today ? `<button class="mini memb" data-tmem="${esc(x.id)}" aria-label="Photos and memories of ${esc(x.name)}">📸 Photos</button>` : ''}${x.id === S.tripId ? '' : `<button class="mini teal" data-topen="${x.id}">Open</button>`}<button class="x" data-tdel="${x.id}" aria-label="Delete ${esc(x.name)}">×</button></div></div>`;
  const sec = (t, L) => L.length ? `<div class="lbl">${t}</div>${L.map(row).join('')}` : '';
  el.innerHTML = `<div class="fam">
    ${sec('Happening now', grp.now)}${sec('Planned', grp.next)}${sec('Not dated yet', grp.undated)}${sec('Past trips', grp.past)}
    ${TLIB.length ? '' : '<p class="lead">Your trips will appear here. Start one from the trip name at the top of the planner, and it is saved as you plan.</p>'}
    <p class="lead" style="margin-top:12px">${cloudSess() ? 'Saved to your Amova account, on every device.' : 'Saved on this device. Sign in to keep your trips on every device.'}</p></div>`; fillCovers(); }
// ---- trip covers and memories: a real photo of the destination on every trip; after a trip, the traveller's own photos,
// a cloud album link, and a video, collage or album made from them to keep and share. Photos stay on this device (IndexedDB). ----
const COV_KEY = 'amova.covers2'; let COV = {}; try { COV = JSON.parse(localStorage.getItem(COV_KEY) || '{}'); } catch (e) {}
const MEMCOV = {};   // trip id -> object URL of the traveller's first photo
const tripMain = x => { const C = (x.trip?.cities || []).slice(); C.sort((a, b) => (b.nights || 0) - (a.nights || 0)); return C[0]; };
function coverImg(x) { const u = MEMCOV[x.id] || (tripMain(x) && COV[tripMain(x).name.toLowerCase()]); return u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('i'),{textContent:'🧳'}))">` : '<i>🧳</i>'; }
async function coverFor(name) { const k = name.toLowerCase(); if (COV[k] !== undefined) return COV[k]; COV[k] = '';
  for (const l of [...new Set([LANG, 'en'])]) { try { const r = await fetchT(`https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, '_'))}`, 8000); if (!r.ok) continue; const j = await r.json(); if (j.type === 'disambiguation') continue;
    const u = j.thumbnail?.source || j.originalimage?.source; if (u) { COV[k] = u.replace(/\/\d+px-/, '/500px-'); break; } } catch (e) {} }
  try { localStorage.setItem(COV_KEY, JSON.stringify(COV)); } catch (e) {} return COV[k]; }
async function fillCovers() { for (const x of TLIB) { const box = document.querySelector(`[data-tcov="${CSS.escape(x.id)}"]`); if (!box) continue;
    try { const ph = await memList(x.id); if (ph.length) { if (!MEMCOV[x.id]) MEMCOV[x.id] = URL.createObjectURL(ph[0].blob); box.innerHTML = coverImg(x); continue; } } catch (e) {}
    const c = tripMain(x); if (!c || box.querySelector('img')) continue; const u = await coverFor(c.name); if (u) box.innerHTML = coverImg(x); } }
// photos on this device
let memDB = null; const MEMDB = () => memDB || (memDB = new Promise((res, rej) => { const q = indexedDB.open('amova-mem', 1); q.onupgradeneeded = () => q.result.createObjectStore('ph', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
async function memList(tid) { const db = await MEMDB(); return new Promise(r => { const out = [], c = db.transaction('ph').objectStore('ph').openCursor();
  c.onsuccess = () => { const k = c.result; if (!k) return r(out.sort((a, b) => a.t - b.t)); if (k.value.trip === tid) out.push(k.value); k.continue(); }; c.onerror = () => r(out); }); }
async function memTx(fn) { const db = await MEMDB(); return new Promise(r => { const tx = db.transaction('ph', 'readwrite'); fn(tx.objectStore('ph')); tx.oncomplete = () => r(true); tx.onerror = () => r(false); }); }
const isHeic = f => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name || '');
async function heicToJpeg(f) { if (!window.heic2any) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  const out = await window.heic2any({ blob: f, toType: 'image/jpeg', quality: .9 }); return Array.isArray(out) ? out[0] : out; }
async function decodePhoto(f) { try { return await createImageBitmap(f); } catch (e) {}
  try { const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); const bm = await createImageBitmap(im); URL.revokeObjectURL(u); return bm; } catch (e) {}
  if (isHeic(f)) return createImageBitmap(await heicToJpeg(f)); throw new Error('unreadable'); }
async function shrinkPhoto(f) { const bm = await decodePhoto(f); const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), cv = document.createElement('canvas'); cv.width = Math.round(bm.width * k); cv.height = Math.round(bm.height * k);
  cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .86)); return { blob, w: cv.width, h: cv.height }; }
const MEM_MAX = 60; let memTrip = null, memPh = [], memFmt = 'story', memOut = null, memBusy = false;
const MEM_FMT = { story: [1080, 1920, 'Story and Reel'], square: [1080, 1080, 'Square'], wide: [1920, 1080, 'Wide'] };
const memRow = () => TLIB.find(x => x.id === memTrip);
const memDays = x => { const d = v => v ? new Date(v + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''; return x.start ? d(x.start) + ' – ' + d(x.end) : ''; };
const memCities = x => (x.trip?.cities || []).map(c => c.name).join(' · ');
const memName = x => memCities(x) || (x.name || '').replace(/^\d{4}-\d{2}-\d{2}\s*/, '');
async function openMem(id) { memTrip = id; memOut = null; let L = []; try { L = await memList(id); } catch (e) {} if (memTrip !== id) return; memPh = L; memPh.forEach(p => p.url ||= URL.createObjectURL(p.blob)); renderMem(); $('#memSheet').classList.add('on'); }
function renderMem() { const x = memRow(), el = $('#memIn'); if (!x || !el) return; const n = memPh.length;
  el.innerHTML = `<div class="memhd"><div><h2>${esc(x.name)}</h2><small>${esc(memDays(x))}${x.nights ? ' · ' + x.nights + ' nights' : ''}</small></div><button class="x" data-memx aria-label="Close">×</button></div>
    <div class="lbl">Your photos</div>
    <div class="memgrid">${memPh.map(p => `<figure><img src="${p.url}" alt=""><button class="x" data-memdel="${p.id}" aria-label="Remove photo">×</button></figure>`).join('')}
      ${n < MEM_MAX ? `<label class="memadd"><input type="file" id="memFile" accept="image/*,.heic,.heif" multiple hidden><b>+</b><span>${n ? 'Add more' : 'Add photos'}</span></label>` : ''}</div>
    <p class="lead">${n ? `${n} photo${n > 1 ? 's' : ''} · ` : ''}Photos stay on this device. Amova does not upload them.</p>
    <div class="lbl">Cloud album</div>
    <div class="memlink"><input class="input" id="memLink" type="url" inputmode="url" placeholder="Google Photos, iCloud or Dropbox album link" value="${esc(x.album || '')}">
      ${x.album ? `<a class="mini" href="${esc(x.album)}" target="_blank" rel="noopener">Open</a>` : ''}<button class="mini teal" data-memlink>Save</button></div>
    <div class="lbl">Make something to share</div>
    <div class="segc" id="memFmt" role="radiogroup" aria-label="Shape">${Object.entries(MEM_FMT).map(([k, v]) => `<button class="pill${memFmt === k ? ' on' : ''}" role="radio" aria-checked="${memFmt === k}" data-mfmt="${k}">${v[2]}</button>`).join('')}</div>
    <div class="memmk"><button class="cta" data-mmk="video"${n ? '' : ' disabled'}>Make a video</button><button class="mini" data-mmk="collage"${n ? '' : ' disabled'}>Collage</button><button class="mini" data-mmk="album"${n ? '' : ' disabled'}>Album</button></div>
    ${n ? '' : '<p class="lead">Add a few photos to make a video, a collage or an album for the family.</p>'}
    <div id="memRes">${memOutHTML()}</div>`; }
function memOutHTML() { if (memBusy) return `<div class="memprog"><div class="bar"><i id="memBar" style="width:0%"></i></div><small id="memMsg">Making it…</small></div>`; if (!memOut) return '';
  const v = memOut.type.startsWith('video'); return `<div class="memres">${v ? `<video src="${memOut.url}" controls playsinline loop></video>` : `<img src="${memOut.url}" alt="${esc(memOut.name)}">`}
    <div class="memmk"><button class="cta" data-mshare>Share</button><a class="mini" href="${memOut.url}" download="${esc(memOut.name)}">Download</a></div>
    <small class="lead">Share sends it to WhatsApp, Instagram, Messages, email or anything else on your phone.</small></div>`; }
$('#memSheet').addEventListener('click', async e => { if (e.target.id === 'memSheet' || e.target.closest('[data-memx]')) return $('#memSheet').classList.remove('on');
  const d = e.target.closest('[data-memdel]'); if (d) { const id = d.dataset.memdel; await memTx(st => st.delete(id)); memPh = memPh.filter(p => p.id !== id); delete MEMCOV[memTrip]; renderMem(); if (!$('#stab-trips')?.hidden) renderTrips(); return; }
  if (e.target.closest('[data-memlink]')) { const v = $('#memLink').value.trim(), x = memRow(); if (v && !/^https:\/\/\S+$/.test(v)) return toast('Paste a link that starts with https://');
    x.album = v.slice(0, 500); x.updated = Date.now(); tlSave(); toast(v ? 'Album link saved' : 'Album link removed'); renderMem(); return; }
  const f = e.target.closest('[data-mfmt]'); if (f) { memFmt = f.dataset.mfmt; renderMem(); return; }
  const m = e.target.closest('[data-mmk]'); if (m && !memBusy) return memMake(m.dataset.mmk);
  if (e.target.closest('[data-mshare]')) return memShare(); });
$('#memSheet').addEventListener('change', async e => { if (e.target.id !== 'memFile') return; const files = [...e.target.files].filter(f => /^image\//.test(f.type) || isHeic(f) || /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name)).slice(0, MEM_MAX - memPh.length); if (!files.length) return;
  toast('Adding ' + files.length + ' photo' + (files.length > 1 ? 's' : '') + '…'); let bad = 0;
  for (const file of files) { try { const r = await shrinkPhoto(file), rec = { id: 'p' + uid(), trip: memTrip, t: file.lastModified || Date.now(), ...r }; await memTx(st => st.put(rec)); rec.url = URL.createObjectURL(rec.blob); memPh.push(rec); } catch (er) { bad++; } }
  memPh.sort((a, b) => a.t - b.t); delete MEMCOV[memTrip]; renderMem(); track('mem:add'); if (bad) toast(bad + ' photo' + (bad > 1 ? 's' : '') + " could not be opened. Try saving them as JPEG or PNG first."); if (!$('#stab-trips')?.hidden) renderTrips(); });
// drawing helpers
const memImgs = () => Promise.all(memPh.map(p => createImageBitmap(p.blob)));
function cover(g, im, x, y, w, h, z = 1, px = .5, py = .5) { const k = Math.max(w / im.width, h / im.height) * z, iw = im.width * k, ih = im.height * k; g.drawImage(im, x + (w - iw) * px, y + (h - ih) * py, iw, ih); }
function memTitle(g, W, H, x, a = 1) { g.save(); g.globalAlpha = a; const s = W / 1080; g.fillStyle = '#fff'; g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24 * s;
  let fs = 92 * s; g.font = `700 ${fs}px Inter, system-ui, sans-serif`; const t = memName(x); while (g.measureText(t).width > W * .86 && fs > 40 * s) { fs -= 4 * s; g.font = `700 ${fs}px Inter, system-ui, sans-serif`; }
  g.fillText(t, W / 2, H * .46); g.font = `500 ${40 * s}px Inter, system-ui, sans-serif`; g.fillText(memDays(x), W / 2, H * .46 + 70 * s); g.restore(); }
function memMark(g, W, H, a = .85) { const s = W / 1080; g.save(); g.globalAlpha = a; g.fillStyle = '#fff'; g.font = `600 ${30 * s}px Inter, system-ui, sans-serif`; g.textAlign = 'right'; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 10 * s; g.fillText('Amova Travel', W - 40 * s, H - 44 * s); g.restore(); }
function shade(g, W, H) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,.25)'); gr.addColorStop(.5, 'rgba(0,0,0,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
function memProg(p, msg) { const b = $('#memBar'); if (b) b.style.width = Math.round(p * 100) + '%'; if (msg) { const m = $('#memMsg'); if (m) m.textContent = msg; } }
const memSlug = x => (x.name || 'trip').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 50) || 'Trip';
async function memMake(kind) { const x = memRow(); if (!x || !memPh.length) return; if (memOut) { URL.revokeObjectURL(memOut.url); memOut = null; }
  if (kind === 'album') return memAlbum(x);
  memBusy = true; $('#memRes').innerHTML = memOutHTML(); track('mem:' + kind);
  try { const ims = await memImgs(), [W, H] = MEM_FMT[memFmt], cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    if (kind === 'collage') { await memCollage(g, W, H, ims, x); const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)); memOut = { blob, url: URL.createObjectURL(blob), type: 'image/jpeg', name: memSlug(x) + ' collage.jpg' }; }
    else memOut = await memVideo(cv, g, W, H, ims, x);
  } catch (er) { toast(kind === 'video' ? 'This browser could not make the video. Try Chrome, Edge or Safari.' : 'Could not make it'); }
  memBusy = false; const r = $('#memRes'); if (r) r.innerHTML = memOutHTML(); }
async function memCollage(g, W, H, ims, x) { g.fillStyle = '#f6f1e8'; g.fillRect(0, 0, W, H); const s = W / 1080, pad = 18 * s, head = 200 * s, L = ims.slice(0, 9), n = L.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), cw = (W - pad * (cols + 1)) / cols, rh = (H - head - pad * (rows + 1)) / rows;
  L.forEach((im, i) => { const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols, w = (W - pad * (inRow + 1)) / inRow, c = i - r * cols, X = pad + c * (w + pad), Y = head + pad + r * (rh + pad);
    g.save(); g.beginPath(); g.roundRect(X, Y, w, rh, 22 * s); g.clip(); cover(g, im, X, Y, w, rh); g.restore(); });
  g.fillStyle = '#1d2a3a'; g.textAlign = 'left'; let fs = 64 * s; const t = memName(x); g.font = `700 ${fs}px Inter, system-ui, sans-serif`; while (g.measureText(t).width > W - 80 * s && fs > 32 * s) { fs -= 3 * s; g.font = `700 ${fs}px Inter, system-ui, sans-serif`; }
  g.fillText(t, 40 * s, 96 * s); g.fillStyle = '#6b7280'; g.font = `500 ${32 * s}px Inter, system-ui, sans-serif`; g.fillText(memDays(x), 40 * s, 150 * s);
  g.textAlign = 'right'; g.fillStyle = '#0F7A74'; g.font = `600 ${28 * s}px Inter, system-ui, sans-serif`; g.fillText('Amova Travel', W - 40 * s, 150 * s); }
async function memVideo(cv, g, W, H, ims, x) { if (!cv.captureStream || typeof MediaRecorder === 'undefined') throw new Error('no recorder');
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) throw new Error('no type');
  const L = ims.slice(0, 40), PER = 2.6, FADE = .6, INTRO = 2.6, OUTRO = 2.2, total = INTRO + L.length * PER + OUTRO, FPS = 30;
  const frame = t => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const draw = (i, lt, a) => { const im = L[i]; if (!im) return; g.globalAlpha = a; const z = 1.04 + .1 * (lt / PER), dir = i % 2; cover(g, im, 0, 0, W, H, z, dir ? .35 + .3 * lt / PER : .65 - .3 * lt / PER, .5); g.globalAlpha = 1; };
    if (t < INTRO) { draw(0, 0, 1); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, H); memTitle(g, W, H, x, Math.min(1, t / .6)); return; }
    const u = t - INTRO, i = Math.floor(u / PER), lt = u - i * PER;
    if (i < L.length) { draw(i, lt, 1); if (lt < FADE && i > 0) draw(i - 1, PER + lt, 1 - lt / FADE); if (lt < FADE && i === 0) { g.fillStyle = `rgba(0,0,0,${.35 * (1 - lt / FADE)})`; g.fillRect(0, 0, W, H); } shade(g, W, H); memMark(g, W, H); return; }
    const o = u - L.length * PER; draw(L.length - 1, PER, 1); g.fillStyle = `rgba(0,0,0,${Math.min(.6, o / .8 * .6)})`; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = Math.min(1, o / .8); g.fillStyle = '#fff'; g.textAlign = 'center'; const s = W / 1080; g.font = `600 ${44 * s}px Inter, system-ui, sans-serif`; g.fillText(memDays(x), W / 2, H * .47);
    g.font = `500 ${32 * s}px Inter, system-ui, sans-serif`; g.fillText('Planned with Amova Travel · amovatravel.com', W / 2, H * .47 + 64 * s); g.restore(); };
  frame(0); const stream = cv.captureStream(FPS), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: W * H > 1.5e6 ? 8e6 : 5e6 }), chunks = [];
  rec.ondataavailable = ev => ev.data.size && chunks.push(ev.data); const done = new Promise(r => rec.onstop = r); rec.start(500);
  const t0 = performance.now(); await new Promise(res => { const tick = () => { const t = (performance.now() - t0) / 1000; frame(Math.min(t, total)); memProg(t / total, 'Making your video… keep this screen open');
    if (t >= total) return res(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  rec.stop(); await done; stream.getTracks().forEach(tr => tr.stop()); const mime = type.split(';')[0], blob = new Blob(chunks, { type: mime });
  return { blob, url: URL.createObjectURL(blob), type: mime, name: memSlug(x) + (mime === 'video/mp4' ? '.mp4' : '.webm') }; }
function memAlbum(x) { const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to open the album');
  const ph = memPh.map(p => p.url), d = w.document; track('mem:album');
  d.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(x.name)}</title><style>
    body{margin:0;font-family:Inter,system-ui,sans-serif;background:#f6f1e8;color:#1d2a3a}.hero{position:relative;height:62vh;min-height:320px;background:#000 center/cover no-repeat;display:flex;align-items:flex-end}
    .hero:after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 40%,rgba(0,0,0,.6))}.hero div{position:relative;z-index:1;color:#fff;padding:32px 28px}
    h1{margin:0;font-size:clamp(30px,6vw,56px)}p{margin:6px 0 0;opacity:.9}.grid{columns:3 260px;column-gap:14px;padding:18px}.grid img{width:100%;border-radius:14px;margin:0 0 14px;break-inside:avoid;display:block}
    .bar{display:flex;gap:10px;justify-content:center;padding:6px 0 26px}button{font:600 15px Inter,system-ui,sans-serif;border:0;border-radius:999px;padding:12px 22px;background:#0F7A74;color:#fff;cursor:pointer}
    footer{text-align:center;color:#6b7280;font-size:13px;padding:0 0 30px}@media print{.bar{display:none}.hero{height:50vh}.grid img{break-inside:avoid}}</style></head><body>
    <div class="hero" style="background-image:url('${ph[0]}')!important"><div><h1>${esc(memName(x))}</h1><p>${esc(memDays(x))}</p></div></div>
    <div class="grid">${ph.slice(1).map(u => `<img src="${u}" alt="">`).join('')}</div>
    <div class="bar"><button onclick="print()">Print or save as PDF</button></div><footer>Planned with Amova Travel · amovatravel.com</footer></body></html>`); d.close(); }
async function memShare() { if (!memOut) return; const x = memRow(), file = new File([memOut.blob], memOut.name, { type: memOut.type }), text = x.name + (x.album ? '\nMore photos: ' + x.album : '');
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: x.name, text }); track('mem:share'); return; } catch (er) { if (er && er.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = memOut.url; a.download = memOut.name; document.body.appendChild(a); a.click(); a.remove(); toast('Saved. Post it from your downloads.'); }
// ---- the trip bar on the main page: the trip's name, save it, and a menu to start a new trip, keep this one for later, or open another ----
const tbSaved = () => !!S.tripId && TLIB.some(x => x.id === S.tripId);
function renderTripBar() { const el = $('#tripBar'); if (!el) return; const has = cities().length, name = has ? (autoTripName(S) || 'My trip') : 'New trip', sv = has && tbSaved();
  el.innerHTML = `<div class="tripbar"><button class="tbname" data-tbmenu aria-haspopup="dialog"><span class="tbic" aria-hidden="true">🧳</span><span class="tbt"><b>${esc(name)}</b><small>${has ? (sv ? 'Saved' : 'Not saved yet') : 'Start by picking who is coming'}</small></span><span class="tbcar" aria-hidden="true">▾</span></button>
    ${has ? `<button class="mini${sv ? '' : ' teal'}" data-tbsave>${sv ? 'Saved ✓' : 'Save trip'}</button>` : ''}</div>`; }
function openTripMenu() { const today = isoDay(new Date()), others = TLIB.filter(x => x.id !== S.tripId).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 8), has = cities().length;
  const d = v => v ? new Date(v + 'T12:00:00Z').toLocaleDateString(LOC, { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
  $('#tbIn').innerHTML = `<div class="memhd"><h2>Your trips</h2><button class="x" data-tbx aria-label="Close">×</button></div>
    <div class="tbacts"><button class="cta" data-tbnew>+ Plan a new trip</button>
      ${has ? `<button class="prefbtn" data-tbsave><span class="pi">💾</span><span class="pt"><b>${tbSaved() ? 'Saved to your trips' : 'Save this trip'}</b><small>${cloudSess() ? 'On every device you sign in to' : 'On this device. Sign in to keep it everywhere'}</small></span></button>
      <button class="prefbtn" data-tblater><span class="pi">🔖</span><span class="pt"><b>Save for later</b><small>Keep this trip and start a fresh one</small></span></button>` : ''}</div>
    <div class="lbl">Open a saved trip</div>
    ${others.length ? others.map(x => `<div class="fmem trip"><span class="tcov" aria-hidden="true">${coverImg(x)}</span><div class="fmid"><b>${esc(x.name)}</b><small>${x.start ? d(x.start) + ' – ' + d(tlOut(x)) + ' · ' : ''}${x.nights} ${x.nights === 1 ? 'night' : 'nights'}${x.end && x.end < today ? ' · past' : ''}</small></div><div class="tact"><button class="mini teal" data-tbopen="${esc(x.id)}">Open</button></div></div>`).join('')
      : '<p class="lead">No other saved trips yet.</p>'}
    <div class="lbl">Trip file</div>
    <div class="tbfile">${has ? '<button class="mini" data-tbexp>Export this trip</button>' : ''}<button class="mini" data-tbimp>Import a trip</button><button class="mini" data-tbdemo>Load Rome demo</button></div>
    ${TLIB.length ? '<button class="linkbtn" data-tbmanage>Manage trips, photos and albums in Settings</button>' : ''}`;
  $('#tbSheet').classList.add('on'); }
function tbSave() { if (!cities().length) return; const was = tbSaved(); tlKeep(); if (!tbSaved()) return; tlSave(); if (cloudSess()) tlPush(); if (was) toast('Trip saved'); renderTripBar(); }
document.addEventListener('click', e => { const t = e.target;
  if (t.closest('[data-tbmenu]')) return openTripMenu();
  if (!t.closest('#tripBar, #tbSheet')) return;
  if (t.id === 'tbSheet' || t.closest('[data-tbx]')) return $('#tbSheet').classList.remove('on');
  if (t.closest('[data-tbsave]')) { tbSave(); if ($('#tbSheet').classList.contains('on')) openTripMenu(); return; }
  if (t.closest('[data-tbnew]')) { $('#tbSheet').classList.remove('on'); return tlNew(); }
  if (t.closest('[data-tblater]')) { tbSave(); $('#tbSheet').classList.remove('on'); if (tbSaved()) { tlNew(); toast('Saved for later. Open it any time from the trip name.'); } return; }
  const o = t.closest('[data-tbopen]'); if (o) { $('#tbSheet').classList.remove('on'); return tlOpen(o.dataset.tbopen); }
  if (t.closest('[data-tbexp]')) { $('#tbSheet').classList.remove('on'); return $('#exp').click(); }
  if (t.closest('[data-tbimp]')) { $('#tbSheet').classList.remove('on'); return $('#imp').click(); }
  if (t.closest('[data-tbdemo]')) { $('#tbSheet').classList.remove('on'); return $('#sample').click(); }
  if (t.closest('[data-tbmanage]')) { $('#tbSheet').classList.remove('on'); $('#setSheet').classList.add('on'); setTab('trips'); } });
// ---- appearance: Auto follows the device; Light and Dark stay as chosen (the dark styles are made from the stylesheet at build time) ----
const THEME_KEY = 'amova.theme', themePref = () => { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; } };
const themeMQ = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() { const t = themePref(), d = t === 'dark' || (t === 'system' && themeMQ.matches); document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light');
  $$('#themeSeg [data-theme-pick]').forEach(b => { const on = b.dataset.themePick === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
themeMQ.addEventListener?.('change', applyTheme);
document.addEventListener('click', e => { const b = e.target.closest('[data-theme-pick]'); if (!b) return; try { localStorage.setItem(THEME_KEY, b.dataset.themePick); } catch (x) {} applyTheme(); track('theme:' + b.dataset.themePick); });
applyTheme();
$('#tripsBox').addEventListener('click', e => { const o = e.target.closest('[data-topen]'); if (o) return tlOpen(o.dataset.topen);
  const mm = e.target.closest('[data-tmem]'); if (mm) return openMem(mm.dataset.tmem);
  if (e.target.closest('[data-tnew]')) return tlNew();
  const d = e.target.closest('[data-tdel]'); if (d) { if (!d.dataset.a) { d.dataset.a = 1; d.textContent = '?'; d.setAttribute('aria-label', 'Tap again to delete'); toast('Tap × again to delete this trip'); return; }
    const id = d.dataset.tdel, cal = tripCalEvents(id), n = Object.values(cal).reduce((a, v) => a + v.length, 0);
    if (!n) return tlDelete(id, false);
    // the trip put events in a calendar: ask whether to remove them too
    const box = d.closest('.fmem'), where = [...new Set(Object.keys(cal).map(k => k.startsWith('google:') ? 'Google Calendar' : 'Outlook'))].join(' and ');
    box.insertAdjacentHTML('afterend', `<div class="note" data-tcal="${esc(id)}" style="margin:6px 0 10px"><span>This trip added ${n} event${n > 1 ? 's' : ''} to ${where}. Remove them from your calendar too?</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="mini teal" data-tcy="${esc(id)}">Delete trip and events</button><button class="mini" data-tcn="${esc(id)}">Delete trip only</button><button class="mini" data-tcx>Cancel</button></div></div>`);
    d.remove(); return; }
  const y = e.target.closest('[data-tcy]'); if (y) { y.disabled = true; y.textContent = 'Removing…'; return tlDelete(y.dataset.tcy, true); }
  const nn = e.target.closest('[data-tcn]'); if (nn) return tlDelete(nn.dataset.tcn, false);
  if (e.target.closest('[data-tcx]')) return renderTrips(); });
// calendar events a trip added: { 'google:me@x.com': [eventId, …], 'microsoft:…': […] }
function tripCalEvents(id) { const src = id === S.tripId ? S.calAdded : TLIB.find(x => x.id === id)?.trip?.calAdded, out = {};
  for (const [k, v] of Object.entries(src || {})) if (Array.isArray(v) && v.length) out[k] = v; return out; }
// removes them from Google Calendar or Outlook; events already deleted by hand count as removed
async function removeCalEvents(cal, tripId) { let gone = 0, failed = 0; const miss = [];
  for (const [key, ids] of Object.entries(cal)) { const [prov, ...rest] = key.split(':'), email = rest.join(':'), l = links().find(x => x.prov === prov && x.email === email && x.calw);
    if (!l) { miss.push(email); failed += ids.length; continue; }
    let tok; try { tok = await linkToken(l, true); } catch (e) { miss.push(email); failed += ids.length; continue; }
    const H = { Authorization: 'Bearer ' + tok }, base = prov === 'google' ? 'https://www.googleapis.com/calendar/v3/calendars/primary/events' : 'https://graph.microsoft.com/v1.0/me/events';
    let all = [...ids];
    if (prov === 'google' && tripId) try { const j = await fetch(base + '?maxResults=250&privateExtendedProperty=' + encodeURIComponent('amova_trip=' + tripId), { headers: H }).then(r => r.json()); (j.items || []).forEach(ev => { if (!all.includes(ev.id)) all.push(ev.id); }); } catch (e) {}
    for (const [i, ev] of all.entries()) { if (i) await sleep(80);
      try { const r = await fetch(base + '/' + encodeURIComponent(ev), { method: 'DELETE', headers: H }); if (r.ok || r.status === 404 || r.status === 410) gone++; else failed++; } catch (e) { failed++; } } }
  return { gone, failed, miss }; }
async function tlDelete(id, withEvents) {
  if (withEvents) { const r = await removeCalEvents(tripCalEvents(id), id);
    toast(r.failed ? `🗑️ Removed ${r.gone} calendar event${r.gone === 1 ? '' : 's'}; ${r.failed} could not be removed${r.miss.length ? ` (sign in again with ${r.miss[0]})` : ''}. The trip was deleted.` : `🗑️ Trip deleted, and ${r.gone} event${r.gone === 1 ? '' : 's'} removed from your calendar`);
    if (id === S.tripId) { S.calAdded = {}; save(); } }
  TLIB = TLIB.filter(x => x.id !== id); if (S.tripId === id) S.tripId = ''; tlSave(); renderTrips(); track('trips:delete' + (withEvents ? ':cal' : '')); }
setTimeout(tlPull, 3000);
// ================= trip checklist =================
// Plan → ✅ Checklist: what this trip needs, built from where it goes, the dates, the traveller's passport country and who is coming
// (children, a baby, pets, anyone with needs): documents, entry rules, health, money, power, driving, bookings and packing.
// Country rules come with a link to the official government page; Amova's AI adds the specific entry rules on request.
const PLUGS = { italy: 'C, F and L', france: 'C and E', spain: 'C and F', portugal: 'C and F', germany: 'C and F', netherlands: 'C and F', belgium: 'C and E', austria: 'C and F', greece: 'C and F', switzerland: 'C and J', 'united kingdom': 'G', ireland: 'G', 'united states': 'A and B', canada: 'A and B', mexico: 'A and B', japan: 'A and B', turkey: 'C and F', 'türkiye': 'C and F', morocco: 'C and E', 'united arab emirates': 'C, D and G', australia: 'I', 'new zealand': 'I', iran: 'C and F', 'czech republic': 'C and E', czechia: 'C and E', denmark: 'C, E, F and K', sweden: 'C and F', norway: 'C and F', croatia: 'C and F', hungary: 'C and F', poland: 'C and E', thailand: 'A, B, C, F and O', china: 'A, C and I', india: 'C, D and M', egypt: 'C and F', brazil: 'C and N' };
const ADVICE = { canada: c => `https://travel.gc.ca/destinations/${encodeURIComponent(c.toLowerCase().replace(/ /g, '-'))}`, 'united states': c => `https://travel.state.gov/content/travel/en/international-travel/International-Travel-Country-Information-Pages/${encodeURIComponent(c.replace(/ /g, ''))}.html`, 'united kingdom': c => `https://www.gov.uk/foreign-travel-advice/${encodeURIComponent(c.toLowerCase().replace(/ /g, '-'))}`, australia: c => `https://www.smartraveller.gov.au/destinations` };
const tripCountries = () => [...new Set(cities().map(c => (c.sub || '').split(',').pop().trim()).filter(Boolean))];
const passport = () => { try { return (localStorage.getItem('amova.passport') || '').trim(); } catch (e) { return ''; } };
function checkItems() { const P = famParty(), kids = P.filter(m => KIDA.includes(m.age)), pets = P.filter(isPet), cs = tripCountries(), pass = passport(), home = pass.toLowerCase(), O = [];
  const add = (g, k, t, link, sub) => O.push({ g, k, t, link: link || '', sub: sub || '' });
  const abroad = cs.filter(c => c.toLowerCase() !== home);
  if (abroad.length || !pass) { add('Documents', 'pass6', 'Passports valid at least 6 months after you come home, for everyone' + (kids.length ? ', the children included' : ''), '', 'Many countries ask for it; renewals take weeks');
    cs.forEach(c => { const adv = ADVICE[home]; add('Documents', 'entry:' + c, `Entry rules for ${c}: visa, eTA or ETIAS`, adv ? adv(c) : '', pass ? `For ${pass} passports` : 'Add your passport country in the interview or Settings → Memory'); }); }
  if (kids.length) { add('Documents', 'kidconsent', 'If a child travels with one parent or another adult: a signed consent letter from the other parent', home === 'canada' ? 'https://travel.gc.ca/travelling/children/consent-letter' : '', 'Border officers can ask for it');
    add('Documents', 'kidbirth', "Copies of the children's birth certificates"); }
  if (kids.some(m => m.age === 'baby' || m.age === 'toddler')) { add('With little ones', 'bassinet', 'Ask the airline for a bassinet or a seat for the baby'); add('With little ones', 'stroller', 'Stroller and car seat: most airlines check them free at the gate'); add('With little ones', 'babykit', 'Diapers, wipes, formula or snacks, a change of clothes, and medicine for fever'); }
  else if (kids.length) add('With children', 'kidkit', 'Snacks, headphones, a tablet with downloaded shows, and a small first-aid kit');
  pets.forEach((m, i) => { const n = famAge(m.age)[1];
    add('Pet', 'petchip' + i, `${n}: microchip, rabies vaccination and a vet health certificate for travel`, '', abroad.length ? 'Many countries need the rabies shot weeks before you travel: check each country' : '');
    if (m.pet?.fly === 'cabin') add('Pet', 'petcabin' + i, `${n}: book its cabin place with your flight, and get a soft carrier that fits under the seat`);
    if (m.pet?.fly === 'hold') add('Pet', 'pethold' + i, `${n}: airline-approved hard crate, direct flight if you can, and check summer heat rules for pets in the hold`);
    add('Pet', 'petstay' + i, `${n}: food, bowls, leash, waste bags, and the vet's phone number`); });
  if (P.some(m => (m.needs || []).includes('stepfree'))) add('Access', 'assist', 'Ask the airline and hotel for step-free help and a wheelchair if needed, at least 48 hours ahead');
  if (P.some(m => m.age === 'senior') || P.length) add('Health', 'meds', 'Medicines in their original boxes, with the prescriptions, in your carry-on');
  add('Health', 'ins', 'Travel insurance that covers health care abroad' + (pets.length ? ', and pet care if you can' : ''));
  if (abroad.length) { add('Money', 'bank', 'Tell your bank you are travelling, and bring a card with no foreign-transaction fees');
    cs.forEach(c => { const pl = PLUGS[c.toLowerCase()]; if (pl) add('Power', 'plug:' + c, `${c}: plug types ${pl}`, '', 'Bring the right adapter'); }); }
  if (S.car || modes().includes('drive')) add('Driving', 'idp', abroad.length ? 'Driving licence, plus an International Driving Permit where the country asks for one' : 'Driving licence and the rental booking', abroad.length && home === 'canada' ? 'https://www.caa.ca/travel/international-driving-permit/' : '');
  const L = typeof bookItems === 'function' ? bookItems().filter(x => !x.done) : []; if (L.length) add('Bookings', 'book', `${L.length} things still to book`, '#book');
  add('Packing', 'offline', 'Save the map and audio guides offline before you leave (Plan → Save map offline)');
  add('Packing', 'esim', abroad.length ? 'A local SIM or eSIM, or a roaming plan' : 'Phone charger and a power bank');
  (S.checkAI || []).forEach((x, i) => add(x.g || 'Entry rules', 'ai' + i, x.t, x.link, x.sub));
  (S.checkMine || []).forEach((x, i) => add('Mine', 'mine' + i, x));
  return O; }
function openCheck() { if (!cities().length) return toast('Add a city first'); track('check:open'); renderCheck(); $('#checkSheet').classList.add('on'); }
function renderCheck() { const L = checkItems(), D = S.checked || {}, done = L.filter(x => D[x.k]).length, groups = [...new Set(L.map(x => x.g))];
  $('#checkIn').innerHTML = `<h2>✅ Trip checklist</h2><p class="lead">${esc(tripName())}: built from where you're going, your dates and who is coming. <b>${done} / ${L.length}</b> done.</p><i class="ivbar" style="display:block;margin:-4px 0 10px"><i style="width:${L.length ? done / L.length * 100 : 0}%"></i></i>
    ${groups.map(g => `<div class="lbl">${esc(g)}</div>${L.filter(x => x.g === g).map(x => `<label class="chk ${D[x.k] ? 'done' : ''}"><input type="checkbox" data-ck="${esc(x.k)}" ${D[x.k] ? 'checked' : ''}><span><b>${esc(x.t)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}${x.link ? (x.link === '#book' ? ' <a href="#" data-ckbook>Open Confirm and book</a>' : ` <a href="${esc(x.link)}" target="_blank" rel="noopener">Official page ↗</a>`) : ''}</span></label>`).join('')}`).join('')}
    ${aiOn() || aiLocked() ? `<button class="cta ghost" id="ckAI" style="margin-top:10px">${S.checkAI?.length ? 'Check entry rules again' : '✨ Check entry rules for this trip with Amova AI'}${aiOn() ? '' : ' <span class="probadge">PRO</span>'}</button>` : ''}
    <div class="budin" style="margin-top:10px"><input class="input" id="ckAdd" maxlength="120" placeholder="Add your own item" aria-label="Add your own checklist item"><button class="mini teal" id="ckAddB">Add</button></div>
    <p class="cnote">Rules change: always confirm on the official government page before you travel.</p><div style="margin-top:10px;display:flex;gap:8px"><button class="cta ghost" id="ckPrint">🖨️ Print or save as PDF</button><button class="cta" data-close>Done</button></div>`; }
// a clean printable list: tick boxes on paper, already-done items shown ticked, official links written out
function printCheck() { const L = checkItems(), D = S.checked || {}, groups = [...new Set(L.map(x => x.g))], w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print the checklist');
  const e = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  w.document.write(`<!DOCTYPE html><html lang="${LANG}" dir="${document.documentElement.dir || 'ltr'}"><head><meta charset="utf-8"><title>${e(tripName())}: ${e(t('Trip checklist'))}</title><style>body{font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#0F4C52;max-width:720px;margin:28px auto;padding:0 20px}h1{font-size:22px;margin:0 0 2px}p.s{color:#5B7176;margin:0 0 16px}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#0F7A74;margin:18px 0 6px;border-bottom:1px solid #e3e7f0;padding-bottom:3px}.i{display:flex;gap:10px;padding:5px 0;break-inside:avoid}.b{width:15px;height:15px;border:1.6px solid #0F4C52;border-radius:3px;flex:none;margin-top:2px;text-align:center;font-size:12px;line-height:14px}.done{color:#7B8C90}small{display:block;color:#5B7176;font-size:12px}a{color:#0F7A74;word-break:break-all}.f{margin-top:22px;color:#7B8C90;font-size:11.5px}@media print{body{margin:0 auto}}</style></head><body>
    <h1>✅ ${e(tripName())}</h1><p class="s">${e(t('Trip checklist'))} · ${L.filter(x => D[x.k]).length} / ${L.length}</p>
    ${groups.map(g => `<h2>${e(t(g))}</h2>${L.filter(x => x.g === g).map(x => `<div class="i ${D[x.k] ? 'done' : ''}"><span class="b">${D[x.k] ? '✓' : ''}</span><div>${e(x.t)}${x.sub ? `<small>${e(x.sub)}</small>` : ''}${x.link && x.link !== '#book' ? `<small><a href="${e(x.link)}">${e(x.link)}</a></small>` : ''}</div></div>`).join('')}`).join('')}
    <p class="f">amovatravel.com · ${e(t('Rules change: always confirm on the official government page before you travel.'))}</p><script>onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`); w.document.close(); track('check:print'); }
const CHECK_SYS = `You write Amova's trip checklist. Given a trip (countries, dates, travellers by age group, pets, passport country), reply ONLY with JSON {"items":[{"g":"Entry rules|Health|Documents|Pet|Money|Local rules","t":"one specific, checkable item, max 20 words","sub":"why or when, max 15 words","link":"official government URL or empty"}]} with at most 12 items: visas or electronic travel authorisations (ETIAS, eTA, ESTA), passport validity, rules for children and pets entering, required vaccinations, customs limits, local driving permits. Only well-established rules; when unsure, say "check the official site". Never invent URLs: only official government domains you are sure of, otherwise empty.`;
$('#checkIn').addEventListener('change', e => { const k = e.target.dataset.ck; if (!k) return; S.checked = S.checked || {}; if (e.target.checked) S.checked[k] = Date.now(); else delete S.checked[k]; save(); renderCheck(); const L = checkItems(); if (e.target.checked && L.length && L.every(x => S.checked[x.k])) toast('🎉 Everything on the list is done. Have a wonderful trip!'); });
$('#checkIn').addEventListener('click', async e => { if (e.target.closest('#ckPrint')) { printCheck(); return; } if (e.target.closest('[data-ckbook]')) { e.preventDefault(); $('#checkSheet').classList.remove('on'); openBook(); return; }
  if (e.target.closest('#ckAddB')) { const v = $('#ckAdd').value.trim(); if (v) { (S.checkMine ||= []).push(v.slice(0, 120)); save(); renderCheck(); } return; }
  const b = e.target.closest('#ckAI'); if (!b) return; if (!aiOn()) { openPaywall('checkai'); return; } b.disabled = true; b.textContent = 'Checking the rules…';
  try { const raw = await aiCall([{ role: 'user', content: JSON.stringify({ countries: tripCountries(), cities: cities().map(c => c.name), start: S.settings.startDate, nights: cities().reduce((n, c) => n + nightsOf(c), 0), passport: passport() || 'unknown', travellers: famForAI() || [{ age: 'adult' }] }) }], CHECK_SYS);
    const j = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] || '{}'); S.checkAI = (j.items || []).slice(0, 12).map(x => ({ g: String(x.g || 'Entry rules').slice(0, 30), t: String(x.t || '').slice(0, 160), sub: String(x.sub || '').slice(0, 120), link: /^https:\/\/[\w.-]+\.(gov|gc\.ca|gov\.uk|europa\.eu|gouv\.fr|gob\.es|admin\.ch|govt\.nz|gov\.au)(\/|$)/.test(x.link || '') ? x.link : '' })).filter(x => x.t);
    save(); track('check:ai'); } catch (x) { toast(String(x.message || 'Could not check the rules right now')); }
  renderCheck(); });
$('#checkIn').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ckAdd') $('#ckAddB').click(); });
// ================= saved cards (Settings → Payment) =================
// the light under a button follows the pointer (hover only; no work on touch)
if (matchMedia('(hover:hover)').matches) document.addEventListener('pointermove', e => { const b = e.target.closest?.('.cta,.pill,.mini,.prefbtn,.tbtn,.sbtn,.voicebtn,.tier,.opt,.daytab,.carask'); if (!b) return;
  const r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
function tripCosts() {
  const cur = myCurrency(), cv = v => fxTo(v, 'USD', cur), cs = cities(), ppl = pplCount(), rooms = Math.ceil(ppl / 2);
  const sty = bStyle(), lines = [], OV = S.costOver || {}, add = (cat, label, amount, kind, day, key) => { const k = key || cat + '|' + label, own = OV[k];
    if (own != null && own !== '') lines.push({ k, cat, label, amount: Math.round(+own), kind: 'yours', est: Math.round(amount), day });
    else if (amount > 0) lines.push({ k, cat, label, amount: Math.round(amount), kind, day }); };
  const ds = tripDates(), nDays = Math.max(1, ds.length || cs.reduce((n, c) => n + nightsOf(c), 0)), md = modes();
  let di = 0;
  cs.forEach((c, i) => {
    const n = nightsOf(c), h = hotelOf(c.id), H = S.hotelBy?.[c.id]?.list || [], r = h && H.find(x => x.rate && !x.rate.none && sameName(x.name, h.name))?.rate;
    if (r) add('Stay', `${h.name}, ${n} night${n > 1 ? 's' : ''}`, fxTo(r.total, r.cur || cur, cur), 'live', di);
    else add('Stay', `${h ? h.name : 'Hotel in ' + c.name}, ${n} night${n > 1 ? 's' : ''}${rooms > 1 ? ', ' + rooms + ' rooms' : ''}`, cv(sty.night * n * rooms), 'estimate', di);
    const L = i ? S.legs?.[c.id] : null, prev = cs[i - 1];
    if (L && prev) { const km = Core.hav(prev, c) / 1000, m = L.mode || 'train', f = COST_USD.leg[m] || COST_USD.leg.train;
      add('Travel between cities', `${(MODES[m]?.n || m)} ${prev.name} to ${c.name}`, cv(m === 'car' ? f(km) : f(km) * ppl), L.booked ? 'booked' : 'estimate', di); }
    di += n;
  });
  if (S.car && (S.car.d1 || S.car.booked)) { const d = S.car.d1 && S.car.d2 ? Math.max(1, Math.round((new Date(S.car.d2) - new Date(S.car.d1)) / 864e5)) : nDays;
    add('Car', `Rental car, ${d} day${d > 1 ? 's' : ''}`, cv(COST_USD.carDay * d), S.car.booked ? 'booked' : 'estimate'); }
  const taxi = md.some(m => m === 'taxi' || m === 'uber'), transit = md.some(m => m === 'metro' || m === 'bus');
  const local = taxi ? COST_USD.taxi : transit ? COST_USD.transit * ppl : 0;
  for (let d = 0; d < nDays; d++) {
    add('Getting around', `Day ${d + 1}: ${taxi ? 'taxis and rides' : 'metro and bus'}`, cv(local), 'estimate', d);
    add('Food', `Day ${d + 1}: meals for ${ppl}`, cv(sty.food * ppl), 'estimate', d);
    // AT-28: one line per sight, so each can be checked and corrected
    const ps = (S.plans && PL()?.days?.[d] ? dayPlaces(d) : []).filter(p => p && p.type !== 'base' && p.type !== 'break' && !isMeal(p.type) && !isMeal(p.meal));
    ps.forEach(p => { const tk = !!bookInfo(p); add('Tickets', `Day ${d + 1}: ${p.name}${tk ? '' : ' (often free)'}${ppl > 1 ? ', ' + ppl + ' people' : ''}`, cv((tk ? COST_USD.ticket : COST_USD.sight) * ppl), p.booked ? 'booked' : 'estimate', d, 'Tickets|' + (p.id || p.name) + '|' + d); });
  }
  (S.costCustom || []).forEach(x => { if (+x.amount > 0) lines.push({ k: 'own|' + x.id, cat: x.cat || 'Other', label: x.label || 'Other cost', amount: Math.round(+x.amount), kind: 'yours', day: x.day != null && x.day !== '' ? +x.day : undefined, own: x.id }); });
  const by = {}; lines.forEach(l => by[l.cat] = (by[l.cat] || 0) + l.amount);
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const save = [];
  if (taxi) save.push({ t: 'Use the metro and buses instead of taxis', s: Math.round(cv((COST_USD.taxi - COST_USD.transit * ppl) * nDays)), how: 'In “Getting around”, turn off Taxi and Uber' });
  cs.forEach((c, i) => { const L = i ? S.legs?.[c.id] : null; if (!L || L.booked || L.mode !== 'flight') return; const km = Core.hav(cs[i - 1], c) / 1000;
    if (km < 600) save.push({ t: `Take the train from ${cs[i - 1].name} to ${c.name}`, s: Math.round(cv((COST_USD.leg.flight(km) - COST_USD.leg.train(km)) * ppl)), how: 'Where: change this leg to Train. Under 600 km the train is usually as fast door to door' }); });
  cs.forEach(c => { const h = hotelOf(c.id), H = (S.hotelBy?.[c.id]?.list || []).filter(x => x.rate && !x.rate.none); const mine = h && H.find(x => sameName(x.name, h.name)); if (!mine) return;
    const alt = H.filter(x => x !== mine && (x.stars || 0) >= (mine.stars || 0) && Core.hav(x, mine) < 1500).sort((a, b) => a.rate.total - b.rate.total)[0];
    if (alt && alt.rate.total < mine.rate.total) save.push({ t: `Stay at ${alt.name} in ${c.name}`, s: Math.round(fxTo(mine.rate.total - alt.rate.total, mine.rate.cur || cur, cur)), how: `Same stars or better, ${Math.round(Core.hav(alt, mine))} m away. Stay → pick it` }); });
  if (S.car && !S.car.booked && cs.length === 1 && transit) save.push({ t: 'Skip the rental car', s: Math.round(cv(COST_USD.carDay * nDays)), how: 'One city with public transport. Where → Rental car → No car' });
  save.sort((a, b) => b.s - a.s);
  const perDay = [...Array(nDays)].map((_, d) => lines.filter(l => l.day === d).reduce((s, l) => s + l.amount, 0));
  return { cur, ppl, total, by, lines, perDay, save: save.filter(x => x.s > 0), live: lines.some(l => l.kind !== 'estimate') };
}
function costCsv(T) { const q = v => `"${String(v).replace(/"/g, '""')}"`;
  return [['Category', 'Item', 'Day', 'Amount', 'Currency', 'Source'], ...T.lines.map(l => [l.cat, l.label, l.day != null ? l.day + 1 : '', l.amount, T.cur, l.kind])].map(r => r.map(q).join(',')).join('\n'); }
function openCosts() {
  if (!cities().length) return toast('Add a city first');
  const T = tripCosts(), pro = isPro(), ds = tripDates(), m = v => money(v, T.cur), tag = k => `<span class="ctag ${k}">${k}</span>`;
  track('costs:open');
  let h = `<h2>Trip costs</h2><p style="color:var(--soft);margin-top:-4px">${esc(tripName())} · ${T.ppl} traveller${T.ppl > 1 ? 's' : ''} · in ${esc(T.cur)}</p>
    ${budEditor(T)}<div class="ctot"><span>Estimated total</span><b>${m(T.total)}</b><small>about ${m(T.total / Math.max(1, T.perDay.length))} a day${T.ppl > 1 ? ', ' + m(T.total / T.ppl) + ' per person' : ''}</small></div>
    <div class="cdays">${T.perDay.map((v, d) => `<div><span>${ds[d] ? new Date(ds[d] + 'T12:00:00Z').toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' }) : 'Day ' + (d + 1)}</span><b>${m(v)}</b></div>`).join('')}</div>`;
  if (pro) {
    const mx = Math.max(...Object.values(T.by));
    h += `<div class="lbl">Where the money goes</div><div class="cbars">${Object.entries(T.by).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="cbar"><span>${esc(c)}</span><i style="width:${Math.max(3, v / mx * 100)}%"></i><b>${m(v)}</b></div>`).join('')}</div>`;
    h += `<div class="lbl">Ways to save</div>` + (T.save.length ? T.save.map(x => `<div class="csave"><b>${esc(x.t)}</b><span>saves about ${m(x.s)}</span><small>${esc(x.how)}</small></div>`).join('')
      + `<p class="cnote">Up to <b>${m(T.save.reduce((s, x) => s + x.s, 0))}</b> less if you take them all.</p>` : '<p class="cnote">Nothing obvious to cut: this plan is already lean.</p>');
    const cats = [...new Set(T.lines.map(l => l.cat))];
    h += `<div class="lbl">Line by line</div><p class="cnote" style="margin-top:-2px">Tap an amount to put in what you actually pay; Amova keeps your figure. Add anything that's missing (visas, insurance, gifts).</p>
      <div class="clines">${cats.map(c => { const L = T.lines.filter(l => l.cat === c); return `<details${cats.length < 4 ? ' open' : ''}><summary><span>${esc(c)}</span><b>${m(L.reduce((x, l) => x + l.amount, 0))}</b></summary>${L.map(l => `<div><span>${esc(l.label)}${l.kind === 'yours' && l.est ? ` <small style="color:var(--soft)">(estimate ${m(l.est)})</small>` : ''}</span>${tag(l.kind)}<button class="camt" data-camt="${esc(l.k)}" aria-label="Change the amount for ${esc(l.label)}">${m(l.amount)}</button>${l.kind === 'yours' ? `<button class="mini" data-crst="${esc(l.k)}" aria-label="${l.own ? 'Remove' : 'Back to the estimate for'} ${esc(l.label)}">${l.own ? '×' : '↺'}</button>` : '<i></i>'}</div>`).join('')}</details>`; }).join('')}</div>
      <div class="cadd" id="cAdd"><button class="mini teal" id="cAddBtn">+ Add your own cost</button></div>
      <div style="display:flex;gap:8px;margin-top:12px"><button class="cta ghost" id="costCsv">Download CSV</button><button class="cta ghost" id="costPrint">Print</button></div>`;
  } else h += `<p class="cnote" style="margin-top:10px"><span>What's in the estimate:</span> ${esc(Object.keys(T.by).map(c => t(c).toLowerCase()).join(LI === 3 ? '، ' : ', '))} · ${T.ppl} 👤 · ${bStyle().e} ${esc(t(bStyle().n))}</p>`   // AT-28: what the number is made of; the amounts per item stay Pro
    + `<div class="note" style="margin-top:12px;font-size:13.5px"><b>Amova Pro</b> shows where the money goes, ranked ways to save with what each one saves, and a cost report to print or export.</div><button class="cta teal" id="costPro" style="width:100%;margin-top:8px">See the breakdown with Pro</button>`;
  h += `<p class="cnote">${T.live ? 'Live hotel rates where you picked a hotel; the rest are' : 'All figures are'} estimates from typical prices, to help you plan, not quotes.</p><div style="margin-top:10px"><button class="cta" data-close>Done</button></div>`;
  $('#costIn').innerHTML = h; $('#costSheet').classList.add('on');
  const bs = $('#budSave'), ba = $('#budAmt'); if (bs) { const keep = () => { S.settings.budget = Math.max(0, Math.round(+String(ba.value).replace(/[^\d.]/g, '') || 0)); save(); track('budget:set'); openCosts(); renderBud(); }; bs.onclick = keep; ba.onkeydown = e => { if (e.key === 'Enter') keep(); }; }
  $$('#costIn [data-bstyle]').forEach(b => b.onclick = () => { S.settings.style = b.dataset.bstyle; memLearn('style', b.dataset.bstyle); save(); openCosts(); renderBud(); });
  const bf = $('#budFit'); if (bf) bf.onclick = async () => { if (!needPro('budfit')) return; const d = fitBudget(); S.planHash = null; toast(d.length ? '💰 ' + d.join(' · ') : 'Nothing more Amova can change by itself — try fewer nights or a cheaper hotel'); openCosts(); renderBud(); if (S.step === 'plan') renderPlan(false); };
  const b = $('#costPro'); if (b) b.onclick = () => { $('#costSheet').classList.remove('on'); needPro('costs'); };
  const sv = () => { save(); openCosts(); renderBud(); };
  $$('#costIn [data-camt]').forEach(b => b.onclick = () => { const l = T.lines.find(x => x.k === b.dataset.camt); if (!l) return;
    b.outerHTML = `<input class="input camtin" inputmode="decimal" value="${l.amount}" aria-label="Amount for ${esc(l.label)} in ${esc(T.cur)}">`; const i = $('#costIn .camtin'); i.focus(); i.select();
    const keep = () => { const v = Math.max(0, Math.round(+String(i.value).replace(/[^\d.]/g, '') || 0)); if (l.own) { const x = (S.costCustom || []).find(y => y.id === l.own); if (x) x.amount = v; } else { S.costOver = { ...(S.costOver || {}), [l.k]: v }; } track('costs:edit'); sv(); };
    i.onkeydown = e => { if (e.key === 'Enter') keep(); if (e.key === 'Escape') openCosts(); }; i.onblur = keep; });
  $$('#costIn [data-crst]').forEach(b => b.onclick = () => { const k = b.dataset.crst; if (k.startsWith('own|')) S.costCustom = (S.costCustom || []).filter(x => 'own|' + x.id !== k); else if (S.costOver) delete S.costOver[k]; sv(); });
  const ca = $('#cAddBtn'); if (ca) ca.onclick = () => { $('#cAdd').innerHTML = `<div class="cform"><input class="input" id="cLab" placeholder="What (e.g. travel insurance)"><input class="input" id="cVal" inputmode="decimal" placeholder="${esc(T.cur)}"><select class="input" id="cCat">${['Other', 'Stay', 'Travel between cities', 'Getting around', 'Food', 'Tickets', 'Car', 'Shopping'].map(c => `<option>${c}</option>`).join('')}</select><button class="mini teal" id="cOk">Add</button></div>`;
    $('#cLab').focus(); $('#cOk').onclick = () => { const v = Math.round(+String($('#cVal').value).replace(/[^\d.]/g, '') || 0), lab = $('#cLab').value.trim().slice(0, 80); if (!lab || !v) return toast('Add what it is and the amount');
      S.costCustom = [...(S.costCustom || []), { id: uid(), label: lab, amount: v, cat: $('#cCat').value }]; track('costs:add'); sv(); }; };
  const c = $('#costCsv'); if (c) c.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([costCsv(T)], { type: 'text/csv' })); a.download = 'amova-trip-costs.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const p = $('#costPrint'); if (p) p.onclick = () => { const w = open('', '_blank'); if (!w) return toast('Allow pop-ups to print'); w.document.write(`<!doctype html><meta charset="utf-8"><title>Trip costs · ${esc(tripName())}</title><style>body{font:14px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#0e1525;margin:32px}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{padding:6px 8px;border-bottom:1px solid #e4e7ec;text-align:left}td.n,th.n{text-align:right}tfoot td{font-weight:700}</style><h1>Trip costs · ${esc(tripName())}</h1><div>${T.ppl} traveller${T.ppl > 1 ? 's' : ''} · ${esc(T.cur)} · Amova Travel</div><table><thead><tr><th>Category</th><th>Item</th><th>Source</th><th class="n">Amount</th></tr></thead><tbody>${T.lines.map(l => `<tr><td>${esc(l.cat)}</td><td>${esc(l.label)}</td><td>${l.kind}</td><td class="n">${m(l.amount)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total</td><td class="n">${m(T.total)}</td></tr></tfoot></table><p style="color:#5B7176;font-size:12px">Estimates from typical prices, not quotes.</p>`); w.document.close(); w.print(); };
}
function openShare() {
  S.share ||= { people: [], me: '' }; const sh = S.share;
  $('#shareIn').innerHTML = `<h2>Share trip</h2><p style="color:var(--soft);margin-top:-4px">Invite people to <b>${esc(tripName())}</b> and choose what they can do.</p>
    <div class="frm"><label class="full">Your name<input id="shMe" value="${esc(sh.me)}" placeholder="So they know who it's from"></label></div>
    <div class="shadd"><input class="input" id="shWho" placeholder="Name or email"><select id="shRole">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="mini teal" id="shAdd">Add</button></div>
    <div id="shList"></div>
    <div class="note" style="margin-top:12px;font-size:13px"><b>Can view</b> — sees the plan, the map and the route, can't change it. <b>Copy link</b> — they get their own copy to change.<br>To edit one shared trip together, start a live trip below.</div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="cta ghost" id="shView">Copy view link</button><button class="cta ghost" id="shEdit">Copy link (they get their own copy)</button></div>
    ${liveBlock()}
    <div style="margin-top:10px"><button class="cta" data-close>Done</button></div>`;
  wireLive();
  const list = () => { $('#shList').innerHTML = sh.people.map((p, i) => `<div class="shrow"><span class="av">${esc((p.who[0] || '?').toUpperCase())}</span><div><b>${esc(p.who)}</b><small>${p.sent ? 'Invite sent' : 'Not sent yet'}</small></div>
      <select data-shr="${i}">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${p.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="mini" data-shs="${i}">Send</button><button class="mini" data-shx="${i}" aria-label="Remove">✕</button></div>`).join('')
      || '<p style="color:var(--soft);font-size:13px;margin:10px 2px">No one added yet.</p>';
    $$('[data-shr]').forEach(x => x.onchange = () => { sh.people[+x.dataset.shr].role = x.value; sh.people[+x.dataset.shr].sent = false; save(); list(); });
    $$('[data-shx]').forEach(x => x.onclick = () => { sh.people.splice(+x.dataset.shx, 1); save(); list(); });
    $$('[data-shs]').forEach(x => x.onclick = () => sendInvite(sh.people[+x.dataset.shs]).then(list)); };
  $('#shMe').onchange = () => { sh.me = $('#shMe').value.trim(); save(); };
  $('#shAdd').onclick = () => { const w = $('#shWho').value.trim(); if (!w) return toast('Type a name or email'); sh.people.push({ who: w, role: $('#shRole').value, sent: false }); $('#shWho').value = ''; save(); list(); };
  $('#shView').onclick = () => copyLink('view'); $('#shEdit').onclick = () => copyLink('edit');
  list(); $('#shareSheet').classList.add('on');
}
async function shareLink(role) { saveNow(); track('share'); const code = await packTrip(role, S.share?.me); return location.origin + location.pathname + '#trip=' + code; }
async function copyLink(role) { const url = await shareLink(role); try { await navigator.clipboard.writeText(url); toast((role === 'edit' ? 'Edit' : 'View') + ' link copied'); } catch (e) { prompt('Copy this link', url); } }
async function sendInvite(p) {
  const url = await shareLink(p.role), from = S.share?.me || 'A friend', subj = `${from} shared a trip with you: ${tripName()}`,
    text = `${from} shared "${tripName()}" on Amova (${ROLES[p.role].toLowerCase()}).\n\nOpen it here:\n${url}`;
  if (/@/.test(p.who)) location.href = `mailto:${encodeURIComponent(p.who)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(text)}`;
  else if (navigator.share) { try { await navigator.share({ title: subj, text: `${from} shared "${tripName()}" on Amova (${ROLES[p.role].toLowerCase()}).`, url }); } catch (e) { return; } }
  else { await navigator.clipboard?.writeText(url).catch(() => {}); toast('Link copied — send it to ' + p.who); }
  p.sent = true; save();
}
// Anything that arrives from outside (a share link, an imported file, the server) is cleaned before it is used:
// ids must be plain tokens, links must be http(s), and nothing may carry an account, tokens or keys.
function cleanTrip(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) throw new Error('bad trip');
  const ID = /^[\w:.-]{1,64}$/, IDK = /^(id|city|cur|base|pid)$/, URLK = /^(web|img|url|gurl|picture|photo|thumb|link|href|book)$/i; let n = 0;
  const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 14 || ++n > 200000) return;
    for (const k of Object.keys(o)) { const v = o[k];
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') { delete o[k]; continue; }
      if (!Array.isArray(o) && /[<>"'`]/.test(k)) { delete o[k]; continue; }
      if (typeof v === 'string') { if (IDK.test(k) && /[<>"`\\(){}]/.test(v)) o[k] = 'x' + hashStr(v); else if (URLK.test(k) && v && !/^https?:\/\//i.test(v)) o[k] = /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v) ? v : ''; else if (v.length > 40000) o[k] = v.slice(0, 40000); }
      else if (v && typeof v === 'object') walk(v, d + 1); } };
  walk(t, 0);
  for (const k of ['links', 'mail', 'account', 'ai', 'welcomed', 'locAsked', 'syncedAt', 'syncHash']) delete t[k];
  t.v = 2; t.cities = (Array.isArray(t.cities) ? t.cities : []).filter(c => c && ID.test(c.id) && isFinite(c.lat) && isFinite(c.lng)).map(c => ({ ...c, lat: +c.lat, lng: +c.lng, name: String(c.name || 'City').slice(0, 120) }));
  t.places = (Array.isArray(t.places) ? t.places : []).filter(p => p && ID.test(p.id) && isFinite(p.lat) && isFinite(p.lng)).map(p => ({ ...p, lat: +p.lat, lng: +p.lng, name: String(p.name || 'Place').slice(0, 200), city: t.cities.some(c => c.id === p.city) ? p.city : t.cities[0]?.id }));
  if (t.settings && typeof t.settings === 'object') t.settings.gkey = ''; else t.settings = {};
  if (!t.cities.some(c => c.id === t.cur)) t.cur = t.cities[0]?.id || null;
  return t;
}

// ================= live shared trips =================
// One copy of the trip on the Amova server that everyone with the link sees. Edit links can change it; changes reach the others within about a minute.
const LIVE_SKIP = ['links', 'mail', 'ai', 'account', 'welcomed', 'locAsked', 'syncedAt', 'syncHash', 'updatedAt', 'step', 'live', 'share', 'track', 'calAdded', 'offline', 'plans', 'planHash', 'matrix', 'suggBy', 'hotelBy', 'sugg', 'active'];
function liveBody() { const t = JSON.parse(JSON.stringify(S)); for (const k of LIVE_SKIP) delete t[k]; if (t.settings) t.settings.gkey = ''; (t.places || []).forEach(p => delete p.img); return t; }
let liveT = null, liveBusy = false, liveApplying = false;
const liveHash = () => hashStr(JSON.stringify(liveBody()));
function livePush() { if (!S.live?.key || liveApplying) return; if (liveHash() === S.live.h) return; clearTimeout(liveT); liveT = setTimeout(liveSend, 2500); }
function liveApply(trip, rev) { liveApplying = true; const keep = {}; for (const k of LIVE_SKIP) keep[k] = S[k];
  const t = cleanTrip(trip); S = { ...blank(), ...t, ...keep, settings: { ...DEF, ...t.settings, gkey: S.settings?.gkey || '' } }; S.live = { ...S.live, rev }; S.live.h = liveHash(); S.planHash = null;
  try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {} liveApplying = false; if (typeof go === 'function') go(S.step || 'plan'); }
async function liveSend() {
  if (!S.live?.key || liveBusy) return; liveBusy = true; const body = liveBody(), h = hashStr(JSON.stringify(body));
  try { const r = await fetchT(`${API}/live/${S.live.id}`, 15000, { method: 'PUT', headers: { 'Content-Type': 'text/plain', 'X-Live-Key': S.live.key }, body: JSON.stringify({ trip: body, base: S.live.rev }) }); const j = await r.json().catch(() => ({}));
    if (r.ok) { S.live.rev = j.rev; S.live.h = h; localStorage.setItem(TKEY(), JSON.stringify(S)); }
    else if (r.status === 409 && j.trip) {   // someone else saved first: take theirs and add back the places only this phone added
      const mine = body.places.filter(p => !j.trip.places.some(q => q.id === p.id) && !(S.live.ids || []).includes(p.id)); j.trip.places.push(...mine); liveApply(j.trip, j.rev); S.live.ids = j.trip.places.map(p => p.id); liveBusy = false; if (mine.length) return liveSend(); toast('A companion changed the trip — showing their version'); }
    else if (r.status === 404) { toast('This live trip was stopped by its owner'); S.live = null; saveNow(); }
  } catch (e) {} liveBusy = false; }
async function livePoll() {
  if (!S.live?.id || document.visibilityState !== 'visible' || liveBusy || liveT && S.live.key && liveHash() !== S.live.h) return;
  try { const r = await fetchT(`${API}/live/${S.live.id}?since=${S.live.rev || 0}`, 10000); if (r.status === 404) { toast('This live trip was stopped by its owner'); S.live = null; saveNow(); return; }
    const j = await r.json(); if (j.trip && j.rev > (S.live.rev || 0)) { liveApply(j.trip, j.rev); S.live.ids = j.trip.places.map(p => p.id); toast('Trip updated by a companion'); } } catch (e) {} }
setInterval(livePoll, 15000); addEventListener('visibilitychange', livePoll);
async function liveStart() {
  if (!needPro('live')) return;
  try { const body = liveBody(); const r = await fetchT(`${API}/live`, 15000, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ trip: body }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error);
    S.live = { id: j.id, key: j.owner, edit: j.edit, role: 'owner', rev: j.rev, h: hashStr(JSON.stringify(body)), ids: body.places.map(p => p.id) }; saveNow(); track('live:start'); openShare(); toast('Live trip started'); }
  catch (e) { toast('Could not start a live trip — check your connection'); } }
async function liveStop() { if (!S.live) return; if (S.live.role === 'owner' && !confirm('Stop sharing this live trip? People with the link will keep their last copy.')) return;
  if (S.live.role === 'owner') await fetchT(`${API}/live/${S.live.id}`, 10000, { method: 'DELETE', headers: { 'X-Live-Key': S.live.key } }).catch(() => {});
  const was = S.live.role; S.live = null; viewOnly = false; document.body.classList.remove('ro'); saveNow(); openShare(); toast(was === 'owner' ? 'Live sharing stopped' : 'Left the live trip'); }
const liveUrl = edit => location.origin + location.pathname + '#live=' + S.live.id + (edit && S.live.edit ? '.' + S.live.edit : '');
async function openLive() {
  const m = location.hash.match(/live=([A-Za-z0-9_-]{8,40})(?:\.([A-Za-z0-9_-]{8,60}))?/); if (!m) return; history.replaceState(null, '', location.pathname + location.search);
  try { const r = await fetchT(`${API}/live/${m[1]}`, 15000); if (!r.ok) throw 0; const j = await r.json();
    if (S.cities.length && S.places.length && S.live?.id !== m[1]) try { localStorage.setItem('roam_v2_backup', JSON.stringify(S)); } catch (e) {}
    S.live = { id: m[1], key: m[2] || '', role: m[2] ? 'edit' : 'view', rev: 0 }; viewOnly = !m[2]; document.body.classList.toggle('ro', viewOnly);
    liveApply(j.trip, j.rev); S.live.ids = j.trip.places.map(p => p.id); viewOnly || localStorage.setItem(TKEY(), JSON.stringify(S)); go('plan'); toast(m[2] ? 'Live trip — your changes are shared' : 'Live trip — view only'); track('live:join'); }
  catch (e) { toast('That live trip is not available any more'); } }
function liveBlock() { if (!S.live) return `<div class="note" style="margin-top:14px;font-size:13px"><b>Live trip</b> — everyone with the link sees one shared trip, and changes reach the others within about a minute.<div style="margin-top:8px"><button class="cta ghost" id="liveGo">Start live trip</button></div></div>`;
  return `<div class="note" style="margin-top:14px;font-size:13px"><b>Live trip is on</b> — ${S.live.role === 'owner' ? 'you started it' : S.live.role === 'edit' ? 'you can edit' : 'view only'}. Changes sync within about a minute.
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${S.live.role === 'owner' ? '<button class="mini" id="liveView">Copy view link</button><button class="mini" id="liveEdit">Copy edit link</button>' : ''}<button class="mini" id="liveStop">${S.live.role === 'owner' ? 'Stop sharing' : 'Leave'}</button></div></div>`; }
function wireLive() { const cp = async u => { try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch (e) { prompt('Copy this link', u); } };
  $('#liveGo') && ($('#liveGo').onclick = liveStart); $('#liveStop') && ($('#liveStop').onclick = liveStop); $('#liveView') && ($('#liveView').onclick = () => cp(liveUrl(false))); $('#liveEdit') && ($('#liveEdit').onclick = () => cp(liveUrl(true))); }
// opening a shared link
let viewOnly = false;
async function openShared(code) {
  const m = code ? [0, code] : location.hash.match(/trip=([^&]+)/); if (!m) return;
  let pkg; try { pkg = await unpackTrip(m[1]); pkg.trip = cleanTrip(pkg.trip); if (!pkg.trip.cities.length) throw 0; pkg.role = pkg.role === 'edit' ? 'edit' : 'view'; pkg.from = String(pkg.from || '').slice(0, 60); } catch (e) { history.replaceState(null, '', location.pathname + location.search); toast('That share link is damaged'); return; }
  history.replaceState(null, '', location.pathname + location.search);
  const guide = /\/guides\//.test(document.referrer || '') || pkg.from === 'Amova guide'; if (guide) { pkg.from = 'From Amova guide'; pkg.role = 'view'; }   // AT-14: a guide opens as a preview and uses no trip slot until it's yours
  const name = pkg.trip.cities.map(c => c.name).join(' → '), mine = S.cities.length && S.places.length;
  if (pkg.role === 'edit' && mine && !confirm(`${pkg.from || 'Someone'} shared "${name}" with you. Open it? Your current trip is kept as a backup.`)) return;
  if (mine) try { localStorage.setItem('roam_v2_backup', JSON.stringify(S)); } catch (e) {}
  S = { ...blank(), ...pkg.trip, settings: { ...DEF, ...pkg.trip.settings, gkey: S.settings?.gkey || '' }, ai: S.ai, links: S.links, account: S.account, welcomed: S.welcomed, locAsked: S.locAsked, syncedAt: S.syncedAt, syncHash: S.syncHash, step: 'plan' };
  viewOnly = pkg.role === 'view'; document.body.classList.toggle('ro', viewOnly);
  if (!viewOnly) saveNow();
  const bar = document.createElement('div'); bar.className = 'robar'; bar.innerHTML = viewOnly
    ? guide ? `<span>📖 ${esc(pkg.from)} · preview</span><label style="display:flex;align-items:center;gap:6px;font-size:13px">First day <input type="date" id="roDate" value="${esc(DEF.startDate)}" style="font:inherit;border-radius:8px;border:1px solid rgba(0,0,0,.15);padding:2px 6px"></label><button class="mini" id="roCopy">Use this plan</button>`
      : `<span>👀 ${esc(pkg.from || 'Shared')} · view only</span><button class="mini" id="roCopy">Make my own copy</button>`
    : `<span>✏️ ${esc(pkg.from || 'Shared')}'s trip · you can edit</span><button class="mini" id="roX">OK</button>`;
  document.body.appendChild(bar);
  $('#roCopy') && ($('#roCopy').onclick = () => { if (guide && tlFull() && !tlSameAs()) { openPaywall('trips'); return; } const d = $('#roDate')?.value; if (d) { S.settings.startDate = d; S.plans = null; S.planHash = null; }
    viewOnly = false; document.body.classList.remove('ro'); saveNow(); bar.remove(); toast('Saved as your trip'); if (d) go('plan'); });
  $('#roX') && ($('#roX').onclick = () => bar.remove());
  go('plan');
}

// ================= ACCOUNTS & MAILBOXES =================
// Sign in with Google, Microsoft or Apple. Bookings come from calendar events only; Amova never reads mailboxes (Hamid, 13 Dec 2026).
const AUTH_CFG = {
  google: '233536196878-843has094vmppelok2i589uvv33ub158.apps.googleusercontent.com',
  microsoft: '34a6eda6-18b0-4109-8f99-d64b5dc01647',   // Entra app "Amova" (single-page app)
  googleIOS: '233536196878-vlslvl02cq3n8ir3t198h6nm5bv3nmfv.apps.googleusercontent.com',   // iOS app client (registered for com.amova.safar; custom-scheme sign-in still works with the new app ID)
  bundle: 'com.amova.travel',
  msRedirect: 'msauth.com.amova.travel://auth',   // Microsoft sign-in callback registered in Entra (iOS/macOS platform, bundle com.amova.travel)
  apple: '',                // Sign in with Apple Services ID — needs the Apple Developer account
  redirect: location.origin + location.pathname.replace(/[^/]*$/, '') + 'auth.html' };
// Email reading removed: Google and Microsoft are asked for profile + calendar only. Confirmation files can still be dropped in by hand.
const G_SCOPES = 'openid email profile https://www.googleapis.com/auth/calendar.events', M_SCOPES = 'openid profile email offline_access User.Read Calendars.ReadWrite';
const msHasMail = () => false;   // mailboxes are never read
const ICON = { google: `<svg viewBox="0 0 48 48" width="18" height="18"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`, microsoft: `<svg viewBox="0 0 23 23" width="16" height="16"><path fill="#f35325" d="M1 1h10v10H1z"/><path fill="#81bc06" d="M12 1h10v10H12z"/><path fill="#05a6f0" d="M1 12h10v10H1z"/><path fill="#ffba08" d="M12 12h10v10H12z"/></svg>`, apple: `<svg viewBox="0 0 384 512" width="15" height="18"><path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>` }, PNAME = { google: 'Google', microsoft: 'Microsoft', apple: 'Apple' };
const loadScript = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = no; document.head.appendChild(t); });
const isNative = () => !!window.Capacitor?.isNativePlatform?.();

// --- Google (Google Identity Services token flow; native app uses the system browser) ---
// When the browser blocks the sign-in window, Google sign-in runs in this tab instead and comes back here.
function googleRedirect(scope, hint) {
  try { sessionStorage.setItem('amova_g_redirect', JSON.stringify({ at: Date.now(), hash: location.hash.startsWith('#access_token') ? '' : location.hash })); } catch (e) {}
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: AUTH_CFG.google, redirect_uri: location.origin + '/', response_type: 'token', scope, include_granted_scopes: 'true', state: 'amova-g', prompt: sessionStorage.getItem('amova_g_page') ? 'consent select_account' : 'select_account', ...(hint ? { login_hint: hint } : {}) });
}
async function googleRedirectReturn() {
  const h = new URLSearchParams(location.hash.slice(1)); if (h.get('state') !== 'amova-g' || !h.get('access_token')) return;
  let back = ''; try { back = JSON.parse(sessionStorage.getItem('amova_g_redirect') || '{}').hash || ''; sessionStorage.removeItem('amova_g_redirect'); } catch (e) {}
  history.replaceState(null, '', location.pathname + location.search + back);
  const t = { token: h.get('access_token'), exp: Date.now() + ((+h.get('expires_in') || 3600) - 60) * 1000, scope: h.get('scope') || '' };
  try { const u = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t.token } }).then(r => r.json());
    const r = { user: { name: u.name || u.email, email: u.email, picture: u.picture || '' }, link: { prov: 'google', email: u.email, name: u.name || u.email, ...t, mail: /gmail\.readonly/.test(t.scope), cal: /calendar/.test(t.scope), calw: /calendar\.events|auth\/calendar(\s|$)/.test(t.scope) } };
    if (!fullAccess(r.link)) { toast(NEED_ALL); return; }
    if (S.account) { upsertLink(r.link); renderAccount(); toast(`${r.link.email} connected`); scanBookings([links().find(x => x.prov === 'google' && x.email === r.link.email)]); }
    else { await finishSignIn('google', r); saveNow(); renderAccount(); toast(`Signed in as ${S.account.name}`); afterSignIn(); }
  } catch (e) { toast('Google sign-in failed'); }
}
setTimeout(googleRedirectReturn, 600);
async function googleToken(scope, hint) {
  if (isNative()) return nativeOAuth('google', scope, hint);
  // ?signin=page: Google sign-in in this tab instead of a pop-up (screen recordings, pop-up blockers); remembered for the visit
  try { if (/[?&]signin=page\b/.test(location.search)) sessionStorage.setItem('amova_g_page', '1'); if (sessionStorage.getItem('amova_g_page')) { googleRedirect(scope, hint); throw Object.assign(new Error('Opening Google sign-in…'), { redirecting: true }); } } catch (e) { if (e.redirecting) throw e; }
  await loadScript('https://accounts.google.com/gsi/client');
  return new Promise((ok, no) => {
    const c = google.accounts.oauth2.initTokenClient({ client_id: AUTH_CFG.google, scope, include_granted_scopes: true, login_hint: hint || undefined,
      callback: r => r.error ? no(new Error(r.error_description || r.error)) : ok({ token: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000, scope: r.scope }),
      error_callback: e => { if (e.type === 'popup_failed_to_open') { googleRedirect(scope, hint); return no(Object.assign(new Error('Opening Google sign-in…'), { redirecting: true })); } no(new Error(e.type === 'popup_closed' ? 'Sign-in window closed' : e.message || e.type)); } });
    c.requestAccessToken({ prompt: hint ? '' : 'select_account' });
  });
}
// --- Microsoft (OAuth code + PKCE in a popup; token redeemed from the browser, as Microsoft allows for single-page apps) ---
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function pkce() { const v = b64url(crypto.getRandomValues(new Uint8Array(48))); return { v, c: b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))) }; }
function popupCode(url, state) {
  return new Promise((ok, no) => {
    const w = window.open(url, 'amova_auth', 'width=480,height=640'); if (!w) return no(new Error('Allow pop-ups for Amova to sign in'));
    const done = (fn, v) => { clearInterval(t); removeEventListener('message', on); try { w.close(); } catch (e) {} fn(v); };
    const on = e => { if (e.origin !== location.origin || e.data?.amovaAuth == null) return; const d = e.data; if (d.state !== state) return; d.error ? done(no, new Error(d.error_description || d.error)) : done(ok, d.code); };
    addEventListener('message', on);
    const t = setInterval(() => { if (w.closed) done(no, new Error('Sign-in window closed')); }, 600);
  });
}
async function msToken(hint, refresh, rscope, iscope = M_SCOPES) {
  if (!AUTH_CFG.microsoft) throw new Error('Microsoft sign-in is being set up');
  const T = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
  const form = o => new URLSearchParams(o).toString();
  if (refresh) { const r = await fetch(T, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ client_id: AUTH_CFG.microsoft, grant_type: 'refresh_token', refresh_token: refresh, scope: rscope || M_SCOPES }) }).then(r => r.json());
    if (r.access_token) return { token: r.access_token, refresh: r.refresh_token || refresh, exp: Date.now() + (r.expires_in - 60) * 1000, ...(r.id_token ? { idt: r.id_token } : {}) };
    throw new Error('needs sign-in'); }   // a quiet refresh that fails never opens a sign-in window by itself
  if (isNative()) return nativeOAuth('microsoft', iscope, hint);
  const { v, c } = await pkce(), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  const url = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?' + form({ client_id: AUTH_CFG.microsoft, response_type: 'code', redirect_uri: AUTH_CFG.redirect, response_mode: 'query', scope: iscope, code_challenge: c, code_challenge_method: 'S256', state, ...(hint ? { login_hint: hint } : { prompt: 'select_account' }) });
  const code = await popupCode(url, state);
  const r = await fetch(T, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ client_id: AUTH_CFG.microsoft, grant_type: 'authorization_code', code, redirect_uri: AUTH_CFG.redirect, code_verifier: v, scope: iscope }) }).then(r => r.json());
  if (!r.access_token) throw new Error(r.error_description?.split('\r')[0] || 'Microsoft sign-in failed');
  return { token: r.access_token, refresh: r.refresh_token, exp: Date.now() + (r.expires_in - 60) * 1000, scope: r.scope || '', idt: r.id_token || '' };
}

// --- native iOS app: sign in through the system browser (ASWebAuthenticationSession via @capacitor/browser) ---
async function nativeOAuth(prov, scope, hint) {
  const { Browser, App } = window.Capacitor.Plugins, { v, c } = await pkce(), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
  const G = AUTH_CFG.googleIOS, cfg = prov === 'google'
    ? { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', client: G, redirect: 'com.googleusercontent.apps.' + G.split('.')[0] + ':/oauth2redirect' }
    : { auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', client: AUTH_CFG.microsoft, redirect: AUTH_CFG.msRedirect };
  const q = new URLSearchParams({ client_id: cfg.client, response_type: 'code', redirect_uri: cfg.redirect, scope, code_challenge: c, code_challenge_method: 'S256', state, prompt: 'select_account', ...(hint ? { login_hint: hint } : {}), ...(prov === 'google' ? { access_type: 'offline' } : {}) });
  const code = await new Promise((ok, no) => {
    let sub; App.addListener('appUrlOpen', ev => { if (!ev.url.startsWith(cfg.redirect.split(':')[0])) return; const u = new URL(ev.url.replace(':/oauth2redirect', '://oauth2redirect')), p = u.searchParams;
      sub?.remove(); Browser.close().catch(() => {}); if (p.get('state') !== state) return no(new Error('Sign-in mismatch')); p.get('code') ? ok(p.get('code')) : no(new Error(p.get('error_description') || p.get('error') || 'Sign-in cancelled')); }).then(x => sub = x);
    Browser.open({ url: cfg.auth + '?' + q, presentationStyle: 'popover' });
  });
  const r = await fetch(cfg.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cfg.client, grant_type: 'authorization_code', code, redirect_uri: cfg.redirect, code_verifier: v, ...(prov === 'microsoft' ? { scope } : {}) }) }).then(r => r.json());
  if (!r.access_token) throw new Error(r.error_description || 'Sign-in failed');
  return { token: r.access_token, refresh: r.refresh_token, exp: Date.now() + (r.expires_in - 60) * 1000, scope: r.scope || scope, idt: r.id_token || '' };
}
async function nativeRefresh(prov, refresh, rscope) {
  const cfg = prov === 'google' ? { token: 'https://oauth2.googleapis.com/token', client: AUTH_CFG.googleIOS } : { token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', client: AUTH_CFG.microsoft };
  const r = await fetch(cfg.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cfg.client, grant_type: 'refresh_token', refresh_token: refresh, ...(prov === 'microsoft' ? { scope: rscope || M_SCOPES } : {}) }) }).then(r => r.json());
  return r.access_token ? { token: r.access_token, refresh: r.refresh_token || refresh, exp: Date.now() + (r.expires_in - 60) * 1000 } : null;
}
// --- Apple ---
async function appleSignIn() {
  if (!AUTH_CFG.apple) throw new Error('Sign in with Apple switches on with Amova\'s Apple Developer account');
  await loadScript('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js');
  AppleID.auth.init({ clientId: AUTH_CFG.apple, scope: 'name email', redirectURI: AUTH_CFG.redirect, usePopup: true });
  const r = await AppleID.auth.signIn(), jwt = JSON.parse(atob(r.authorization.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  return { name: [r.user?.name?.firstName, r.user?.name?.lastName].filter(Boolean).join(' ') || (jwt.email || '').split('@')[0], email: jwt.email || '' };
}

// Linked accounts: each can read travel confirmations from its mailbox and travel events from its calendar.
const links = () => { if (!S.links) { S.links = Object.entries(S.mail || {}).map(([p, m]) => ({ prov: p, email: m.email, name: m.email, token: m.token, exp: m.exp, refresh: m.refresh, scope: m.scope, mail: true, cal: false })).filter(l => l.email); delete S.mail; } return S.links; };
function upsertLink(l) { const a = links(), k = a.findIndex(x => x.prov === l.prov && x.email === l.email); if (k >= 0) a[k] = { ...a[k], ...l }; else a.push(l); saveNow(); return a.find(x => x.prov === l.prov && x.email === l.email); }
async function linkGoogle(hint) { const t = await googleToken(G_SCOPES, hint); const u = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t.token } }).then(r => r.json());
  return { user: { name: u.name || u.email, email: u.email, picture: u.picture || '' }, link: { prov: 'google', email: u.email, name: u.name || u.email, ...t, mail: /gmail\.readonly/.test(t.scope || ''), cal: /calendar/.test(t.scope || ''), calw: /calendar\.events|auth\/calendar(\s|$)/.test(t.scope || '') } }; }
async function linkMicrosoft(hint) { const t = await msToken(hint); const u = await fetch('https://graph.microsoft.com/v1.0/me', { headers: { Authorization: 'Bearer ' + t.token } }).then(r => r.json());
  const email = u.mail || u.userPrincipalName; return { user: { name: u.displayName || email, email, picture: '' }, link: { prov: 'microsoft', email, name: u.displayName || email, ...t, mail: !t.scope || /Mail\.Read/i.test(t.scope), cal: !t.scope || /Calendars\./i.test(t.scope), calw: !t.scope || /Calendars\.ReadWrite/i.test(t.scope) } }; }
const NEED_ALL = 'Amova needs your calendar. Please tick every box on the sign-in screen and try again.';
const fullAccess = l => l.prov === 'google' ? !!l.calw : !!(l.mail && l.calw);   // Google: Calendar only while Gmail access waits for Google's security review
async function signIn(prov) {
  try {
    if (prov === 'apple') { const u = await appleSignIn(); S.account = { provider: 'apple', ...u, picture: '' }; }
    else { const r = prov === 'google' ? await linkGoogle() : await linkMicrosoft(); if (!fullAccess(r.link)) throw new Error(NEED_ALL); await finishSignIn(prov, r); }
    saveNow(); renderAccount(); toast(`Signed in as ${S.account.name}`); afterSignIn(); return true;
  } catch (e) { if (!e.redirecting) toast(e.message || 'Sign-in failed'); return false; }
}
async function finishSignIn(prov, r) { S.account = { provider: prov, ...r.user }; upsertLink(r.link); await cloudSignIn(prov, r.link.token, r.link.idt); }
async function addAccount(prov, email) {
  if (prov === 'apple') { const n = $('#acctNote'); n.style.display = 'block'; n.innerHTML = `<b>Apple</b> — Apple doesn't let other apps read iCloud Calendar. Add a Google or Outlook calendar here, or drop a booking confirmation file into Amova.`; return; }
  const had = email ? links().find(x => x.prov === prov && x.email === email) : null;
  try { const r = prov === 'google' ? await linkGoogle(had?.email) : await linkMicrosoft(had?.email); if (!fullAccess(r.link)) { toast(NEED_ALL); return; } const l = upsertLink(r.link); renderAccount();
    toast(had ? `Full access for ${l.email}` : `${l.email} connected`); scanBookings([l]); }
  catch (e) { toast(e.message || 'Could not add the account'); }
}
function signOut(quiet) { try { localStorage.removeItem(SESS_KEY); } catch (e) {} links().forEach(l => { if (l.prov === 'google' && l.token && window.google?.accounts?.oauth2) try { google.accounts.oauth2.revoke(l.token); } catch (e) {} }); S.account = null; S.links = []; saveNow(); renderAccount(); if (quiet !== true) toast('Signed out'); }
async function linkToken(l, interactive) {
  if (l.exp > Date.now()) return l.token;
  if (l.refresh) { const t = l.prov === 'microsoft' && !isNative() ? await msToken(l.email, l.refresh, msScope(l)).catch(() => null) : isNative() ? await nativeRefresh(l.prov, l.refresh, l.prov === 'microsoft' ? msScope(l) : undefined) : null; if (t?.token) { Object.assign(l, t); saveNow(); return l.token; } }
  if (!interactive) throw new Error('needs sign-in');
  const t = l.prov === 'google' ? await googleToken(G_SCOPES, l.email) : await msToken(l.email, null, null, M_SCOPES); Object.assign(l, t); saveNow(); return l.token;
}
const msScope = l => 'openid profile email offline_access User.Read ' + (l.calw ? 'Calendars.ReadWrite' : 'Calendars.Read');
const MAIL_Q = '{from:airbnb.com from:airbnb.ca from:vrbo.com ((flight OR hotel OR train OR booking OR reservation OR itinerary OR "e-ticket" OR "boarding pass" OR "check-in" OR stay) (confirmation OR confirmed OR itinerary OR reservation OR "e-ticket" OR booking))}';
const b64bin = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
async function fetchLink(l, interactive) {
  const tok = await linkToken(l, interactive), H = { Authorization: 'Bearer ' + tok }, mails = [], events = [];
  const now = new Date(), until = new Date(Date.now() + 400 * 864e5);
  if (l.prov === 'google') {
    if (l.cal !== false) { const c = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=${now.toISOString()}&timeMax=${until.toISOString()}`, { headers: H }).then(r => r.json()).catch(() => ({}));
      (c.items || []).forEach(e => events.push({ title: e.summary || '', loc: e.location || '', desc: e.description || '', start: e.start?.dateTime || e.start?.date, end: e.end?.dateTime || e.end?.date, allDay: !!e.start?.date })); }
  } else {
    const c = await fetch(`https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${now.toISOString()}&endDateTime=${until.toISOString()}&$top=250&$select=subject,start,end,location,isAllDay,bodyPreview`, { headers: { ...H, Prefer: 'outlook.timezone="UTC"' } }).then(r => r.json()).catch(() => ({}));
    (c.value || []).forEach(e => events.push({ title: e.subject || '', loc: e.location?.displayName || '', desc: e.bodyPreview || '', start: e.start?.dateTime, end: e.end?.dateTime, allDay: e.isAllDay }));
  }
  return { mails, events };
}
// calendar events → bookings (Gmail and Outlook put flights and hotel stays on the calendar)
function eventItems(events) {
  const out = [];
  for (const e of events) {
    const tx = e.title + ' ' + e.loc + ' ' + e.desc, d0 = localDate(e.start), d1 = localDate(e.end);
    const codes = (e.title + ' ' + e.loc + ' ' + e.desc).match(/\b([A-Z]{3})\b\s*(?:→|->|–|-|to)\s*\b([A-Z]{3})\b/) || [...tx.matchAll(/\(([A-Z]{3})\)/g)].map(m => m[1]).slice(0, 2).reduce((a, c) => (a.push(c), a), [null]);
    const fl = e.title.match(/\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{1,4})\b/);
    if (/\bflight\b|✈|\bvol\b|\bvuelo\b|\bflug\b/i.test(e.title) || (fl && codes?.[2])) {
      const to = codes?.[2] || (e.title.match(/flight to ([^(]+)/i) || [])[1]?.trim();
      out.push({ type: 'flight', no: fl ? fl[1] + ' ' + fl[2] : '', from: codes?.[1] || (e.loc.match(/\b([A-Z]{3})\b/) || [])[1] || e.loc.split(',')[0], to, date: d0, dep: e.allDay ? null : localMin(e.start), arr: e.allDay ? null : localMin(e.end), mins: !e.allDay && d0 === d1 ? localMin(e.end) - localMin(e.start) : null, src: 'calendar' });
    } else if (/\b(stay|hotel|check-?in|resort|hostel|inn|lodging|accommodation|airbnb)\b/i.test(e.title) && d0 && d1 && d1 > d0) {
      out.push({ type: 'hotel', name: e.title.replace(/^(stay|check-?in|hotel stay|reservation|booking)\s*(at|in|:)?\s*/i, '').trim() || 'Hotel', addr: e.loc, city: '', checkin: d0, checkout: d1, src: 'calendar' });
    } else if (/\btrain\b|\brail\b|🚆/i.test(e.title)) out.push({ type: 'train', no: '', from: e.loc.split(',')[0], to: (e.title.match(/train to ([^(]+)/i) || [])[1]?.trim() || '', date: d0, dep: e.allDay ? null : localMin(e.start), arr: e.allDay ? null : localMin(e.end), src: 'calendar' });
  }
  return out;
}
// emails that look like bookings but the reader couldn't make sense of → the user's AI engine, if switched on
async function aiBookings(mails) {
  if (!aiCfg()?.key || !mails.length) return [];
  const docs = mails.slice(0, 10).map((r, i) => { const m = mimeDecode(r), f = (stripHtml(m.html.join(' ') || m.text.join(' ')) || '').replace(/\s+/g, ' ').slice(0, 2500); return `#${i + 1} Subject: ${m.subject}\n${f}`; }).join('\n\n---\n\n');
  const sys = 'You extract travel bookings from confirmation emails. Reply with JSON only: {"bookings":[...]} where each item is either {"type":"flight"|"train"|"bus","no":"AC 876","from":"YVR","to":"FRA","date":"YYYY-MM-DD","dep":"HH:MM","arr":"HH:MM"} or {"type":"hotel","name":"…","addr":"street, city","city":"…","checkin":"YYYY-MM-DD","checkout":"YYYY-MM-DD"}. Use IATA codes for airports when known. Skip cancelled bookings, marketing emails and car rentals.';
  try { const txt = await aiCall([{ role: 'user', content: docs }], sys), j = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    return (j.bookings || []).map(b => ({ ...b, dep: Core.toMin(b.dep), arr: Core.toMin(b.arr), src: 'ai' })); } catch (e) { return []; }
}
async function scanBookings(list, interactive = true) {
  list = list || links().filter(l => l.prov !== 'apple'); if (!list.length) { toast('Add a Google or Microsoft account first'); return; }
  openBookings(); const log = $('#bkLog'), today = new Date().toLocaleDateString('en-CA'), all = [], unread = [];
  for (const l of list) {
    log.insertAdjacentHTML('beforeend', `<div class="bkrow" id="bk-${l.prov}"><span class="spin"></span>Checking ${esc(l.email)}…</div>`);
    try { const { mails, events } = await fetchLink(l, interactive); let n = 0;
      for (const r of mails) { let it = []; try { it = parseBookings(r); } catch (e) {} if (it.length) { all.push(...it); n += it.length; } else if (l.prov !== 'google' && /confirm|booking|reservation|itinerary|e-?ticket/i.test(mimeDecode(r).subject)) unread.push(r); } // Gmail messages never go to an AI service (Google API Services User Data Policy)
      const ev = eventItems(events); all.push(...ev);
      l.checked = Date.now(); $(`#bk-${l.prov}`).innerHTML = `✓ ${esc(l.email)} · ${events.length} calendar events`;
    } catch (e) { $(`#bk-${l.prov}`).innerHTML = `<span style="flex:1;min-width:0">⚠️ ${esc(l.email)} needs to be reconnected.</span><button class="mini conn" data-re="${esc(l.prov + '|' + l.email)}" style="flex:none">Reconnect</button>`; $(`#bk-${l.prov}`).style.alignItems = 'center'; $(`#bk-${l.prov}`).style.gap = '10px'; }
  }
  if (unread.length && aiCfg()?.key) { log.insertAdjacentHTML('beforeend', `<div class="bkrow" id="bk-ai"><span class="spin"></span>Asking ${aiCfg().prov === 'claude' ? 'Claude' : 'ChatGPT'} to read ${Math.min(10, unread.length)} more emails…</div>`); const a = await aiBookings(unread); all.push(...a); $('#bk-ai').innerHTML = `✓ ${aiCfg().prov === 'claude' ? 'Claude' : 'ChatGPT'} read ${Math.min(10, unread.length)} more emails`; }
  // drop cancelled stays, past trips and duplicates
  const cancelled = all.filter(x => x.cancelled), key = x => JSON.stringify([x.type, (x.no || '').replace(/\s/g, ''), (x.name || '').toLowerCase().slice(0, 18), x.date || x.checkin]);
  const seen = new Set(), live = all.filter(x => !x.cancelled && !cancelled.some(c => c.type === x.type && (c.name || '').toLowerCase().slice(0, 18) === (x.name || '').toLowerCase().slice(0, 18) && (c.checkin || c.date) === (x.checkin || x.date)));
  const uniq = live.filter(x => { const k = key(x); return !seen.has(k) && seen.add(k); }), upcoming = uniq.filter(x => (x.checkout || x.date || '0') >= today), past = uniq.length - upcoming.length;
  const have = new Set(S.places.map(p => (p.name || '').toLowerCase())); found = upcoming.filter(x => x.type !== 'hotel' || !have.has((x.name || '').toLowerCase()));
  S.bkChecked = Date.now(); saveNow(); renderAccount();
  if (!found.length) { $('#impOut').innerHTML = `<div class="note" style="margin-top:12px">${upcoming.length ? 'Everything upcoming is already in your trip ✓' : 'No upcoming flights, trains or hotels yet.'}${past ? ` <span style="color:var(--soft)">(${past} past booking${past > 1 ? 's' : ''} skipped)</span>` : ''} New confirmations are picked up next time Amova checks.</div>`; return; }
  renderFound();
}
function openBookings() {
  found = []; $('#impIn').innerHTML = `<h2>Your bookings</h2><p style="color:var(--soft);margin-top:-4px">Flights, trains and hotel stays from your calendar.</p><div id="bkLog"></div><div id="impOut"></div><div style="margin-top:14px"><button class="cta" data-close>Done</button></div>`;
  $('#setSheet').classList.remove('on'); $('#impSheet').classList.add('on');
}
const CHATGPT_APP_URL = '';   // fill in when OpenAI publishes the Amova app (in review since 13 Dec 2026)
async function renderApps() {   // apps connected to this account through the Amova connector (Claude, ChatGPT); remove one to end its access
  const box = $('#appsBox'); if (!box || !cloudSess() || window.AMOVA_EMBED) return;
  let g = []; try { const r = await apiFetch('/oauth/grants'); if (!r.ok) return; g = (await r.json()).grants || []; } catch (e) { return; }
  const G = {}; g.forEach(x => { const k = (x.app || '') + '|' + (x.host || ''); (G[k] = G[k] || { ...x, ids: [] }).ids.push(x.id); if (x.at < G[k].at) G[k].at = x.at; });   // one row per app: reconnecting creates another grant
  const L = Object.values(G), has = re => L.some(x => re.test((x.app || '') + ' ' + (x.host || '')));
  // apps not connected yet: a button that opens Amova's listing there (ChatGPT's appears once OpenAI publishes the app)
  const ADD = [['Claude', /claude/i, 'https://claude.ai/directory/connectors/amova-travel'], ['ChatGPT', /chatgpt|openai/i, CHATGPT_APP_URL]].filter(([, re, u]) => u && !has(re));
  box.innerHTML = `<small class="intnote" style="margin:0 2px 8px">Use Amova inside Claude and ChatGPT: plan trips by chatting, with your saved trips and memory.</small>`
    + L.map(x => `<div class="prow"><span class="pic">🔗</span><div class="pmid"><b>${esc(x.app)}</b><small>Connected · since ${new Date(x.at).toLocaleDateString()}</small></div><button class="mini" style="white-space:nowrap;flex:none" data-ungrant="${esc(x.ids.join(','))}" aria-label="Remove ${esc(x.app)}">Remove</button></div>`).join('')
    + ADD.map(([n, , u]) => `<div class="prow"><span class="pic">🔗</span><div class="pmid"><b>${n}</b><small>Not connected · plan trips by chatting in ${n}</small></div><a class="mini teal" style="white-space:nowrap;flex:none" href="${u}" target="_blank" rel="noopener">Add to ${n}</a></div>`).join('');
  box.querySelectorAll('[data-ungrant]').forEach(b => b.onclick = async () => { if (!confirm('Remove this app\'s access to your Amova account?')) return; try { for (const id of b.dataset.ungrant.split(',')) await apiFetch('/oauth/grants', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ remove: id }) }); toast('Removed. It can no longer use your account.'); renderApps(); } catch (e) { toast('Could not reach Amova'); } });
}
function renderAccount() {
  const a = S.account, box = $('#acctBox'); if (!box) return; setTimeout(renderApps, 0);
  const ic = p => `<span class="pic">${ICON[p]}</span>`;
  const main = l => a && l.prov === a.provider && l.email === a.email, full = l => l.prov === 'apple' || (l.mail && l.calw);
  const ls = links().filter(l => l.prov !== 'apple').sort((x, y) => main(y) - main(x));
  const row = l => { const right = main(l) ? '<button class="mini so" id="signOut">Sign out</button>' : !full(l) ? `<button class="mini conn" data-re="${esc(l.prov + '|' + l.email)}">Reconnect</button>` : `<button class="mini x" data-unlink="${esc(l.prov + '|' + l.email)}" aria-label="Disconnect ${esc(l.email)}">✕</button>`;
    if (main(l)) return `<div class="prow mine"><div class="av">${a.picture ? `<img src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">` : esc((a.name || '?')[0].toUpperCase())}<span class="badge">${ICON[l.prov]}</span></div><div class="pmid"><b>${esc(a.name)}</b><small>${esc(a.email)}</small></div>${right}</div>`;
    return `<div class="prow"><span class="pic">${ICON[l.prov]}</span><div class="pmid"><b>${esc(l.email)}</b><small>${PNAME[l.prov]}</small></div>${right}</div>`; };
  const addRow = `<div class="prow addr"><span class="addl">Add account</span><button class="mini addb" data-add="google" aria-label="Add a Google account">${ICON.google}</button><button class="mini addb" data-add="microsoft" aria-label="Add a Microsoft account">${ICON.microsoft}</button></div>`;
  const ia = $('#intAcct'), ip = $('#intApps');
  if (ia) ia.innerHTML = a ? `<div class="links">${ls.filter(l => !main(l)).map(row).join('')}${addRow}</div><small class="intnote">Amova adds your plans to these calendars and finds flights and hotel stays already on them. It never reads your email.</small>` : `<p class="lead">Sign in on the Account tab to connect Google or Microsoft calendars.</p>`;
  if (ip) ip.innerHTML = a ? '<div id="appsBox"></div>' : '<p class="lead">Sign in on the Account tab to use Amova inside Claude and ChatGPT.</p>';
  box.innerHTML = a ? `<div class="links">${ls.filter(main).map(row).join('')}</div>
      <div class="note" id="acctNote" style="display:none;font-size:13px;margin:8px 0"></div>
      <small style="display:block;color:var(--soft);font-size:12px;margin:10px 2px 0">${cloudSess() ? 'Your trip syncs between your devices.' : 'Your trip is saved on this device.'}</small>
      <div class="acctfoot"><span><a href="privacy.html" target="_blank" rel="noopener">Privacy</a> · <a href="terms.html" target="_blank" rel="noopener">Terms</a></span><a href="#" id="delAcct">Delete account</a></div>`
    : `<div class="signin"><b>Sign in to Amova</b><small>Sign in to keep your trips with your account, add your plan to your calendar and find bookings already on it.</small>${signBtns()}<small class="legal">By continuing you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</small></div>`;
}
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const signBtns = () => `<div class="sbtns"><button class="sbtn" data-sign="google">${ICON.google}<span>Continue with Google</span></button><button class="sbtn" data-sign="microsoft">${ICON.microsoft}<span>Continue with Microsoft</span></button></div>`;   // Sign in with Apple returns with the iOS app (needs the Apple Developer account)
// only the account buttons: Explore's + buttons also carry data-add (a place id) and must never start a sign-in
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sign],[data-add="google"],[data-add="microsoft"],[data-add="apple"],[data-re],[data-unlink],#scanBk,#signOut,#delAcct,#welSkip,#locYes,#locNo'); if (!b) return;
  if (b.dataset.sign) signIn(b.dataset.sign);
  else if (b.dataset.add) addAccount(b.dataset.add);
  else if (b.dataset.re) { const [p, em] = b.dataset.re.split('|'); addAccount(p, em); }
  else if (b.id === 'scanBk') scanBookings();
  else if (b.dataset.unlink) { const [p, em] = b.dataset.unlink.split('|'); S.links = links().filter(l => !(l.prov === p && l.email === em)); saveNow(); renderAccount(); }
  else if (b.id === 'signOut') signOut();
  else if (b.id === 'delAcct') { e.preventDefault(); deleteAccount(); }
  else if (b.id === 'welSkip') { S.welcomed = true; saveNow(); if (S.locAsked) $('#welSheet').classList.remove('on'); else askLocation(); }
  else if (b.id === 'locYes') { $('#welSheet').classList.remove('on'); S.locAsked = true; saveNow(); if (navigator.geolocation) navigator.geolocation.getCurrentPosition(() => toast('📍 Location on — Amova can guide you'), () => toast('Location is off — you can allow it in your phone settings'), { timeout: 15000 }); }
  else if (b.id === 'locNo') { $('#welSheet').classList.remove('on'); S.locAsked = true; saveNow(); }
  if ((b.id === 'locYes' || b.id === 'locNo') && S.scanAfterLoc) { S.scanAfterLoc = false; setTimeout(() => scanBookings(null, false), 300); }
});
// first run: sign in, then location — part of the same welcome
function welcome() {
  // signed in before Amova asked for email + calendar together: ask to sign in once more (the trip stays)
  const a = S.account, ml = a && a.provider !== 'apple' && links().find(x => x.prov === a.provider && x.email === a.email);
  // Google sign-in asks for the calendar only (Gmail reading is paused, #86), so a Google link needs calendar access, not mail; Microsoft asks for both
  if (a && a.provider !== 'apple' && !(ml && ml.calw && (a.provider === 'google' || ml.mail))) { S.account = null; S.links = links().filter(x => x !== ml); saveNow(); renderAccount();
    $('#welIn').innerHTML = `<div class="wel"><img src="icon-192.png" alt="" class="welic"><h2>Sign in again</h2><p>Amova now connects your email and calendar when you sign in, so it can find your bookings and add your plans to your calendar. Your trip is safe.</p>${signBtns()}<button class="linkbtn" id="welSkip">Not now</button></div>`;
    $('#welSheet').classList.add('on'); return; }
  if (S.welcomed && S.locAsked) return; if (S.welcomed) return askLocation();
  $('#welIn').innerHTML = `<div class="wel"><img src="icon-192.png" alt="" class="welic"><h2 class="welh">Welcome to Amova</h2><p>Your trip, planned day by day — and a guide that walks it with you.</p>${signBtns()}<button class="linkbtn" id="welSkip">Continue without an account</button><small class="legal">By continuing you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</small></div>`;
  $('#welSheet').classList.add('on');
}
function afterSignIn() { S.welcomed = true; saveNow(); setTimeout(() => { if (localStorage.getItem(JOIN_KEY)) tryJoin(); else refreshOrg(); }, 800); const loc = !S.locAsked; if ($('#welSheet')?.classList.contains('on') || loc) askLocation(); if (links().length) S.scanAfterLoc = true; if (!loc) { S.scanAfterLoc = false; scanBookings(); } }
function askLocation() {
  if (S.locAsked) { $('#welSheet').classList.remove('on'); return; }
  $('#welIn').innerHTML = `<div class="wel"><div class="welpin">📍</div><h2>Guide me on the way</h2><p>Amova uses your location during the trip to show the way to your next stop, notice where you've been, and adjust the day.</p><button class="cta" id="locYes">Allow location</button><button class="linkbtn" id="locNo">Not now</button></div>`;
  $('#welSheet').classList.add('on');
}

// ================= UBER RIDES =================
// "Book" hands pickup + destination to Uber. While the ride is on, Amova keeps tracking and resumes guiding on arrival.
const activeRide = () => { const r = S.track?.ride; if (r && Date.now() - r.at > 3 * 3600e3) { S.track.ride = null; return null; } return r || null; };
document.addEventListener('click', e => { const a = e.target.closest('[data-ride]'); if (!a) return; const p = pById(a.dataset.ride);
  S.track.ride = { to: a.dataset.ride, name: p?.name || '', at: Date.now(), day: S.track.day }; saveNow(); }, true);
function rideCheck(here) {
  const r = activeRide(); if (!r || !here) return; const p = pById(r.to); if (!p) { S.track.ride = null; return; }
  if (Core.hav(here, p) < 150) { S.track.ride = null; saveNow(); toast(`You've arrived at ${p.name} 🎉`); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !activeRide()) return;
  if (S.step !== 'go') go('go'); if (!navOn) startNav(); else if (nav.here) navUpdate(nav.here); });

// ================= WEATHER (Open-Meteo, free) =================
// Forecast for the next 16 days; further out, last year's weather on the same dates as a "usually" guide.

// sights that need a timed ticket booked ahead, with the official site (checked Nov 2026)
const BOOK = [
  [/vatican museums|musei vaticani|sistine chapel|cappella sistina/i, 'https://www.museivaticani.va'],
  [/colosseum|colosseo|roman forum|foro romano|palatine|palatino/i, 'https://ticketing.colosseo.it'],
  [/borghese gallery|galleria borghese/i, 'https://galleriaborghese.cultura.gov.it'],
  [/uffizi/i, 'https://www.uffizi.it'],
  [/galleria dell'?accademia|accademia gallery|^david \(michelangelo\)/i, 'https://www.galleriaaccademiafirenze.it', /florence|firenze/i],
  [/last supper|cenacolo|santa maria delle grazie/i, 'https://cenacolovinciano.org', /milan/i],
  [/brunelleschi'?s dome|cupola del brunelleschi|giotto'?s (bell|campanile)|florence cathedral|santa maria del fiore/i, 'https://duomo.firenze.it', null, 'dome'],
  [/doge'?s palace|palazzo ducale/i, 'https://palazzoducale.visitmuve.it', /venice|venezia/i],
  [/alhambra/i, 'https://tickets.alhambra-patronato.es'],
  [/sagrada fam/i, 'https://sagradafamilia.org'],
  [/park g[uü]ell|parc g[uü]ell/i, 'https://parkguell.barcelona'],
  [/casa batll/i, 'https://www.casabatllo.es'],
  [/anne frank/i, 'https://www.annefrank.org'],
  [/van gogh museum/i, 'https://www.vangoghmuseum.nl'],
  [/louvre/i, 'https://www.louvre.fr'],
  [/eiffel tower|tour eiffel/i, 'https://www.toureiffel.paris'],
  [/sainte-chapelle/i, 'https://www.sainte-chapelle.fr'],
  [/palace of versailles|ch[aâ]teau de versailles/i, 'https://www.chateauversailles.fr'],
  [/neuschwanstein/i, 'https://www.hohenschwangau.de'],
  [/acropolis|parthenon/i, 'https://hhticket.gr'],
  [/edinburgh castle/i, 'https://www.edinburghcastle.scot'],
  [/tower of london/i, 'https://www.hrp.org.uk/tower-of-london/'],
  [/statue of liberty/i, 'https://www.statuecitycruises.com']];
function bookInfo(p) { if (!p || p.type === 'base') return null; const c = cities().find(x => x.id === p.city)?.name || '';
  for (const [re, url, cityRe, what] of BOOK) if (re.test(p.name) && (!cityRe || cityRe.test(c + ' ' + p.name))) return { url, what }; return null; }
function bookNote(di) { const ps = dayPlaces(di).filter(p => bookInfo(p) && !logFor(di).v[p.id]); if (!ps.length) return '';
  return `<div class="navnote" style="margin:10px 0">🎟️ <b>Book ahead</b> — timed tickets often sell out: ${ps.map(p => { const b = bookInfo(p); return `<a href="${b.url}" target="_blank" rel="noopener">${esc(shortName(p.name))}</a>${b.what === 'dome' ? ' (<span>dome climb</span>)' : ''}`; }).join(', ')}</div>`; }
const WX = {}; let wxBusy = false;

// rain-aware days: with a real forecast, swap whole days within a city so outdoor sights land on dry days
const INDOOR_RE = /museum|museo|musée|gallery|galleria|uffizi|church|chiesa|basilica|cathedral|duomo|chapel|cappella|palace|palazzo|pantheon|library|aquarium|theat(er|re)|teatro|mosque|synagogue|temple|baths|hall\b|mall|castle interior/i;
const OUTDOOR_RE = /park|parco|garden|giardino|jardin|square|piazza|plaza|place\b|bridge|ponte|forum|foro|hill|colle|fountain|fontana|steps|scalinata|viewpoint|belvedere|lookout|beach|zoo|promenade|ruins|colosseum|colosseo|amphitheat|monument|arena|cemetery|harbou?r|lake|statue|boulevard|walk\b/i;
function wxKind(p) { if (!p) return 0; if (/[🌳🌲⛲🏖️⛰️🌉]/u.test(p.emoji || '')) return -1; if (/[⛪🕌🕍🖼️🎭]/u.test(p.emoji || '')) return 1;
  const t = p.name + ' ' + (p.cat || ''); return INDOOR_RE.test(t) ? 1 : OUTDOOR_RE.test(t) ? -1 : 0; }
function rainShuffle() {
  if (!S.plans) return false; const ds = tripDates(), days = buildDays(), pl = PL(), today = new Date().toLocaleDateString('en-CA'); if (pl.days.length !== ds.length) return false;
  const ctx = buildCtx();
  const free = di => { const pd = pl.days[di]; if (!pd || pd.replan || pd.noRain || days[di].travel || days[di].out || ds[di] < today || Object.keys(S.track.log?.[di]?.v || {}).length) return false;
    return !pd.seq.some(id => { const p = pById(id); return p && ((p.pin !== '' && p.pin != null) || p.fixed); }); };
  const rain = di => { const w = wxOf(di); return w && !w.typical && w.rain != null ? w.rain : null; };
  const outN = seq => seq.filter(id => wxKind(pById(id)) < 0).length;
  const fits = (di, seq) => !seq.some(id => closedOn(pById(id), di)) && Core.simulateDay(ctx, days[di], seq.map(id => kOf(ctx, id)).filter(k => k >= 0)).ok;
  let moved = false;
  for (let round = 0; round < 3; round++) { let best = null;
    for (let a = 0; a < ds.length; a++) for (let b = a + 1; b < ds.length; b++) {
      if (dayCity(a)?.id !== dayCity(b)?.id || !free(a) || !free(b)) continue; const ra = rain(a), rb = rain(b); if (ra == null || rb == null || Math.max(ra, rb) < 50) continue;
      const A = pl.days[a].seq, B = pl.days[b].seq, gain = (ra * outN(A) + rb * outN(B)) - (ra * outN(B) + rb * outN(A));
      if (gain >= 80 && (!best || gain > best.gain) && fits(a, B) && fits(b, A)) best = { a, b, gain }; }
    if (!best) break; const { a, b } = best; [pl.days[a].seq, pl.days[b].seq] = [pl.days[b].seq, pl.days[a].seq];
    pl.days[a].area = pl.days[b].area = undefined; pl.days[a].rainSwap = b; pl.days[b].rainSwap = a; moved = true; }
  if (moved) { save(); nameDays(); track('rain:swap'); }
  return moved;
}
function rainUndo(di) { const pl = PL(), j = pl.days[di]?.rainSwap; if (j == null) return; [pl.days[di].seq, pl.days[j].seq] = [pl.days[j].seq, pl.days[di].seq];
  [di, j].forEach(i => { delete pl.days[i].rainSwap; pl.days[i].noRain = true; pl.days[i].area = undefined; }); save(); nameDays(); renderPlan(false); }
function rainNote(di) { const pd = PL().days[di], j = pd?.rainSwap; if (j == null) return ''; const wet = (wxOf(di)?.rain ?? 0) >= (wxOf(j)?.rain ?? 0);
  return `<div class="navnote" style="margin:10px 0">🌧️ ${wet ? `Rain is likely, so indoor sights are on this day and outdoor ones moved to day ${j + 1}.` : `Outdoor sights moved here from day ${j + 1}, where rain is likely.`} <button class="linkbtn" onclick="rainUndo(${di})">Keep the original order</button></div>`; }
const wxIcon = c => c == null ? '' : c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '❄️' : c <= 82 ? '🌧️' : '⛈️';
async function loadWx() {
  if (wxBusy) return; const ds = tripDates(); if (!ds.length) return; wxBusy = true; let changed = false;
  const today = new Date().toLocaleDateString('en-CA'), lim = new Date(Date.now() + 15 * 864e5).toLocaleDateString('en-CA');
  const groups = {}; ds.forEach((d, i) => { const c = dayCity(i); if (!c || WX[c.id + d]) return; (groups[c.id] ||= { c, dates: [] }).dates.push(d); });
  for (const { c, dates } of Object.values(groups)) {
    const fut = dates.filter(d => d >= today && d <= lim), far = dates.filter(d => d > lim);
    try { if (fut.length) { const j = await fetchT(`${API}/wx?k=forecast&latitude=${c.lat}&longitude=${c.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&start_date=${fut[0]}&end_date=${fut[fut.length - 1]}`, 8000).then(r => r.json());
        (j.daily?.time || []).forEach((d, k) => { WX[c.id + d] = { code: j.daily.weather_code[k], hi: Math.round(j.daily.temperature_2m_max[k]), lo: Math.round(j.daily.temperature_2m_min[k]), rain: j.daily.precipitation_probability_max[k] }; changed = true; }); }
      if (far.length) { const ly = d => (+d.slice(0, 4) - 1) + d.slice(4); const j = await fetchT(`${API}/wx?k=archive&latitude=${c.lat}&longitude=${c.lng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto&start_date=${ly(far[0])}&end_date=${ly(far[far.length - 1])}`, 8000).then(r => r.json());
        (j.daily?.time || []).forEach((d, k) => { const dd = (+d.slice(0, 4) + 1) + d.slice(4); WX[c.id + dd] = { code: j.daily.weather_code[k], hi: Math.round(j.daily.temperature_2m_max[k]), lo: Math.round(j.daily.temperature_2m_min[k]), typical: true, rain: j.daily.precipitation_sum[k] > 2 ? 60 : 10 }; changed = true; }); }
    } catch (e) {}
  }
  wxBusy = false; if (changed && rainShuffle()) toast('Rain is likely on some days — indoor sights moved to those days'); if (changed && S.step === 'plan' && !spotView) renderPlan(false);
}
const wxOf = di => { const c = dayCity(di), d = tripDates()[di]; return c && d ? WX[c.id + d] : null; };
const wxTag = di => { const w = wxOf(di); return w ? `<em class="wx">${wxIcon(w.code)} ${w.hi}°</em>` : ''; };
function wxLine(di) { const w = wxOf(di); if (!w) return '';
  return `<div class="wxline">${wxIcon(w.code)} <b>${w.hi}°</b> / ${w.lo}°${w.typical ? ' · usually, going by last year' : w.rain != null ? ` · ${w.rain}% chance of rain` : ''}${!w.typical && w.rain >= 60 ? ' — museums and covered places are a good bet' : ''}</div>`; }

// ================= TRIP AT A GLANCE =================
// One look tells you how close the trip is and what's left to do.
function tripGlance() {
  const cs = cities(); if (!cs.length) return '';
  const ds = tripDates(), today = new Date().toLocaleDateString('en-CA'), d0 = ds[0];
  const days = d0 ? dayDiff(today, d0) : null, k = ds.indexOf(today);
  const when = k >= 0 ? `Day ${k + 1} of ${ds.length} — enjoy it` : days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : days === 0 ? 'today' : d0 ? 'trip finished' : '';
  const stopsIn = c => S.places.filter(p => p.city === c.id && p.type !== 'base' && !p.auto).length;
  const steps = [
    { ok: !!S.inbound?.hub || S.inbound?.mode === 'car', t: 'Arrival', go: 'where' },
    { ok: cs.every(c => stopsIn(c) >= 3), t: `Places ${cs.filter(c => stopsIn(c) >= 3).length}/${cs.length}`, go: 'explore' },
    { ok: cs.every(c => hotelOf(c.id)), t: `Hotels ${cs.filter(c => hotelOf(c.id)).length}/${cs.length}`, go: 'stay' },
    { ok: !!S.plans, t: 'Day plans', go: 'plan' } ];
  const pct = Math.round(steps.filter(x => x.ok).length / steps.length * 100);
  return `<div class="glance"><div class="gtop"><b>${esc(cs.map(c => c.name).join(' · '))}</b><span>${esc(when)}</span></div>
    <div class="gbar"><i style="width:${pct}%"></i></div>
    <div class="gsteps">${steps.map(x => `<button class="${x.ok ? 'ok' : ''}" data-go="${x.go}">${x.ok ? '✓' : '○'} ${esc(x.t)}</button>`).join('')}</div>
    ${pct === 100 ? '<small>Everything is ready. Have a wonderful trip.</small>' : ''}</div>`;
}

// ================= DAY COMPLETE =================
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas'); cv.className = 'confetti'; cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; document.body.appendChild(cv);
  const g = cv.getContext('2d'), C = ['#f7d58b', '#EE6A50', '#2fc7b6', '#6ae6d6', '#ffffff', '#ff8a73'], P = Array.from({ length: 140 }, () => ({ x: cv.width / 2, y: cv.height * .45, vx: (Math.random() - .5) * 26, vy: -Math.random() * 26 - 8, r: Math.random() * 6 + 4, c: C[Math.random() * C.length | 0], a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  let t = 0; (function f() { g.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .9; p.vx *= .99; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); }); if (++t < 110) requestAnimationFrame(f); else cv.remove(); })();
}
function dayDoneCard(di) {
  const pts = S.track.points.filter(p => p.d === di); let dist = 0; for (let i = 1; i < pts.length; i++) dist += Core.hav(pts[i - 1], pts[i]);
  const order = dayOrder(di), n = order.filter(o => S.track.visited[o.id] && S.track.visited[o.id] !== -1).length, names = order.filter(o => S.track.visited[o.id] && S.track.visited[o.id] !== -1).map(o => S.places[o.idx]?.name).filter(Boolean);
  const steps = Math.round(dist / 0.75), txt = `Day ${di + 1} in ${dayCity(di)?.name || 'town'}: ${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''} — ${fmtKm(dist)} on foot. Planned with Amova.`;
  if (!S.track.celebrated?.[di]) { (S.track.celebrated ||= {})[di] = true; save(); setTimeout(confetti, 200); }
  return `<div class="donecard"><div class="dcbig">🎉</div><b>Day ${di + 1} complete</b><span>${esc(dayCity(di)?.name || '')}</span>
    <div class="navstats"><div><b>${n}</b><span>places</span></div><div><b>${pts.length > 1 ? fmtKm(dist) : '—'}</b><span>walked</span></div><div><b>${pts.length > 1 ? steps.toLocaleString() : '—'}</b><span>steps</span></div></div>
    <div class="navbtns"><button class="cta teal" id="dayShare" data-txt="${esc(txt)}">Share your day</button>${di + 1 < tripDates().length ? `<button class="mini" id="dayNext">Tomorrow →</button>` : ''}</div></div>`;
}
document.addEventListener('click', e => { const g = e.target.closest('.gsteps [data-go]'); if (g) go(g.dataset.go); });
document.addEventListener('click', async e => {
  const b = e.target.closest('#dayShare,#dayNext'); if (!b) return;
  if (b.id === 'dayShare') { const t = b.dataset.txt; try { if (navigator.share) await navigator.share({ title: 'My day with Amova', text: t }); else { await navigator.clipboard.writeText(t); toast('Copied — paste it anywhere'); } } catch (er) {} }
  else { S.track.day = Math.min(tripDates().length - 1, S.track.day + 1); save(); nav.to = null; renderGo(); }
});
function startGps() { stopSim();
  if (!navigator.geolocation || !window.isSecureContext) return toast('Location needs the page on https');
  watchId = navigator.geolocation.watchPosition(p => { if (p.coords.accuracy > 150) return; const d = new Date(); onPos(p.coords.latitude, p.coords.longitude, Date.now(), d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60); map?.easeTo({ center: [p.coords.longitude, p.coords.latitude] }); },
    err => toast('Location: ' + err.message), { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }); toast('📡 Tracking — keep this page open'); }
function stopGps() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; }
function stopSim() { if (simTimer) clearInterval(simTimer); simTimer = null; sim = null; }
async function startSim() {
  stopGps(); const di = S.track.day; PL().days[di].replan = null;
  clearTrack(true); await drawPlanMap(true); const order = dayOrder(di); if (!order.length) return toast('Nothing planned that day');
  const days = buildDays(); sim = { clock: days[di].start, speed: S.settings.mode === 'foot' ? 1.3 : 8, factor: 900, detour: true, dateMs: new Date(days[di].date + 'T00:00:00').getTime() };
  await buildSimRoute(di, false); simTimer = setInterval(simStep, 160); toast('▶️ Demo walk — 1 hour ≈ 4 seconds');
}
async function buildSimRoute(di, resumed) {
  sim.building = true; const ctx = buildCtx(), days = buildDays(), wp = dayWaypoints(ctx, days, di), g0 = await routeGeom(wp.ll); if (!sim) return;
  const g = { ...g0, visitWp: wp.visitWp }, order = dayOrder(di), ev = wp.sim.ev;
  const pause = at => ev.filter(e => (e.type === 'break' || e.type === 'lunch') && e.at === at).reduce((x, e) => x + (e.end - e.start), 0);
  const vis = ev.filter(e => e.type === 'visit'), here = sim.pos ? { lat: sim.pos[0], lng: sim.pos[1] } : null;
  const trFrom = (i, idx) => (i === 0 && resumed && here) ? S.settings.mode === 'foot' && Core.estimate(here, S.places[idx], 'foot').dist / 1.3 / 60 > walkMax() : isTr(i ? vis[i - 1].idx : days[di].baseIdx, idx);
  sim.targets = order.map((o, i) => ({ o, at: g.wps[g.visitWp[i]] || [S.places[o.idx].lat, S.places[o.idx].lng], dur: S.places[o.idx].duration + pause(o.idx), tr: trFrom(i, o.idx) }));
  sim.line = g.line; sim.i = 0; sim.pos = g.line[0].slice(); sim.ti = 0;
  if (resumed) { sim.detour = false; sim.dwell = null; sim.clock += pause(-1); } else sim.clock += pause(days[di].baseIdx);
  const n = g.line.length; sim.dA = Math.floor(n * 0.42); sim.dB = Math.max(sim.dA + 3, Math.floor(n * 0.5)); sim.dM = Math.floor((sim.dA + sim.dB) / 2);
  sim.building = false;
}
function simStep() {
  if (!sim || sim.building) return; const dt = 0.16 * sim.factor; sim.clock += dt / 60;
  if (sim.dwell != null) { if (sim.clock < sim.dwell) { emitSim(); return; } sim.dwell = null; }
  const tgt = sim.targets[sim.ti];
  if (tgt && !tgt.waited && tgt.o.arrive - sim.clock > 40) { tgt.waited = true; sim.dwell = tgt.o.arrive - 25; return; }   // free time until it's worth heading there
  let rem = (tgt && tgt.tr ? 7 : sim.speed) * dt;
  while (rem > 0 && sim.i < sim.line.length - 1) {
    const nx = sim.line[sim.i + 1], d = Core.hav({ lat: sim.pos[0], lng: sim.pos[1] }, { lat: nx[0], lng: nx[1] }), from = sim.pos.slice();
    if (rem >= d) { sim.pos = nx.slice(); sim.i++; rem -= d; if (rem > 0 && d > 15) emitSim(); } else { const f = rem / d; sim.pos = [sim.pos[0] + (nx[0] - sim.pos[0]) * f, sim.pos[1] + (nx[1] - sim.pos[1]) * f]; rem = 0; }
    if (sim.detour && !sim.paused && sim.i >= sim.dM) { sim.paused = true; sim.dwell = sim.clock + 22; emitSim(); return; }   // demo: an unplanned café stop on the detour
    const tg = sim.targets[sim.ti];
    if (tg && Core.distToLine({ lat: tg.at[0], lng: tg.at[1] }, [from, sim.pos.slice()]) < 30) { sim.pos = tg.at.slice(); emitSim(); markVisited(tg.o, sim.clock); const p = S.places[tg.o.idx]; sim.dwell = Math.max(sim.clock, Math.max(Core.toMin(p.fixed) ?? 0, Core.toMin(p.open) ?? 0)) + tg.dur; sim.ti++; return; }
  }
  emitSim(); if (sim.i >= sim.line.length - 1) { stopSim(); toast('Demo day finished 🎉'); renderGo(); }
}
function emitSim() { let [lat, lng] = sim.pos; if (sim.detour && sim.i >= sim.dA && sim.i <= sim.dB) { const f = Math.sin(Math.PI * Math.min(1, Math.max(0, (sim.i - sim.dA) / (sim.dB - sim.dA)))); lat += f * 0.0022; lng += f * 0.0016; }
  lat += (Math.random() - 0.5) * 0.00006; lng += (Math.random() - 0.5) * 0.00006; onPos(lat, lng, sim.dateMs + sim.clock * 60000, sim.clock); }
async function replan(auto, why) {
  const di = S.track.day, last = S.track.points.filter(p => p.d === di).pop(); if (!last) return auto || toast('Start GPS or the demo first');
  const pl = PL(), pd = pl.days[di], ctx = buildCtx(), days = buildDays();
  const ids = dayOrder(di).map(o => o.id), done = (pd.replan ? pd.replan.done : []).concat(ids.filter(id => S.track.visited[id])), remain = ids.filter(id => !S.track.visited[id]);
  if (!remain.length) return auto || toast('Nothing left today');
  const here = { lat: last.lat, lng: last.lng }, near = remain.map(id => pById(id)).filter(p => p && p.lat != null).reduce((m, p) => Math.min(m, Core.hav(here, p)), Infinity);
  if (near > 30000) return auto || toast("You're far from today's places, so the plan stays as it is");   // a phone at home must not re-plan (and empty) a day in another city
  const clock = nowClock(), pos = { lat: last.lat, lng: last.lng }, opts = { startLoc: -1, startTime: clock, curLeg: curLegFrom(pos), lunchDone: clock >= ctx.s.lunchStart + 30 };
  const r = Core.optimize(ctx, [days[di]], 'least', { runs: 6, seed: 5, dayOpts: [opts], keys: remain.map(id => kOf(ctx, id)) });
  pd.replan = { time: clock, pos, lunchDone: opts.lunchDone, seq: r.routes[0].map(k => ctx.stops[k].id), done };
  const dropped = r.unassigned.map(k => ctx.stops[k].id); pd.seq = pd.seq.filter(x => !dropped.includes(x));
  // move what no longer fits today to a later day, if one has room
  const moved = [];
  for (const id of dropped) { let ok = false; for (let d2 = di + 1; d2 < days.length && !ok && days[d2].city === days[di].city; d2++) { const p = pById(id); const oldPin = p.pin; p.pin = d2; const dr = await replanDay(d2, [id]); if (!dr.includes(id)) { ok = true; moved.push(`${p.name} → Day ${d2 + 1}`); } else p.pin = oldPin; }
    if (!ok && !pl.unassigned.includes(id)) pl.unassigned.push(id); }
  S.planHash = planHash(); save(); if (sim) await buildSimRoute(di, true); await drawPlanMap(false); updateStatus();
  toast(`🔄 ${why ? why + ' — plan' : 'Plan'} adjusted` + (moved.length ? ` · ${moved.join(', ')}` : dropped.length ? ` · ${dropped.length} saved for later` : ''));
}
function clearTrack(quiet) { const di = S.track.day; S.track.points = S.track.points.filter(p => p.d !== di); dayOrder(di).forEach(o => { delete S.track.visited[o.id]; delete S.track.delays[o.id]; }); if (S.track.log) delete S.track.log[di]; S.track.stay = null; S.track.lastAdj = null; if (S.plans) { const pd = PL().days[di]; if (pd) pd.replan = null; } save(); redrawTrack(); clearMk('extra'); if (!quiet) { drawPlanMap(false); updateStatus(); } }
function exportGpx() { const pts = S.track.points.filter(p => p.d === S.track.day); if (!pts.length) return toast('No path yet');
  download(`day${S.track.day + 1}.gpx`, `<?xml version="1.0"?>\n<gpx version="1.1" creator="Amova Travel" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>\n` + pts.map(p => `<trkpt lat="${p.lat}" lon="${p.lng}"><time>${new Date(p.t).toISOString()}</time></trkpt>`).join('\n') + '\n</trkseg></trk></gpx>', 'application/gpx+xml'); }

// ================= BOOKINGS IMPORT (emails, .eml, .ics, pasted text) =================
// Reads airline / hotel / rail confirmation emails. Prefers the structured data (schema.org JSON-LD) that
// Booking.com, Expedia, airlines etc. embed for Gmail; falls back to calendar files and plain-text patterns.
const decodeQP = t => t.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
const utf8fix = s => { try { return decodeURIComponent(escape(s)); } catch (e) { return s; } };
const stripHtml = t => t.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ');
const isoD = d => { if (!d) return null; const x = new Date(d); return isNaN(x) ? null : x; };
const localDate = s => (String(s).match(/\d{4}-\d{2}-\d{2}/) || [null])[0];
const localMin = s => { const m = String(s).match(/T(\d{2}):(\d{2})/); return m ? (+m[1]) * 60 + (+m[2]) : null; };
// MIME: split an email into its parts and decode each (base64 / quoted-printable, any charset)
function mimeDecode(raw) {
  const bytesToText = (bin, cs) => { try { return new TextDecoder((cs || 'utf-8').toLowerCase().replace(/^(us-ascii|ascii)$/, 'utf-8')).decode(Uint8Array.from(bin, c => c.charCodeAt(0) & 255)); } catch (e) { return bin; } };
  const words = h => h.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (m, cs, enc, txt) => { try { return bytesToText(enc.toUpperCase() === 'B' ? atob(txt) : txt.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), cs); } catch (e) { return m; } });
  const part = (chunk, out, depth) => {
    const k = chunk.search(/\r?\n\r?\n/); if (k < 0) { out.text.push(chunk); return; }
    const head = chunk.slice(0, k).replace(/\r?\n[ \t]+/g, ' '), body = chunk.slice(k).replace(/^\r?\n\r?\n/, '');
    const hd = n => (head.match(new RegExp('^' + n + ':\\s*(.*)$', 'im')) || [])[1] || '';
    if (!depth) { out.subject = words(hd('Subject')); out.date = hd('Date'); out.from = hd('From'); }
    const ct = hd('Content-Type').toLowerCase(), cte = hd('Content-Transfer-Encoding').toLowerCase(), cs = (hd('Content-Type').match(/charset="?([^";\s]+)/i) || [])[1];
    const bd = (hd('Content-Type').match(/boundary="?([^";]+)"?/i) || [])[1];
    if (/multipart\//.test(ct) && bd && depth < 6) { body.split('--' + bd).slice(1).forEach(c => { if (!/^--/.test(c)) part(c.replace(/^\r?\n/, ''), out, depth + 1); }); return; }
    if (ct && !/text\/(html|plain|calendar)/.test(ct)) return;
    let bin = body; if (/base64/.test(cte)) { try { bin = atob(body.replace(/[^A-Za-z0-9+/=]/g, '')); } catch (e) {} } else if (/quoted-printable/.test(cte)) bin = decodeQP(body);
    const txt = bytesToText(bin, cs); (/html/.test(ct) ? out.html : /calendar/.test(ct) ? out.ics : out.text).push(txt);
  };
  const out = { subject: '', date: '', from: '', html: [], text: [], ics: [] };
  if (/^[\w-]+:/m.test(raw.slice(0, 2000)) && /\r?\n\r?\n/.test(raw)) part(raw, out, 0); else out.text.push(raw);
  return out;
}
function parseBookings(raw) {
  const m = mimeDecode(raw), body = m.html.join('\n') + '\n' + m.text.join('\n') + '\n' + m.ics.join('\n');
  const out = [];
  for (const x of body.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { const j = JSON.parse(x[1]); [j['@graph'] || j].flat().forEach(y => ldItem(y, out)); } catch (e) {} }
  for (const ev of body.split('BEGIN:VEVENT').slice(1)) icsItem(ev, out);
  const flat = (m.subject + ' . ' + stripHtml(m.html.length ? m.html.join(' ') : m.text.join(' '))).replace(/&#(\d+);/g, (x, n) => String.fromCharCode(+n)).replace(/&[a-z]+;/g, ' ').replace(/[​-‍͏﻿]/g, '').replace(/\s+/g, ' ');
  if (!out.length) textItems(flat, out, m.subject);
  const cancelled = /cancell?ation|cancell?ed|has been cancel/i.test(m.subject);
  out.forEach(x => { x.cancelled = cancelled; x.subject = m.subject; });
  const seen = new Set(); return out.filter(x => { const k = x.type + (x.no || x.name || '') + (x.date || x.checkin || ''); return !seen.has(k) && seen.add(k); });
}
function ldItem(x, out) {
  if (!x || typeof x !== 'object') return; const ty = [x['@type']].flat().join(' '), r = x.reservationFor || {};
  if (/FlightReservation/.test(ty)) { [r].flat().forEach(f => out.push({ type: 'flight', no: ((f.airline?.iataCode || '') + ' ' + (f.flightNumber || '')).trim(), from: f.departureAirport?.iataCode || f.departureAirport?.name, to: f.arrivalAirport?.iataCode || f.arrivalAirport?.name,
    date: localDate(f.departureTime), dep: localMin(f.departureTime), arr: localMin(f.arrivalTime), mins: isoD(f.arrivalTime) && isoD(f.departureTime) ? Math.round((isoD(f.arrivalTime) - isoD(f.departureTime)) / 60000) : null, arrDate: localDate(f.arrivalTime) })); }
  else if (/LodgingReservation/.test(ty)) { const a = r.address || {}; out.push({ type: 'hotel', name: r.name, addr: typeof a === 'string' ? a : [a.streetAddress, a.postalCode, a.addressLocality, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(', '), city: a.addressLocality || '', checkin: localDate(x.checkinDate || x.checkinTime), checkout: localDate(x.checkoutDate || x.checkoutTime) }); }
  else if (/TrainReservation|BusReservation/.test(ty)) { const tr = r; out.push({ type: /Bus/.test(ty) ? 'bus' : 'train', no: tr.trainNumber || tr.busNumber || '', from: tr.departureStation?.name || tr.departureBusStop?.name, to: tr.arrivalStation?.name || tr.arrivalBusStop?.name, date: localDate(tr.departureTime), dep: localMin(tr.departureTime), arr: localMin(tr.arrivalTime), mins: isoD(tr.arrivalTime) && isoD(tr.departureTime) ? Math.round((isoD(tr.arrivalTime) - isoD(tr.departureTime)) / 60000) : null }); }
  else if (x.itemListElement) [x.itemListElement].flat().forEach(y => ldItem(y.item || y, out));
}
function icsItem(ev, out) {
  const g = k => ((ev.match(new RegExp('\\n' + k + '[^:\\n]*:([^\\n]*(?:\\n [^\\n]*)*)')) || [])[1] || '').replace(/\r?\n /g, '').replace(/\\,/g, ',').trim();
  const sum = g('SUMMARY'), loc = g('LOCATION'), ds = g('DTSTART'), de = g('DTEND');
  const d = s => s && s.length >= 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null, tm = s => /T\d{4}/.test(s) ? (+s.split('T')[1].slice(0, 2)) * 60 + (+s.split('T')[1].slice(2, 4)) : null;
  const fl = sum.match(/\b([A-Z][A-Z0-9])\s?(\d{1,4})\b/), pair = (sum + ' ' + loc).match(/\b([A-Z]{3})\b\s*(?:→|->|–|-|to)\s*\b([A-Z]{3})\b/);
  if (/flight|vol|vuelo|flug/i.test(sum) || (fl && pair)) out.push({ type: 'flight', no: fl ? fl[1] + ' ' + fl[2] : '', from: pair?.[1], to: pair?.[2], date: d(ds), dep: tm(ds), arr: tm(de), mins: tm(ds) != null && tm(de) != null && d(ds) === d(de) ? tm(de) - tm(ds) : null });
  else if (/hotel|stay|check-?in|booking|reservation|apartment|hostel/i.test(sum + loc)) out.push({ type: 'hotel', name: sum.replace(/^(your )?(stay|booking|reservation|check-?in)( at| in)?:?\s*/i, '').trim(), addr: loc, city: '', checkin: d(ds), checkout: d(de) });
}
const DATE_RE = /(\d{4}-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+\d{4}|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4})/i;
const toISO = s => { if (!s) return null; const x = new Date(s.replace(/(\d)(st|nd|rd|th)/, '$1').replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/i, '') + ' 12:00'); return isNaN(x) ? null : isoDay(new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()))); };
const ampm = (h, mm, ap) => { h = +h; mm = +(mm || 0); if (/p/i.test(ap || '') && h < 12) h += 12; if (/a/i.test(ap || '') && h === 12) h = 0; return h * 60 + mm; };
const TIME_RE = /\b([01]?\d|2[0-3])(?::([0-5]\d))?\s*([ap]\.?m\.?)?(?![\d])/i;
function airbnbItem(t, out, subject) {   // Airbnb confirmation: "Reservation confirmed for <home>" / "Your reservation is confirmed"
  if (!/airbnb/i.test(t.slice(0, 4000) + subject) || !/reservation (is )?confirmed|confirmation code|your trip to|you'?re going to/i.test(t + ' ' + subject)) return false;
  const D = DATE_RE.source, ci = t.match(new RegExp('check-?\\s?in\\s*:?\\s*(?:[a-z]{3,9},?\\s*)?' + D, 'i')), co = t.match(new RegExp('check-?\\s?out\\s*:?\\s*(?:[a-z]{3,9},?\\s*)?' + D, 'i'));
  if (!ci || !co) return false;
  const home = ((subject.match(/(?:confirmed for|reservation for|stay at)\s+(.{3,80})$/i) || [])[1] || (t.match(/(?:you'?re going to|your trip to)\s+([A-Z][^.!\n|]{2,50})/i) || [])[1] || '').replace(/[.!]+$/, '').trim();
  const addr = ((t.match(/(?:^|\s)(?:address|directions)\s*:?\s*([^|]{8,140}?)(?=\s(?:get directions|check-?in|guests|phone|show listing|message)|\s\+|$)/i) || [])[1] || '').trim();
  const tAfter = mm => { const r = t.slice(mm.index + mm[0].length, mm.index + mm[0].length + 40).match(TIME_RE); return r && (r[2] || r[3]) ? ampm(r[1], r[2], r[3]) : null; };
  out.push({ type: 'hotel', airbnb: true, name: home ? 'Airbnb · ' + home : 'Airbnb', addr, city: '', checkin: toISO(ci[1]), checkout: toISO(co[1]), inTime: tAfter(ci), outTime: tAfter(co) });
  return true;
}
function textItems(t, out, subject) {
  if (airbnbItem(t, out, subject || '')) return;
  const D = DATE_RE.source, ci = t.match(new RegExp('check-?\\s?in(?:\\s*date)?\\s*:?\\s*.{0,25}?' + D, 'i')), co = t.match(new RegExp('check-?\\s?out(?:\\s*date)?\\s*:?\\s*.{0,25}?' + D, 'i'));
  const ci2 = !ci && t.match(new RegExp('(?:arrival|arriving)\\s*(?:date)?\\s*:?\\s*.{0,20}?' + D, 'i')), co2 = !co && t.match(new RegExp('(?:departure|departing)\\s*(?:date)?\\s*:?\\s*.{0,20}?' + D, 'i'));
  const CI = ci || ci2, CO = co || co2;
  if (CI && CO && /hotel|stay|room|resort|inn|suite|check-?in|accommodation|apartment|hostel|lodge|b&b|guest/i.test(t)) {
    const cut = n => n && n.replace(/\s+(on|from|for)\s+(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?.*$/i, '').replace(/[.,;:!|]+$/, '').trim();
    let nm = cut((subject.match(/(?:stay|booking|reservation|confirmation)\s+(?:at|for|in)\s+(.{3,80})$/i) || subject.match(/#\s*\w+\s+(?:for|at)\s+(.{3,80})$/i) || [])[1])
      || cut((t.match(/(?:stay|booking|reservation)\s+(?:at|in|with)\s+([A-Z][^.!|]{2,70}?)(?=\s*[.!|]|\s+(?:on|from|for)\s)/) || [])[1])
      || cut((t.match(/\b((?:Hotel|Hostel|Hôtel|Albergo|Casa|Palazzo|Villa|Residence|Resort|Inn|The)\s[A-Z][\w&'’ -]{2,50})/) || [])[1]);
    if (nm && /^(us|you|your|our)\b/i.test(nm)) nm = null;
    let addr = ''; if (nm) { const k = t.indexOf(nm, subject.length + 3); if (k >= 0) { const a = t.slice(k + nm.length, k + nm.length + 160).match(/^\s*(\d{1,5}[^+]{6,120}?)(?=\s(?:\+|tel|phone|t:)|\s\d{3}[-.\s]\d{3}[-.\s]\d{4})/i); if (a) addr = a[1].trim(); } }
    if (!addr) addr = ((t.match(/address\s*:?\s*([^|]{8,120}?)(?=\s(?:phone|tel|email|check)|\s\+)/i) || [])[1] || '').trim();
    const tAfter = (mm) => { const r = t.slice(mm.index + mm[0].length, mm.index + mm[0].length + 30).match(TIME_RE); return r && (r[2] || r[3]) ? ampm(r[1], r[2], r[3]) : null; };
    out.push({ type: 'hotel', name: nm || 'Hotel', addr, city: '', checkin: toISO(CI[1]), checkout: toISO(CO[1]), inTime: tAfter(CI), outTime: tAfter(CO) });
  }
  // flights: "YVR → FCO", "Vancouver (YVR) … Rome (FCO)"
  const pairs = [...t.matchAll(/\b([A-Z]{3})\s*(?:→|->|–|—|-|to|✈)\s*([A-Z]{3})\b/g)].map(x => ({ i: x.index, a: x[1], b: x[2] }));
  const codes = [...t.matchAll(/\(([A-Z]{3})\)/g)]; for (let k = 0; k + 1 < codes.length; k++) if (codes[k + 1].index - codes[k].index < 160 && codes[k][1] !== codes[k + 1][1]) { pairs.push({ i: codes[k].index, a: codes[k][1], b: codes[k + 1][1] }); k++; }
  if (!/flight|airline|boarding|itinerary|e-?ticket|depart|aircraft|air\s?\w+|airways|airlines/i.test(t)) return;
  const BAD = /^(THE|AND|FOR|YOU|NOT|ALL|ANY|CAD|USD|EUR|GBP|AED|PDF|VAT|GST|TAX|FEE|NEW|NOW|OUR|ONE|TWO|API|URL|HTM|WWW|COM|ORG|NET)$/;
  for (const p of pairs.sort((x, y) => x.i - y.i)) {
    if (BAD.test(p.a) || BAD.test(p.b)) continue;
    const FL = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(\d{2,4})\b(?![:\d])/g, before = t.slice(Math.max(0, p.i - 160), p.i), after = t.slice(p.i, p.i + 260);
    const fl = [...before.matchAll(FL)].filter(x => !BAD.test(x[1])).pop() || [...after.matchAll(FL)].find(x => !BAD.test(x[1]));
    const dt = after.match(DATE_RE) || [...before.matchAll(new RegExp(DATE_RE.source, 'gi'))].pop();
    const tms = [...after.slice(0, 200).matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\s*([ap]\.?m\.?)?/gi)].map(x => ampm(x[1], x[2], x[3]));
    if (!fl && !tms.length && !dt) continue;
    out.push({ type: 'flight', no: fl ? fl[1] + ' ' + fl[2] : '', from: p.a, to: p.b, date: toISO(dt?.[1]), dep: tms[0] ?? null, arr: tms[1] ?? null, mins: tms.length > 1 && tms[1] > tms[0] ? tms[1] - tms[0] : null });
  }
}
// airports: open dataset (IATA code → name, city, coordinates), loaded only when needed
let AIRPORTS = null;
async function airport(code) {
  if (!code) return null;
  if (!AIRPORTS) { try { const txt = await (await fetchT('https://cdn.jsdelivr.net/gh/jpatokal/openflights@master/data/airports.dat', 20000)).text(); AIRPORTS = {};
      txt.split('\n').forEach(l => { const c = l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x => x.replace(/^"|"$/g, '')); if (c[4] && c[4].length === 3) AIRPORTS[c[4]] = { name: c[1], city: c[2], country: c[3], lat: +c[6], lng: +c[7] }; }); } catch (e) { AIRPORTS = {}; } }
  if (/^[A-Z]{3}$/.test(code) && AIRPORTS[code]) return { ...AIRPORTS[code], code };
  try { const r = await photon(code + ' airport', 1, '&osm_tag=aeroway:aerodrome'); return r[0] ? { name: r[0].name, city: r[0].sub.split(',')[0], lat: r[0].lat, lng: r[0].lng, code } : null; } catch (e) { return null; }
}
async function placeOf(q, tag) { try { const r = await photon(q, 1, tag ? '&osm_tag=' + tag : ''); return r[0] || null; } catch (e) { return null; } }
function cityNear(pt, km) { return cities().find(c => Core.hav(c, pt) < (km || 40) * 1000); }
async function ensureCity(pt, nameHint) {
  let c = cityNear(pt); if (c) return c;
  let r = null; try { const j = await (await fetchT(`https://photon.komoot.io/reverse?lang=en&lat=${pt.lat}&lon=${pt.lng}&layer=city`, 8000)).json(); const p = j.features?.[0]?.properties; if (p) r = { name: p.city || p.name, lat: pt.lat, lng: pt.lng, sub: p.country || '' }; } catch (e) {}
  if (r?.name) { const f = await placeOf(r.name, 'place:city'); if (f && Core.hav(f, pt) < 40000) r = f; }
  c = { id: 'c' + uid(), name: r?.name || nameHint || 'New city', sub: r?.sub || '', lat: r?.lat ?? pt.lat, lng: r?.lng ?? pt.lng, extent: r?.extent || null, nights: 2 };
  S.cities.push(c); if (!S.cur) S.cur = c.id; return c;
}
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5);
async function applyBookings(items) {
  const log = [];
  // hotels first: they decide cities, nights and dates
  const hotels = items.filter(x => x.type === 'hotel' && x.checkin).sort((a, b) => a.checkin < b.checkin ? -1 : 1);
  for (const h of hotels) {
    const g = await placeOf([h.name, h.addr || h.city].filter(Boolean).join(', ')) || await placeOf(h.addr || h.city || h.name); if (!g) { log.push(`⚠️ Couldn't locate ${h.name}`); continue; }
    const c = await ensureCity(g, h.city); if (h.checkout) c.nights = Math.max(1, dayDiff(h.checkin, h.checkout));
    S.places = S.places.filter(p => !(p.type === 'base' && p.city === c.id));
    addPlace({ name: h.name, lat: g.lat, lng: g.lng, type: 'base', emoji: h.airbnb ? '🏡' : '🏠', city: c.id, booked: true, ...(h.airbnb ? { airbnb: true, addr: h.addr } : {}) }); log.push(`🏨 ${h.name} · ${c.name} · ${c.nights} night${c.nights > 1 ? 's' : ''}`);
  }
  if (hotels.length) { S.cities.sort((a, b) => { const ha = hotels.find(h => cityNear(S.places.find(p => p.type === 'base' && p.city === a.id) || a)?.id === a.id), hb = hotels.find(h => cityNear(S.places.find(p => p.type === 'base' && p.city === b.id) || b)?.id === b.id); return (ha?.checkin || '9') < (hb?.checkin || '9') ? -1 : 1; });
    S.settings.startDate = hotels[0].checkin; }
  // flights / trains: legs between trip cities, or the flight in / out
  for (const f of items.filter(x => x.type !== 'hotel')) {
    const isF = f.type === 'flight', A = isF ? await airport(f.from) : await placeOf(f.from, 'railway:station'), B = isF ? await airport(f.to) : await placeOf(f.to, 'railway:station');
    if (!B) { log.push(`⚠️ Couldn't place ${f.no || f.type} to ${f.to}`); continue; }
    const hubB = { name: B.name, addr: [B.city, B.country].filter(Boolean).join(', '), lat: B.lat, lng: B.lng }, hubA = A && { name: A.name, addr: [A.city, A.country].filter(Boolean).join(', '), lat: A.lat, lng: A.lng };
    const cb = cityNear(B, isF ? 70 : 25), ca = A && cityNear(A, isF ? 70 : 25), mode = isF ? 'flight' : f.type;
    const depT = f.dep != null ? Core.fmt(f.dep) : null, mins = f.mins && f.mins > 0 ? f.mins : (f.dep != null && f.arr != null && f.arr > f.dep ? f.arr - f.dep : null);
    if (cb && ca && cb.id !== ca.id) {
      S.legs[cb.id] = { ...(S.legs[cb.id] || {}), mode, dep: depT || MODES[mode].dep, dur: mins || r5(MODES[mode].dur(Core.hav(ca, cb) / 1000)), _m: mode, fromHub: hubA?.name, toHub: hubB.name, no: f.no, booked: true };
      S.hubs[ca.id + ':' + mode] = [hubA, ...(S.hubs[ca.id + ':' + mode] || []).filter(h => h.name !== hubA.name)].slice(0, 3); S.hubs[cb.id + ':' + mode] = [hubB, ...(S.hubs[cb.id + ':' + mode] || []).filter(h => h.name !== hubB.name)].slice(0, 3);
      log.push(`${MODES[mode].e} ${f.no || MODES[mode].n} · ${ca.name} → ${cb.name}${depT ? ' · ' + depT : ''}`);
    } else if (cb && cities()[0]?.id === cb.id && !ca) {
      S.inbound = { mode, no: f.no, fromName: A ? (A.city || A.name) : f.from, hub: hubB, date: f.arrDate || f.date, arr: f.arr ?? (f.dep != null && mins ? f.dep + mins : null), dep: f.dep };
      log.push(`🛬 ${f.no || 'Arrival'} lands ${hubB.name}${f.arr != null ? ' · ' + Core.fmt(f.arr) : ''}`);
    } else if (ca && cities()[cities().length - 1]?.id === ca.id && !cb) {
      S.outbound = { mode, no: f.no, toName: B.city || B.name, hub: hubA || hubB, date: f.date, dep: f.dep };
      log.push(`🛫 ${f.no || 'Departure'} home from ${hubA?.name || ca.name}${depT ? ' · ' + depT : ''}`);
    } else log.push(`ℹ️ ${f.no || mode} ${f.from}→${f.to} isn't between your trip's cities — add the city first`);
  }
  S.plans = null; save(); return log;
}
// ---- sheet UI ----
let found = [];
function openImport() {
  found = []; $('#impIn').innerHTML = `<h2>Import bookings</h2><p style="color:var(--soft);margin-top:-4px">Drop a confirmation email (.eml), calendar file (.ics) or paste the email text — flights, trains and hotels are added to your trip.</p>
    <label class="drop2" id="dropZone"><input type="file" id="impFile" accept=".eml,.ics,.html,.htm,.txt,message/rfc822,text/calendar" multiple hidden><b>📥 Choose or drop files</b><small>From Gmail: ⋮ → Download message · Outlook: Save as</small></label>
    <textarea class="input" id="impText" style="min-height:110px;padding:14px;margin-top:10px" placeholder="…or paste the email here"></textarea>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="cta ghost" id="impRead">Read it</button></div><div id="impOut"></div>
    <div style="margin-top:14px"><button class="cta" data-close>Done</button></div>`;
  $('#impSheet').classList.add('on');
  const read = async texts => { found = texts.flatMap(parseBookings); renderFound(); };
  $('#impFile').onchange = async e => read(await Promise.all([...e.target.files].map(f => f.text())));
  const dz = $('#dropZone'); dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = async e => { e.preventDefault(); dz.classList.remove('over'); read(await Promise.all([...e.dataTransfer.files].map(f => f.text()))); };
  $('#impRead').onclick = () => read([$('#impText').value]);
}
function renderFound() {
  const el = $('#impOut'); if (!found.length) { el.innerHTML = '<div class="warn" style="margin-top:12px">No bookings recognised. Try the original email file (.eml) — it carries the most detail.</div>'; return; }
  const ds = d => d ? new Date(d + 'T12:00:00Z').toLocaleDateString(LOC, { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
  el.innerHTML = '<div class="lbl">Found</div>' + found.map(x => x.type === 'hotel'
    ? `<div class="row"><div class="em">${x.airbnb ? '🏡' : '🏨'}</div><div class="mid"><b>${esc(x.name)}</b><small>${ds(x.checkin)} → ${ds(x.checkout)}${x.addr ? ' · ' + esc(x.addr) : ''}</small></div></div>`
    : `<div class="row"><div class="em">${MODES[x.type]?.e || '✈️'}</div><div class="mid"><b>${esc(x.no || MODES[x.type]?.n || 'Trip')} · ${esc(x.from || '?')} → ${esc(x.to || '?')}</b><small>${ds(x.date)}${x.dep != null ? ' · ' + Core.fmt(x.dep) : ''}${x.arr != null ? '–' + Core.fmt(x.arr) : ''}</small></div></div>`).join('')
    + `<button class="cta" id="impApply" style="margin-top:6px">Add ${found.length} to my trip</button><div id="impLog"></div>`;
  $('#impApply').onclick = async () => { if (!isPro()) { const left = Math.max(0, 3 - (S.impCount || 0)); if (!left) return openPaywall('import'); if (found.length > left) { found.splice(left); toast(`Added the first ${left} — unlimited import is part of Amova Pro`); } } S.impCount = (S.impCount || 0) + found.length; $('#impApply').disabled = true; $('#impApply').textContent = 'Adding…'; const log = await applyBookings(found);
    $('#impLog').innerHTML = log.map(l => `<div class="note" style="margin:6px 2px">${esc(l)}</div>`).join(''); $('#impApply').textContent = 'Added ✓'; toast('Bookings added to your trip'); };
}

// ================= AI ASSISTANT (the user's own Claude or ChatGPT) =================
// Uses the user's API key, stored only in this browser. The model reads the whole trip and answers with
// a short reply plus concrete edits that Amova applies (add / remove / move stops, meal picks, settings).
const AI_PROV = {
  claude: { name: 'Claude', models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'], labels: ['Sonnet · balanced', 'Opus · smartest', 'Haiku · fastest'], keyUrl: 'https://console.anthropic.com/settings/keys' },
  openai: { name: 'ChatGPT', models: ['gpt-5', 'gpt-5-mini'], labels: ['GPT-5 · smartest', 'GPT-5 mini · fastest'], keyUrl: 'https://platform.openai.com/api-keys' } };
const aiCfg = () => ({});   // personal Claude/ChatGPT keys removed 15 Dec 2026 (Hamid): Amova AI is built in
try { if (S && S.ai) S.ai = null; } catch (e) {}   // forget any key saved before
// Amova's own AI (on Amova's server) is built in; a traveller can still connect their own Claude or ChatGPT key, which then takes over.
let SRV_AI = false; const proNow = () => { try { return isPro(); } catch (e) { return false; } }, userAI = () => !!(aiCfg().key && aiCfg().prov), aiOn = () => userAI() || (SRV_AI && proNow()), aiLocked = () => !userAI() && SRV_AI && !proNow(), aiName = () => userAI() ? AI_PROV[aiCfg().prov].name : 'Amova AI';
setTimeout(() => apiFetch('/ai', {}, 8000).then(r => r.json()).then(j => { SRV_AI = !!j.enabled; if (j.trips) window.AITRIPS = j.trips; if (SRV_AI) { if (typeof refresh === 'function' && S.step !== 'go') refresh(false); } }).catch(() => {}), 400);
function tripContext() {
  const ctx = S.plans && S.matrix && S.planHash === planHash() ? buildCtx() : null, days = ctx ? buildDays() : [];
  return { trip: cities().map((c, i) => ({ city: c.name, nights: nightsOf(c), hotel: baseOf(c.id)?.name || null })), startDate: S.settings.startDate,
    preferences: { pace: S.settings.pace, stamina: S.settings.stamina, food: S.settings.foods || [], travel: S.settings.mode, dayStarts: S.settings.dayStart, dayEnds: S.settings.dayEnd, memory: memForAI(), days: S.settings.chrono || 'either', crowds: S.settings.crowds || 'fine', evenings: S.settings.nightlife || 'either', travellers: famForAI(), budget: +S.settings.budget ? { total: +S.settings.budget, currency: myCurrency(), estimated: tripCosts().total } : null, style: S.settings.style || 'comfort' },
    viewing: { step: S.step, city: cur()?.name, day: S.step === 'plan' ? planDay + 1 : null },
    days: ctx ? days.map((d, di) => ({ day: di + 1, date: d.date, city: dayCity(di).name, schedule: (daySim(ctx, days, di).sim.ev || []).filter(e => e.type === 'visit' || e.type === 'break' || isMeal(e.type)).map(e => e.type === 'visit' ? `${Core.fmt(e.start)} ${S.places[e.idx].name} (${S.places[e.idx].duration} min)` : `${Core.fmt(e.start)} ${e.type}${pickFor(di, e, PL().days[di]) ? ' at ' + pickFor(di, e, PL().days[di]).name : ''}`) })) : [],
    picked: stops().map(p => ({ name: p.name, city: cities().find(c => c.id === p.city)?.name, mustSee: p.priority === 'must' })),
    notScheduled: S.plans ? PL().unassigned.map(id => pById(id)?.name).filter(Boolean) : [] };
}
const AI_SYS = `You are Amova's travel planner, inside a trip-planning app. You see the user's whole trip as JSON. Help warmly and concisely, like an expert local friend.
Use preferences.memory (what Amova knows about this traveller) and preferences.budget in every suggestion; keep the trip inside the budget when one is set.
If preferences.travellers lists children or anyone with needs, suggest places and timings that work for all of them (age-appropriate sights, playgrounds, short walks, step-free routes, nap time, early dinners). Never assume anything from gender.
Reply ONLY with JSON: {"reply": "1-4 short sentences for the user", "actions": [ ... ]}
Allowed actions (use real, currently operating places; use names a map search can find):
{"type":"add_place","name":"...","city":"...","day":N,"minutes":60,"category":"sight|museum|food|drinks|coffee|show|shopping|park|view","opens":"HH:MM optional"}
{"type":"remove_place","name":"..."}
{"type":"move_place","name":"...","day":N}
{"type":"set_meal","day":N,"meal":"lunch|dinner|coffee","name":"...","city":"..."}
{"type":"set_preference","key":"pace|stamina|dayStarts|dayEnds","value":"relaxed|balanced|packed | easy|moderate|strong | HH:MM"}
{"type":"remember","note":"a lasting travel preference the user just stated, max 15 words, no names or health details"}
{"type":"set_nights","city":"...","nights":N}  (change how long the trip stays in a city)
{"type":"add_city","name":"City, Country","nights":N,"after":"existing city"}  (add a city; or "before":"city" or "position":N; optional "places":["must-see"])
{"type":"remove_city","city":"..."}  (drop a city and its places from the trip)
{"type":"move_city","city":"...","after":"other city"}  (change the order; or "before" or "position")
{"type":"replace_city","city":"old city","name":"New City, Country","nights":N}  (swap one city for another)
{"type":"set_start","date":"YYYY-MM-DD"}  (move the whole trip to start on this date)
{"type":"set_travellers","count":N}
{"type":"rebuild"}  (re-plan all days from scratch)
{"type":"find_hotels","city":"...","near":"area or landmark, optional","max_per_night":N optional,"min_stars":N optional}  (where to stay: Amova fetches hotels with live prices for the trip's dates from its booking partners)
{"type":"find_tours","query":"sight, activity or interest","city":"..."}  (bookable tours, tickets, day trips from Viator and GetYourGuide)
{"type":"find_cars","from":"city or airport, optional","to":"optional, for one way"}  (rental cars for the trip's dates)
Days are 1-based. Only include actions when the user asked for a change or clearly wants one; otherwise "actions": []. Never invent bookings or prices: when the user asks where to stay, about hotels, tours, tickets, activities to book or a rental car, use the find_ action and Amova shows real options with booking links (you'll then be asked to pick the best).`;
// Amova AI works per named trip (100 requests each with Pro): before the first request a trip gets its name
const aiLeftTxt = () => S.aiLeft == null ? '' : `${S.aiLeft} of ${S.aiCap || 100} AI requests left for this trip`;
async function aiCall(history, sys) { sys = sys || AI_SYS;
  const c = aiCfg(), msgs = history.map(m => ({ role: m.role, content: m.content }));
  if (!userAI()) { if (!cities().length && !S.tripId) { S.tripId = 't' + uid(); S.created = Date.now(); save(); } else if (!S.tripId) { tlKeep(); }
    const r = await apiFetch('/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: sys, messages: msgs, trip: { id: S.tripId, name: tripName() } }) }, 60000);
    const j = await r.json().catch(() => ({})); if (r.status === 402) { openPaywall('ai'); throw new Error('Amova AI comes with Amova Pro'); }
    if (j.trips) window.AITRIPS = j.trips; if ('left' in j) { S.aiLeft = j.left; S.aiCap = j.cap || S.aiCap || 100; save(); $$('.aileft').forEach(x => x.textContent = aiLeftTxt()); if (j.left === 10) toast('10 Amova AI requests left for this trip'); }
    if (!r.ok) throw new Error(j.error || 'Amova AI is busy, try again'); return j.text || ''; }
  if (c.prov === 'claude') {
    const r = await fetchT('https://api.anthropic.com/v1/messages', 60000, { method: 'POST', headers: { 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: c.model || AI_PROV.claude.models[0], max_tokens: 1500, system: sys, messages: msgs }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'Claude error ' + r.status); return j.content?.map(x => x.text || '').join('') || '';
  }
  const r = await fetchT('https://api.openai.com/v1/chat/completions', 60000, { method: 'POST', headers: { Authorization: 'Bearer ' + c.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: c.model || AI_PROV.openai.models[0], messages: [{ role: 'system', content: sys }, ...msgs], response_format: { type: 'json_object' } }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'OpenAI error ' + r.status); return j.choices?.[0]?.message?.content || '';
}
const CAT_EMO = { sight: '🏰', museum: '🏛️', food: '🍽️', drinks: '🍷', coffee: '☕', show: '🎭', shopping: '🛍️', park: '🌳', view: '🌅' };
const findPlace = n => { n = (n || '').toLowerCase(); return S.places.find(p => p.type !== 'base' && p.name.toLowerCase() === n) || S.places.find(p => p.type !== 'base' && (p.name.toLowerCase().includes(n) || n.includes(p.name.toLowerCase()))); };
async function geoNear(name, cityName) { const c = cities().find(x => x.name.toLowerCase() === (cityName || '').toLowerCase()) || cur() || cities()[0];
  const r = await photon(name + (c ? ', ' + c.name : ''), 3, c ? `&lat=${c.lat}&lon=${c.lng}` : ''); const hit = r.find(x => !c || Core.hav(x, c) < 40000); return hit ? { ...hit, city: c } : null; }
const cityByName = n => { const k = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(',')[0].trim(), want = k(n); if (!want) return null;
  return cities().find(x => k(x.name) === want) || cities().find(x => want.includes(k(x.name)) || k(x.name).includes(want)) || cities().find(x => want.length > 3 && k(x.name).slice(0, 4) === want.slice(0, 4)) || null; };
async function aiApply(actions) {
  const done = []; let touched = new Set(), rebuild = false;
  for (const a of actions || []) {
    try {
      if (a.type === 'add_place') { const g = await geoNear(a.name, a.city); if (!g) { done.push(`⚠️ Couldn't find ${a.name} on the map`); continue; }
        const di = Math.max(0, Math.min(tripDates().length - 1, (+a.day || 1) - 1)), city = a.day ? dayCity(di) : g.city;
        addPlace({ name: a.name, lat: g.lat, lng: g.lng, duration: +a.minutes || 60, priority: 'must', emoji: CAT_EMO[a.category] || '📍', cat: a.category || '', open: a.opens || '', city: city.id });
        const p = S.places[S.places.length - 1]; if (a.day) { p.pin = di; touched.add(di); if (S.plans) PL().days[di].seq.push(p.id); } else rebuild = true; done.push(`➕ ${a.name}${a.day ? ' → day ' + a.day : ''}`); }
      else if (a.type === 'remove_place') { const p = findPlace(a.name); if (!p) continue; p.skip = true; p.pin = ''; if (S.plans) PL().days.forEach(d => { d.seq = d.seq.filter(x => x !== p.id); if (d.replan) d.replan.seq = d.replan.seq.filter(x => x !== p.id); }); if (S.plans && !PL().unassigned.includes(p.id)) PL().unassigned.push(p.id); done.push(`➖ ${p.name}`); }
      else if (a.type === 'move_place') { const p = findPlace(a.name), di = (+a.day || 1) - 1; if (!p || !S.plans || !PL().days[di]) continue; PL().days.forEach(d => d.seq = d.seq.filter(x => x !== p.id)); p.skip = false; p.pin = di; PL().days[di].seq.push(p.id); PL().unassigned = PL().unassigned.filter(x => x !== p.id); touched.add(di); done.push(`↪️ ${p.name} → day ${a.day}`); }
      else if (a.type === 'set_meal') { const di = (+a.day || 1) - 1; if (!S.plans || !PL().days[di]) continue; const ctx = buildCtx(), want = a.meal === 'coffee' ? 'break' : a.meal;
        const e = (daySim(ctx, buildDays(), di).sim.ev || []).find(x => x.type === want); if (!e) { done.push(`⚠️ No ${a.meal} slot on day ${a.day}`); continue; }
        const g = await geoNear(a.name, a.city || dayCity(di).name); if (!g) { done.push(`⚠️ Couldn't find ${a.name}`); continue; }
        const at = atPos(e, PL().days[di]), list = spotsFor(e, PL().days[di]) || []; const item = { name: a.name, lat: g.lat, lng: g.lng, kind: a.meal === 'coffee' ? 'cafe' : 'restaurant', cuisine: '', d: Core.hav(at, g), like: 0 };
        spotCache[e.type + '|' + at.lat.toFixed(4) + ',' + at.lng.toFixed(4)] = [item, ...list.filter(x => x.name !== a.name)]; S.picks[brkKey(di, e)] = a.name; done.push(`🍽️ ${a.meal} → ${a.name}`); }
      else if (a.type === 'set_preference') { const map0 = { dayStarts: 'dayStart', dayEnds: 'dayEnd' }, k = map0[a.key] || a.key;
        if (k === 'pace' && PACE[a.value]) { S.settings.pace = a.value; Object.assign(S.settings, PACE[a.value]); famLimits(); } else if (k === 'stamina' && STAMINA[a.value]) S.settings.stamina = a.value; else if ((k === 'dayStart' || k === 'dayEnd') && /^\d{1,2}:\d{2}$/.test(a.value)) S.settings[k] = a.value.padStart(5, '0'); else continue;
        rebuild = true; done.push(`⚙️ ${a.key} → ${a.value}`); }
      else if (a.type === 'set_nights') { const c = cityByName(a.city) || (cities().length === 1 ? cities()[0] : null);
        if (!c || !(+a.nights >= 1)) continue; c.nights = Math.min(30, Math.round(+a.nights)); rebuild = true; done.push(`🌙 ${c.name}: ${c.nights} night${c.nights > 1 ? 's' : ''}`); }
      // cities: add (at a position, with nights and must-see places), remove, move, or swap one city for another
      else if (a.type === 'add_city' || a.type === 'replace_city') {
        const old = a.type === 'replace_city' ? cityByName(a.city) : null; if (a.type === 'replace_city' && !old) { done.push(`⚠️ ${a.city || 'That city'} isn't on the trip`); continue; }
        const q = String(a.name || a.new_city || '').trim(); if (!q) continue;
        const r = (await photon(q, 1, '&layer=city&layer=state&layer=county&layer=district'))[0]; if (!r) { done.push(`⚠️ Couldn't find ${q} on the map`); continue; }
        if (cities().some(c => c !== old && Core.hav(c, r) < 20000)) { done.push(`⚠️ ${r.name} is already on the trip`); continue; }
        if (cities().length >= 12 && !old) { done.push('⚠️ A trip can have up to 12 cities'); continue; }
        const c = { id: 'c' + uid(), name: r.name, sub: r.sub || '', lat: r.lat, lng: r.lng, extent: r.extent || null, nights: Math.max(1, Math.min(30, Math.round(+a.nights || (old ? nightsOf(old) : 2)))) };
        if (old) { const i = cities().indexOf(old); S.cities.splice(i, 1, c); S.places = S.places.filter(p => p.city !== old.id); delete S.legs[old.id]; if (S.cur === old.id) S.cur = c.id; }
        else { const ref = a.after ? cityByName(a.after) : a.before ? cityByName(a.before) : null, pos = +a.position >= 1 ? Math.min(cities().length, Math.round(+a.position) - 1) : ref ? cities().indexOf(ref) + (a.after ? 1 : 0) : cities().length;
          S.cities.splice(pos, 0, c); if (!S.cur) S.cur = c.id; }
        for (const n of (a.places || []).slice(0, 8)) { try { const g = await geoNear(n, c.name); if (g) addPlace({ name: n, lat: g.lat, lng: g.lng, duration: 60, priority: 'must', emoji: '📍', city: c.id }); } catch (e) {} await sleep(120); }
        rebuild = true; done.push(old ? `🔁 ${old.name} → ${c.name} (${c.nights} night${c.nights > 1 ? 's' : ''})` : `🏙️ Added ${c.name}, ${c.nights} night${c.nights > 1 ? 's' : ''}, stop ${cities().indexOf(c) + 1} of ${cities().length}`); }
      else if (a.type === 'remove_city') { const c = cityByName(a.city || a.name); if (!c) { done.push(`⚠️ ${a.city || a.name || 'That city'} isn't on the trip`); continue; } if (cities().length === 1) { done.push('⚠️ That is the only city on the trip: set up a new trip instead'); continue; }
        S.cities = cities().filter(x => x !== c); S.places = S.places.filter(p => p.city !== c.id); delete S.legs[c.id]; if (S.cur === c.id) S.cur = cities()[0].id; rebuild = true; done.push(`🗑️ Removed ${c.name}`); }
      else if (a.type === 'move_city') { const c = cityByName(a.city || a.name); if (!c) { done.push(`⚠️ ${a.city || a.name || 'That city'} isn't on the trip`); continue; }
        const rest = cities().filter(x => x !== c), ref = a.after ? cityByName(a.after) : a.before ? cityByName(a.before) : null;
        const pos = +a.position >= 1 ? Math.min(rest.length, Math.round(+a.position) - 1) : ref && ref !== c ? rest.indexOf(ref) + (a.after ? 1 : 0) : -1; if (pos < 0) continue;
        rest.splice(pos, 0, c); S.cities = rest; rebuild = true; done.push(`↕️ ${c.name} is now stop ${pos + 1}`); }
      else if (a.type === 'remember') { if (memNote(a.note, 'said')) done.push('✨ Remembered: ' + String(a.note).slice(0, 60)); }
      else if (a.type === 'set_start') { if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || '') || a.date < isoDay(new Date())) continue; S.settings.startDate = a.date; rebuild = true; done.push(`📅 Starts ${a.date}`); }
      else if (a.type === 'set_travellers') { if (!(+a.count >= 1)) continue; S.settings.guests = Math.min(20, Math.round(+a.count)); done.push(`👥 ${S.settings.guests} travellers`); }
      else if (a.type === 'rebuild') rebuild = true;
    } catch (e) { done.push('⚠️ ' + (a.name || a.type) + ': ' + e.message); }
  }
  if (rebuild || !S.plans) { S.planHash = null; }
  else { await getMatrix(); for (const di of touched) await replanDay(di); S.planHash = planHash(); }
  save(); return done;
}
// ---- AI search in Explore: "romantic spots", "where locals eat", "rainy-day ideas" ----
const AI_FIND = `You recommend real, currently operating places for travellers. Reply ONLY with JSON: {"places":[{"name":"exact name a map search can find","why":"max 10 words","category":"sight|museum|food|drinks|coffee|show|shopping|park|view","minutes":60}]}. Give 6 places in or very near the given city, best first. If travellers include children or people with needs, every place must suit all of them.`;
async function aiFind(q) {
  const D = $('#qDrop'), c = cur(); D.innerHTML = `<div><small>${aiName()} is looking…</small></div>`; D.style.display = 'block';
  try { const raw = await aiCall([{ role: 'user', content: `City: ${c.name}. Traveller preferences: ${JSON.stringify({ food: S.settings.foods, pace: S.settings.pace, travellers: famForAI() })}. Already picked: ${stopsC().map(p => p.name).join(', ') || 'nothing'}. Request: ${q}` }], AI_FIND);
    const list = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).places || [];
    const geo = (await Promise.all(list.slice(0, 8).map(async (x, i) => { await sleep(i * 120); const g = await geoNear(x.name, c.name).catch(() => null); return g ? { ...x, lat: g.lat, lng: g.lng, sub: x.why } : null; }))).filter(Boolean);
    D._r = geo.map(x => ({ name: x.name, lat: x.lat, lng: x.lng, sub: x.why, dur: +x.minutes || 60, emoji: CAT_EMO[x.category] || '📍', cat: x.category }));
    D.innerHTML = D._r.length ? `<div style="font-size:12px;color:var(--soft);cursor:default">Suggested by ${aiName()}</div>` + D._r.map((x, i) => `<div data-i="${i}">➕ <b>${esc(x.name)}</b> <small>${esc(x.sub || '')}</small></div>`).join('') : '<div><small>No places found — try rephrasing.</small></div>';
  } catch (e) { D.innerHTML = `<div><small>⚠️ ${esc(e.message)}</small></div>`; }
}
// ---- chat sheet ----
let aiHist = [];
const ASK_TIPS = [['🛏️', 'Find us a well-located hotel'], ['🌿', 'Make day 2 more relaxed'], ['🎟️', 'Best tours to book here?'], ['🚗', 'We need a rental car'], ['🍷', 'A romantic dinner for our last night']];
function openAsk(prefill) {
  const c = aiCfg(), started = aiHist.some(m => m.show);
  $('#askIn').innerHTML = `<div class="askhead"><span class="askic orbic" aria-hidden="true">${aOrb(42)}</span><div class="askht"><h2>Ask Amova</h2><small>${aiOn() ? 'Your trip assistant' + (userAI() ? ' · ' + esc(c.model || AI_PROV[c.prov].models[0]) : '') : 'Not available right now'}${aiOn() && !userAI() && aiLeftTxt() ? ` · <span class="aileft">${aiLeftTxt()}</span>` : ''}</small></div><button class="askx" data-close aria-label="Close">×</button></div>
    ${aiOn() ? '' : aiLocked() ? `<div class="warn askwarn">✨ Planning by chat and voice comes with <b>Amova Pro</b>: say your trip and Amova plans it. <a href="#" data-pro-ai>See Amova Pro</a></div>` : `<div class="warn askwarn">Amova AI is not available right now. Please try again in a little while.</div>`}
    <div id="askLog" class="asklog${started ? '' : ' empty'}">${aiHist.filter(m => m.show).map(m => `<div class="msg ${m.role}">${m.html}</div>`).join('') || `<div class="askhello"><b>Where are we going?</b><span>Ask for changes, places, hotels or tours. Amova changes the plan for you.</span></div>`}</div>
    <div class="askbox${aiOn() ? '' : ' off'}"><textarea id="askQ" rows="1" placeholder="Ask anything about your trip…" autocomplete="off" aria-label="Your question" ${aiOn() ? '' : 'disabled'}></textarea>
      <div class="askacts">${SpeechRec && aiOn() ? '<button class="askmic" id="askMic" aria-pressed="false" aria-label="Speak your question"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg></button>' : ''}<button class="asksend" id="askGo" aria-label="Send" ${aiOn() ? '' : 'disabled'}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button></div></div>
    <div class="asktips${started ? ' row' : ''}" aria-label="Try asking">${ASK_TIPS.map(([e, t]) => `<button class="asktip" data-tip="${t}"><span aria-hidden="true">${e}</span>${t}</button>`).join('')}</div>`;
  $('#askSheet').classList.add('on'); const q = $('#askQ'); if (prefill) q.value = prefill; setTimeout(() => q?.focus(), 100);
  const grow = () => { q.style.height = 'auto'; q.style.height = Math.min(q.scrollHeight, 140) + 'px'; $('#askGo')?.classList.toggle('ready', !!q.value.trim()); }; q.oninput = grow; grow();
  $('#askConn') && ($('#askConn').onclick = e => { e.preventDefault(); $('#askSheet').classList.remove('on'); openAIConnect('claude'); });
  $('#askMic') && ($('#askMic').onclick = askMic); $('#askGo').onclick = askSend; q.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askSend(); } };
  $$('#askIn [data-tip]').forEach(b => b.onclick = () => { q.value = b.dataset.tip; askSend(); });
}
async function askSend() {
  const q = $('#askQ').value.trim(); if (!q || !aiOn()) return; $('#askQ').value = '';
  const ctxMsg = `Current trip (JSON):\n${JSON.stringify(tripContext())}\n\nUser: ${q}`;
  aiHist.push({ role: 'user', content: ctxMsg, html: esc(q), show: true }); openAskLog(); const log = $('#askLog'); log.insertAdjacentHTML('beforeend', '<div class="msg assistant typing">Thinking…</div>'); log.scrollTop = 1e9; const ao = $('#askIn .askic .aorb'); if (ao) ao.dataset.state = 'think';
  try {
    const raw = await aiCall(aiHist.slice(-10)).finally(() => { if (ao) ao.dataset.state = 'rest'; }); let out; try { out = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (e) { out = { reply: raw, actions: [] }; }
    const acts = Array.isArray(out.actions) ? out.actions : [], finds = acts.filter(a => /^find_(hotels|tours|cars)$/.test(a?.type));
    const done = await aiApply(acts.filter(a => !finds.includes(a))); aiHist.push({ role: 'assistant', content: raw, html: esc(out.reply || '') + (done.length ? `<div class="aidone">${done.map(esc).join('<br>')}</div>` : ''), show: true });
    if (finds.length) { openAskLog(); $('#askLog').insertAdjacentHTML('beforeend', '<div class="msg assistant typing">Checking Amova\'s booking partners…</div>'); $('#askLog').scrollTop = 1e9; await aiBook(finds); }
    if (done.length) { toast('Plan updated'); if (S.step === 'plan') renderPlan(false); else refresh(false); renderFoot(); }
  } catch (e) { aiHist.push({ role: 'assistant', content: '{"reply":"(error)","actions":[]}', html: '⚠️ ' + esc(e.message), show: true }); }
  openAskLog();
}
// ---- Voice: talk to Amova. Hands-free conversation: listen → the connected AI understands it, sets the trip up or changes it → Amova
// re-plans → the answer is spoken → listen again. With ChatGPT connected, ChatGPT also turns speech into text (OpenAI transcription, the user's
// own key). Claude's API takes no audio, so with Claude the browser's own speech service writes the words down and Claude does the rest.
// Amova's server never receives the audio or what was said.
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const BRIEF_SYS = `You turn a traveller's spoken trip description into settings for Amova, a day-by-day trip planner. The text is a speech transcript and may have recognition errors: read it charitably.
Reply ONLY with JSON:
{"reply":"1-2 short spoken sentences in the traveller's language: what you set up, then one useful follow-up question (for example about hotels or a must-see); or one short question if the trip can't be planned yet. No lists, no symbols.",
 "ready":true,
 "startDate":"YYYY-MM-DD or null (resolve phrases like 'next May' or 'in two weeks' against today; never in the past)",
 "travellers":N or null,
 "cities":[{"city":"City, Country","nights":N,"mustSee":["real sights or experiences named or clearly implied, max 8"]}],
 "pace":"relaxed|balanced|packed or null",
 "stamina":"easy|moderate|strong or null",
 "modes":["walk","metro","bus","taxi","uber","drive"] or null,
 "foods":["local","seafood","italian","asian","veg","vegan","halal","street","fine","sweet"] or null,
 "dayStart":"HH:MM or null","dayEnd":"HH:MM or null",
 "hotel":{"minStars":N or null,"maxPerNight":N or null,"near":"area or landmark or null"},
 "budget":N or null (the whole trip, in the traveller's currency),
 "remember":["lasting travel preferences the traveller stated (not trip facts), max 15 words each, no names or health details"],
 "style":"budget|comfort|luxury or null",
 "chrono":"early|late or null (morning person or night owl)","crowds":"avoid or null","nightlife":"out|quiet or null",
 "tours":["activities to book, max 2"],
 "car":true|false}
Rules: cities in travel order; if only a country or region is given, choose 1-4 well-matched cities and split the nights sensibly; if only a total length is given, split it across cities; default nights 3. Leave a field null when the traveller said nothing about it. Set "ready":false (and cities []) only when no destination at all can be inferred; then the reply asks one short question. Use real places a map search can find.`;
const VOICE_EDIT = () => AI_SYS + `\n\nThis turn is SPOKEN: the user's words are a speech transcript (read them charitably) and your "reply" is read aloud, so keep it to 1-2 short sentences in the user's language, with no lists, symbols or emoji; end with a short follow-up question when useful.
If the user describes a different trip (other destinations or dates than the current trip, or asks to start over), reply ONLY with {"new_trip": true}.
If the user is finished (says thanks, goodbye, that's all), reply with {"reply": "a short goodbye", "actions": [], "end": true}.`;
const V = { on: false, phase: 'idle', rec: null, mr: null, stream: null, ac: null, idle: 0, hist: [] };
const vEngine = () => !aiOn() ? '' : aiCfg().prov === 'openai' && window.MediaRecorder && navigator.mediaDevices?.getUserMedia ? 'openai' : SpeechRec ? 'browser' : '';
const vLang = () => ({ en: navigator.language?.startsWith('en') ? navigator.language : 'en-US', fr: 'fr-FR', es: 'es-ES', fa: 'fa-IR', ar: 'ar-SA' })[LANG] || 'en-US';
// ---- Amova AI orb: the living aurora logo used for Talk to Amova and Ask Amova ----
function aOrb(sz, st) { return `<span class="aorb" data-state="${st || 'rest'}" style="width:${sz}px;height:${sz}px" aria-hidden="true"><svg viewBox="0 0 400 400" width="${sz}" height="${sz}"><g class="halo"><circle cx="200" cy="200" r="150" fill="#30d5c8" opacity=".35" filter="url(#aoG)"/></g><g class="body"><circle cx="200" cy="200" r="132" fill="#0F4C52"/><g clip-path="url(#aoC)" filter="url(#aoB)"><g class="b1"><path fill="#30d5c8" d="M120 150 C150 96 230 104 250 150 C268 196 200 226 160 214 C120 202 98 186 120 150Z"/></g><g class="b2"><path fill="#0F7A74" d="M210 190 C250 160 310 196 296 244 C282 290 226 296 204 262 C186 236 182 210 210 190Z"/></g><g class="b3"><path fill="#EE6A50" opacity=".9" d="M150 250 C176 226 230 236 236 270 C242 306 196 322 166 308 C138 294 128 270 150 250Z"/></g></g><circle class="core" cx="200" cy="200" r="34" fill="#fff" opacity=".22" filter="url(#aoB)"/><circle cx="200" cy="200" r="128" fill="url(#aoL)"/><circle cx="200" cy="200" r="131" fill="none" stroke="url(#aoR)" stroke-width="5"/></g><g class="ring"><circle cx="200" cy="200" r="152" fill="none" stroke="#8fd9cf" stroke-width="8" stroke-linecap="round" stroke-dasharray="120 840"/></g></svg></span>`; }
{ const h = document.getElementById('vorbHome'); if (h) h.innerHTML = aOrb(44); }
const MIC_SVG = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>';
function openVoice() {
  const m = vEngine(), P = aiOn() ? aiName() : '';
  $('#voiceIn').innerHTML = `<h2>Talk to Amova</h2>
    <p class="vhint">${cities().length ? 'Ask for changes out loud: “make Porto four nights”, “add a food tour”, “find hotels under 200”.' : 'Say where and when, who\'s coming, how you like to travel and what you love. Amova sets it all up, plans every day and answers you.'}</p>
    ${aiOn() ? '' : aiLocked() ? `<div class="warn" style="background:rgba(15,122,116,.07);color:var(--ink);border-color:rgba(15,122,116,.18)">✨ Planning by chat and voice comes with <b>Amova Pro</b>: say your trip and Amova plans it. <a href="#" data-pro-ai>See Amova Pro</a></div>` : `<div class="warn" style="background:rgba(27,156,148,.07);color:var(--ink);border-color:rgba(27,156,148,.15)">Amova AI is not available right now. Please try again in a little while.</div>`}
    <div class="vmicwrap">${m ? `<button class="vmic orbmic" id="vMic" aria-pressed="false" aria-label="Start talking">${aOrb(120)}</button>` : ''}
    <small id="vState" role="status" aria-live="polite">${!aiOn() ? '' : m ? 'Tap and talk. Amova answers and keeps listening.' : 'Voice isn\'t available in this browser. Type below.'}</small></div>
    <div class="vlog" id="vLog" aria-live="polite"></div><div class="vlive" id="vLive"></div>
    <div class="askrow" style="margin-top:10px"><input class="input" id="vText" placeholder="Or type here" autocomplete="off" ${aiOn() ? '' : 'disabled'}><button class="cta" id="vGo" style="width:auto;padding:0 16px" ${aiOn() ? '' : 'disabled'}>Send</button></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="cta ghost" id="vClose">Close</button></div>
    <small class="vpriv">${m === 'openai' ? 'ChatGPT turns your voice into text and plans with your own key.' : m === 'browser' ? `Your browser turns your voice into text; ${P} understands it and plans, with your own key.` : ''} ${aiOn() ? 'Amova\'s server never receives your voice or your words.' : ''}</small>`;
  $('#voiceSheet').classList.add('on'); vDrawLog();
  $('#vMic') && ($('#vMic').onclick = () => V.on ? (V.phase === 'speaking' ? (speechSynthesis.cancel(), V.audio?.pause(), vListen()) : voiceEnd('Paused. Tap to talk again.')) : voiceStart());
  const send = () => { const t = $('#vText').value.trim(); if (!t) return; $('#vText').value = ''; vTurn(t); };
  $('#vGo').onclick = send; $('#vText').onkeydown = e => { if (e.key === 'Enter') send(); };
  $('#vClose').onclick = () => { voiceEnd(); $('#voiceSheet').classList.remove('on'); };
  $('#vConn') && ($('#vConn').onclick = e => { e.preventDefault(); $('#voiceSheet').classList.remove('on'); openAIConnect('claude'); });
  track('voice:open');
}
function vDrawLog() { const L = $('#vLog'); if (!L) return; L.innerHTML = V.hist.slice(-8).map(m => `<div class="msg ${m.who === 'you' ? 'user' : 'assistant'}">${esc(m.t)}</div>`).join(''); L.scrollTop = 1e9; }
function vState(phase, msg) { V.phase = phase; const b = $('#vMic'); if (b) { b.classList.toggle('on', phase === 'listening'); b.classList.toggle('busy', phase === 'thinking' || phase === 'speaking'); const o = b.querySelector('.aorb'); if (o) o.dataset.state = phase === 'listening' || phase === 'speaking' ? 'listen' : phase === 'thinking' ? 'think' : 'rest'; b.setAttribute('aria-pressed', V.on); b.setAttribute('aria-label', V.on ? (phase === 'speaking' ? 'Interrupt and talk' : 'Pause') : 'Start talking'); } if (msg != null && $('#vState')) $('#vState').textContent = msg; }
function voiceStart() { if (!vEngine()) return; V.on = true; V.idle = 0; try { speechSynthesis.getVoices(); } catch (e) {} track('voice:start'); vListen(); }
function voiceEnd(msg) { V.on = false; try { V.rec && V.rec.abort(); } catch (e) {} V.rec = null; if (V.mr && V.mr.state === 'recording') { V.mr._cancel = true; V.mr.stop(); } V.mr = null;
  try { V.audio?.pause(); } catch (e) {} if (V.stream) { V.stream.getTracks().forEach(t => t.stop()); V.stream = null; } if (V.ac) { V.ac.close().catch(() => {}); V.ac = null; } try { speechSynthesis.cancel(); } catch (e) {}
  const lv = $('#vLive'); if (lv) lv.textContent = ''; vState('idle', msg || 'Tap and talk. Amova answers and keeps listening.'); }
function vHeard(t) { t = (t || '').trim(); if (!V.on) return; if (!t) { if (++V.idle >= 3) return voiceEnd('Paused. Tap to talk again.'); return vListen(); } V.idle = 0; vTurn(t); }
function vListen() { if (!V.on) return; const lv = $('#vLive'); if (lv) lv.textContent = '';
  vState('listening', 'Listening…');
  if (vEngine() === 'browser') {
    const r = new SpeechRec(); V.rec = r; r.lang = vLang(); r.continuous = false; r.interimResults = true; let fin = '';
    r.onresult = e => { let inter = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t + ' '; else inter += t; } const l = $('#vLive'); if (l) l.textContent = (fin + inter).trim(); };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { V.rec = null; voiceEnd('Microphone blocked. Allow it in your browser settings, or type below.'); } };
    r.onend = () => { if (V.rec !== r) return; V.rec = null; if (V.on && V.phase === 'listening') vHeard(fin); };
    try { r.start(); } catch (e) { voiceEnd('Couldn\'t start the microphone.'); }
    return;
  }
  (async () => { try {
    if (!V.stream) V.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (!V.on) return; const mr = new MediaRecorder(V.stream), chunks = []; V.mr = mr; mr.ondataavailable = e => e.data.size && chunks.push(e.data);
    // stop after ~1.2 s of quiet once speech was heard (or 8 s of nothing, or 45 s in all)
    V.ac = V.ac || new (window.AudioContext || window.webkitAudioContext)(); const an = V.ac.createAnalyser(); V.ac.createMediaStreamSource(V.stream).connect(an); an.fftSize = 1024;
    const buf = new Uint8Array(an.fftSize), t0 = Date.now(); let spoke = 0, quiet = 0;
    const tick = () => { if (mr.state !== 'recording') return; an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; const rms = Math.sqrt(s / buf.length);
      const now = Date.now(); if (rms > 9) { spoke = spoke || now; quiet = 0; } else if (spoke) quiet = quiet || now;
      if ((spoke && quiet && now - quiet > 1200) || (!spoke && now - t0 > 8000) || now - t0 > 45000) { mr._spoke = !!spoke; mr.stop(); } else requestAnimationFrame(tick); };
    mr.onstop = async () => { if (mr._cancel || !V.on) return; V.mr = null; if (!mr._spoke) return vHeard('');
      vState('thinking', 'ChatGPT is listening back…');
      try { const fd = new FormData(); fd.append('file', new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), 'voice.' + (/mp4/.test(mr.mimeType) ? 'mp4' : 'webm')); fd.append('model', 'gpt-4o-mini-transcribe');
        const r = await fetchT('https://api.openai.com/v1/audio/transcriptions', 60000, { method: 'POST', headers: { Authorization: 'Bearer ' + aiCfg().key }, body: fd }), j = await r.json();
        if (!r.ok) throw new Error(j.error?.message || 'transcription ' + r.status); vHeard(j.text || '');
      } catch (e) { voiceEnd('⚠️ ' + e.message); } };
    mr.start(); requestAnimationFrame(tick);
  } catch (e) { voiceEnd('Microphone blocked. Allow it in your browser settings, or type below.'); } })();
}
function vSpeak(t, then) { const lv = $('#vLive'); if (lv) lv.textContent = '';
  if (t && V.on && isPro() && cloudSess() && !isNative() && t.length >= 20 && V.elOk !== false) { vState('speaking', 'Amova is answering… tap to interrupt'); let done = false; const fin = () => { if (done) return; done = true; V.audio = null; then && then(); };
    apiFetch('/guide/audio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t.replace(/[*_#•→]/g, ' ').slice(0, 1200), lang: LANG }) }, 30000)
      .then(async r => { if (!V.on) return fin(); if (!r.ok || !/audio/.test(r.headers.get('Content-Type') || '')) { V.elOk = false; return vSpeakDevice(t, then); } const a = new Audio(URL.createObjectURL(await r.blob())); V.audio = a; a.onended = fin; a.onerror = fin; a.play().catch(() => { V.audio = null; vSpeakDevice(t, then); }); })
      .catch(() => vSpeakDevice(t, then)); return; }
  vSpeakDevice(t, then); }
function vSpeakDevice(t, then) {
  if (!t || !window.speechSynthesis || !V.on) return then && then();
  vState('speaking', 'Amova is answering… tap to interrupt');
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t.replace(/[*_#•→]/g, ' ')); u.lang = vLang(); const vv = speechSynthesis.getVoices().filter(x => x.lang?.startsWith(u.lang.slice(0, 2)));
    u.voice = vv.find(x => /natural|neural|premium|enhanced|google/i.test(x.name)) || vv[0] || null; u.rate = 1.03; let done = false; const fin = () => { if (done) return; done = true; then && then(); };
    u.onend = fin; u.onerror = fin; speechSynthesis.speak(u); setTimeout(() => { if (!speechSynthesis.speaking) fin(); }, Math.max(4000, t.length * 90)); } catch (e) { then && then(); } }
async function vTurn(said) {
  if (!aiOn()) return; const P = aiName(); V.hist.push({ who: 'you', t: said }); vDrawLog(); try { V.rec && V.rec.abort(); } catch (e) {} V.rec = null;
  vState('thinking', `${P} is working on it…`); let reply = '', end = false;
  try {
    let fresh = !cities().length, o = null;
    if (!fresh) { const recent = V.hist.slice(-7, -1).map(m => (m.who === 'you' ? 'User: ' : 'Amova: ') + m.t).join('\n');
      const raw = await aiCall([{ role: 'user', content: `Today is ${isoDay(new Date())}.\nCurrent trip (JSON):\n${JSON.stringify(tripContext())}\n${recent ? '\nEarlier in this spoken conversation:\n' + recent + '\n' : ''}\nUser (spoken): ${said}` }], VOICE_EDIT());
      try { o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (e) { o = { reply: raw, actions: [] }; }
      if (o.new_trip) fresh = true; }
    if (fresh) { const r = await vBrief(said); reply = r; }
    else { const acts = Array.isArray(o.actions) ? o.actions : [], finds = acts.filter(a => /^find_(hotels|tours|cars)$/.test(a?.type)); end = !!o.end;
      const done = await aiApply(acts.filter(a => !finds.includes(a))); reply = String(o.reply || '');
      if (done.length) { toast('Plan updated'); if (S.step === 'plan') renderPlan(false); else refresh(false); renderFoot(); }
      aiHist.push({ role: 'user', content: 'User (spoken): ' + said, html: '🎙️ ' + esc(said), show: true }, { role: 'assistant', content: JSON.stringify({ reply, actions: acts }), html: esc(reply) + (done.length ? `<div class="aidone">${done.map(esc).join('<br>')}</div>` : ''), show: true });
      if (finds.length) { vState('thinking', 'Checking Amova\'s booking partners…'); await aiBook(finds.slice(0, 3)); reply += (reply ? ' ' : '') + 'The options are in Ask Amova.'; V.hist.push({ who: 'amova', t: reply, book: true }); }
    }
  } catch (e) { reply = 'Sorry, that didn\'t work: ' + e.message; }
  if (!V.hist.length || V.hist[V.hist.length - 1].t !== reply) V.hist.push({ who: 'amova', t: reply }); vDrawLog();
  if (V.hist[V.hist.length - 1].book && $('#vLog')) $('#vLog').insertAdjacentHTML('beforeend', '<button class="linkbtn" id="vBook">See the options</button>'), $('#vBook').onclick = () => { voiceEnd(); $('#voiceSheet').classList.remove('on'); openAsk(); openAskLog(); };
  if (end) { vSpeak(reply, () => voiceEnd('Paused. Tap to talk again.')); return; }
  if (V.on) vSpeak(reply, () => vListen()); else { vState('idle', 'Tap and talk. Amova answers and keeps listening.'); }
}
// a new trip from a spoken description: the AI fills in the settings, Amova builds and plans it; returns what to say back
async function vBrief(said) {
  const raw = await aiCall([{ role: 'user', content: `Today is ${isoDay(new Date())}. App language: ${AMOVA_LANGS[LANG]}. The traveller's current defaults: ${JSON.stringify({ pace: S.settings.pace, stamina: S.settings.stamina, modes: modes(), foods: S.settings.foods || [], travellers: pplCount(), who: famForAI(), style: S.settings.style || null, currency: myCurrency(), memory: typeof memForAI === 'function' ? memForAI() : [] })}.\n\nWhat the traveller said:\n"""${said.slice(0, 4000)}"""` }], BRIEF_SYS);
  const o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  if (!o.ready || !Array.isArray(o.cities) || !o.cities.length) return o.reply || 'Where would you like to go?';
  vState('thinking', 'Finding your cities on the map…');
  const geo = []; for (const c of o.cities.slice(0, 8)) { try { const r = (await photon(String(c.city), 1, '&layer=city&layer=state&layer=county&layer=district'))[0]; if (r) geo.push({ r, c }); } catch (e) {} await sleep(150); }
  if (!geo.length) return 'I couldn\'t find those places on the map. Which cities do you mean?';
  await applyTripSetup(o, geo);
  aiHist.push({ role: 'user', content: 'User (spoken): ' + said, html: '🎙️ ' + esc(said), show: true }, { role: 'assistant', content: JSON.stringify({ reply: o.reply || '', actions: [] }), html: esc(o.reply || 'Your trip is set up and planned day by day.'), show: true });
  return o.reply || 'Your trip is set up and planned day by day.';
}
// build a new trip from setup fields (from the voice brief or from Claude through the connector); geo = [{ r: photon result, c: { nights, mustSee } }]
async function applyTripSetup(o, geo) {
  if (cities().length) try { localStorage.setItem('roam_v2_backup', JSON.stringify(S)); } catch (e) {}
  S = freshTrip(); const st = S.settings;
  if (/^\d{4}-\d{2}-\d{2}$/.test(o.startDate || '') && o.startDate >= isoDay(new Date())) st.startDate = o.startDate;
  if (+o.travellers > 0 && !famParty(st).length) st.guests = Math.min(20, Math.round(+o.travellers));
  (Array.isArray(o.remember) ? o.remember : []).slice(0, 6).forEach(n => memNote(n, 'said'));
  if (+o.budget > 0) st.budget = Math.round(+o.budget); if (BSTYLE[o.style]) st.style = o.style;
  if (['early', 'late'].includes(o.chrono)) st.chrono = o.chrono; if (o.crowds === 'avoid') st.crowds = 'avoid'; if (['out', 'quiet'].includes(o.nightlife)) st.nightlife = o.nightlife;
  if (PACE[o.pace]) { st.pace = o.pace; Object.assign(st, dayBase({ ...st, pace: o.pace })); }
  if (STAMINA[o.stamina]) st.stamina = o.stamina;
  const md = (o.modes || []).filter(x => ['walk', 'metro', 'bus', 'taxi', 'uber', 'drive'].includes(x)); if (md.length) { st.modes = md; st.mode = md.includes('walk') || !md.includes('drive') && !md.includes('taxi') && !md.includes('uber') ? 'foot' : 'car'; }
  const fd = (o.foods || []).filter(x => FOODS.some(f => f[0] === x)); if (fd.length) st.foods = fd;
  for (const k of ['dayStart', 'dayEnd']) if (/^\d{1,2}:\d{2}$/.test(o[k] || '')) st[k] = o[k].padStart(5, '0');
  if (o.hotel && (+o.hotel.minStars || +o.hotel.maxPerNight)) { if (+o.hotel.minStars) PREF.hotel.stars = Math.min(5, +o.hotel.minStars); if (+o.hotel.maxPerNight) PREF.hotel.max = String(Math.round(+o.hotel.maxPerNight)); savePref(); }
  S.cities = geo.filter((g, i) => !geo.slice(0, i).some(h => Core.hav(h.r, g.r) < 20000)).map(({ r, c }) => ({ id: 'c' + uid(), name: r.name, sub: r.sub || '', lat: r.lat, lng: r.lng, extent: r.extent || null, nights: Math.max(1, Math.min(30, Math.round(+c.nights || 3))), _must: (c.mustSee || []).slice(0, 8) }));
  S.cur = S.cities[0].id; if ($('#vState')) vState('thinking', 'Adding the places you mentioned…');
  for (const c of S.cities) { for (const n of c._must) { try { const g = await geoNear(n, c.name); if (g) addPlace({ name: n, lat: g.lat, lng: g.lng, duration: 60, priority: 'must', emoji: '📍', city: c.id }); } catch (e) {} await sleep(120); } delete c._must; }
  famLimits(st); saveNow(); track('voice:plan'); go('plan');
}
// dictation in Ask Amova
function askMic() { const b = $('#askMic'), q = $('#askQ'); if (!SpeechRec || !b) return; if (b._r) { b._r.stop(); return; }
  const r = new SpeechRec(); r.lang = vLang(); r.interimResults = true; const base = q.value ? q.value + ' ' : '';
  r.onresult = e => { q.value = base + [...e.results].map(x => x[0].transcript).join(''); }; r.onend = () => { b._r = null; b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); if (q.value.trim()) askSend(); };
  b._r = r; b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); try { r.start(); } catch (e) { b._r = null; b.classList.remove('on'); } }
$('#voiceOpen').onclick = () => openVoice(); $('#destMic').onclick = () => openVoice(); $('#tripCards').onclick = e => { const b = e.target.closest('[data-topen]'); if (b) tlOpen(b.dataset.topen); };

// Premium pass (Dec 2026): the interface's emoji become thin line icons, like Airbnb's. Content stays the same; only the glyph changes.
(() => {
  const P = {
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    car: '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M3 12h18"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    warn: '<path d="M12 3.5 22 20H2z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6-2.5-2.5 1-4.5 3 2.5 2.5 1M9.5 8.5 7 12"/>',
    train: '<rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M9 20l-2 2M15 20l2 2"/><circle cx="9" cy="13" r=".6"/><circle cx="15" cy="13" r=".6"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
    bus: '<rect x="4" y="3.5" width="16" height="14" rx="2.5"/><path d="M4 11h16M7.5 20.5v-3M16.5 20.5v-3"/><circle cx="8" cy="14.3" r=".6"/><circle cx="16" cy="14.3" r=".6"/>',
    bag: '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4.5h6V7M5 12.5h14"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
    coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3.5v2.5M12 3.5v2.5"/>',
    food: '<path d="M7 3v8M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 3c-2.2 1.6-2.4 6.4 0 8v10"/>',
    bed: '<path d="M3 19V7M3 13h18v6M21 19v-3a3 3 0 0 0-3-3h-7v0"/><circle cx="7" cy="10" r="1.7"/>',
    paw: '<circle cx="7" cy="9" r="1.6"/><circle cx="11" cy="6" r="1.6"/><circle cx="15" cy="6.5" r="1.6"/><circle cx="18" cy="10" r="1.6"/><path d="M8.5 17c0-2.5 2-5 4-5s4 2.5 4 5c0 1.5-1.2 2.5-2.5 2.5-1 0-1-.6-1.5-.6s-.5.6-1.5.6c-1.3 0-2.5-1-2.5-2.5z"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    child: '<circle cx="12" cy="9" r="3"/><path d="M6.5 21a5.5 5.5 0 0 1 11 0"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0M12 19.5h.01"/>',
    access: '<circle cx="11" cy="4.5" r="1.6"/><path d="M10 7.5v5.5h6l2 6"/><path d="M14 16.5A5 5 0 1 1 7.5 10"/>',
    wine: '<path d="M8 3h8c0 5-1.5 8-4 8s-4-3-4-8zM12 11v9M8.5 21h7"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    money: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.4-1-1.4-1.6-2.5-1.6-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.1 0-2.1-.6-2.5-1.6M12 6.5V8M12 16v1.5"/>',
    tree: '<path d="M12 21v-6"/><path d="M7 15h10a5 5 0 0 0-1-9.9A4.5 4.5 0 0 0 7.5 7 4 4 0 0 0 7 15z"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    landmark: '<path d="M3 21h18M5 21V10M19 21V10M9.5 21V10M14.5 21V10M2.5 10 12 4l9.5 6z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    print: '<path d="M7 8V3.5h10V8M6 17H4.5a1.5 1.5 0 0 1-1.5-1.5V11a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4.5a1.5 1.5 0 0 1-1.5 1.5H18"/><rect x="7" y="13.5" width="10" height="7" rx="1"/>',
    book: '<path d="M3 5.5A1.5 1.5 0 0 1 4.5 4H9a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H3zM21 5.5A1.5 1.5 0 0 0 19.5 4H15a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>',
    inbox: '<path d="M3 13.5h5l1.2 2.5h5.6l1.2-2.5h5"/><path d="M5.5 5h13L21 13.5V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    audio: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/>',
    case: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 12.5h18"/>',
    shop: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    rain: '<path d="M7 14.5a4 4 0 0 1-.4-8 6 6 0 0 1 11.5 1.6 3.5 3.5 0 0 1-.6 6.4z"/><path d="m8 17.5-1 2.5M12 17.5l-1 2.5M16 17.5l-1 2.5"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    map: '<path d="M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
    camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l2-3h4l2 3"/><circle cx="12" cy="13.5" r="3.5"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    palette: '<path d="M12 3a9 9 0 0 0 0 18c1.3 0 2-1 1.5-2.2-.6-1.4.4-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l2.5 2.5M15 8l2 2"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
    bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-8h5l3 8M10 8 8 5H6M12 16l3-8"/>',
    boat: '<path d="M3 17c1.5 1.5 3 2 4.5 2s3-1 4.5-1 3 1 4.5 1 3-.5 4.5-2M5 15l-1-4h16l-1 4M8 11V6h7l3 5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-2-3.5-6-3-5 0M12 8c2-3.5 6-3 5 0"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V13"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    hush: '<circle cx="12" cy="12" r="9"/><path d="M9 9.5h.01M15 9.5h.01M10 15.5h4M12 13v6"/>',
    family: '<circle cx="5.5" cy="9" r="2.4"/><path d="M1.8 20v-1.6a3.7 3.7 0 0 1 7.4 0V20"/><circle cx="18.5" cy="9" r="2.4"/><path d="M14.8 20v-1.6a3.7 3.7 0 0 1 7.4 0V20"/><circle cx="12" cy="5.2" r="1.8"/><path d="M9.6 13v-1a2.4 2.4 0 0 1 4.8 0v1"/>'   // two adults, the child between them and a little higher
  };
  const M = { '🕐':'clock','🕑':'clock','🕒':'clock','🕓':'clock','🕔':'clock','🕕':'clock','🕖':'clock','🕗':'clock','🕘':'clock','🕙':'clock','🕚':'clock','🕛':'clock','🕜':'clock','🕝':'clock','🕞':'clock','🕟':'clock','🕠':'clock','🕡':'clock','🕢':'clock','🕣':'clock','🕤':'clock','🕥':'clock','🕦':'clock','🕧':'clock','👨‍👩‍👧‍👦':'family','👨‍👩‍👧':'family','👨‍👩‍👦':'family','👪':'family','📍':'pin','🚗':'car','🚘':'car','🚕':'car','🚙':'car','🎉':'spark','✨':'spark','✈️':'plane','✈':'plane','🛫':'plane','🛬':'plane','⚠️':'warn','⚠':'warn','🏠':'home','🏡':'home',
    '🚶':'walk','🚆':'train','🚇':'train','🚄':'train','🚊':'train','🚋':'train','⭐':'star','🌟':'star','🚌':'bus','🚎':'bus','🧳':'bag','🎒':'bag','💳':'card','☕':'coffee','🍽️':'food','🍽':'food','🍝':'food','🍕':'food','🍔':'food','🥐':'food','🍦':'food','🍰':'food',
    '🏨':'bed','🛏️':'bed','🛏':'bed','🐾':'paw','🐕':'paw','🐈':'paw','🐶':'paw','🧑':'person','👤':'person','👨':'person','👩':'person','🧓':'person','🙂':'person','🧒':'child','👶':'child','👧':'child','👦':'child',
    '🎟️':'ticket','🎟':'ticket','🎭':'ticket','🎠':'ticket','🎡':'ticket','📶':'wifi','📡':'wifi','♿':'access','🍷':'wine','🍸':'wine','🍺':'wine','😴':'moon','🌙':'moon','💰':'money','💵':'money','💲':'money','🌳':'tree','🌿':'tree','🌲':'tree','🌷':'tree',
    '⛲':'drop','💧':'drop','🏰':'landmark','🏛️':'landmark','🏛':'landmark','⛪':'landmark','🕌':'landmark','🏯':'landmark','🗽':'landmark','✉️':'mail','✉':'mail','📧':'mail','🖨️':'print','🖨':'print','📖':'book','📚':'book','📥':'inbox','📨':'inbox',
    '🌅':'sun','☀️':'sun','☀':'sun','🌤️':'sun','⛅':'sun','🏖️':'sun','➕':'plus','✅':'check','☑️':'check','🧭':'compass','🎧':'audio','💼':'case','🛍️':'shop','🛒':'shop','📅':'cal','🗓️':'cal','📆':'cal','🧾':'receipt','🗑️':'trash','🗑':'trash',
    '🌧️':'rain','🌦️':'rain','☔':'rain','❄️':'snow','🔎':'search','🔍':'search','🗺️':'map','🗺':'map','📸':'camera','📷':'camera','❤️':'heart','❤':'heart','💛':'heart','🎨':'palette','🖼️':'palette','🌍':'globe','🌎':'globe','🌐':'globe','🎵':'music','🎶':'music',
    '🔑':'key','🔒':'lock','🔐':'lock','🔔':'bell','🔗':'link','📱':'phone','📞':'phone','🚲':'bike','🛴':'bike','⛴️':'boat','🚢':'boat','⛵':'boat','🎤':'mic','🎙️':'mic','⏰':'clock','🕐':'clock','⏱️':'clock','🎁':'gift','🏁':'flag','🚩':'flag','📤':'share','⚖️':'scale','⚖':'scale','⚡':'bolt','😄':'smile','😊':'smile','😀':'smile','🤫':'hush','🦁':'paw','🐘':'paw','🦒':'paw','🔭':'search','🔬':'search','🕯️':'food','🕯':'food','💑':'heart','🤝':'person','🎢':'ticket','🛝':'ticket','🏊':'drop','🌊':'drop','⛰️':'tree','⛰':'tree','🏔️':'tree','🎒':'bag' };
  const keys = Object.keys(M).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const RE = new RegExp('(' + keys.join('|') + ')\\uFE0F?', 'g'), TEST = new RegExp(RE.source);
  const svg = n => `<svg class="pi" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[n]}</svg>`;
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|SELECT|TITLE|NOSCRIPT|CODE|PRE|svg)$/i;
  function fix(root) {
    if (!root || root.nodeType === 3 && !TEST.test(root.nodeValue)) return;
    const base = root.nodeType === 3 ? root.parentNode : root; if (!base || !base.isConnected || (base.nodeType !== 1 && base.nodeType !== 9 && base.nodeType !== 11)) return;
    const w = document.createTreeWalker(base, NodeFilter.SHOW_TEXT, { acceptNode: t => {
      for (let p = t.parentNode; p && p !== document.body; p = p.parentNode) { if (SKIP.test(p.nodeName) || p.isContentEditable || p.classList?.contains('noicon') || p.classList?.contains('fav') || p.hasAttribute?.('data-ficon')) return NodeFilter.FILTER_REJECT; }
      return TEST.test(t.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; } });
    const L = []; while (w.nextNode()) L.push(w.currentNode);
    for (const t of L) { if (!t.parentNode) continue; const span = document.createElement('span'); span.className = 'pis';
      span.innerHTML = t.nodeValue.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(RE, (m, k) => svg(M[k] || M[k + '️'] || 'spark'));
      t.parentNode.replaceChild(span, t); }
  }
  let q = new Set(), raf = 0;
  const run = () => { raf = 0; const L = [...q]; q.clear(); L.forEach(fix); };
  try { new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') q.add(m.target); else m.addedNodes.forEach(n => q.add(n)); } if (!raf) raf = requestAnimationFrame(run); })
    .observe(document.body, { childList: true, subtree: true, characterData: true }); fix(document.body); } catch (e) {}
})();
// ---- AI booking: hotels, tours and rental cars from Amova's partners, recommended by the user's AI ----
// The AI asks for options (find_ actions); Amova fetches real ones (live prices from its server when the partner keys are set, dated partner links always),
// then the AI picks the best for this trip and says why. Every link is a partner link, so bookings earn Amova a commission.
const tripCity = n => { n = (n || '').toLowerCase(); return cities().find(c => c.name.toLowerCase() === n) || cities().find(c => n && (c.name.toLowerCase().includes(n) || n.includes(c.name.toLowerCase()))) || cur() || cities()[0] || null; };
async function aiFind(a) {
  if (a.type === 'find_hotels') { const c = tripCity(a.city); if (!c) return null; const st = stayOf({ city: c.id }); let at = c, nearName = '';
    if (a.near) { const g = await geoNear(a.near, c.name).catch(() => null); if (g) { at = g; nearName = a.near; } }
    let list = [], live = false;
    if (st.ci && st.co && navigator.onLine) try { const j = await (await fetchT(API + '/hotel-rates', 15000, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: at.lat, lng: at.lng, checkin: st.ci, checkout: st.co, adults: st.ad, currency: myCurrency(), country: (navigator.language || '').split('-')[1]?.toUpperCase() || '' }) })).json();
      live = !!j.enabled; const max = +a.max_per_night > 0 ? +a.max_per_night : Infinity, minS = +a.min_stars || 0;
      list = (j.hotels || []).filter(h => h.available && h.total / st.n <= max && (h.stars || 0) >= minS).map(h => ({ kind: 'hotel', name: h.name, stars: h.stars || 0, night: h.total / st.n, total: h.total, cur: h.cur || j.currency, refundable: !!h.refundable, km: Core.hav(at, h) / 1000, city: c.id }))
        .sort((x, y) => (y.stars * 2 - y.km - y.night / 100) - (x.stars * 2 - x.km - x.night / 100)).slice(0, 8); } catch (e) {}
    return { kind: 'hotels', city: c, near: nearName, live, list, links: compareLinks({ name: nearName || c.name, city: c.id }).slice(0, 4) }; }
  if (a.type === 'find_tours') { const c = tripCity(a.city), q = String(a.query || c?.name || '').slice(0, 120); if (!q) return null; let list = [], live = false;
    const qq = c && !q.toLowerCase().includes(c.name.toLowerCase()) ? q + ' ' + c.name : q;
    try { const r = await apiFetch('/tours?q=' + encodeURIComponent(qq) + '&cur=' + myCurrency(), {}, 10000); const j = r.ok ? await r.json() : {}; live = !!j.enabled; list = (j.tours || []).slice(0, 8).map(x => ({ kind: 'tour', ...x })); } catch (e) {}
    return { kind: 'tours', q: qq, live, list, links: tourLinks(qq).slice(0, 2) }; }
  if (a.type === 'find_cars') { const cfg = carCfg(), spot = n => { if (!n) return null; const L = carSpots(); return L.find(x => sameName(x.name, n) || (x.code && x.code.toLowerCase() === String(n).toLowerCase())) || { k: 'ai:' + n, name: String(n).slice(0, 80) }; };
    const c = { ...cfg, from: spot(a.from) || cfg.from, to: spot(a.to) || (a.from ? spot(a.from) : cfg.to) }; if (!c.from) return null;
    return { kind: 'cars', c, list: [], links: carLinks(c).filter(([n]) => n !== 'KAYAK') }; }
  return null;
}
const AI_PICK = `You are Amova's travel planner. You asked Amova's booking partners for options; here they are as JSON, each with an id. Pick the 2-3 that best fit this traveller and trip (location vs. the plan, value, rating, cancellation). Reply ONLY with JSON: {"reply":"1-3 short sentences","picks":[{"id":"h0","why":"max 12 words"}]}. Use only ids from the list.`;
function bookCard(x, why) { const lk = (n, u) => `<a class="mini" target="_blank" rel="noopener sponsored" href="${esc(u)}">${esc(n)} ↗</a>`;
  if (x.kind === 'hotel') return `<div class="aiopt">${why ? `<em>${esc(why)}</em>` : ''}<b>${esc(x.name)}</b> ${x.stars ? '<small>' + '★'.repeat(Math.round(x.stars)) + '</small>' : ''}<div class="hrate"><b>${money(x.night, x.cur)}</b> <span>per night</span> <small>· ${money(x.total, x.cur)} total · ${x.km < 1 ? Math.round(x.km * 1000) + ' m' : x.km.toFixed(1) + ' km'} away</small>${x.refundable ? ' <em>Free cancellation</em>' : ''}</div><div class="ra">${compareLinks({ name: x.name, city: x.city }).slice(0, 3).map(([n, u]) => lk(n, u)).join('')}</div></div>`;
  return `<div class="aiopt">${why ? `<em>${esc(why)}</em>` : ''}<a class="tour" target="_blank" rel="noopener sponsored" href="${esc(x.url)}">${x.img ? `<span class="ti" style="background-image:url('${esc(x.img)}')!important"></span>` : ''}<span class="tt"><b>${esc(x.title)}</b><small>${x.src === 'gyg' ? 'GetYourGuide' : 'Viator'}${x.rating ? ' · ★ ' + x.rating.toFixed(1) + (x.reviews ? ' (' + x.reviews + ')' : '') : ''}${x.price ? ' · from ' + money(x.price, x.cur) : ''}${x.dur ? ' · ' + esc(x.dur) : ''}</small></span></a></div>`; }
async function aiBook(finds) {
  const res = (await Promise.all(finds.slice(0, 3).map(a => aiFind(a).catch(() => null)))).filter(Boolean), items = {};
  res.forEach(r => r.list.forEach((x, i) => items[(x.kind === 'hotel' ? 'h' : 't') + Object.keys(items).length] = x));
  let reply = '', picks = [];
  if (Object.keys(items).length) try {
    const brief = Object.entries(items).map(([id, x]) => x.kind === 'hotel' ? { id, hotel: x.name, stars: x.stars, perNight: Math.round(x.night), currency: x.cur, freeCancellation: x.refundable, kmFromArea: +x.km.toFixed(1), city: cities().find(c => c.id === x.city)?.name }
      : { id, tour: x.title, rating: x.rating, reviews: x.reviews, fromPrice: x.price, currency: x.cur, duration: x.dur });
    const raw = await aiCall([{ role: 'user', content: `Trip (JSON): ${JSON.stringify(tripContext())}\n\nWhat the traveller asked: ${aiHist.filter(m => m.role === 'user').slice(-1)[0]?.html || ''}\n\nOptions (JSON): ${JSON.stringify(brief)}` }], AI_PICK);
    const o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); reply = String(o.reply || ''); picks = (o.picks || []).filter(p => items[p.id]).slice(0, 3);
  } catch (e) {}
  const picked = new Set(picks.map(p => p.id)); let html = reply ? `<p style="margin:0 0 8px">${esc(reply)}</p>` : '';
  for (const r of res) { const mine = Object.entries(items).filter(([, x]) => r.list.includes(x)), top = picks.filter(p => mine.some(([id]) => id === p.id)), rest = mine.filter(([id]) => !picked.has(id)).slice(0, Math.max(0, 3 - top.length));
    const head = r.kind === 'hotels' ? `🏨 Stays in ${esc(r.city.name)}${r.near ? ' near ' + esc(r.near) : ''}` : r.kind === 'tours' ? `🎟️ Tours and tickets: ${esc(r.q)}` : `🚗 Rental cars from ${esc(r.c.from.name)}${r.c.to && r.c.to.name !== r.c.from.name ? ' to ' + esc(r.c.to.name) : ''}`;
    html += `<div class="aibook"><b>${head}</b>${top.map(p => bookCard(items[p.id], p.why)).join('')}${rest.map(([, x]) => bookCard(x)).join('')}
      ${r.kind === 'cars' ? `<small>${esc(r.c.d1)} ${esc(r.c.t1)} to ${esc(r.c.d2)} ${esc(r.c.t2)}</small>` : !r.list.length && r.kind !== 'cars' ? `<small>${r.live ? 'Nothing matched exactly. Compare more:' : 'Compare live prices for your dates:'}</small>` : '<small>More options:</small>'}
      <div class="ra">${r.links.map(([n, u]) => `<a class="mini" target="_blank" rel="noopener sponsored" href="${esc(u)}">${esc(n)} ↗</a>`).join('')}</div></div>`; }
  track('ai:book');
  aiHist.push({ role: 'user', content: 'Amova showed the traveller these booking options: ' + res.map(r => r.kind + ' ' + (r.list.map(x => x.name || x.title).slice(0, 5).join(', ') || '(search links)')).join('; '), show: false },
    { role: 'assistant', content: JSON.stringify({ reply: reply || 'Here are options to book.', actions: [] }), html: html + AFF_NOTE, show: true });
}
function openAskLog() { const log = $('#askLog'); if (!log) return; log.classList.remove('empty'); $('#askIn .asktips')?.classList.add('row'); const q = $('#askQ'); if (q) { q.style.height = 'auto'; $('#askGo')?.classList.remove('ready'); } log.innerHTML = aiHist.filter(m => m.show).map(m => `<div class="msg ${m.role}">${m.html}</div>`).join(''); log.scrollTop = 1e9; }
function openAIConnect(prov) { if (!$('#aiForm')) return;
  const c = aiCfg(), P = AI_PROV[prov], on = c.prov === prov && c.key, other = !on && c.key ? AI_PROV[c.prov]?.name : '', n = $('#aiForm'); n.style.display = 'block'; n.className = 'note aiform';
  n.innerHTML = `<span>Paste an API key from <a href="${P.keyUrl}" target="_blank" rel="noopener">${P.keyUrl.replace('https://', '').split('/')[0]}</a>. It stays in this browser only and is sent only to ${P.name}.${other ? ` <b>Only one AI engine runs at a time — connecting ${P.name} disconnects ${other}.</b>` : ''} (A Claude.ai or ChatGPT Plus subscription can't be shared with other apps — an API key is how they allow it.)</span>
    <div class="frm" style="margin-top:10px"><label class="full">API key<input type="password" id="aiKey" placeholder="${prov === 'claude' ? 'sk-ant-…' : 'sk-…'}" value="${on ? '••••••••' + esc(c.key.slice(-4)) : ''}"></label>
    <div class="full"><div style="font-size:12px;font-weight:600;color:var(--soft);margin:2px 0 6px">Model</div><div class="pills" id="aiModels" style="display:flex;flex-wrap:wrap;gap:6px">${P.models.map((m, i) => `<button type="button" class="pill sm ${(on && c.model ? c.model : P.models[0]) === m ? 'on' : ''}" data-m="${m}">${esc(P.labels?.[i] || m)}</button>`).join('')}</div><input type="hidden" id="aiModel" value="${esc(on && c.model ? c.model : P.models[0])}"></div></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="mini teal" id="aiSave" style="flex:1;padding:10px">${on ? 'Update' : other ? 'Switch to ' + P.name : 'Connect'}</button>${on ? '<button class="mini" id="aiOff" style="padding:10px">Disconnect</button>' : ''}<button class="mini" id="aiTest" style="padding:10px">Test</button></div><div id="aiMsg" style="margin-top:8px"></div>`;
  $$('#aiModels [data-m]').forEach(b => b.onclick = () => { $('#aiModel').value = b.dataset.m; $$('#aiModels [data-m]').forEach(x => x.classList.toggle('on', x === b)); if (on) { S.ai = { ...S.ai, model: b.dataset.m }; save(); $('#aiMsg').innerHTML = `<span class="okc">Now using ${esc(b.textContent)}</span>`; } });
  $('#aiSave').onclick = () => { const k = $('#aiKey').value.trim(); const key = k.startsWith('••') ? c.key : k; if (!key) return toast('Paste a key first'); S.ai = { prov, key, model: $('#aiModel').value.trim() || P.models[0] }; save(); renderConn(); $('#aiMsg').innerHTML = `<span class="okc">Connected ✓</span> — your searches now run on ${P.name}${other ? ` (${other} disconnected)` : ''}.`; };
  if ($('#aiOff')) $('#aiOff').onclick = () => { S.ai = null; save(); renderConn(); $('#aiForm').style.display = 'none'; toast(P.name + ' disconnected'); };
  $('#aiTest').onclick = async () => { const k = $('#aiKey').value.trim(), old = S.ai; S.ai = { prov, key: k.startsWith('••') ? c.key : k, model: $('#aiModel').value.trim() || P.models[0] }; $('#aiMsg').textContent = 'Testing…';
    try { const r = await aiCall([{ role: 'user', content: 'Reply with {"reply":"ok","actions":[]}' }]); $('#aiMsg').innerHTML = /ok/i.test(r) ? '<span class="okc">Works ✓</span>' : 'Unexpected answer: ' + esc(r.slice(0, 80)); } catch (e) { $('#aiMsg').innerHTML = '<span style="color:#a33a36">' + esc(e.message) + '</span>'; }
    if (!old || old.key !== S.ai.key) S.ai = old; };
}
function renderConn() { if (!$('#aiState')) return; const c = aiCfg(), on = userAI(); $$('#aiPick [data-aip]').forEach(b => b.classList.toggle('on', on && b.dataset.aip === c.prov));
  $('#aiState').innerHTML = on ? `<span class="okc">Connected</span> — ${AI_PROV[c.prov].name} (${esc(c.model)}) powers your searches and Ask Amova.` : (SRV_AI ? '<span class="okc">Built in</span> — Amova AI plans with you, answers Ask Amova and Talk to Amova. Optional: use your own Claude or ChatGPT key instead.' : 'Not connected — pick Claude or ChatGPT. Until then, searches use Amova\'s built-in matching.'); if (!on) { $('#aiForm').innerHTML = ''; $$('#aiPick [data-aip]').forEach(x => x.classList.remove('sel')); } }
$('#aiPick') && ($('#aiPick').onclick = e => { const b = e.target.closest('[data-aip]'); if (!b) return; $$('#aiPick [data-aip]').forEach(x => x.classList.toggle('sel', x === b)); openAIConnect(b.dataset.aip); });

// ================= PLACE DETAILS (photos, ratings, reviews, price) =================
// Free data (OpenStreetMap) has names, cuisine and hours. Ratings, reviews, photos and price range come from
// Google Places when the user adds a Google Places API key in Settings (browser-direct, restricted to their site).
const gkey = () => (S.settings.gkey || '').trim();
const PRICE = { PRICE_LEVEL_FREE: 'Free', PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };
const G_FIELDS = 'places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.priceLevel,places.photos,places.reviews,places.primaryTypeDisplayName,places.currentOpeningHours.openNow,places.googleMapsUri,places.formattedAddress,places.websiteUri';
const gCache = {};
async function gNearby(pt, types, radius, max) {
  if (!gkey()) return [];
  const ck = types.join() + pt.lat.toFixed(4) + pt.lng.toFixed(4) + radius; if (gCache[ck]) return gCache[ck];
  const r = await fetchT('https://places.googleapis.com/v1/places:searchNearby', 12000, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': gkey(), 'X-Goog-FieldMask': G_FIELDS },
    body: JSON.stringify({ includedTypes: types, maxResultCount: max || 12, rankPreference: 'POPULARITY', languageCode: 'en', locationRestriction: { circle: { center: { latitude: pt.lat, longitude: pt.lng }, radius } } }) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'Google Places error');
  const items = (j.places || []).map(gItem);   // AT-22: photo links are fetched with the key in a header, so the key never sits in an image URL
  await Promise.all(items.map(async it => { const refs = it.photoRefs || []; delete it.photoRefs; it.photos = (await Promise.all(refs.slice(0, 2).map(n => fetchT(`https://places.googleapis.com/v1/${n}/media?maxWidthPx=640&skipHttpRedirect=true`, 8000, { headers: { 'X-Goog-Api-Key': gkey() } }).then(r => r.ok ? r.json() : null).then(x => x?.photoUri || null).catch(() => null)))).filter(Boolean); }));
  return gCache[ck] = items;
}
function gItem(p) { return { gid: p.id, name: p.displayName?.text, lat: p.location?.latitude, lng: p.location?.longitude, rating: p.rating || 0, reviewsN: p.userRatingCount || 0, price: PRICE[p.priceLevel] || '',
  photos: [], photoRefs: (p.photos || []).slice(0, 2).map(ph => ph.name),
  reviews: (p.reviews || []).slice(0, 3).map(v => ({ who: v.authorAttribution?.displayName || '', stars: v.rating || 0, text: v.text?.text || v.originalText?.text || '', when: v.relativePublishTimeDescription || '' })),
  type: p.primaryTypeDisplayName?.text || '', open: p.currentOpeningHours?.openNow, url: p.googleMapsUri || '', addr: p.formattedAddress || '', web: p.websiteUri || '', src: 'google' }; }
const stars = r => r ? `<span class="rt">★ ${r.toFixed(1)}</span>` : '';
const sameName = (a, b) => { const n = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); return n(a) && (n(a) === n(b) || n(a).includes(n(b)) || n(b).includes(n(a))); };

// ---- spot chooser (inside the panel so the map stays visible) ----
let spotView = null, spotList = [];
async function openSpot(key) { spotView = key; if (S.step !== 'plan') { planDay = +key.split(':')[0]; go('plan'); return; } renderPlan(false); $('#body').scrollTop = 0; }
async function renderSpot() {
  const key = spotView, di = +key.split(':')[0], ctx = buildCtx(), days = buildDays(), pd = PL().days[di];
  const e = (daySim(ctx, days, di).sim.ev || []).find(x => (x.type === 'break' || isMeal(x.type)) && brkKey(di, x) === key); if (!e) { spotView = null; return renderPlan(false); }
  spotAt = (() => { const d = new Date((days[di]?.date || new Date().toLocaleDateString('en-CA')) + 'T00:00:00'); d.setMinutes(Math.round(e.start)); return d; })();
  const at = atPos(e, pd), meal = isMeal(e.type), title = brkTitle(e), pk = pickFor(di, e, pd);
  $('#planOut').innerHTML = `<button class="back" id="spBack">‹ Day ${di + 1}</button><h2>${title} · ${Core.fmt(e.start)}</h2><p class="note" style="margin-top:-6px">Near ${esc(e.at === -1 ? 'your location' : S.places[e.at]?.name)} · ${Math.round(e.end - e.start)} min</p>
    <div id="spList">${'<div class="skel" style="height:120px;margin-bottom:10px"></div>'.repeat(3)}</div>`;
  $('#spBack').onclick = () => { spotView = null; clearMk('alt'); renderPlan(false); };
  $('#spKey') && ($('#spKey').onclick = ev => { ev.preventDefault(); $('#gear').click(); });
  // candidates: OpenStreetMap list + Google (merged by name), ranked by rating, reviews and distance
  let list = (spotsFor(e, pd) || []).map(x => ({ ...x }));
  try { const g = await gNearby(at, meal ? ['restaurant'] : ['cafe', 'coffee_shop', 'bakery', 'ice_cream_shop'], meal ? 700 : 500, 15);
    g.forEach(x => { const o = list.find(y => sameName(y.name, x.name)); if (o) Object.assign(o, x, { kind: o.kind }); else list.push({ ...x, kind: meal ? 'restaurant' : 'cafe', cuisine: x.type }); }); } catch (err) { toast('Google Places: ' + err.message); }
  list.forEach(x => { x.d = Core.hav(at, x); x.score = (x.rating || 0) * 2 + Math.log10(1 + (x.reviewsN || 0)) - x.d / 300 + (x.like || 0); });
  list = list.filter(x => x.d < 900).sort((a, b) => b.score - a.score).slice(0, 14); spotList = list;
  if (spotView !== key) return;
  $('#spList').innerHTML = list.length ? list.map((x, i) => spotCard(x, i, pk && sameName(pk.name, x.name))).join('') + `<button class="cta ghost" data-spi="none" style="margin-top:6px">Skip this ${meal ? 'meal' : 'break'}</button>` : '<p class="note">Nothing found nearby.</p>';
  $$('#spList .scard').forEach(c => { c.onmouseenter = () => hiSpot(+c.dataset.i); c.onmouseleave = () => hiSpot(-1); });
  fillStreetPhotos(list, '#spList');
  clearMk('alt'); spotPins = {};
  list.forEach((x, i) => { const m = addMk('alt', x.lat, x.lng, (x.rating ? x.rating.toFixed(1) : (meal ? '🍽️' : '☕')) + `<span class="plabel">${esc(x.name)}</span>`, 'hotel spin', '', () => { hiSpot(i, true); $(`.scard[data-i="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    if (m) { spotPins[i] = m; m.getElement().onmouseenter = () => hiSpot(i); m.getElement().onmouseleave = () => hiSpot(-1); } });
  fit(list.slice(0, 8).map(x => [x.lat, x.lng]).concat([[at.lat, at.lng]]), 17);
}
let spotPins = {};
function hiSpot(i, pan) { Object.entries(spotPins).forEach(([k, m]) => { const el = m.getElement(); el.classList.toggle('hl', +k === i); el.style.zIndex = +k === i ? 10 : ''; }); $$('.scard').forEach(c => c.classList.toggle('hov', +c.dataset.i === i));
  const x = spotList[i]; if (x && map && (pan || !map.getBounds().contains([x.lng, x.lat]))) map.easeTo({ center: [x.lng, x.lat], zoom: Math.max(map.getZoom(), 16), padding: pad(), duration: 500 }); }
// OpenStreetMap opening_hours → open now? (covers the common forms: "Mo-Fr 08:00-18:00; Sa 09:00-14:00; Su off", "24/7")
// street-level photos (Mapillary, free): picks the nearest photo whose camera faces the place
const MLY_TOKEN = '';
const mlyCache = {};
async function streetPhoto(x) {
  if (!MLY_TOKEN) return null; const k = x.lat.toFixed(5) + ',' + x.lng.toFixed(5); if (k in mlyCache) return mlyCache[k];
  const d = 0.0004, url = `https://graph.mapillary.com/images?access_token=${MLY_TOKEN}&fields=id,thumb_1024_url,compass_angle,computed_geometry,captured_at&bbox=${x.lng - d},${x.lat - d},${x.lng + d},${x.lat + d}&limit=30`;
  try { const j = await fetchT(url, 8000).then(r => r.json()), best = (j.data || []).map(im => { const c = im.computed_geometry?.coordinates; if (!c) return null; const p = { lat: c[1], lng: c[0] }, dist = Core.hav(p, x), b = brgDeg(p, x), off = Math.abs(((im.compass_angle - b + 540) % 360) - 180);
      return { u: im.thumb_1024_url, score: dist + off * 0.6 - (im.captured_at > Date.now() - 3 * 365 * 864e5 ? 10 : 0), dist, off }; }).filter(v => v && v.dist > 4 && v.dist < 45 && v.off < 50).sort((a, b) => a.score - b.score)[0];
    return (mlyCache[k] = best?.u || null); } catch (e) { return (mlyCache[k] = null); }
}
const brgDeg = (a, b) => { const r = Math.PI / 180, y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r), xx = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r); return (Math.atan2(y, xx) / r + 360) % 360; };
async function fillStreetPhotos(list, sel) {
  if (!MLY_TOKEN) return; await Promise.all(list.slice(0, 12).map(async (x, i) => { if (x.photos?.length || x.img) return; const u = await streetPhoto(x); if (!u) return; x.img = u;
    const el = document.querySelector(`${sel} [data-i="${i}"] .simg`); if (el) { el.style.setProperty('background-image', `url('${u}')`, 'important'); el.querySelectorAll('.hpinc,.haer').forEach(n => n.remove()); el.insertAdjacentHTML('beforeend', '<span class="haer">Street view</span>'); } }));
}
let spotAt = null; const spotTime = () => spotAt || new Date();
function openNow(oh, at) {
  if (!oh) return null; if (/24\/7/.test(oh)) return { open: true, txt: 'Open 24 hours' };
  const D = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], d = at || new Date(), today = D[d.getDay()], mins = d.getHours() * 60 + d.getMinutes(); let res = null;
  for (const rule of oh.split(';').map(x => x.trim()).filter(Boolean)) {
    const m = rule.match(/^((?:[A-Z][a-z](?:-[A-Z][a-z])?,?)+)?\s*(.*)$/); if (!m) continue; const days = m[1], times = m[2].trim();
    let applies = !days; if (days) for (const part of days.split(',')) { const [a, b] = part.split('-'); const ia = D.indexOf(a), ib = b ? D.indexOf(b) : ia, it = D.indexOf(today); if (ia < 0) continue; if (ia <= ib ? it >= ia && it <= ib : it >= ia || it <= ib) applies = true; }
    if (!applies) continue;
    if (/^off|closed/i.test(times)) { res = { open: false, txt: 'Closed today' }; continue; }
    const spans = [...times.matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)].map(t => [+t[1] * 60 + +t[2], (+t[3] * 60 + +t[4]) || 1440]); if (!spans.length) continue;
    const cur = spans.find(([a, b]) => b > a ? mins >= a && mins < b : mins >= a || mins < b), next = spans.find(([a]) => a > mins);
    res = cur ? { open: true, txt: 'Open · closes ' + Core.fmt(cur[1] % 1440) } : { open: false, txt: next ? 'Opens ' + Core.fmt(next[0]) : 'Closed now' };
  }
  return res;
}
const gmapsUrl = x => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.name + ' ' + x.lat.toFixed(5) + ',' + x.lng.toFixed(5))}`;
function spotCard(x, i, sel) {
  const img = x.photos?.[0] || x.img, bg = img ? `background-image:url('${esc(img)}')!important` : aerial(x.lat, x.lng, 19), rv = x.reviews?.[0];
  return `<div class="scard ${sel ? 'sel' : ''}" data-i="${i}"><div class="simg" style="${bg}">${img ? '' : '<span class="hpinc"></span><span class="haer">Aerial view</span>'}${x.photos?.length > 1 ? `<span class="pcount">${x.photos.length} photos</span>` : ''}</div>
    <div class="sb"><b>${esc(x.name)}</b><div class="smeta">${stars(x.rating)}${x.reviewsN ? `<span>(${x.reviewsN.toLocaleString()})</span>` : ''}${x.price ? `<span>· ${x.price}</span>` : ''}<span>· ${esc((x.type || x.cuisine || (x.kind === 'restaurant' ? 'Restaurant' : 'Café')).replace(/_/g, ' '))}</span></div>
    ${(() => { const oh = x.open != null && !spotAt ? { open: x.open, txt: x.open ? 'Open now' : 'Closed now' } : openNow(x.hours, spotTime(x)); return `<small>${walkMin(x.d)} min walk${oh ? ` · <span style="color:${oh.open ? '#0f7a5c' : '#a33a36'}">${esc(oh.txt)}</span>` : ''}</small>`; })()}
    ${[x.outdoor && '☀️ Terrace', x.vegan ? '🌱 Vegan options' : x.veg && '🥗 Vegetarian options', x.wifi && 'Wi-Fi', x.takeaway && 'Takeaway'].filter(Boolean).length ? `<div class="tags">${[x.outdoor && '☀️ Terrace', x.vegan ? '🌱 Vegan options' : x.veg && '🥗 Vegetarian options', x.wifi && 'Wi-Fi', x.takeaway && 'Takeaway'].filter(Boolean).map(t => `<span>${t}</span>`).join('')}</div>` : ''}
    ${rv?.text ? `<p class="rev">“${esc(rv.text.slice(0, 150))}${rv.text.length > 150 ? '…' : ''}” <span>— ${esc(rv.who)}${rv.stars ? ', ' + '★'.repeat(rv.stars) : ''}</span></p>` : ''}
    <div class="hbtns"><a class="mini" target="_blank" rel="noopener" href="${esc(x.url || gmapsUrl(x))}">★ Ratings & reviews ↗</a>${x.web ? `<a class="mini" target="_blank" rel="noopener" href="${esc(/^https?:/.test(x.web) ? x.web : 'https://' + x.web)}">Website ↗</a>` : ''}<button class="mini teal" data-spi="${i}">${sel ? 'Chosen ✓' : 'Choose'}</button></div></div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-spi]'); if (!b || !spotView) return;
  const key = spotView, di = +key.split(':')[0], pd = PL().days[di], ctx = buildCtx(), ev = (daySim(ctx, buildDays(), di).sim.ev || []).find(x => (x.type === 'break' || isMeal(x.type)) && brkKey(di, x) === key);
  if (b.dataset.spi === 'none') { S.picks[key] = 'none'; toast('Skipped'); }
  else { const x = spotList[+b.dataset.spi], at = atPos(ev, pd), ck = ev.type + '|' + at.lat.toFixed(4) + ',' + at.lng.toFixed(4);
    spotCache[ck] = [x, ...(spotCache[ck] || []).filter(y => !sameName(y.name, x.name))]; S.picks[key] = x.name; toast(`${x.name} chosen`); }
  save(); spotView = null; clearMk('alt'); renderPlan(false);
});
// ---- hotels: ratings, photos, reviews, price level from Google (when a key is set) ----
async function gHotels(cid) {
  const H = S.hotelBy?.[cid]; if (!gkey() || !H?.list?.length) return; const c = picksCentre();
  try { const g = await gNearby(c, ['lodging'], 2500, 20);
    g.forEach(x => { const h = H.list.find(y => sameName(y.name, x.name)); if (h) Object.assign(h, { rating: x.rating, reviewsN: x.reviewsN, price: x.price, reviews: x.reviews, gurl: x.url, img: h.img && !/arcgis/.test(h.img) ? h.img : (x.photos[0] || h.img), photos: x.photos });
      else H.list.push({ name: x.name, lat: x.lat, lng: x.lng, kind: 'hotel', stars: 0, rating: x.rating, reviewsN: x.reviewsN, price: x.price, reviews: x.reviews, gurl: x.url, img: x.photos[0] || '', photos: x.photos, area: (x.addr || '').split(',')[1]?.trim() || '', d: Core.hav(c, x), walk: Math.round(Core.hav(c, x) * 1.3 / 75), score: 0 }); });
    H.list.forEach(h => h.score = (h.stars || 0) * 1.5 + (h.rating || 0) * 1.5 + Math.log10(1 + (h.reviewsN || 0)) - (h.d || 0) / 400);
    H.list.sort((a, b) => b.score - a.score); save(); if (cur()?.id === cid && S.step === 'stay') { renderStay(); drawStay(); }
  } catch (e) { toast('Google Places: ' + e.message); }
}

// ================= place sheet & settings =================
function openPlace(id) { const p = pById(id); if (!p) return; const D = tripDates().length;
  $('#placeIn').innerHTML = `<h2>${p.emoji || '📍'} ${esc(p.name)}</h2><div class="frm">
   <label class="full">Name<input data-pf="name" value="${esc(p.name)}"></label>
   <label>Visit (min)<input type="number" step="15" min="10" data-pf="duration" value="${p.duration}"></label>
   <label>Priority<select data-pf="priority"><option value="must" ${p.priority === 'must' ? 'selected' : ''}>⭐ Must-see</option><option value="nice" ${p.priority !== 'must' ? 'selected' : ''}>Nice to have</option></select></label>
   <label>Opens<input type="time" data-pf="open" value="${p.open}"></label><label>Closes<input type="time" data-pf="close" value="${p.close}"></label>
   ${p.oh ? `<small class="full" style="color:var(--soft);font-size:12.5px;margin-top:-4px">Opening hours from OpenStreetMap: ${esc(p.oh)}</small>` : ''}
   <label>Ticket booked for<input type="time" data-pf="fixed" value="${p.fixed}"></label>
   <label>Only on<select data-pf="pin"><option value="">Any day</option>${Array.from({ length: D }, (_, i) => `<option value="${i}" ${String(p.pin) === String(i) ? 'selected' : ''}>Day ${i + 1} · ${dayShort(i)}</option>`).join('')}</select></label></div>
   ${p.type !== 'base' ? `<button class="cta ghost glisten" data-guide="${p.id}">🎧 <span>Listen to the audio guide</span></button>` : ''}
   <div class="tours"><span class="pl">Tickets and tours</span><div class="ra">${tourLinks(p.name + ' ' + (cities().find(c => c.id === p.city)?.name || '')).map(([n, u]) => `<a class="mini" target="_blank" rel="noopener sponsored" href="${u}">${n} ↗</a>`).join('')}</div>${affOn() ? AFF_NOTE : ''}</div>
   <div style="margin-top:16px"><button class="cta" data-close>Done</button></div>`;
  $('#placeIn').dataset.id = id; $('#placeSheet').classList.add('on'); }
$('#placeIn').addEventListener('change', e => { const f = e.target.dataset.pf; if (!f) return; const p = pById($('#placeIn').dataset.id); p[f] = e.target.type === 'number' ? +e.target.value : e.target.value; if (f === 'open' || f === 'close') delete p.ohAuto; save(); });
document.addEventListener('click', e => { const sh = e.target.closest('.sheet'); if (!sh) return; if (e.target === sh || e.target.closest('[data-close]')) { sh.classList.remove('on'); refresh(true); renderFoot(); } });
function renderPrefs() {
  renderAccount(); renderFamily();
  
  renderRem(); renderPro();
  const seg = (id, key, opts) => { $(id).innerHTML = opts.map(([k, n]) => `<button class="pill sm ${(S.settings[key] || opts[0][0]) === k ? 'on' : ''}" data-sv="${key}:${k}">${n}</button>`).join(''); };
  seg('#chronoPref', 'chrono', DAYPREF.chrono); seg('#crowdPref', 'crowds', DAYPREF.crowds); seg('#nightPref', 'nightlife', DAYPREF.nightlife);
  $('#stamPref').innerHTML = Object.entries(STAMINA).map(([k, v]) => `<button class="pill sm ${S.settings.stamina === k ? 'on' : ''}" data-stam="${k}" title="${esc(v.note)}">${v.n}</button>`).join('');
  { let n = $('#stamNote'); if (!n) { n = document.createElement('small'); n.id = 'stamNote'; n.style.cssText = 'display:block;color:var(--soft);margin:6px 4px 0'; $('#stamPref').after(n); } n.textContent = STAMINA[S.settings.stamina]?.note || ''; }
}
// ---- Amova Pro: paid on the web through Stripe payment links; the server records it against the signed-in account ----
// Until the payment links are filled in, every feature stays free (PAY.year empty = payments off).
const PLAN_PRICE = { year: '$39.99', pass: '$9.99', month: '$3.33' };   // 6 Dec 2026
const PAY = { year: 'https://buy.stripe.com/9B6aEXc7Ig1Ca1B3sc97G00', pass: 'https://buy.stripe.com/bJefZh0p0cPqgpZgeY97G01', portal: 'https://billing.stripe.com/p/login/9B6aEXc7Ig1Ca1B3sc97G00' };   // Amova Travel's own Stripe account (12 Dec 2026)
const payOn = () => !!PAY.year && !isNative();   // the iPhone app can't sell through Stripe (Apple's rules); a Pro account still unlocks there
const PRO_KEY = SKEY + '_pro', PRO_FEATS = { ai: 'Planning with Amova AI', trips: 'Keeping more than two trips', budfit: 'Fit my budget', checkai: 'The entry-rules check', guide: 'Unlimited audio guides', offline: 'Offline maps', live: 'Live editing together', calendar: 'Calendar sync', import: 'Unlimited booking import', costs: 'Trip cost breakdown and ways to save' };
function proState() { try { return JSON.parse(localStorage.getItem(PRO_KEY) || 'null') || {}; } catch (e) { return {}; } }
const isPro = () => !PAY.year || isNative() || (proState().until || 0) > Date.now();   // no paywall inside the iPhone app until App Store purchases exist (#14)
async function refreshPro() { if (!cloudSess()) return proState(); try { const r = await apiFetch('/me/pro', {}, 10000); if (r.status === 401) return proState(); if (!r.ok) return proState(); const j = await r.json(); localStorage.setItem(PRO_KEY, JSON.stringify({ ...j, at: Date.now() })); renderPro(); return j; } catch (e) { return proState(); } }
// Google's app reviewers must be able to test Calendar writing without paying: amovatravel.com/?review=<code> (code is in the verification reply; only its SHA-256 is here) unlocks calendar sync on that browser.
const REVIEW_KEY = SKEY + '_review', REVIEW_HASH = '232365fdcb79269f0f6a65f8c026d16070717242d1ded5e284e433f93b949496';
(async () => { try { const c = new URLSearchParams(location.search).get('review'); if (!c) return; const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(c.trim().toUpperCase())))].map(b => b.toString(16).padStart(2, '0')).join(''); if (h === REVIEW_HASH) { localStorage.setItem(REVIEW_KEY, '1'); toast('Review access on: Add to calendar is unlocked on this browser'); } } catch (e) {} })();
const reviewPass = () => { try { return localStorage.getItem(REVIEW_KEY) === '1'; } catch (e) { return false; } };
function needPro(feat) { if (isPro() || (feat === 'calendar' && reviewPass())) return true; openPaywall(feat); return false; }
const sessUid = () => { try { return decodeURIComponent(cloudSess().split('.')[0] || ''); } catch (e) { return ''; } };
function payUrl(kind) { const u = new URL(PAY[kind]), id = sessUid(); u.searchParams.set('client_reference_id', b64u(new TextEncoder().encode(id))); if (S.account?.email) u.searchParams.set('prefilled_email', S.account.email); return u.toString(); }
function openPaywall(feat) { const signed = !!cloudSess(), st = proState(), on = (st.until || 0) > Date.now(), cur = on ? (st.plan === 'pass' ? 'pass' : 'year') : 'free';
  const tick = t => `<li><span class="tk" aria-hidden="true">✓</span><span>${t}</span></li>`, dim = t => `<li class="no"><span class="tk" aria-hidden="true">–</span><span>Not included: ${t}</span></li>`;
  const btn = (k, label) => !payOn() ? '' : cur === k ? '<div class="tcur">Your plan</div>' : !signed ? `<button class="tbtn ${k === 'year' ? 'gold' : ''}" data-tsign>${label}</button>` : `<button class="tbtn ${k === 'year' ? 'gold' : ''}" data-buy="${k}">${label}</button>`;
  $('#proIn').innerHTML = `<div class="tiers-head"><span class="tspark" aria-hidden="true">✦</span><h2 class="prohead">Choose how you travel</h2>
      <p class="prosub">${feat && PRO_FEATS[feat] ? `<b>${esc(PRO_FEATS[feat])}</b> comes with Trip Pass and Pro.` : 'Plan for free. Add Amova AI, offline maps and guides when you travel.'}</p></div>
    <div class="tiers">
      <div class="tier ${cur === 'free' ? 'cur' : ''}"><div class="tname">Free</div><div class="tprice">$0<small>forever</small></div><p class="tsub">Plan every day by hand</p>
        <ul>${tick('Day-by-day plans, hours, rain-aware days')}${tick('Travelers, budget meter, checklist')}${tick('2 saved trips')}${tick('3 audio guides a day')}${dim('Amova AI')}${dim('Offline maps')}</ul>${cur === 'free' ? '<div class="tcur">Your plan</div>' : ''}</div>
      <div class="tier ${cur === 'pass' ? 'cur' : ''}"><div class="tname">Trip Pass</div><div class="tprice">${PLAN_PRICE.pass}<small>30 days</small></div><p class="tsub">One payment for one trip</p>
        <ul>${tick('<b>Amova AI</b> for your trip: 100 requests')}${tick('Offline maps and audio guides everywhere')}${tick('Live trip with companions, calendar sync')}${tick('Fit my budget, entry-rules check')}${tick('No renewal')}</ul>${btn('pass', 'Get a Trip Pass')}</div>
      <div class="tier best ${cur === 'year' ? 'cur' : ''}"><span class="tbadge">Best value</span><div class="tname">Pro · Annual</div><div class="tprice">${PLAN_PRICE.year}<small>a year</small></div><p class="tsub">About ${PLAN_PRICE.month} a month</p>
        <ul>${tick('<b>Amova AI</b> for 3 trips a month, 100 requests each')}${tick('Unlimited saved trips')}${tick('Everything in Trip Pass, all year')}${tick('Unlimited booking import')}${tick('Cancel any time')}</ul>${btn('year', 'Get Pro')}</div>
    </div>
    ${!payOn() ? `<div class="note" style="font-size:13.5px">Amova Pro is coming soon.</div>` : !signed ? `<div class="tsignbox" id="tSign" hidden><p>Sign in first, so your plan stays with your account on all your devices.</p>${signBtns()}</div>` : ''}
    <p class="protax">US dollars, plus sales tax where it applies. Paid securely through Stripe; Amova never sees your card.${on ? '' : ' Pro turns on within a minute of paying.'}</p>
    <div style="margin-top:12px"><button class="cta ghost" data-close>Not now</button></div>`;
  $('#proSheet').classList.add('on'); track('paywall:' + (feat || 'open')); }
$('#proIn').addEventListener('click', async e => { if (e.target.closest('[data-tsign]')) { const x = $('#tSign'); if (x) { x.hidden = false; x.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; } const b = e.target.closest('[data-buy]'); if (!b || b.disabled) return; const kind = b.dataset.buy; track('buy:' + kind); b.disabled = true;
  try {   // Amova-branded checkout from the server; the plain Stripe payment link if the server can't make one
    const r = await apiFetch('/pay/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, email: S.account?.email || '', back: location.origin + location.pathname }) }, 10000);
    const j = r.ok ? await r.json() : {}; if (j.url) { location.href = j.url; return; }
  } catch (x) {} location.href = payUrl(kind); });
function renderPro() { try { renderBizSum(); } catch (e) {} const box = $('#proBox'); if (!box) return; const st = proState(), on = (st.until || 0) > Date.now();
  const until = on ? new Date(st.until).toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  box.innerHTML = `<div class="memcard ${on ? 'pro' : 'free'}"><span class="mi" aria-hidden="true">${on ? '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>' : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.3 2.3 4.7-5"/></svg>'}</span><div class="mt"><small class="ml">Your membership</small><b>${on ? (st.plan === 'pass' ? 'Amova Trip Pass' : 'Amova Pro') : 'Amova Free'}</b><small>${on ? (st.plan === 'year' ? (st.canceled ? `Ends ${until}` : `Renews ${until}`) : (st.plan === 'pass' ? `Trip Pass until ${until}` : `Pro until ${until}`)) : 'Amova AI, offline maps, audio guides and more with Trip Pass or Pro'}</small></div>${on && st.plan !== 'pass' ? (PAY.portal ? `<a class="mini" data-portal href="${esc(PAY.portal)}" target="_blank" rel="noopener" title="Plan, cards and invoices on Stripe">Billing</a>` : '') : `<button class="mini teal" data-pro>Upgrade</button>`}</div>`; }
document.addEventListener('click', e => { if (e.target.closest('[data-pro-ai]')) { e.preventDefault(); $$('.sheet.on').forEach(x => x.classList.remove('on')); openPaywall('ai'); return; } if (e.target.closest('[data-pro]')) { $('#setSheet').classList.remove('on'); openPaywall(); } });
document.addEventListener('click', async e => { const a = e.target.closest('a[data-portal]'); if (!a || !cloudSess()) return; e.preventDefault();   // straight into this account's Stripe billing page; Stripe's email sign-in page if that isn't available
  const w = window.open('', '_blank'); let url = a.href; try { const r = await apiFetch('/pay/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ back: location.origin + location.pathname }) }, 10000); const j = r.ok ? await r.json() : {}; if (j.url) url = j.url; } catch (x) {}
  if (w) { w.opener = null; w.location.href = url; } else location.href = url; });
// links from the website: ?pro=1 opens the Pro options, ?business=1 opens Amova Business
(() => { const q = location.search; const m = /[?&](pro=1|business=1)/.exec(q); if (!m) return; history.replaceState(null, '', location.pathname + q.replace(/[?&](pro=1|business=1)/, '').replace(/^&/, '?') + location.hash);
  setTimeout(() => { try { if (m[1] === 'pro=1') openPaywall(); else openBiz('biz'); } catch (e) {} }, 1200); })();
(async () => { if (!/[?&]pro=done/.test(location.search)) { setTimeout(refreshPro, 3000); return; }   // back from Stripe: wait for the payment to be recorded
  history.replaceState(null, '', location.pathname + location.search.replace(/[?&]pro=done/, '').replace(/^&/, '?') + location.hash); toast('Thanks! Turning on Amova Pro…');
  for (let i = 0; i < 20; i++) { await sleep(3000); const j = await refreshPro(); if (j.pro) { toast('⭐ Amova Pro is on'); renderPro(); return; } }
  toast('Payment received. Pro will turn on shortly; reopen Settings in a minute'); })();
// ---- business use and payment information: kept on this device; used for business-trip expense reports (#70) ----
const BIZ_KEY = 'amova.biz', BIZ0 = { on: false, company: '', address: '', country: '', taxId: '', costCentre: '', employeeId: '', purpose: '', approver: '', currency: '', cards: [] };
let BIZ = (() => { try { return { ...BIZ0, ...JSON.parse(localStorage.getItem(BIZ_KEY) || '{}') }; } catch (e) { return { ...BIZ0 }; } })();
function saveBiz() { try { localStorage.setItem(BIZ_KEY, JSON.stringify(BIZ)); } catch (e) {} renderBizSum(); }
function renderBizSum() { try { renderWS(); } catch (e) {} const po = $('#payOpen'); if (po) po.hidden = !BIZ.on; const a = $('#bizSum'), b = $('#paySum'), sb = $('#bizSub'); if (a) a.textContent = BIZ.on || BIZ.company.trim() ? (BIZ.company.trim() || 'Add your company') : 'Add your company'; if (sb) sb.textContent = [BIZ.address.trim().split(',').slice(-3).join(',').trim(), BIZ.taxId.trim() ? 'Tax no. ' + BIZ.taxId.trim() : ''].filter(Boolean).join(' · ') || 'Company, address, tax number and expense details';
  const st = proState(), on = (st.until || 0) > Date.now(); if (b) b.textContent = BIZ.cards.length ? BIZ.cards.map(c => c.name || (CARD_KIND.find(k => k[0] === c.kind)?.[1] || 'Card') + (c.last ? ' •••• ' + c.last : '')).slice(0, 3).join(' · ') : 'Name the cards you pay trips with';
  const pn = $('#planName'), ps = $('#planSub'); if (pn) pn.textContent = on ? 'Amova Pro' : 'Free plan'; if (ps) ps.textContent = on ? (st.until ? 'Renews or ends ' + new Date(st.until).toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric' }) + ' · Billing and invoices' : 'Billing and invoices') : 'See Amova Pro and Trip Pass'; }
const CARD_KIND = [['visa', 'Visa'], ['mc', 'Mastercard'], ['amex', 'Amex'], ['other', 'Other']];
let bizTab = 'biz', cardDraft = null;
function openBiz(tab) { bizTab = tab || bizTab; cardDraft = null; renderBiz(); $('#setSheet').classList.remove('on'); $('#bizSheet').classList.add('on'); }
function renderBiz() { let h = '';   // each opens on its own from Settings (Business details in Account, Payment information in Payment) and from the Who tab
  const fld = (k, label, ph, extra = '') => `<div class="pf"><label for="bz_${k}">${label}</label><input class="input" id="bz_${k}" data-bz="${k}" placeholder="${esc(ph)}" value="${esc(BIZ[k] || '')}" ${extra}></div>`;
  if (bizTab === 'biz') {
    h += `<h2>Business trips</h2><div class="tgl" role="switch" tabindex="0" aria-checked="${BIZ.on}" data-bizon><div><b>I may use Amova for business trips</b><small>Lets you mark a trip as business and get an expense report with receipts</small></div><span class="sw"></span></div>`;
    if (BIZ.on) h += `<p style="color:var(--soft);font-size:13.5px;margin:-4px 0 12px">These go on the header of your expense reports. They stay on this device.</p>
      ${fld('company', 'Company name', 'e.g. Amova Solutions Inc.', 'autocomplete="organization"')}
      <div class="pf"><label for="bz_address">Company address</label><textarea class="input addrbox" id="bz_address" data-bz="address" data-combo="address" autocomplete="off" rows="2" placeholder="Start typing the street and city, then pick">${esc(BIZ.address)}</textarea></div>
      <div class="pf grid2"><div>${fld('country', 'Country', 'Type a country, then pick', 'autocomplete="off" data-combo="country"')}</div><div>${fld('taxId', 'Tax / GST number', 'Optional')}</div></div>
      <div class="pf grid2"><div>${fld('costCentre', 'Cost centre', 'Optional')}</div><div>${fld('employeeId', 'Employee ID', 'Optional')}</div></div>
      ${fld('purpose', 'Usual purpose of business trips', 'e.g. Client meetings')}
      ${fld('approver', 'Send reports to (approver or accounts)', 'name@company.com', 'type="email" inputmode="email"')}
      <div class="pf"><span class="pl">Report currency</span><div class="seg">${[['', 'Trip currency'], ...['CAD', 'USD', 'EUR', 'GBP'].map(c => [c, c])].map(([v, n]) => `<button class="pill sm ${BIZ.currency === v ? 'on' : ''}" data-bzcur="${v}">${n}</button>`).join('')}</div></div>
      <button class="cta" data-blocal style="width:100%;margin-top:4px">📄 Cost reports: PDF and CSV</button><p style="color:var(--soft);font-size:12.5px;margin:6px 0 0">Your account now has a <b>Business</b> section (the button at the top) for business trips, kept apart from your Personal trips.</p>`;
  } else {
    const st = proState(), on = (st.until || 0) > Date.now(), until = on ? new Date(st.until).toLocaleDateString(LOC, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
    h += `<h2>Payment information</h2><div class="pf"><span class="pl">Your plan</span><div class="pcard"><span style="font-size:20px">${on ? '⭐' : '🧭'}</span><div class="pn"><b>${on ? 'Amova Pro' : 'Amova Free'}</b><small>${on ? (st.plan === 'year' ? (st.canceled ? `Ends ${until}` : `Renews ${until} · ${PLAN_PRICE.year} a year`) : (st.plan === 'pass' ? `Trip Pass until ${until}` : `Pro until ${until}`)) : (PAY.year ? 'Upgrade any time' : 'Every feature is free for now')}</small></div>${on && st.plan !== 'team' && PAY.portal ? `<a class="mini" data-portal href="${esc(PAY.portal)}" target="_blank" rel="noopener">Manage billing</a>` : (!on && PAY.year ? '<button class="mini teal" data-pro>See Pro</button>' : '')}</div>
      <small class="h">${on && PAY.portal ? 'Manage billing opens Stripe, where you can change your card, download invoices and receipts, or cancel.' : 'Amova Pro is paid through Stripe. Amova never sees or stores your card number.'}</small></div>
      <div class="pf"><span class="pl">Card names for expense reports</span><small class="h" style="margin:-2px 0 8px">Not a payment card: just a name and the last 4 digits, kept on this device, so expense reports show which card paid. To save a card for paying Amova, use <b>Saved cards</b> in Settings → Payment.</small>
      ${BIZ.cards.map((c, i) => `<div class="pcard"><span style="font-size:20px">💳</span><div class="pn"><b>${esc(c.label)}</b><small>${esc((CARD_KIND.find(k => k[0] === c.kind) || CARD_KIND[3])[1])} ···· ${esc(c.last4)}${c.corp ? ' · Company card' : ''}</small></div>${c.dflt ? '<span class="dflt">Default</span>' : `<button class="mini" data-cdef="${i}">Make default</button>`}<button class="mini" data-xcdel="${i}" aria-label="Remove ${esc(c.label)}">Remove</button></div>`).join('') || '<p style="color:var(--soft);font-size:13.5px;margin:0 0 8px">No card names yet.</p>'}
      ${cardDraft ? `<div class="pcard" style="display:block"><div class="pf grid2" style="margin-bottom:8px"><div><label for="cdLabel">Name</label><input class="input" id="cdLabel" placeholder="e.g. Work Visa" value="${esc(cardDraft.label)}"></div><div><label for="cdLast">Last 4 digits</label><input class="input" id="cdLast" inputmode="numeric" maxlength="4" placeholder="1234" value="${esc(cardDraft.last4)}" autocomplete="off"></div></div>
        <div class="seg" style="margin-bottom:8px">${CARD_KIND.map(([k, n]) => `<button class="pill sm ${cardDraft.kind === k ? 'on' : ''}" data-ckind="${k}">${n}</button>`).join('')}</div>
        <label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-bottom:10px"><input type="checkbox" id="cdCorp" ${cardDraft.corp ? 'checked' : ''}> Company card</label>
        <div style="display:flex;gap:8px"><button class="cta" data-csave style="flex:1">Save card name</button><button class="pill" data-ccancel>Cancel</button></div></div>` : '<button class="pill" data-cadd>+ Add a card name</button>'}</div>`;
  }
  h += `<div style="margin-top:6px"><button class="cta" data-bdone style="width:100%">Done</button></div>`;
  $('#bizIn').innerHTML = h; }
$('#bizOpen').onclick = () => openBiz('biz'); $('#payOpen').onclick = () => openBiz('pay');
$('#bizIn').addEventListener('click', e => { const q = s => e.target.closest(s);
  if (q('[data-btab]')) { bizTab = q('[data-btab]').dataset.btab; cardDraft = null; renderBiz(); return; }
  if (q('[data-bizon]')) { BIZ.on = !BIZ.on; saveBiz(); renderBiz(); return; }
  if (q('[data-bzcur]')) { BIZ.currency = q('[data-bzcur]').dataset.bzcur; saveBiz(); renderBiz(); return; }
  if (q('[data-cadd]')) { cardDraft = { label: '', last4: '', kind: 'visa', corp: BIZ.on }; renderBiz(); $('#cdLabel')?.focus(); return; }
  if (q('[data-ccancel]')) { cardDraft = null; renderBiz(); return; }
  if (q('[data-ckind]')) { cardDraft.label = $('#cdLabel').value; cardDraft.last4 = $('#cdLast').value; cardDraft.corp = $('#cdCorp').checked; cardDraft.kind = q('[data-ckind]').dataset.ckind; renderBiz(); return; }
  if (q('[data-csave]')) { const label = $('#cdLabel').value.trim(), last4 = $('#cdLast').value.replace(/\D/g, '');
    if (last4.length !== 4) { toast('Enter only the last 4 digits of the card'); $('#cdLast').focus(); return; }
    BIZ.cards.push({ label: label || 'Card', last4, kind: cardDraft.kind, corp: $('#cdCorp').checked, dflt: !BIZ.cards.length }); cardDraft = null; saveBiz(); renderBiz(); return; }
  if (q('[data-cdef]')) { const i = +q('[data-cdef]').dataset.cdef; BIZ.cards.forEach((c, j) => c.dflt = j === i); saveBiz(); renderBiz(); return; }
  if (q('[data-xcdel]')) { const i = +q('[data-xcdel]').dataset.xcdel, was = BIZ.cards[i].dflt; BIZ.cards.splice(i, 1); if (was && BIZ.cards[0]) BIZ.cards[0].dflt = true; saveBiz(); renderBiz(); return; }
  if (q('[data-blocal]')) { $('#bizSheet').classList.remove('on'); openTeam('local'); return; }
  if (q('[data-bdone]')) { $('#bizSheet').classList.remove('on'); $('#setSheet').classList.add('on'); }
});
$('#bizIn').addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && e.target.closest('[data-bizon]')) { e.preventDefault(); e.target.closest('[data-bizon]').click(); } });
$('#bizIn').addEventListener('input', e => { const i = e.target.closest('[data-bz]'); if (i) { BIZ[i.dataset.bz] = i.value; saveBiz(); return; } if (e.target.id === 'cdLast') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
renderBizSum();
// ---- Amova Business: a company account with up to 10 travellers (server: /org) ----
const ORG_KEY = SKEY + '_org', JOIN_KEY = 'amova.join', XCATS = ['Flight', 'Hotel', 'Car rental', 'Transit', 'Taxi', 'Meals', 'Activities', 'Other'];
let ORG = (() => { try { return JSON.parse(localStorage.getItem(ORG_KEY) || 'null') || {}; } catch (e) { return {}; } })(), teamTab = 'team', TEAMX = { trips: null, reports: null, bookings: null, draft: null, busy: false };
const orgApi = async (path, method = 'GET', body) => { const r = await apiFetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }, 15000); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong; try again'); return j; };
function keepOrg(j) { setTimeout(() => { try { renderPro(); } catch (e) {} }, 0); ORG = { org: j.org || null, role: j.role || j.org?.role || (j.org ? (j.org.owner ? 'owner' : 'member') : ''), active: j.active ?? ORG.active, canCreate: !!j.canCreate || (!!ORG.canCreate && !j.org), until: j.until ?? ORG.until, at: Date.now() }; try { localStorage.setItem(ORG_KEY, JSON.stringify(ORG)); } catch (e) {} renderTeamSum(); }
async function refreshOrg() { if (!cloudSess()) return; try { keepOrg(await orgApi('/org')); } catch (e) {} }
function renderTeamSum() { try { renderWS(); } catch (e) {} const el = $('#teamSum'); if (!el) return; const o = ORG.org;
  el.textContent = !o ? (ORG.canCreate ? 'Set up your company' : 'Up to 10 travellers · $175 a year') : isAdm() ? `${o.name || 'Your company'} · ${(o.members || []).filter(m => m.status === 'active').length} of ${o.seats} travellers joined` : `${o.name || 'Your company'} · Business traveller`; }
function openTeam(tab) { teamTab = tab || teamTab; $('#setSheet').classList.remove('on'); $('#teamSheet').classList.add('on'); renderTeam(); refreshOrg().then(() => { renderTeam(); if (isAdm() && teamTab === 'trips') loadTeam('trips'); if (teamTab === 'reports') loadTeam('reports'); if (teamTab === 'book') loadTeam('bookings'); }); }
async function loadTeam(what) { try { const j = await orgApi('/org/' + what); TEAMX[what] = j[what]; } catch (e) { TEAMX[what] = []; toast(e.message); } if ($('#teamSheet').classList.contains('on')) renderTeam(); }
const isAdm = () => ORG.role === 'owner' || ORG.role === 'coowner';
const ROLEN = { owner: 'Main owner', coowner: 'Co-owner', traveller: 'Traveller' };
const LREP_KEY = 'amova.reports';   // cost reports for a business account with no company on Amova: kept on this device
let LREP = (() => { try { return JSON.parse(localStorage.getItem(LREP_KEY) || '[]'); } catch (e) { return []; } })();
const saveLrep = () => { try { localStorage.setItem(LREP_KEY, JSON.stringify(LREP.slice(0, 60))); } catch (e) { toast('This device is out of space for receipts; remove an old report'); } };
let BKD = null;   // the owner's "book for a traveller" form
function reportDraft() { const ds = tripDates(), cur = BIZ.currency || ORG.org?.currency || myCurrency(), card = BIZ.cards.find(c => c.dflt), names = cities().map(c => c.name);
  const items = cities().map((c, i) => ({ date: ds[cities().slice(0, i).reduce((a, x) => a + nightsOf(x), 0)] || '', cat: 'Hotel', desc: (hotelOf(c.id)?.name || 'Hotel') + ' · ' + c.name + ' · ' + nightsOf(c) + ' night' + (nightsOf(c) > 1 ? 's' : ''), amount: '', tax: '', cur, card: card ? card.label + ' ····' + card.last4 : '' }));
  (S.cobook || []).forEach(b => { const hi = items.findIndex(i => i.cat === 'Hotel' && b.kind === 'hotel' && b.city && i.desc.includes(b.city)); const it = { date: (b.start || '').slice(0, 10), cat: { flight: 'Flight', hotel: 'Hotel', car: 'Car rental', train: 'Transit' }[b.kind] || 'Other', desc: b.title + (b.ref ? ' · ' + b.ref : ''), amount: b.cost ? String(b.cost) : '', tax: '', cur: b.cur || cur, card: 'Paid by company' }; if (hi >= 0) items[hi] = it; else items.push(it); });
  return { title: names.length ? 'Trip to ' + names.join(', ') : 'Business trip', purpose: S.purpose || BIZ.purpose || '', from: ds[0] || '', to: ds.at(-1) || '', cities: names.join(', '), currency: cur, items: items.length ? items : [{ date: '', cat: 'Other', desc: '', amount: '', tax: '', cur, card: '' }] }; }
function reportsCsv(list) { const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, rows = [['Report', 'Traveller', 'Email', 'Trip', 'Purpose', 'From', 'To', 'Status', 'Submitted', 'Date', 'Category', 'Description', 'Amount', 'Tax', 'Currency', 'Paid with', 'Receipt']];
  list.forEach(r => r.items.forEach(i => rows.push([r.id, r.name, r.email, r.title, r.purpose, r.from, r.to, r.status, new Date(r.submitted).toISOString().slice(0, 10), i.date, i.cat, i.desc, i.amount, i.tax || 0, i.cur, i.card, i.receipt || i.rdata ? 'yes' : ''])));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `amova-cost-reports-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
// ---- the printable cost report (opens the print dialog; "Save as PDF" makes the PDF) ----
function reportHtml(r, co, rc = {}) { const e = esc, cur = r.currency, by = {}, num = v => (+v || 0).toFixed(2);
  r.items.forEach(i => { const k = i.cat + '|' + i.cur; by[k] = (by[k] || 0) + (+i.amount || 0); });
  const tots = {}; r.items.forEach(i => { tots[i.cur] = (tots[i.cur] || 0) + (+i.amount || 0); }); const taxT = {}; r.items.forEach(i => { if (+i.tax) taxT[i.cur] = (taxT[i.cur] || 0) + (+i.tax); });
  const coPaid = r.items.filter(i => i.card === 'Paid by company'); const claim = {}; r.items.filter(i => i.card !== 'Paid by company').forEach(i => { claim[i.cur] = (claim[i.cur] || 0) + (+i.amount || 0); });
  let n = 0; const rx = r.items.map(i => (i.receipt || i.rdata) ? ++n : 0);
  const st = { submitted: 'Submitted, waiting for review', approved: 'Approved', paid: 'Approved and paid', returned: 'Returned to the traveller', draft: 'Not submitted' }[r.status || 'draft'];
  const kv = (k, v) => v ? `<div><dt>${k}</dt><dd>${e(v)}</dd></div>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cost report · ${e(r.title)}</title><style>
@page{size:A4;margin:14mm 14mm 16mm}*{box-sizing:border-box}body{margin:0;font:10pt/1.45 "DM Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c2333;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.band{background:#0F4C52;color:#fff;padding:12px 18px;border-radius:6px;display:flex;justify-content:space-between;align-items:flex-end}.wm{font:700 22pt/1 Manrope,Georgia,serif;letter-spacing:-.5px}.wm i{color:#f2b544;font-style:normal}.band small{display:block;opacity:.75;font-size:8.5pt;margin-top:4px}.band .co{text-align:right;font-size:9pt;opacity:.92}.band .co b{font-size:11pt;display:block}
h1{font:600 16pt/1.2 Manrope,Georgia,serif;margin:12px 0 2px}.sub{color:#5b6475;margin:0 0 12px}dl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 18px;margin:0 0 10px;padding:9px 12px;background:#f4f6f9;border-radius:6px}dt{font-size:7.5pt;color:#5b6475;text-transform:none}dd{margin:0;font-weight:600}
h2{font-size:10.5pt;margin:14px 0 5px;color:#0F4C52;border-bottom:2px solid #0F7A74;padding-bottom:3px}table{width:100%;border-collapse:collapse}th{text-align:left;font-size:8pt;color:#5b6475;font-weight:600;border-bottom:1px solid #cfd5df;padding:4px 6px}td{padding:5px 6px;border-bottom:1px solid #e6e9ef;vertical-align:top}td.n,th.n{text-align:right;white-space:nowrap;}td.d{white-space:nowrap;font-variant-numeric:tabular-nums}tr{page-break-inside:avoid}
.tot td{border:0;font-weight:700;font-size:10.5pt}.tot td:first-child{text-align:right}.claim{margin-top:8px;padding:10px 14px;border:1.5px solid #0F7A74;border-radius:6px;display:flex;justify-content:space-between;font-weight:700}
.appr{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:10px}.sig{border-top:1px solid #1c2333;padding-top:4px;margin-top:22px;font-size:8.5pt;color:#5b6475}.status{display:inline-block;padding:2px 9px;border-radius:99px;font-weight:600;font-size:8.5pt;background:${r.status === 'approved' || r.status === 'paid' ? '#dcf3ec;color:#0b6b5f' : r.status === 'returned' ? '#fbe3e3;color:#9b2c2c' : '#fff1d6;color:#8a5a00'}}
.sum{display:flex;flex-wrap:wrap;gap:6px}.sum div{border:1px solid #e1e5ec;border-radius:6px;padding:5px 10px;min-width:92px}.sum span{display:block;font-size:7.5pt;color:#5b6475}.sum .st{background:#0F4C52;color:#fff;border-color:#0F4C52}.sum .st span{color:#c9d3ea}.ap{page-break-inside:avoid;break-inside:avoid}.rc{page-break-before:always}.rc figure{margin:0 0 14px;page-break-inside:avoid}.rc img{max-width:100%;max-height:112mm;border:1px solid #e6e9ef;border-radius:4px}.rc figcaption{font-size:8.5pt;color:#5b6475;margin-bottom:4px}.ft{margin-top:14px;font-size:7.5pt;color:#8a93a3;display:flex;justify-content:space-between}.rn{display:inline-block;min-width:18px;text-align:center;background:#0F4C52;color:#fff;border-radius:3px;font-size:7.5pt;font-weight:700}
</style></head><body>
<div class="band"><div><div class="wm">amova<i>.</i></div><small>Travel cost report</small></div></div>
<h1>${e(r.title)}</h1><p class="sub">${e(r.name || '')}${r.email ? ' · ' + e(r.email) : ''}</p>
<dl>${kv('Trip dates', [r.from, r.to].filter(Boolean).join(' to '))}${kv('Cities', r.cities)}${kv('Business purpose', r.purpose)}${kv('Cost centre', co.costCentre)}${kv('Employee ID', r.employeeId)}${kv('Report number', r.id)}${kv('Submitted', r.submitted ? new Date(r.submitted).toISOString().slice(0, 10) : '')}${kv('Report currency', cur)}</dl>
<h2>Summary by category</h2><div class="sum">${Object.entries(by).map(([k, v]) => { const [c, u] = k.split('|'); return `<div><span>${e(c)}</span><b>${u} ${num(v)}</b></div>`; }).join('')}${Object.entries(tots).map(([u, v]) => `<div class="st"><span>Total</span><b>${u} ${num(v)}</b></div>`).join('')}</div>
<h2>Expenses</h2><table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid with</th><th class="n">Tax</th><th class="n">Amount</th><th class="n">Receipt</th></tr></thead><tbody>
${r.items.map((i, k) => `<tr><td class="d">${e(i.date || '')}</td><td>${e(i.cat)}</td><td>${e(i.desc)}</td><td>${e(i.card || '')}</td><td class="n">${+i.tax ? num(i.tax) : ''}</td><td class="n">${e(i.cur)} ${num(i.amount)}</td><td class="n">${rx[k] ? `<span class="rn">${rx[k]}</span>` : '<span style="color:#9aa">none</span>'}</td></tr>`).join('')}</tbody>
<tbody class="tot">${Object.entries(tots).map(([u, v]) => `<tr><td colspan="5">Total${taxT[u] ? ` (includes tax ${u} ${num(taxT[u])})` : ''}</td><td class="n">${u} ${num(v)}</td><td></td></tr>`).join('')}</tbody></table>
${coPaid.length ? `<div class="claim"><span>To reimburse to the traveller (excludes ${coPaid.length} item${coPaid.length > 1 ? 's' : ''} paid by the company)</span><span>${Object.entries(claim).map(([u, v]) => u + ' ' + num(v)).join(' + ') || cur + ' 0.00'}</span></div>` : ''}
<section class="ap"><h2>Approval</h2><p>Status: <span class="status">${st}</span>${r.reviewer ? ` · by ${e(r.reviewer)}` : ''}${r.reviewed ? ' on ' + new Date(r.reviewed).toISOString().slice(0, 10) : ''}</p>${r.note ? `<p>Note: ${e(r.note)}</p>` : ''}
<div class="appr"><div><div class="sig">Traveller: ${e(r.name || '')}${r.submitted ? ' · signed electronically ' + new Date(r.submitted).toISOString().slice(0, 10) : ''}</div></div><div><div class="sig">Approver${co.approver ? ': ' + e(co.approver) : ''}</div></div></div><div class="ft"><span>Made with Amova Travel · amovatravel.com</span><span>${r.id ? 'Report ' + e(r.id) + ' · ' : ''}printed ${new Date().toISOString().slice(0, 10)}</span></div></section>
${n ? `<div class="rc"><h2>Receipts</h2>${r.items.map((i, k) => { if (!rx[k]) return ''; const d = i.rdata || rc[i.receipt]; return `<figure><figcaption><span class="rn">${rx[k]}</span> ${e(i.date || '')} · ${e(i.desc || i.cat)} · ${e(i.cur)} ${num(i.amount)}</figcaption>${!d ? '<p>Receipt kept in Amova (could not be loaded).</p>' : /^data:application\/pdf/.test(d) ? '<p>PDF receipt: attached separately in Amova.</p>' : `<img src="${d}" alt="Receipt ${rx[k]}">`}</figure>`; }).join('')}</div>` : ''}
</bo` + `dy></ht` + `ml>`; }
async function printReport(r) { const co = ORG.org && r.uid !== undefined ? ORG.org : { name: BIZ.company, address: [BIZ.address, BIZ.country].filter(Boolean).join(', '), taxId: BIZ.taxId, costCentre: BIZ.costCentre, approver: BIZ.approver }, rc = {};
  if (r.uid !== undefined) for (const i of r.items) if (i.receipt) { try { rc[i.receipt] = (await orgApi('/org/receipts/' + i.receipt)).data; } catch (e) {} }
  const html = reportHtml({ ...r, employeeId: r.employeeId || BIZ.employeeId }, co, rc); let f = $('#printFrame'); if (f) f.remove();
  f = document.createElement('iframe'); f.id = 'printFrame'; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
  f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = 'amova-cost-report.html'; a.click(); } }, 400); }
// receipts: photos are shrunk on the phone before they're kept or sent
function shrinkImage(file) { return new Promise((ok, no) => { if (file.type === 'application/pdf') { if (file.size > 1.4e6) return no(new Error('That PDF is over 1.4 MB; take a photo of the receipt instead')); const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => no(new Error('Could not read the file')); fr.readAsDataURL(file); return; }
  const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .72)); };
  im.onerror = () => { URL.revokeObjectURL(u); no(new Error('That file is not a photo or PDF')); }; im.src = u; }); }
const stBadge = s => `<span class="badge ${s === 'active' || s === 'approved' || s === 'paid' ? 'ok' : s === 'returned' ? 'no' : 'wait'}">${{ active: 'Joined', invited: 'Invited', submitted: 'Submitted', approved: 'Approved', paid: 'Paid', returned: 'Returned', saved: 'Saved' }[s] || esc(s)}</span>`;
const KINDS = [['hotel', '🏨 Stay'], ['flight', '✈️ Flight'], ['train', '🚆 Train'], ['car', '🚗 Car'], ['other', '🧾 Other']];
function findLinks(b) { const d0 = (b.start || '').slice(0, 10), d1 = (b.end || '').slice(0, 10), out = [];
  if (b.kind === 'hotel' && b.city) out.push(['Find a stay on Booking.com', aff('booking', `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(b.city)}${d0 ? '&checkin=' + d0 : ''}${d1 ? '&checkout=' + d1 : ''}&group_adults=1&no_rooms=1${bookingFilters()}`)], ['Expedia', aff('expedia', `https://www.expedia.com/Hotel-Search?destination=${encodeURIComponent(b.city)}${d0 ? '&startDate=' + d0 : ''}${d1 ? '&endDate=' + d1 : ''}&adults=1&rooms=1`)]);
  if ((b.kind === 'flight' || b.kind === 'train') && b.from && b.to) out.push([b.kind === 'flight' ? 'Compare flights' : 'Find trains', b.kind === 'flight' ? `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${b.from} to ${b.to}${d0 ? ' on ' + d0 : ''} ${flightPrefWords()}`)}` : `https://www.thetrainline.com/search/${encodeURIComponent(b.from)}/${encodeURIComponent(b.to)}${d0 ? '/' + d0 : ''}`]);
  if (b.kind === 'flight' && b.from && b.to) flightLinks({ name: b.from }, { name: b.to }, d0).forEach(x => out.push(x));
  if (b.kind === 'car' && b.city) out.push(['Compare rental cars', aff('dcars', `https://www.discovercars.com/search?location=${encodeURIComponent(b.city)}${d0 ? '&pickup_date=' + d0 : ''}${d1 ? '&dropoff_date=' + d1 : ''}`)]);
  return out.map(([n, u]) => `<a class="mini" href="${esc(u)}" target="_blank" rel="noopener sponsored">${n}</a>`).join(''); }
function bookingForm() { const o = ORG.org, b = BKD, people = [{ name: (o.ownerName || 'Owner') + ' (owner)', email: o.ownerEmail }, ...(o.members || []).map(m => ({ name: m.name + (m.status === 'invited' ? ' (invited)' : ''), email: m.email }))].filter(p => p.email);
  const f = (k, label, ph, type = 'text') => `<div class="pf"><label for="bk_${k}">${label}</label><input class="input" id="bk_${k}" data-bk="${k}" type="${type}" placeholder="${esc(ph)}" value="${esc(b[k] || '')}"></div>`, trip = b.kind === 'flight' || b.kind === 'train';
  return `<div class="pcard" style="display:block"><b style="display:block;margin-bottom:8px">Book for a traveller</b>
    <div class="pf"><label for="bk_email">Traveller</label><select class="input" id="bk_email" data-bk="email">${people.map(p => `<option value="${esc(p.email)}" ${p.email === b.email ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
    <div class="seg" style="margin-bottom:10px;flex-wrap:wrap">${KINDS.map(([k, n]) => `<button class="pill sm ${b.kind === k ? 'on' : ''}" data-bkind="${k}">${n}</button>`).join('')}</div>
    ${trip ? `<div class="pf grid2"><div>${f('from', 'From', b.kind === 'flight' ? 'e.g. YVR or Vancouver' : 'e.g. Rome Termini')}</div><div>${f('to', 'To', b.kind === 'flight' ? 'e.g. FCO or Rome' : 'e.g. Florence SMN')}</div></div>` : f('city', 'City', 'e.g. Rome')}
    <div class="pf grid2"><div>${f('start', trip ? 'Departs' : b.kind === 'hotel' ? 'Check-in' : 'Starts', '', 'datetime-local')}</div><div>${f('end', trip ? 'Arrives' : b.kind === 'hotel' ? 'Check-out' : 'Ends', '', 'datetime-local')}</div></div>
    <div class="ra" style="margin:-2px 0 10px">${findLinks(b)}</div>
    ${f('title', b.kind === 'hotel' ? 'Hotel or stay name' : b.kind === 'flight' ? 'Airline and flight number' : 'What was booked', b.kind === 'hotel' ? 'e.g. Hotel Artemide' : b.kind === 'flight' ? 'e.g. Air Canada AC890' : '')}
    ${b.kind === 'hotel' ? f('address', 'Address', 'Street and city') : ''}
    <div class="pf grid2"><div>${f('ref', 'Confirmation number', 'Optional')}</div><div>${f('provider', 'Booked through', 'e.g. Booking.com')}</div></div>
    <div class="pf grid2"><div>${f('cost', 'Cost', '0.00')}</div><div>${f('cur', 'Currency', 'e.g. CAD')}</div></div>
    <div class="pf"><label for="bk_notes">Notes for the traveller</label><textarea class="input" id="bk_notes" data-bk="notes" rows="2" style="resize:vertical">${esc(b.notes || '')}</textarea></div>
    <p style="font-size:12.5px;color:var(--soft);margin:0 0 8px">The traveller gets an email and can add it to their Business trip. Their day-by-day plan stays theirs.</p>
    <div style="display:flex;gap:8px"><button class="cta" data-bksave style="flex:1">Save booking</button><button class="pill" data-bkcancel>Cancel</button></div></div>`; }
const bkLine = b => `${{ flight: '✈️', hotel: '🏨', car: '🚗', train: '🚆' }[b.kind] || '🧾'} <b>${esc(b.title)}</b><small>${esc([b.from && b.to ? b.from + ' → ' + b.to : b.city, (b.start || '').replace('T', ' '), b.end ? 'to ' + b.end.replace('T', ' ') : '', b.ref ? 'conf. ' + b.ref : '', b.cost ? b.cur + ' ' + (+b.cost).toFixed(2) : ''].filter(Boolean).join(' · '))}</small>${b.notes ? `<small>${esc(b.notes)}</small>` : ''}`;
function reportEditor(d, local) { const o = ORG.org, tot = d.items.filter(i => i.cur === d.currency).reduce((a, i) => a + (+i.amount || 0), 0);
  return `${!local && WS !== 'biz' ? '<div class="note" style="font-size:13px">Tip: switch to your <b>Business</b> section first so the report starts from your business trip.</div>' : ''}
    <div class="pf"><label for="rpTitle">Trip</label><input class="input" id="rpTitle" data-rp="title" value="${esc(d.title)}"></div><div class="pf"><label for="rpPurpose">Business purpose</label><input class="input" id="rpPurpose" data-rp="purpose" value="${esc(d.purpose)}" placeholder="e.g. Client meetings in Rome"></div>
    <div class="pf grid2"><div class="pf"><label for="rpFrom">From</label><input class="input" id="rpFrom" type="date" data-rp="from" value="${esc(d.from)}"></div><div class="pf"><label for="rpTo">To</label><input class="input" id="rpTo" type="date" data-rp="to" value="${esc(d.to)}"></div></div>
    <span class="pl" style="font-weight:600;font-size:13px">Expenses (${esc(d.currency)})</span>
    ${d.items.map((i, n) => `<div class="xcard"><div class="xrow"><select class="input" data-xi="${n}" data-xk="cat" aria-label="Category">${XCATS.map(c => `<option ${c === i.cat ? 'selected' : ''}>${c}</option>`).join('')}</select><input class="input" data-xi="${n}" data-xk="desc" value="${esc(i.desc)}" placeholder="What it was" aria-label="Description"><input class="input" data-xi="${n}" data-xk="amount" value="${esc(i.amount)}" inputmode="decimal" placeholder="0.00" aria-label="Amount"><button class="xdel" data-xdel="${n}" aria-label="Remove this expense">×</button></div>
      <div class="xrow2"><input class="input" type="date" data-xi="${n}" data-xk="date" value="${esc(i.date || '')}" aria-label="Date"><input class="input" data-xi="${n}" data-xk="tax" value="${esc(i.tax || '')}" inputmode="decimal" placeholder="Tax incl." aria-label="Tax included"><label class="mini rcbtn ${i.receipt || i.rdata ? 'on' : ''}">${i.receipt || i.rdata ? '✓ Receipt' : '📎 Receipt'}<input type="file" accept="image/*,application/pdf" data-xrc="${n}" hidden></label></div>${i.card ? `<small class="xcardn">${esc(i.card)}</small>` : ''}</div>`).join('')}
    <button class="pill sm" data-xadd>+ Add an expense</button><div class="rtot"><span>Total</span><span>${money(tot, d.currency)}</span></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">${local ? '<button class="cta" data-rsave style="flex:1">Save report</button>' : `<button class="cta" data-rsend style="flex:1">Submit to ${esc(o?.name || 'company')}</button>`}<button class="pill" data-rprev>Preview PDF</button><button class="pill" data-rcancel>Cancel</button></div>`; }
function repCard(x, owner, local) { return `<div class="rep"><div class="rh"><div><b>${esc(x.title)}</b><br><small style="color:var(--soft)">${owner ? esc(x.name) + ' · ' : ''}${esc(x.from || '')}${x.to ? ' to ' + esc(x.to) : ''} · ${x.items.length} expenses</small></div><div style="text-align:right"><b>${money(x.total, x.currency)}</b><br>${stBadge(x.status)}</div></div>${x.note ? `<small style="display:block;margin-top:6px">Note: ${esc(x.note)}</small>` : ''}
  <div class="ra"><button class="mini" data-rpdf="${x.id}">Download PDF</button>${local ? `<button class="mini" data-rlcsv="${x.id}">CSV</button><button class="mini" data-rldel="${x.id}">Delete</button>` : ''}${owner && x.status !== 'paid' ? `${x.status !== 'approved' ? `<button class="mini" data-rst="${x.id}|approved">Approve</button>` : ''}<button class="mini" data-rst="${x.id}|paid">Mark paid</button>${x.status !== 'returned' ? `<button class="mini" data-rst="${x.id}|returned">Return</button>` : ''}` : ''}</div></div>`; }
function renderTeam() { const o = ORG.org, adm = isAdm(), main = ORG.role === 'owner', signed = !!cloudSess(), pending = localStorage.getItem(JOIN_KEY);
  let h = '<h2>Amova Business</h2>';
  if (teamTab === 'local') { const d = TEAMX.draft;
    h = `<h2>Cost reports</h2><p style="color:var(--soft);margin:-4px 0 10px;font-size:13.5px">For your own business trips. Reports and receipts stay on this device; download a PDF or CSV to send to your company or accountant.</p>`;
    h += d ? reportEditor(d, true) : `<button class="cta" data-rnew style="width:100%;margin-bottom:10px">New cost report from this trip</button>${LREP.length ? LREP.map(x => repCard(x, false, true)).join('') : '<div class="note">No reports yet.</div>'}`;
    h += `<div style="margin-top:12px"><button class="cta ghost" data-tdone style="width:100%">Done</button></div>`; $('#teamIn').innerHTML = h; return; }
  if (!signed) h += `<p style="color:var(--soft);margin:-4px 0 12px">${pending ? 'You have been invited to join your company on Amova. Sign in with your <b>work</b> Google or Microsoft account, the one the invitation was sent to.' : 'Sign in first. Amova Business is tied to your account.'}</p>${signBtns()}`;
  else if (!o && pending) h += `<p>Joining your company…</p>`;
  else if (!o && !ORG.canCreate) { const t = teamTab; teamTab = 'local'; renderTeam(); teamTab = t; return; }   // no company sign-up any more: cost reports for your own business trips
  else if (false) h += `<p style="color:var(--soft);margin:-4px 0 10px">For small companies: one account for up to 10 travellers.</p>
    <ul class="prolist"><li><b>Book travel and stays for your team</b><span>Add up to 10 travellers; book their flights, hotels and cars, and they add them to their trip</span></li><li><b>Amova Pro for everyone</b><span>Offline maps, live editing, calendar sync and booking import for all 10</span></li><li><b>Personal and Business, kept apart</b><span>Each traveller has a private Personal section and a Business section shared with the company</span></li><li><b>Cost reports with receipts</b><span>Travellers submit reports with photos of receipts; owners approve them and download a PDF or CSV</span></li><li><b>Co-owners</b><span>Add a co-owner, and hand the account over when roles change</span></li></ul>
    ${payOn() ? `<button class="proopt best" data-buy-biz><span><b>Amova Business</b><small>Up to 10 travellers · renews yearly · cancel anytime</small></span><span class="pp">$175</span></button><p class="protax">A year, plus sales tax where it applies. Paid through Stripe.</p>` : '<div class="note">Amova Business is coming soon.</div>'}
    ${BIZ.on ? '<button class="pill" data-tlocal style="width:100%;margin-top:8px">My own cost reports (no company account)</button>' : ''}`;
  else if (!o) h += `<p style="color:var(--soft);margin:-4px 0 12px">Amova Business is active. Set up your company to add travellers.</p>${companyForm({ name: BIZ.company, address: BIZ.address, country: BIZ.country, taxId: BIZ.taxId, costCentre: BIZ.costCentre, approver: BIZ.approver, currency: BIZ.currency })}<button class="cta" data-org-save style="width:100%">Create company account</button>`;
  else { const tabs = adm ? [['team', 'Travellers'], ['book', 'Bookings'], ['trips', 'Team trips'], ['reports', 'Cost reports'], ['company', 'Company']] : [['team', 'My company'], ['book', 'Booked for me'], ['reports', 'My cost reports']];
    if (!tabs.some(t => t[0] === teamTab)) teamTab = 'team';
    h += `<p style="color:var(--soft);margin:-4px 0 8px">${esc(o.name || 'Your company')} · ${ROLEN[ORG.role] || 'Traveller'}${ORG.active === false ? ' · <b style="color:#9b2c2c">plan not active</b>' : ''}</p><div class="ptabs" style="flex-wrap:wrap">${tabs.map(([k, n]) => `<button class="pill sm ${teamTab === k ? 'on' : ''}" data-ttab="${k}">${n}</button>`).join('')}</div>`;
    if (adm && teamTab === 'team') { const ms = o.members || [];
      h += `<p style="font-size:13.5px;color:var(--soft)">${ms.length} of ${o.seats} travellers added. Each gets an invitation by email to create a profile with their work email.</p>
        <div class="tm"><div class="pn"><b>${esc(o.ownerName || 'Owner')}</b><small>${esc(o.ownerEmail || '')}</small></div><span class="badge ok">Main owner</span></div>
        ${ms.map(m => `<div class="tm"><div class="pn"><b>${esc(m.name)}</b><small>${esc(m.email)}</small></div>${m.status === 'active' ? `<span class="badge ${m.role === 'coowner' ? 'ok' : 'wait'}">${ROLEN[m.role] || 'Traveller'}</span>` : stBadge(m.status)}
          ${m.status === 'invited' && m.link ? `<button class="mini" data-tinv="${esc(m.email)}|${esc(m.name)}">Resend</button><button class="mini" data-tcopy="${esc(m.link)}" title="Copy the invitation link">Copy link</button>` : ''}
          ${main && m.status === 'active' && m.role !== 'coowner' ? `<button class="mini" data-tco="${esc(m.email)}|1">Make co-owner</button>` : ''}
          ${main && m.role === 'coowner' ? `<button class="mini" data-tco="${esc(m.email)}|0">Remove co-owner role</button><button class="mini" data-txfer="${esc(m.email)}">Make main owner</button>` : ''}
          ${m.role !== 'coowner' || main ? `<button class="mini" data-trm="${esc(m.email)}" aria-label="Remove ${esc(m.name)}">Remove</button>` : ''}</div>`).join('')}
        ${ms.length < o.seats ? `<div class="pcard" style="display:block"><div class="pf grid2" style="margin-bottom:8px"><div><label for="tmName">Full name</label><input class="input" id="tmName" autocomplete="off" placeholder="e.g. Sara Ahmadi"></div><div><label for="tmEmail">Work email</label><input class="input" id="tmEmail" type="email" inputmode="email" autocomplete="off" placeholder="sara@company.com"></div></div><button class="cta" data-tadd style="width:100%">Add and send invitation</button></div>` : '<div class="note">All 10 places are used. Remove a traveller to add another.</div>'}
        ${main ? `<p style="font-size:12.5px;color:var(--soft)">Co-owners can add travellers, book for them and review cost reports. To hand the account over, make a co-owner the main owner; you stay on as a co-owner and they can remove you. ${o.payerIsOwner === false ? 'The plan is still paid by the original subscription.' : 'The yearly plan stays on the subscription that paid for it.'}</p>` : ''}
        ${!main ? '<button class="pill" data-tleave style="margin-top:6px">Leave this company account</button>' : ''}`; }
    if (teamTab === 'book') { const bs = TEAMX.bookings;
      if (adm) h += BKD ? bookingForm() : `<button class="cta" data-bknew style="width:100%;margin-bottom:10px">Book for a traveller</button>`;
      h += bs == null ? '<p>Loading bookings…</p>' : !bs.length ? `<div class="note">${adm ? 'No bookings yet. Book a flight, stay or car for anyone on the team, and they get it in Amova.' : 'Nothing booked for you yet. Travel your company books shows here.'}</div>`
        : bs.map(b => `<div class="tm"><div class="pn">${adm ? `<small>For ${esc(b.name)}</small>` : ''}${bkLine(b)}</div>${b.added ? '<span class="badge ok">In the trip</span>' : adm ? '<span class="badge wait">Sent</span>' : ''}${!adm || b.email === normE(S.account?.email) ? (WS === 'biz' ? `<button class="mini" data-bkadd="${b.id}">${b.added ? 'Add again' : 'Add to my trip'}</button>` : `<button class="mini" data-wsbiz>Switch to Business to add</button>`) : ''}${adm ? `<button class="mini" data-bkdel="${b.id}">Delete</button>` : ''}</div>`).join(''); }
    if (adm && teamTab === 'trips') { const t = TEAMX.trips;
      h += t == null ? '<p>Loading team trips…</p>' : !t.length ? '<div class="note">No business trips yet. Each traveller\'s Business section shows here once it has a trip. Personal sections stay private.</div>'
        : t.map(x => `<div class="tm"><div class="pn"><b>${esc(x.name)}</b><small>${esc(x.cities.map(c => c.name + ' (' + (c.nights || 0) + ')').join(' → '))}${x.start ? ' · from ' + esc(x.start) : ''}${x.purpose ? ' · ' + esc(x.purpose) : ''}</small></div></div>`).join(''); }
    if (teamTab === 'reports') { const r = TEAMX.reports, d = TEAMX.draft;
      if (d) h += reportEditor(d, false);
      else { h += `<div style="display:flex;gap:8px;margin-bottom:10px"><button class="cta" data-rnew style="flex:1">New cost report</button>${adm && r?.length ? '<button class="pill" data-rcsv>Download CSV</button>' : ''}</div>`;
        h += r == null ? '<p>Loading reports…</p>' : !r.length ? `<div class="note">${adm ? 'No cost reports yet. Travellers submit them from Amova after a trip.' : 'You have not submitted a cost report yet.'}</div>` : r.map(x => repCard(x, adm, false)).join(''); } }
    if (adm && teamTab === 'company') h += companyForm(o) + '<button class="cta" data-org-save style="width:100%">Save company details</button>';
    if (!adm && teamTab === 'team') h += `<div class="note" style="font-size:13.5px">You are a business traveller on <b>${esc(o.name || 'your company')}</b>'s Amova account, and Amova Pro is included. Your account has two sections: <b>Personal</b> stays private; your <b>Business</b> section's trip, the bookings your company makes for you and the cost reports you submit are shared with ${esc(o.name || 'the company')}.</div>
      <div class="tm"><div class="pn"><b>You are in your ${WS === 'biz' ? 'Business' : 'Personal'} section</b><small>${WS === 'biz' ? 'This trip is shared with ' + esc(o.name || 'your company') : 'This trip is private'}</small></div><button class="mini" data-wsbiz="${WS === 'biz' ? 'me' : 'biz'}">Switch to ${WS === 'biz' ? 'Personal' : 'Business'}</button></div>
      ${WS === 'biz' ? `<div class="pf"><label for="tpPurpose">Business purpose of this trip</label><input class="input" id="tpPurpose" data-tpurpose value="${esc(S.purpose || '')}" placeholder="e.g. Client meetings"></div>` : ''}
      <button class="pill" data-tleave style="margin-top:6px">Leave this company account</button>`; }
  h += `<div style="margin-top:12px"><button class="cta ghost" data-tdone style="width:100%">Done</button></div>`;
  $('#teamIn').innerHTML = h; }
const normE = v => String(v || '').trim().toLowerCase();
function companyForm(o) { const f = (k, label, ph, extra = '') => k === 'address' ? `<div class="pf"><label for="co_${k}">${label}</label><textarea class="input addrbox" id="co_${k}" data-co="${k}" rows="2" placeholder="${esc(ph)}" ${extra}>${esc(o[k] || '')}</textarea></div>` : `<div class="pf"><label for="co_${k}">${label}</label><input class="input" id="co_${k}" data-co="${k}" placeholder="${esc(ph)}" value="${esc(o[k] || '')}" ${extra}></div>`;
  return f('name', 'Company name', 'e.g. Amova Solutions Inc.', 'autocomplete="organization"') + f('address', 'Address', 'Start typing the street and city, then pick', 'autocomplete="off" data-combo="address"') + `<div class="pf grid2"><div>${f('country', 'Country', 'Type a country, then pick', 'autocomplete="off" data-combo="country"')}</div><div>${f('taxId', 'Tax / GST number', 'Optional')}</div></div><div class="pf grid2"><div>${f('costCentre', 'Cost centre', 'Optional')}</div><div>${f('currency', 'Report currency', 'e.g. CAD')}</div></div>` + f('approver', 'Send reports to (approver or accounts)', 'name@company.com', 'type="email"'); }
async function tryJoin() { const t = localStorage.getItem(JOIN_KEY); if (!t || !cloudSess()) return;
  try { const j = await orgApi('/org/join', 'POST', { token: t }); localStorage.removeItem(JOIN_KEY); keepOrg({ ...j, active: true }); refreshPro(); toast(`Welcome to ${j.org.name || 'your company'} on Amova`); openTeam('team'); }
  catch (e) { if (/expired|withdrawn|no longer/.test(e.message)) localStorage.removeItem(JOIN_KEY); toast(e.message); openTeam('team'); } }
(() => { const m = location.search.match(/[?&]join=([\w-]{10,60})/); if (!m) return; localStorage.setItem(JOIN_KEY, m[1]); history.replaceState(null, '', location.pathname + location.search.replace(/[?&]join=[\w-]+/, '').replace(/^&/, '?') + location.hash);
  setTimeout(() => cloudSess() ? tryJoin() : openTeam('team'), 600); })();
$('#teamOpen') && ($('#teamOpen').onclick = () => openTeam());   // company accounts are no longer sold; an existing one still opens from its invitation
async function addBookingToTrip(b) { const items = [];
  if (b.kind === 'hotel') items.push({ type: 'hotel', name: b.title, addr: b.address || '', city: b.city || '', checkin: (b.start || '').slice(0, 10), checkout: (b.end || '').slice(0, 10) });
  if (b.kind === 'flight' || b.kind === 'train') { const t = (b.start || '').slice(11, 16), a = (b.end || '').slice(11, 16), mn = s => s ? +s.slice(0, 2) * 60 + +s.slice(3, 5) : null; items.push({ type: b.kind, from: b.from, to: b.to, no: b.title, date: (b.start || '').slice(0, 10), arrDate: (b.end || '').slice(0, 10), dep: mn(t), arr: mn(a) }); }
  let log = []; if (items.length && !(b.kind === 'hotel' && !items[0].checkin)) { try { log = await applyBookings(items); } catch (e) { log = ['⚠️ ' + e.message]; } }
  S.cobook = [...(S.cobook || []).filter(x => x.id !== b.id), { id: b.id, kind: b.kind, title: b.title, city: b.city || b.to || '', start: b.start, ref: b.ref, cost: b.cost, cur: b.cur }]; saveNow();
  try { await orgApi('/org/bookings/' + b.id, 'PUT', { added: true }); b.added = true; } catch (e) {}
  return log; }
$('#teamIn').addEventListener('click', async e => { const q = s => e.target.closest(s); const o = ORG.org;
  if (q('[data-tdone]')) { $('#teamSheet').classList.remove('on'); $('#setSheet').classList.add('on'); TEAMX.draft = null; BKD = null; return; }
  if (q('[data-ttab]')) { teamTab = q('[data-ttab]').dataset.ttab; TEAMX.draft = null; BKD = null; renderTeam(); if (teamTab === 'trips' || teamTab === 'reports') loadTeam(teamTab); if (teamTab === 'book') loadTeam('bookings'); return; }
  if (q('[data-tlocal]')) { teamTab = 'local'; renderTeam(); return; }
  if (q('[data-wsbiz]')) { const to = q('[data-wsbiz]').dataset.wsbiz || 'biz'; localStorage.setItem('amova.reopen', 'team:' + teamTab); switchWS(to); return; }
  if (q('[data-buy-biz]')) { const b = q('[data-buy-biz]'); b.disabled = true; track('buy:business');
    try { const r = await apiFetch('/pay/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'business', email: S.account?.email || '', back: location.origin + location.pathname }) }, 10000); const j = r.ok ? await r.json() : {}; if (j.url) { location.href = j.url; return; } } catch (x) {}
    location.href = payUrl('business'); return; }
  if (q('[data-org-save]')) { const body = {}; document.querySelectorAll('#teamIn [data-co]').forEach(i => body[i.dataset.co] = i.value.trim()); if (!body.name) { toast('Add the company name'); return; }
    try { keepOrg({ ...(await orgApi('/org', 'POST', body)), active: true }); Object.assign(BIZ, { on: true, company: body.name, address: body.address, country: body.country, taxId: body.taxId, costCentre: body.costCentre, approver: body.approver }); saveBiz(); toast('Company saved'); teamTab = 'team'; renderTeam(); } catch (x) { toast(x.message); } return; }
  const invite = async (name, email) => { const j = await orgApi('/org/members', 'POST', { name, email, back: location.origin + location.pathname }); keepOrg({ org: j.org, role: ORG.role, active: true }); renderTeam();
    if (j.emailed) toast(`Invitation emailed to ${email}`); else { try { await navigator.clipboard.writeText(j.link); toast('Added. The email did not go out, so the invitation link is copied: send it to ' + name); } catch (x) { toast('Added. Use Copy link to send the invitation'); } } };
  if (q('[data-tadd]')) { const name = $('#tmName').value.trim(), email = $('#tmEmail').value.trim(); if (!name || !/^\S+@\S+\.\S+$/.test(email)) { toast('Add a full name and a work email'); return; } try { await invite(name, email); } catch (x) { toast(x.message); } return; }
  if (q('[data-tinv]')) { const [email, name] = q('[data-tinv]').dataset.tinv.split('|'); try { await invite(name, email); } catch (x) { toast(x.message); } return; }
  if (q('[data-tcopy]')) { const l = location.origin + location.pathname + '?join=' + q('[data-tcopy]').dataset.tcopy; try { await navigator.clipboard.writeText(l); toast('Invitation link copied'); } catch (x) { prompt('Invitation link', l); } return; }
  if (q('[data-tco]')) { const [email, on] = q('[data-tco]').dataset.tco.split('|'); try { const j = await orgApi('/org/coowner', 'POST', { email, coowner: on === '1', back: location.origin + location.pathname }); keepOrg({ org: j.org, role: ORG.role }); renderTeam(); toast(on === '1' ? 'Co-owner added' : 'Now a traveller'); } catch (x) { toast(x.message); } return; }
  if (q('[data-txfer]')) { const b = q('[data-txfer]'); if (!confirmInline(b, 'Tap again to hand over')) return; try { const j = await orgApi('/org/transfer', 'POST', { email: b.dataset.txfer, back: location.origin + location.pathname }); keepOrg({ org: j.org, role: j.role || 'coowner' }); renderTeam(); toast(`${j.org.ownerName || 'They'} is now the main owner; you are a co-owner`); } catch (x) { toast(x.message); } return; }
  if (q('[data-trm]')) { const em = q('[data-trm]').dataset.trm; if (!confirmInline(q('[data-trm]'), 'Remove?')) return; try { const j = await orgApi('/org/members', 'DELETE', { email: em }); keepOrg({ org: j.org, role: ORG.role }); renderTeam(); toast('Removed'); } catch (x) { toast(x.message); } return; }
  if (q('[data-tleave]')) { if (!confirmInline(q('[data-tleave]'), 'Tap again to leave')) return; try { await orgApi('/org/members', 'DELETE', { email: S.account?.email || '' }); keepOrg({ org: null }); refreshPro(); toast('You left the company account'); renderTeam(); } catch (x) { toast(x.message); } return; }
  // bookings
  if (q('[data-bknew]')) { const ds = tripDates(); BKD = { email: (o.members || []).find(m => m.status === 'active')?.email || o.ownerEmail, kind: 'hotel', city: '', start: '', end: '', cur: o.currency || BIZ.currency || myCurrency() }; renderTeam(); return; }
  if (q('[data-bkcancel]')) { BKD = null; renderTeam(); return; }
  if (q('[data-bkind]')) { BKD.kind = q('[data-bkind]').dataset.bkind; renderTeam(); return; }
  if (q('[data-bksave]')) { if (!BKD.title) { toast('Add what was booked'); $('#bk_title')?.focus(); return; } try { const j = await orgApi('/org/bookings', 'POST', { ...BKD, back: location.origin + location.pathname }); TEAMX.bookings = [j.booking, ...(TEAMX.bookings || [])]; BKD = null; renderTeam(); toast(`Saved. ${j.booking.name} gets an email`); } catch (x) { toast(x.message); } return; }
  if (q('[data-bkdel]')) { const b = q('[data-bkdel]'); if (!confirmInline(b, 'Delete?')) return; try { await orgApi('/org/bookings/' + b.dataset.bkdel, 'DELETE'); TEAMX.bookings = TEAMX.bookings.filter(x => x.id !== b.dataset.bkdel); renderTeam(); } catch (x) { toast(x.message); } return; }
  if (q('[data-bkadd]')) { const b = (TEAMX.bookings || []).find(x => x.id === q('[data-bkadd]').dataset.bkadd); if (!b) return; q('[data-bkadd]').disabled = true; const log = await addBookingToTrip(b); renderTeam(); toast(log.length ? log.join(' · ') : 'Added to your Business trip and its cost report'); try { refresh(true); } catch (x) {} return; }
  // cost reports
  const local = teamTab === 'local';
  if (q('[data-rnew]')) { TEAMX.draft = reportDraft(); renderTeam(); return; }
  if (q('[data-rcancel]')) { TEAMX.draft = null; renderTeam(); return; }
  if (q('[data-xadd]')) { const d = TEAMX.draft; d.items.push({ date: d.from || '', cat: 'Other', desc: '', amount: '', tax: '', cur: d.currency, card: '' }); renderTeam(); return; }
  if (q('[data-xdel]')) { TEAMX.draft.items.splice(+q('[data-xdel]').dataset.xdel, 1); renderTeam(); return; }
  const meta = () => ({ name: S.account?.name || BIZ.name || '', email: S.account?.email || '' });
  if (q('[data-rprev]')) { const d = TEAMX.draft; printReport({ ...d, ...meta(), id: '', status: 'draft', items: d.items.filter(i => +i.amount > 0) }); return; }
  if (q('[data-rsave]')) { const d = TEAMX.draft, items = d.items.filter(i => +i.amount > 0); if (!items.length) { toast('Add the amount of at least one expense'); return; }
    const r = { ...d, ...meta(), items, id: 'L' + Date.now().toString(36).toUpperCase(), status: 'saved', submitted: Date.now(), total: Math.round(items.filter(i => i.cur === d.currency).reduce((a, i) => a + (+i.amount || 0), 0) * 100) / 100 };
    LREP.unshift(r); saveLrep(); TEAMX.draft = null; renderTeam(); toast('Report saved. Download the PDF to send it'); return; }
  if (q('[data-rsend]')) { const d = TEAMX.draft, items = d.items.filter(i => +i.amount > 0).map(({ rthumb, rdata, ...i }) => i); if (!items.length) { toast('Add the amount of at least one expense'); return; }
    if (TEAMX.draft.items.some(i => i.uploading)) { toast('A receipt is still uploading'); return; }
    if (TEAMX.busy) return; TEAMX.busy = true; try { const j = await orgApi('/org/reports', 'POST', { ...d, items }); TEAMX.draft = null; TEAMX.reports = [j.report, ...(TEAMX.reports || [])]; toast(`Cost report sent to ${o?.name || 'your company'}`); renderTeam(); } catch (x) { toast(x.message); } TEAMX.busy = false; return; }
  if (q('[data-rpdf]')) { const id = q('[data-rpdf]').dataset.rpdf, r = (local ? LREP : TEAMX.reports || []).find(x => x.id === id); if (r) printReport(local ? r : { ...r, uid: r.uid || '' }); return; }
  if (q('[data-rlcsv]')) { const r = LREP.find(x => x.id === q('[data-rlcsv]').dataset.rlcsv); if (r) reportsCsv([r]); return; }
  if (q('[data-rldel]')) { const b = q('[data-rldel]'); if (!confirmInline(b, 'Delete?')) return; LREP = LREP.filter(x => x.id !== b.dataset.rldel); saveLrep(); renderTeam(); return; }
  if (q('[data-rcsv]')) { reportsCsv(TEAMX.reports || []); return; }
  if (q('[data-rst]')) { const [id, status] = q('[data-rst]').dataset.rst.split('|'); try { const j = await orgApi('/org/reports/' + id, 'PUT', { status, back: location.origin + location.pathname }); TEAMX.reports = TEAMX.reports.map(r => r.id === id ? j.report : r); renderTeam(); } catch (x) { toast(x.message); } return; }
});
$('#teamIn').addEventListener('input', e => { const t = e.target, d = TEAMX.draft;
  if (t.dataset.bk && BKD) { BKD[t.dataset.bk] = t.value; if (/city|from|to|start|end/.test(t.dataset.bk)) { const ra = t.closest('.pcard')?.querySelector('.ra'); if (ra) ra.innerHTML = findLinks(BKD); } return; }
  if (t.dataset.rp && d) { d[t.dataset.rp] = t.value; return; }
  if (t.dataset.xk && d && t.dataset.xk !== 'cat') { const i = d.items[+t.dataset.xi], k = t.dataset.xk; i[k] = k === 'amount' || k === 'tax' ? t.value.replace(/[^\d.]/g, '') : t.value; if ((k === 'amount' || k === 'tax') && t.value !== i[k]) t.value = i[k];
    if (k === 'amount') { const tot = d.items.filter(x => x.cur === d.currency).reduce((a, x) => a + (+x.amount || 0), 0); const el = $('#teamIn .rtot span:last-child'); if (el) el.textContent = money(tot, d.currency); } return; }
  if (t.matches('[data-tpurpose]')) { S.purpose = t.value.slice(0, 200); saveNow(); } });
$('#teamIn').addEventListener('change', async e => { const t = e.target, d = TEAMX.draft;
  if (t.dataset.xk === 'cat' && d) { d.items[+t.dataset.xi].cat = t.value; return; }
  if (t.dataset.bk === 'email' && BKD) { BKD.email = t.value; return; }
  if (t.dataset.xrc != null && d && t.files?.[0]) { const i = d.items[+t.dataset.xrc]; let data; try { data = await shrinkImage(t.files[0]); } catch (x) { toast(x.message); return; }
    if (teamTab === 'local') { i.rdata = data; renderTeam(); toast('Receipt attached'); return; }
    i.uploading = true; i.rdata = data; renderTeam(); try { const j = await orgApi('/org/receipts', 'POST', { data, name: t.files[0].name }); i.receipt = j.id; toast('Receipt attached'); } catch (x) { delete i.rdata; toast(x.message); } delete i.uploading; renderTeam(); } });
(() => { const r = localStorage.getItem('amova.reopen'); if (!r) return; localStorage.removeItem('amova.reopen'); const [, tab] = r.split(':'); setTimeout(() => { openTeam(tab); if (tab === 'book') loadTeam('bookings'); }, 900); })();
function confirmInline(b, label) { if (b.dataset.armed) return true; b.dataset.armed = 1; const t = b.textContent; b.textContent = label; setTimeout(() => { delete b.dataset.armed; b.textContent = t; }, 3000); return false; }
renderTeamSum(); setTimeout(refreshOrg, 3500);
// ---- install Amova as an app (Android, desktop Chrome/Edge: the browser's own prompt; iPhone/iPad: Add to Home Screen) ----
const INST = { ev: null };
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || /[?&]app=1/.test(location.search) || !!window.Capacitor;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function renderInstall() { const b = $('#installBox'); if (!b) return; const show = !standalone() && (INST.ev || isIOS()); b.hidden = !show;
  if (show && isIOS()) { $('#installSub').textContent = 'Add Amova to your home screen: it opens full screen and works offline.'; $('#installBtn').textContent = 'How'; } }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); INST.ev = e; renderInstall(); });
addEventListener('appinstalled', () => { INST.ev = null; renderInstall(); toast('Amova is installed. Open it from your home screen'); try { track('app:installed'); } catch (x) {} });
$('#installBtn').onclick = async () => { if (INST.ev) { INST.ev.prompt(); try { const r = await INST.ev.userChoice; try { track('app:install-' + r.outcome); } catch (x) {} } catch (x) {} INST.ev = null; renderInstall(); return; }
  if (isIOS()) { const m = document.createElement('div'); m.className = 'sheet on'; m.id = 'iosInst'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Add Amova to your home screen');
    m.innerHTML = `<div class="card" style="max-width:420px;margin:auto"><h2>Add Amova to your home screen</h2><ol class="iosteps"><li>Tap the <b>Share</b> button <span aria-hidden="true">⬆️</span> at the bottom of Safari (on iPad, at the top).</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. Amova now opens from its own icon, full screen.</li></ol><p style="color:var(--soft);font-size:13px">In Chrome on iPhone: tap the Share button in the address bar, then <b>Add to Home Screen</b>.</p><button class="cta" style="width:100%" id="iosInstOk">Got it</button></div>`;
    document.body.appendChild(m); $('#iosInstOk').onclick = () => m.remove(); try { track('app:ios-howto'); } catch (x) {} } };
renderInstall();
// ---- Personal and Business sections: one account, two trips; the Business one is shared with the company ----
function wsAvailable() { try { return !!(BIZ.on || ORG.org); } catch (e) { return WS === 'biz'; } }
function renderWS() { const b = $('#wsBtn'); if (!b) return; const on = wsAvailable() || WS === 'biz'; b.hidden = !on; if (!on) return;
  // shows which kind of trip this is; it is chosen on Who when a trip starts
  const bz = WS === 'biz'; b.innerHTML = `<span class="wstag ${bz ? 'biz' : ''}" title="${bz ? 'Business trip, shared with your company' : 'Personal trip, private to you'}">${bz ? 'Business trip' : 'Personal trip'}</span>`; }
async function switchWS(to) { if (to === WS) return; clearTimeout(pushT); try { await pushNow(); } catch (e) {} try { localStorage.setItem(TKEY(), JSON.stringify(S)); localStorage.setItem('amova.ws', to); sessionStorage.setItem('amova.toWho', '1'); } catch (e) {}
  const keep = { account: S.account, links: S.links, ai: S.ai, welcomed: true, locAsked: S.locAsked, settings: S.settings };
  WS = to; let n = null; try { n = JSON.parse(localStorage.getItem(TKEY()) || 'null'); } catch (e) {}
  try { localStorage.setItem(TKEY(), JSON.stringify(n && n.v === 2 ? { ...n, ...keep, settings: { ...DEF, ...n.settings, gkey: keep.settings?.gkey || '' } } : { ...blank(), ...keep })); } catch (e) {}
  location.reload(); }
$('#wsBtn').onclick = e => { const b = e.target.closest('[data-ws]'); if (b) switchWS(b.dataset.ws); };
// ---- leave-time reminders: "Leave in 10 min for the Colosseum" on trip days ----
// In the iOS app they are scheduled with the phone (they arrive even when Amova is closed); on the web they arrive while Amova is open.
const REM_OPT = [[0, 'Off'], [5, '5 min before'], [10, '10 min before'], [15, '15 min before']];
const remLead = () => +S.settings.remind || 0;
const LN = () => isNative() && window.Capacitor?.Plugins?.LocalNotifications;
function renderRem() { const el = $('#remPref'); if (!el) return; const v = remLead();
  el.innerHTML = REM_OPT.map(([k, n]) => `<button class="pill sm ${v === k ? 'on' : ''}" data-rem="${k}" aria-pressed="${v === k}">${n}</button>`).join('');
  $('#remNote').textContent = !v ? 'A nudge when it\'s time to head to your next stop.' : LN() ? 'Your phone will remind you, even when Amova is closed.' : 'Reminders arrive while Amova is open in your browser.'; }
function zonedMs(date, min, tz) {   // a wall-clock time in a city's time zone → a moment
  const [y, m, d] = date.split('-').map(Number), guess = Date.UTC(y, m - 1, d, 0, min);
  try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess)).map(x => [x.type, x.value]));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute); return guess - (asUtc - guess); } catch (e) { return new Date(`${date}T00:00:00`).getTime() + min * 60000; } }
function remList() {   // upcoming reminders from the current plan
  const lead = remLead(); if (!lead || !S.plans || S.planHash !== planHash()) return [];
  const ctx = buildCtx(), days = buildDays(), out = [], now = Date.now();
  days.forEach((d, di) => { const c = dayCity(di), tz = c?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
    (daySim(ctx, days, di).sim.ev || []).forEach(e => { if (e.type !== 'leg' || !(e.min >= 3)) return; const p = S.places[e.to]; if (!p || p.type === 'base') return;
      const at = zonedMs(d.date, Math.round(e.start - lead), tz); if (at < now + 30000) return;
      out.push({ at, title: `Leave in ${lead} min for ${p.name}`, body: `About ${fmtDur(e.min)} to get there · planned ${Core.fmt(e.end)}`, day: di }); }); });
  return out.sort((a, b) => a.at - b.at).slice(0, 60);   // iPhone keeps at most 64 pending
}
let remT = null, remWeb = [];
function remSoon() { clearTimeout(remT); remT = setTimeout(remSchedule, 1500); }
async function remSchedule() {
  await Promise.all(cities().map(c => cityTz(c).catch(() => {})));
  const L = remList().map(r => ({ ...r, title: t(r.title), body: t(r.body) })), P = LN();
  if (P) { try { const old = (S.remIds || []).map(id => ({ id })); if (old.length) await P.cancel({ notifications: old });
      if (L.length) await P.schedule({ notifications: L.map((r, i) => ({ id: 7000 + i, title: r.title, body: r.body, schedule: { at: new Date(r.at), allowWhileIdle: true }, extra: { go: 1 } })) });
      S.remIds = L.map((_, i) => 7000 + i); save(); } catch (e) {} return; }
  remWeb.forEach(clearTimeout); remWeb = L.filter(r => r.at - Date.now() < 864e5).map(r => setTimeout(() => {
    if (window.Notification?.permission === 'granted') { try { new Notification(r.title, { body: r.body, icon: 'amova-icon-180.png?v=compass3', tag: 'amova-leave' }); } catch (e) { toast('⏰ ' + r.title); } } else toast('⏰ ' + r.title); }, r.at - Date.now()));
}
$('#remPref')?.addEventListener('click', async e => { const b = e.target.closest('[data-rem]'); if (!b) return; const v = +b.dataset.rem; S.settings.remind = v; save(); renderRem();
  if (v) { try { const P = LN(); if (P) { const r = await P.requestPermissions(); if (r.display !== 'granted') toast('Turn on notifications for Amova in Settings to get reminders'); }
      else if (window.Notification && Notification.permission === 'default') await Notification.requestPermission(); } catch (er) {} }
  remSchedule(); if (v) { const n = remList().length; toast(n ? `${n} reminder${n === 1 ? '' : 's'} set` : 'Reminders on — they start once your trip days have a plan'); } });
$('#foodToFam').onclick = () => setTab('family');
['#chronoPref', '#crowdPref', '#nightPref'].forEach(id => $(id).onclick = e => { const b = e.target.closest('[data-sv]'); if (!b) return; const [k, v] = b.dataset.sv.split(':'); S.settings[k] = v; memLearn(k, v);
  if (k === 'chrono') famLimits(); for (const c in spotCache) delete spotCache[c]; save(); renderPrefs(); });
$('#stamPref').onclick = e => { const b = e.target.closest('[data-stam]'); if (!b) return; S.settings.stamina = b.dataset.stam; save(); renderTravelPrefs(); };
const CONN_NOTE = {
  Uber: 'When a hop is too far to walk, Amova offers “Book Uber”: it opens the Uber app with your pickup and the next stop already filled in, so it\'s one tap to request. Booking the ride for you without that tap needs Uber\'s approval of Amova as a partner app.',
  Claude: 'You add Amova as a connector in Claude; Claude can then read and adjust this trip.', ChatGPT: 'You add Amova as an app in ChatGPT; it can then read and adjust this trip.' };
$('#setSheet').addEventListener('click', e => {
  if (e.target.closest('#impOpen')) { $('#setSheet').classList.remove('on'); openImport(); return; }
  const b = e.target.closest('[data-conn]'); if (!b) return; const k = b.dataset.conn, n = $('#aiNote'), ai = k === 'Claude' || k === 'ChatGPT';
  if (ai) { openAIConnect(k === 'Claude' ? 'claude' : 'openai'); return; }
  n.style.display = 'block';
  if (k === 'Uber') { n.style.display = 'block'; n.innerHTML = `<b>Uber</b> — ${CONN_NOTE.Uber}<br>${modes().includes('uber') ? 'Uber is on in “Getting around”.' : '<a href="#" id="uberOn">Turn on Uber in “Getting around”</a>'}`; const u = $('#uberOn'); if (u) u.onclick = ev => { ev.preventDefault(); S.settings.modes = [...modes(), 'uber']; S.matrix = null; save(); u.replaceWith('Uber is on ✓'); }; return; }
  n.innerHTML = `<b>${k}</b> — ${CONN_NOTE[k]} This sign-in goes live with the Amova server (next build step).<br>${ai ? `For now: <a href="#" id="aiCopy">copy your trip for ${k}</a> and paste it into a chat.` : `For now: <a href="#" id="impNow">import a confirmation email</a> — same result.`}`;
  if (ai) $('#aiCopy').onclick = ev => { ev.preventDefault(); navigator.clipboard.writeText(aiSummary()).then(() => toast('Trip copied — paste it into ' + k), () => toast('Copy blocked')); };
  else $('#impNow').onclick = ev => { ev.preventDefault(); $('#setSheet').classList.remove('on'); openImport(); };
});
function aiSummary() { let t = `Here is my trip plan from Amova. Help me improve it.\n\nTrip: ${cities().map(c => `${c.name} (${nightsOf(c)} nights)`).join(' → ')}, starting ${S.settings.startDate}. Pace: ${S.settings.pace}. Stamina: ${S.settings.stamina}. Food I love: ${(S.settings.foods || []).join(', ') || 'anything'}.\n`;
  if (S.plans && S.planHash === planHash()) { const ctx = buildCtx(), days = buildDays(); days.forEach((d, di) => { t += `\nDay ${di + 1} (${d.date}, ${dayCity(di).name}):\n`; (daySim(ctx, days, di).sim.ev || []).forEach(e => { if (e.type === 'visit') t += `- ${Core.fmt(e.start)} ${S.places[e.idx].name}\n`; else if (e.type === 'break' || isMeal(e.type)) { const pk = pickFor(di, e, PL().days[di]); t += `- ${Core.fmt(e.start)} ${e.type}${pk ? ' at ' + pk.name : ''}\n`; } }); }); }
  else t += '\nPlaces I picked: ' + stops().map(p => p.name).join(', ') + '\n';
  return t; }
if (/[?&]dev=1/.test(location.search)) $('#gBox').style.display = '';   // developer-only: platform keys will live on the server
function renderG() { $('#gKey').value = gkey() ? '••••••••' + gkey().slice(-4) : ''; $('#gState').innerHTML = gkey() ? '<span class="okc">On</span> — ratings, photos and reviews are shown.' : 'Off — free map data only.'; }
$('#gSave').onclick = async () => { const v = $('#gKey').value.trim(); if (v.startsWith('••')) return; S.settings.gkey = v; save(); renderG(); for (const k in gCache) delete gCache[k];
  if (v) { try { await gNearby(cur() || cities()[0] || { lat: 41.9, lng: 12.5 }, ['cafe'], 300, 1); $('#gState').innerHTML = '<span class="okc">Key works ✓</span>'; Object.keys(S.hotelBy || {}).forEach(id => gHotels(id)); } catch (e) { $('#gState').innerHTML = '<span style="color:#a33a36">' + esc(e.message) + '</span>'; } } };

// ---- Day rhythm: a visual day you shape by dragging ----
const RH0 = 6 * 60, RH1 = 24 * 60, toM = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + (m || 0); }, toT = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
// one clock across the app: Settings, the car card and the day plan all show 09:00
const hm12 = m => Core.fmt(((m % 1440) + 1440) % 1440);
function renderRhythm() {
  const el = $('#rhythm'); if (!el) return; const st = S.settings, pc = m => ((m - RH0) / (RH1 - RH0) * 100).toFixed(2) + '%';
  const ds = toM(st.dayStart || '09:00'), de = toM(st.dayEnd || '20:00'), ls = toM(st.lunchStart || '12:00'), le = toM(st.lunchEnd || '14:30'), ld = +st.lunchDur || 60, dn = toM(st.dinnerStart || '19:00'), dd = +st.dinnerDur || 75, be = +st.breakEvery || 0, bd = +st.breakDur || 0;
  const meals = [[ls, ls + ld], [dn, dn + dd]].filter(([a]) => a < de), brks = [];
  if (be > 0) for (let t = ds + be; t < de - 30; t += be) { if (!meals.some(([a, b]) => t > a - 30 && t < b + 30)) brks.push(t); }
  const free = de - ds - meals.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, de) - a), 0) - brks.length * bd;
  el.innerHTML = `<div class="ends"><div><small>Day starts</small><b>${hm12(ds)}</b></div><div><small>Day ends</small><b>${hm12(de)}</b></div></div>
    <div class="trk" id="rhTrk"><div class="span" style="left:${pc(ds)};width:calc(${pc(de)} - ${pc(ds)})"></div>
      <div class="win" style="left:${pc(ls)};width:calc(${pc(Math.max(le, ls + ld))} - ${pc(ls)})"></div>
      ${brks.map(t => `<div class="brk" style="left:${pc(t)}"></div>`).join('')}
      <div class="blk l" data-rh="lunch" role="slider" tabindex="0" aria-label="Lunch time" aria-valuetext="${hm12(ls)}" aria-valuemin="0" aria-valuemax="1440" aria-valuenow="${ls}" style="left:${pc(ls)};width:calc(${pc(ls + ld)} - ${pc(ls)})" title="Lunch">🍝</div>
      ${dn < de ? `<div class="blk d" data-rh="dinner" role="slider" tabindex="0" aria-label="Dinner time" aria-valuetext="${hm12(dn)}" aria-valuemin="0" aria-valuemax="1440" aria-valuenow="${dn}" style="left:${pc(dn)};width:calc(${pc(Math.min(dn + dd, RH1))} - ${pc(dn)})" title="Dinner">🍷</div>` : ''}
      <div class="hd" data-rh="start" role="slider" tabindex="0" aria-label="Day starts" aria-valuetext="${hm12(ds)}" aria-valuemin="0" aria-valuemax="1440" aria-valuenow="${ds}" style="left:${pc(ds)}"></div><div class="hd" data-rh="end" role="slider" tabindex="0" aria-label="Day ends" aria-valuetext="${hm12(de)}" aria-valuemin="0" aria-valuemax="1440" aria-valuenow="${de}" style="left:${pc(de)}"></div></div>
    <div class="ax">${[6, 9, 12, 15, 18, 21, 24].map(h => `<span style="left:${pc(h * 60)}">${hm12(h * 60 % 1440)}</span>`).join('')}</div>
    <div class="sum"><b>${Math.floor(free / 60)}h${free % 60 ? ' ' + (free % 60) + 'm' : ''}</b> to explore · lunch ${hm12(ls)}–${hm12(Math.max(le, ls + ld))} · dinner ${hm12(dn)}${brks.length ? ` · ${brks.length} short break${brks.length > 1 ? 's' : ''}` : ''}</div>
    <div class="ctl">
      <div class="st"><i>🍝</i><span>Lunch<b>${ld} min</b></span><button data-rs="lunchDur|-15" aria-label="Shorter lunch">−</button><button data-rs="lunchDur|15" aria-label="Longer lunch">+</button></div>
      <div class="st"><i>🍷</i><span>Dinner<b>${dd} min</b></span><button data-rs="dinnerDur|-15" aria-label="Shorter dinner">−</button><button data-rs="dinnerDur|15" aria-label="Longer dinner">+</button></div>
      <div class="st"><i>☕</i><span>Break every<b>${be ? (be % 60 ? (be / 60).toFixed(1) : be / 60) + ' h' : 'never'}</b></span><button data-rs="breakEvery|-30" aria-label="Breaks more often">−</button><button data-rs="breakEvery|30" aria-label="Breaks less often">+</button></div>
      <div class="st"><i>⏱</i><span>Break length<b>${bd} min</b></span><button data-rs="breakDur|-5" aria-label="Shorter breaks">−</button><button data-rs="breakDur|5" aria-label="Longer breaks">+</button></div>
    </div>`;
}
(() => {
  let drag = null;
  document.addEventListener('pointerdown', e => { const h = e.target.closest('#rhTrk [data-rh]'); if (!h) return; e.preventDefault(); const r = $('#rhTrk').getBoundingClientRect(), st = S.settings;
    drag = { k: h.dataset.rh, r, x0: e.clientX, ls: toM(st.lunchStart), le: toM(st.lunchEnd), dn: toM(st.dinnerStart) }; h.setPointerCapture?.(e.pointerId); });
  document.addEventListener('pointermove', e => { if (!drag) return; const { r, k } = drag, st = S.settings, snap = m => Math.round(m / 15) * 15;
    rhMove(k, snap(RH0 + (e.clientX - r.left) / r.width * (RH1 - RH0)), snap((e.clientX - drag.x0) / r.width * (RH1 - RH0)), drag); });
  function rhMove(k, at, dm, drag) { const st = S.settings, cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const ds = toM(st.dayStart), de = toM(st.dayEnd), ld = +st.lunchDur || 60;
    if (k === 'start') st.dayStart = toT(cl(at, RH0, Math.min(toM(st.lunchStart), de) - 60));
    else if (k === 'end') st.dayEnd = toT(cl(at, Math.max(ds + 120, toM(st.lunchStart) + ld), RH1));
    else if (k === 'lunch') { const n = cl(drag.ls + dm, ds, de - ld); st.lunchStart = toT(n); st.lunchEnd = toT(n + (drag.le - drag.ls)); }
    else if (k === 'dinner') st.dinnerStart = toT(cl(drag.dn + dm, toM(st.lunchStart) + ld + 60, RH1 - 30));
    renderRhythm(); }
  // keyboard: arrow keys move a handle by 15 minutes (Shift = 1 hour)
  document.addEventListener('keydown', e => { const h = e.target.closest?.('#rhTrk [data-rh]'); if (!h) return; const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d) return; e.preventDefault();
    const st = S.settings, k = h.dataset.rh, m = d * (e.shiftKey ? 60 : 15), cur = { start: toM(st.dayStart), end: toM(st.dayEnd), lunch: toM(st.lunchStart), dinner: toM(st.dinnerStart) }[k];
    rhMove(k, cur + m, m, { ls: toM(st.lunchStart), le: toM(st.lunchEnd), dn: toM(st.dinnerStart) }); save(); $(`#rhTrk [data-rh="${k}"]`)?.focus(); });
  const end = () => { if (drag) { drag = null; save(); } }; document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { const b = e.target.closest('[data-rs]'); if (!b) return; const [k, d] = b.dataset.rs.split('|'), st = S.settings, lim = { lunchDur: [15, 180], dinnerDur: [15, 240], breakEvery: [0, 360], breakDur: [0, 60] }[k];
    st[k] = Math.max(lim[0], Math.min(lim[1], (+st[k] || 0) + +d)); save(); renderRhythm(); });
})();
$('#gear').onclick = () => { { const k = document.querySelector('#setSheet .stb.on')?.dataset.stab; if (k) setTab(k); }   // the remembered tab is drawn fresh each time Settings opens
  renderRhythm(); renderPrefs(); renderConn(); renderG(); $('#aiNote').style.display = 'none'; $$('[data-s]').forEach(i => i.value = S.settings[i.dataset.s] ?? '');
  $('#dayBases').innerHTML = '<p style="font-size:13px;color:var(--soft)">Hotels are chosen per city in Stay.</p>'; if (0) $('#dayBases').innerHTML = b.length > 0 ? tripDates().map((d, i) => `<div class="row" style="padding:8px 12px"><div class="mid"><b>Day ${i + 1} · ${dayShort(i)}</b></div><select data-db="${d}" style="border:0;background:var(--cream);border-radius:10px;padding:6px">${b.map(p => `<option value="${p.id}" ${(S.dayCfg[d]?.base || b[0].id) === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`).join('') + '<p style="font-size:12px;color:var(--soft)">Changing city? Add another hotel in Stay with “Already booked?”.</p>' : '<p style="font-size:13px;color:var(--soft)">Pick a hotel first.</p>';
  $('#setSheet').classList.add('on'); { const sc = $('#setSheet .in'); if (sc) { sc.scrollTop = 0; requestAnimationFrame(() => { sc.scrollTop = 0; }); } } };   // Settings opens at its top, with its heading in view
$('#setSheet').addEventListener('change', e => { const k = e.target.dataset.s; if (k) { S.settings[k] = e.target.type === 'number' ? +e.target.value : e.target.value; save(); } const d = e.target.dataset.db; if (d) { S.dayCfg[d] = { base: e.target.value }; save(); } });
$('#exp').onclick = () => { const t = tripForCloud(); t.track = S.track; download('amova-trip.json', JSON.stringify(t), 'application/json'); };
$('#imp').onchange = async e => { try { const j = cleanTrip(JSON.parse(await e.target.files[0].text())); if (!j.cities.length) throw 0; S = { ...blank(), ...j, settings: { ...DEF, ...j.settings, gkey: S.settings?.gkey || '' }, ai: S.ai, links: S.links, account: S.account, welcomed: S.welcomed, locAsked: S.locAsked }; saveNow(); location.reload(); } catch (err) { toast('Not an Amova trip file'); } };
$('#reset').onclick = () => { if (!$('#reset').dataset.a) { $('#reset').dataset.a = 1; $('#reset').textContent = 'Tap again'; return; } S = freshTrip(); S.updatedAt = Date.now(); try { localStorage.setItem(TKEY(), JSON.stringify(S)); } catch (e) {}
  const done = () => location.reload(); if (!cloudSess()) return done();
  const body = tripForCloud(), updated = Date.now(); apiFetch(tripPath(), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trip: body, updated, clear: true }) }, 8000).then(r => { if (r.ok) { S.syncHash = hashStr(JSON.stringify(body)); S.syncedAt = updated; localStorage.setItem(TKEY(), JSON.stringify(S)); } }).catch(() => {}).finally(done); };
$('#sample').onclick = () => {
  S = freshTrip(); S.cities = [{ id: 'cRome', name: 'Roma', sub: 'Lazio, Italy', lat: 41.8933, lng: 12.4829, extent: [12.40, 41.95, 12.56, 41.85], nights: 3 }]; S.cur = 'cRome'; S.step = 'where'; S.settings.startDate = plus(1);
  [['Hotel Artemide', 41.9003, 12.4925, 'base', 0, '', '🏠'], ['Colosseum', 41.8902, 12.4922, 'stop', 90, 'must', '🏰', '09:00', '19:00'], ['Roman Forum', 41.8925, 12.4853, 'stop', 120, 'must', '🏰', '09:00', '19:00'], ['Pantheon', 41.8986, 12.4769, 'stop', 30, 'must', '⛪', '09:00', '19:00'], ['Trevi Fountain', 41.9009, 12.4833, 'stop', 20, 'must', '⛲'], ['Spanish Steps', 41.9057, 12.4823, 'stop', 20, 'nice', '⛲'], ['Piazza Navona', 41.8992, 12.4731, 'stop', 30, 'nice', '⛲'], ['Vatican Museums', 41.9065, 12.4536, 'stop', 180, 'must', '🏛️', '', '18:00', '10:00'], ["St. Peter's Basilica", 41.9022, 12.4539, 'stop', 60, 'must', '⛪', '07:00', '18:30'], ["Castel Sant'Angelo", 41.9031, 12.4663, 'stop', 75, 'nice', '🏰', '09:00', '19:30'], ['Trastevere', 41.8894, 12.4703, 'stop', 60, 'nice', '🌳'], ["Campo de' Fiori", 41.8956, 12.4722, 'stop', 30, 'nice', '⛲'], ['Galleria Borghese', 41.9142, 12.4921, 'stop', 120, 'must', '🏛️', '09:00', '19:00'], ['Gianicolo', 41.8913, 12.4613, 'stop', 30, 'nice', '🌅']]
    .forEach(a => addPlace({ name: a[0], lat: a[1], lng: a[2], type: a[3], duration: a[4] || 60, priority: a[5] || 'must', emoji: a[6], open: a[7], close: a[8], fixed: a[9] }));
  saveNow(); location.reload();
};

// ================= navigation =================
// ---- Who: the people on this trip, picked from the travelers saved once in Settings; business details for a Business trip ----
function renderWho() { const el = $('#whoBox'); if (!el) return; const M = (FAM && FAM.members) || [], who = M.length ? famWho().map(m => m.id) : [], biz = WS === 'biz';
  let h = `<div class="whohd"><h2>Who's coming?</h2><p class="lead">Pick everyone on this trip. Amova plans the pace, breaks, food and sights around them.</p></div>`;
  if (wsAvailable() || biz) h += `<div class="segc whows" role="group" aria-label="Trip type">${[['me', 'Personal trip'], ['biz', 'Business trip']].map(([k, n]) => `<button type="button" class="pill sm ${WS === k ? 'on' : ''}" data-ws="${k}">${n}</button>`).join('')}</div>`;
  if (!M.length) h += `<div class="wcard on"><span class="fav" aria-hidden="true">${S.account?.picture ? `<img src="${esc(S.account.picture)}" alt="" referrerpolicy="no-referrer">` : '🙂'}</span><div class="fmid"><b>${esc(S.account?.name || 'You')}</b><small>Add the people you travel with once; then pick them for each trip</small></div></div>`;
  h += M.map(m => { const on = who.includes(m.id), nm = m.role === 'me' ? (m.name || S.account?.name || 'You') : (m.name || FROLES.find(r => r[0] === m.role)?.[1] || 'Traveler');
    return `<button type="button" class="wcard ${on ? 'on' : ''}" data-wwho="${m.id}" aria-pressed="${on}"><span class="fav" aria-hidden="true">${famAvatar(m)}</span><span class="fmid"><b>${esc(nm)}</b><small>${m.role === 'me' ? 'You · ' : m.role === 'colleague' ? 'Colleague · ' : ''}${famLine(m)}</small>${on && famPassWarn(m) ? `<small class="wwarn">⚠️ ${esc(famPassWarn(m))}</small>` : ''}</span><span class="wchk" aria-hidden="true">${on ? '✓' : ''}</span></button>`; }).join('');
  h += `<div class="whoadd"><button class="cta ghost" data-wadd="">+ Add a traveler</button>${biz ? '<button class="cta ghost" data-wadd="colleague">+ Add a colleague</button>' : ''}</div>`;
  if (biz) { const cols = M.filter(m => m.role === 'colleague' && who.includes(m.id));
    h += `<div class="lbl">Business details</div><div class="wcard static"><span class="fav" aria-hidden="true">💼</span><span class="fmid"><b>${esc(BIZ.company.trim() || 'Your company')}</b><small>${BIZ.company.trim() ? 'On your expense reports' : 'Add the company for expense reports'}</small></span><button class="mini" data-wbiz>Edit</button></div>
      <div class="pf"><label for="wPurpose">Purpose of this trip</label><input class="input" id="wPurpose" maxlength="120" placeholder="${esc(BIZ.purpose || 'e.g. Client meetings')}" value="${esc(S.purpose || '')}"></div>`;
    if (cols.length) h += `<div class="lbl">Colleagues on this trip</div>` + cols.map(m => `<div class="wcard static"><span class="fav" aria-hidden="true">${famAvatar(m)}</span><span class="fmid"><b>${esc(m.name || 'Colleague')}</b><small>${m.invited ? 'Invited to Amova ✓' : m.email ? esc(m.email) : 'Add their email to invite them'}</small></span><button class="mini ${m.invited ? '' : 'teal'}" data-winv="${m.id}">${m.invited ? 'Invite again' : 'Invite'}</button></div>`).join('')
      + `<p class="note" style="margin-top:6px">Colleagues who aren't on Amova get an email to join and add their own preferences, so the plan fits them too.</p>`; }
  el.innerHTML = bpWelcome() + h; }
$('#whoBox').addEventListener('click', async e => { const q = s => e.target.closest(s);
  let b = q('[data-wwho]'); if (b) { const id = b.dataset.wwho, now = famWho().map(m => m.id); S.settings.who = now.includes(id) ? now.filter(x => x !== id) : [...now, id]; famApply(); save(); renderWho(); return; }
  b = q('[data-ws]'); if (b) { switchWS(b.dataset.ws); return; }
  b = q('[data-wadd]'); if (b) { famFromWho = true; openFamEd('new', b.dataset.wadd || undefined); return; }
  if (q('[data-wbiz]')) { openBiz('biz'); return; }
  b = q('[data-winv]'); if (b) { const m = FAM.members.find(x => x.id === b.dataset.winv); if (!m) return; if (!m.email) { famFromWho = true; openFamEd(m.id); return toast('Add their email, then Send invite'); }
    if (!cloudSess()) return toast('Sign in first to invite colleagues');
    b.disabled = true; try { const r = await apiFetch('/fam/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: m.email, mid: m.id, role: 'adult' }) }, 20000); const j = await r.json().catch(() => ({}));
      if (r.ok) { m.invited = Date.now(); famCommit(m); track('who:invite'); toast('✉️ Invite sent to ' + m.email); renderWho(); return; } toast(j.error || 'Could not send the invite'); } catch (x) { toast('Could not send the invite'); } b.disabled = false; } });
$('#whoBox').addEventListener('input', e => { if (e.target.id === 'wPurpose') { S.purpose = e.target.value.slice(0, 120); save(); } });
const ORDER = ['who', 'where', 'explore', 'stay', 'plan', 'go'];
function go(step) { document.documentElement.dataset.bpstep = step; if (step !== 'plan') { spotView = null; clearMk('alt'); }
  if (step === 'go' && !S.locAsked && !TEST && !window.AMOVA_EMBED) setTimeout(askLocation, 400);   // AT-09: location is asked only when the trip starts
  if (step !== 'where' && step !== 'who' && !cities().length) { toast('Add a destination first'); step = 'where'; }
  S.step = step; save(); track('step:' + step);
  $$('.step').forEach(b => { b.classList.toggle('on', b.dataset.step === step); b.classList.toggle('done', ORDER.indexOf(b.dataset.step) < ORDER.indexOf(step)); });
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + step)); $('#body').scrollTop = 0; popup?.remove();
  if (step === 'go' && S.track.day >= tripDates().length) S.track.day = 0;
  // Go and Plan show the same day: outside the trip dates Go opens on the day picked in Plan; on a trip day Plan opens on today
  if (step === 'go' && todayIdx() < 0 && !navOn && !sim) S.track.day = Math.max(0, Math.min(planDay, tripDates().length - 1));
  if (step === 'plan' && todayIdx() >= 0) planDay = todayIdx();
  refresh(true); renderFoot();
}
function refresh(fitIt) {
  const st = S.step;
  clearMk('city'); clearMk('hub');
  if (st === 'who') { renderWho(); drawWhere(!!fitIt); }
  if (st === 'where') { renderWhere(); clearMk('sugg'); clearMk('pick'); clearMk('plan'); clearMk('hotel'); clearMk('cafe'); setData('route', fc([])); setData('track', fc([])); drawWhere(!!fitIt); }
  if (st === 'explore') { if (coreStale(cur())) { delete S.suggBy[cur().id]; save(); } renderExplore(); if (!SG().length) loadSuggestions(); else drawExplore(!!fitIt); setData('track', fc([])); }
  if (st === 'stay') { renderStay(); drawStay(); loadHotels(); setData('track', fc([])); if (fitIt) fit(stopsC().map(p => [p.lat, p.lng]).concat(basesC().map(b => [b.lat, b.lng])).concat(stopsC().length ? [] : [[cur().lat, cur().lng]]), 14); }
  if (st === 'plan') { renderPlan(); }
  if (st === 'go') { renderGo(); drawPlanMap(!!fitIt); redrawTrack(); drawExtras(S.track.day); }
  if (st !== 'plan' && st !== 'go') clearMk('extra');
  if (st !== 'go') { meMk?.remove(); meMk = null; setData('nav', fc([])); }
  renderBud();
}
function renderFoot() {
  const st = S.step, F = $('#foot'); const n = stops().length;
  if (st === 'who') F.innerHTML = `<button class="cta" onclick="go('where')">${cities().length ? 'Next: Where →' : 'Next: choose where →'}</button>`;
  else if (st === 'where') F.innerHTML = `<button class="cta" ${cities().length ? '' : 'disabled'} onclick="S.cur=cities()[0]?.id;go('explore')">${cities().length ? `Explore ${esc(cities()[0].name)} →` : 'Add a city to start'}</button>`;
  else if (st === 'explore') { const i = cityIndex(cur()?.id), nx = cities()[i + 1], m = stopsC().length;
    F.innerHTML = nx && m ? `<button class="cta" onclick="S.cur='${nx.id}';exCat='all';go('explore')">${m} picked · Next: ${esc(nx.name)} →</button>` : `<button class="cta" ${n ? '' : 'disabled'} onclick="S.cur=cities()[0].id;go('stay')">${n ? `${n} picked · Where to stay →` : 'Tap + to pick places'}</button>`; }
  else if (st === 'stay') { const nb = cities().find(c => !baseOf(c.id));
    F.innerHTML = !nb ? `<button class="cta" onclick="go('plan')">Plan my days →</button>` : nb.id === cur()?.id ? `<button class="cta" onclick="go('plan')" title="Days start from the city centre until you choose a hotel">Plan my days — choose a hotel later →</button>` : `<button class="cta" onclick="S.cur='${nb.id}';refresh(true);renderFoot()">Next: hotel in ${esc(nb.name)} →</button>`; }
  else if (st === 'plan') F.innerHTML = `<button class="cta teal" onclick="go('go')">Start the day →</button>`;
  else F.innerHTML = '';
}
$$('.step').forEach(b => b.onclick = () => go(b.dataset.step));
document.addEventListener('click', e => { if (!e.target.closest('.field')) $$('.drop').forEach(d => d.style.display = 'none'); });
// mobile sheet sizes
const SIZES = ['30vh', '50vh', '78vh']; let sz = 1;
$('#handle').onclick = () => { if (dragMoved) return; sz = (sz + 1) % 3; $('#panel').style.setProperty('--sheet', SIZES[sz]); };
// drag the sheet with a finger; it snaps to the nearest of three heights
let dragY = null, dragH = 0, dragMoved = false;
const grab = $('#handle');
['pointerdown'].forEach(ev => grab.addEventListener(ev, e => { if (!isMobile()) return; dragY = e.clientY; dragH = $('#panel').offsetHeight; dragMoved = false; $('#panel').style.transition = 'none'; grab.setPointerCapture?.(e.pointerId); }));
grab.addEventListener('pointermove', e => { if (dragY == null) return; const dy = dragY - e.clientY; if (Math.abs(dy) > 4) dragMoved = true; const h = Math.max(innerHeight * 0.18, Math.min(innerHeight * 0.86, dragH + dy)); $('#panel').style.setProperty('--sheet', h + 'px'); });
grab.addEventListener('pointerup', e => { if (dragY == null) return; dragY = null; $('#panel').style.transition = '';
  const h = $('#panel').offsetHeight, targets = SIZES.map(v => parseFloat(v) / 100 * innerHeight); sz = targets.reduce((bi, t, i) => Math.abs(t - h) < Math.abs(targets[bi] - h) ? i : bi, 0);
  $('#panel').style.setProperty('--sheet', SIZES[sz]); setTimeout(() => dragMoved = false, 50); });
// keyboard open on phones → hide the tab bar so the input stays visible
document.addEventListener('focusin', e => { if (isMobile() && e.target.matches('input,textarea')) document.body.classList.add('kb'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches?.('input,textarea')) document.body.classList.remove('kb'); }, 100));

// on phones the steps become a floating tab bar (must live outside the blurred sheet)
function placeTabs() { const st = $('.steps'), top = $('.top'), g = $('#gear'); const w = $('#wsBtn'); if (w) { if (isMobile()) { if (w.parentElement !== document.body) { document.body.appendChild(w); w.classList.add('floatws'); } } else if (w.parentElement === document.body) { top.insertBefore(w, g.parentElement === top ? g : null); w.classList.remove('floatws'); } } if (isMobile()) { if (st.parentElement !== document.body) document.body.appendChild(st); if (g.parentElement !== document.body) { document.body.appendChild(g); g.classList.add('floatgear'); } } else { if (st.parentElement === document.body) top.after(st); if (g.parentElement === document.body) { top.appendChild(g); g.classList.remove('floatgear'); } } }
placeTabs(); addEventListener('resize', placeTabs);
setTimeout(() => remLead() && remSchedule(), 4000);   // re-arm leave-time reminders when Amova opens
if (isNative()) try { window.Capacitor.Plugins.LocalNotifications?.addListener('localNotificationActionPerformed', () => { go('go'); if (!navOn && todayIdx() >= 0) startNav(); }); } catch (e) {}
if (isNative()) try { window.Capacitor.Plugins.App?.addListener('appUrlOpen', ev => { if (/^amova:\/\/go/.test(ev.url || '')) { go('go'); if (!navOn && todayIdx() >= 0) startNav(); } }); } catch (e) {}   // tapping the lock-screen Live Activity opens Go
if (!window.AMOVA_EMBED && 'serviceWorker' in navigator && location.protocol === 'https:' && !/[?&]test=1/.test(location.search)) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
addEventListener('offline', () => toast('You\'re offline — your trip still works; maps and searches return when you reconnect')); addEventListener('online', () => { toast('Back online'); if (typeof cloudStart === 'function') cloudStart(); });

// ================= translation =================
// Every piece of English text on screen is looked up in the dictionary (built into the page) and shown in the chosen language; text that changes (counts, names) is matched by patterns.
const I18N = {"No place by that name. Check the spelling, or try the nearest city.":["Aucun lieu de ce nom. Vérifiez l'orthographe ou essayez la ville la plus proche.","No hay ningún lugar con ese nombre. Revisa la ortografía o prueba con la ciudad más cercana.","جایی با این نام پیدا نشد. املا را بررسی کنید یا نزدیک‌ترین شهر را امتحان کنید.","لا يوجد مكان بهذا الاسم. تحقق من الإملاء أو جرّب أقرب مدينة."],"Nothing by that name here. Try another spelling.":["Rien de ce nom ici. Essayez une autre orthographe.","No hay nada con ese nombre aquí. Prueba otra ortografía.","چیزی با این نام اینجا نیست. املای دیگری را امتحان کنید.","لا شيء بهذا الاسم هنا. جرّب تهجئة أخرى."],"Where to next?":["Où allez-vous ?","¿A dónde vamos?","مقصد بعدی کجاست؟","إلى أين وجهتك التالية؟"],"Your trips":["Vos voyages","Tus viajes","سفرهای شما","رحلاتك"],"nights":["nuits","noches","شب","ليالٍ"],"Trip":["Voyage","Viaje","سفر","رحلة"],"(enable “Places API (New)”; Google's free monthly allowance covers personal use).":["(activez « Places API (New) » ; le quota mensuel gratuit de Google suffit pour un usage personnel).","(activa «Places API (New)»; la cuota mensual gratuita de Google cubre el uso personal).","(«Places API (New)» را فعال کنید؛ سهمیهٔ ماهانهٔ رایگان گوگل برای استفادهٔ شخصی کافی است).","(فعّل «Places API (New)»؛ الحصة الشهرية المجانية من Google تكفي للاستخدام الشخصي)."],"+ Add":["+ Ajouter","+ Añadir","+ افزودن","+ إضافة"],"4★ and up":["4★ et plus","4★ o más","۴★ و بالاتر","4★ فأعلى"],"A bit too full — tap × on a stop to lighten it.":["Un peu trop chargé — touchez × sur un arrêt pour alléger.","Demasiado lleno — toca × en una parada para aligerarlo.","کمی شلوغ است — برای سبک‌تر شدن، روی × یک توقف بزنید.","مزدحم قليلًا — اضغط × على محطة لتخفيفه."],"A companion changed the trip — showing their version":["Un compagnon a modifié le voyage — voici sa version","Un acompañante cambió el viaje: se muestra su versión","همسفرتان سفر را تغییر داد — نسخهٔ او نمایش داده می‌شود","غيّر أحد المرافقين الرحلة — نعرض نسخته"],"AI engine":["Moteur d'IA","Motor de IA","موتور هوش مصنوعی","محرك الذكاء الاصطناعي"],"API key":["Clé API","Clave API","کلید API","مفتاح API"],"Account and trip deleted":["Compte et voyage supprimés","Cuenta y viaje eliminados","حساب و سفر حذف شد","تم حذف الحساب والرحلة"],"Add":["Ajouter","Añadir","افزودن","إضافة"],"Add a Google account":["Ajouter un compte Google","Añadir una cuenta de Google","افزودن حساب گوگل","إضافة حساب Google"],"Add a Google or Microsoft account first":["Ajoutez d'abord un compte Google ou Microsoft","Primero añade una cuenta de Google o Microsoft","ابتدا یک حساب گوگل یا مایکروسافت اضافه کنید","أضف حساب Google أو Microsoft أولًا"],"Add a Microsoft account":["Ajouter un compte Microsoft","Añadir una cuenta de Microsoft","افزودن حساب مایکروسافت","إضافة حساب Microsoft"],"Add a city":["Ajouter une ville","Añadir una ciudad","افزودن شهر","إضافة مدينة"],"Add a city to start":["Ajoutez une ville pour commencer","Añade una ciudad para empezar","برای شروع یک شهر اضافه کنید","أضف مدينة للبدء"],"Add a destination first":["Ajoutez d'abord une destination","Primero añade un destino","ابتدا یک مقصد اضافه کنید","أضف وجهة أولًا"],"Add account":["Ajouter un compte","Añadir cuenta","افزودن حساب","إضافة حساب"],"Add another city":["Ajouter une autre ville","Añadir otra ciudad","افزودن شهر دیگر","إضافة مدينة أخرى"],"Add to calendar":["Ajouter au calendrier","Añadir al calendario","افزودن به تقویم","إضافة إلى التقويم"],"Add to day 1":["Ajouter au jour 1","Añadir al día 1","افزودن به روز ۱","إضافة إلى اليوم 1"],"Added":["Ajouté","Añadido","افزوده شد","تمت الإضافة"],"Adding":["Ajout de","Añadiendo","در حال افزودن","جارٍ إضافة"],"Address from your booking":["Adresse de votre réservation","Dirección de tu reserva","نشانی از رزرو شما","العنوان من حجزك"],"Aerial view":["Vue aérienne","Vista aérea","نمای هوایی","منظر جوي"],"Airbnb shows the exact address in your trip details once the booking is confirmed.":["Airbnb affiche l'adresse exacte dans les détails du voyage une fois la réservation confirmée.","Airbnb muestra la dirección exacta en los detalles del viaje cuando se confirma la reserva.","ایربی‌ان‌بی پس از تأیید رزرو، نشانی دقیق را در جزئیات سفر نشان می‌دهد.","تعرض Airbnb العنوان الدقيق في تفاصيل الرحلة بعد تأكيد الحجز."],"Allow location":["Autoriser la localisation","Permitir ubicación","اجازهٔ دسترسی به موقعیت","السماح بالموقع"],"Allow location when asked":["Autorisez la localisation quand on vous le demande","Permite la ubicación cuando se te pida","هنگام درخواست، اجازهٔ موقعیت را بدهید","اسمح بالموقع عند الطلب"],"Already booked? Add your rental":["Déjà réservé ? Ajoutez votre location","¿Ya reservaste? Añade tu alquiler","قبلاً رزرو کرده‌اید؟ خودروی اجاره‌ای را اضافه کنید","حجزت بالفعل؟ أضف سيارتك المستأجرة"],"Already booked? Find your flights & hotels automatically":["Déjà réservé ? Retrouvez vos vols et hôtels automatiquement","¿Ya reservaste? Encuentra tus vuelos y hoteles automáticamente","قبلاً رزرو کرده‌اید؟ پروازها و هتل‌هایتان را خودکار پیدا کنید","حجزت بالفعل؟ اعثر على رحلاتك وفنادقك تلقائيًا"],"Already booked? Find your hotel":["Déjà réservé ? Trouvez votre hôtel","¿Ya reservaste? Busca tu hotel","قبلاً رزرو کرده‌اید؟ هتلتان را پیدا کنید","حجزت بالفعل؟ اعثر على فندقك"],"Already in your list":["Déjà dans votre liste","Ya está en tu lista","از قبل در فهرست شماست","موجود في قائمتك بالفعل"],"Any day":["N'importe quel jour","Cualquier día","هر روزی","أي يوم"],"Asian":["Asiatique","Asiática","آسیایی","آسيوي"],"Ask Amova":["Demander à Amova","Preguntar an Amova","از Amova بپرسید","اسأل Amova"],"Ask anything about your trip…":["Posez une question sur votre voyage…","Pregunta lo que quieras sobre tu viaje…","هر سؤالی دربارهٔ سفرتان بپرسید…","اسأل أي شيء عن رحلتك…"],"At":["À","A las","ساعت","الساعة"],"Auto-adjust: On":["Ajustement auto : activé","Ajuste automático: activado","تنظیم خودکار: روشن","الضبط التلقائي: مفعّل"],"Back at Hotel Artemide":["Retour à Hotel Artemide","Vuelta a Hotel Artemide","بازگشت به Hotel Artemide","العودة إلى Hotel Artemide"],"Back online":["De nouveau en ligne","Conexión restablecida","دوباره آنلاین شدید","عاد الاتصال"],"Balanced":["Équilibré","Equilibrado","متعادل","متوازن"],"Book":["Réserver","Reservar","رزرو","احجز"],"Book Uber":["Réserver un Uber","Pedir Uber","رزرو اوبر","احجز Uber"],"Book Uber ↗":["Réserver un Uber ↗","Pedir Uber ↗","رزرو اوبر ↗","احجز Uber ↗"],"Book rides between your stops":["Réservez des trajets entre vos arrêts","Reserva viajes entre tus paradas","بین توقف‌ها خودرو رزرو کنید","احجز رحلات بين محطاتك"],"Book ↗":["Réserver ↗","Reservar ↗","رزرو ↗","احجز ↗"],"Booked an Airbnb? Add it to your trip":["Vous avez réservé un Airbnb ? Ajoutez-le à votre voyage","¿Reservaste un Airbnb? Añádelo a tu viaje","ایربی‌ان‌بی رزرو کرده‌اید؟ به سفرتان اضافه کنید","حجزت Airbnb؟ أضفه إلى رحلتك"],"Booking ref (optional)":["Référence de réservation (facultatif)","Referencia de reserva (opcional)","کد رزرو (اختیاری)","رقم الحجز (اختياري)"],"Bookings added to your trip":["Réservations ajoutées à votre voyage","Reservas añadidas a tu viaje","رزروها به سفرتان اضافه شد","تمت إضافة الحجوزات إلى رحلتك"],"Break every":["Pause toutes les","Pausa cada","استراحت هر","استراحة كل"],"Break length":["Durée de la pause","Duración de la pausa","مدت استراحت","مدة الاستراحة"],"Breaks less often":["Pauses moins fréquentes","Pausas menos frecuentes","استراحت کمتر","استراحات أقل"],"Breaks more often":["Pauses plus fréquentes","Pausas más frecuentes","استراحت بیشتر","استراحات أكثر"],"Budget":["Petit budget","Económico","اقتصادی","اقتصادي"],"Building your days…":["Préparation de vos journées…","Preparando tus días…","در حال ساختن روزهایتان…","جارٍ إعداد أيامك…"],"By continuing you agree to the":["En continuant, vous acceptez les","Al continuar aceptas los","با ادامه، شما می‌پذیرید","بالمتابعة فإنك توافق على"],"Can edit":["Peut modifier","Puede editar","امکان ویرایش","يمكنه التعديل"],"Copy link (they get their own copy)":["Copier le lien (ils reçoivent leur propre copie)","Copiar enlace (reciben su propia copia)","کپی پیوند (یک نسخهٔ جدا می‌گیرند)","نسخ الرابط (يحصلون على نسختهم الخاصة)"],"Copy link":["Copier le lien","Copiar enlace","کپی پیوند","نسخ الرابط"],"Can view":["Peut consulter","Puede ver","فقط مشاهده","يمكنه العرض"],"Cancel":["Annuler","Cancelar","لغو","إلغاء"],"Cancel ride":["Annuler la course","Cancelar viaje","لغو سفر","إلغاء الرحلة"],"Change ›":["Changer ›","Cambiar ›","تغییر ›","تغيير ›"],"Changing city? Add another hotel in Stay with “Already booked?”.":["Vous changez de ville ? Ajoutez un autre hôtel dans Séjour avec « Déjà réservé ? ».","¿Cambias de ciudad? Añade otro hotel en Estancia con «¿Ya reservaste?».","شهر عوض می‌شود؟ در «اقامت» با «قبلاً رزرو کرده‌اید؟» هتل دیگری اضافه کنید.","تغيّر المدينة؟ أضف فندقًا آخر في «الإقامة» عبر «حجزت بالفعل؟»."],"Checking opening hours…":["Vérification des horaires d'ouverture…","Comprobando horarios de apertura…","در حال بررسی ساعات کاری…","جارٍ التحقق من مواعيد الفتح…"],"Chosen ✓":["Choisi ✓","Elegido ✓","انتخاب شد ✓","تم الاختيار ✓"],"Cities you'll visit":["Villes que vous visiterez","Ciudades que visitarás","شهرهایی که می‌بینید","المدن التي ستزورها"],"City or region":["Ville ou région","Ciudad o región","شهر یا منطقه","مدينة أو منطقة"],"Clear day":["Ciel dégagé","Despejado","آفتابی","صافٍ"],"Click to see other options":["Cliquez pour voir d'autres options","Haz clic para ver otras opciones","برای گزینه‌های دیگر کلیک کنید","انقر لرؤية خيارات أخرى"],"Close":["Fermer","Cerrar","بستن","إغلاق"],"Closes":["Ferme à","Cierra","بسته می‌شود","يغلق"],"Closest":["Le plus proche","Más cercano","نزدیک‌ترین","الأقرب"],"Coffee break":["Pause café","Pausa para café","استراحت قهوه","استراحة قهوة"],"Company":["Loueur","Empresa","شرکت","الشركة"],"Compare prices for your dates":["Comparez les prix pour vos dates","Compara precios para tus fechas","قیمت‌ها را برای تاریخ‌هایتان مقایسه کنید","قارن الأسعار لتواريخك"],"Connect Claude or ChatGPT in Settings to plan by chat.":["Connectez Claude ou ChatGPT dans Réglages pour planifier en discutant.","Conecta Claude o ChatGPT en Ajustes para planificar chateando.","برای برنامه‌ریزی با گفتگو، Claude یا ChatGPT را در تنظیمات وصل کنید.","اربط Claude أو ChatGPT في الإعدادات للتخطيط بالمحادثة."],"Connect now":["Connecter","Conectar ahora","اتصال","اربط الآن"],"Connected":["Connecté","Conectado","متصل","متصل"],"Connected ✓":["Connecté ✓","Conectado ✓","متصل ✓","متصل ✓"],"Continue with Apple":["Continuer avec Apple","Continuar con Apple","ادامه با اپل","المتابعة باستخدام Apple"],"Continue with Google":["Continuer avec Google","Continuar con Google","ادامه با گوگل","المتابعة باستخدام Google"],"Continue with Microsoft":["Continuer avec Microsoft","Continuar con Microsoft","ادامه با مایکروسافت","المتابعة باستخدام Microsoft"],"Continue without an account":["Continuer sans compte","Continuar sin cuenta","ادامه بدون حساب","المتابعة بدون حساب"],"Copied — paste it anywhere":["Copié — collez-le où vous voulez","Copiado: pégalo donde quieras","کپی شد — هر جا خواستید بچسبانید","تم النسخ — الصقه أينما شئت"],"Copied ✓":["Copié ✓","Copiado ✓","کپی شد ✓","تم النسخ ✓"],"Copy blocked":["Copie bloquée","Copia bloqueada","کپی مسدود شد","النسخ محظور"],"Copy edit link":["Copier le lien de modification","Copiar enlace de edición","کپی پیوند ویرایش","نسخ رابط التعديل"],"Copy plan":["Copier le programme","Copiar plan","کپی برنامه","نسخ الخطة"],"Copy view link":["Copier le lien de lecture","Copiar enlace de vista","کپی پیوند مشاهده","نسخ رابط العرض"],"Could not reach Amova. Check your connection and try again.":["Impossible de joindre Amova. Vérifiez votre connexion et réessayez.","No se pudo conectar con Amova. Revisa tu conexión e inténtalo de nuevo.","اتصال به Amova برقرار نشد. اتصال اینترنت را بررسی و دوباره تلاش کنید.","تعذّر الوصول إلى Amova. تحقّق من الاتصال وحاول مجددًا."],"Could not save the map — check your connection and try again":["Impossible d'enregistrer la carte — vérifiez votre connexion et réessayez","No se pudo guardar el mapa: revisa tu conexión e inténtalo de nuevo","ذخیرهٔ نقشه ممکن نشد — اتصال را بررسی و دوباره تلاش کنید","تعذّر حفظ الخريطة — تحقّق من الاتصال وحاول مجددًا"],"Could not send. Check your connection and try again.":["Envoi impossible. Vérifiez votre connexion et réessayez.","No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.","ارسال نشد. اتصال را بررسی و دوباره تلاش کنید.","تعذّر الإرسال. تحقّق من الاتصال وحاول مجددًا."],"Could not start a live trip — check your connection":["Impossible de lancer un voyage partagé — vérifiez votre connexion","No se pudo iniciar un viaje en vivo: revisa tu conexión","سفر زنده شروع نشد — اتصال را بررسی کنید","تعذّر بدء رحلة مباشرة — تحقّق من الاتصال"],"Couldn't find that airport. Try its city and code, like \"Rome FCO\", or the flight number.":["Aéroport introuvable. Essayez la ville et le code, comme « Rome FCO », ou le numéro de vol.","No encontramos ese aeropuerto. Prueba con la ciudad y el código, como «Rome FCO», o el número de vuelo.","این فرودگاه پیدا نشد. شهر و کد آن، مثل «Rome FCO»، یا شمارهٔ پرواز را امتحان کنید.","لم نعثر على هذا المطار. جرّب المدينة والرمز مثل «Rome FCO» أو رقم الرحلة."],"Couldn't find that station.":["Gare introuvable.","No encontramos esa estación.","این ایستگاه پیدا نشد.","لم نعثر على هذه المحطة."],"Couldn't load suggestions — search instead":["Suggestions indisponibles — utilisez la recherche","No se pudieron cargar sugerencias: usa la búsqueda","پیشنهادها بارگیری نشد — جستجو کنید","تعذّر تحميل الاقتراحات — استخدم البحث"],"Couldn't read that link":["Impossible de lire ce lien","No se pudo leer ese enlace","این پیوند خوانده نشد","تعذّرت قراءة هذا الرابط"],"Date":["Date","Fecha","تاریخ","التاريخ"],"Day ends":["Fin de journée","Fin del día","پایان روز","نهاية اليوم"],"Day overview":["Aperçu du jour","Resumen del día","نمای کلی روز","نظرة على اليوم"],"Account":["Compte","Cuenta","حساب","الحساب"],"Preferences":["Préférences","Preferencias","ترجیحات","التفضيلات"],"Payment":["Paiement","Pago","پرداخت","الدفع"],"Business":["Entreprise","Empresa","کسب‌وکار","الأعمال"],"Navigation":["Navigation","Navegación","مسیریابی","التنقل"],"Settings sections":["Sections des réglages","Secciones de ajustes","بخش‌های تنظیمات","أقسام الإعدادات"],"Describe your trip":["Décrivez votre voyage", "Describe tu viaje", "سفرتان را توصیف کنید", "صِف رحلتك"],"Say it — Amova sets it up and plans every day":["Dites-le — Amova prépare tout et planifie chaque jour", "Dilo — Amova lo prepara y planifica cada día", "بگویید — Amova همه را تنظیم و هر روز را برنامه‌ریزی می‌کند", "قلها — يجهّز Amova كل شيء ويخطط كل يوم"],"Say where and when, who's coming, how you like to travel and what you love. Amova sets everything up and plans each day.":["Dites où et quand, qui vient, comment vous aimez voyager et ce que vous aimez. Amova prépare tout et planifie chaque jour.", "Di adónde y cuándo, quién viene, cómo te gusta viajar y qué te encanta. Amova lo prepara todo y planifica cada día.", "بگویید کجا و کی، چه کسانی همراه‌اند، چطور سفر را دوست دارید و به چه علاقه دارید. Amova همه را تنظیم و هر روز را برنامه‌ریزی می‌کند.", "قل إلى أين ومتى، ومن سيرافقك، وكيف تحب أن تسافر وما تحبه. يجهّز Amova كل شيء ويخطط كل يوم."],"Tap the microphone and talk":["Touchez le micro et parlez", "Toca el micrófono y habla", "روی میکروفون بزنید و صحبت کنید", "انقر على الميكروفون وتحدث"],"Listening… tap again when you're done":["J'écoute… touchez encore quand vous avez fini", "Escuchando… toca de nuevo cuando termines", "در حال گوش دادن… وقتی تمام شد دوباره بزنید", "أستمع… انقر مرة أخرى عند الانتهاء"],"Got it. Add more, edit, or tap Plan my trip":["Compris. Ajoutez, modifiez ou touchez Planifier mon voyage", "Entendido. Añade más, edita o toca Planificar mi viaje", "گرفتم. بیشتر بگویید، ویرایش کنید یا «برنامه‌ریزی سفر» را بزنید", "فهمت. أضف المزيد أو عدّل أو انقر على خطط رحلتي"],"What you said":["Ce que vous avez dit", "Lo que dijiste", "آنچه گفتید", "ما قلته"],"Or type it here":["Ou tapez-le ici", "O escríbelo aquí", "یا اینجا بنویسید", "أو اكتبه هنا"],"Connect Claude or ChatGPT to turn what you say into a plan.":["Connectez Claude ou ChatGPT pour transformer vos mots en plan.", "Conecta Claude o ChatGPT para convertir lo que dices en un plan.", "Claude یا ChatGPT را وصل کنید تا گفته‌هایتان به برنامه تبدیل شود.", "اربط Claude أو ChatGPT لتحويل كلامك إلى خطة."],"Voice isn't available in this browser — type your trip below":["La voix n'est pas disponible dans ce navigateur — tapez votre voyage ci-dessous", "La voz no está disponible en este navegador: escribe tu viaje abajo", "صدا در این مرورگر در دسترس نیست — سفرتان را پایین بنویسید", "الصوت غير متاح في هذا المتصفح — اكتب رحلتك أدناه"],"Talk to Amova":["Parler à Amova", "Habla con Amova", "با Amova صحبت کنید", "تحدث إلى Amova"],"Say your trip — Amova sets it up, plans every day and answers you":["Dites votre voyage — Amova le prépare, planifie chaque jour et vous répond", "Di tu viaje: Amova lo prepara, planifica cada día y te responde", "سفرتان را بگویید — Amova آن را تنظیم، هر روز را برنامه‌ریزی و به شما پاسخ می‌دهد", "قل رحلتك — يجهّزها Amova ويخطط كل يوم ويرد عليك"],"Tap and talk. Amova answers and keeps listening.":["Touchez et parlez. Amova répond et continue d'écouter.", "Toca y habla. Amova responde y sigue escuchando.", "بزنید و صحبت کنید. Amova پاسخ می‌دهد و به گوش دادن ادامه می‌دهد.", "انقر وتحدث. يرد Amova ويواصل الاستماع."],"Listening…":["J'écoute…", "Escuchando…", "در حال گوش دادن…", "أستمع…"],"Amova is answering… tap to interrupt":["Amova répond… touchez pour l'interrompre", "Amova responde… toca para interrumpir", "Amova پاسخ می‌دهد… برای قطع کردن بزنید", "يرد Amova… انقر للمقاطعة"],"Or type here":["Ou tapez ici", "O escribe aquí", "یا اینجا بنویسید", "أو اكتب هنا"],"Paused. Tap to talk again.":["En pause. Touchez pour parler à nouveau.", "En pausa. Toca para volver a hablar.", "متوقف شد. برای صحبت دوباره بزنید.", "متوقف. انقر للتحدث مجددًا."],"Day rhythm":["Rythme de la journée","Ritmo del día","ریتم روز","إيقاع اليوم"],"Day starts":["Début de journée","Inicio del día","شروع روز","بداية اليوم"],"Delete account":["Supprimer le compte","Eliminar cuenta","حذف حساب","حذف الحساب"],"Demo day finished 🎉":["Journée démo terminée 🎉","Día de demostración terminado 🎉","روز نمایشی تمام شد 🎉","انتهى يوم العرض 🎉"],"Demo walk":["Balade démo","Paseo de demostración","پیاده‌روی نمایشی","جولة تجريبية"],"Departs":["Départ","Sale","حرکت","المغادرة"],"Desserts & coffee":["Desserts et café","Postres y café","دسر و قهوه","حلويات وقهوة"],"Dinner":["Dîner","Cena","شام","العشاء"],"Dinner time":["Heure du dîner","Hora de cenar","زمان شام","وقت العشاء"],"Directions":["Itinéraire","Cómo llegar","مسیریابی","الاتجاهات"],"Disconnect":["Déconnecter","Desconectar","قطع اتصال","فصل"],"Done":["Terminé","Listo","انجام شد","تم"],"Drinks":["Verres","Bebidas","نوشیدنی","مشروبات"],"Easy":["Tranquille","Suave","آسان","سهل"],"Edit":["Modifier","Editar","ویرایش","تعديل"],"Email, if you'd like a reply (optional)":["E-mail, si vous souhaitez une réponse (facultatif)","Correo, si quieres respuesta (opcional)","ایمیل، اگر پاسخ می‌خواهید (اختیاری)","البريد الإلكتروني إن أردت ردًا (اختياري)"],"Enjoy the ride":["Bon trajet","Disfruta el viaje","سفر خوبی داشته باشید","استمتع بالرحلة"],"Everything is ready. Have a wonderful trip.":["Tout est prêt. Excellent voyage !","Todo está listo. ¡Que tengas un viaje maravilloso!","همه‌چیز آماده است. سفر خوبی داشته باشید.","كل شيء جاهز. نتمنى لك رحلة رائعة."],"Explore":["Explorer","Explorar","کاوش","استكشف"],"Export":["Exporter","Exportar","خروجی","تصدير"],"Export path":["Exporter le parcours","Exportar recorrido","خروجی مسیر","تصدير المسار"],"Find tickets ↗":["Trouver des billets ↗","Buscar billetes ↗","یافتن بلیت ↗","ابحث عن تذاكر ↗"],"Finding the airport…":["Recherche de l'aéroport…","Buscando el aeropuerto…","در حال یافتن فرودگاه…","جارٍ البحث عن المطار…"],"Finding your flight…":["Recherche de votre vol…","Buscando tu vuelo…","در حال یافتن پرواز شما…","جارٍ البحث عن رحلتك…"],"Finding you…":["Localisation…","Buscándote…","در حال یافتن موقعیت شما…","جارٍ تحديد موقعك…"],"Fine dining":["Gastronomique","Alta cocina","رستوران مجلل","مطاعم فاخرة"],"First day":["Premier jour","Primer día","روز اول","اليوم الأول"],"Flight number or airport":["Numéro de vol ou aéroport","Número de vuelo o aeropuerto","شمارهٔ پرواز یا فرودگاه","رقم الرحلة أو المطار"],"Flights, trains and hotel stays from your calendar.":["Vols, trains et hôtels tirés de vos e-mails et de votre calendrier.","Vuelos, trenes y hoteles de tu correo y calendario.","پروازها، قطارها و هتل‌ها از ایمیل و تقویم شما.","رحلات وقطارات وإقامات فندقية من بريدك وتقويمك."],"Food spots":["Où manger","Dónde comer","جاهای غذا","أماكن الطعام"],"Food you love":["Cuisines préférées","Comida que te gusta","غذاهای مورد علاقه","أطعمة تحبها"],"Found":["Trouvé","Encontrado","پیدا شد","تم العثور"],"From Gmail: ⋮ → Download message · Outlook: Save as":["Depuis Gmail : ⋮ → Télécharger le message · Outlook : Enregistrer sous","Desde Gmail: ⋮ → Descargar mensaje · Outlook: Guardar como","از جیمیل: ⋮ ← دانلود پیام · اوت‌لوک: ذخیره به‌عنوان","من Gmail: ⋮ ← تنزيل الرسالة · Outlook: حفظ باسم"],"Fun & kids":["Sorties en famille","Diversión y niños","تفریح و کودکان","ترفيه وأطفال"],"Get a key":["Obtenir une clé","Obtener una clave","دریافت کلید","احصل على مفتاح"],"Getting around":["Se déplacer","Cómo moverse","رفت‌وآمد","التنقّل"],"Getting directions…":["Calcul de l'itinéraire…","Calculando la ruta…","در حال مسیریابی…","جارٍ حساب الاتجاهات…"],"Go":["Go","Ir","برو","انطلق"],"Google Places API key — adds ratings, reviews, photos and price range to restaurants, cafés and hotels.":["Clé API Google Places — ajoute notes, avis, photos et gamme de prix aux restaurants, cafés et hôtels.","Clave API de Google Places: añade valoraciones, reseñas, fotos y precios a restaurantes, cafés y hoteles.","کلید API گوگل پلیسز — امتیاز، نظرها، عکس‌ها و بازهٔ قیمت رستوران‌ها، کافه‌ها و هتل‌ها را اضافه می‌کند.","مفتاح Google Places API — يضيف التقييمات والمراجعات والصور ونطاق الأسعار للمطاعم والمقاهي والفنادق."],"Google Places:":["Google Places :","Google Places:","گوگل پلیسز:","Google Places:"],"Green escape":["Évasion verte","Escapada verde","طبیعت سبز","نزهة خضراء"],"Guide me on the way":["Me guider sur le trajet","Guíame en el camino","مرا در مسیر راهنمایی کن","أرشدني في الطريق"],"Halal":["Halal","Halal","حلال","حلال"],"Head back to your hotel whenever you like.":["Rentrez à l'hôtel quand vous voulez.","Vuelve al hotel cuando quieras.","هر وقت خواستید به هتل برگردید.","عُد إلى فندقك متى شئت."],"Hide rental car":["Masquer la location de voiture","Ocultar coche de alquiler","پنهان کردن خودروی اجاره‌ای","إخفاء السيارة المستأجرة"],"Hotel":["Hôtel","Hotel","هتل","فندق"],"Hotel listings are busy right now.":["Les annonces d'hôtels sont surchargées pour le moment.","Los listados de hoteles están saturados ahora.","فهرست هتل‌ها اکنون شلوغ است.","قوائم الفنادق مزدحمة الآن."],"Hotel per day":["Hôtel par jour","Hotel por día","هتل هر روز","الفندق لكل يوم"],"Hotels are chosen per city in Stay.":["Les hôtels se choisissent par ville dans Séjour.","Los hoteles se eligen por ciudad en Estancia.","هتل‌ها در «اقامت» برای هر شهر انتخاب می‌شوند.","تُختار الفنادق لكل مدينة في «الإقامة»."],"How it works":["Comment ça marche","Cómo funciona","چطور کار می‌کند","كيف يعمل"],"I'm here":["Je suis là","Estoy aquí","اینجا هستم","أنا هنا"],"I've arrived":["Je suis arrivé","He llegado","رسیدم","وصلت"],"Import":["Importer","Importar","ورود","استيراد"],"Import bookings":["Importer des réservations","Importar reservas","ورود رزروها","استيراد الحجوزات"],"Invite people to":["Invitez des personnes à","Invita personas a","دعوت دیگران به","ادعُ أشخاصًا إلى"],"Italian & pizza":["Italien et pizza","Italiana y pizza","ایتالیایی و پیتزا","إيطالي وبيتزا"],"Keep at least one way to get around":["Gardez au moins un moyen de transport","Deja al menos una forma de moverte","حداقل یک روش رفت‌وآمد را نگه دارید","أبقِ وسيلة تنقّل واحدة على الأقل"],"Key works ✓":["Clé valide ✓","La clave funciona ✓","کلید کار می‌کند ✓","المفتاح يعمل ✓"],"Lands":["Arrivée","Llega","فرود","الهبوط"],"Last day":["Dernier jour","Último día","روز آخر","اليوم الأخير"],"Link copied":["Lien copié","Enlace copiado","پیوند کپی شد","تم نسخ الرابط"],"Link copied — send it to":["Lien copié — envoyez-le à","Enlace copiado: envíalo a","پیوند کپی شد — بفرستید برای","تم نسخ الرابط — أرسله إلى"],"To edit one shared trip together, start a live trip below.":["Pour modifier ensemble un même voyage, lancez un voyage en direct ci-dessous.","Para editar juntos un mismo viaje, inicia un viaje en directo abajo.","برای ویرایش هم‌زمانِ یک سفر مشترک، پایین‌تر یک سفر زنده شروع کنید.","لتعديل رحلة مشتركة معًا، ابدأ رحلة مباشرة أدناه."],"Live tracking":["Suivi en direct","Seguimiento en vivo","ردیابی زنده","تتبّع مباشر"],"Live trip":["Voyage partagé en direct","Viaje en vivo","سفر زنده","رحلة مباشرة"],"Live trip is on":["Le voyage partagé est actif","El viaje en vivo está activo","سفر زنده فعال است","الرحلة المباشرة مفعّلة"],"Live trip started":["Voyage partagé lancé","Viaje en vivo iniciado","سفر زنده شروع شد","بدأت الرحلة المباشرة"],"Load Rome demo":["Charger la démo de Rome","Cargar demo de Roma","بارگذاری نمونهٔ رم","تحميل عرض روما"],"Loaded the newer trip from your other device":["Voyage plus récent chargé depuis votre autre appareil","Se cargó el viaje más reciente de tu otro dispositivo","سفر جدیدتر از دستگاه دیگرتان بارگذاری شد","تم تحميل الرحلة الأحدث من جهازك الآخر"],"Local dishes":["Plats locaux","Platos locales","غذاهای محلی","أطباق محلية"],"Location is off — you can allow it in your phone settings":["Localisation désactivée — vous pouvez l'autoriser dans les réglages du téléphone","La ubicación está desactivada: puedes permitirla en los ajustes del teléfono","موقعیت خاموش است — می‌توانید در تنظیمات گوشی اجازه دهید","الموقع متوقف — يمكنك السماح به من إعدادات الهاتف"],"Location needs the page on https":["La localisation nécessite une page en https","La ubicación necesita la página en https","موقعیت به صفحهٔ https نیاز دارد","يتطلب الموقع صفحة عبر https"],"Location:":["Localisation :","Ubicación:","موقعیت:","الموقع:"],"Longer breaks":["Pauses plus longues","Pausas más largas","استراحت طولانی‌تر","استراحات أطول"],"Longer dinner":["Dîner plus long","Cena más larga","شام طولانی‌تر","عشاء أطول"],"Longer lunch":["Déjeuner plus long","Comida más larga","ناهار طولانی‌تر","غداء أطول"],"Lunch":["Déjeuner","Comida","ناهار","الغداء"],"Lunch time":["Heure du déjeuner","Hora de comer","زمان ناهار","وقت الغداء"],"Make a plan first":["Créez d'abord un programme","Primero crea un plan","ابتدا برنامه بسازید","أنشئ خطة أولًا"],"Make a plan first.":["Créez d'abord un programme.","Primero crea un plan.","ابتدا برنامه بسازید.","أنشئ خطة أولًا."],"Make my own copy":["Faire ma propre copie","Hacer mi propia copia","ساخت نسخهٔ خودم","إنشاء نسختي الخاصة"],"Map":["Carte","Mapa","نقشه","الخريطة"],"Map marker":["Repère sur la carte","Marcador del mapa","نشانگر نقشه","علامة الخريطة"],"Model":["Modèle","Modelo","مدل","النموذج"],"Moderate":["Modéré","Moderado","متوسط","معتدل"],"Moved":["Déplacé","Movido","منتقل شد","تم النقل"],"Must-see":["Incontournable","Imprescindible","حتماً دیدنی","لا تفوّته"],"Name":["Nom","Nombre","نام","الاسم"],"Name or email":["Nom ou e-mail","Nombre o correo","نام یا ایمیل","الاسم أو البريد"],"Navigate to next stop":["Aller au prochain arrêt","Ir a la siguiente parada","مسیریابی به توقف بعدی","التوجّه إلى المحطة التالية"],"Navigate with":["Naviguer avec","Navegar con","مسیریابی با","التنقّل باستخدام"],"Navigation starts by itself on trip days. Try it now with the demo walk.":["La navigation démarre d'elle-même les jours du voyage. Essayez-la avec la balade démo.","La navegación empieza sola los días del viaje. Pruébala ahora con el paseo de demostración.","مسیریابی در روزهای سفر خودکار شروع می‌شود. همین حالا با پیاده‌روی نمایشی امتحان کنید.","يبدأ التنقّل تلقائيًا في أيام الرحلة. جرّبه الآن بالجولة التجريبية."],"Need a rental car?":["Besoin d'une voiture de location ?","¿Necesitas un coche de alquiler?","خودروی اجاره‌ای لازم دارید؟","تحتاج سيارة مستأجرة؟"],"Next stop":["Prochain arrêt","Siguiente parada","توقف بعدی","المحطة التالية"],"Nice to have":["Si possible","Opcional","خوب است ببینم","إن أمكن"],"No match":["Aucune correspondance","Sin coincidencias","موردی پیدا نشد","لا تطابق"],"No one added yet.":["Personne pour l'instant.","Nadie añadido todavía.","هنوز کسی اضافه نشده.","لم تتم إضافة أحد بعد."],"No path yet":["Pas encore de parcours","Aún no hay recorrido","هنوز مسیری نیست","لا يوجد مسار بعد"],"No places found — try rephrasing.":["Aucun lieu trouvé — reformulez.","No se encontraron lugares: prueba otras palabras.","مکانی پیدا نشد — جور دیگری بنویسید.","لم يُعثر على أماكن — أعد الصياغة."],"No results":["Aucun résultat","Sin resultados","نتیجه‌ای نیست","لا نتائج"],"No suggestions yet — search above.":["Pas encore de suggestions — cherchez ci-dessus.","Aún no hay sugerencias: busca arriba.","هنوز پیشنهادی نیست — بالا جستجو کنید.","لا اقتراحات بعد — ابحث في الأعلى."],"Not an Amova trip file":["Ce n'est pas un fichier de voyage Amova","No es un archivo de viaje de Amova","این فایل Amovaِ «Amova» نیست","ليس ملف رحلة من Amova"],"Not connected — pick Claude or ChatGPT. Until then, searches use Amova's built-in matching.":["Non connecté — choisissez Claude ou ChatGPT. En attendant, la recherche utilise la correspondance intégrée de Amova.","Sin conectar: elige Claude o ChatGPT. Mientras tanto, la búsqueda usa la coincidencia integrada de Amova.","متصل نیست — Claude یا ChatGPT را انتخاب کنید. تا آن زمان جستجو با تطبیق داخلی Amova انجام می‌شود.","غير متصل — اختر Claude أو ChatGPT. حتى ذلك الحين يستخدم البحث مطابقة Amova المدمجة."],"Not now":["Pas maintenant","Ahora no","الان نه","ليس الآن"],"Nothing found nearby.":["Rien trouvé à proximité.","No se encontró nada cerca.","چیزی در نزدیکی پیدا نشد.","لم يُعثر على شيء قريب."],"Nothing left today":["Plus rien aujourd'hui","Nada más hoy","برای امروز چیزی نمانده","لا شيء متبقٍ اليوم"],"Nothing matches — try another filter, or search above.":["Aucun résultat — essayez un autre filtre ou cherchez ci-dessus.","Nada coincide: prueba otro filtro o busca arriba.","موردی مطابق نیست — فیلتر دیگری امتحان کنید یا بالا جستجو کنید.","لا تطابق — جرّب عاملًا آخر أو ابحث في الأعلى."],"Nothing nearby for that — try another idea.":["Rien de tel à proximité — essayez autre chose.","No hay nada así cerca: prueba otra idea.","چنین چیزی نزدیک نیست — ایدهٔ دیگری امتحان کنید.","لا شيء كهذا قريب — جرّب فكرة أخرى."],"Nothing picked yet.":["Rien de choisi pour l'instant.","Nada elegido todavía.","هنوز چیزی انتخاب نشده.","لم يتم اختيار شيء بعد."],"Nothing planned that day":["Rien de prévu ce jour-là","Nada planeado ese día","برای آن روز برنامه‌ای نیست","لا شيء مخطط لذلك اليوم"],"OK":["OK","OK","باشه","حسنًا"],"Off — free map data only.":["Désactivé — données cartographiques gratuites uniquement.","Desactivado: solo datos de mapa gratuitos.","خاموش — فقط دادهٔ رایگان نقشه.","متوقف — بيانات خرائط مجانية فقط."],"Off — searches use Amova's built-in matching.":["Désactivé — la recherche utilise la correspondance intégrée de Amova.","Desactivado: la búsqueda usa la coincidencia integrada de Amova.","خاموش — جستجو با تطبیق داخلی Amova.","متوقف — يستخدم البحث مطابقة Amova المدمجة."],"On":["Activé","Activado","روشن","مفعّل"],"Only on":["Uniquement le","Solo el","فقط در","فقط في"],"Open Amova in":["Ouvrir Amova dans","Abrir Amova en","باز کردن Amova در","افتح Amova في"],"Open Uber":["Ouvrir Uber","Abrir Uber","باز کردن اوبر","افتح Uber"],"Opens":["Ouvre à","Abre","باز می‌شود","يفتح"],"Other homes ↗":["Autres logements ↗","Otros alojamientos ↗","اقامتگاه‌های دیگر ↗","منازل أخرى ↗"],"Pace":["Rythme","Ritmo","سرعت سفر","الوتيرة"],"Packed":["Chargé","Intenso","فشرده","مكثّف"],"Paste a key first":["Collez d'abord une clé","Primero pega una clave","ابتدا یک کلید بچسبانید","الصق مفتاحًا أولًا"],"Paste an API key from":["Collez une clé API depuis","Pega una clave API de","یک کلید API بچسبانید از","الصق مفتاح API من"],"Pick a few places first.":["Choisissez d'abord quelques lieux.","Primero elige algunos lugares.","ابتدا چند مکان انتخاب کنید.","اختر بعض الأماكن أولًا."],"Pick a hotel first.":["Choisissez d'abord un hôtel.","Primero elige un hotel.","ابتدا یک هتل انتخاب کنید.","اختر فندقًا أولًا."],"Pick all you're happy to use — Amova chooses the best one for each hop.":["Choisissez tout ce qui vous convient — Amova prend le meilleur pour chaque trajet.","Elige todo lo que te parezca bien: Amova escoge lo mejor para cada tramo.","هرچه را دوست دارید انتخاب کنید — Amova برای هر جابه‌جایی بهترین را برمی‌گزیند.","اختر كل ما يناسبك — يختار Amova الأفضل لكل تنقّل."],"Pick up":["Prise en charge","Recogida","تحویل گرفتن","الاستلام"],"Plan":["Programme","Plan","برنامه","الخطة"],"Plan my days →":["Planifier mes journées →","Planificar mis días →","برنامه‌ریزی روزهایم ←","خطّط أيامي ←"],"Plan updated":["Programme mis à jour","Plan actualizado","برنامه به‌روز شد","تم تحديث الخطة"],"Plan your trip":["Planifiez votre voyage","Planifica tu viaje","سفرتان را برنامه‌ریزی کنید","خطّط لرحلتك"],"Popular":["Populaire","Popular","پرطرفدار","رائج"],"Prefer a home?":["Vous préférez un logement ?","¿Prefieres una casa?","خانه ترجیح می‌دهید؟","تفضّل منزلًا؟"],"Priority":["Priorité","Prioridad","اولویت","الأولوية"],"Privacy":["Confidentialité","Privacidad","حریم خصوصی","الخصوصية"],"Privacy Policy":["Politique de confidentialité","Política de privacidad","سیاست حریم خصوصی","سياسة الخصوصية"],"Ratings, photos & reviews":["Notes, photos et avis","Valoraciones, fotos y reseñas","امتیاز، عکس و نظرها","التقييمات والصور والمراجعات"],"Re-plan now":["Replanifier","Replanificar ahora","برنامه‌ریزی دوباره","أعد التخطيط الآن"],"Read it":["Lire","Leer","بخوان","اقرأه"],"Ready when you are":["Prêt quand vous l'êtes","Listo cuando tú lo estés","هر وقت آماده بودید","جاهز متى كنت جاهزًا"],"Rebuild plan":["Refaire le programme","Rehacer plan","ساخت دوبارهٔ برنامه","أعد بناء الخطة"],"Recommended":["Recommandé","Recomendado","پیشنهادی","موصى به"],"Reconnect":["Reconnecter","Reconectar","اتصال دوباره","أعد الربط"],"Relaxed":["Détendu","Relajado","آرام","هادئ"],"Remove":["Retirer","Quitar","حذف","إزالة"],"Remove from this day":["Retirer de cette journée","Quitar de este día","حذف از این روز","إزالة من هذا اليوم"],"Removed":["Retiré","Quitado","حذف شد","تمت الإزالة"],"Rental car":["Voiture de location","Coche de alquiler","خودروی اجاره‌ای","سيارة مستأجرة"],"Rental desks on map ↗":["Agences de location sur la carte ↗","Oficinas de alquiler en el mapa ↗","دفاتر اجاره روی نقشه ↗","مكاتب التأجير على الخريطة ↗"],"Rest up, or add":["Reposez-vous, ou ajoutez","Descansa o añade","استراحت کنید، یا اضافه کنید","استرح أو أضف"],"Return":["Retour","Devolución","تحویل دادن","الإرجاع"],"Reviews":["Avis","Reseñas","نظرها","المراجعات"],"Ride cleared":["Course effacée","Viaje borrado","سفر پاک شد","تم مسح الرحلة"],"Rides":["Courses","Viajes","سفرها","الرحلات"],"Riding with Uber to":["En Uber vers","En Uber hacia","با اوبر به","بـ Uber إلى"],"Amova finds your flights and hotel bookings in your email and calendar, and keeps your trips with your account.":["Amova retrouve vos réservations de vols et d'hôtels dans vos e-mails et votre calendrier, et garde vos voyages avec votre compte.","Amova encuentra tus reservas de vuelos y hoteles en tu correo y calendario, y guarda tus viajes en tu cuenta.","Amova رزرو پرواز و هتل شما را در ایمیل و تقویمتان پیدا می‌کند و Amovaهایتان را در حسابتان نگه می‌دارد.","يجد Amova حجوزات رحلاتك وفنادقك في بريدك وتقويمك، ويحفظ رحلاتك في حسابك."],"Amova follows your trip and picks up the guide when you arrive.":["Amova suit votre voyage et reprend le guidage à votre arrivée.","Amova sigue tu viaje y retoma la guía cuando llegas.","Amova همراه Amovaتان است و با رسیدنتان راهنمایی را ادامه می‌دهد.","يتابع Amova رحلتك ويستأنف الإرشاد عند وصولك."],"Amova now connects your email and calendar when you sign in, so it can find your bookings and add your plans to your calendar. Your trip is safe.":["Amova connecte désormais vos e-mails et votre calendrier à la connexion, pour trouver vos réservations et ajouter vos programmes au calendrier. Votre voyage est en sécurité.","Amova ahora conecta tu correo y calendario al iniciar sesión, para encontrar tus reservas y añadir tus planes al calendario. Tu viaje está a salvo.","Amova اکنون هنگام ورود، ایمیل و تقویم شما را وصل می‌کند تا رزروها را پیدا کند و برنامه‌ها را به تقویم اضافه کند. Amovaتان امن است.","يربط Amova الآن بريدك وتقويمك عند تسجيل الدخول ليجد حجوزاتك ويضيف خططك إلى تقويمك. رحلتك بأمان."],"Amova uses your location during the trip to show the way to your next stop, notice where you've been, and adjust the day.":["Amova utilise votre position pendant le voyage pour montrer le chemin du prochain arrêt, noter où vous êtes passé et ajuster la journée.","Amova usa tu ubicación durante el viaje para mostrarte el camino a la siguiente parada, saber dónde has estado y ajustar el día.","Amova در طول Amova از موقعیت شما استفاده می‌کند تا راه توقف بعدی را نشان دهد، جاهایی را که رفته‌اید ثبت کند و روز را تنظیم کند.","يستخدم Amova موقعك أثناء الرحلة ليرشدك إلى المحطة التالية ويسجّل أين كنت ويعدّل اليوم."],"Safari or Chrome":["Safari ou Chrome","Safari o Chrome","سافاری یا کروم","Safari أو Chrome"],"Save":["Enregistrer","Guardar","ذخیره","حفظ"],"Save booking":["Enregistrer la réservation","Guardar reserva","ذخیرهٔ رزرو","حفظ الحجز"],"Save map offline":["Enregistrer la carte hors ligne","Guardar mapa sin conexión","ذخیرهٔ نقشه برای آفلاین","حفظ الخريطة دون اتصال"],"Saved as your trip":["Enregistré comme votre voyage","Guardado como tu viaje","به‌عنوان سفر شما ذخیره شد","تم الحفظ كرحلتك"],"Saved for later":["Gardé pour plus tard","Guardado para después","برای بعد ذخیره شد","محفوظ لوقت لاحق"],"Seafood":["Fruits de mer","Marisco","غذای دریایی","مأكولات بحرية"],"Staying in an Airbnb?":["Vous logez dans un Airbnb ?","¿Te alojas en un Airbnb?","در ایربی‌ان‌بی اقامت دارید؟","هل تقيم في Airbnb؟"],"Search a place, paste a link — or ask (e.g. romantic dinner)":["Cherchez un lieu, collez un lien — ou demandez (ex. dîner romantique)","Busca un lugar, pega un enlace o pregunta (p. ej., cena romántica)","مکانی جستجو کنید، پیوندی بچسبانید — یا بپرسید (مثلاً شام دونفره)","ابحث عن مكان أو الصق رابطًا — أو اسأل (مثل: عشاء رومانسي)"],"Search: jazz bar, rooftop, flea market…":["Recherche : bar jazz, rooftop, marché aux puces…","Buscar: bar de jazz, azotea, mercadillo…","جستجو: کافه جاز، روف‌تاپ، بازار کهنه‌فروش‌ها…","ابحث: بار جاز، سطح، سوق مستعمل…"],"See and compare options":["Voir et comparer les options","Ver y comparar opciones","دیدن و مقایسهٔ گزینه‌ها","اعرض الخيارات وقارنها"],"Send":["Envoyer","Enviar","ارسال","إرسال"],"Send feedback":["Envoyer un avis","Enviar comentarios","ارسال بازخورد","أرسل ملاحظات"],"Set your dates first.":["Indiquez d'abord vos dates.","Primero indica tus fechas.","ابتدا تاریخ‌ها را تعیین کنید.","حدّد تواريخك أولًا."],"Settings":["Réglages","Ajustes","تنظیمات","الإعدادات"],"Share trip":["Partager le voyage","Compartir viaje","اشتراک‌گذاری سفر","مشاركة الرحلة"],"Share your day":["Partager votre journée","Comparte tu día","اشتراک‌گذاری روزتان","شارك يومك"],"Shopping":["Shopping","Compras","خرید","تسوّق"],"Short links can't be read — open it and copy the full URL":["Les liens courts ne sont pas lisibles — ouvrez-le et copiez l'adresse complète","Los enlaces cortos no se pueden leer: ábrelo y copia la URL completa","پیوندهای کوتاه خوانده نمی‌شوند — بازش کنید و نشانی کامل را کپی کنید","لا يمكن قراءة الروابط المختصرة — افتحه وانسخ العنوان الكامل"],"Shorter breaks":["Pauses plus courtes","Pausas más cortas","استراحت کوتاه‌تر","استراحات أقصر"],"Shorter dinner":["Dîner plus court","Cena más corta","شام کوتاه‌تر","عشاء أقصر"],"Shorter lunch":["Déjeuner plus court","Comida más corta","ناهار کوتاه‌تر","غداء أقصر"],"Shows & music":["Spectacles et musique","Espectáculos y música","نمایش و موسیقی","عروض وموسيقى"],"Sign in again":["Reconnectez-vous","Vuelve a iniciar sesión","دوباره وارد شوید","سجّل الدخول مجددًا"],"Sign in to Amova":["Se connecter à Amova","Inicia sesión en Amova","ورود به Amova","سجّل الدخول إلى Amova"],"Sign in with Google or Microsoft to find your bookings":["Connectez-vous avec Google ou Microsoft pour retrouver vos réservations","Inicia sesión con Google o Microsoft para encontrar tus reservas","برای یافتن رزروها با گوگل یا مایکروسافت وارد شوید","سجّل الدخول بـ Google أو Microsoft للعثور على حجوزاتك"],"Sign out":["Se déconnecter","Cerrar sesión","خروج","تسجيل الخروج"],"Signed out":["Déconnecté","Sesión cerrada","خارج شدید","تم تسجيل الخروج"],"Skip":["Passer","Omitir","رد کردن","تخطٍّ"],"Skip this stop":["Passer cet arrêt","Omitir esta parada","رد کردن این توقف","تخطَّ هذه المحطة"],"Skipped":["Passé","Omitido","رد شد","تم تخطي"],"So they know who it's from":["Pour qu'ils sachent de qui ça vient","Para que sepan de quién es","تا بدانند از طرف کیست","ليعرفوا ممن هي"],"Spend the last night near the airport":["Passer la dernière nuit près de l'aéroport","Pasar la última noche cerca del aeropuerto","شب آخر را نزدیک فرودگاه بمانید","اقضِ الليلة الأخيرة قرب المطار"],"Start GPS or the demo first":["Lancez d'abord le GPS ou la démo","Primero inicia el GPS o la demostración","ابتدا GPS یا نمایش را شروع کنید","شغّل GPS أو العرض أولًا"],"Start live trip":["Lancer un voyage partagé","Iniciar viaje en vivo","شروع سفر زنده","ابدأ رحلة مباشرة"],"Start over":["Recommencer","Empezar de nuevo","شروع دوباره","ابدأ من جديد"],"Start the day →":["Commencer la journée →","Empezar el día →","شروع روز ←","ابدأ اليوم ←"],"Stay":["Séjour","Estancia","اقامت","الإقامة"],"Street food":["Street food","Comida callejera","غذای خیابانی","طعام الشارع"],"Street view":["Vue de la rue","Vista de calle","نمای خیابان","منظر الشارع"],"Street, number, city":["Rue, numéro, ville","Calle, número, ciudad","خیابان، پلاک، شهر","الشارع، الرقم، المدينة"],"Strong":["Endurant","Fuerte","پرانرژی","قوي"],"Suggested":["Suggéré","Sugerido","پیشنهادی","مقترح"],"Sweet treats":["Douceurs","Dulces","شیرینی","حلويات"],"Switched to":["Passé à","Cambiado a","تغییر به","تم التبديل إلى"],"Takes":["Durée","Dura","مدت","المدة"],"Takes off":["Décolle","Despega","برخاستن","الإقلاع"],"Tell us what worked, what broke or what you wish Amova did. It goes straight to the person who builds it.":["Dites-nous ce qui a marché, ce qui a cassé ou ce que vous aimeriez voir dans Amova. Le message va directement à la personne qui le développe.","Cuéntanos qué funcionó, qué falló o qué te gustaría que Amova hiciera. Llega directamente a quien lo desarrolla.","بگویید چه چیزی خوب کار کرد، چه چیزی خراب شد یا دوست دارید Amova چه کند. مستقیم به سازندهٔ آن می‌رسد.","أخبرنا بما نجح وما تعطّل وما تتمنى أن يفعله Amova. تصل الرسالة مباشرة إلى من يطوّره."],"Terms":["Conditions","Términos","شرایط","الشروط"],"Test":["Tester","Probar","آزمایش","اختبار"],"Thanks — feedback sent":["Merci — avis envoyé","Gracias, comentarios enviados","ممنون — بازخورد ارسال شد","شكرًا — تم إرسال الملاحظات"],"That live trip is not available any more":["Ce voyage partagé n'est plus disponible","Ese viaje en vivo ya no está disponible","این سفر زنده دیگر در دسترس نیست","هذه الرحلة المباشرة لم تعد متاحة"],"That share link is damaged":["Ce lien de partage est endommagé","Ese enlace compartido está dañado","این پیوند اشتراک خراب است","رابط المشاركة هذا تالف"],"That's everything for today 🎉":["C'est tout pour aujourd'hui 🎉","Eso es todo por hoy 🎉","برای امروز تمام شد 🎉","هذا كل شيء لليوم 🎉"],"The map can't load here":["La carte ne peut pas s'afficher ici","El mapa no se puede cargar aquí","نقشه اینجا بارگذاری نمی‌شود","لا يمكن تحميل الخريطة هنا"],"Thinking…":["Réflexion…","Pensando…","در حال فکر…","جارٍ التفكير…"],"This browser cannot save maps offline":["Ce navigateur ne peut pas enregistrer de cartes hors ligne","Este navegador no puede guardar mapas sin conexión","این مرورگر نمی‌تواند نقشه را آفلاین ذخیره کند","لا يمكن لهذا المتصفح حفظ الخرائط دون اتصال"],"This live trip was stopped by its owner":["Le propriétaire a arrêté ce voyage partagé","El propietario detuvo este viaje en vivo","صاحب سفر، این سفر زنده را متوقف کرد","أوقف المالك هذه الرحلة المباشرة"],"Ticket booked for":["Billet réservé pour","Entrada reservada para las","بلیت رزرو شده برای","تذكرة محجوزة لـ"],"Toggle attribution":["Afficher l'attribution","Mostrar atribución","نمایش منابع نقشه","إظهار الإسناد"],"Tomorrow →":["Demain →","Mañana →","فردا ←","غدًا ←"],"Top picks":["Meilleurs choix","Lo mejor","برترین‌ها","أفضل الخيارات"],"Trip copied — paste it into":["Voyage copié — collez-le dans","Viaje copiado: pégalo en","سفر کپی شد — بچسبانید در","تم نسخ الرحلة — الصقها في"],"Trip data":["Données du voyage","Datos del viaje","داده‌های سفر","بيانات الرحلة"],"Trip details":["Détails du voyage","Detalles del viaje","جزئیات سفر","تفاصيل الرحلة"],"Trip details ↗":["Détails du voyage ↗","Detalles del viaje ↗","جزئیات سفر ↗","تفاصيل الرحلة ↗"],"Trip updated by a companion":["Voyage mis à jour par un compagnon","Viaje actualizado por un acompañante","سفر را همسفرتان به‌روز کرد","حدّث أحد المرافقين الرحلة"],"Try again":["Réessayer","Reintentar","تلاش دوباره","حاول مجددًا"],"Turn on Uber in “Getting around”":["Activez Uber dans « Se déplacer »","Activa Uber en «Cómo moverse»","اوبر را در «رفت‌وآمد» روشن کنید","فعّل Uber في «التنقّل»"],"Type a name or email":["Saisissez un nom ou un e-mail","Escribe un nombre o correo","نام یا ایمیل را بنویسید","اكتب اسمًا أو بريدًا"],"Type the address from your Airbnb booking":["Saisissez l'adresse de votre réservation Airbnb","Escribe la dirección de tu reserva de Airbnb","نشانی رزرو ایربی‌ان‌بی را بنویسید","اكتب عنوان حجز Airbnb"],"Until":["Jusqu'au","Hasta","تا","حتى"],"Vegan":["Végan","Vegana","وگان","نباتي صرف"],"Vegetarian":["Végétarien","Vegetariana","گیاهی","نباتي"],"Viewpoints":["Points de vue","Miradores","چشم‌اندازها","إطلالات"],"Website":["Site web","Sitio web","وب‌سایت","الموقع الإلكتروني"],"Website ↗":["Site web ↗","Sitio web ↗","وب‌سایت ↗","الموقع ↗"],"Welcome to":["Bienvenue sur","Bienvenido a","خوش آمدید به","مرحبًا بك في"],"When":["Quand","Cuándo","کی","متى"],"Where":["Où","Dónde","کجا","أين"],"Where will you stay?":["Où logerez-vous ?","¿Dónde te alojarás?","کجا اقامت می‌کنید؟","أين ستقيم؟"],"Works ✓":["Ça marche ✓","Funciona ✓","کار می‌کند ✓","يعمل ✓"],"Write a few words first":["Écrivez d'abord quelques mots","Escribe unas palabras primero","ابتدا چند کلمه بنویسید","اكتب بضع كلمات أولًا"],"Your base":["Votre base","Tu base","محل اقامت شما","مقر إقامتك"],"Your bookings":["Vos réservations","Tus reservas","رزروهای شما","حجوزاتك"],"Your days":["Vos journées","Tus días","روزهای شما","أيامك"],"Your message":["Votre message","Tu mensaje","پیام شما","رسالتك"],"Your name":["Votre nom","Tu nombre","نام شما","اسمك"],"Your stamina":["Votre endurance","Tu resistencia","توان شما","قدرة تحمّلك"],"Your trip is here, synced from your account":["Votre voyage est là, synchronisé depuis votre compte","Tu viaje está aquí, sincronizado desde tu cuenta","سفرتان اینجاست، همگام با حسابتان","رحلتك هنا، متزامنة من حسابك"],"Your trip, planned day by day — and a guide that walks it with you.":["Votre voyage, planifié jour par jour — et un guide qui le parcourt avec vous.","Tu viaje, planificado día a día, y una guía que lo recorre contigo.","سفر شما، روزبه‌روز برنامه‌ریزی‌شده — و راهنمایی که همراهتان می‌آید.","رحلتك مخطّطة يومًا بيوم — ومرشد يرافقك فيها."],"Zoom in":["Zoom avant","Acercar","بزرگ‌نمایی","تكبير"],"Zoom out":["Zoom arrière","Alejar","کوچک‌نمایی","تصغير"],"a drink":["un verre","una copa","یک نوشیدنی","مشروبًا"],"a show":["un spectacle","un espectáculo","یک نمایش","عرضًا"],"a view":["une vue","un mirador","یک چشم‌انداز","إطلالة"],"and":["et","y","و","و"],"and choose what they can do.":["et choisissez ce qu'ils peuvent faire.","y elige qué pueden hacer.","و انتخاب کنید چه کاری می‌توانند بکنند.","واختر ما يمكنهم فعله."],"arrive":["arrivée","llegada","رسیدن","الوصول"],"arrive about":["arrivée vers","llegada sobre las","رسیدن حدود","الوصول نحو"],"covered":["couvert","cubierto","پوشش داده شد","مغطّى"],"detour":["détour","desvío","انحراف","التفاف"],"e.g. AC 876 or Rome FCO":["ex. AC 876 ou Rome FCO","p. ej., AC 876 o Rome FCO","مثلاً AC 876 یا Rome FCO","مثل AC 876 أو Rome FCO"],"e.g. Hertz":["ex. Hertz","p. ej., Hertz","مثلاً Hertz","مثل Hertz"],"e.g. Sunny loft in Trastevere":["ex. Loft ensoleillé à Trastevere","p. ej., Loft soleado en Trastevere","مثلاً سوئیت آفتابی در تراستوره","مثل شقة مشمسة في تراستيفيري"],"extra stops":["arrêts en plus","paradas extra","توقف‌های اضافه","محطات إضافية"],"finding spots…":["recherche d'adresses…","buscando sitios…","در حال یافتن مکان‌ها…","جارٍ البحث عن أماكن…"],"finding…":["recherche…","buscando…","در حال یافتن…","جارٍ البحث…"],"from link":["depuis le lien","desde el enlace","از پیوند","من الرابط"],"import a confirmation email":["importez un e-mail de confirmation","importa un correo de confirmación","ایمیل تأیید را وارد کنید","استورد رسالة تأكيد"],"no spots found nearby":["rien trouvé à proximité","no hay sitios cerca","جایی در نزدیکی پیدا نشد","لا أماكن قريبة"],"not started":["pas commencé","sin empezar","شروع نشده","لم يبدأ"],"places":["lieux","lugares","مکان","أماكن"],"plan":["programme","plan","برنامه","الخطة"],"planned":["prévu","previsto","برنامه‌ریزی‌شده","مخطّط"],"steps":["pas","pasos","قدم","خطوات"],"to explore · lunch 12pm–2:30pm · dinner 7pm · 3 short breaks":["à explorer · déjeuner 12h–14h30 · dîner 19h · 3 courtes pauses","para explorar · comida 12:00–14:30 · cena 19:00 · 3 pausas cortas","برای گشتن · ناهار ۱۲ تا ۱۴:۳۰ · شام ۱۹ · ۳ استراحت کوتاه","للاستكشاف · الغداء 12:00–14:30 · العشاء 19:00 · 3 استراحات قصيرة"],"to go":["restants","por recorrer","مانده","متبقٍ"],"tomorrow":["demain","mañana","فردا","غدًا"],"visited":["visité","visitado","دیده شد","تمت الزيارة"],"walked":["parcouru","recorrido","پیموده‌شده","مقطوع"],"your path":["votre parcours","tu recorrido","مسیر شما","مسارك"],"· booked":["· réservé","· reservado","· رزرو شده","· محجوز"],"· happy to walk":["· aime marcher","· le gusta caminar","· اهل پیاده‌روی","· يحب المشي"],"· short walks":["· courtes marches","· paseos cortos","· پیاده‌روی کوتاه","· مشي قصير"],"· ~10 km a day":["· ~10 km par jour","· ~10 km al día","· حدود ۱۰ کیلومتر در روز","· ~10 كم يوميًا"],"— everyone with the link sees one shared trip, and changes reach the others within about a minute.":["— tous ceux qui ont le lien voient un seul voyage partagé, et les modifications arrivent chez les autres en une minute environ.","— todos los que tienen el enlace ven un solo viaje compartido, y los cambios les llegan en un minuto aproximadamente.","— همه با این پیوند یک سفر مشترک می‌بینند و تغییرات حدود یک دقیقه بعد به دیگران می‌رسد.","— يرى كل من لديه الرابط رحلة مشتركة واحدة، وتصل التغييرات للآخرين خلال دقيقة تقريبًا."],"— gets their own copy to change.":["— reçoit sa propre copie à modifier.","— recibe su propia copia para editar.","— نسخهٔ خودش را برای تغییر می‌گیرد.","— يحصل على نسخته الخاصة للتعديل."],"— or search your hotel above.":["— ou cherchez votre hôtel ci-dessus.","— o busca tu hotel arriba.","— یا هتلتان را بالا جستجو کنید.","— أو ابحث عن فندقك في الأعلى."],"— previews inside other apps block maps.":["— les aperçus dans d'autres applis bloquent les cartes.","— las vistas previas dentro de otras apps bloquean los mapas.","— پیش‌نمایش داخل برنامه‌های دیگر، نقشه را مسدود می‌کند.","— المعاينات داخل التطبيقات الأخرى تحجب الخرائط."],"— sees the plan, the map and the route, can't change it.":["— voit le programme, la carte et l'itinéraire, sans pouvoir les modifier.","— ve el plan, el mapa y la ruta, pero no puede cambiarlos.","— برنامه، نقشه و مسیر را می‌بیند ولی نمی‌تواند تغییر دهد.","— يرى الخطة والخريطة والمسار دون أن يغيّرها."],"…or paste the email here":["…ou collez l'e-mail ici","…o pega el correo aquí","…یا ایمیل را اینجا بچسبانید","…أو الصق الرسالة هنا"],"▶️ Demo walk — 1 hour ≈ 4 seconds":["▶️ Balade démo — 1 heure ≈ 4 secondes","▶️ Paseo de demostración: 1 hora ≈ 4 segundos","▶️ پیاده‌روی نمایشی — ۱ ساعت ≈ ۴ ثانیه","▶️ جولة تجريبية — ساعة ≈ 4 ثوانٍ"],"○ Arrival":["○ Arrivée","○ Llegada","○ ورود","○ الوصول"],"○ Day plans":["○ Programmes du jour","○ Planes del día","○ برنامهٔ روزها","○ خطط الأيام"],"★ Ratings & reviews ↗":["★ Notes et avis ↗","★ Valoraciones y reseñas ↗","★ امتیاز و نظرها ↗","★ التقييمات والمراجعات ↗"],"♿ Accessible":["♿ Accessible","♿ Accesible","♿ دسترس‌پذیر","♿ مهيّأ لذوي الإعاقة"],"✈️ Flight":["✈️ Vol","✈️ Vuelo","✈️ پرواز","✈️ رحلة جوية"],"✓":["✓","✓","✓","✓"],"✓ Day plans":["✓ Programmes du jour","✓ Planes del día","✓ برنامهٔ روزها","✓ خطط الأيام"],"✓ Hotels 1/1":["✓ Hôtels 1/1","✓ Hoteles 1/1","✓ هتل‌ها ۱/۱","✓ الفنادق 1/1"],"✓ Places 1/1":["✓ Lieux 1/1","✓ Lugares 1/1","✓ مکان‌ها ۱/۱","✓ الأماكن 1/1"],"⭐ Must-see":["⭐ Incontournable","⭐ Imprescindible","⭐ حتماً دیدنی","⭐ لا تفوّته"],"🏠":["🏠","🏠","🏠","🏠"],"🏡 Your Airbnb is your base in":["🏡 Votre Airbnb est votre base à","🏡 Tu Airbnb es tu base en","🏡 ایربی‌ان‌بی شما محل اقامتتان است در","🏡 Airbnb الخاص بك هو مقر إقامتك في"],"📍":["📍","📍","📍","📍"],"📍 Also on your way":["📍 Aussi sur votre chemin","📍 También en tu camino","📍 در مسیرتان هم هست","📍 أيضًا في طريقك"],"📍 Location on — Amova can guide you":["📍 Localisation activée — Amova peut vous guider","📍 Ubicación activada: Amova puede guiarte","📍 موقعیت روشن است — Amova می‌تواند راهنمایی کند","📍 الموقع مفعّل — يمكن لAmova إرشادك"],"📍 Saved an unplanned stop":["📍 Arrêt imprévu enregistré","📍 Parada no prevista guardada","📍 توقف بی‌برنامه ذخیره شد","📍 تم حفظ محطة غير مخططة"],"📍 Saved:":["📍 Enregistré :","📍 Guardado:","📍 ذخیره شد:","📍 تم الحفظ:"],"📡 Tracking — keep this page open":["📡 Suivi actif — gardez cette page ouverte","📡 Siguiendo: mantén esta página abierta","📡 در حال ردیابی — این صفحه را باز نگه دارید","📡 جارٍ التتبّع — أبقِ هذه الصفحة مفتوحة"],"📥 Choose or drop files":["📥 Choisissez ou déposez des fichiers","📥 Elige o suelta archivos","📥 فایل‌ها را انتخاب کنید یا اینجا بیندازید","📥 اختر الملفات أو أفلتها هنا"],"📶 Wi-Fi":["📶 Wi-Fi","📶 Wi-Fi","📶 وای‌فای","📶 واي فاي"],"🚆 Train":["🚆 Train","🚆 Tren","🚆 قطار","🚆 قطار"],"🚇 Metro":["🚇 Métro","🚇 Metro","🚇 مترو","🚇 مترو"],"🚌 Bus":["🚌 Bus","🚌 Autobús","🚌 اتوبوس","🚌 حافلة"],"🚕 Taxi":["🚕 Taxi","🚕 Taxi","🚕 تاکسی","🚕 سيارة أجرة"],"🚗 Car":["🚗 Voiture","🚗 Coche","🚗 خودرو","🚗 سيارة"],"🚗 Drive":["🚗 Voiture","🚗 Conducir","🚗 رانندگی","🚗 قيادة"],"🚗 Rental car added to your plan":["🚗 Location de voiture ajoutée à votre programme","🚗 Coche de alquiler añadido a tu plan","🚗 خودروی اجاره‌ای به برنامه اضافه شد","🚗 تمت إضافة السيارة المستأجرة إلى خطتك"],"🚶 Walk":["🚶 À pied","🚶 A pie","🚶 پیاده","🚶 مشيًا"],"🚶 ~1 min to your picks":["🚶 ~1 min jusqu'à vos choix","🚶 ~1 min hasta tus elecciones","🚶 حدود ۱ دقیقه تا انتخاب‌هایتان","🚶 ~1 دقيقة إلى اختياراتك"],"🛫 Going home":["🛫 Retour à la maison","🛫 Vuelta a casa","🛫 بازگشت به خانه","🛫 العودة إلى الديار"],"🛬 Arriving":["🛬 Arrivée","🛬 Llegada","🛬 ورود","🛬 الوصول"],"Language":["Langue","Idioma","زبان","اللغة"],"Where to stay →":["Où loger →","Dónde alojarse →","کجا بمانیم ←","أين تقيم ←"],"Plan my days":["Planifier mes journées","Planificar mis días","برنامه‌ریزی روزهایم","خطّط أيامي"],"Map saved offline ✓":["Carte enregistrée hors ligne ✓","Mapa guardado sin conexión ✓","نقشه آفلاین ذخیره شد ✓","تم حفظ الخريطة دون اتصال ✓"],"Hotels":["Hôtels","Hoteles","هتل‌ها","الفنادق"],"Places":["Lieux","Lugares","مکان‌ها","الأماكن"],"Day plans":["Programmes du jour","Planes del día","برنامهٔ روزها","خطط الأيام"],"Arrival":["Arrivée","Llegada","ورود","الوصول"],"Departure":["Départ","Salida","خروج","المغادرة"],"Closed":["Fermé","Cerrado","بسته","مغلق"],"Help":["Aide","Ayuda","راهنما","مساعدة"],"Choose a hotel":["Choisir un hôtel","Elegir un hotel","انتخاب هتل","اختر فندقًا"],"Print day sheets":["Imprimer les journées","Imprimir los días","چاپ برگه‌های روزانه","طباعة صفحات الأيام"],"Open Plan first so the days are built":["Ouvrez d’abord Programme pour créer les journées","Abre primero Plan para crear los días","اول «برنامه» را باز کنید تا روزها ساخته شوند","افتح «الخطة» أولًا لبناء الأيام"],"Book ahead":["À réserver","Reservar antes","از قبل رزرو کنید","احجز مسبقًا"],"— timed tickets often sell out:":["— les billets horodatés partent vite :","— las entradas con hora se agotan a menudo:","— بلیت‌های ساعت‌دار اغلب زود تمام می‌شوند:","— التذاكر ذات المواعيد تنفد غالبًا:"],"dome climb":["montée à la coupole","subida a la cúpula","بالا رفتن از گنبد","صعود القبة"],"Keep the original order":["Garder l’ordre initial","Mantener el orden original","ترتیب قبلی بماند","الإبقاء على الترتيب الأصلي"],"Rain is likely on some days — indoor sights moved to those days":["Pluie probable certains jours — les visites en intérieur y ont été placées","Puede llover algunos días: las visitas bajo techo se movieron a esos días","در بعضی روزها احتمال باران هست — جاهای سرپوشیده به آن روزها منتقل شدند","من المرجح أن تمطر في بعض الأيام — نُقلت الأماكن الداخلية إليها"],"Compare prices":["Comparer les prix","Comparar precios","مقایسهٔ قیمت‌ها","قارن الأسعار"],"per night":["par nuit","por noche","هر شب","لليلة"],"total":["au total","en total","جمعاً","إجمالًا"],"Free cancellation":["Annulation gratuite","Cancelación gratuita","لغو رایگان","إلغاء مجاني"],"No rooms left for your dates":["Plus de chambres pour vos dates","No quedan habitaciones para tus fechas","برای تاریخ‌های شما اتاقی نمانده","لا غرف متاحة في تواريخك"],"Cheapest":["Moins cher","Más barato","ارزان‌ترین","الأرخص"],"Leave-time reminders":["Rappels de départ","Recordatorios de salida","یادآور زمان حرکت","تذكيرات وقت المغادرة"],"Off":["Désactivé","Desactivado","خاموش","إيقاف"],"5 min before":["5 min avant","5 min antes","۵ دقیقه قبل","قبل 5 دقائق"],"10 min before":["10 min avant","10 min antes","۱۰ دقیقه قبل","قبل 10 دقائق"],"15 min before":["15 min avant","15 min antes","۱۵ دقیقه قبل","قبل 15 دقيقة"],"A nudge when it's time to head to your next stop.":["Un rappel quand il est temps de partir vers votre prochain arrêt.","Un aviso cuando sea hora de ir a tu próxima parada.","یادآوری وقتی زمان رفتن به مقصد بعدی است.","تنبيه عندما يحين وقت التوجه إلى محطتك التالية."],"Your phone will remind you, even when Amova is closed.":["Votre téléphone vous le rappellera, même Amova fermé.","Tu teléfono te avisará, aunque Amova esté cerrado.","گوشی به شما یادآوری می‌کند، حتی وقتی Amova بسته است.","سيذكّرك هاتفك حتى عندما يكون Amova مغلقًا."],"Reminders arrive while Amova is open in your browser.":["Les rappels arrivent tant que Amova est ouvert dans votre navigateur.","Los recordatorios llegan mientras Amova esté abierto en tu navegador.","یادآورها تا وقتی Amova در مرورگر باز است می‌رسند.","تصل التذكيرات ما دام Amova مفتوحًا في متصفحك."],"Reminders on — they start once your trip days have a plan":["Rappels activés — ils commencent dès que vos jours ont un programme","Recordatorios activados: empiezan cuando tus días tengan plan","یادآورها روشن شد؛ وقتی روزهای سفر برنامه داشته باشند شروع می‌شوند","التذكيرات مفعّلة — تبدأ حين يكون لأيام رحلتك برنامج"],"Turn on notifications for Amova in Settings to get reminders":["Activez les notifications de Amova dans Réglages pour recevoir les rappels","Activa las notificaciones de Amova en Ajustes para recibir recordatorios","برای دریافت یادآورها، اعلان‌های Amova را در تنظیمات گوشی روشن کنید","فعّل إشعارات Amova في الإعدادات لتصلك التذكيرات"],"Amova Pro":["Amova Pro","Amova Pro","Amova پرو","Amova Pro"],"Amova Free":["Amova gratuit","Amova gratis","Amova رایگان","Amova المجاني"],"Everything you need on the road.":["Tout ce qu'il faut en route.","Todo lo que necesitas en el camino.","هر آنچه در سفر لازم دارید.","كل ما تحتاجه في الطريق."],"Offline maps":["Cartes hors ligne","Mapas sin conexión","نقشه‌های آفلاین","خرائط بدون اتصال"],"Live editing together":["Modification à plusieurs en direct","Edición conjunta en vivo","ویرایش هم‌زمان با همسفران","تحرير مشترك مباشر"],"Calendar sync":["Synchro du calendrier","Sincronización del calendario","همگام‌سازی تقویم","مزامنة التقويم"],"Unlimited booking import":["Import illimité des réservations","Importación ilimitada de reservas","واردکردن نامحدود رزروها","استيراد غير محدود للحجوزات"],"Your trip cities saved on the phone, so maps and directions work with no signal":["Les villes du voyage enregistrées sur le téléphone : cartes et itinéraires sans réseau","Las ciudades del viaje guardadas en el teléfono: mapas y rutas sin señal","شهرهای سفر روی گوشی ذخیره می‌شوند تا نقشه و مسیریابی بدون اینترنت کار کند","مدن رحلتك محفوظة على الهاتف لتعمل الخرائط والاتجاهات دون إشارة"],"Companions change one shared trip and everyone sees it":["Vos compagnons modifient un même voyage et tout le monde le voit","Tus acompañantes editan un mismo viaje y todos lo ven","همسفران یک سفر مشترک را ویرایش می‌کنند و همه می‌بینند","يعدّل رفاقك رحلة مشتركة واحدة ويراها الجميع"],"Your plan written straight into Google or Outlook calendar":["Votre programme directement dans Google ou Outlook Agenda","Tu plan directamente en Google o Outlook Calendar","برنامهٔ شما مستقیم در تقویم گوگل یا اوت‌لوک","خطتك مباشرة في تقويم Google أو Outlook"],"Flights, hotels and stays from your calendar (free: 3 per trip)":["Vols, hôtels et logements depuis votre agenda (gratuit : 3 par voyage)","Vuelos, hoteles y alojamientos desde tu calendario (gratis: 3 por viaje)","پرواز، هتل و اقامت از تقویم شما (رایگان: ۳ مورد در هر سفر)","رحلات وفنادق وإقامات من تقويمك (مجانًا: 3 لكل رحلة)"],"Yearly":["Annuel","Anual","سالانه","سنوي"],"Renews each year · cancel anytime":["Renouvelé chaque année · résiliable à tout moment","Se renueva cada año · cancela cuando quieras","تمدید سالانه · لغو در هر زمان","يتجدد سنويًا · ألغِ متى شئت"],"Trip Pass":["Pass Voyage","Pase de viaje","پاس سفر","تذكرة الرحلة"],"30 days · one payment, no renewal":["30 jours · un seul paiement, sans renouvellement","30 días · un solo pago, sin renovación","۳۰ روز · یک پرداخت، بدون تمدید","30 يومًا · دفعة واحدة دون تجديد"],"Sign in first, so Pro stays with your account on all your devices.":["Connectez-vous d'abord : Pro reste lié à votre compte sur tous vos appareils.","Inicia sesión primero para que Pro quede en tu cuenta en todos tus dispositivos.","اول وارد شوید تا پرو روی همهٔ دستگاه‌هایتان با حسابتان بماند.","سجّل الدخول أولًا ليبقى Pro مع حسابك على كل أجهزتك."],"Amova Pro is coming soon.":["Amova Pro arrive bientôt.","Amova Pro llega pronto.","Amova پرو به‌زودی می‌آید.","Amova Pro قادم قريبًا."],"See Pro":["Voir Pro","Ver Pro","دیدن پرو","عرض Pro"],"Manage":["Gérer","Gestionar","مدیریت","إدارة"],"Offline maps, live editing, calendar sync and more with Pro":["Cartes hors ligne, modification en direct, synchro du calendrier et plus avec Pro","Mapas sin conexión, edición en vivo, calendario y más con Pro","نقشهٔ آفلاین، ویرایش هم‌زمان، همگام‌سازی تقویم و بیشتر با پرو","خرائط بدون اتصال وتحرير مباشر ومزامنة التقويم والمزيد مع Pro"],"Thanks! Turning on Amova Pro…":["Merci ! Activation de Amova Pro…","¡Gracias! Activando Amova Pro…","ممنون! در حال فعال‌سازی Amova پرو…","شكرًا! جارٍ تفعيل Amova Pro…"],"⭐ Amova Pro is on":["⭐ Amova Pro est activé","⭐ Amova Pro está activo","⭐ Amova پرو فعال شد","⭐ تم تفعيل Amova Pro"],"Payment received. Pro will turn on shortly; reopen Settings in a minute":["Paiement reçu. Pro s'active sous peu ; rouvrez les Réglages dans une minute","Pago recibido. Pro se activará pronto; vuelve a abrir Ajustes en un minuto","پرداخت دریافت شد. پرو به‌زودی فعال می‌شود؛ یک دقیقه بعد تنظیمات را دوباره باز کنید","تم استلام الدفع. سيتفعّل Pro قريبًا؛ افتح الإعدادات بعد دقيقة"],"Plus sales tax where it applies. Paid securely through Stripe; Amova never sees your card. Pro turns on within a minute of paying.":["Taxes en sus le cas échéant. Paiement sécurisé par Stripe ; Amova ne voit jamais votre carte. Pro s'active dans la minute.","Más impuestos donde corresponda. Pago seguro con Stripe; Amova nunca ve tu tarjeta. Pro se activa en un minuto.","به‌علاوهٔ مالیات در صورت شمول. پرداخت امن از طریق Stripe؛ Amova هرگز کارت شما را نمی‌بیند. پرو ظرف یک دقیقه فعال می‌شود.","تُضاف الضريبة حيث تنطبق. دفع آمن عبر Stripe؛ لا يرى Amova بطاقتك أبدًا. يتفعّل Pro خلال دقيقة."],"Welcome to Amova":["Bienvenue sur Amova","Bienvenido an Amova","به Amova خوش آمدید","مرحبًا بك في Amova"]}, LI = { fr: 0, es: 1, fa: 2, ar: 3 }[LANG];
Object.assign(I18N, { "Going home": ["Retour", "Regreso", "بازگشت", "العودة"] });
const I18P = [
  [/^(.+) is part of Amova Pro\.$/, ['$1 fait partie de Amova Pro.', '$1 forma parte de Amova Pro.', '$1 بخشی از سفر پرو است.', '$1 جزء من سفر Pro.']],
  [/^Added the first (\d+) — unlimited import is part of Amova Pro$/, ['Les $1 premiers ont été ajoutés — l\'import illimité fait partie de Amova Pro', 'Se añadieron los primeros $1: la importación ilimitada es parte de Amova Pro', '$1 مورد اول اضافه شد؛ واردکردن نامحدود بخشی از سفر پرو است', 'تمت إضافة أول $1 — الاستيراد غير المحدود جزء من سفر Pro']],
  [/^(Renews|Ends|Trip Pass until) (.+)$/, ['$1 $2', '$1 $2', '$1 $2', '$1 $2']],
  [/^Leave in (\d+) min for (.+)$/, ['Partez dans $1 min pour $2', 'Sal en $1 min hacia $2', '$1 دقیقهٔ دیگر به سمت $2 راه بیفتید', 'انطلق خلال $1 دقيقة إلى $2']],
  [/^About (.+) to get there · planned (.+)$/, ['Environ $1 de trajet · prévu à $2', 'Unos $1 de trayecto · previsto a las $2', 'حدود $1 تا آنجا · برنامه: $2', 'حوالي $1 للوصول · المخطط $2']],
  [/^(\d+) reminders? set$/, ['$1 rappels programmés', '$1 recordatorios programados', '$1 یادآور تنظیم شد', 'تم ضبط $1 تذكيرات']],
  [/^Opens each site with your dates and (\d+) guests?$/, ['Ouvre chaque site avec vos dates et $1 voyageurs', 'Abre cada sitio con tus fechas y $1 huéspedes', 'هر سایت با تاریخ‌های شما و $1 مهمان باز می‌شود', 'يفتح كل موقع بتواريخك و$1 ضيوف']],
  [/^Day (\d+) · (.+)$/, ['Jour $1 · $2', 'Día $1 · $2', 'روز $1 · $2', 'اليوم $1 · $2']],
  [/^Day (\d+)$/, ['Jour $1', 'Día $1', 'روز $1', 'اليوم $1']],
  [/^(\d+) stops?$/, ['$1 arrêts', '$1 paradas', '$1 توقف', '$1 محطات']],
  [/^(\d+) nights?$/, ['$1 nuits', '$1 noches', '$1 شب', '$1 ليالٍ']],
  [/^(\d+) days?$/, ['$1 jours', '$1 días', '$1 روز', '$1 أيام']],
  [/^Back at (.+)$/, ['Retour à $1', 'Vuelta a $1', 'بازگشت به $1', 'العودة إلى $1']],
  [/^Back (.+)$/, ['Retour $1', 'Vuelta $1', 'بازگشت $1', 'العودة $1']],
  [/^Saved (\d+)$/, ['$1 enregistrés', '$1 guardados', '$1 ذخیره‌شده', '$1 محفوظة']],
  [/^(\d+) picked · Where to stay →$/, ['$1 choisis · Où loger →', '$1 elegidos · Dónde alojarse →', '$1 انتخاب · کجا بمانیم ←', '$1 مختارة · أين تقيم ←']],
  [/^Explore (.+) →$/, ['Explorer $1 →', 'Explorar $1 →', 'گشتن در $1 ←', 'استكشف $1 ←']],
  [/^Free afternoon · (.+)$/, ['Après-midi libre · $1', 'Tarde libre · $1', 'بعدازظهر آزاد · $1', 'عصر حر · $1']],
  [/^(.+) getting around$/, ['$1 de trajets', '$1 de traslados', '$1 رفت‌وآمد', '$1 للتنقّل']],
  [/^Add it as your base in (.+)$/, ['Ajoutez-le comme base à $1', 'Añádelo como base en $1', 'آن را محل اقامت خود در $1 کنید', 'أضفه كمقر إقامتك في $1']],
  [/^planned (.+)$/, ['prévu $1', 'previsto $1', 'برنامه‌ریزی $1', 'مخطط $1']],
  [/^Add to day (\d+)$/, ['Ajouter au jour $1', 'Añadir al día $1', 'افزودن به روز $1', 'إضافة إلى اليوم $1']],
  [/^Days in (.+) start from the city centre until you choose a hotel\.$/, ['À $1, les journées partent du centre-ville jusqu’au choix d’un hôtel.', 'En $1, los días salen del centro hasta que elijas un hotel.', 'روزها در $1 تا وقتی هتل انتخاب کنید از مرکز شهر شروع می‌شوند.', 'تبدأ الأيام في $1 من وسط المدينة إلى أن تختار فندقًا.']],
  [/^(.+) city centre$/, ['Centre de $1', 'Centro de $1', 'مرکز شهر $1', 'وسط $1']],
  [/^Back at (.+) city centre$/, ['Retour au centre de $1', 'Vuelta al centro de $1', 'بازگشت به مرکز شهر $1', 'العودة إلى وسط $1']],
  [/^Rain is likely, so indoor sights are on this day and outdoor ones moved to day (\d+)\.$/, ['Pluie probable : les visites en intérieur sont ce jour-là, celles en plein air passent au jour $1.', 'Es probable que llueva: las visitas bajo techo quedan este día y las de exterior pasan al día $1.', 'احتمال باران زیاد است؛ جاهای سرپوشیده در این روز و جاهای روباز به روز $1 منتقل شدند.', 'من المرجح أن تمطر، لذا وُضعت الأماكن الداخلية في هذا اليوم ونُقلت الخارجية إلى اليوم $1.']],
  [/^Outdoor sights moved here from day (\d+), where rain is likely\.$/, ['Les visites en plein air ont été déplacées ici depuis le jour $1, où la pluie est probable.', 'Las visitas al aire libre se movieron aquí desde el día $1, cuando es probable que llueva.', 'جاهای روباز از روز $1 که احتمال باران دارد به اینجا منتقل شدند.', 'نُقلت الأماكن الخارجية إلى هنا من اليوم $1 حيث يُرجَّح هطول المطر.']],
  [/^Pick a hotel in (.+)$/, ['Choisir un hôtel à $1', 'Elige un hotel en $1', 'انتخاب هتل در $1', 'اختر فندقًا في $1']],
  [/^Choose where you're staying in (.+) — each day starts and ends there\.$/, ['Choisissez où vous logez à $1 — chaque journée commence et finit là.', 'Elige dónde te alojas en $1: cada día empieza y termina allí.', 'محل اقامتتان در $1 را انتخاب کنید — هر روز از آنجا شروع و همان‌جا تمام می‌شود.', 'اختر مكان إقامتك في $1 — يبدأ كل يوم وينتهي هناك.']],
  [/^Closed on (.+)$/, ['Fermé le $1', 'Cerrado los $1', 'بسته در $1', 'مغلق يوم $1']],
  [/^Saving map… (\d+)%$/, ['Enregistrement de la carte… $1 %', 'Guardando mapa… $1 %', 'در حال ذخیرهٔ نقشه… $1٪', 'جارٍ حفظ الخريطة… $1٪']],
];
// Settings → Travelers (family planning)
Object.assign(I18N, {
  'Travelers': ['Voyageurs', 'Viajeros', 'همسفران', 'المسافرون'],
  'Add the people you travel with. Amova plans every day around all of you: shorter walks and more breaks for little legs, nap time after lunch, earlier dinners, and sights each person will enjoy.': ['Ajoutez les personnes avec qui vous voyagez. Amova organise chaque journée autour de vous tous : marches plus courtes et pauses plus fréquentes pour les petites jambes, sieste après le déjeuner, dîners plus tôt et des visites que chacun aimera.', 'Añade a las personas con las que viajas. Amova planifica cada día pensando en todos: caminatas más cortas y más pausas para los más pequeños, siesta después de comer, cenas más tempranas y lugares que cada uno disfrutará.', 'کسانی را که با آن‌ها سفر می‌کنید اضافه کنید. Amova هر روز را برای همهٔ شما برنامه‌ریزی می‌کند: پیاده‌روی کوتاه‌تر و استراحت بیشتر برای کوچولوها، زمان خواب بعد از ناهار، شام زودتر و جاهایی که هر کس دوست دارد.', 'أضف الأشخاص الذين تسافر معهم. يخطط Amova كل يوم من أجلكم جميعًا: مشي أقصر واستراحات أكثر للصغار، وقت قيلولة بعد الغداء، عشاء أبكر، وأماكن سيستمتع بها كل واحد.'],
  'On this trip': ['Du voyage', 'En este viaje', 'در این سفر', 'في هذه الرحلة'],
  '+ Add a traveler': ['+ Ajouter un voyageur', '+ Añadir un viajero', '+ افزودن همسفر', '+ إضافة مسافر'],
  'Plan around everyone': ['Organiser pour tout le monde', 'Planificar para todos', 'برنامه‌ریزی برای همه', 'التخطيط للجميع'],
  "Adjust the pace, breaks, walking and suggestions to who's coming": ['Adapte le rythme, les pauses, la marche et les suggestions à ceux qui viennent', 'Ajusta el ritmo, las pausas, las caminatas y las sugerencias a quienes vienen', 'ریتم، استراحت‌ها، پیاده‌روی و پیشنهادها را با همسفران هماهنگ می‌کند', 'يضبط الإيقاع والاستراحات والمشي والاقتراحات حسب المرافقين'],
  'What changes in your days': ['Ce qui change dans vos journées', 'Qué cambia en tus días', 'چه چیزی در روزهایتان تغییر می‌کند', 'ما الذي يتغير في أيامك'],
  'Tips for traveling with children': ['Conseils pour voyager avec des enfants', 'Consejos para viajar con niños', 'نکته‌هایی برای سفر با کودکان', 'نصائح للسفر مع الأطفال'],
  'Ask for a crib or a family room: turn on Family rooms in Hotel preferences and Amova filters hotels for you.': ['Demandez un lit bébé ou une chambre familiale : activez Chambres familiales dans les préférences d\'hôtel et Amova filtre les hôtels pour vous.', 'Pide una cuna o una habitación familiar: activa Habitaciones familiares en las preferencias de hotel y Amova filtra los hoteles por ti.', 'تخت نوزاد یا اتاق خانوادگی بخواهید: «اتاق خانوادگی» را در ترجیحات هتل روشن کنید تا Amova هتل‌ها را برایتان فیلتر کند.', 'اطلب سرير أطفال أو غرفة عائلية: فعّل «غرف عائلية» في تفضيلات الفنادق وسيصفّي Amova الفنادق لك.'],
  'Hotel preferences': ['Préférences d\'hôtel', 'Preferencias de hotel', 'ترجیحات هتل', 'تفضيلات الفنادق'],
  'On most airlines, children under 2 can fly on a lap; from age 2 they need their own seat.': ['Sur la plupart des compagnies, les enfants de moins de 2 ans voyagent sur les genoux ; dès 2 ans, il leur faut un siège.', 'En la mayoría de aerolíneas, los menores de 2 años pueden viajar en brazos; desde los 2 años necesitan su propio asiento.', 'در بیشتر ایرلاین‌ها کودکان زیر ۲ سال می‌توانند روی پا بنشینند؛ از ۲ سالگی صندلی جداگانه لازم دارند.', 'في معظم شركات الطيران يمكن للأطفال دون السنتين السفر في الحضن؛ ومن عمر سنتين يحتاجون مقعدًا خاصًا.'],
  "Bring or book a car seat: rental companies can add one, but most taxis don't carry them.": ['Apportez ou réservez un siège auto : les loueurs peuvent en ajouter un, mais la plupart des taxis n\'en ont pas.', 'Lleva o reserva una silla de coche: las empresas de alquiler pueden añadirla, pero la mayoría de los taxis no la tienen.', 'صندلی کودک ماشین را همراه ببرید یا رزرو کنید: شرکت‌های اجاره می‌توانند اضافه کنند، اما بیشتر تاکسی‌ها ندارند.', 'أحضر مقعد سيارة للأطفال أو احجزه: يمكن لشركات التأجير إضافته، لكن معظم سيارات الأجرة لا توفره.'],
  'Many museums and sights are free or cheaper for children. Check before buying tickets.': ['Beaucoup de musées et de sites sont gratuits ou moins chers pour les enfants. Vérifiez avant d\'acheter vos billets.', 'Muchos museos y lugares son gratis o más baratos para niños. Compruébalo antes de comprar entradas.', 'بسیاری از موزه‌ها و جاذبه‌ها برای کودکان رایگان یا ارزان‌ترند. پیش از خرید بلیت بررسی کنید.', 'كثير من المتاحف والمعالم مجانية أو أرخص للأطفال. تحقق قبل شراء التذاكر.'],
  'Names stay on this device. Trips keep only age groups, interests and needs.': ['Les prénoms restent sur cet appareil. Les voyages ne gardent que les tranches d\'âge, les centres d\'intérêt et les besoins.', 'Los nombres se quedan en este dispositivo. Los viajes solo guardan grupos de edad, intereses y necesidades.', 'نام‌ها فقط روی همین دستگاه می‌مانند. سفرها فقط گروه سنی، علاقه‌ها و نیازها را نگه می‌دارند.', 'تبقى الأسماء على هذا الجهاز. لا تحتفظ الرحلات إلا بالفئات العمرية والاهتمامات والاحتياجات.'],
  'Planned around your travelers': ['Organisé pour vos voyageurs', 'Planificado para tus viajeros', 'برنامه‌ریزی‌شده برای همسفرانتان', 'مخطط حسب مسافريك'],
  'Change': ['Modifier', 'Cambiar', 'تغییر', 'تغيير'],
  "Add them here to change who's coming on this device.": ['Ajoutez-les ici pour choisir qui vient depuis cet appareil.', 'Añádelos aquí para cambiar quién viene desde este dispositivo.', 'برای تغییر همسفران در این دستگاه، آن‌ها را اینجا اضافه کنید.', 'أضفهم هنا لتغيير المرافقين من هذا الجهاز.'],
  'Add a traveler': ['Ajouter un voyageur', 'Añadir un viajero', 'افزودن همسفر', 'إضافة مسافر'],
  'Edit traveler': ['Modifier le voyageur', 'Editar viajero', 'ویرایش همسفر', 'تعديل المسافر'],
  'Name or nickname (optional)': ['Prénom ou surnom (facultatif)', 'Nombre o apodo (opcional)', 'نام یا لقب (اختیاری)', 'الاسم أو اللقب (اختياري)'],
  'Only you see this': ['Vous seul le voyez', 'Solo tú lo ves', 'فقط شما این را می‌بینید', 'لا يراه أحد غيرك'],
  'Who': ['Qui', 'Quién', 'چه کسی', 'مَن'], 'Age group': ['Tranche d\'âge', 'Edad', 'گروه سنی', 'الفئة العمرية'], 'Loves': ['Aime', 'Le encanta', 'علاقه‌ها', 'يحب'], 'Walking': ['Marche', 'Caminar', 'پیاده‌روی', 'المشي'], 'Needs': ['Besoins', 'Necesidades', 'نیازها', 'الاحتياجات'],
  'Amova plans by age, interests and needs.': ['Amova planifie selon l\'âge, les centres d\'intérêt et les besoins.', 'Amova planifica según la edad, los intereses y las necesidades.', 'Amova بر اساس سن، علاقه‌ها و نیازها برنامه‌ریزی می‌کند.', 'يخطط Amova حسب العمر والاهتمامات والاحتياجات.'],
  'You': ['Vous', 'Tú', 'شما', 'أنت'], 'Partner or spouse': ['Partenaire ou conjoint·e', 'Pareja o cónyuge', 'همسر یا شریک زندگی', 'الشريك أو الزوج'], 'Child': ['Enfant', 'Niño o niña', 'کودک', 'طفل'], 'Another adult': ['Autre adulte', 'Otro adulto', 'بزرگسال دیگر', 'بالغ آخر'], 'Grandparent': ['Grand-parent', 'Abuelo o abuela', 'پدربزرگ یا مادربزرگ', 'الجد أو الجدة'], 'Traveler': ['Voyageur', 'Viajero', 'همسفر', 'مسافر'],
  'Baby': ['Bébé', 'Bebé', 'نوزاد', 'رضيع'], 'Toddler': ['Tout-petit', 'Niño pequeño', 'نوپا', 'طفل صغير'], 'Preschooler': ['Maternelle', 'Preescolar', 'پیش‌دبستانی', 'ما قبل المدرسة'], 'Pre-teen': ['Préado', 'Preadolescente', 'نوجوان کم‌سن', 'ما قبل المراهقة'], 'Teen': ['Ado', 'Adolescente', 'نوجوان', 'مراهق'], 'Adult': ['Adulte', 'Adulto', 'بزرگسال', 'بالغ'], 'Senior': ['Senior', 'Mayor', 'سالمند', 'كبير السن'], 'under 1': ['moins d\'1 an', 'menos de 1', 'زیر ۱ سال', 'أقل من سنة'],
  'History': ['Histoire', 'Historia', 'تاریخ', 'التاريخ'], 'Art': ['Art', 'Arte', 'هنر', 'الفن'], 'Architecture': ['Architecture', 'Arquitectura', 'معماری', 'العمارة'], 'Nature and parks': ['Nature et parcs', 'Naturaleza y parques', 'طبیعت و پارک', 'الطبيعة والحدائق'], 'Animals': ['Animaux', 'Animales', 'حیوانات', 'الحيوانات'], 'Science': ['Sciences', 'Ciencia', 'علم', 'العلوم'], 'Beaches': ['Plages', 'Playas', 'ساحل', 'الشواطئ'], 'Playgrounds and rides': ['Aires de jeux et manèges', 'Parques infantiles y atracciones', 'زمین بازی و وسایل بازی', 'الملاعب والألعاب'], 'Food': ['Cuisine', 'Comida', 'غذا', 'الطعام'], 'Sports': ['Sport', 'Deportes', 'ورزش', 'الرياضة'], 'Music and shows': ['Musique et spectacles', 'Música y espectáculos', 'موسیقی و نمایش', 'الموسيقى والعروض'], 'Views and photos': ['Points de vue et photos', 'Vistas y fotos', 'چشم‌انداز و عکاسی', 'المناظر والصور'],
  'Stroller': ['Poussette', 'Carrito', 'کالسکه', 'عربة أطفال'], 'Naps': ['Siestes', 'Siestas', 'خواب روزانه', 'القيلولة'], 'Step-free access': ['Accès sans marches', 'Acceso sin escalones', 'دسترسی بدون پله', 'وصول بلا درج'], 'Early bedtime': ['Coucher tôt', 'Acostarse temprano', 'خواب زودهنگام', 'نوم مبكر'],
  'Rest and nap time': ['Repos et sieste', 'Descanso y siesta', 'استراحت و خواب', 'استراحة وقيلولة'], '😴 Rest and nap time': ['😴 Repos et sieste', '😴 Descanso y siesta', '😴 استراحت و خواب', '😴 استراحة وقيلولة'], 'For kids': ['Pour les enfants', 'Para niños', 'برای کودکان', 'للأطفال']
});
I18P.push(
  [/^Days (\d\d:\d\d)–(\d\d:\d\d)$/, ['Journées $1–$2', 'Días $1–$2', 'روزها $1–$2', 'الأيام $1–$2']],
  [/^Rest after lunch \((\d+) min\)$/, ['Repos après le déjeuner ($1 min)', 'Descanso después de comer ($1 min)', 'استراحت بعد از ناهار ($1 دقیقه)', 'استراحة بعد الغداء ($1 د)']],
  [/^A break every (\d+) min$/, ['Une pause toutes les $1 min', 'Una pausa cada $1 min', 'استراحت هر $1 دقیقه', 'استراحة كل $1 د']],
  [/^Dinner around (\d\d:\d\d)$/, ['Dîner vers $1', 'Cena hacia las $1', 'شام حدود $1', 'العشاء نحو $1']],
  [/^Walks up to (\d+) min$/, ['Marches de $1 min max', 'Caminatas de hasta $1 min', 'پیاده‌روی تا $1 دقیقه', 'مشي حتى $1 د']],
  [/^About (\d+) sights a day$/, ['Environ $1 visites par jour', 'Unas $1 visitas al día', 'حدود $1 جاذبه در روز', 'نحو $1 معالم يوميًا']],
  [/^This trip is planned for (\d+) travelers$/, ['Ce voyage est prévu pour $1 voyageurs', 'Este viaje está planificado para $1 viajeros', 'این سفر برای $1 همسفر برنامه‌ریزی شده', 'هذه الرحلة مخططة لـ$1 مسافرين']]);
// Budget, Confirm and book, Memory
Object.assign(I18N, {
  'Set a trip budget': ['Définir un budget', 'Fijar un presupuesto', 'تعیین بودجهٔ سفر', 'حدّد ميزانية الرحلة'], 'Estimated so far': ['Estimation actuelle', 'Estimado hasta ahora', 'برآورد تا الان', 'التقدير حتى الآن'], 'of': ['sur', 'de', 'از', 'من'],
  'Trip budget': ['Budget du voyage', 'Presupuesto del viaje', 'بودجهٔ سفر', 'ميزانية الرحلة'], 'Trip style': ['Style de voyage', 'Estilo de viaje', 'سبک سفر', 'أسلوب الرحلة'], 'Budget': ['Économique', 'Económico', 'اقتصادی', 'اقتصادي'], 'Comfort': ['Confort', 'Confort', 'راحت', 'مريح'], 'Luxury': ['Luxe', 'Lujo', 'لوکس', 'فاخر'],
  'Fit my budget': ['Respecter mon budget', 'Ajustar a mi presupuesto', 'هماهنگ با بودجه‌ام', 'التزم بميزانيتي'], 'Hotels up to': ['Hôtels jusqu\'à', 'Hoteles hasta', 'هتل تا', 'فنادق حتى'], 'a night keep you on budget': ['la nuit pour rester dans le budget', 'la noche para no pasarte', 'هر شب تا در بودجه بمانید', 'لليلة لتبقى ضمن الميزانية'],
  'Within your budget': ['Dans votre budget', 'Dentro de tu presupuesto', 'در محدودهٔ بودجه', 'ضمن ميزانيتك'], 'Over budget by': ['Dépasse le budget de', 'Supera el presupuesto en', 'بیش از بودجه به اندازهٔ', 'يتجاوز الميزانية بـ'], 'a night': ['la nuit', 'la noche', 'هر شب', 'لليلة'],
  'Budget and style': ['Budget et style', 'Presupuesto y estilo', 'بودجه و سبک', 'الميزانية والأسلوب'], 'Estimated total': ['Total estimé', 'Total estimado', 'جمع برآوردی', 'الإجمالي التقديري'],
  'Confirm and book': ['Confirmer et réserver', 'Confirmar y reservar', 'تأیید و رزرو', 'التأكيد والحجز'], 'Happy with the plan?': ['Le programme vous plaît ?', '¿Te gusta el plan?', 'از برنامه راضی هستید؟', 'هل أعجبتك الخطة؟'], 'flights, hotels and tickets in one list': ['vols, hôtels et billets dans une liste', 'vuelos, hoteles y entradas en una lista', 'پرواز، هتل و بلیت در یک فهرست', 'الرحلات والفنادق والتذاكر في قائمة واحدة'],
  'Each opens with your dates and travelers filled in.': ['Chaque lien s\'ouvre avec vos dates et voyageurs.', 'Cada uno se abre con tus fechas y viajeros.', 'هر مورد با تاریخ‌ها و همسفران شما باز می‌شود.', 'يفتح كل عنصر بتواريخك ومسافريك.'], 'Mark booked': ['Marquer réservé', 'Marcar reservado', 'علامت رزرو شده', 'وضع علامة محجوز'], 'Booked': ['Réservé', 'Reservado', 'رزرو شد', 'محجوز'], 'Choose': ['Choisir', 'Elegir', 'انتخاب', 'اختر'],
  'Find my bookings in my calendar': ['Trouver mes réservations dans mon agenda', 'Buscar mis reservas en mi calendario', 'یافتن رزروها در تقویم من', 'ابحث عن حجوزاتي في التقويم'], 'Already booked something? Tap Booked, or find it in your calendar and Amova adds it to your plan.': ['Déjà réservé ? Touchez Réservé, ou retrouvez-le dans votre agenda et Amova l\'ajoute à votre programme.', '¿Ya reservaste algo? Toca Reservado o encuéntralo en tu calendario y Amova lo añade a tu plan.', 'چیزی را رزرو کرده‌اید؟ «رزرو شد» را بزنید یا آن را در تقویم خود پیدا کنید تا Amova آن را به برنامه اضافه کند.', 'هل حجزت شيئًا؟ اضغط «تم الحجز» أو ابحث عنه في تقويمك وسيضيفه Amova إلى خطتك.'],
  'Timed tickets sell out': ['Les billets horodatés partent vite', 'Las entradas con hora se agotan', 'بلیت‌های زمان‌دار تمام می‌شوند', 'التذاكر بمواعيد تنفد'], 'Rental car': ['Voiture de location', 'Coche de alquiler', 'خودروی اجاره‌ای', 'سيارة مستأجرة'],
  'Memory': ['Mémoire', 'Memoria', 'حافظه', 'الذاكرة'], 'Things Amova remembers': ['Ce dont Amova se souvient', 'Lo que Amova recuerda', 'آنچه Amova به یاد دارد', 'ما يتذكره Amova'], 'Learned from your choices': ['Appris de vos choix', 'Aprendido de tus elecciones', 'آموخته از انتخاب‌های شما', 'مما تعلمه من اختياراتك'],
  'Amova remembers how you like to travel, so you can just say where you want to go. It learns from what you pick, skip and choose, and from what you tell it.': ['Amova se souvient de votre façon de voyager : dites simplement où vous voulez aller. Il apprend de ce que vous choisissez, ignorez et lui dites.', 'Amova recuerda cómo te gusta viajar, así que solo tienes que decir adónde quieres ir. Aprende de lo que eliges, descartas y le cuentas.', 'Amova به یاد دارد چطور سفر را دوست دارید؛ کافی است بگویید کجا می‌خواهید بروید. از انتخاب‌ها، ردکردن‌ها و گفته‌های شما یاد می‌گیرد.', 'يتذكر Amova كيف تحب أن تسافر، فقط قل إلى أين تريد الذهاب. يتعلم مما تختاره وتتجاهله وما تخبره به.'],
  'Nothing yet.': ['Rien pour l\'instant.', 'Nada todavía.', 'هنوز چیزی نیست.', 'لا شيء بعد.'], 'Amova learns as you pick places and hotels.': ['Amova apprend à mesure que vous choisissez lieux et hôtels.', 'Amova aprende mientras eliges lugares y hoteles.', 'Amova با انتخاب جاها و هتل‌ها یاد می‌گیرد.', 'يتعلم Amova كلما اخترت أماكن وفنادق.'],
  'Bring your memory from Claude or ChatGPT': ['Importer votre mémoire de Claude ou ChatGPT', 'Trae tu memoria de Claude o ChatGPT', 'حافظه‌تان را از Claude یا ChatGPT بیاورید', 'أحضر ذاكرتك من Claude أو ChatGPT'],
  "Claude and ChatGPT don't let other apps read their memory, so: copy this question, ask it there, and paste the answer here.": ['Claude et ChatGPT ne laissent pas les autres applis lire leur mémoire : copiez cette question, posez-la là-bas et collez la réponse ici.', 'Claude y ChatGPT no dejan que otras apps lean su memoria: copia esta pregunta, hazla allí y pega la respuesta aquí.', 'Claude و ChatGPT اجازه نمی‌دهند برنامه‌های دیگر حافظه‌شان را بخوانند؛ این سؤال را کپی کنید، آنجا بپرسید و پاسخ را اینجا بچسبانید.', 'لا يسمح Claude وChatGPT للتطبيقات الأخرى بقراءة ذاكرتهما: انسخ هذا السؤال واطرحه هناك والصق الإجابة هنا.'],
  'Copy the question': ['Copier la question', 'Copiar la pregunta', 'کپی سؤال', 'انسخ السؤال'], 'Paste the answer': ['Collez la réponse', 'Pega la respuesta', 'پاسخ را بچسبانید', 'الصق الإجابة'], 'Import': ['Importer', 'Importar', 'ورود', 'استيراد'], 'Forget everything': ['Tout oublier', 'Olvidar todo', 'فراموش کردن همه', 'انسَ كل شيء'],
  'You added': ['Ajouté par vous', 'Añadido por ti', 'افزودهٔ شما', 'أضفته أنت'], 'You told Amova': ['Dit à Amova', 'Se lo dijiste a Amova', 'به Amova گفتید', 'أخبرت Amova'], 'From Claude or ChatGPT': ['Depuis Claude ou ChatGPT', 'Desde Claude o ChatGPT', 'از Claude یا ChatGPT', 'من Claude أو ChatGPT'],
  'Saved to your Amova account so it follows you to every device.': ['Enregistré dans votre compte Amova, sur tous vos appareils.', 'Guardado en tu cuenta de Amova, en todos tus dispositivos.', 'در حساب Amova ذخیره می‌شود و در همهٔ دستگاه‌ها با شماست.', 'محفوظ في حساب Amova ويرافقك على كل أجهزتك.'], 'Saved on this device. Sign in to keep it on every device.': ['Enregistré sur cet appareil. Connectez-vous pour l\'avoir partout.', 'Guardado en este dispositivo. Inicia sesión para tenerlo en todos.', 'روی همین دستگاه ذخیره شد. برای داشتن در همهٔ دستگاه‌ها وارد شوید.', 'محفوظ على هذا الجهاز. سجّل الدخول للاحتفاظ به على كل الأجهزة.']
});
I18P.push(
  [/^(.+) over budget$/, ['$1 au-dessus du budget', '$1 por encima del presupuesto', '$1 بیش از بودجه', '$1 فوق الميزانية']],
  [/^(.+) under budget$/, ['$1 sous le budget', '$1 por debajo del presupuesto', '$1 کمتر از بودجه', '$1 أقل من الميزانية']],
  [/^(\d+) to book$/, ['$1 à réserver', '$1 por reservar', '$1 مورد برای رزرو', '$1 للحجز']],
  [/^Getting to (.+)$/, ['Aller à $1', 'Llegar a $1', 'رفتن به $1', 'الوصول إلى $1']], [/^Home from (.+)$/, ['Retour depuis $1', 'Vuelta desde $1', 'بازگشت از $1', 'العودة من $1']], [/^Hotel in (.+)$/, ['Hôtel à $1', 'Hotel en $1', 'هتل در $1', 'فندق في $1']],
  [/^Often picks (.+)$/, ['Choisit souvent : $1', 'Suele elegir: $1', 'اغلب انتخاب می‌کند: $1', 'يختار غالبًا: $1']], [/^Usually skips (.+)$/, ['Évite souvent : $1', 'Suele saltarse: $1', 'معمولاً رد می‌کند: $1', 'يتجاهل عادةً: $1']]);
// Pets, pictures, audio guide
Object.assign(I18N, {
  'Pet': ['Animal', 'Mascota', 'حیوان خانگی', 'حيوان أليف'], 'Dog': ['Chien', 'Perro', 'سگ', 'كلب'], 'Cat': ['Chat', 'Gato', 'گربه', 'قطة'], 'Other pet': ['Autre animal', 'Otra mascota', 'حیوان دیگر', 'حيوان آخر'],
  'Kind of pet': ['Type d\'animal', 'Tipo de mascota', 'نوع حیوان', 'نوع الحيوان'], 'Size': ['Taille', 'Tamaño', 'اندازه', 'الحجم'], 'Small': ['Petit', 'Pequeño', 'کوچک', 'صغير'], 'Medium': ['Moyen', 'Mediano', 'متوسط', 'متوسط'], 'Large': ['Grand', 'Grande', 'بزرگ', 'كبير'],
  'During the day': ['Pendant la journée', 'Durante el día', 'در طول روز', 'خلال النهار'], 'Comes along': ['Vient avec nous', 'Viene con nosotros', 'همراه می‌آید', 'يرافقنا'], 'Stays at the hotel': ['Reste à l\'hôtel', 'Se queda en el hotel', 'در هتل می‌ماند', 'يبقى في الفندق'],
  'Picture': ['Image', 'Imagen', 'تصویر', 'الصورة'], 'Add a photo': ['Ajouter une photo', 'Añadir una foto', 'افزودن عکس', 'إضافة صورة'], 'Change photo': ['Changer la photo', 'Cambiar foto', 'تغییر عکس', 'تغيير الصورة'], 'Remove photo': ['Retirer la photo', 'Quitar foto', 'حذف عکس', 'إزالة الصورة'],
  'Pets usually not allowed': ['Animaux souvent interdits', 'Normalmente no se admiten mascotas', 'معمولاً ورود حیوان ممنوع است', 'غالبًا لا يُسمح بالحيوانات'], 'Tips for traveling with a pet': ['Conseils pour voyager avec un animal', 'Consejos para viajar con mascota', 'نکته‌هایی برای سفر با حیوان خانگی', 'نصائح للسفر مع حيوان أليف'],
  'Hotel searches only show places that allow pets. Tell the hotel about your pet when you book.': ['Les recherches d\'hôtel n\'affichent que les lieux qui acceptent les animaux. Prévenez l\'hôtel en réservant.', 'Las búsquedas de hotel solo muestran sitios que admiten mascotas. Avisa al hotel al reservar.', 'جستجوی هتل فقط جاهایی را نشان می‌دهد که حیوان می‌پذیرند. هنگام رزرو به هتل بگویید.', 'تعرض عمليات البحث عن الفنادق الأماكن التي تقبل الحيوانات فقط. أخبر الفندق عند الحجز.'],
  "Check the airline's pet rules early: cabin space for pets is limited and sells out.": ['Vérifiez tôt les règles de la compagnie : les places en cabine pour animaux sont limitées.', 'Revisa pronto las normas de la aerolínea: el espacio en cabina para mascotas es limitado.', 'قوانین ایرلاین دربارهٔ حیوان را زود بررسی کنید: جای حیوان در کابین محدود است.', 'تحقق مبكرًا من قواعد شركة الطيران: أماكن الحيوانات في المقصورة محدودة.'],
  'Crossing a border needs papers: usually a microchip, a rabies vaccination and a health certificate. Check the rules of each country.': ['Passer une frontière demande des papiers : souvent puce, vaccin antirabique et certificat de santé. Vérifiez les règles de chaque pays.', 'Cruzar una frontera requiere papeles: normalmente microchip, vacuna antirrábica y certificado de salud. Revisa las normas de cada país.', 'عبور از مرز مدارک لازم دارد: معمولاً ریزتراشه، واکسن هاری و گواهی سلامت. قوانین هر کشور را بررسی کنید.', 'عبور الحدود يتطلب أوراقًا: عادةً شريحة إلكترونية ولقاح السعار وشهادة صحية. تحقق من قواعد كل بلد.'],
  'Ask before you book a taxi or ride: not every driver takes pets.': ['Demandez avant de réserver un taxi : tous les chauffeurs n\'acceptent pas les animaux.', 'Pregunta antes de pedir un taxi: no todos los conductores aceptan mascotas.', 'پیش از رزرو تاکسی بپرسید: همهٔ رانندگان حیوان نمی‌پذیرند.', 'اسأل قبل حجز سيارة أجرة: ليس كل السائقين يقبلون الحيوانات.'],
  'Names and photos stay on this device. Trips keep only age groups, interests and needs.': ['Prénoms et photos restent sur cet appareil. Les voyages ne gardent que tranches d\'âge, centres d\'intérêt et besoins.', 'Los nombres y fotos se quedan en este dispositivo. Los viajes solo guardan edades, intereses y necesidades.', 'نام‌ها و عکس‌ها روی همین دستگاه می‌مانند. سفرها فقط گروه سنی، علاقه‌ها و نیازها را نگه می‌دارند.', 'تبقى الأسماء والصور على هذا الجهاز. لا تحتفظ الرحلات إلا بالفئات العمرية والاهتمامات والاحتياجات.'],
  'Listen to the audio guide': ['Écouter le guide audio', 'Escuchar la audioguía', 'گوش دادن به راهنمای صوتی', 'استمع إلى الدليل الصوتي'], 'Audio guide': ['Guide audio', 'Audioguía', 'راهنمای صوتی', 'الدليل الصوتي'],
  'Preparing your guide…': ['Préparation du guide…', 'Preparando tu guía…', 'در حال آماده‌سازی راهنما…', 'جارٍ تجهيز الدليل…'], 'Amova voice': ['Voix Amova', 'Voz de Amova', 'صدای Amova', 'صوت Amova'], 'AI narration': ['Narration IA', 'Narración con IA', 'روایت هوش مصنوعی', 'سرد بالذكاء الاصطناعي'], 'Phone voice': ['Voix du téléphone', 'Voz del teléfono', 'صدای گوشی', 'صوت الهاتف'],
  'Play': ['Lire', 'Reproducir', 'پخش', 'تشغيل'], 'Pause': ['Pause', 'Pausa', 'توقف', 'إيقاف مؤقت'], 'Read': ['Lire le texte', 'Leer', 'متن', 'اقرأ'], 'Hear it in the Amova voice with Pro': ['Écoutez-le avec la voix Amova grâce à Pro', 'Escúchalo con la voz de Amova en Pro', 'با پرو آن را با صدای Amova بشنوید', 'استمع إليه بصوت Amova مع Pro'],
  'No guide for this place yet': ['Pas encore de guide pour ce lieu', 'Aún no hay guía para este lugar', 'هنوز برای این مکان راهنمایی نیست', 'لا يوجد دليل لهذا المكان بعد'], 'Saving audio guides…': ['Enregistrement des guides audio…', 'Guardando audioguías…', 'در حال ذخیرهٔ راهنماهای صوتی…', 'جارٍ حفظ الأدلة الصوتية…'], 'Pets welcome': ['Animaux bienvenus', 'Se admiten mascotas', 'حیوان خانگی پذیرفته می‌شود', 'الحيوانات مرحّب بها'], 'No pets': ['Animaux non admis', 'No se admiten mascotas', 'بدون حیوان خانگی', 'لا حيوانات'], 'Play the guide when I arrive': ['Lancer le guide à mon arrivée', 'Reproducir la guía al llegar', 'پخش راهنما هنگام رسیدن', 'شغّل الدليل عند وصولي'],
  "Tap “I'm here” in Go and the story of the place starts": ['Touchez « Je suis là » dans Go et l\'histoire du lieu commence', 'Toca «Estoy aquí» en Ir y empieza la historia del lugar', 'در «برو» روی «اینجا هستم» بزنید تا داستان مکان شروع شود', 'انقر «أنا هنا» في «انطلق» لتبدأ قصة المكان']
});
Object.assign(I18N, { 'Your days': ['Vos journées', 'Tus días', 'روزهای شما', 'أيامك'], 'Either': ['Peu importe', 'Me da igual', 'فرقی ندارد', 'لا فرق'], 'Morning person': ['Du matin', 'Madrugador', 'سحرخیز', 'شخص صباحي'], 'Night owl': ['Couche-tard', 'Noctámbulo', 'شب‌زنده‌دار', 'شخص ليلي'],
  'Crowds': ['Foule', 'Multitudes', 'شلوغی', 'الزحام'], "Don't mind crowds": ['La foule ne me gêne pas', 'No me importan las multitudes', 'شلوغی برایم مهم نیست', 'لا يزعجني الزحام'], 'Avoid crowds': ['Éviter la foule', 'Evitar multitudes', 'دوری از شلوغی', 'تجنّب الزحام'],
  'Evenings': ['Soirées', 'Noches', 'شب‌ها', 'الأمسيات'], 'Nightlife': ['Vie nocturne', 'Vida nocturna', 'زندگی شبانه', 'الحياة الليلية'], 'Quiet evenings': ['Soirées calmes', 'Noches tranquilas', 'شب‌های آرام', 'أمسيات هادئة'],
  'A morning person': ['Du matin', 'Madrugador', 'سحرخیز', 'شخص صباحي'], 'A night owl': ['Couche-tard', 'Noctámbulo', 'شب‌زنده‌دار', 'شخص ليلي'], 'Prefers to avoid crowds': ['Préfère éviter la foule', 'Prefiere evitar multitudes', 'ترجیح می‌دهد از شلوغی دور باشد', 'يفضّل تجنّب الزحام'], 'Enjoys nightlife': ['Aime la vie nocturne', 'Disfruta la vida nocturna', 'زندگی شبانه را دوست دارد', 'يستمتع بالحياة الليلية'], 'Likes quiet evenings': ['Aime les soirées calmes', 'Le gustan las noches tranquilas', 'شب‌های آرام را دوست دارد', 'يحب الأمسيات الهادئة'] });
I18P.push([/^Interested in (.+)$/, ['Intéressé par : $1', 'Le interesa: $1', 'علاقه‌مند به $1', 'مهتم بـ$1']]);
Object.assign(I18N, {"Trip checklist": ["Liste de contrôle du voyage", "Lista de control del viaje", "چک‌لیست سفر", "قائمة تحقق الرحلة"], "Checklist": ["Liste", "Lista", "چک‌لیست", "القائمة"], "Days": ["Jours", "Días", "روزها", "الأيام"], "Costs": ["Coûts", "Costes", "هزینه‌ها", "التكاليف"], "Documents": ["Documents", "Documentos", "مدارک", "المستندات"], "With little ones": ["Avec les tout-petits", "Con los pequeños", "با کودکان خردسال", "مع الصغار"], "With children": ["Avec des enfants", "Con niños", "با کودکان", "مع الأطفال"], "Pet": ["Animal", "Mascota", "حیوان خانگی", "الحيوان الأليف"], "Access": ["Accessibilité", "Accesibilidad", "دسترسی‌پذیری", "إمكانية الوصول"], "Health": ["Santé", "Salud", "سلامت", "الصحة"], "Money": ["Argent", "Dinero", "پول", "المال"], "Power": ["Électricité", "Electricidad", "برق", "الكهرباء"], "Driving": ["Conduite", "Conducción", "رانندگی", "القيادة"], "Bookings": ["Réservations", "Reservas", "رزروها", "الحجوزات"], "Packing": ["Bagages", "Equipaje", "بستن چمدان", "حزم الأمتعة"], "Mine": ["Les miens", "Míos", "موارد من", "الخاصة بي"], "Entry rules": ["Règles d'entrée", "Requisitos de entrada", "قوانین ورود", "قواعد الدخول"], "Official page ↗": ["Page officielle ↗", "Página oficial ↗", "صفحهٔ رسمی ↗", "الصفحة الرسمية ↗"], "Open Confirm and book": ["Ouvrir Confirmer et réserver", "Abrir Confirmar y reservar", "باز کردن تأیید و رزرو", "افتح التأكيد والحجز"], "Add your own item": ["Ajouter votre propre élément", "Añade tu propio elemento", "مورد دلخواه خود را اضافه کنید", "أضف عنصرًا خاصًا بك"], "Rules change: always confirm on the official government page before you travel.": ["Les règles changent : vérifiez toujours sur la page officielle du gouvernement avant de partir.", "Las normas cambian: confirma siempre en la página oficial del gobierno antes de viajar.", "قوانین تغییر می‌کنند: پیش از سفر همیشه در صفحهٔ رسمی دولت بررسی کنید.", "القواعد تتغير: تأكد دائمًا من الصفحة الحكومية الرسمية قبل السفر."], "🖨️ Print or save as PDF": ["🖨️ Imprimer ou enregistrer en PDF", "🖨️ Imprimir o guardar como PDF", "🖨️ چاپ یا ذخیره به‌صورت PDF", "🖨️ اطبع أو احفظ بصيغة PDF"], "✨ Check entry rules for this trip with Amova AI": ["✨ Vérifier les règles d'entrée avec Amova AI", "✨ Comprobar los requisitos de entrada con Amova AI", "✨ بررسی قوانین ورود این سفر با Amova AI", "✨ تحقق من قواعد الدخول لهذه الرحلة مع Amova AI"], "Check entry rules again": ["Revérifier les règles d'entrée", "Volver a comprobar los requisitos", "بررسی دوبارهٔ قوانین ورود", "تحقق من قواعد الدخول مجددًا"], "Checking the rules…": ["Vérification des règles…", "Comprobando las normas…", "در حال بررسی قوانین…", "جارٍ التحقق من القواعد…"], "🎉 Everything on the list is done. Have a wonderful trip!": ["🎉 Tout est fait. Excellent voyage !", "🎉 Todo listo. ¡Buen viaje!", "🎉 همهٔ موارد انجام شد. سفر خوبی داشته باشید!", "🎉 أُنجز كل شيء في القائمة. رحلة سعيدة!"], "Saved cards": ["Cartes enregistrées", "Tarjetas guardadas", "کارت‌های ذخیره‌شده", "البطاقات المحفوظة"], "+ Add a card": ["+ Ajouter une carte", "+ Añadir una tarjeta", "+ افزودن کارت", "+ إضافة بطاقة"], "Manage cards and billing": ["Gérer les cartes et la facturation", "Gestionar tarjetas y facturación", "مدیریت کارت‌ها و صورت‌حساب", "إدارة البطاقات والفوترة"], "No card saved yet.": ["Aucune carte enregistrée.", "Aún no hay ninguna tarjeta guardada.", "هنوز کارتی ذخیره نشده است.", "لا توجد بطاقة محفوظة بعد."], "Sign in to save a card for faster checkout.": ["Connectez-vous pour enregistrer une carte et payer plus vite.", "Inicia sesión para guardar una tarjeta y pagar más rápido.", "برای ذخیرهٔ کارت و پرداخت سریع‌تر وارد شوید.", "سجّل الدخول لحفظ بطاقة والدفع أسرع."], "Cards are kept by Stripe, Amova's payment provider. Amova never sees or stores the card number.": ["Les cartes sont conservées par Stripe, le prestataire de paiement d'Amova. Amova ne voit ni ne stocke jamais le numéro.", "Las tarjetas las guarda Stripe, el proveedor de pagos de Amova. Amova nunca ve ni guarda el número.", "کارت‌ها نزد Stripe، ارائه‌دهندهٔ پرداخت Amova، نگهداری می‌شوند. Amova هرگز شمارهٔ کارت را نمی‌بیند یا ذخیره نمی‌کند.", "تحتفظ Stripe، مزوّد الدفع لدى Amova، بالبطاقات. لا ترى Amova رقم البطاقة ولا تخزّنه أبدًا."], "💳 Card saved with Stripe": ["💳 Carte enregistrée chez Stripe", "💳 Tarjeta guardada con Stripe", "💳 کارت در Stripe ذخیره شد", "💳 حُفظت البطاقة لدى Stripe"], "See Amova Pro": ["Voir Amova Pro", "Ver Amova Pro", "مشاهدهٔ Amova Pro", "اطّلع على Amova Pro"], "The free plan keeps 2 trips: delete one first, or get Amova Pro": ["L'offre gratuite garde 2 voyages : supprimez-en un ou passez à Amova Pro", "El plan gratuito guarda 2 viajes: borra uno o hazte Amova Pro", "طرح رایگان ۲ سفر نگه می‌دارد: یکی را حذف کنید یا Amova Pro بگیرید", "الخطة المجانية تحفظ رحلتين: احذف واحدة أو اشترك في Amova Pro"], "Free plan: 3 audio guides a day. Amova Pro has a guide at every stop.": ["Offre gratuite : 3 audioguides par jour. Amova Pro a un guide à chaque arrêt.", "Plan gratuito: 3 audioguías al día. Amova Pro tiene guía en cada parada.", "طرح رایگان: روزی ۳ راهنمای صوتی. Amova Pro در هر توقف راهنما دارد.", "الخطة المجانية: 3 أدلة صوتية يوميًا. يقدّم Amova Pro دليلًا في كل محطة."], "Hotel preferences": ["Préférences d'hôtel", "Preferencias de hotel", "ترجیحات هتل", "تفضيلات الفندق"], "Flight preferences": ["Préférences de vol", "Preferencias de vuelo", "ترجیحات پرواز", "تفضيلات الرحلات الجوية"], "Save": ["Enregistrer", "Guardar", "ذخیره", "حفظ"], "Saved ✓": ["Enregistré ✓", "Guardado ✓", "ذخیره شد ✓", "تم الحفظ ✓"], "About you": ["À propos de vous", "Sobre ti", "دربارهٔ شما", "عنك"], "On the plane": ["Dans l'avion", "En el avión", "در هواپیما", "على متن الطائرة"], "Currency": ["Devise", "Moneda", "واحد پول", "العملة"], "Trips": ["Voyages", "Viajes", "سفرها", "الرحلات"], "Happening now": ["En cours", "En curso", "در حال انجام", "جارية الآن"], "Planned": ["Prévus", "Planificados", "برنامه‌ریزی‌شده", "مخطط لها"], "Not dated": ["Sans date", "Sin fecha", "بدون تاریخ", "بلا تاريخ"], "Past": ["Passés", "Pasados", "گذشته", "السابقة"], "Flight search for this trip": ["Recherche de vols pour ce voyage", "Búsqueda de vuelos para este viaje", "جستجوی پرواز برای این سفر", "البحث عن رحلات لهذه الرحلة"]});
Object.assign(I18N, {"Your birthday": ["Votre anniversaire", "Tu cumpleaños", "تولد شما", "عيد ميلادك"], "Your anniversary": ["Votre anniversaire de mariage", "Tu aniversario", "سالگرد شما", "ذكرى زواجكما"], "The day they joined the family": ["Le jour de son arrivée dans la famille", "El día que llegó a la familia", "روزی که به خانواده پیوست", "يوم انضمامه إلى العائلة"], "Birthday": ["Anniversaire", "Cumpleaños", "تولد", "عيد الميلاد"], "(optional)": ["(facultatif)", "(opcional)", "(اختیاری)", "(اختياري)"], "Month": ["Mois", "Mes", "ماه", "الشهر"], "Day": ["Jour", "Día", "روز", "اليوم"], "Amova sends trip ideas three months and one month before. Only the month and day are kept.": ["Amova envoie des idées de voyage trois mois et un mois avant. Seuls le mois et le jour sont conservés.", "Amova envía ideas de viaje tres meses y un mes antes. Solo se guardan el mes y el día.", "Amova سه ماه و یک ماه قبل ایده‌های سفر می‌فرستد. فقط ماه و روز نگه داشته می‌شود.", "يرسل Amova أفكار رحلات قبل ثلاثة أشهر وقبل شهر. يُحفظ الشهر واليوم فقط."], "Let them add their own preferences": ["Laissez-les ajouter leurs préférences", "Deja que añadan sus preferencias", "بگذارید ترجیحات خودشان را اضافه کنند", "دعهم يضيفون تفضيلاتهم"], "Amova emails them a 2-minute form: pace, food, what they love and what makes travel easier. No account needed.": ["Amova leur envoie un formulaire de 2 minutes : rythme, cuisine, ce qu'ils aiment et ce qui facilite le voyage. Sans compte.", "Amova les envía un formulario de 2 minutos: ritmo, comida, lo que les gusta y lo que les facilita viajar. Sin cuenta.", "Amova یک فرم ۲ دقیقه‌ای برایشان ایمیل می‌کند: سرعت، غذا، علاقه‌ها و آنچه سفر را آسان‌تر می‌کند. بدون نیاز به حساب.", "يرسل Amova إليهم نموذجًا مدته دقيقتان: الإيقاع والطعام وما يحبونه وما يسهّل السفر. دون حساب."], "Their email address": ["Leur adresse e-mail", "Su correo electrónico", "ایمیل آن‌ها", "بريدهم الإلكتروني"], "Send invite": ["Envoyer l'invitation", "Enviar invitación", "ارسال دعوت", "إرسال الدعوة"], "Send again": ["Renvoyer", "Enviar de nuevo", "ارسال دوباره", "إرسال مجددًا"], "✉️ Invite sent": ["✉️ Invitation envoyée", "✉️ Invitación enviada", "✉️ دعوت ارسال شد", "✉️ أُرسلت الدعوة"], "Trip ideas before special dates": ["Idées de voyage avant les dates spéciales", "Ideas de viaje antes de fechas especiales", "ایده‌های سفر پیش از روزهای خاص", "أفكار رحلات قبل المناسبات"], "Your birthday (optional, for trip ideas)": ["Votre anniversaire (facultatif, pour des idées de voyage)", "Tu cumpleaños (opcional, para ideas de viaje)", "تولد شما (اختیاری، برای ایده‌های سفر)", "عيد ميلادك (اختياري، لأفكار الرحلات)"]});
Object.assign(I18N, {"Special dates": ["Dates spéciales", "Fechas especiales", "روزهای خاص", "المناسبات الخاصة"], "Anniversary": ["Anniversaire de mariage", "Aniversario", "سالگرد ازدواج", "ذكرى الزواج"], "First date": ["Premier rendez-vous", "Primera cita", "اولین قرار", "الموعد الأول"], "Engagement": ["Fiançailles", "Compromiso", "نامزدی", "الخطوبة"], "Valentine's Day": ["Saint-Valentin", "San Valentín", "روز ولنتاین", "عيد الحب"], "Graduation": ["Remise des diplômes", "Graduación", "فارغ‌التحصیلی", "التخرج"], "School break": ["Vacances scolaires", "Vacaciones escolares", "تعطیلات مدرسه", "العطلة المدرسية"], "Name day": ["Fête", "Santo", "روز نام", "يوم الاسم"], "Joined the family": ["Arrivée dans la famille", "Llegó a la familia", "پیوستن به خانواده", "الانضمام إلى العائلة"], "Work anniversary": ["Anniversaire professionnel", "Aniversario laboral", "سالگرد کاری", "ذكرى العمل"], "Retirement": ["Retraite", "Jubilación", "بازنشستگی", "التقاعد"], "Other special day": ["Autre jour spécial", "Otro día especial", "روز خاص دیگر", "يوم خاص آخر"], "Add a date…": ["Ajouter une date…", "Añadir una fecha…", "افزودن تاریخ…", "أضف تاريخًا…"], "Amova sends trip ideas three months and one month before each date. Only the month and day are kept.": ["Amova envoie des idées de voyage trois mois et un mois avant chaque date. Seuls le mois et le jour sont conservés.", "Amova envía ideas de viaje tres meses y un mes antes de cada fecha. Solo se guardan el mes y el día.", "Amova سه ماه و یک ماه پیش از هر تاریخ ایده‌های سفر می‌فرستد. فقط ماه و روز نگه داشته می‌شود.", "يرسل Amova أفكار رحلات قبل كل تاريخ بثلاثة أشهر وبشهر. يُحفظ الشهر واليوم فقط."]});
Object.assign(I18N, {"Choose how you travel": ["Choisissez votre façon de voyager", "Elige cómo viajas", "روش سفرت را انتخاب کن", "اختر طريقة سفرك"], "Free": ["Gratuit", "Gratis", "رایگان", "مجاني"], "Trip Pass": ["Pass Voyage", "Pase de viaje", "پاس سفر", "تذكرة الرحلة"], "Pro · Annual": ["Pro · Annuel", "Pro · Anual", "پرو · سالانه", "Pro · سنوي"], "Best value": ["Meilleur rapport", "Mejor valor", "بهترین ارزش", "أفضل قيمة"], "forever": ["pour toujours", "para siempre", "برای همیشه", "للأبد"], "30 days": ["30 jours", "30 días", "۳۰ روز", "30 يومًا"], "a year": ["par an", "al año", "در سال", "سنويًا"], "Plan every day by hand": ["Planifiez chaque jour vous-même", "Planifica cada día a mano", "هر روز را خودت برنامه‌ریزی کن", "خطّط لكل يوم بنفسك"], "One payment for one trip": ["Un paiement pour un voyage", "Un pago para un viaje", "یک پرداخت برای یک سفر", "دفعة واحدة لرحلة واحدة"], "Get a Trip Pass": ["Prendre un Pass Voyage", "Obtener un pase", "خرید پاس سفر", "احصل على تذكرة رحلة"], "Get Pro": ["Passer à Pro", "Obtener Pro", "خرید پرو", "احصل على Pro"], "Your plan": ["Votre formule", "Tu plan", "طرح شما", "خطتك"], "Not now": ["Pas maintenant", "Ahora no", "الان نه", "ليس الآن"], "Edit": ["Modifier", "Editar", "ویرایش", "تعديل"], "Delete": ["Supprimer", "Eliminar", "حذف", "حذف"], "Tap again to delete": ["Touchez encore pour supprimer", "Toca otra vez para eliminar", "برای حذف دوباره بزنید", "انقر مرة أخرى للحذف"], "Card removed": ["Carte supprimée", "Tarjeta eliminada", "کارت حذف شد", "أُزيلت البطاقة"], "Business trips": ["Voyages d'affaires", "Viajes de negocios", "سفرهای کاری", "رحلات العمل"]});
Object.assign(I18N, {"Saved cards for paying Amova": ["Cartes enregistrées pour payer Amova", "Tarjetas guardadas para pagar Amova", "کارت‌های ذخیره‌شده برای پرداخت به Amova", "البطاقات المحفوظة للدفع لـ Amova"], "+ Save a card with Stripe": ["+ Enregistrer une carte avec Stripe", "+ Guardar una tarjeta con Stripe", "+ ذخیره کارت با Stripe", "+ حفظ بطاقة عبر Stripe"], "Card names for expense reports": ["Noms de cartes pour les notes de frais", "Nombres de tarjetas para informes de gastos", "نام کارت‌ها برای گزارش هزینه", "أسماء البطاقات لتقارير المصاريف"], "+ Add a card name": ["+ Ajouter un nom de carte", "+ Añadir un nombre de tarjeta", "+ افزودن نام کارت", "+ إضافة اسم بطاقة"], "Save card name": ["Enregistrer le nom", "Guardar nombre", "ذخیره نام کارت", "حفظ اسم البطاقة"], "No card names yet.": ["Aucun nom de carte pour l'instant.", "Aún no hay nombres de tarjetas.", "هنوز نام کارتی ثبت نشده.", "لا توجد أسماء بطاقات بعد."], "Delete trip and events": ["Supprimer le voyage et les événements", "Eliminar viaje y eventos", "حذف سفر و رویدادها", "حذف الرحلة والأحداث"], "Delete trip only": ["Supprimer seulement le voyage", "Eliminar solo el viaje", "فقط حذف سفر", "حذف الرحلة فقط"]});
Object.assign(I18N, {"Line by line": ["Ligne par ligne", "Línea por línea", "ریز هزینه‌ها", "بندًا بندًا"], "+ Add your own cost": ["+ Ajouter votre propre dépense", "+ Añadir un gasto propio", "+ افزودن هزینهٔ دلخواه", "+ أضف تكلفة خاصة بك"]});
// durations, minutes and ways of travelling inside short labels like "🚶 12 min · 920 m" or "1h 26m"
const UNITS = [
  [[/(\d+)h (\d+)m\b/g, '$1 h $2'], [/(\d+)h\b/g, '$1 h'], [/ · metro\b/g, ' · métro'], [/ · walk\b/g, ' · à pied']],
  [[/(\d+)h (\d+)m\b/g, '$1 h $2 min'], [/(\d+)h\b/g, '$1 h'], [/ · metro\b/g, ' · metro'], [/ · walk\b/g, ' · a pie']],
  [[/(\d+)h (\d+)m\b/g, '$1 ساعت و $2 دقیقه'], [/(\d+)h\b/g, '$1 ساعت'], [/(\d+) min\b/g, '$1 دقیقه'], [/ · metro\b/g, ' · مترو'], [/ · bus\b/g, ' · اتوبوس'], [/ · taxi\b/g, ' · تاکسی'], [/ · walk\b/g, ' · پیاده'], [/(\d) km\b/g, '$1 کیلومتر'], [/(\d) m\b/g, '$1 متر']],
  [[/(\d+)h (\d+)m\b/g, '$1 س $2 د'], [/(\d+)h\b/g, '$1 س'], [/(\d+) min\b/g, '$1 د'], [/ · metro\b/g, ' · مترو'], [/ · bus\b/g, ' · حافلة'], [/ · taxi\b/g, ' · أجرة'], [/ · walk\b/g, ' · مشيًا'], [/(\d) km\b/g, '$1 كم'], [/(\d) m\b/g, '$1 م']]];
// 7 Dec review strings (AT-13 and new copy)
Object.assign(I18N, {"Where are you going?": ["Où allez-vous ?", "¿Adónde vas?", "کجا می‌روید؟", "إلى أين تذهب؟"], "or see a sample:": ["ou voyez un exemple :", "o mira un ejemplo:", "یا یک نمونه ببینید:", "أو شاهد مثالًا:"], "Paris in 3 days": ["Paris en 3 jours", "París en 3 días", "پاریس در ۳ روز", "باريس في 3 أيام"], "Rome in 3 days": ["Rome en 3 jours", "Roma en 3 días", "رم در ۳ روز", "روما في 3 أيام"], "Florence in 2 days": ["Florence en 2 jours", "Florencia en 2 días", "فلورانس در ۲ روز", "فلورنسا في يومين"], "Free afternoon": ["Après-midi libre", "Tarde libre", "بعدازظهر آزاد", "فترة بعد الظهر حرة"], "What's in the estimate:": ["Ce que comprend l'estimation :", "Qué incluye la estimación:", "برآورد شامل:", "ما يشمله التقدير:"], "Hours not checked": ["Horaires non vérifiés", "Horario no comprobado", "ساعات کاری بررسی نشده", "المواعيد غير مؤكدة"], "Official hours ↗": ["Horaires officiels ↗", "Horario oficial ↗", "ساعات رسمی ↗", "المواعيد الرسمية ↗"], "Opening hours couldn't be confirmed — check before you go": ["Horaires non confirmés — vérifiez avant d'y aller", "No se pudo confirmar el horario: compruébalo antes de ir", "ساعات کاری تأیید نشد — پیش از رفتن بررسی کنید", "تعذّر تأكيد المواعيد — تحقّق قبل الذهاب"], "Tighten this day": ["Resserrer cette journée", "Compactar este día", "فشرده‌کردن این روز", "اختصر هذا اليوم"], "A lot of travel for one day": ["Beaucoup de trajets pour une journée", "Muchos traslados para un día", "برای یک روز رفت‌وآمد زیاد است", "تنقّل كثير ليوم واحد"], "Add suggested sights near your picks to fill free time": ["Ajouter des visites suggérées près de vos choix pour remplir le temps libre", "Añadir visitas sugeridas cerca de tus elecciones para llenar el tiempo libre", "افزودن جاهای پیشنهادی نزدیک انتخاب‌هایتان برای پر کردن وقت آزاد", "أضف معالم مقترحة قرب اختياراتك لملء الوقت الحر"], "Searching…": ["Recherche…", "Buscando…", "در حال جستجو…", "جارٍ البحث…"], "Search is slow — still trying…": ["La recherche est lente — on continue…", "La búsqueda va lenta: seguimos intentándolo…", "جستجو کند است — هنوز تلاش می‌کنیم…", "البحث بطيء — ما زلنا نحاول…"], "Search is slow — try again": ["La recherche est lente — réessayez", "La búsqueda va lenta: inténtalo de nuevo", "جستجو کند است — دوباره امتحان کنید", "البحث بطيء — حاول مجددًا"], "You're offline — connect to search": ["Vous êtes hors ligne — connectez-vous pour chercher", "Estás sin conexión: conéctate para buscar", "آفلاین هستید — برای جستجو وصل شوید", "أنت غير متصل — اتصل للبحث"], "Plan my days — choose a hotel later →": ["Planifier mes journées — hôtel plus tard →", "Planificar mis días: el hotel después →", "برنامه‌ریزی روزها — هتل را بعداً انتخاب کنید ←", "خطّط أيامي — اختر الفندق لاحقًا ←"], "Days start from the city centre until you choose a hotel": ["Les journées partent du centre-ville jusqu'au choix d'un hôtel", "Los días salen del centro hasta que elijas hotel", "تا انتخاب هتل، روزها از مرکز شهر شروع می‌شوند", "تبدأ الأيام من وسط المدينة حتى تختار فندقًا"], "Price on partner sites — tap Compare prices": ["Prix sur les sites partenaires — touchez Comparer les prix", "Precio en los sitios asociados: toca Comparar precios", "قیمت در سایت‌های همکار — «مقایسهٔ قیمت‌ها» را بزنید", "السعر على مواقع الشركاء — اضغط قارن الأسعار"], "Make your plans fit you better?": ["Des plans plus adaptés à vous ?", "¿Planes que te encajen mejor?", "برنامه‌هایی که بیشتر به شما بخورد؟", "خطط تناسبك أكثر؟"], "Sign in to keep your trips with your account, add your plan to your calendar and find bookings already on it.": ["Connectez-vous pour garder vos voyages dans votre compte, ajouter le programme à votre calendrier et retrouver les réservations qui y sont déjà.", "Inicia sesión para guardar tus viajes en tu cuenta, añadir el plan a tu calendario y encontrar las reservas que ya están en él.", "وارد شوید تا سفرهایتان در حسابتان بماند، برنامه به تقویمتان اضافه شود و رزروهای موجود در آن پیدا شوند.", "سجّل الدخول لحفظ رحلاتك في حسابك وإضافة خطتك إلى تقويمك والعثور على الحجوزات الموجودة فيه."], "Amova adds your plans to your calendar and finds flights and hotel stays already on it. It never reads your email.": ["Amova ajoute vos programmes à votre calendrier et y retrouve vols et séjours d'hôtel. Il ne lit jamais vos e-mails.", "Amova añade tus planes a tu calendario y encuentra los vuelos y hoteles que ya están en él. Nunca lee tu correo.", "Amova برنامه‌هایتان را به تقویم اضافه می‌کند و پروازها و اقامت‌های هتل موجود در آن را پیدا می‌کند. هرگز ایمیل شما را نمی‌خواند.", "يضيف Amova خططك إلى تقويمك ويعثر على الرحلات والإقامات الفندقية الموجودة فيه. ولا يقرأ بريدك الإلكتروني أبدًا."], "Add a hotel or places to estimate": ["Ajoutez un hôtel ou des lieux pour estimer", "Añade un hotel o lugares para estimar", "برای برآورد، هتل یا مکان اضافه کنید", "أضف فندقًا أو أماكن للتقدير"], "Closed": ["Fermé", "Cerrado", "بسته", "مغلق"], "try day": ["essayez le jour", "prueba el día", "روز دیگر:", "جرّب اليوم"], "Skip to trip planner": ["Aller au planificateur", "Ir al planificador", "رفتن به برنامه‌ریز سفر", "انتقل إلى مخطط الرحلة"], "You're offline": ["Vous êtes hors ligne", "Estás sin conexión", "آفلاین هستید", "أنت غير متصل"], "Your plan and directions list still work.": ["Votre programme et la liste d'itinéraires fonctionnent toujours.", "Tu plan y la lista de indicaciones siguen funcionando.", "برنامه و فهرست مسیرها همچنان کار می‌کنند.", "خطتك وقائمة الاتجاهات لا تزالان تعملان."], "Offline map tiles come with Trip Pass or Pro.": ["Les cartes hors ligne sont incluses avec Trip Pass ou Pro.", "Los mapas sin conexión vienen con Trip Pass o Pro.", "نقشهٔ آفلاین با Trip Pass یا Pro ارائه می‌شود.", "الخرائط دون اتصال متاحة مع Trip Pass أو Pro."], "Try again": ["Réessayer", "Reintentar", "دوباره امتحان کنید", "حاول مجددًا"], "Use this plan": ["Utiliser ce programme", "Usar este plan", "استفاده از این برنامه", "استخدم هذه الخطة"], "· times estimated": ["· horaires estimés", "· horarios estimados", "· زمان‌ها تخمینی", "· أوقات تقديرية"], "Free time": ["Temps libre", "Tiempo libre", "وقت آزاد", "وقت حر"], "This day is already as tight as it gets": ["Cette journée est déjà au plus serré", "Este día ya está lo más compacto posible", "این روز همین حالا هم فشرده‌ترین است", "هذا اليوم مختصر بالفعل قدر الإمكان"]});
I18P.push([/^(\d+) min walk$/, ['$1 min à pied', '$1 min a pie', '$1 دقیقه پیاده', '$1 دقيقة سيرًا']],
  [/^Fill free time: (Auto|On|Off)$/, ['Remplir le temps libre : $1', 'Llenar el tiempo libre: $1', 'پر کردن وقت آزاد: $1', 'ملء الوقت الحر: $1']],
  [/^Removed (\d+) far-off suggestions?$/, ['$1 suggestion(s) éloignée(s) retirée(s)', 'Se quitaron $1 sugerencias lejanas', '$1 پیشنهاد دور حذف شد', 'أُزيلت $1 اقتراحات بعيدة']],
  [/^📖 From Amova guide · preview$/, ['📖 Guide Amova · aperçu', '📖 Guía de Amova · vista previa', '📖 راهنمای Amova · پیش‌نمایش', '📖 دليل Amova · معاينة']]);
// Dec 23: words of the Bento Pass screens, settings and Explore that still showed in English
Object.assign(I18N, {"Add Amova to your home screen: it opens full screen and works offline.": ["Ajoutez Amova à votre écran d'accueil : il s'ouvre en plein écran et fonctionne hors ligne.", "Añade Amova a tu pantalla de inicio: se abre a pantalla completa y funciona sin conexión.", "Amova را به صفحهٔ اصلی گوشی اضافه کنید: تمام‌صفحه باز می‌شود و بدون اینترنت هم کار می‌کند.", "أضف Amova إلى شاشتك الرئيسية: يفتح بملء الشاشة ويعمل دون اتصال."], "Add guides in Explore, or tap the headphones on any stop to listen.": ["Ajoutez des guides dans Explorer, ou touchez le casque sur un arrêt pour écouter.", "Añade guías en Explorar o toca los auriculares en cualquier parada para escuchar.", "در «کاوش» راهنما اضافه کنید، یا روی آیکون هدفون هر توقف بزنید تا گوش دهید.", "أضف أدلة في «استكشف»، أو اضغط على السماعات عند أي محطة للاستماع."], "Add your company": ["Ajoutez votre entreprise", "Añade tu empresa", "شرکتتان را اضافه کنید", "أضف شركتك"], "Already booked? Find your flights & hotels in your calendar": ["Déjà réservé ? Retrouvez vos vols et hôtels dans votre agenda", "¿Ya reservaste? Encuentra tus vuelos y hoteles en tu calendario", "از قبل رزرو کرده‌اید؟ پروازها و هتل‌هایتان را در تقویمتان پیدا کنید", "حجزت بالفعل؟ اعثر على رحلاتك وفنادقك في تقويمك"], "Amova AI, offline maps, audio guides and more with Trip Pass or Pro": ["Amova AI, cartes hors ligne, guides audio et plus avec Trip Pass ou Pro", "Amova AI, mapas sin conexión, audioguías y más con Trip Pass o Pro", "Amova AI، نقشهٔ آفلاین، راهنمای صوتی و امکانات بیشتر با Trip Pass یا Pro", "Amova AI وخرائط دون اتصال وأدلة صوتية والمزيد مع Trip Pass أو Pro"], "Amova's memory of you": ["Ce qu'Amova retient de vous", "Lo que Amova recuerda de ti", "آنچه Amova از شما به خاطر دارد", "ما يتذكره Amova عنك"], "An idea, a problem, something you love": ["Une idée, un problème, quelque chose que vous aimez", "Una idea, un problema, algo que te encanta", "یک ایده، یک مشکل، چیزی که دوستش دارید", "فكرة أو مشكلة أو شيء تحبه"], "Appearance": ["Apparence", "Apariencia", "ظاهر", "المظهر"], "Audio Guide": ["Guide audio", "Audioguía", "راهنمای صوتی", "الدليل الصوتي"], "Bring your memory from another AI": ["Importez votre mémoire d'une autre IA", "Trae tu memoria de otra IA", "حافظه‌تان را از یک هوش مصنوعی دیگر بیاورید", "انقل ذاكرتك من ذكاء اصطناعي آخر"], "Calendars and accounts": ["Agendas et comptes", "Calendarios y cuentas", "تقویم‌ها و حساب‌ها", "التقويمات والحسابات"], "ChatGPT, Claude, Gemini, Grok and other assistants don't let apps read their memory. Copy this question, ask it in the assistant you use, and paste the answer here. Amova merges it with what it already knows.": ["ChatGPT, Claude, Gemini, Grok et les autres assistants ne laissent pas les applis lire leur mémoire. Copiez cette question, posez-la dans votre assistant et collez la réponse ici. Amova l'ajoute à ce qu'il sait déjà.", "ChatGPT, Claude, Gemini, Grok y otros asistentes no dejan que las apps lean su memoria. Copia esta pregunta, házsela al asistente que uses y pega aquí la respuesta. Amova la combina con lo que ya sabe.", "ChatGPT، Claude، Gemini، Grok و دستیارهای دیگر اجازه نمی‌دهند برنامه‌ها حافظه‌شان را بخوانند. این سؤال را کپی کنید، از دستیار خودتان بپرسید و پاسخ را اینجا بچسبانید. Amova آن را با آنچه می‌داند ترکیب می‌کند.", "لا تسمح ChatGPT وClaude وGemini وGrok وغيرها للتطبيقات بقراءة ذاكرتها. انسخ هذا السؤال واطرحه على مساعدك والصق الإجابة هنا. يدمجها Amova مع ما يعرفه."], "Coming up": ["À venir", "Próximamente", "در ادامه", "التالي"], "Company cards": ["Cartes de l'entreprise", "Tarjetas de empresa", "کارت‌های شرکت", "بطاقات الشركة"], "Company, address, tax number and expense details": ["Entreprise, adresse, numéro fiscal et notes de frais", "Empresa, dirección, número fiscal y datos de gastos", "شرکت، نشانی، شمارهٔ مالیاتی و جزئیات هزینه", "الشركة والعنوان والرقم الضريبي وتفاصيل النفقات"], "Contact us": ["Nous contacter", "Contáctanos", "تماس با ما", "اتصل بنا"], "Copy for another AI": ["Copier pour une autre IA", "Copiar para otra IA", "کپی برای هوش مصنوعی دیگر", "نسخ لذكاء اصطناعي آخر"], "Copy it into another AI so it knows how you travel too, or save it as a file to keep or move.": ["Copiez-la dans une autre IA pour qu'elle sache aussi comment vous voyagez, ou enregistrez-la dans un fichier.", "Cópiala en otra IA para que también sepa cómo viajas, o guárdala como archivo.", "آن را در یک هوش مصنوعی دیگر کپی کنید تا او هم بداند چطور سفر می‌کنید، یا به‌صورت فایل نگه دارید.", "انسخها إلى ذكاء اصطناعي آخر ليعرف كيف تسافر، أو احفظها في ملف."], "Dark": ["Sombre", "Oscuro", "تیره", "داكن"], "Light": ["Clair", "Claro", "روشن", "فاتح"], "Dates": ["Dates", "Fechas", "تاریخ‌ها", "التواريخ"], "Day by day plan": ["Programme jour par jour", "Plan día a día", "برنامهٔ روزبه‌روز", "خطة يومًا بيوم"], "Deep dive": ["En profondeur", "A fondo", "بررسی عمیق", "تعمّق"], "Drive": ["Voiture", "Coche", "ماشین", "سيارة"], "Walk": ["À pied", "A pie", "پیاده", "مشيًا"], "Metro": ["Métro", "Metro", "مترو", "مترو"], "Taxi": ["Taxi", "Taxi", "تاکسی", "أجرة"], "Each one teaches Amova a different side of how you travel.": ["Chacune apprend à Amova une autre facette de votre façon de voyager.", "Cada una enseña a Amova otra faceta de cómo viajas.", "هر کدام جنبهٔ دیگری از سفر کردن شما را به Amova یاد می‌دهد.", "كل واحدة تعلّم Amova جانبًا مختلفًا من طريقة سفرك."], "Edit cities and dates": ["Modifier villes et dates", "Editar ciudades y fechas", "ویرایش شهرها و تاریخ‌ها", "تعديل المدن والتواريخ"], "Everyone you travel with, saved once for all your trips. Pick who comes on each trip in the Who tab. Amova plans every day around them: shorter walks and more breaks for little legs, nap time after lunch, earlier dinners, and sights and food each person will enjoy.": ["Tous ceux avec qui vous voyagez, enregistrés une fois pour tous vos voyages. Choisissez qui vient dans l'onglet Qui. Amova planifie chaque jour pour eux : marches plus courtes et plus de pauses pour les petites jambes, sieste après le déjeuner, dîners plus tôt, et des visites et repas qui plaisent à chacun.", "Todas las personas con las que viajas, guardadas una vez para todos tus viajes. Elige quién viene en la pestaña Quién. Amova planifica cada día para ellas: paseos más cortos y más pausas para los pequeños, siesta después de comer, cenas más tempranas, y visitas y comidas que gusten a cada uno.", "همهٔ همسفرانتان، یک بار برای همهٔ سفرها ذخیره می‌شوند. در زبانهٔ «چه کسی» انتخاب کنید چه کسی می‌آید. Amova هر روز را بر اساس آن‌ها برنامه‌ریزی می‌کند: پیاده‌روی کوتاه‌تر و استراحت بیشتر برای بچه‌ها، چرت بعد از ناهار، شام زودتر، و جاها و غذاهایی که هر کس دوست دارد.", "كل من تسافر معهم، محفوظون مرة واحدة لكل رحلاتك. اختر من يأتي في تبويب «مَن». يخطط Amova كل يوم حولهم: مشي أقصر واستراحات أكثر للصغار، وقيلولة بعد الغداء، وعشاء أبكر، ومعالم وطعام يحبه كل شخص."], "Flights": ["Vols", "Vuelos", "پروازها", "الرحلات الجوية"], "Getting around, stays, flights, planning": ["Déplacements, séjours, vols, planification", "Desplazamientos, alojamiento, vuelos, planificación", "جابه‌جایی، اقامت، پرواز، برنامه‌ریزی", "التنقل والإقامة والرحلات والتخطيط"], "Hours checked": ["Horaires vérifiés", "Horario comprobado", "ساعت‌ها بررسی شد", "تم التحقق من المواعيد"], "How": ["Comment", "Cómo", "چطور", "كيف"], "How Amova plans, saves and books": ["Comment Amova planifie, enregistre et réserve", "Cómo Amova planifica, guarda y reserva", "Amova چطور برنامه‌ریزی، ذخیره و رزرو می‌کند", "كيف يخطط Amova ويحفظ ويحجز"], "Integrations": ["Intégrations", "Integraciones", "اتصال‌ها", "التكاملات"], "Interviews": ["Entretiens", "Entrevistas", "مصاحبه‌ها", "المقابلات"], "Leaving from home": ["Départ de chez vous", "Saliendo de casa", "حرکت از خانه", "الانطلاق من المنزل"], "Make your day plans": ["Créez vos journées", "Crea tus planes del día", "برنامهٔ روزهایتان را بسازید", "أنشئ خطط أيامك"], "Merge into my memory": ["Ajouter à ma mémoire", "Añadir a mi memoria", "ادغام با حافظهٔ من", "دمج في ذاكرتي"], "Name the cards you pay trips with": ["Indiquez les cartes avec lesquelles vous payez vos voyages", "Indica las tarjetas con las que pagas tus viajes", "کارت‌هایی را که با آن‌ها هزینهٔ سفر می‌دهید نام ببرید", "اذكر البطاقات التي تدفع بها رحلاتك"], "Navigation app": ["Appli de navigation", "App de navegación", "برنامهٔ مسیریابی", "تطبيق الملاحة"], "New trip": ["Nouveau voyage", "Nuevo viaje", "سفر جدید", "رحلة جديدة"], "Next step": ["Étape suivante", "Siguiente paso", "قدم بعدی", "الخطوة التالية"], "Next: Where →": ["Suivant : Où →", "Siguiente: Dónde →", "بعدی: کجا ←", "التالي: أين ←"], "Next: choose where →": ["Suivant : choisir où →", "Siguiente: elegir dónde →", "بعدی: انتخاب مقصد ←", "التالي: اختر الوجهة ←"], "Not saved yet": ["Pas encore enregistré", "Aún no guardado", "هنوز ذخیره نشده", "لم يُحفظ بعد"], "Not set": ["Non défini", "Sin definir", "تعیین نشده", "غير محدد"], "Open a file": ["Ouvrir un fichier", "Abrir un archivo", "باز کردن فایل", "فتح ملف"], "Pace, getting around, arrival": ["Rythme, déplacements, arrivée", "Ritmo, desplazamientos, llegada", "ریتم، جابه‌جایی، رسیدن", "الوتيرة والتنقل والوصول"], "Paste the answer from another AI": ["Collez la réponse d'une autre IA", "Pega la respuesta de otra IA", "پاسخ هوش مصنوعی دیگر را بچسبانید", "الصق إجابة ذكاء اصطناعي آخر"], "Pick everyone on this trip. Amova plans the pace, breaks, food and sights around them.": ["Choisissez tous les voyageurs. Amova adapte le rythme, les pauses, les repas et les visites à chacun.", "Elige a todos los que viajan. Amova adapta el ritmo, las pausas, la comida y las visitas a ellos.", "همهٔ همسفران این سفر را انتخاب کنید. Amova ریتم، استراحت، غذا و دیدنی‌ها را بر اساس آن‌ها برنامه‌ریزی می‌کند.", "اختر كل من في هذه الرحلة. يخطط Amova الوتيرة والاستراحات والطعام والمعالم حولهم."], "Places and food": ["Lieux et repas", "Lugares y comida", "جاها و غذا", "الأماكن والطعام"], "Places and hotels": ["Lieux et hôtels", "Lugares y hoteles", "جاها و هتل‌ها", "الأماكن والفنادق"], "Questions and answers": ["Questions et réponses", "Preguntas y respuestas", "پرسش و پاسخ", "أسئلة وأجوبة"], "Ready": ["Prêt", "Listo", "آماده", "جاهز"], "Save a backup file": ["Enregistrer une sauvegarde", "Guardar una copia de seguridad", "ذخیرهٔ فایل پشتیبان", "حفظ ملف احتياطي"], "Save as text": ["Enregistrer en texte", "Guardar como texto", "ذخیره به‌صورت متن", "حفظ كنص"], "Save trip": ["Enregistrer le voyage", "Guardar el viaje", "ذخیرهٔ سفر", "حفظ الرحلة"], "Saved on this device. Sign in to keep your trips on every device.": ["Enregistré sur cet appareil. Connectez-vous pour retrouver vos voyages partout.", "Guardado en este dispositivo. Inicia sesión para tener tus viajes en todos tus dispositivos.", "روی همین دستگاه ذخیره شد. وارد شوید تا سفرهایتان در همهٔ دستگاه‌ها باشد.", "محفوظ على هذا الجهاز. سجّل الدخول لتبقى رحلاتك على كل أجهزتك."], "Seasons, dream trips, what to avoid": ["Saisons, voyages de rêve, ce qu'il faut éviter", "Temporadas, viajes soñados, qué evitar", "فصل‌ها، سفرهای رؤیایی، آنچه باید پرهیز کرد", "المواسم ورحلات الأحلام وما يجب تجنبه"], "See a sample trip": ["Voir un exemple de voyage", "Ver un viaje de ejemplo", "دیدن یک سفر نمونه", "شاهد رحلة نموذجية"], "Set for each traveler": ["Défini pour chaque voyageur", "Definido para cada viajero", "برای هر مسافر تعیین شده", "محدد لكل مسافر"], "Set one above": ["Définissez-le ci-dessus", "Defínelo arriba", "بالا تعیین کنید", "حدّده أعلاه"], "Sign in on the Account tab to connect Google or Microsoft calendars.": ["Connectez-vous dans l'onglet Compte pour relier vos agendas Google ou Microsoft.", "Inicia sesión en la pestaña Cuenta para conectar tus calendarios de Google o Microsoft.", "برای اتصال تقویم Google یا Microsoft در زبانهٔ «حساب» وارد شوید.", "سجّل الدخول من تبويب «الحساب» لربط تقويمات Google أو Microsoft."], "Sign in on the Account tab to use Amova inside Claude and ChatGPT.": ["Connectez-vous dans l'onglet Compte pour utiliser Amova dans Claude et ChatGPT.", "Inicia sesión en la pestaña Cuenta para usar Amova en Claude y ChatGPT.", "برای استفاده از Amova داخل Claude و ChatGPT در زبانهٔ «حساب» وارد شوید.", "سجّل الدخول من تبويب «الحساب» لاستخدام Amova داخل Claude وChatGPT."], "Some links are partner links: Amova may earn a small commission at no cost to you.": ["Certains liens sont des liens partenaires : Amova peut toucher une petite commission, sans frais pour vous.", "Algunos enlaces son de socios: Amova puede ganar una pequeña comisión sin coste para ti.", "برخی پیوندها پیوند همکار هستند: Amova ممکن است کمیسیون کوچکی بگیرد، بدون هزینه برای شما.", "بعض الروابط روابط شركاء: قد يحصل Amova على عمولة صغيرة دون أي تكلفة عليك."], "Something to remember": ["Une chose à retenir", "Algo para recordar", "چیزی برای به خاطر سپردن", "شيء يجب تذكره"], "Start by picking who is coming": ["Commencez par choisir qui vient", "Empieza eligiendo quién viene", "با انتخاب همسفران شروع کنید", "ابدأ باختيار من سيأتي"], "Start planning": ["Commencer", "Empezar a planificar", "شروع برنامه‌ریزی", "ابدأ التخطيط"], "Starts as you plan": ["Commence pendant que vous planifiez", "Empieza mientras planificas", "با برنامه‌ریزی شما شروع می‌شود", "يبدأ أثناء تخطيطك"], "Step 1": ["Étape 1", "Paso 1", "قدم ۱", "الخطوة 1"], "Step 2": ["Étape 2", "Paso 2", "قدم ۲", "الخطوة 2"], "Step 3": ["Étape 3", "Paso 3", "قدم ۳", "الخطوة 3"], "Step 4": ["Étape 4", "Paso 4", "قدم ۴", "الخطوة 4"], "Take your memory with you": ["Emportez votre mémoire", "Llévate tu memoria", "حافظه‌تان را همراه ببرید", "خذ ذاكرتك معك"], "Tap a line to change or remove it. Travelers and trips change in their own tabs.": ["Touchez une ligne pour la modifier ou la retirer. Voyageurs et voyages se modifient dans leurs onglets.", "Toca una línea para cambiarla o quitarla. Los viajeros y los viajes se cambian en sus pestañas.", "روی هر خط بزنید تا تغییرش دهید یا حذفش کنید. مسافران و سفرها در زبانه‌های خودشان تغییر می‌کنند.", "اضغط على سطر لتغييره أو حذفه. يُعدَّل المسافرون والرحلات في تبويباتهم."], "The basics": ["L'essentiel", "Lo básico", "پایه‌ها", "الأساسيات"], "Tomorrow": ["Demain", "Mañana", "فردا", "غدًا"], "Travel style": ["Style de voyage", "Estilo de viaje", "سبک سفر", "أسلوب السفر"], "Trip costs": ["Coûts du voyage", "Costes del viaje", "هزینه‌های سفر", "تكاليف الرحلة"], "Trip photos": ["Photos du voyage", "Fotos del viaje", "عکس‌های سفر", "صور الرحلة"], "Trip tools": ["Outils du voyage", "Herramientas del viaje", "ابزارهای سفر", "أدوات الرحلة"], "Trip type": ["Type de voyage", "Tipo de viaje", "نوع سفر", "نوع الرحلة"], "Turn-by-turn directions open in": ["L'itinéraire détaillé s'ouvre dans", "Las indicaciones paso a paso se abren en", "مسیریابی گام‌به‌گام باز می‌شود در", "تُفتح الاتجاهات خطوة بخطوة في"], "Upgrade": ["Passer à Pro", "Mejorar", "ارتقا", "ترقية"], "Where to?": ["Où ?", "¿A dónde?", "کجا؟", "إلى أين؟"], "Who comes, pace, style, food": ["Qui vient, rythme, style, repas", "Quién viene, ritmo, estilo, comida", "چه کسی می‌آید، ریتم، سبک، غذا", "من يأتي والوتيرة والأسلوب والطعام"], "Who's coming": ["Qui vient", "Quién viene", "چه کسی می‌آید", "من سيأتي"], "Who's coming?": ["Qui vient ?", "¿Quién viene?", "چه کسی می‌آید؟", "من سيأتي؟"], "Write it any way you like: Amova saves it in its own short form.": ["Écrivez-le comme vous voulez : Amova l'enregistre sous une forme courte.", "Escríbelo como quieras: Amova lo guarda en forma breve.", "هر طور دوست دارید بنویسید: Amova آن را کوتاه ذخیره می‌کند.", "اكتبه كما تشاء: يحفظه Amova بصيغة مختصرة."], "YOU": ["VOUS", "TÚ", "شما", "أنت"], "You, and everyone you travel with": ["Vous et tous ceux avec qui vous voyagez", "Tú y todas las personas con las que viajas", "شما و همهٔ همسفرانتان", "أنت وكل من تسافر معهم"], "Your cities": ["Vos villes", "Tus ciudades", "شهرهای شما", "مدنك"], "Your membership": ["Votre abonnement", "Tu suscripción", "اشتراک شما", "عضويتك"], "Your stay pass": ["Votre pass séjour", "Tu pase de estancia", "کارت اقامت شما", "بطاقة إقامتك"], "Your trip pass": ["Votre pass voyage", "Tu pase de viaje", "کارت سفر شما", "بطاقة رحلتك"], "e.g. We never take red-eye flights": ["ex. Nous ne prenons jamais de vols de nuit", "p. ej. Nunca tomamos vuelos nocturnos", "مثلاً: ما هیچ‌وقت پرواز شبانه نمی‌گیریم", "مثال: لا نأخذ أبدًا رحلات ليلية"], "happy to walk": ["aime marcher", "le gusta caminar", "اهل پیاده‌روی", "يحب المشي"], "short walks": ["petites marches", "paseos cortos", "پیاده‌روی کوتاه", "مشي قصير"], "open now": ["ouvert", "abierto ahora", "اکنون باز", "مفتوح الآن"], "room": ["chambre", "habitación", "اتاق", "غرفة"], "~10 km a day": ["~10 km par jour", "~10 km al día", "~۱۰ کیلومتر در روز", "~10 كم يوميًا"], "📲 Get the Amova app": ["📲 Installer l'appli Amova", "📲 Consigue la app de Amova", "📲 برنامهٔ Amova را نصب کنید", "📲 احصل على تطبيق Amova"], "Google bills this key's Cloud project for every lookup beyond the free allowance (reviews and photos cost more). Set a budget alert and restrict the key to amovatravel.com before saving. The key stays on this device.": ["Google facture au projet Cloud de cette clé chaque recherche au-delà du quota gratuit (avis et photos coûtent plus). Fixez une alerte de budget et limitez la clé à amovatravel.com avant d'enregistrer. La clé reste sur cet appareil.", "Google cobra al proyecto Cloud de esta clave cada consulta por encima de la cuota gratuita (reseñas y fotos cuestan más). Pon una alerta de presupuesto y limita la clave a amovatravel.com antes de guardar. La clave se queda en este dispositivo.", "Google برای هر جست‌وجوی بیش از سهمیهٔ رایگان از پروژهٔ Cloud این کلید هزینه می‌گیرد (نظرها و عکس‌ها گران‌ترند). پیش از ذخیره، هشدار بودجه بگذارید و کلید را به amovatravel.com محدود کنید. کلید روی همین دستگاه می‌ماند.", "تفرض Google رسومًا على مشروع Cloud لهذا المفتاح عن كل بحث يتجاوز الحصة المجانية (المراجعات والصور أغلى). اضبط تنبيه ميزانية وقيّد المفتاح بـ amovatravel.com قبل الحفظ. يبقى المفتاح على هذا الجهاز."], "Level 1": ["Niveau 1", "Nivel 1", "سطح ۱", "المستوى 1"], "Level 2": ["Niveau 2", "Nivel 2", "سطح ۲", "المستوى 2"], "Level 3": ["Niveau 3", "Nivel 3", "سطح ۳", "المستوى 3"]});
I18P.push([/^(\d+) cit(?:y|ies) · (\d+) nights?$/, ["$1 villes · $2 nuits", "$1 ciudades · $2 noches", "$1 شهر · $2 شب", "$1 مدينة · $2 ليلة"]],
  [/^(.+), (\d+) nights?: Ready$/, ["$1, $2 nuits : prêt", "$1, $2 noches: listo", "$1، $2 شب: آماده", "$1، $2 ليلة: جاهز"]],
  [/^(.+) · (\d+) nights?$/, ["$1 · $2 nuits", "$1 · $2 noches", "$1 · $2 شب", "$1 · $2 ليلة"]],
  [/^Remove (.+) from day (\d+)$/, ["Retirer $1 du jour $2", "Quitar $1 del día $2", "حذف $1 از روز $2", "إزالة $1 من اليوم $2"]],
  [/^Audio guide for (.+)$/, ["Guide audio : $1", "Audioguía: $1", "راهنمای صوتی $1", "دليل صوتي: $1"]],
  [/^Tours and tickets in (.+)$/, ["Visites et billets à $1", "Tours y entradas en $1", "تورها و بلیت‌ها در $1", "جولات وتذاكر في $1"]],
  [/^Timed ticket (\d\d:\d\d)$/, ["Billet horodaté $1", "Entrada con hora $1", "بلیت ساعت‌دار $1", "تذكرة بموعد $1"]],
  [/^About (\d+) min$/, ["Environ $1 min", "Unos $1 min", "حدود $1 دقیقه", "نحو $1 دقيقة"]],
  [/^About (\d+) h$/, ["Environ $1 h", "Unas $1 h", "حدود $1 ساعت", "نحو $1 ساعة"]],
  [/^(\d+) travell?ers?$/, ["$1 voyageur(s)", "$1 viajero(s)", "$1 مسافر", "$1 مسافر"]],
  [/^Economy · (\d+) checked bags?$/, ["Économique · $1 bagage(s) en soute", "Turista · $1 maleta(s) facturada(s)", "اکونومی · $1 چمدان تحویلی", "اقتصادية · $1 حقيبة مسجلة"]]);
// Dec 23 (round 2): leftovers found in the live check
Object.assign(I18N, {"Personal trip": ["Voyage perso", "Viaje personal", "سفر شخصی", "رحلة شخصية"], "Business trip": ["Voyage d'affaires", "Viaje de negocios", "سفر کاری", "رحلة عمل"], "You ·": ["Vous ·", "Tú ·", "شما ·", "أنت ·"], "Colleague ·": ["Collègue ·", "Colega ·", "همکار ·", "زميل ·"], "Past trips": ["Voyages passés", "Viajes pasados", "سفرهای گذشته", "رحلات سابقة"], "Not dated yet": ["Pas encore datés", "Sin fecha todavía", "هنوز بدون تاریخ", "بلا تاريخ بعد"], "Photos": ["Photos", "Fotos", "عکس‌ها", "الصور"], "Open": ["Ouvrir", "Abrir", "باز کردن", "فتح"], "New": ["Nouveau", "Nuevo", "جدید", "جديد"], "How you like to travel": ["Votre façon de voyager", "Cómo te gusta viajar", "سبک سفر شما", "كيف تحب أن تسافر"], "Trips you have taken": ["Vos voyages passés", "Viajes que has hecho", "سفرهایی که رفته‌اید", "رحلات قمت بها"], "Tell Amova something": ["Dites quelque chose à Amova", "Cuéntale algo a Amova", "چیزی به Amova بگویید", "أخبر Amova بشيء"], "Sights, outdoors, eating out": ["Visites, plein air, restaurants", "Visitas, aire libre, restaurantes", "دیدنی‌ها، طبیعت، رستوران", "معالم وطبيعة ومطاعم"], "AI assistants": ["Assistants IA", "Asistentes de IA", "دستیارهای هوش مصنوعی", "مساعدو الذكاء الاصطناعي"], "US dollar": ["Dollar américain", "Dólar estadounidense", "دلار آمریکا", "دولار أمريكي"], "Canadian dollar": ["Dollar canadien", "Dólar canadiense", "دلار کانادا", "دولار كندي"], "Euro": ["Euro", "Euro", "یورو", "يورو"], "British pound": ["Livre sterling", "Libra esterlina", "پوند بریتانیا", "جنيه إسترليني"], "Australian dollar": ["Dollar australien", "Dólar australiano", "دلار استرالیا", "دولار أسترالي"], "New Zealand dollar": ["Dollar néo-zélandais", "Dólar neozelandés", "دلار نیوزیلند", "دولار نيوزيلندي"], "Swiss franc": ["Franc suisse", "Franco suizo", "فرانک سوئیس", "فرنك سويسري"], "Japanese yen": ["Yen japonais", "Yen japonés", "ین ژاپن", "ين ياباني"], "Indian rupee": ["Roupie indienne", "Rupia india", "روپیهٔ هند", "روبية هندية"], "UAE dirham": ["Dirham des EAU", "Dírham de los EAU", "درهم امارات", "درهم إماراتي"], "Swedish krona": ["Couronne suédoise", "Corona sueca", "کرون سوئد", "كرونة سويدية"], "Norwegian krone": ["Couronne norvégienne", "Corona noruega", "کرون نروژ", "كرونة نرويجية"], "Danish krone": ["Couronne danoise", "Corona danesa", "کرون دانمارک", "كرونة دنماركية"], "Mexican peso": ["Peso mexicain", "Peso mexicano", "پزوی مکزیک", "بيزو مكسيكي"], "Turkish lira": ["Livre turque", "Lira turca", "لیر ترکیه", "ليرة تركية"], "1am": ["1 h", "1:00", "1:00", "1:00"], "1pm": ["13 h", "13:00", "13:00", "13:00"], "2am": ["2 h", "2:00", "2:00", "2:00"], "2pm": ["14 h", "14:00", "14:00", "14:00"], "3am": ["3 h", "3:00", "3:00", "3:00"], "3pm": ["15 h", "15:00", "15:00", "15:00"], "4am": ["4 h", "4:00", "4:00", "4:00"], "4pm": ["16 h", "16:00", "16:00", "16:00"], "5am": ["5 h", "5:00", "5:00", "5:00"], "5pm": ["17 h", "17:00", "17:00", "17:00"], "6am": ["6 h", "6:00", "6:00", "6:00"], "6pm": ["18 h", "18:00", "18:00", "18:00"], "7am": ["7 h", "7:00", "7:00", "7:00"], "7pm": ["19 h", "19:00", "19:00", "19:00"], "8am": ["8 h", "8:00", "8:00", "8:00"], "8pm": ["20 h", "20:00", "20:00", "20:00"], "9am": ["9 h", "9:00", "9:00", "9:00"], "9pm": ["21 h", "21:00", "21:00", "21:00"], "10am": ["10 h", "10:00", "10:00", "10:00"], "10pm": ["22 h", "22:00", "22:00", "22:00"], "11am": ["11 h", "11:00", "11:00", "11:00"], "11pm": ["23 h", "23:00", "23:00", "23:00"], "12am": ["0 h", "0:00", "0:00", "0:00"], "12pm": ["12 h", "12:00", "12:00", "12:00"]});
I18P.push([/^Updated (.+) ago$/, ["Mis à jour il y a $1", "Actualizado hace $1", "$1 پیش به‌روز شد", "حُدّث قبل $1"]], [/^([A-Z]{3}) · (.+)$/, ["$1 · $2", "$1 · $2", "$1 · $2", "$1 · $2"]]);
UNITS[0].push([/\bJan(?= \d)/g, "janv."], [/\bFeb(?= \d)/g, "févr."], [/\bMar(?= \d)/g, "mars"], [/\bApr(?= \d)/g, "avr."], [/\bMay(?= \d)/g, "mai"], [/\bJun(?= \d)/g, "juin"], [/\bJul(?= \d)/g, "juil."], [/\bAug(?= \d)/g, "août"], [/\bSep(?= \d)/g, "sept."], [/\bOct(?= \d)/g, "oct."], [/\bNov(?= \d)/g, "nov."], [/\bDec(?= \d)/g, "déc."]);
UNITS[1].push([/\bJan(?= \d)/g, "ene"], [/\bFeb(?= \d)/g, "feb"], [/\bMar(?= \d)/g, "mar"], [/\bApr(?= \d)/g, "abr"], [/\bMay(?= \d)/g, "may"], [/\bJun(?= \d)/g, "jun"], [/\bJul(?= \d)/g, "jul"], [/\bAug(?= \d)/g, "ago"], [/\bSep(?= \d)/g, "sept"], [/\bOct(?= \d)/g, "oct"], [/\bNov(?= \d)/g, "nov"], [/\bDec(?= \d)/g, "dic"]);
UNITS[2].push([/\bJan(?= \d)/g, "ژانویه"], [/\bFeb(?= \d)/g, "فوریه"], [/\bMar(?= \d)/g, "مارس"], [/\bApr(?= \d)/g, "آوریل"], [/\bMay(?= \d)/g, "مه"], [/\bJun(?= \d)/g, "ژوئن"], [/\bJul(?= \d)/g, "ژوئیه"], [/\bAug(?= \d)/g, "اوت"], [/\bSep(?= \d)/g, "سپتامبر"], [/\bOct(?= \d)/g, "اکتبر"], [/\bNov(?= \d)/g, "نوامبر"], [/\bDec(?= \d)/g, "دسامبر"]);
UNITS[3].push([/\bJan(?= \d)/g, "يناير"], [/\bFeb(?= \d)/g, "فبراير"], [/\bMar(?= \d)/g, "مارس"], [/\bApr(?= \d)/g, "أبريل"], [/\bMay(?= \d)/g, "مايو"], [/\bJun(?= \d)/g, "يونيو"], [/\bJul(?= \d)/g, "يوليو"], [/\bAug(?= \d)/g, "أغسطس"], [/\bSep(?= \d)/g, "سبتمبر"], [/\bOct(?= \d)/g, "أكتوبر"], [/\bNov(?= \d)/g, "نوفمبر"], [/\bDec(?= \d)/g, "ديسمبر"]);
// Dec 23: saved trip titles ("Rome · Dec 5 – 17, 2026") in each language's own date order
Object.assign(I18N, {"Jan": ["janv.", "ene", "ژانویه", "يناير"], "Feb": ["févr.", "feb", "فوریه", "فبراير"], "Mar": ["mars", "mar", "مارس", "مارس"], "Apr": ["avr.", "abr", "آوریل", "أبريل"], "May": ["mai", "may", "مه", "مايو"], "Jun": ["juin", "jun", "ژوئن", "يونيو"], "Jul": ["juil.", "jul", "ژوئیه", "يوليو"], "Aug": ["août", "ago", "اوت", "أغسطس"], "Sep": ["sept.", "sept", "سپتامبر", "سبتمبر"], "Oct": ["oct.", "oct", "اکتبر", "أكتوبر"], "Nov": ["nov.", "nov", "نوامبر", "نوفمبر"], "Dec": ["déc.", "dic", "دسامبر", "ديسمبر"]});
I18P.unshift([/^(.+) · (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+) – (\d+), (\d{4})$/, ["$1 · $3–$4 $2 $5", "$1 · $3–$4 $2 $5", "$1 · ⁧$3 تا $4 $2 $5⁩", "$1 · ⁧$3–$4 $2 $5⁩"]], [/^(.+) · (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+) – (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+), (\d{4})$/, ["$1 · $3 $2 – $5 $4 $6", "$1 · $3 $2 – $5 $4 $6", "$1 · ⁧$3 $2 تا $5 $4 $6⁩", "$1 · ⁧$3 $2 – $5 $4 $6⁩"]], [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+) – (\d+), (\d{4})$/, ["$2–$3 $1 $4", "$2–$3 $1 $4", "⁧$2 تا $3 $1 $4⁩", "⁧$2–$3 $1 $4⁩"]]);
// Dec 23 (round 3): Explore chips and buttons
Object.assign(I18N, {"Museums": ["Musées", "Museos", "موزه‌ها", "المتاحف"], "Churches": ["Églises", "Iglesias", "کلیساها", "الكنائس"], "Parks": ["Parcs", "Parques", "پارک‌ها", "الحدائق"], "Views": ["Points de vue", "Miradores", "چشم‌اندازها", "إطلالات"], "Squares": ["Places", "Plazas", "میدان‌ها", "الساحات"], "Landmarks": ["Monuments", "Monumentos", "بناهای شاخص", "المعالم"]});
I18P.push([/^(\d+) picked · Next: (.+) →$/, ["$1 choisis · Suivant : $2 →", "$1 elegidos · Siguiente: $2 →", "$1 انتخاب · بعدی: $2 ←", "$1 مختارة · التالي: $2 ←"]]);
// Dec 23 (round 4): Where screen pass, hotel prompts, tours and toasts
Object.assign(I18N, {"Previous city": ["Ville précédente", "Ciudad anterior", "شهر قبلی", "المدينة السابقة"], "Next city": ["Ville suivante", "Ciudad siguiente", "شهر بعدی", "المدينة التالية"], "Needs a hotel": ["Hôtel à choisir", "Falta hotel", "هتل لازم دارد", "يحتاج فندقًا"], "Add places": ["Ajoutez des lieux", "Añade lugares", "جا اضافه کنید", "أضف أماكن"], "Travellers": ["Voyageurs", "Viajeros", "مسافران", "المسافرون"], "Today": ["Aujourd'hui", "Hoy", "امروز", "اليوم"], "Trip finished": ["Voyage terminé", "Viaje terminado", "سفر تمام شد", "انتهت الرحلة"], "The free plan keeps 2 trips. Delete one in Settings → Trips, or get Amova Pro to keep them all.": ["Le forfait gratuit garde 2 voyages. Supprimez-en un dans Réglages → Voyages, ou passez à Amova Pro pour tous les garder.", "El plan gratuito guarda 2 viajes. Borra uno en Ajustes → Viajes o hazte Amova Pro para guardarlos todos.", "طرح رایگان ۲ سفر نگه می‌دارد. یکی را در تنظیمات ← سفرها حذف کنید، یا با Amova Pro همه را نگه دارید.", "تحتفظ الخطة المجانية برحلتين. احذف واحدة من الإعدادات ← الرحلات، أو اشترك في Amova Pro للاحتفاظ بها كلها."]});
I18P.push([/^In (\d+) days$/, ["Dans $1 jours", "En $1 días", "$1 روز دیگر", "بعد $1 أيام"]], [/^Day (\d+) of (\d+)$/, ["Jour $1 sur $2", "Día $1 de $2", "روز $1 از $2", "اليوم $1 من $2"]], [/^(\d+) of (\d+)$/, ["$1 sur $2", "$1 de $2", "$1 از $2", "$1 من $2"]], [/^Choose your (.+) hotel$/, ["Choisissez votre hôtel à $1", "Elige tu hotel en $1", "هتل $1 را انتخاب کنید", "اختر فندقك في $1"]], [/^(Walk|Metro|Bus|Taxi|Uber|Drive), (Walk|Metro|Bus|Taxi|Uber|Drive) \+(\d+)$/, ["$1, $2 +$3", "$1, $2 +$3", "$1، $2 +$3", "$1، $2 +$3"]], [/^(Walk|Metro|Bus|Taxi|Uber|Drive) \+(\d+)$/, ["$1 +$2", "$1 +$2", "$1 +$2", "$1 +$2"]], [/^Play the audio guide for (.+)$/, ["Écouter le guide audio : $1", "Escuchar la audioguía: $1", "پخش راهنمای صوتی $1", "تشغيل الدليل الصوتي: $1"]], [/^Added (.+) ✓$/, ["$1 ajouté ✓", "$1 añadido ✓", "$1 اضافه شد ✓", "أُضيف $1 ✓"]], [/^Delete (.+)$/, ["Supprimer $1", "Borrar $1", "حذف $1", "حذف $1"]], [/^from (.+)$/, ["dès $1", "desde $1", "از $1", "من $1"]], [/^(.+), (\d+) nights?: (Needs a hotel|Add places|Ready)$/, ["$1, $2 nuit(s) : $3", "$1, $2 noche(s): $3", "$1، $2 شب: $3", "$1، $2 ليلة: $3"]], [/^(\d+) nights? · (.+)$/, ["$1 nuit(s) · $2", "$1 noche(s) · $2", "$1 شب · $2", "$1 ليلة · $2"]]);
// Dec 23: "from" before a price inside tour rows ("★ 5.0 (278) · from 49 $US · 2 h")
UNITS[0].push([/\bfrom (?=[\d$€£])/g, "dès "]);
UNITS[1].push([/\bfrom (?=[\d$€£])/g, "desde "]);
UNITS[2].push([/\bfrom (?=[\d$€£])/g, "از "]);
UNITS[3].push([/\bfrom (?=[\d$€£])/g, "من "]);
// Dec 23: decimal comma in French and Spanish for ratings, hours and km ("★ 4,8 · 2,5 h")
for (const i of [0, 1]) UNITS[i].push([/(\d)\.(\d)(?= ?(?:h|km)\b)/g, '$1,$2'], [/★ (\d)\.(\d)/g, '★ $1,$2']);
// Dec 23 (round 5): Stay heading, Plan wait time, weather line, durations
Object.assign(I18N, {"NEXT UP": ["ENSUITE", "A CONTINUACIÓN", "بعدی", "التالي"], "NOW": ["MAINTENANT", "AHORA", "اکنون", "الآن"]});
I18P.push([/^Where will you stay in (.+)\?$/, ["Où logerez-vous à $1 ?", "¿Dónde te alojarás en $1?", "در $1 کجا اقامت می‌کنید؟", "أين ستقيم في $1؟"]]);
UNITS[0].unshift([/( · )?⏳ (\d+) min wait/g, "$1⏳ $2 min d'attente"], [/(\d+)% chance of rain/g, "$1 % de risque de pluie"], [/ · usually, going by last year/g, " · d'habitude, d'après l'an dernier"], [/ — museums and covered places are a good bet/g, " — musées et lieux couverts sont un bon choix"], [/\bAbout (\d+) ?h\b/g, "Environ $1 h"], [/\bAbout (\d+) min\b/g, "Environ $1 min"]);
UNITS[1].unshift([/( · )?⏳ (\d+) min wait/g, "$1⏳ $2 min de espera"], [/(\d+)% chance of rain/g, "$1 % de probabilidad de lluvia"], [/ · usually, going by last year/g, " · lo habitual, según el año pasado"], [/ — museums and covered places are a good bet/g, " — museos y lugares cubiertos son buena opción"], [/\bAbout (\d+) ?h\b/g, "Unas $1 h"], [/\bAbout (\d+) min\b/g, "Unos $1 min"]);
UNITS[2].unshift([/( · )?⏳ (\d+) min wait/g, "$1⏳ $2 دقیقه انتظار"], [/(\d+)% chance of rain/g, "$1٪ احتمال باران"], [/ · usually, going by last year/g, " · معمولاً، بر اساس سال گذشته"], [/ — museums and covered places are a good bet/g, " — موزه‌ها و جاهای سرپوشیده انتخاب خوبی‌اند"], [/\bAbout (\d+) ?h\b/g, "حدود $1 ساعت"], [/\bAbout (\d+) min\b/g, "حدود $1 دقیقه"]);
UNITS[3].unshift([/( · )?⏳ (\d+) min wait/g, "$1⏳ انتظار $2 دقيقة"], [/(\d+)% chance of rain/g, "احتمال المطر $1٪"], [/ · usually, going by last year/g, " · عادةً، حسب العام الماضي"], [/ — museums and covered places are a good bet/g, " — المتاحف والأماكن المغطاة خيار جيد"], [/\bAbout (\d+) ?h\b/g, "نحو $1 ساعة"], [/\bAbout (\d+) min\b/g, "نحو $1 دقيقة"]);
// Dec 23 (round 6): travel-day block, Stay hotel cards, free time
Object.assign(I18N, {"Stay here": ["Loger ici", "Alojarme aquí", "اینجا می‌مانم", "الإقامة هنا"], "Best of": ["Meilleur de", "Lo mejor de", "بهترین از", "الأفضل من"], "stays here": ["hébergements ici", "alojamientos aquí", "اقامتگاه اینجا", "أماكن إقامة هنا"], "Apartment": ["Appartement", "Apartamento", "آپارتمان", "شقة"], "Guesthouse": ["Maison d'hôtes", "Casa de huéspedes", "مهمان‌خانه", "دار ضيافة"], "Hostel": ["Auberge", "Albergue", "هاستل", "نُزل"], "Wander, or": ["Flânez, ou", "Pasea, o", "قدم بزنید، یا", "تجوّل، أو"], "🧭 To station ↗": ["🧭 Vers la gare ↗", "🧭 A la estación ↗", "🧭 تا ایستگاه ↗", "🧭 إلى المحطة ↗"], "🧭 To airport ↗": ["🧭 Vers l'aéroport ↗", "🧭 Al aeropuerto ↗", "🧭 تا فرودگاه ↗", "🧭 إلى المطار ↗"], "🎟️ Find tickets ↗": ["🎟️ Trouver des billets ↗", "🎟️ Buscar billetes ↗", "🎟️ یافتن بلیت ↗", "🎟️ ابحث عن تذاكر ↗"], "🧭 Route ↗": ["🧭 Itinéraire ↗", "🧭 Ruta ↗", "🧭 مسیر ↗", "🧭 المسار ↗"], "Hit the road": ["En route", "A la carretera", "راه بیفتید", "انطلق"], "Train": ["Train", "Tren", "قطار", "قطار"], "Flight": ["Vol", "Vuelo", "پرواز", "رحلة جوية"], "Ferry": ["Ferry", "Ferri", "کشتی", "عبّارة"], "Bus": ["Bus", "Autobús", "اتوبوس", "حافلة"], "airport": ["l'aéroport", "el aeropuerto", "فرودگاه", "المطار"], "station": ["la gare", "la estación", "ایستگاه", "المحطة"]});
I18P.push([/^(.*)Travel day from (.+)$/, ["$1Jour de trajet depuis $2", "$1Día de viaje desde $2", "$1روز سفر از $2", "$1يوم السفر من $2"]], [/^Check out · (.+)$/, ["Départ de l'hôtel · $1", "Salida del hotel · $1", "تحویل اتاق · $1", "المغادرة · $1"]], [/^🚕 (\d+) min to your hotel$/, ["🚕 $1 min jusqu'à votre hôtel", "🚕 $1 min hasta tu hotel", "🚕 $1 دقیقه تا هتل", "🚕 $1 دقيقة إلى فندقك"]], [/^🚕 (\d+) min to the (airport|station)$/, ["🚕 $1 min jusqu'à $2", "🚕 $1 min hasta $2", "🚕 $1 دقیقه تا $2", "🚕 $1 دقيقة إلى $2"]], [/^🚕 (\d+) min to (.+)$/, ["🚕 $1 min jusqu'à $2", "🚕 $1 min hasta $2", "🚕 $1 دقیقه تا $2", "🚕 $1 دقيقة إلى $2"]], [/^🚶 ~(\d+) min to your picks$/, ["🚶 ~$1 min jusqu'à vos choix", "🚶 ~$1 min hasta tus elecciones", "🚶 ~$1 دقیقه تا انتخاب‌ها", "🚶 ~$1 دقيقة من اختياراتك"]], [/^🛏️ (\d+) rooms$/, ["🛏️ $1 chambres", "🛏️ $1 habitaciones", "🛏️ $1 اتاق", "🛏️ $1 غرفة"]], [/^(\d+) rooms$/, ["$1 chambres", "$1 habitaciones", "$1 اتاق", "$1 غرفة"]], [/^Land in (.+)$/, ["Arrivée à $1", "Llegada a $1", "فرود در $1", "الهبوط في $1"]], [/^(Train|Bus|Flight|Ferry) to (.+?) · (.+)$/, ["$1 pour $2 · $3", "$1 a $2 · $3", "$1 به $2 · $3", "$1 إلى $2 · $3"]], [/^(Hotel|Apartment|Guesthouse|Hostel) · (.+)$/, ["$1 · $2", "$1 · $2", "$1 · $2", "$1 · $2"]], [/^(\d[\dhm ]*) ride$/, ["$1 de trajet", "$1 de trayecto", "$1 سفر", "$1 رحلة"]], [/^(\d[\dhm ]*) drive$/, ["$1 de route", "$1 en coche", "$1 رانندگی", "$1 قيادة"]]);
// Dec 23 (round 7): Stay pass band and tiles, cancellation chip, cafe type, singular nights
Object.assign(I18N, {"Best match": ["Meilleur choix", "Mejor opción", "بهترین گزینه", "أفضل خيار"], "To your picks": ["Jusqu'à vos choix", "Hasta tus elecciones", "تا انتخاب‌ها", "إلى اختياراتك"], "on foot": ["à pied", "a pie", "پیاده", "سيرًا"], "✓ Free cancellation": ["✓ Annulation gratuite", "✓ Cancelación gratuita", "✓ لغو رایگان", "✓ إلغاء مجاني"], "↩️ Free cancellation": ["↩️ Annulation gratuite", "↩️ Cancelación gratuita", "↩️ لغو رایگان", "↩️ إلغاء مجاني"], "coffee shop": ["café", "cafetería", "کافه", "مقهى"], "cafe": ["café", "café", "کافه", "مقهى"], "Auto": ["Auto", "Automático", "خودکار", "تلقائي"]});
I18P.unshift([/^(\d+) cit(?:y|ies) · 1 night$/, ["$1 ville(s) · 1 nuit", "$1 ciudad(es) · 1 noche", "$1 شهر · 1 شب", "$1 مدينة · ليلة واحدة"]], [/^(.+), 1 night: (Ready|Needs a hotel|Add places)$/, ["$1, 1 nuit : $2", "$1, 1 noche: $2", "$1، 1 شب: $2", "$1، ليلة واحدة: $2"]], [/^(.+) · 1 night$/, ["$1 · 1 nuit", "$1 · 1 noche", "$1 · 1 شب", "$1 · ليلة واحدة"]]);
I18P.unshift([/^([^\d]+) · coffee shop$/, ["$1 · café", "$1 · cafetería", "$1 · کافه", "$1 · مقهى"]], [/^([^\d]+) · ice cream$/, ["$1 · glacier", "$1 · heladería", "$1 · بستنی‌فروشی", "$1 · مثلجات"]]);
// Dec 23: cafe/ice-cream type at the end of a Plan stop line
Object.assign(I18N, {"· coffee shop": ["· café", "· cafetería", "· کافه", "· مقهى"], "· ice cream": ["· glacier", "· heladería", "· بستنی‌فروشی", "· مثلجات"], "· regional": ["· cuisine régionale", "· regional", "· محلی", "· محلي"], "· seafood": ["· fruits de mer", "· marisco", "· غذای دریایی", "· مأكولات بحرية"], "· burger": ["· burger", "· hamburguesa", "· برگر", "· برغر"], "· italian": ["· italien", "· italiana", "· ایتالیایی", "· إيطالي"], "· portuguese": ["· portugais", "· portuguesa", "· پرتغالی", "· برتغالي"]});
UNITS[0].push([/ · coffee shop$/g, ' · café'], [/ · ice cream$/g, ' · glacier']);
UNITS[1].push([/ · coffee shop$/g, ' · cafetería'], [/ · ice cream$/g, ' · heladería']);
UNITS[2].push([/ · coffee shop$/g, ' · کافه'], [/ · ice cream$/g, ' · بستنی‌فروشی']);
UNITS[3].push([/ · coffee shop$/g, ' · مقهى'], [/ · ice cream$/g, ' · مثلجات']);
// Dec 23: travel day with no hotel picked yet
I18P.unshift([/^🚕 (\d+) min to the centre$/, ["🚕 $1 min jusqu'au centre", "🚕 $1 min hasta el centro", "🚕 $1 دقیقه تا مرکز شهر", "🚕 $1 دقيقة إلى المركز"]]);
// Dec 23: more cuisine words on Plan stops
Object.assign(I18N, {"· pizza": ["· pizza", "· pizza", "· پیتزا", "· بيتزا"], "· tapas": ["· tapas", "· tapas", "· تاپاس", "· تاباس"], "· sushi": ["· sushi", "· sushi", "· سوشی", "· سوشي"], "· chinese": ["· chinois", "· china", "· چینی", "· صيني"], "· indian": ["· indien", "· india", "· هندی", "· هندي"], "· mexican": ["· mexicain", "· mexicana", "· مکزیکی", "· مكسيكي"], "· kebab": ["· kebab", "· kebab", "· کباب", "· كباب"], "· vegetarian": ["· végétarien", "· vegetariana", "· گیاهی", "· نباتي"], "· mediterranean": ["· méditerranéen", "· mediterránea", "· مدیترانه‌ای", "· متوسطي"], "· french": ["· français", "· francesa", "· فرانسوی", "· فرنسي"], "· spanish": ["· espagnol", "· española", "· اسپانیایی", "· إسباني"], "· bakery": ["· boulangerie", "· panadería", "· نانوایی", "· مخبز"]});
// Dec 23 (round 10): Book, Costs and Checklist sheets, Clear day, sold-out wording
Object.assign(I18N, {"done.": ["faits.", "hechos.", "انجام شد.", "تم."], "Any stops": ["Toutes escales", "Cualquier escala", "هر تعداد توقف", "أي عدد من التوقفات"], "Nonstop only": ["Vols directs", "Solo directos", "فقط بدون توقف", "مباشر فقط"], "1 stop max": ["1 escale max.", "Máx. 1 escala", "حداکثر ۱ توقف", "توقف واحد كحد أقصى"], "Any time": ["Toute heure", "Cualquier hora", "هر ساعتی", "أي وقت"], "Morning": ["Matin", "Mañana", "صبح", "صباحًا"], "Afternoon": ["Après-midi", "Tarde", "بعدازظهر", "بعد الظهر"], "Evening": ["Soir", "Noche", "عصر", "مساءً"], "No red-eyes": ["Pas de vol de nuit", "Sin vuelos nocturnos", "بدون پرواز شبانه", "بدون رحلات ليلية"], "Travel insurance": ["Assurance voyage", "Seguro de viaje", "بیمهٔ سفر", "تأمين السفر"], "Medical and trip cover for these dates": ["Couverture médicale et voyage pour ces dates", "Cobertura médica y de viaje para estas fechas", "پوشش درمانی و سفر برای این تاریخ‌ها", "تغطية طبية وللرحلة لهذه التواريخ"], "See price": ["Voir le prix", "Ver precio", "دیدن قیمت", "عرض السعر"], "eSIM for mobile data": ["eSIM pour les données mobiles", "eSIM para datos móviles", "eSIM برای اینترنت همراه", "eSIM لبيانات الجوال"], "Data plans in 190+ countries, set up before you fly": ["Forfaits data dans plus de 190 pays, à activer avant le départ", "Planes de datos en más de 190 países, listos antes de volar", "بسته‌های اینترنت در بیش از ۱۹۰ کشور، پیش از پرواز آماده", "باقات بيانات في أكثر من 190 دولة، جاهزة قبل السفر"], "e.g. 3000": ["ex. 3000", "p. ej. 3000", "مثلاً 3000", "مثلًا 3000"], "Travel between cities": ["Trajets entre villes", "Viajes entre ciudades", "سفر بین شهرها", "التنقل بين المدن"], "Tickets": ["Billets", "Entradas", "بلیت‌ها", "التذاكر"], "Food": ["Repas", "Comida", "غذا", "الطعام"], "shows where the money goes, ranked ways to save with what each one saves, and a cost report to print or export.": ["montre où va l'argent, les meilleures façons d'économiser avec le gain de chacune, et un rapport de coûts à imprimer ou exporter.", "muestra adónde va el dinero, las mejores formas de ahorrar con lo que ahorra cada una, y un informe de costes para imprimir o exportar.", "نشان می‌دهد پول کجا می‌رود، راه‌های صرفه‌جویی را با مبلغ هرکدام مرتب می‌کند و گزارش هزینه برای چاپ یا خروجی می‌دهد.", "يوضح أين يذهب المال، وأفضل طرق التوفير مع ما توفره كل منها، وتقرير تكاليف للطباعة أو التصدير."], "See the breakdown with Pro": ["Voir le détail avec Pro", "Ver el desglose con Pro", "دیدن جزئیات با Pro", "عرض التفاصيل مع Pro"], "All figures are estimates from typical prices, to help you plan, not quotes.": ["Tous les montants sont des estimations à partir de prix courants, pour vous aider à planifier, pas des devis.", "Todas las cifras son estimaciones con precios habituales, para ayudarte a planificar, no presupuestos.", "همهٔ ارقام برآوردهایی بر پایهٔ قیمت‌های معمول‌اند، برای برنامه‌ریزی، نه پیش‌فاکتور.", "جميع الأرقام تقديرات من أسعار معتادة لمساعدتك في التخطيط، وليست عروض أسعار."], "Live hotel rates where you picked a hotel; the rest are estimates from typical prices, to help you plan, not quotes.": ["Tarifs d'hôtel en direct là où vous avez choisi un hôtel ; le reste est estimé à partir de prix courants, pour vous aider à planifier, pas des devis.", "Tarifas de hotel en directo donde elegiste hotel; el resto son estimaciones con precios habituales, para ayudarte a planificar, no presupuestos.", "نرخ زندهٔ هتل هرجا هتل انتخاب کرده‌اید؛ بقیه برآورد بر پایهٔ قیمت‌های معمول است، برای برنامه‌ریزی، نه پیش‌فاکتور.", "أسعار فنادق مباشرة حيث اخترت فندقًا؛ والباقي تقديرات من أسعار معتادة لمساعدتك في التخطيط، وليست عروض أسعار."], "✅ Trip checklist": ["✅ Liste de contrôle du voyage", "✅ Lista de control del viaje", "✅ چک‌لیست سفر", "✅ قائمة تحقق الرحلة"], "Add your own checklist item": ["Ajouter votre propre élément", "Añadir tu propio elemento", "افزودن مورد دلخواه", "أضف عنصرًا خاصًا بك"], "Many countries ask for it; renewals take weeks": ["Beaucoup de pays l'exigent ; le renouvellement prend des semaines", "Muchos países lo piden; renovarlo tarda semanas", "بسیاری از کشورها می‌خواهند؛ تمدید هفته‌ها طول می‌کشد", "تطلبه دول كثيرة؛ والتجديد يستغرق أسابيع"], "Add your passport country in the interview or Settings → Memory": ["Ajoutez le pays de votre passeport dans l'entretien ou Réglages → Mémoire", "Añade el país de tu pasaporte en la entrevista o Ajustes → Memoria", "کشور گذرنامه را در گفتگو یا تنظیمات ← حافظه اضافه کنید", "أضف بلد جواز سفرك في المقابلة أو الإعدادات ← الذاكرة"], "Travel insurance that covers health care abroad": ["Une assurance voyage qui couvre les soins à l'étranger", "Seguro de viaje que cubra la atención médica en el extranjero", "بیمهٔ سفری که درمان در خارج را پوشش دهد", "تأمين سفر يغطي الرعاية الصحية في الخارج"], "Tell your bank you are travelling, and bring a card with no foreign-transaction fees": ["Prévenez votre banque de votre voyage, et emportez une carte sans frais à l'étranger", "Avisa a tu banco del viaje y lleva una tarjeta sin comisiones en el extranjero", "به بانک خبر دهید که سفر می‌روید و کارتی بدون کارمزد خارجی همراه ببرید", "أخبر مصرفك بسفرك واحمل بطاقة بلا رسوم معاملات أجنبية"], "Bring the right adapter": ["Prenez le bon adaptateur", "Lleva el adaptador adecuado", "مبدل مناسب همراه ببرید", "احمل المحوّل المناسب"], "Save the map and audio guides offline before you leave (Plan → Save map offline)": ["Enregistrez la carte et les audioguides hors ligne avant de partir (Programme → Enregistrer la carte hors ligne)", "Guarda el mapa y las audioguías sin conexión antes de salir (Plan → Guardar mapa sin conexión)", "نقشه و راهنماهای صوتی را پیش از رفتن آفلاین ذخیره کنید (برنامه ← ذخیرهٔ آفلاین نقشه)", "احفظ الخريطة والأدلة الصوتية دون اتصال قبل السفر (الخطة ← حفظ الخريطة دون اتصال)"], "A local SIM or eSIM, or a roaming plan": ["Une SIM locale ou eSIM, ou un forfait itinérance", "Una SIM local o eSIM, o un plan de itinerancia", "سیم‌کارت محلی یا eSIM، یا بستهٔ رومینگ", "شريحة محلية أو eSIM، أو باقة تجوال"], "Phone charger and a power bank": ["Chargeur de téléphone et batterie externe", "Cargador del móvil y una batería externa", "شارژر گوشی و پاوربانک", "شاحن الهاتف وبطارية متنقلة"], "Clear day": ["Effacer la journée", "Borrar el día", "پاک کردن روز", "مسح اليوم"], "No rooms left for your dates": ["Aucune chambre libre pour vos dates", "No quedan habitaciones para tus fechas", "برای تاریخ‌های شما اتاقی نمانده", "لا توجد غرف متاحة لتواريخك"]});
I18P.unshift([/^([A-Z](?:, [A-Z])*) and ([A-Z])$/, ["$1 et $2", "$1 y $2", "$1 و $2", "$1 و$2"]]);
I18P.unshift([/^(.+) · 1 traveller · in ([A-Z]{3})$/, ["$1 · 1 voyageur · en $2", "$1 · 1 viajero · en $2", "$1 · 1 مسافر · به $2", "$1 · مسافر واحد · بـ $2"]], [/^Passports valid at least 6 months after you come home, for everyone((?:, the children included)?)$/, ["Passeports valides au moins 6 mois après le retour, pour tous$1", "Pasaportes válidos al menos 6 meses tras volver, para todos$1", "گذرنامهٔ همه تا دست‌کم ۶ ماه پس از بازگشت معتبر باشد$1", "جوازات صالحة 6 أشهر على الأقل بعد العودة، للجميع$1"]], [/^Entry rules for (.+): visa, eTA or ETIAS$/, ["Règles d'entrée pour $1 : visa, AVE ou ETIAS", "Requisitos de entrada en $1: visado, eTA o ETIAS", "قوانین ورود به $1: ویزا، eTA یا ETIAS", "شروط الدخول إلى $1: تأشيرة أو eTA أو ETIAS"]], [/^For (.+) passports$/, ["Pour les passeports $1", "Para pasaportes de $1", "برای گذرنامهٔ $1", "لجوازات $1"]], [/^(.+): plug types (.+)$/, ["$1 : prises de type $2", "$1: enchufes tipo $2", "$1: پریز نوع $2", "$1: مقابس من النوع $2"]], [/^(\d+) things still to book$/, ["$1 choses encore à réserver", "$1 cosas aún por reservar", "$1 مورد هنوز رزرو نشده", "$1 أشياء لم تُحجز بعد"]], [/^(\d+) of (\d+) done$/, ["$1 sur $2 faits", "$1 de $2 hechos", "$1 از $2 انجام شد", "$1 من $2 تم"]], [/^: built from where you're going, your dates and who is coming\.$/, [" : établie selon votre destination, vos dates et qui vient.", " : hecha según tu destino, tus fechas y quién viene.", ": بر پایهٔ مقصد، تاریخ‌ها و همسفران.", "‏: مبنية على وجهتك وتواريخك ومن سيأتي."]], [/^(.+): built from where you're going, your dates and who is coming\.$/, ["$1 : établie selon votre destination, vos dates et qui vient.", "$1: hecha según tu destino, tus fechas y quién viene.", "$1: بر پایهٔ مقصد، تاریخ‌ها و همسفران.", "$1: مبنية على وجهتك وتواريخك ومن سيأتي."]], [/^· (\d+) travell?ers? · in ([A-Z]{3})$/, ["· $1 voyageurs · en $2", "· $1 viajeros · en $2", "· $1 مسافر · به $2", "· $1 مسافرين · بـ $2"]], [/^(.+) · (\d+) travell?ers? · in ([A-Z]{3})$/, ["$1 · $2 voyageurs · en $3", "$1 · $2 viajeros · en $3", "$1 · $2 مسافر · به $3", "$1 · $2 مسافرين · بـ $3"]]);
for (let i = 0; i < 4; i++) UNITS[i].push([/^about (.+) a day, (.+) per person$/g, ["environ $1 par jour, $2 par personne", "unos $1 al día, $2 por persona", "حدود $1 در روز، $2 برای هر نفر", "نحو $1 يوميًا، $2 للشخص"][i]], [/^about (.+) a day$/g, ["environ $1 par jour", "unos $1 al día", "حدود $1 در روز", "نحو $1 يوميًا"][i]]);
// the day summary in Settings → Days now uses the 24-hour clock (12:00–14:30)
I18P.push([/^to explore · lunch (\S+)–(\S+) · dinner (\S+) · 1 short break$/, ["à explorer · déjeuner $1–$2 · dîner $3 · 1 courte pause", "para explorar · comida $1–$2 · cena $3 · 1 pausa corta", "برای گشتن · ناهار $1 تا $2 · شام $3 · 1 استراحت کوتاه", "للاستكشاف · الغداء $1–$2 · العشاء $3 · استراحة قصيرة واحدة"]]);
I18P.push([/^to explore · lunch (\S+)–(\S+) · dinner (\S+) · 2 short breaks$/, ["à explorer · déjeuner $1–$2 · dîner $3 · 2 courtes pauses", "para explorar · comida $1–$2 · cena $3 · 2 pausas cortas", "برای گشتن · ناهار $1 تا $2 · شام $3 · 2 استراحت کوتاه", "للاستكشاف · الغداء $1–$2 · العشاء $3 · استراحتان قصيرتان"]]);
I18P.push([/^to explore · lunch (\S+)–(\S+) · dinner (\S+) · (\d+) short breaks$/, ["à explorer · déjeuner $1–$2 · dîner $3 · $4 courtes pauses", "para explorar · comida $1–$2 · cena $3 · $4 pausas cortas", "برای گشتن · ناهار $1 تا $2 · شام $3 · $4 استراحت کوتاه", "للاستكشاف · الغداء $1–$2 · العشاء $3 · $4 استراحات قصيرة"]]);
I18P.push([/^to explore · lunch (\S+)–(\S+) · dinner (\S+)$/, ["à explorer · déjeuner $1–$2 · dîner $3", "para explorar · comida $1–$2 · cena $3", "برای گشتن · ناهار $1 تا $2 · شام $3", "للاستكشاف · الغداء $1–$2 · العشاء $3"]]);
// day hero second line (what else the day holds)
I18P.push([/^Also (.+) and 1 more$/, ["Aussi $1 et 1 autre", "También $1 y 1 más", "همچنین $1 و 1 جای دیگر", "أيضًا $1 ومكان آخر"]]);
I18P.push([/^Also (.+) and 2 more$/, ["Aussi $1 et 2 autres", "También $1 y 2 más", "همچنین $1 و 2 جای دیگر", "أيضًا $1 ومكانان آخران"]]);
I18P.push([/^Also (.+) and (\d+) more$/, ["Aussi $1 et $2 autres", "También $1 y $2 más", "همچنین $1 و $2 جای دیگر", "أيضًا $1 و$2 أماكن أخرى"]]);
I18P.push([/^Also (.+)$/, ["Aussi $1", "También $1", "همچنین $1", "أيضًا $1"]]);
Object.assign(I18N, { "1 stop": ["1 arrêt", "1 parada", "1 توقف", "محطة واحدة"] });
// "About 1h 30m" (hours and minutes) and Settings' "2 h"
UNITS[0].unshift([/\bAbout (\d+)h (\d+)m\b/g, "Environ $1 h $2"]);
UNITS[1].unshift([/\bAbout (\d+)h (\d+)m\b/g, "Unos $1 h $2 min"]);
UNITS[2].unshift([/\bAbout (\d+)h (\d+)m\b/g, "حدود $1 ساعت و $2 دقیقه"]); UNITS[2].push([/(\d+(?:\.\d)?) h\b/g, "$1 ساعت"]);
UNITS[3].unshift([/\bAbout (\d+)h (\d+)m\b/g, "نحو $1 س $2 د"]); UNITS[3].push([/(\d+(?:\.\d)?) h\b/g, "$1 س"]);
function t(s) { if (LI == null || !s) return s; const k = s.trim(); if (!k) return s; const row = I18N[k]; if (row) return s.replace(k, row[LI]);
  for (const [re, tr] of I18P) { const m = k.match(re); if (m) return s.replace(k, tr[LI].replace(/\$(\d)/g, (_, i) => t(m[i]))); }
  if (/\d/.test(k)) { let r = s; for (const [re, to] of UNITS[LI]) r = r.replace(re, to); return r; } return s; }
if (typeof LI === 'number' && LI < 2) t = (o => v => { const r = o(v); return typeof r === 'string' && r.includes('(') ? r.replace(/\b1 ([\p{L}]+)\((?:e?s)\)/gu, '1 $1').replace(/(\d+) ([\p{L}]+)\((e?s)\)/gu, '$1 $2$3') : r; })(t);
if (typeof LI === 'number' && LI >= 2) t = (o => v => { let r = o(v); if (typeof r !== 'string') return r;
  // number ranges read left to right (18–64), but not a year running into a day (2027–9)
  if (/\d\s?–\s?\d/.test(r) && !r.includes('\u2066')) r = r.replace(/(\d+(?:[:.]\d+)?)\s?–\s?(\d+(?:[:.]\d+)?)/g, (m, a, b) => /^\d{4}$/.test(a) && b.length <= 2 ? m : '\u2066' + a + '–' + b + '\u2069');
  r = r.replace(/([A-Za-z\u00C0-\u024F\)\.]) · (?=\d)/g, '$1 · \u200F');   // "Lisbon · 3 nights": keep the number with the right-to-left words
  r = r.replace(/(^|[^\u2066\d])(-?\d+°)/g, '$1\u2066$2\u2069');   // 17° stays 17°
  if (LI === 3) { const AR = { 'ليلة': ['ليلتان', 'ليالٍ', 'ليلة'], 'ليالٍ': ['ليلتان', 'ليالٍ', 'ليلة'], 'ليال': ['ليلتان', 'ليالٍ', 'ليلة'], 'غرفة': ['غرفتان', 'غرف', 'غرفة'], 'غرف': ['غرفتان', 'غرف', 'غرفة'], 'دقيقة': ['دقيقتان', 'دقائق', 'دقيقة'], 'دقائق': ['دقيقتان', 'دقائق', 'دقيقة'], 'أيام': ['يومان', 'أيام', 'يومًا'], 'يوم': ['يومان', 'أيام', 'يومًا'], 'يومًا': ['يومان', 'أيام', 'يومًا'], 'مدينة': ['مدينتان', 'مدن', 'مدينة'], 'مدن': ['مدينتان', 'مدن', 'مدينة'], 'ساعة': ['ساعتان', 'ساعات', 'ساعة'], 'ساعات': ['ساعتان', 'ساعات', 'ساعة'], 'مسافرين': ['مسافران', 'مسافرين', 'مسافرًا'], 'مسافر': ['مسافران', 'مسافرين', 'مسافرًا'], 'أشياء': ['شيئان', 'أشياء', 'شيئًا'] };
    r = r.replace(/(^|[^\d.,:])(\d+) (ليلة|ليالٍ|ليال|غرفة|غرف|دقيقة|دقائق|أيام|يومًا|يوم|مدينة|مدن|ساعة|ساعات|مسافرين|مسافر|أشياء)(?![\u0600-\u06FF])/g, (m, pre, n, w) => { const k = +n, f = AR[w]; return k === 2 ? pre + f[0] : k >= 3 && k <= 10 ? pre + n + ' ' + f[1] : k >= 11 ? pre + n + ' ' + f[2] : m; }); }
  r = r.replace(/(^|[^\u2066])~(\d+(?:[.,:]\d+)?)/g, '$1\u2066~$2\u2069');   // "~8" keeps its tilde in front of the number
  return r; })(t);
(() => {
  const sel = $('#langSel'); sel.innerHTML = Object.entries(AMOVA_LANGS).map(([k, v]) => `<option value="${k}" ${k === LANG ? 'selected' : ''}>${v}</option>`).join('');
  sel.onchange = () => { try { localStorage.setItem('amova_lang', sel.value); } catch (e) {} track('lang:' + sel.value); location.reload(); };
  if (LI == null) return;
  const SKIP = 'script,style,.maplibregl-ctrl-attrib,input,textarea,select#langSel,[data-notr]';
  const doText = n => { const p = n.parentElement; if (!p || p.closest(SKIP)) return; const v = n.nodeValue; if (v === n.__tr) return; const r = t(v); if (r !== v) { n.__tr = r; n.nodeValue = r; } };
  const doAttr = el => { for (const a of ['placeholder', 'aria-label', 'title']) { const v = el.getAttribute?.(a); if (v && v !== el['__tr' + a]) { const r = t(v); if (r !== v) { el['__tr' + a] = r; el.setAttribute(a, r); } } } };
  const walk = root => { if (root.nodeType === 3) return doText(root); if (root.nodeType !== 1 || root.closest?.('script,style')) return; doAttr(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) doText(n); root.querySelectorAll('[placeholder],[aria-label],[title]').forEach(doAttr); };
  walk(document.body); document.title = t(document.title);
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') doText(m.target); else if (m.type === 'attributes') doAttr(m.target); else m.addedNodes.forEach(walk); } })
    .observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] });
})();
// Settings tabs: a soft fade shows there are more tabs to scroll to, and the picked tab scrolls into view
(() => { const el = document.querySelector('.stabs'); if (!el) return;
  const upd = () => { const max = el.scrollWidth - el.clientWidth, sl = Math.abs(el.scrollLeft), rtl = getComputedStyle(el).direction === 'rtl', hidL = rtl ? max - sl : sl, hidR = rtl ? sl : max - sl;   // right-to-left rows scroll the other way
    el.classList.toggle('more-l', max > 4 && hidL > 4); el.classList.toggle('more-r', max > 4 && hidR > 4); };
  el.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd);
  el.addEventListener('click', e => { const b = e.target.closest('.stb'); if (b) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); setTimeout(upd, 350); });
  document.getElementById('gear')?.addEventListener('click', () => setTimeout(() => { el.querySelector('.stb.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); upd(); }, 60)); upd(); })();
// ================= accessibility =================
// Sheets behave as dialogs (focus moves in, Escape closes, focus returns); anything clickable that isn't a button can be reached and used with the keyboard.
(() => {
  const CLICK = '[data-i],[data-w],[data-star],[data-stam],[data-spi],[data-spare],[data-rm],[data-ride],[data-pko],[data-pk],[data-pid],[data-pick],[data-lm],[data-lastnight],[data-hub],[data-hretry],[data-hf],[data-h],[data-go],[data-gday],[data-food],[data-focus],[data-fill],[data-endm],[data-drop],[data-dd],[data-day],[data-crm],[data-conn],[data-cn],[data-city],[data-c],[data-base],[data-adds],[data-addp],[data-abopen],[data-abcancel],.hcard';
  const NATIVE = 'a,button,input,select,textarea,label,summary';
  const mark = root => root.querySelectorAll?.(CLICK).forEach(el => { if (el.matches(NATIVE) || el.closest('.maplibregl-marker') || el.hasAttribute('tabindex')) return; el.tabIndex = 0; el.dataset.kb = 1; if (!el.getAttribute('role') && !el.querySelector(NATIVE)) el.setAttribute('role', 'button'); });
  let back = null; const bg = on => ['#panel', '#map', '.steps', '#gear'].forEach(q => { const el = document.querySelector(q); if (el) el.inert = on; });
  const opened = sh => { bg(true); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); const h = sh.querySelector('h1,h2,h3'); if (h) sh.setAttribute('aria-label', h.textContent.trim()); back = document.activeElement;
    setTimeout(() => { if (!sh.classList.contains('on') || sh.contains(document.activeElement)) return; const f = sh.querySelector('[role=tab][aria-selected="true"]') || sh.querySelector('input:not([type=hidden]),button,[href],select,textarea,[tabindex="0"]'); (f || sh).focus?.({ preventScroll: true }); }, 60); };
  const closed = () => { if (document.querySelector('.sheet.on')) return; bg(false); if (back && document.contains(back) && !document.querySelector('.sheet.on')) back.focus?.({ preventScroll: true }); back = null; };
  new MutationObserver(ms => { for (const m of ms) {
    if (m.type === 'childList') m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.(CLICK) ? mark(n.parentNode || n) : mark(n)));
    else if (m.target.classList?.contains('sheet')) { const on = m.target.classList.contains('on'); if (on && m.oldValue?.split(' ').includes('on') !== true) opened(m.target); else if (!on && m.oldValue?.split(' ').includes('on')) closed(); }
    else if (m.target.classList?.contains('step')) m.target.setAttribute('aria-current', m.target.classList.contains('on') ? 'page' : 'false');
  } }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  document.querySelectorAll('.sheet.on').forEach(opened); mark(document.body); $$('.step').forEach(b => b.setAttribute('aria-current', b.classList.contains('on') ? 'page' : 'false'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { const sh = [...document.querySelectorAll('.sheet.on')].pop(); if (sh && sh.id !== 'welSheet') { e.preventDefault(); sh.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; } const dd = document.querySelector('.drop[style*="block"]'); if (dd) dd.style.display = 'none'; return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.kb && e.target === document.activeElement) { e.preventDefault(); e.target.click(); }
  });
})();
// Connecting an app (Claude, ChatGPT) to this account: amovatravel.com/?connect=<id> comes from connect.html; sign in here, then go back there to allow it
function connectGo() { try { const c = JSON.parse(localStorage.getItem('amova.connect') || 'null'); if (!c || Date.now() - c.at > 900000) { localStorage.removeItem('amova.connect'); return false; }
  if (!cloudSess()) return false; localStorage.removeItem('amova.connect'); location.href = 'connect.html?id=' + encodeURIComponent(c.id); return true; } catch (e) { return false; } }
function connectStart() { const id = new URLSearchParams(location.search).get('connect'); if (!/^[A-Za-z0-9_-]{10,30}$/.test(id || '')) return false;
  try { localStorage.setItem('amova.connect', JSON.stringify({ id, at: Date.now() })); history.replaceState(null, '', location.pathname); } catch (e) {}
  if (connectGo()) return true;
  $('#welIn').innerHTML = `<div class="wel"><img src="icon-192.png" alt="" class="welic"><h2>Sign in to connect</h2><p>Sign in to Amova, then you'll go back to allow the app you are connecting.</p>${signBtns()}</div>`; $('#welSheet').classList.add('on'); return true; }
const CONNECTING = !window.AMOVA_EMBED && connectStart();

// ===== Bento Pass (staging preview, tools/bentopass.py): boarding-pass hero, city carousel, ticket and stay pass =====
const BP_MODE = { walk: 'Walk', metro: 'Metro', bus: 'Bus', taxi: 'Taxi', uber: 'Uber', drive: 'Car' };
const bpCap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const bpPl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const BP_IATA = { porto: 'OPO', lisbon: 'LIS', lisboa: 'LIS', rome: 'ROM', roma: 'ROM', florence: 'FLR', firenze: 'FLR', naples: 'NAP', napoli: 'NAP', venice: 'VCE', venezia: 'VCE', milan: 'MIL', milano: 'MIL', bologna: 'BLQ', pisa: 'PSA', paris: 'PAR', nice: 'NCE', lyon: 'LYS', london: 'LON', edinburgh: 'EDI', dublin: 'DUB', barcelona: 'BCN', madrid: 'MAD', seville: 'SVQ', sevilla: 'SVQ', granada: 'GRX', valencia: 'VLC', malaga: 'AGP', amsterdam: 'AMS', brussels: 'BRU', berlin: 'BER', munich: 'MUC', vienna: 'VIE', prague: 'PRG', budapest: 'BUD', krakow: 'KRK', athens: 'ATH', istanbul: 'IST', zurich: 'ZRH', geneva: 'GVA', copenhagen: 'CPH', stockholm: 'STO', oslo: 'OSL', helsinki: 'HEL', reykjavik: 'REK', marrakech: 'RAK', cairo: 'CAI', dubai: 'DXB', 'new york': 'NYC', 'los angeles': 'LAX', 'san francisco': 'SFO', chicago: 'CHI', vancouver: 'YVR', toronto: 'YTO', montreal: 'YMQ', 'mexico city': 'MEX', tokyo: 'TYO', kyoto: 'UKY', seoul: 'SEL', bangkok: 'BKK', singapore: 'SIN', 'hong kong': 'HKG', sydney: 'SYD', tehran: 'THR', shiraz: 'SYZ', isfahan: 'IFN' };   // city codes travellers know from tickets
function bpCode(name) { const n = String(name || '').split(',')[0].trim(), l = n.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), k = l.toLowerCase().replace(/[^a-z ]/g, '').trim();
  if (BP_IATA[k]) return BP_IATA[k]; const a = l.replace(/[^A-Za-z]/g, ''); return a.length >= 3 ? a.slice(0, 3).toUpperCase() : n.slice(0, 3); }
const bpDay = ds => new Date(ds + 'T12:00:00Z').toLocaleDateString(LOC, { day: 'numeric', month: 'short', timeZone: 'UTC' });
function bpSteps() { const cs = cities(), stopsIn = c => S.places.filter(p => p.city === c.id && p.type !== 'base' && !p.auto).length, L = [];
  cs.forEach(c => { if (stopsIn(c) < 3) L.push({ t: `Pick places in ${c.name}`, go: 'explore', c: c.id }); });
  cs.forEach(c => { if (!hotelOf(c.id)) L.push({ t: `Choose your ${c.name} hotel`, go: 'stay', c: c.id }); });
  if (!S.plans) L.push({ t: 'Make your day plans', go: 'plan' });
  if (!(S.inbound?.hub || S.inbound?.mode === 'car')) L.push({ t: 'Add how you arrive', go: 'where' });
  const ok = [cs.every(c => stopsIn(c) >= 3), cs.every(c => hotelOf(c.id)), !!S.plans, !!S.inbound?.hub || S.inbound?.mode === 'car'].filter(Boolean).length;
  return { L, ok, n: 4 }; }
function bpFields() { const F = [], st = S.settings, ds = tripDates();
  const add = (k, v, ok) => { if (v) F.push(`<div class="bp-f"><span>${k}</span><b${ok ? ' class="ok"' : ''}>${esc(v)}</b></div>`); };
  try { if (ds.length) { const nn = cities().reduce((a, c) => a + nightsOf(c), 0), last = nn ? isoDay(new Date(Date.parse(ds[0] + 'T00:00:00Z') + nn * 864e5)) : ds[ds.length - 1]; add('Dates', last !== ds[0] ? `${bpDay(ds[0])} – ${bpDay(last)}` : bpDay(ds[0])); } } catch (e) {}
  try { const P = famParty(), H = humans(P), pets = P.filter(isPet).length; let t = '';
    if (H.length) { const k = H.filter(m => KIDA.includes(m.age)).length, a = H.length - k; t = [a ? bpPl(a, 'adult') : '', k ? bpPl(k, 'kid') : ''].filter(Boolean).join(', '); }
    else t = bpPl(+st.guests || 1, 'traveller');
    if (pets) t += (t ? ', ' : '') + bpPl(pets, 'pet'); add('Travellers', t); } catch (e) {}
  try { add('Pace', st.pace ? bpCap(st.pace) : ''); } catch (e) {}
  try { let I = [...new Set(famParty().flatMap(m => m.int || []))].map(k => FINT.find(f => f[0] === k)?.[2]).filter(Boolean);
    if (!I.length) I = (st.foods || []).map(f => bpCap(String(f).replace(/_/g, ' ')));
    add('Interests', I.length ? I.slice(0, 2).join(', ') + (I.length > 2 ? ` +${I.length - 2}` : '') : ''); } catch (e) {}
  try { const M = modes().map(m => BP_MODE[m] || bpCap(m)); add('Getting around', M.length ? M.slice(0, 2).join(', ') + (M.length > 2 ? ` +${M.length - 2}` : '') : ''); } catch (e) {}
  try { const sty = st.style && typeof BSTYLE !== 'undefined' && BSTYLE[st.style] ? BSTYLE[st.style].n : '', stars = PREF?.hotel?.stars ? PREF.hotel.stars + '★ and up' : ''; add('Hotels', [sty, stars].filter(Boolean).join(' · ')); } catch (e) {}
  try { if (+st.budget) add('Budget', money(+st.budget, myCurrency())); } catch (e) {}
  try { const s = bpSteps(); add('Ready', `${s.ok} of ${s.n}`, s.ok === s.n); } catch (e) {}
  return F.join(''); }
const BP_SKY = [['#E2F3F1', '#9FDCD5', '#1B9C94', '#F7B5A3', '#EE6A50'], ['#FDE7DF', '#F7B5A3', '#EE6A50', '#9FDCD5', '#1B9C94'], ['#F4EDE1', '#9FDCD5', '#0F7A74', '#F7B5A3', '#1B9C94']];
function bpSky(i) { const c = BP_SKY[i % BP_SKY.length];
  return `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><rect width="300" height="200" fill="${c[0]}"/><circle cx="226" cy="48" r="22" fill="#F7B5A3"/><rect x="34" y="84" width="34" height="76" fill="${c[1]}"/><rect x="74" y="62" width="28" height="98" fill="${c[2]}"/><rect x="108" y="94" width="40" height="66" fill="${c[3]}"/><rect x="154" y="74" width="28" height="86" fill="${c[4]}" opacity=".85"/><rect x="188" y="100" width="36" height="60" fill="${c[1]}"/><path d="M0 150 Q150 132 300 150 L300 200 L0 200 Z" fill="#1B9C94"/></svg>`; }
function bpCities() { const cs = cities(); if (!cs.length) return '';
  const stopsIn = c => S.places.filter(p => p.city === c.id && p.type !== 'base' && !p.auto).length, ds = tripDates(); let d0 = 0;
  const cards = cs.map((c, i) => { const n = nightsOf(c), a = ds[d0], b = a ? isoDay(new Date(Date.parse(a + 'T00:00:00Z') + n * 864e5)) : ''; d0 += n;
    const st = !hotelOf(c.id) ? ['Needs a hotel', 'todo'] : stopsIn(c) < 3 ? ['Add places', 'todo'] : ['Ready', ''];
    const u = (typeof COV !== 'undefined' && COV[String(c.name).toLowerCase()]) || '';
    return `<button class="bp-card${cs.length === 1 ? ' solo' : ''}" data-bpcity="${esc(c.id)}" aria-label="${esc(c.name)}, ${bpPl(n, 'night')}: ${st[0]}">${bpSky(i)}${u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="bp-sh"></span><span class="bp-st ${st[1]}">${st[0]}</span><span class="bp-nm"><b>${esc(c.name)}</b><span>${bpPl(n, 'night')}${a ? ' · ' + bpDay(a) + (b && b !== a ? ' – ' + bpDay(b) : '') : ''}</span></span></button>`; }).join('');
  const many = cs.length > 1;
  return `<section class="bp-cities" aria-label="Your cities"><div class="bp-chd"><b>Your cities</b>${many ? '<span class="bp-arrs"><button class="bp-arr" data-bparr="-1" aria-label="Previous city" disabled>‹</button><button class="bp-arr" data-bparr="1" aria-label="Next city">›</button></span>' : ''}</div>
    <div class="bp-track">${cards}</div>${many ? `<div class="bp-dots" aria-hidden="true">${cs.map((c, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</section>`; }
function bpGlance() { try { const cs = cities(); if (!cs.length) { document.getElementById('v-where')?.classList.remove('bp-fold'); return ''; }
  const ds = tripDates(), today = new Date().toLocaleDateString('en-CA'), d0 = ds[0], days = d0 ? dayDiff(today, d0) : null, k = ds.indexOf(today);
  const when = k >= 0 ? `Day ${k + 1} of ${ds.length}` : days > 1 ? `In ${days} days` : days === 1 ? 'Tomorrow' : days === 0 ? 'Today' : d0 ? 'Trip finished' : '';
  const A = cs[0], Z = cs[cs.length - 1], code = c => `<b>${esc(bpCode(c.name))}</b><span>${esc(c.name)} · ${bpPl(nightsOf(c), 'night')}</span>`;
  const route = cs.length > 1 ? `<div class="bp-code">${code(A)}</div><div class="bp-mid"><svg viewBox="0 0 90 22" aria-hidden="true" focusable="false"><path d="M2 11 H76" stroke="#fff" stroke-width="2" stroke-dasharray="3 5"/><path d="M74 4 L88 11 L74 18 Z" fill="#fff"/></svg>${cs.length > 2 ? `<span>via ${bpPl(cs.length - 2, 'city')}</span>`.replace('citys', 'cities') : ''}</div><div class="bp-code r">${code(Z)}</div>` : `<div class="bp-code">${code(A)}</div><div class="bp-mid"></div>`;
  const s = bpSteps(), nx = s.L[0];
  const stub = nx ? `<div><span>${s.L.length === 1 ? 'Last step' : 'Next step'}</span><b>${esc(nx.t)}</b></div><button class="bp-btn" data-bpgo="${nx.go}" data-bpc="${esc(nx.c || '')}">${s.L.length === 1 ? 'Finish' : 'Go'}</button>`
    : `<div><span>All set</span><b>Everything is ready</b></div><button class="bp-btn" data-bpgo="${todayIdx() >= 0 ? 'go' : 'plan'}" data-bpc="">${todayIdx() >= 0 ? 'Go' : 'Days'}</button>`;
  setTimeout(bpWire, 0); if (window.BP_R2) document.getElementById('v-where')?.classList.add('bp-fold');
  return `<div class="bp-pass" role="group" aria-label="Your trip pass"><div class="bp-band"><div class="bp-bhd"><span>Your trip pass</span><span>${esc(when)}</span></div><div class="bp-route">${route}</div></div>
    <div class="bp-grid">${bpFields()}</div><div class="bp-perf" aria-hidden="true"><i></i></div><div class="bp-stub">${stub}</div></div>${bpCities()}${window.BP_R2 ? bpEditTiles() : ''}`;
  } catch (e) { return tripGlance(); } }
function bpDots(tr) { const sec = tr.closest('.bp-cities'); if (!sec) return; const cards = [...tr.children], w = cards[0]?.offsetWidth || 1;
  const i = Math.max(0, Math.min(cards.length - 1, Math.round(tr.scrollLeft / (w + 12))));
  sec.querySelectorAll('.bp-dots i').forEach((d, j) => d.classList.toggle('on', j === i));
  const [p, n] = sec.querySelectorAll('.bp-arr'); if (p) p.disabled = tr.scrollLeft < 4; if (n) n.disabled = tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 4; }
function bpWire() { const tr = document.querySelector('#glance .bp-track'); if (!tr) return; bpDots(tr);
  if (typeof coverFor !== 'function' || (typeof TEST !== 'undefined' && TEST)) return;
  tr.querySelectorAll('[data-bpcity]').forEach(async b => { if (b.querySelector('img')) return; const c = cities().find(x => x.id === b.dataset.bpcity); if (!c) return;
    try { const u = await coverFor(c.name); if (u && b.isConnected && !b.querySelector('img')) { const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.onerror = () => im.remove(); im.src = u; b.querySelector('svg')?.after(im); } } catch (e) {} }); }
document.addEventListener('scroll', e => { if (e.target?.classList?.contains('bp-track')) bpDots(e.target); }, true);
document.addEventListener('click', e => {
  const g = e.target.closest('[data-bpgo]'); if (g) { if (g.dataset.bpc) S.cur = g.dataset.bpc; if (g.dataset.bpgo === 'where') { document.getElementById('v-where')?.classList.add('bp-open'); $('#arriveBox')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; } go(g.dataset.bpgo); return; }
  const a = e.target.closest('[data-bparr]'); if (a) { const tr = a.closest('.bp-cities')?.querySelector('.bp-track'); if (tr) tr.scrollBy({ left: (+a.dataset.bparr) * ((tr.firstElementChild?.offsetWidth || tr.clientWidth) + 12), behavior: 'smooth' }); return; }
  const c = e.target.closest('[data-bpcity]'); if (c) { S.cur = c.dataset.bpcity; go(hotelOf(c.dataset.bpcity) ? 'explore' : 'stay'); }
});
function bpPlan() { try { const el = $('#planOut'); if (!el) return; const t = el.querySelector('.tl .ti[data-focus]:not(.done)'); if (!t) return; const bx = t.querySelector('.bx'), p = pById(t.dataset.focus); if (!bx || !p) return;
  const tm = t.querySelector('.tm')?.textContent || '', now = todayIdx() === planDay; t.classList.add('bp-now'); bx.dataset.bpwhen = `${typeof window.t === 'function' ? window.t(now ? 'NOW' : 'NEXT UP') : now ? 'NOW' : 'NEXT UP'}${tm ? ' · ' + tm : ''}`;
  const ch = [p.duration ? 'About ' + fmtDur(p.duration) : '', hoursChecked(p) ? 'Hours checked' : '', p.fixed ? 'Timed ticket ' + p.fixed : '', bookInfo(p) ? 'Book ahead' : ''].filter(Boolean);
  bx.insertAdjacentHTML('beforeend', `<div class="bp-perf" aria-hidden="true"><i></i></div>${ch.length ? `<div class="bp-tchips">${ch.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}`); } catch (e) {} }
function bpStay() { try { const L = $('#stayList'), c = cur(); if (!L || !c) return; const card = L.querySelector('.hcard.sel:not(.abase)') || L.querySelector('.hcard[data-h]'); if (!card) return;
  const i = +card.dataset.h, x = i >= 0 ? HB()?.list?.[i] : basesC().filter(b => !b.temp)[0], sel = card.classList.contains('sel'), n = nightsOf(c), hb = card.querySelector('.hb'); if (!hb) return;
  const P = humans(famParty()), kids = P.some(m => KIDA.includes(m.age)), ppl = typeof pplCount === 'function' ? pplCount() : Math.max(1, P.length || +S.settings.guests || 1), rooms = Math.ceil(ppl / 2);
  card.classList.add('bp-spass'); card.insertAdjacentHTML('afterbegin', `<div class="bp-sband"><span>${sel ? 'Your stay pass' : 'Best match'}</span><span>${esc(c.name)} · ${bpPl(n, 'night')}</span></div>`);
  const stub = `<div class="bp-perf" aria-hidden="true"><i></i></div><div class="bp-sstub"><span>${typeof LI === 'number' && LI === 3 && n === 2 ? '<b>ليلتان</b>' : `<b>${n}</b> ${n === 1 ? 'night' : 'nights'}`}</span><span>${kids ? '<b>Family</b> room' : (typeof LI === 'number' && LI === 3 && rooms === 2 ? '<b>غرفتان</b>' : `<b>${rooms}</b> ${rooms === 1 ? 'room' : 'rooms'}`)}</span>${x?.rate?.refundable ? '<span class="ok">✓ Free cancellation</span>' : ''}</div>`;
  const btns = hb.querySelector('.hbtns'); if (btns) btns.insertAdjacentHTML('beforebegin', stub); else hb.insertAdjacentHTML('beforeend', stub);
  const T = [], nH = L.querySelectorAll('.hcard[data-h]').length; if (nH > 1) T.push(`<div class="bp-tile"><span>Best of</span><b>${nH}</b><span>stays here</span></div>`); if (x && (x.walk != null || x.lat != null)) T.push(`<div class="bp-tile"><span>To your picks</span><b>${Math.max(1, Math.round((x.lat != null && typeof walkToPicks === 'function' ? walkToPicks(x) : x.walk || 1)))} min</b><span>on foot</span></div>`);
  if (x?.rating) T.push(`<div class="bp-tile"><span>Guest rating</span><b>★ ${(+x.rating).toFixed(1)}</b><span>${x.reviewsN ? (+x.reviewsN).toLocaleString() + ' reviews' : 'reviews'}</span></div>`);
  const bs = typeof budState === 'function' ? budState() : null; if (bs && !bs.b) T.push(`<div class="bp-tile"><span>Trip budget</span><b>Not set</b><span>Set one above</span></div>`); if (bs && bs.b) { const pct = Math.min(100, Math.round(bs.T.total / bs.b * 100)); T.push(`<div class="bp-tile wide"><span>Trip budget · ${money(bs.b, myCurrency())}</span><div class="bp-meter${bs.over ? ' over' : ''}"><i style="width:${pct}%"></i></div><span>${bs.over ? 'Over by ' + money(-bs.left, myCurrency()) : money(bs.left, myCurrency()) + ' left for tours and meals'}</span></div>`); }
  if (T.length) card.insertAdjacentHTML('afterend', `<div class="bp-tiles">${T.join('')}</div>`); } catch (e) {} }
// welcome pass on the first screen when there is no trip yet, with a sample trip to see the full design
function bpWelcome() { try { if (cities().length) return '';
  return `<div class="bp-pass bp-welcome" role="group" aria-label="Your trip pass"><div class="bp-band"><div class="bp-bhd"><span>Your trip pass</span><span>New trip</span></div>
    <div class="bp-route"><div class="bp-code"><b>YOU</b><span>Leaving from home</span></div><div class="bp-mid"><svg viewBox="0 0 90 22" aria-hidden="true" focusable="false"><path d="M2 11 H76" stroke="#fff" stroke-width="2" stroke-dasharray="3 5"/><path d="M74 4 L88 11 L74 18 Z" fill="#fff"/></svg></div><div class="bp-code r"><b class="bp-q">???</b><span>Where to?</span></div></div></div>
    <div class="bp-wtiles"><div class="bp-wt"><span>Step 1</span><b>Who's coming</b></div><div class="bp-wt"><span>Step 2</span><b>Your cities</b></div><div class="bp-wt"><span>Step 3</span><b>Places and hotels</b></div><div class="bp-wt"><span>Step 4</span><b>Day by day plan</b></div></div>
    <div class="bp-perf" aria-hidden="true"><i></i></div>
    <div class="bp-wbtns"><button class="bp-ghost" data-bpsample="1">See a sample trip</button><button class="bp-btn" data-bpgo="where" data-bpc="">Start planning</button></div></div>`; } catch (e) { return ''; } }
function bpSample() { S = freshTrip(); S.settings.startDate = plus(14); S.step = 'where';
  S.cities = [{ id: 'cLis', name: 'Lisbon', sub: 'Lisbon, Portugal', lat: 38.7223, lng: -9.1393, extent: [-9.23, 38.79, -9.09, 38.69], nights: 3 },
    { id: 'cPor', name: 'Porto', sub: 'Porto, Portugal', lat: 41.1579, lng: -8.6291, extent: [-8.69, 41.18, -8.55, 41.13], nights: 2 }]; S.cur = 'cLis'; S.sample = 'cLis|cPor';
  [['cLis', 'Hotel Lisboa Plaza', 38.7206, -9.1446, 'base', 0, '', '🏠'], ['cLis', 'Belém Tower', 38.6916, -9.2160, 'stop', 60, 'must', '🏰', '10:00', '18:30'], ['cLis', 'Jerónimos Monastery', 38.6979, -9.2068, 'stop', 90, 'must', '⛪', '09:30', '18:00'], ['cLis', 'São Jorge Castle', 38.7139, -9.1335, 'stop', 90, 'must', '🏰', '09:00', '21:00'],
   ['cPor', 'Livraria Lello', 41.1469, -8.6149, 'stop', 45, 'must', '📚', '09:30', '19:00'], ['cPor', 'Clérigos Tower', 41.1457, -8.6141, 'stop', 60, 'must', '🗼', '09:00', '19:00'], ['cPor', 'Ribeira', 41.1408, -8.6133, 'stop', 90, 'must', '🌉']]
    .forEach(a => addPlace({ city: a[0], name: a[1], lat: a[2], lng: a[3], type: a[4], duration: a[5] || 60, priority: a[6] || 'must', emoji: a[7], open: a[8], close: a[9] }));
  saveNow(); location.reload(); }
document.addEventListener('click', e => { if (e.target.closest('[data-bpsample]')) bpSample(); });

window.BP_R2 = true;
(function () { const q = document.getElementById('q'); if (q && /^Search a place, paste a link/.test(q.placeholder)) q.placeholder = 'Search, paste a link or ask'; })();
(function () { if (typeof setDash !== 'function') return; const o = setDash, keep = {};
  setDash = function (d) { o(d); try { if (!(mapOK && map.getLayer('route-line'))) return; const go = d ?? S.step === 'go';
    if (go) { if (!keep.c) keep.c = map.getPaintProperty('route-line', 'line-color'); map.setPaintProperty('route-line', 'line-color', '#1B9C94'); }
    else if (keep.c) { map.setPaintProperty('route-line', 'line-color', keep.c); keep.c = null; } } catch (e) {} }; })();
// round 2: the step a screen shows, for the stylesheet; the folded trip details on Where
document.documentElement.dataset.bpstep = (typeof S !== 'undefined' && S.step) || 'who';
function bpEditTiles() { const cs = cities(), n = cs.reduce((a, c) => a + nightsOf(c), 0);
  return `<div class="bp-edit"><button class="bp-etile" data-bpedit="1"><span>Trip details</span><b>Edit cities and dates</b></button><button class="bp-etile" data-bpgo="who" data-bpc=""><span>Who's coming</span><b>Travellers</b></button>
    <button class="bp-etile wide" data-bpedit="1"><span>${bpPl(cs.length, 'city')} · ${bpPl(n, 'night')}</span><b>Pace, getting around, arrival</b></button></div>`.replace(/citys/g, 'cities'); }
document.addEventListener('click', e => { const t = e.target.closest('[data-bpedit]'); if (!t) return; const v = document.getElementById('v-where'); v.classList.toggle('bp-open'); if (v.classList.contains('bp-open')) setTimeout(() => v.querySelector('h1')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); });
// round 3: a teal header strip on the checklist; three tiles under the stay pass
if (typeof renderCheck === 'function') { const _rc = renderCheck; renderCheck = function () { _rc.apply(this, arguments); try { const el = $('#checkIn'); if (!el || el.querySelector('.bp-chead')) return; const cs = cities(), L = checkItems(), D = S.checked || {}, done = L.filter(x => D[x.k]).length;
  el.querySelector('h2')?.insertAdjacentHTML('afterend', `<div class="bp-chead"><b>${cs.length ? esc(bpCode(cs[0].name)) + (cs.length > 1 ? ' → ' + esc(bpCode(cs[cs.length - 1].name)) : '') : ''}</b><span>${done} of ${L.length} done</span></div>`); } catch (e) {} }; }

// ===== Audio Guide (tools/audioguide.py): checked guides first, a headphones button on Explore cards, a city strip, a switch per place, a Plan summary =====
const AG_IDX = [{"k":["bargello","museo nazionale del bargello","palazzo del bargello","palazzo del podesta"],"w":1660981,"c":"florence","i":"bargello","n":"Bargello"},{"k":["basilica di san lorenzo","basilica of san lorenzo","san lorenzo"],"w":856970,"c":"florence","i":"basilica-of-san-lorenzo","n":"Basilica of San Lorenzo"},{"k":["boboli gardens","giardino di boboli"],"w":415461,"c":"florence","i":"boboli-gardens","n":"Boboli Gardens"},{"k":["brancacci chapel","cappella brancacci"],"w":"","c":"florence","i":"brancacci-chapel","n":"Brancacci Chapel"},{"k":["casa buonarroti","michelangelo s house"],"w":22464187,"c":"florence","i":"casa-buonarroti","n":"Casa Buonarroti"},{"k":["david","david di michelangelo","david michelangelo","michelangelo s david"],"w":"","c":"florence","i":"david","n":"David"},{"k":["cattedrale di santa maria del fiore","duomo","duomo di firenze","florence cathedral","santa maria del fiore"],"w":220884,"c":"florence","i":"florence-cathedral","n":"Florence Cathedral"},{"k":["accademia gallery","galleria dell accademia","galleria dell accademia di firenze"],"w":1334703,"c":"florence","i":"galleria-dellaccademia","n":"Galleria dell'Accademia"},{"k":["campanile di giotto","giotto s bell tower","giotto s campanile"],"w":3407578,"c":"florence","i":"giottos-campanile","n":"Giotto's Campanile"},{"k":["loggia dei lanzi","loggia dell orcagna","loggia della signoria"],"w":"","c":"florence","i":"loggia-dei-lanzi","n":"Loggia dei Lanzi"},{"k":["cappelle medicee","chapel of the princes","medici chapels","new sacristy"],"w":2570292,"c":"florence","i":"medici-chapels","n":"Medici Chapels"},{"k":["galileo museum","museo di storia della scienza","museo galileo"],"w":4184819,"c":"florence","i":"museo-galileo","n":"Museo Galileo"},{"k":["medici riccardi palace","palazzo medici","palazzo medici riccardi"],"w":2722587,"c":"florence","i":"palazzo-medici-riccardi","n":"Palazzo Medici Riccardi"},{"k":["palazzo pitti","pitti palace"],"w":1080994,"c":"florence","i":"palazzo-pitti","n":"Palazzo Pitti"},{"k":["old palace","palazzo dei priori","palazzo della signoria","palazzo vecchio"],"w":1079708,"c":"florence","i":"palazzo-vecchio","n":"Palazzo Vecchio"},{"k":["piazza della signoria","signoria square"],"w":2595888,"c":"florence","i":"piazza-della-signoria","n":"Piazza della Signoria"},{"k":["michelangelo square","piazzale michelangelo"],"w":17017602,"c":"florence","i":"piazzale-michelangelo","n":"Piazzale Michelangelo"},{"k":["old bridge","ponte vecchio"],"w":25130,"c":"florence","i":"ponte-vecchio","n":"Ponte Vecchio"},{"k":["convent of san marco","museo nazionale di san marco","san marco"],"w":8419191,"c":"florence","i":"san-marco","n":"San Marco"},{"k":["basilica di san miniato al monte","san miniato al monte"],"w":856786,"c":"florence","i":"san-miniato-al-monte","n":"San Miniato al Monte"},{"k":["basilica di santa croce","basilica of the holy cross","santa croce"],"w":704079,"c":"florence","i":"santa-croce","n":"Santa Croce"},{"k":["basilica di santa maria novella","santa maria novella"],"w":217036,"c":"florence","i":"santa-maria-novella","n":"Santa Maria Novella"},{"k":["basilica della santissima annunziata","basilica of the most holy annunciation","santissima annunziata"],"w":691682,"c":"florence","i":"santissima-annunziata","n":"Santissima Annunziata"},{"k":["foundling hospital","hospital of the innocents","ospedale degli innocenti","spedale degli innocenti"],"w":"","c":"florence","i":"spedale-degli-innocenti","n":"Spedale degli Innocenti"},{"k":["galleria degli uffizi","uffizi","uffizi gallery"],"w":45854,"c":"florence","i":"uffizi","n":"Uffizi"},{"k":["cappella sansevero","pietatella","sansevero chapel","santa maria della pieta"],"w":7013249,"c":"naples","i":"cappella-sansevero","n":"Cappella Sansevero"},{"k":["castel dell ovo","egg castle"],"w":6841911,"c":"naples","i":"castel-dell-ovo","n":"Castel dell'Ovo"},{"k":["castel nuovo","maschio angioino","new castle"],"w":"","c":"naples","i":"castel-nuovo","n":"Castel Nuovo"},{"k":["castel sant elmo","sant elmo castle"],"w":"","c":"naples","i":"castel-sant-elmo","n":"Castel Sant'Elmo"},{"k":["catacombe di san gennaro","catacombs of naples","catacombs of san gennaro"],"w":"","c":"naples","i":"catacombs-of-san-gennaro","n":"Catacombs of San Gennaro"},{"k":["certosa di san martino","charterhouse of saint martin","museo di san martino","san martino"],"w":"","c":"naples","i":"certosa-di-san-martino","n":"Certosa di San Martino"},{"k":["atlante farnese","farnese atlas"],"w":"","c":"naples","i":"farnese-atlas","n":"Farnese Atlas"},{"k":["ercole farnese","farnese hercules","hercules farnese"],"w":"","c":"naples","i":"farnese-hercules","n":"Farnese Hercules"},{"k":["galleria umberto i","galleria umberto primo","umberto i gallery"],"w":"","c":"naples","i":"galleria-umberto-i","n":"Galleria Umberto I"},{"k":["chiesa del gesu nuovo","church of the new jesus","gesu nuovo"],"w":7001308,"c":"naples","i":"gesu-nuovo","n":"Gesù Nuovo"},{"k":["chiesa dei girolamini","church of the girolamini","girolamini","san filippo neri"],"w":7019035,"c":"naples","i":"girolamini","n":"Girolamini"},{"k":["centro storico di napoli","historic centre of naples"],"w":34200493,"c":"naples","i":"historic-centre-of-naples","n":"Historic Centre of Naples"},{"k":["museo di capodimonte","national museum of capodimonte","palace of capodimonte"],"w":3131325,"c":"naples","i":"museo-di-capodimonte","n":"Museo di Capodimonte"},{"k":["cattedrale di santa maria assunta","duomo di napoli","naples cathedral"],"w":6840172,"c":"naples","i":"naples-cathedral","n":"Naples Cathedral"},{"k":["beneath naples","naples underground","napoli sotterranea","underground naples"],"w":"","c":"naples","i":"napoli-sotterranea","n":"Napoli Sotterranea"},{"k":["mann","museo archeologico nazionale di napoli","national archaeological museum"],"w":1408754,"c":"naples","i":"national-archaeological-museum","n":"National Archaeological Museum"},{"k":["foro carolino","largo del mercatello","piazza dante"],"w":"","c":"naples","i":"piazza-dante","n":"Piazza Dante"},{"k":["piazza del plebiscito","plebiscite square"],"w":"","c":"naples","i":"piazza-del-plebiscito","n":"Piazza del Plebiscito"},{"k":["pio monte della misericordia","pious mount of mercy"],"w":20438929,"c":"naples","i":"pio-monte-della-misericordia","n":"Pio Monte della Misericordia"},{"k":["palazzo reale","palazzo reale di napoli","royal palace of naples"],"w":7002146,"c":"naples","i":"royal-palace-of-naples","n":"Royal Palace of Naples"},{"k":["church of san domenico maggiore","san domenico maggiore"],"w":7005754,"c":"naples","i":"san-domenico-maggiore","n":"San Domenico Maggiore"},{"k":["basilica of santa chiara","monastero di santa chiara","santa chiara","santa chiara naples"],"w":"","c":"naples","i":"santa-chiara","n":"Santa Chiara"},{"k":["spaccanapoli","spaccanapoli street","via benedetto croce","via san biagio dei librai"],"w":"","c":"naples","i":"spaccanapoli","n":"Spaccanapoli"},{"k":["real teatro di san carlo","san carlo theatre","teatro di san carlo"],"w":672391,"c":"naples","i":"teatro-di-san-carlo","n":"Teatro di San Carlo"},{"k":["altar of augustan peace","ara pacis","ara pacis augustae","museo dell ara pacis"],"w":"","c":"rome","i":"ara-pacis","n":"Ara Pacis"},{"k":["arch of constantine","arco di costantino","arcus constantini"],"w":553500,"c":"rome","i":"arch-of-constantine","n":"Arch of Constantine"},{"k":["arch of titus","arco di tito","arcus titi"],"w":"","c":"rome","i":"arch-of-titus","n":"Arch of Titus"},{"k":["archbasilica of saint john lateran","lateran basilica","san giovanni in laterano","st john lateran"],"w":211305,"c":"rome","i":"archbasilica-of-saint-john-lateran","n":"Archbasilica of Saint John Lateran"},{"k":["baths of caracalla","terme di caracalla","thermae antoninianae"],"w":432943,"c":"rome","i":"baths-of-caracalla","n":"Baths of Caracalla"},{"k":["campo de fiori","campo dei fiori"],"w":2423260,"c":"rome","i":"campo-de-fiori","n":"Campo de' Fiori"},{"k":["campidoglio","capitoline hill","capitolium","mons capitolinus","piazza del campidoglio"],"w":144901,"c":"rome","i":"capitoline-hill","n":"Capitoline Hill"},{"k":["capitoline museums","musei capitolini"],"w":2388402,"c":"rome","i":"capitoline-museums","n":"Capitoline Museums"},{"k":["castel sant angelo","mausoleo di adriano","mausoleum of hadrian"],"w":298009,"c":"rome","i":"castel-sant-angelo","n":"Castel Sant'Angelo"},{"k":["circo massimo","circus maximus"],"w":37328,"c":"rome","i":"circus-maximus","n":"Circus Maximus"},{"k":["amphitheatrum flavium","colosseo","colosseum","flavian amphitheatre"],"w":49603,"c":"rome","i":"colosseum","n":"Colosseum"},{"k":["domus aurea","golden house","nero s golden house"],"w":"","c":"rome","i":"domus-aurea","n":"Domus Aurea"},{"k":["borghese gallery","galleria borghese"],"w":736555,"c":"rome","i":"galleria-borghese","n":"Galleria Borghese"},{"k":["mausoleo di augusto","mausoleum of augustus","tomb of augustus"],"w":"","c":"rome","i":"mausoleum-of-augustus","n":"Mausoleum of Augustus"},{"k":["mons palatinus","palatine","palatine hill","palatino"],"w":159890,"c":"rome","i":"palatine-hill","n":"Palatine Hill"},{"k":["basilica of st mary and the martyrs","pantheon","santa maria ad martyres"],"w":340002,"c":"rome","i":"pantheon","n":"Pantheon"},{"k":["circus agonalis","piazza navona","stadium of domitian"],"w":634993,"c":"rome","i":"piazza-navona","n":"Piazza Navona"},{"k":["piramide cestia","piramide di caio cestio","pyramid of cestius"],"w":"","c":"rome","i":"pyramid-of-cestius","n":"Pyramid of Cestius"},{"k":["palazzo del quirinale","quirinal palace","quirinale"],"w":285434,"c":"rome","i":"quirinal-palace","n":"Quirinal Palace"},{"k":["foro romano","forum magnum","forum romanum","roman forum"],"w":92894,"c":"rome","i":"roman-forum","n":"Roman Forum"},{"k":["basilica of santa maria del popolo","santa maria del popolo"],"w":2867812,"c":"rome","i":"santa-maria-del-popolo","n":"Santa Maria del Popolo"},{"k":["basilica di santa maria maggiore","basilica of saint mary major","santa maria maggiore"],"w":639614,"c":"rome","i":"santa-maria-maggiore","n":"Santa Maria Maggiore"},{"k":["cappella sistina","sistine chapel"],"w":77698,"c":"rome","i":"sistine-chapel","n":"Sistine Chapel"},{"k":["scalinata di piazza di spagna","scalinata di trinita dei monti","spanish steps"],"w":361971,"c":"rome","i":"spanish-steps","n":"Spanish Steps"},{"k":["basilica di san pietro","saint peter s basilica","st peter s basilica"],"w":73188,"c":"rome","i":"st-peters-basilica","n":"St. Peter's Basilica"},{"k":["piazza san pietro","saint peter s square","st peter s square"],"w":894041,"c":"rome","i":"st-peters-square","n":"St. Peter's Square"},{"k":["colonna traiana","column of trajan","trajan s column"],"w":273249,"c":"rome","i":"trajans-column","n":"Trajan's Column"},{"k":["rione trastevere","trastevere"],"w":1156674,"c":"rome","i":"trastevere","n":"Trastevere"},{"k":["fontana di trevi","trevi fountain"],"w":335740,"c":"rome","i":"trevi-fountain","n":"Trevi Fountain"},{"k":["musei vaticani","vatican museums"],"w":229765,"c":"rome","i":"vatican-museums","n":"Vatican Museums"},{"k":["altar of the fatherland","altare della patria","monumento nazionale a vittorio emanuele ii","victor emmanuel ii monument","vittoriano"],"w":2285678,"c":"rome","i":"victor-emmanuel-ii-monument","n":"Victor Emmanuel II Monument"},{"k":["villa borghese","villa borghese gardens","villa borghese pinciana"],"w":846869,"c":"rome","i":"villa-borghese-gardens","n":"Villa Borghese gardens"}], AG_V = 'fab257a5', AG_CACHE = {};
const AG_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z"/></svg>';
const agNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^the /, '').replace(/,.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const agSlug = c => agNorm(c?.name || '').replace(/ /g, '-');
function agFind(x) { if (!x) return null; const w = String(x.wid || ''), n = agNorm(x.name), cs = agSlug(cities().find(c => c.id === x.city) || cur());   // by Wikipedia page, else by name within the same city
  return (w && AG_IDX.find(g => String(g.w) === w)) || (n && AG_IDX.find(g => g.c === cs && g.k.includes(n))) || null; }
async function agLoad(e) { if (!e) return null; if (!AG_CACHE[e.c]) AG_CACHE[e.c] = fetchT('audio-guides/' + e.c + '.json?v=' + AG_V, 12000).then(r => r.ok ? r.json() : null).catch(() => null); const all = await AG_CACHE[e.c]; if (!all) delete AG_CACHE[e.c]; return all?.[e.i] || null; }
const agCityGuides = c => AG_IDX.filter(g => g.c === agSlug(c));
const agPack = () => (S.settings.agPack ||= {});
// the words: a checked guide when there is one (English, grown-up version); otherwise the guide Amova already writes from Wikipedia
const _agText = guideText;
guideText = async function (p) {
  if (LANG === 'en' && !guideKids()) { const e = agFind(p); if (e) { const g = await agLoad(e); if (g) { const out = { text: g.script, by: 'amova', source: g.sources?.[0] || '', checked: true, look: g.look_for || [], chapters: g.chapters || [] }; if (GUIDE.id === p.id) GUIDE.ag = out; return out; } } }
  if (GUIDE.id === p.id) GUIDE.ag = null; return _agText(p); };
// hear a place's guide before it is in the trip
let AG_SIGHT = null;
function agPlaySight(s) { if (!s) return; const have = S.places.find(x => x.type !== 'base' && ((s.wid && x.wid === s.wid) || Core.hav(x, s) < 15)); if (have) { AG_SIGHT = null; return playGuide(have.id); }
  const tmp = { id: 'ag_' + s.wid, name: s.name, wid: s.wid, lat: s.lat, lng: s.lng, city: cur()?.id, type: 'sight', emoji: s.emoji };
  AG_SIGHT = s; S.places.push(tmp); try { playGuide(tmp.id); } finally { const k = S.places.indexOf(tmp); if (k >= 0) S.places.splice(k, 1); } }
function agSetGuide(p, on) { if (!p) return; p.guide = !!on; save(); }
// the player: says when a guide is a checked Amova guide, shows what to look for, and adds the place (with its guide) to the trip
const _agRender = renderGuide;
renderGuide = function () { _agRender(); const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show) return; const G = GUIDE, ag = G.ag;
  if (ag && !G.busy) { const sm = el.querySelector('.gmid small'); if (sm) sm.innerHTML = '<span class="agchk">Checked Amova guide</span> · <span>' + (G.voice === 'amova' ? 'Amova voice' : G.voice === 'device' ? 'Phone voice' : 'Audio guide') + '</span>';
    const tx = el.querySelector('.gtext'); if (tx) { const a = tx.querySelector('a'); if (a) a.textContent = 'Facts: Wikipedia'; if (ag.look?.length) tx.insertAdjacentHTML('beforeend', '<ul class="aglook">' + ag.look.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'); } }
  const p = pById(G.id), inTrip = !!p, on = inTrip && p.guide;
  if (String(G.id).startsWith('ag_') || inTrip) el.insertAdjacentHTML('beforeend', `<button class="agadd ${on ? 'on' : ''}" data-agadd="${esc(G.id)}">${on ? 'Audio guide in your trip ✓' : inTrip ? 'Add audio guide to my trip' : 'Add place and audio guide to my trip'}</button>`); };
document.addEventListener('click', e => { const b = e.target.closest('[data-agadd]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const id = b.dataset.agadd;
  let p = pById(id);
  if (!p && id.startsWith('ag_') && AG_SIGHT) { togglePick(AG_SIGHT); p = S.places.find(x => x.wid === AG_SIGHT.wid); if (p) { GUIDE.id = p.id; } }
  if (!p) return; agSetGuide(p, !p.guide); toast(p.guide ? 'Audio guide added for ' + p.name + ' ✓' : 'Audio guide removed for ' + p.name); renderGuide(); if (S.step === 'explore') renderExplore(); }, true);
// Explore: a headphones button on each card, a dot when Amova has a checked guide, and the city's Audio Guide strip
const _agExplore = renderExplore;
renderExplore = function () { _agExplore.apply(this, arguments); try { agDecorate(); } catch (e) { console.warn('audio guide', e); } };
function agDecorate() { const L = $('#exList'); if (!L) return; const c = cur();
  L.querySelectorAll('.card[data-w]').forEach(card => { if (card.querySelector('.agb')) return; const s = SG().find(x => String(x.wid) === card.dataset.w); if (!s) return; const has = LANG === 'en' && !!agFind(s), p = S.places.find(x => (s.wid && x.wid === s.wid)), on = !!p?.guide;
    card.insertAdjacentHTML('beforeend', `<button class="agb ${has ? 'has' : ''} ${on ? 'on' : ''}" data-agw="${esc(String(s.wid))}" title="Audio guide" aria-label="Play the audio guide for ${esc(s.name)}">${AG_SVG}</button>`); });
  if (!c || exCat !== 'all' || L.querySelector('.agpack')) return; const n = agCityGuides(c).length; if (!n || LANG !== 'en') return; const on = !!agPack()[c.id];
  L.insertAdjacentHTML('afterbegin', `<div class="agpack"><span class="agi">${AG_SVG}</span><span class="agm"><b>Audio Guide · ${esc(c.name)}</b><small>${n} checked guides, two to four minutes each. Tap the headphones on any place to listen.</small></span><button class="${on ? 'on' : ''}" data-agpack="${esc(c.id)}">${on ? 'In your trip ✓' : 'Add to my trip'}</button></div>`); }
$('#exList').addEventListener('click', e => { const b = e.target.closest('[data-agw]'); if (b) { e.stopPropagation(); const s = SG().find(x => String(x.wid) === b.dataset.agw); agPlaySight(s); return; }
  const k = e.target.closest('[data-agpack]'); if (k) { e.stopPropagation(); const id = k.dataset.agpack, on = !agPack()[id]; agPack()[id] = on;
    let n = 0; S.places.filter(p => p.city === id && p.type !== 'base' && !p.skip).forEach(p => { if (!on || agFind(p)) { p.guide = on; n++; } }); save();
    toast(on ? `Audio Guide added: ${n} place${n === 1 ? '' : 's'} in your trip ✓` : 'Audio Guide removed from this city'); renderExplore(); } }, true);
// new places in a city whose Audio Guide is in the trip get their guide too
const _agAdd = addPlace;
addPlace = function (p) { const r = _agAdd.apply(this, arguments); try { const q = S.places[S.places.length - 1]; if (q && q.name === p.name && agPack()[q.city] && agFind(q)) { q.guide = true; save(); } } catch (e) {} return r; };
// a place's card: the switch
const _agOpen = openPlace;
openPlace = function (id) { _agOpen.apply(this, arguments); const p = pById(id); if (!p || p.type === 'base') return; const b = $('#placeIn [data-guide]'); if (!b) return; const has = LANG === 'en' && !!agFind(p);
  b.insertAdjacentHTML('afterend', `<label class="agtog"><input type="checkbox" data-agp="${esc(p.id)}" ${p.guide ? 'checked' : ''}><span><b>Audio guide in my trip</b><small>${has ? 'Checked Amova guide, two to four minutes. Saved offline with your map.' : 'Amova writes this guide from Wikipedia facts. Saved offline with your map.'}</small></span></label>`); };
$('#placeIn').addEventListener('change', e => { const t = e.target.closest('[data-agp]'); if (!t) return; e.stopPropagation(); agSetGuide(pById(t.dataset.agp), t.checked); }, true);
// Plan: the trip's Audio Guide at a glance, and the headphones on stops with a guide in the trip stand out
const _agPlan = renderPlan;
renderPlan = async function () { const r = await _agPlan.apply(this, arguments); try { agPlanCard(); } catch (e) { console.warn('audio guide', e); } return r; };
function agPlanCard() { const out = $('#planOut'); if (!out || out.querySelector('.agplan')) return; const tl = out.querySelector('.tl'); if (!tl) return;
  const ps = S.places.filter(p => p.type !== 'base' && !p.skip), on = ps.filter(p => p.guide);
  out.querySelectorAll('.xs[data-guide]').forEach(b => b.classList.toggle('agon', !!pById(b.dataset.guide)?.guide));
  tl.insertAdjacentHTML('beforebegin', `<div class="agplan"><span class="agi">${AG_SVG}</span><span class="agm"><b>Audio Guide${on.length ? ` · ${on.length} of ${ps.length} stops` : ''}</b><small>${on.length ? 'Tap the headphones on a stop to listen. Save them to listen with no signal.' : 'Add guides in Explore, or tap the headphones on any stop to listen.'}</small></span>${on.length ? '<button data-agoff>Save offline</button>' : ''}</div>`); }
// the plan and the Explore cards are redrawn from several places (weather, opening hours, spots): keep the Audio Guide parts on whatever is drawn
{ let qP = 0, qE = 0; const oP = new MutationObserver(() => { if (qP) return; qP = requestAnimationFrame(() => { qP = 0; try { agPlanCard(); } catch (e) {} }); }), oE = new MutationObserver(() => { if (qE) return; qE = requestAnimationFrame(() => { qE = 0; try { agDecorate(); } catch (e) {} }); });
  const pO = $('#planOut'), eL = $('#exList'); if (pO) oP.observe(pO, { childList: true }); if (eL) oE.observe(eL, { childList: true }); }
document.addEventListener('click', async e => { const b = e.target.closest('[data-agoff]'); if (!b) return; e.preventDefault(); b.disabled = true; b.textContent = 'Saving…'; const n = await saveGuidesOffline().catch(() => 0); b.textContent = 'Saved ✓'; toast(n ? `Saved ${n} guide${n === 1 ? '' : 's'} for offline` : 'Your guides are saved for offline'); });

// the player: chapters you can pick, a moving progress bar, and the most natural voice the device has, read sentence by sentence with short pauses
const AGP = { key: '', ch: [], total: 1, i: 0, s: 0, tok: 0, pos: 0, cur: null, raf: 0, rate: .95, cps: 13.5, v: undefined };
function agVoice() { if (AGP.v !== undefined) return AGP.v; if (!('speechSynthesis' in window)) return AGP.v = null; const all = speechSynthesis.getVoices(); if (!all.length) return null;
  const vs = all.filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(LANG)); const bad = /compact|eloquence|espeak|fred|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo\b|reed|sandy|eddy/i;
  const score = v => { const n = v.name || ''; let k = 0; if (bad.test(n)) k -= 200; if (/natural|neural/i.test(n)) k += 120; if (/premium/i.test(n)) k += 100; if (/enhanced/i.test(n)) k += 90; if (/siri/i.test(n)) k += 70;
    if (/google (uk|us) english/i.test(n)) k += 60; if (/\b(ava|samantha|daniel|serena|allison|karen|moira|evan|zoe|jamie|libby|sonia|ryan|aria|jenny|guy)\b/i.test(n)) k += 30; if (/en[-_](gb|us)/i.test(v.lang)) k += 10; if (v.default) k += 5; return k; };
  return AGP.v = vs.sort((a, b) => score(b) - score(a))[0] || null; }
if ('speechSynthesis' in window) try { speechSynthesis.addEventListener('voiceschanged', () => { AGP.v = undefined; }); } catch (e) {}
guideVoice = agVoice;
function agChapters(text, curated, titles) { const ps = String(text || '').split(/\n\s*\n/).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean); let look = 0, after = false, o = 0;
  return ps.map((t, i) => { const l = t.toLowerCase(); let n;
    if (titles && titles.length === ps.length && titles[i]) n = titles[i];
    else if (!curated) n = ps.length > 1 ? 'Part ' + (i + 1) : 'Guide';
    else if (i === 0) n = 'Welcome';
    else if (i === ps.length - 1 && ps.length > 2) n = 'Before you go';
    else if (/\bmiss\b|never notice|walk straight past|rush past/.test(l)) n = 'The detail most miss';
    else if (/practical tip|^a tip|^tip\b|if you have the energy|if you decide to climb|classic photo|comfortable shoes|after your visit/.test(l)) n = 'Tip';
    else if (/look closely|^now look|^look |^notice|^look up/.test(l)) { n = ++look > 1 ? 'Look closer' : 'Look closely'; after = true; }
    else n = i === 1 ? 'The story' : after ? 'More to see' : 'More of the story';
    const ss = t.match(/[^.!?]+[.!?]+["'\u2019\u201d)]*\s*|[^.!?]+$/g) || [t], off = []; let k = 0; ss.forEach(x => { off.push(k); k += x.length; });
    const c = { n, t, ss: ss.map(x => x.trim()), off, o }; o += t.length + 1; return c; }); }
function agPrep() { const G = GUIDE; if (!G.text) return; const key = G.id + ':' + G.text.length + ':' + G.text.slice(0, 40); if (AGP.key === key) return;
  AGP.key = key; AGP.ch = agChapters(G.text, !!G.ag, G.ag?.chapters); const last = AGP.ch[AGP.ch.length - 1]; AGP.total = last ? last.o + last.t.length : 1; AGP.i = 0; AGP.s = 0; AGP.pos = 0; AGP.cur = null; }
function agSpeak(i, s) { if (!('speechSynthesis' in window)) return false; agPrep(); const tok = ++AGP.tok; try { speechSynthesis.cancel(); } catch (e) {} AGP.i = i; AGP.s = s; const c = AGP.ch[i]; AGP.pos = c ? c.o + (c.off[s] || 0) : 0; AGP.cur = null; agNext(tok); return true; }
function agNext(tok) { if (tok !== AGP.tok) return; const c = AGP.ch[AGP.i];
  if (!c) { AGP.pos = AGP.total; AGP.cur = null; GUIDE.on = false; GUIDE.paused = false; renderGuide(); return; }
  if (AGP.s >= c.ss.length) { AGP.i++; AGP.s = 0; AGP.cur = null; setTimeout(() => agNext(tok), 650); return; }
  const txt = c.ss[AGP.s], base = c.o + c.off[AGP.s], u = new SpeechSynthesisUtterance(txt); u.lang = vLang(); u.rate = AGP.rate; u.pitch = 1; const v = agVoice(); if (v) u.voice = v;
  AGP.cur = { base, len: txt.length, t0: performance.now(), b: 0, tb: 0 };
  u.onboundary = ev => { if (tok === AGP.tok && AGP.cur && ev.charIndex != null) { AGP.cur.b = ev.charIndex; AGP.cur.tb = performance.now(); } };
  const done = () => { if (tok !== AGP.tok) return; AGP.pos = base + txt.length; AGP.cur = null; AGP.s++; setTimeout(() => agNext(tok), 280); };
  u.onend = done; u.onerror = e => { if (tok !== AGP.tok || e?.error === 'interrupted' || e?.error === 'canceled') return; done(); };
  speechSynthesis.speak(u); }
speakGuide = function (text) { if (!('speechSynthesis' in window)) return false; agPrep(); return agSpeak(0, 0); };
const _agStop = stopGuide;
stopGuide = function () { AGP.tok++; AGP.cur = null; return _agStop.apply(this, arguments); };
const agFmt = sec => { sec = Math.max(0, Math.round(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
function agState() { const G = GUIDE, a = G.voice === 'amova' ? (G.a || G.ready) : null;
  if (a && isFinite(a.duration) && a.duration > 0) { const f = Math.min(1, (a.currentTime || 0) / a.duration); return { f, now: a.currentTime, dur: a.duration, at: f * AGP.total }; }
  let at = AGP.pos; const c = AGP.cur; if (c && G.on && !G.paused) at = Math.max(at, c.base + Math.min(c.len, c.b + (performance.now() - (c.tb || c.t0)) / 1000 * AGP.cps * AGP.rate));
  const dur = AGP.total / (AGP.cps * AGP.rate); return { f: Math.min(1, at / AGP.total), now: at / (AGP.cps * AGP.rate), dur, at }; }
function agChAt(at) { let k = 0; AGP.ch.forEach((c, i) => { if (at >= c.o - .5) k = i; }); return k; }
function agTick() { AGP.raf = 0; const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show || !AGP.ch.length) return; const st = agState(), pc = (st.f * 100).toFixed(2) + '%';
  const i = el.querySelector('.agtrack i'), b = el.querySelector('.agtrack b'); if (i) i.style.width = pc; if (b) b.style.left = pc; const tr = el.querySelector('.agtrack'); if (tr) tr.setAttribute('aria-valuenow', Math.round(st.f * 100));
  const now = el.querySelector('.agnow'), dur = el.querySelector('.agdur'), k = agChAt(st.at), nm = el.querySelector('.agtime em'); if (now) now.textContent = agFmt(st.now); if (dur) dur.textContent = agFmt(st.dur); if (nm && nm.dataset.k !== String(k)) { nm.dataset.k = k; nm.textContent = AGP.ch[k].n; }
  el.querySelectorAll('.agchips button').forEach((x, j) => { const on = j === k, dn = j < k; if (x.classList.contains('on') !== on) { x.classList.toggle('on', on); if (on && GUIDE.on) x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } x.classList.toggle('done', dn); });
  if (GUIDE.on && !GUIDE.paused) AGP.raf = requestAnimationFrame(agTick); else AGP.raf = setTimeout(agTick, 500); }
function agKick() { if (AGP.raf) { cancelAnimationFrame(AGP.raf); clearTimeout(AGP.raf); } AGP.raf = requestAnimationFrame(agTick); }
const _agRender2 = renderGuide;
renderGuide = function () { _agRender2(); const el = $('#guideBar'), G = GUIDE; if (!el || el.hidden || !G.show || G.busy || !G.text) return; agPrep(); if (!AGP.ch.length) return;
  const marks = AGP.ch.slice(1).map(c => `<s style="left:${(c.o / AGP.total * 100).toFixed(2)}%"></s>`).join('');
  el.querySelector('.gbar')?.insertAdjacentHTML('afterend', `<div class="agprog"><div class="agtrack" data-agseek role="slider" tabindex="0" aria-label="Where you are in the guide" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">${marks}<i></i><b></b></div><div class="agtime"><span class="agnow">0:00</span><em data-k="">${esc(AGP.ch[0].n)}</em><span class="agdur">0:00</span></div></div>`
    + (AGP.ch.length > 1 ? `<div class="agchips" role="list" aria-label="Chapters">${AGP.ch.map((c, j) => `<button role="listitem" data-agch="${j}"><span>${j + 1}</span>${esc(c.n)}</button>`).join('')}</div>` : ''));
  const tx = el.querySelector('.gtext'); if (tx && AGP.ch.length > 1) { const tail = [...tx.childNodes].filter(n => n.nodeType === 1); tx.innerHTML = AGP.ch.map(c => `<span class="agcht">${esc(c.n)}</span>${esc(c.t)}\n`).join(''); tail.forEach(n => tx.appendChild(n)); }
  agKick(); };
function agJump(at) { const G = GUIDE; agPrep(); at = Math.max(0, Math.min(AGP.total - 1, at)); const i = agChAt(at), c = AGP.ch[i]; let s = 0; c.off.forEach((o, j) => { if (c.o + o <= at + .5) s = j; });
  const a = G.voice === 'amova' ? (G.a || G.ready) : null;
  if (a) { const go = () => { if (isFinite(a.duration)) a.currentTime = a.duration * (c.o + c.off[s]) / AGP.total; }; if (G.ready) { G.a = G.ready; G.ready = null; } go(); a.play().catch(() => {}); G.on = true; G.paused = false; }
  else { agSpeak(i, s); G.voice = 'device'; G.on = true; G.paused = false; }
  renderGuide(); }
window.addEventListener('click', e => { const G = GUIDE; if (!G.show) return;
  const ch = e.target.closest('#guideBar [data-agch]'); if (ch) { e.preventDefault(); e.stopImmediatePropagation(); agPrep(); const c = AGP.ch[+ch.dataset.agch]; if (c) agJump(c.o); return; }
  const sk = e.target.closest('#guideBar [data-agseek]'); if (sk) { e.preventDefault(); e.stopImmediatePropagation(); const r = sk.getBoundingClientRect(); agJump((e.clientX - r.left) / r.width * AGP.total); return; }
  const k = e.target.closest('#guideBar [data-gctl]')?.dataset.gctl; if (!k || G.voice !== 'device') return;
  if (k === 'pause') { e.preventDefault(); e.stopImmediatePropagation(); AGP.tok++; AGP.pos = agState().at; AGP.cur = null; try { speechSynthesis.cancel(); } catch (x) {} G.paused = true; renderGuide(); return; }
  if (k === 'play' && G.paused) { e.preventDefault(); e.stopImmediatePropagation(); agSpeak(AGP.i, AGP.s); G.paused = false; G.on = true; renderGuide(); return; }
  if (k === 'play' && !G.on && G.text) { e.preventDefault(); e.stopImmediatePropagation(); agSpeak(0, 0); G.on = true; renderGuide(); } }, true);
window.addEventListener('keydown', e => { const t = e.target.closest?.('#guideBar [data-agseek]'); if (!t || !/^Arrow(Left|Right)$/.test(e.key)) return; e.preventDefault(); const st = agState(), c = agChAt(st.at); agJump(AGP.ch[Math.max(0, Math.min(AGP.ch.length - 1, c + (e.key === 'ArrowRight' ? 1 : -1)))].o); });
// paid feature (owner, Dec 23): the Audio Guide comes with Trip Pass and Pro; free travellers try a few guides a day, then see the plans
const agPaid = () => { try { return !!proNow(); } catch (e) { return false; } };
const agFreeLeft = () => { let g; try { g = JSON.parse(localStorage.getItem(GDAY_KEY) || '{}'); } catch (e) { g = {}; } const d = new Date().toISOString().slice(0, 10); return Math.max(0, GUIDE_FREE - (g.d === d ? (g.ids || []).length : 0)); };
const _agDec = agDecorate;
agDecorate = function () { _agDec.apply(this, arguments); if (agPaid()) return; const k = $('#exList .agpack'); if (!k || k.dataset.free) return; k.dataset.free = 1; const n = agFreeLeft();
  const b = k.querySelector('.agm b'); if (b) b.insertAdjacentHTML('beforeend', ' <span class="agtier">Trip Pass · Pro</span>');
  const sm = k.querySelector('.agm small'); if (sm) sm.textContent = sm.textContent.replace(/ Tap the headphones.*$/, '') + ` Try ${n ? n + ' free today' : 'them with Trip Pass or Pro'}.`;
  const bt = k.querySelector('[data-agpack]'); if (bt) { bt.classList.remove('on'); bt.textContent = 'Get all guides'; } };
const _agRender3 = renderGuide;
renderGuide = function () { _agRender3(); const el = $('#guideBar'); if (!el || el.hidden || !GUIDE.show || agPaid()) return; const a = el.querySelector('.agadd'); if (a) { a.classList.remove('on'); a.textContent = 'Get every guide with Trip Pass or Pro'; a.dataset.agpay = 1; }
  if (!GUIDE.busy) el.insertAdjacentHTML('beforeend', `<div class="agleft">${agFreeLeft()} of ${GUIDE_FREE} free guides left today</div>`); };
window.addEventListener('click', e => { if (agPaid()) return; const t = e.target.closest('[data-agpack], [data-agadd]'); if (!t) return; e.preventDefault(); e.stopImmediatePropagation(); openPaywall('guide'); }, true);
window.addEventListener('change', e => { if (agPaid()) return; const t = e.target.closest('[data-agp]'); if (!t) return; e.stopImmediatePropagation(); t.checked = !t.checked; openPaywall('guide'); }, true);
initMap(); let _ws1 = false; try { _ws1 = sessionStorage.getItem('amova.toWho') === '1'; sessionStorage.removeItem('amova.toWho'); } catch (e) {} go(_ws1 || !cities().length ? 'who' : (S.step || 'who')); openShared(); openLive(); addEventListener('hashchange', () => { openShared(); openLive(); }); window.openSharedCode = openShared; if (cities().length && todayIdx() >= 0 && S.step !== 'go' && !location.hash.includes('trip=')) go('go'); if (!location.hash.includes('trip=') && !CONNECTING && S.account) setTimeout(welcome, 600);   // AT-09: new travellers land straight on Where; sign-in is offered when they save, sync or share if (!location.hash.includes('trip=')) setTimeout(cloudStart, 1200);
