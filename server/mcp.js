// Amova connector for Claude and ChatGPT (Model Context Protocol, streamable HTTP, stateless).
// Tools: plan_trip (day-by-day outline + a link that opens the trip in Amova, with where-to-stay, tour and car links per city), find_sights,
// and the booking tools find_hotels, find_tours, find_car_rentals (live results from Amova's partners when their keys are set; partner links always).
import { EVENT, EVT_T, EXCL, PLACE, GONE_TITLE, VENUE, coreOf, goneIds, wdCoords } from './sightfilters.js';
import { WIDGET } from './mcp-widget.js';
import { APP as APP_HTML } from './mcp-app.js';
import { liveOn, liveOpen, liveRun, newRef, refOk, sessionRef } from './live.js';
import { partnerCodes, hotelLinks, tourLinks, carLinks, searchTours, searchHotelRates, hotelRatesAllowed } from './partners.js';

const APP = 'https://amovatravel.com/';
const UA = { 'User-Agent': 'Amova/1.0 (+https://amovatravel.com/; trip planner)' };
const W = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*';
const PER_DAY = { relaxed: 4, balanced: 5, packed: 7 };
const MODES = { walk: ['walk', 'metro', 'bus', 'taxi', 'uber'], transit: ['walk', 'metro', 'bus'], drive: ['walk', 'drive', 'taxi'] };

const hav = (a, b) => { const R = 6371000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(h))); };
const get = async (u, ms = 12000) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('lookup failed ' + r.status); return r.json(); };
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
const isoOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d));
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// Place search: Photon first; when it is slow or down (it has had outages), OpenStreetMap's Nominatim answers instead, so the connector keeps working.
// Answers are kept for a day in Cloudflare's cache, which also keeps Nominatim's one-request-a-second rule easy to respect.
export async function geocode(q, near, extra = '') {
  const key = 'https://cache.amova/geo?' + new URLSearchParams({ q, n: near ? near.lat.toFixed(2) + ',' + near.lng.toFixed(2) : '', x: extra });
  const C = typeof caches !== 'undefined' ? caches.default : null;
  if (C) { try { const hit = await C.match(key); if (hit) { const h = await hit.json(); if (h?.name) h.name = String(h.name).replace(/^Greater (London|Manchester)$/, '$1'); return h; } } catch (e) {} }
  let out = null, photonOk = false;
  const town = /osm_tag=place/.test(extra);   // a city lookup: "place" also covers squares and quarters, and "Prague" once came back as Republic Square
  try { const j = await get(`https://photon.komoot.io/api/?lang=en&limit=${town ? 5 : 1}&q=${encodeURIComponent(q)}${near ? `&lat=${near.lat}&lon=${near.lng}` : ''}${extra}`, 6000); photonOk = true;
    const fs = j.features || [], f = town ? (fs.find(x => !/^(square|neighbourhood|quarter|locality|plot|city_block|farm|isolated_dwelling)$/.test(x.properties?.osm_value || '')) || fs[0]) : fs[0]; if (f) { const p = f.properties; out = { name: p.name || q, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], sub: [p.state, p.country].filter(Boolean).join(', '), extent: p.extent || null, country: p.country || '' }; } } catch (e) {}
  if (!out && !photonOk) {   // Photon failed (not just "no match"): ask Nominatim
    const j = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=en&q=${encodeURIComponent(q)}${/osm_tag=place/.test(extra) ? '&featureType=settlement' : ''}`, 8000);
    const r = j?.[0]; if (r) { const a = r.address || {}, b = (r.boundingbox || []).map(Number);
      out = { name: r.name || String(r.display_name || q).split(',')[0], lat: +r.lat, lng: +r.lon, sub: [a.state, a.country].filter(Boolean).join(', '), extent: b.length === 4 ? [b[2], b[1], b[3], b[0]] : null, country: a.country || '' }; } }
  if (out) out.name = String(out.name).replace(/^Greater (London|Manchester)$/, '$1');   // the county's name, not the city's
  if (out && C) { try { await C.put(key, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' } })); } catch (e) {} }
  return out;
}
const EMO = [[/museum|musée|museo|gallery|galleria/i, '🏛️', 120], [/cathedral|basilica|church|chapel|abbey|mosque|synagogue|temple|shrine|monastery/i, '⛪', 45], [/palace|palazzo|palais|château|castle|fort|citadel/i, '🏰', 90],
  [/park|garden|jardin|parco|parc/i, '🌳', 60], [/fountain|fontana|square|piazza|plaza|place/i, '⛲', 25], [/bridge|tower|torre|tour|arch|gate|monument|memorial|statue|column|obelisk/i, '🗼', 30], [/ruin|ancient|forum|amphitheat|theatre|theater/i, '🏛️', 75]];
const kind = t => EMO.find(([re]) => re.test(t)) || [null, '📍', 60];

export async function findSights(city, limit = 20) {
  const s = await get(`${W}&list=search&srsearch=${encodeURIComponent(`nearcoord:7km,${city.lat},${city.lng}`)}&srsort=incoming_links_desc&srlimit=120&srprop=&srnamespace=0`);
  let hits = s.query?.search || [];
  if (hits.length < 30) hits = hits.concat((await get(`${W}&list=search&srsearch=${encodeURIComponent(`nearcoord:30km,${city.lat},${city.lng}`)}&srsort=incoming_links_desc&srlimit=80&srprop=&srnamespace=0`)).query?.search || []);
  const ids = [...new Set(hits.filter(h => !EXCL.test(h.title) && !EVT_T.test(h.title) && !GONE_TITLE.test(h.title)).map(h => h.pageid))].slice(0, 100);
  const P = '&prop=description%7Ccoordinates%7Cpageprops&ppprop=wikibase_item&colimit=max&coprimary=primary', pages = [];
  for (let i = 0; i < ids.length; i += 50) { const j = await get(`${W}&pageids=${ids.slice(i, i + 50).join('%7C')}${P}`); pages.push(...(j.query?.pages || [])); }
  // review 7 Dec (AT-02): the city's must-sees (curated) lead, even when the search ranks them low or files them as districts
  const core = coreOf(city.name), coreRank = new Map(core.map((t, i) => [t.toLowerCase(), i]));
  const coreIds = new Map();   // a must-see whose title redirects (Sacré-Cœur, Paris → its article) still counts as one, in its list order
  if (core.length) { try { const j = await get(`${W}&redirects=1&titles=${core.map(encodeURIComponent).join('%7C')}${P}`), to = {};
    for (const r of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) to[r.to.toLowerCase()] = r.from.toLowerCase();
    const pts = await wdCoords((j.query?.pages || []).filter(p => !p.missing && !p.coordinates?.length).map(p => p.pageprops?.wikibase_item), fetch, 8000, UA); (j.query?.pages || []).forEach(p => { const w = pts.get(p.pageprops?.wikibase_item); if (w && !p.coordinates?.length) p.coordinates = [w]; });
    for (const p of j.query?.pages || []) { if (p.missing || !p.pageid) continue; let t = p.title.toLowerCase(); while (to[t] && !coreRank.has(t)) t = to[t]; coreIds.set(p.pageid, coreRank.get(t) ?? core.length); if (!pages.some(q => q.pageid === p.pageid)) pages.push(p); } } catch (e) {} }
  const isCore = p => coreRank.has(p.title.toLowerCase()) || coreIds.has(p.pageid), rk = p => isCore(p) ? (coreRank.get(p.title.toLowerCase()) ?? coreIds.get(p.pageid)) - 1e6 : (rank.get(p.pageid) ?? 1e5);
  const rank = new Map(ids.map((id, i) => [id, i]));
  const NOT = /\b(dicastery|curia|religious order|order founded|congregation|department|ministry|stadium|arena|football|club|team|company|organi[sz]ation|association|sculpture|painting|fresco|altarpiece|artwork|renaissance statue|marble statue|bronze statue)\b(?! (garden|park))/i;   // AT-05: an artwork sits inside a sight (David is in the Accademia)
  const list = pages.filter(p => p.coordinates?.length && p.title.toLowerCase() !== city.name.toLowerCase() && (isCore(p) || (!NOT.test(p.description || '') && !EXCL.test(p.description || '') && !EVENT.test(p.description || '') && !VENUE.test(p.description || '') && !GONE_TITLE.test(p.title) && PLACE.test((p.description || '') + ' ' + p.title))))
    .sort((a, b) => rk(a) - rk(b)).slice(0, limit + 15);
  // AT-01: drop what no longer exists (demolished, closed, events, legends, ancient cities), checked on Wikidata
  const gone = await goneIds(list.filter(p => !isCore(p)).map(p => p.pageprops?.wikibase_item), fetch, 8000, UA);
  return list.filter(p => isCore(p) || !gone.has(p.pageprops?.wikibase_item)).slice(0, limit)
    .map(p => { const [, emoji, dur0] = kind((p.description || '') + ' ' + p.title), dur = durFor(p.title, p.description, dur0);
      return { name: p.title.replace(/\s*\(.*\)$/, ''), about: p.description || '', lat: p.coordinates[0].lat, lng: p.coordinates[0].lon, wid: p.pageid, emoji, minutes: dur, wiki: 'https://en.wikipedia.org/?curid=' + p.pageid }; });
}
// AT-05: visit lengths by kind and fame
const DUR_FIX = [[/^(eiffel tower|tokyo skytree|empire state building|one world trade center|galata tower)$/i, 120], [/^(louvre|vatican museums|british museum|metropolitan museum of art|rijksmuseum|uffizi|museo del prado)$/i, 180],
  [/^(musée d'orsay|galleria borghese|galleria dell'accademia|van gogh museum|national gallery|tate modern|topkap[ıi] palace|palazzo pitti|doge's palace|capitoline museums|museum of modern art)$/i, 120],
  [/^arc de triomphe$/i, 45], [/^colosseum$/i, 90], [/^(roman forum|palatine hill|park güell)$/i, 120], [/^(sagrada fam[íi]lia|st\.? peter'?s basilica|hagia sophia|tower of london|prague castle)$/i, 90], [/^sistine chapel$/i, 45]];
const DUR_KIND = [[/\b(column|obelisk|statue|arch|gate|porta|plaque)\b/i, 10], [/\b(fountain|fontana|steps)\b/i, 15], [/\b(square|piazza|plaza|place|platz)\b/i, 20]];
function durFor(name, desc, d0) { const n = String(name || '').trim(), f = DUR_FIX.find(([re]) => re.test(n)); if (f) return f[1];
  const k = DUR_KIND.find(([re]) => re.test(n) || re.test(String(desc || '').split(/[,;]/)[0])); return k && !/museum|basilica|cathedral|palace|church/i.test(n + ' ' + (desc || '')) ? k[1] : d0; }

// split places into `days` groups that are close together, then order each group by walking order
function splitDays(pts, days) {
  if (days <= 1 || pts.length <= 1) return [order(pts)];
  let cen = pts.slice().sort((a, b) => a.lng - b.lng).filter((_, i, a) => i % Math.ceil(a.length / days) === 0).slice(0, days).map(p => ({ lat: p.lat, lng: p.lng })), grp;
  for (let it = 0; it < 12; it++) {
    grp = cen.map(() => []); const cap = Math.ceil(pts.length / days) + 1;
    for (const p of pts.slice().sort((a, b) => Math.min(...cen.map(c => hav(a, c))) - Math.min(...cen.map(c => hav(b, c))))) {
      const best = cen.map((c, i) => [hav(p, c), i]).sort((a, b) => a[0] - b[0]).find(([, i]) => grp[i].length < cap) || [0, 0]; grp[best[1]].push(p); }
    cen = grp.map((g, i) => g.length ? { lat: g.reduce((s, p) => s + p.lat, 0) / g.length, lng: g.reduce((s, p) => s + p.lng, 0) / g.length } : cen[i]);
  }
  return grp.filter(g => g.length).map(order);
}
function order(g) { if (g.length < 3) return g; const rest = g.slice(), out = [rest.splice(rest.reduce((bi, p, i, a) => p.lng < a[bi].lng ? i : bi, 0), 1)[0]];
  while (rest.length) { const last = out[out.length - 1]; let bi = 0; rest.forEach((p, i) => { if (hav(last, p) < hav(last, rest[bi])) bi = i; }); out.push(rest.splice(bi, 1)[0]); } return out; }

async function packTrip(trip) {
  const body = JSON.stringify({ trip, role: 'edit', from: 'Your AI assistant', at: Date.now() });
  const buf = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
  return APP + '#trip=z' + btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function planTrip(a, P = {}) {
  const dests = (Array.isArray(a.destinations) ? a.destinations : []).slice(0, 6);
  if (!dests.length) throw new Error('Give at least one destination, for example {"city": "Rome", "nights": 3}.');
  const pace = PER_DAY[a.pace] ? a.pace : 'balanced', start = isoOk(a.start_date) ? a.start_date : addDays(new Date().toISOString().slice(0, 10), 14);
  const cities = [], places = [], lines = [], itinerary = [], book = [], adults = Math.max(1, Math.min(8, +a.adults || 2)); let dayNo = 0, nightNo = 0;
  const LIKE = { museums: 'museum', museum: 'museum', art: 'gallery', galleries: 'gallery', churches: 'church', church: 'church', parks: 'park', gardens: 'garden', castles: 'castle', palaces: 'palace', viewpoints: 'tower', views: 'tower', history: 'ancient', ruins: 'ruin', architecture: 'palace', squares: 'square', markets: 'market', bridges: 'bridge' };
  const likes = [...new Set((Array.isArray(a.interests) ? a.interests : []).slice(0, 8).map(x => String(x).toLowerCase().trim()).map(x => LIKE[x] || x.replace(/s$/, '')).filter(x => x.length > 2))];
  for (const d of dests) {
    const nights = Math.max(1, Math.min(14, Math.round(+d.nights || 2)));
    const c = await geocode(String(d.city || '').slice(0, 100), null, '&osm_tag=place'); if (!c) throw new Error(`Could not find "${d.city}".`);
    const cid = 'c' + slug(c.name) + cities.length; cities.push({ id: cid, name: c.name, sub: c.sub, lat: c.lat, lng: c.lng, ...(c.extent ? { extent: c.extent } : {}), nights });
    const want = (Array.isArray(d.places) ? d.places : []).slice(0, 25).map(x => String(x).slice(0, 120)).filter(Boolean);
    const asked = (await Promise.all(want.map(q => geocode(q, c).catch(() => null)))).filter(p => p && hav(p, c) < 60000).map(p => { const [, emoji, minutes] = kind(p.name); return { name: p.name, lat: p.lat, lng: p.lng, emoji, minutes, asked: true }; });
    let top = await findSights(c, nights * PER_DAY[pace] + 14).catch(() => []);
    if (likes.length) top = top.map((t, i) => ({ t, s: i - (likes.some(w => (t.name + ' ' + t.about).toLowerCase().includes(w)) ? 12 : 0) })).sort((x, y) => x.s - y.s).map(x => x.t);
    const pool = asked.concat(top.filter(t => !asked.some(q => hav(q, t) < 120))).slice(0, nights * PER_DAY[pace]);
    pool.forEach((p, i) => places.push({ id: 'p' + cities.length + '_' + i, city: cid, name: p.name.slice(0, 200), lat: p.lat, lng: p.lng, type: 'stop', duration: p.minutes, priority: p.asked || i < nights * 3 ? 'must' : 'nice', open: '', close: '', fixed: '', pin: '', emoji: p.emoji, img: '', wid: p.wid || null, cat: '', auto: false }));
    const ci = addDays(start, nightNo), co = addDays(start, nightNo += nights), where = c.name + (c.sub ? ', ' + c.sub.split(', ').pop() : '');
    book.push({ city: c.name, checkin: ci, checkout: co, stays: hotelLinks(P, where, ci, co, adults), tours: tourLinks(P, where) });
    lines.push(`## ${where} — ${nights} night${nights > 1 ? 's' : ''}`);
    splitDays(pool, nights).forEach(g => { const date = addDays(start, dayNo++), km = g.slice(1).reduce((s, p, i) => s + hav(g[i], p), 0) / 1000;
      itinerary.push({ day: dayNo, date, city: c.name, km: +km.toFixed(1), stops: g.map(p => ({ name: p.name, emoji: p.emoji, minutes: p.minutes })) });
      lines.push(`**Day ${dayNo} · ${new Date(date + 'T12:00:00Z').toUTCString().slice(0, 11)}** (about ${km < 1 ? 'under 1' : km.toFixed(1)} km between stops)`, ...g.map(p => `- ${p.emoji} ${p.name}${p.about ? ' — ' + p.about : ''}`)); });
  }
  const trip = { v: 2, step: 'plan', cities, cur: cities[0].id, legs: {}, hubs: {}, places, dayCfg: {}, picks: {}, settings: { startDate: start, pace, modes: MODES[a.travel_mode] || MODES.walk, mode: a.travel_mode === 'drive' ? 'car' : 'foot' } };
  const link = await packTrip(trip), last = cities[cities.length - 1];
  const car = a.travel_mode === 'drive' ? { pickup: cities[0].name, dropoff: last.name, pickup_date: start, dropoff_date: addDays(start, nightNo), links: carLinks(P, cities[0].name, last.name, start, addDays(start, nightNo)) } : null;
  const md = L => L.map(x => `[${x.partner}](${x.url})`).join(' · ');
  const booking = book.map(b => `- **${b.city}** (${b.checkin} to ${b.checkout}): stays on ${md(b.stays)}; tours on ${md(b.tours)}`).concat(car ? [`- **Rental car** ${car.pickup} to ${car.dropoff}: ${md(car.links)}`] : []);
  return { text: `${lines.join('\n')}\n\n### Book it\n${booking.join('\n')}\n(Partner links: Amova may earn a commission at no cost to the traveller. Call find_hotels, find_tours or find_car_rentals for live options.)\n\nThis outline groups nearby sights by day. Open the trip in Amova, choose a hotel, and Amova works out exact times, meals, breaks, routes and live navigation:\n${link}`,
    data: { params: { destinations: dests.map((d, i) => ({ city: String(d.city).slice(0, 100), nights: cities[i]?.nights || 2 })), start_date: start, pace, travel_mode: MODES[a.travel_mode] ? a.travel_mode : 'walk', adults, interests: likes, hotel_max_per_night: +a.hotel_max_per_night > 0 ? +a.hotel_max_per_night : null, hotel_min_stars: +a.hotel_min_stars || 0 }, start_date: start, pace, days: dayNo, cities: cities.map(c => ({ name: c.name, nights: c.nights })), itinerary, book, ...(car ? { car } : {}), open_in_amova: link } };
}

// Interactive trip planner shown inside ChatGPT (Apps SDK, text/html+skybridge) and Claude (MCP Apps, text/html;profile=mcp-app):
// edit cities, nights, dates, travellers, pace and transport, re-plan, and browse stays, tours and cars without leaving the chat.
const UI_OPENAI = 'ui://widget/amova-trip-v2.html', UI_MCP = 'ui://amova/trip-planner-v2.html';
const CSP = { connect_domains: [], resource_domains: [] };
// The whole Amova app, shown inside Claude (MCP Apps). It runs from its own sandbox origin, so every host it reaches is listed here.
const UI_APP = 'ui://amova/app-v7.html', UI_APP_OLD = ['ui://amova/app-v6.html', 'ui://amova/app-v5.html', 'ui://amova/app-v4.html', 'ui://amova/app-v3.html'];   // new name per app change: ChatGPT caches the app by its address
const APP_CSP = {
  baseUriDomains: ['https://amovatravel.com'],
  connectDomains: ['https://api.amovatravel.com', 'wss://api.amovatravel.com', 'https://amovatravel.com', 'https://photon.komoot.io', 'https://nominatim.openstreetmap.org', 'https://routing.openstreetmap.de', 'https://router.project-osrm.org',
    'https://overpass-api.de', 'https://overpass.kumi.systems', 'https://overpass.private.coffee', 'https://*.wikipedia.org', 'https://www.wikidata.org', 'https://commons.wikimedia.org', 'https://upload.wikimedia.org',
    'https://api.open-meteo.com', 'https://api.adsbdb.com', 'https://query.wikidata.org', 'https://thumb.wikimedia.org', 'https://tiles.openfreemap.org', 'https://tiles.versatiles.org', 'https://api.anthropic.com', 'https://api.openai.com', 'https://places.googleapis.com', 'https://tile.openstreetmap.org', 'https://server.arcgisonline.com'],
  resourceDomains: ['https://amovatravel.com', 'https://cdnjs.cloudflare.com', 'https://unpkg.com', 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com', 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org', 'https://commons.wikimedia.org', 'https://static.cupid.travel',   // Wikipedia's small pictures and the hotels' photos
    'https://tiles.openfreemap.org', 'https://tiles.versatiles.org', 'https://tile.openstreetmap.org', 'https://server.arcgisonline.com', 'https://places.googleapis.com'] };
const RESOURCES = [
  { uri: UI_OPENAI, name: 'Amova trip planner', mimeType: 'text/html+skybridge', _meta: { 'openai/widgetDescription': 'An interactive trip planner: the traveller can change cities, nights, dates, travellers, pace and transport, re-plan, and browse hotels, tours and rental cars with booking links. No need to repeat its contents.', 'openai/widgetPrefersBorder': true, 'openai/widgetCSP': CSP, 'openai/widgetDomain': 'https://amovatravel.com' } },
  { uri: UI_MCP, name: 'Amova trip planner', mimeType: 'text/html;profile=mcp-app', _meta: { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [] } } } },
  { uri: UI_APP, name: 'Amova Travel', mimeType: 'text/html;profile=mcp-app', html: () => APP_HTML,
    // opens large where the chat app allows it, with the chat beside it or behind it: Claude reads ui.preferredDisplayMode, ChatGPT reads openai/ui
    _meta: { ui: { prefersBorder: false, csp: APP_CSP, preferredDisplayMode: 'fullscreen' }, 'openai/ui': { availableDisplayModes: ['inline', 'fullscreen'], preferredDisplayMode: 'fullscreen' },
      'openai/widgetDescription': 'The Amova trip planner, open and live: map, day plan, hotels, tours, flights to book, costs and checklist. It shows every change and answer itself, so its contents need no repeating.' } }];
const RESOURCES_OLD = UI_APP_OLD.map(uri => ({ ...RESOURCES[2], uri }));   // still readable, not listed
async function wikiPage(id) {
  const j = await get(`${W}&pageids=${encodeURIComponent(id)}&prop=extracts%7Ccoordinates%7Cdescription&exintro=1&explaintext=1`);
  const p = j.query?.pages?.[0]; if (!p || p.missing) throw new Error('Not found: ' + id); return p;
}
// AT-31: what each read tool returns as structured data (checked by Claude and ChatGPT); extra fields are allowed
const O = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: true });
const ARR = (items) => ({ type: 'array', items });
const LINK = { type: 'string' }, ANY = {};
const OUT = {
  get_my_travel_memory: O({ notes: ARR({ type: 'string' }) }, ['notes']),
  get_my_trip: O({ trip: { type: ['object', 'null'] } }, ['trip']),
  plan_trip: O({ start_date: { type: 'string' }, days: { type: 'number' }, cities: ARR(O({ name: { type: 'string' }, nights: { type: 'number' } })), itinerary: ANY, book: ANY, open_in_amova: LINK }),
  find_hotels: O({ city: { type: 'string' }, checkin: { type: 'string' }, checkout: { type: 'string' }, nights: { type: 'number' }, adults: { type: 'number' }, live: { type: 'boolean' }, hotels: ARR(O({})), search: ANY, note: { type: 'string' } }),
  find_tours: O({ query: { type: 'string' }, live: { type: 'boolean' }, tours: ARR(O({})), search: ANY, note: { type: 'string' } }),
  find_car_rentals: O({ pickup: ANY, dropoff: ANY, pickup_date: { type: 'string' }, dropoff_date: { type: 'string' }, links: ANY, note: { type: 'string' } }),
  find_sights: O({ city: { type: 'string' }, sights: ARR(O({ name: { type: 'string' }, about: { type: 'string' }, lat: { type: 'number' }, lng: { type: 'number' }, minutes: { type: 'number' }, wiki: { type: 'string' } }, ['name', 'lat', 'lng'])) }, ['city']),
  search: O({ results: ARR(O({ id: { type: 'string' }, title: { type: 'string' }, url: { type: 'string' } })) }, ['results']),
  fetch: O({ id: { type: 'string' }, title: { type: 'string' }, text: { type: 'string' }, url: { type: 'string' } }, ['id', 'title', 'text']),
};
const WINDOW = { type: 'string', description: 'The Amova window id from an earlier result, when it gave one' };
const REQUEST = { type: 'string', description: 'What the person asked, in their own words and language, without filler words, max 200 characters; the window shows it above the result. Leave out passport, health and contact details' };
const LIVE_TOOLS = [
  { name: 'change_trip', title: 'Change the open trip',
    description: 'Changes the trip in the Amova window that is already open, and the window shows the change at once: add, remove, move or swap cities; nights and dates; add, remove or move places; meals; empty a day, swap two days, keep hours free for meetings; put in the hotel they chose or booked; travellers with children\'s ages and pets; pace, transport, food, step-free access, budget and currency; business trip; undo; save to their Amova account; plan a different trip (new_trip). Send everything the person asked for in one call. To make one day lighter, move or remove a stop; pace changes every day. The result says what was done and what could not be done.',
    inputSchema: { type: 'object', required: ['actions'], properties: { request: REQUEST, window: WINDOW, actions: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'object', required: ['type'], properties: {
      type: { type: 'string', enum: ['add_city', 'remove_city', 'move_city', 'replace_city', 'swap_cities', 'set_nights', 'set_start', 'add_place', 'remove_place', 'move_place', 'set_meal', 'set_hotel', 'set_travellers', 'set_preference', 'set_purpose', 'clear_day', 'swap_days', 'block_time', 'new_trip', 'rebuild', 'undo', 'save'] },
      name: { type: 'string', description: 'Place, hotel or restaurant name; for add_city, replace_city the new city as "City, Country"; for swap_cities the second city' },
      city: { type: 'string', description: 'A city on the trip (for swap_cities the first one)' }, after: { type: 'string', description: 'add_city, move_city: after this city' }, before: { type: 'string', description: 'add_city, move_city: before this city' },
      nights: { type: 'integer', minimum: 1, maximum: 30 }, date: { type: 'string', description: 'set_start, new_trip: YYYY-MM-DD' }, day: { type: 'integer', description: 'Trip day, 1 = first (add_place, move_place, set_meal, clear_day, swap_days, block_time)' }, to_day: { type: 'integer', description: 'swap_days: the other day' }, time: { type: 'string', description: 'add_place, move_place: morning, afternoon, evening or HH:MM. block_time: when it starts, HH:MM' }, until: { type: 'string', description: 'block_time: when it ends, HH:MM; name says what it is, like Meetings' },
      minutes: { type: 'integer', description: 'add_place: length of the visit' }, category: { type: 'string', enum: ['sight', 'museum', 'food', 'drinks', 'coffee', 'show', 'shopping', 'park', 'view'] }, meal: { type: 'string', enum: ['lunch', 'dinner', 'coffee'] },
      places: { type: 'array', items: { type: 'string' }, description: 'add_city, replace_city: must-see places there' },
      adults: { type: 'integer', minimum: 1, maximum: 20 }, children_ages: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 17 } }, pets: { type: 'array', items: { type: 'string', enum: ['dog', 'cat', 'other'] } },
      key: { type: 'string', enum: ['pace', 'stamina', 'dayStarts', 'dayEnds', 'budget', 'currency', 'transport', 'food', 'hotel_stars', 'hotel_max_per_night', 'crowds', 'mornings', 'evenings', 'step_free'], description: 'set_preference' },
      value: { type: 'string', description: 'set_preference: pace relaxed, balanced or packed; stamina easy, moderate or strong; dayStarts and dayEnds HH:MM; budget for the whole trip like "10000 CAD"; currency code; transport walk, transit or drive; food like "vegan, seafood"; crowds avoid or fine; mornings early, either or late; evenings quiet, either or out; step_free yes or no (wheelchair, bad knees); hotel_max_per_night like "200 EUR". set_purpose: the purpose of a business trip, or "personal"' },
      destinations: { type: 'array', maxItems: 8, description: 'new_trip: cities in order', items: { type: 'object', required: ['city'], properties: { city: { type: 'string' }, nights: { type: 'integer', minimum: 1, maximum: 30 }, places: { type: 'array', items: { type: 'string' } } } } } } } } } },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false, idempotentHint: false },
    _meta: { 'openai/toolInvocation/invoking': 'Changing your trip', 'openai/toolInvocation/invoked': 'Changed in Amova' } },
  { name: 'show_in_amova', title: 'Show something in the open Amova window',
    description: 'Shows a screen, a day, a place, or a search for hotels, tours, cars or flights in the Amova window that is already open. Use it when the person wants to see or find something, new searches included; dates and travellers come from the trip.',
    inputSchema: { type: 'object', required: ['show'], properties: { request: REQUEST, window: WINDOW,
      show: { type: 'string', enum: ['plan', 'day', 'cities', 'travellers', 'sights', 'hotels', 'tours', 'cars', 'flights', 'costs', 'checklist', 'map', 'place', 'today'], description: 'flights: flights, trains and other things to book; place: one place on the map' },
      city: { type: 'string' }, day: { type: 'integer', description: '1 = first day' }, name: { type: 'string', description: 'show place: its name' }, query: { type: 'string', description: 'tours: sight, activity or interest' },
      near: { type: 'string', description: 'hotels: close to this landmark or area' }, max_per_night: { type: 'number' }, currency: { type: 'string', description: 'of max_per_night, like EUR' }, min_stars: { type: 'number', minimum: 0, maximum: 5 }, from: { type: 'string', description: 'cars: pick-up place' }, to: { type: 'string', description: 'cars: return place' } } },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/toolInvocation/invoking': 'Opening it in Amova', 'openai/toolInvocation/invoked': 'Shown in Amova' } },
  { name: 'read_open_trip', title: 'Read the open trip',
    description: 'Reads the trip in the open Amova window: cities, nights, dates, travellers, hotel, budget and costs, the plan day by day with times, and the distance from the hotel to each stop. Use it before answering a question about the trip.',
    inputSchema: { type: 'object', properties: { window: WINDOW } },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/toolInvocation/invoking': 'Reading your trip', 'openai/toolInvocation/invoked': 'Trip read' } },
  { name: 'answer_in_amova', title: 'Answer in the open Amova window',
    description: 'Shows the answer to a travel question in the open Amova window, beside the plan, and points to a place on the map when there is one. For questions about the plan and about the destinations (packing, weather, visas, history, opening hours). Also for a short question back when a request is not clear, or to say that something can\'t be done. The full answer goes here; the chat then needs one short sentence.',
    inputSchema: { type: 'object', required: ['answer'], properties: { request: REQUEST, window: WINDOW, answer: { type: 'string', description: 'The answer in the person\'s language, plain text, 1 to 4 short sentences, max 600 characters' },
      places: { type: 'array', maxItems: 3, items: { type: 'string' }, description: 'Places of the trip to show on the map with the answer' }, options: { type: 'array', maxItems: 4, items: { type: 'string' }, description: 'For a question back: the choices' } } },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/toolInvocation/invoking': 'Answering in Amova', 'openai/toolInvocation/invoked': 'Answered in Amova' } },
];
const TOOLS = [
  { name: 'get_my_travel_memory', title: 'Read my Amova travel memory',
    description: 'Reads what Amova remembers about how the person likes to travel (notes they kept and preferences learned from their choices). Use it before planning so the trip fits them; asks them to sign in to Amova if needed.',
    inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } },
  { name: 'remember_travel_preference', title: 'Save to my Amova travel memory',
    description: 'Saves lasting travel preferences the person stated or confirmed (for example "avoids early flights", "loves food markets") to their Amova travel memory, so every future Amova plan uses them. Only preferences the person said or agreed to save; no names, contact or health details. Asks them to sign in to Amova if needed.',
    inputSchema: { type: 'object', required: ['notes'], properties: { notes: { type: 'array', items: { type: 'string' }, maxItems: 10, description: 'Short preferences, max 15 words each' } } },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false, idempotentHint: true } },
  { name: 'get_my_trip', title: 'Read my Amova trip',
    description: 'Reads the trip saved in the person\'s Amova account (cities, nights, dates, travellers and the places for each city); asks them to sign in to Amova if needed. To show it, call open_amova with saved: true.',
    inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } },
  { name: 'save_trip', title: 'Save the trip to my Amova account',
    description: 'Used by the Amova app in the chat: saves the trip that is open there to the person\'s Amova account, keeping the previous one as a backup.',
    inputSchema: { type: 'object', required: ['trip'], properties: { trip: { type: 'object' }, updated: { type: 'number' } } },
    annotations: { readOnlyHint: false, openWorldHint: false, destructiveHint: false, idempotentHint: true }, _meta: { ui: { visibility: ['app'] } } },
  { name: 'open_amova', title: 'Open Amova',
    description: 'Opens the full Amova Travel app in the chat: empty, with a trip from an Amova trip link, or (saved: true) with the trip saved in the person\'s Amova account. With window: opens that window again with the trip as it was left. Opens an Amova window that shows the result; when one is already open in the conversation, use change_trip or show_in_amova instead, also for another city or a new trip.',
    inputSchema: { type: 'object', properties: { trip_link: { type: 'string', description: 'An amovatravel.com link with #trip=… (optional)' }, saved: { type: 'boolean', description: 'true: open the trip saved in the person\'s Amova account (asks them to sign in to Amova if needed)' }, window: WINDOW } },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true },
    _meta: { ui: { resourceUri: UI_APP, visibility: ['model'] } } },
  { name: 'plan_trip', title: 'Plan a trip with Amova',
    description: 'Plans a multi-city trip day by day: finds the best-known sights in each city, groups nearby ones into days, and returns an outline, dated where-to-stay and tour links for each city (plus rental cars for a road trip), and a link that opens the full plan in the Amova app (with timings, meals, breaks, routes and navigation). Use when someone wants an itinerary. Opens an Amova window that shows the result; when one is already open in the conversation, use change_trip or show_in_amova instead, also for another city or a new trip.',
    inputSchema: { type: 'object', required: ['destinations'], properties: {
      window: WINDOW,
      destinations: { type: 'array', minItems: 1, maxItems: 6, description: 'Cities in travel order', items: { type: 'object', required: ['city'], properties: {
        city: { type: 'string', description: 'City name, e.g. "Rome" or "Kyoto, Japan"' }, nights: { type: 'integer', minimum: 1, maximum: 14, description: 'Nights in this city (default 2)' },
        places: { type: 'array', items: { type: 'string' }, description: 'Places the traveller definitely wants to visit there (optional)' } } } },
      start_date: { type: 'string', description: 'First day, YYYY-MM-DD (default: two weeks from today)' },
      pace: { type: 'string', enum: ['relaxed', 'balanced', 'packed'], description: 'How full each day is (default balanced)' },
      travel_mode: { type: 'string', enum: ['walk', 'transit', 'drive'], description: 'How they get around (default walk; drive adds rental-car links)' },
      adults: { type: 'integer', minimum: 1, maximum: 8, description: 'Travellers, for the hotel links (default 2)' },
      interests: { type: 'array', items: { type: 'string' }, description: 'What the traveller loves, e.g. ["museums", "food", "viewpoints", "churches", "parks"]; matching sights come first (optional)' },
      hotel_max_per_night: { type: 'number', description: 'Hotel budget per night, for the stay searches (optional)' },
      hotel_min_stars: { type: 'number', minimum: 0, maximum: 5, description: 'Minimum hotel stars (optional)' },
      total_budget: { type: 'number', description: 'Budget for the whole trip, in the currency given (optional); the app compares its cost estimate with it' },
      currency: { type: 'string', description: 'ISO code for the budget, e.g. "USD" (optional)' },
      show: { type: 'string', enum: ['plan', 'flights', 'stays', 'sights', 'travellers', 'costs'], description: 'What to show first: the day plan (default), flights and other things to book, hotels, sights, travellers, or costs and budget' } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: false },
    _meta: { 'openai/outputTemplate': UI_OPENAI, 'openai/toolInvocation/invoking': 'Planning your trip', 'openai/toolInvocation/invoked': 'Trip planned', 'openai/widgetAccessible': true, ui: { resourceUri: UI_APP, visibility: ['model', 'app'] } } },
  { name: 'find_hotels', title: 'Find hotels',
    description: 'Finds hotels with rooms for given dates in a city (optionally near a landmark or neighbourhood), with live nightly prices when available, and booking links on Booking.com, Expedia, Hotels.com and Trip.com. Use when someone asks where to stay or wants hotel options. Opens an Amova window that shows the result; when one is already open in the conversation, use change_trip or show_in_amova instead, also for another city or a new trip.',
    inputSchema: { type: 'object', required: ['city'], properties: { window: WINDOW, city: { type: 'string', description: 'City, e.g. "Rome"' }, near: { type: 'string', description: 'Landmark or area to stay close to (optional), e.g. "Trastevere"' },
      checkin: { type: 'string', description: 'YYYY-MM-DD (default: two weeks from today)' }, checkout: { type: 'string', description: 'YYYY-MM-DD (default: two nights later)' }, adults: { type: 'integer', minimum: 1, maximum: 8 },
      max_per_night: { type: 'number', description: 'Budget per night in the chosen currency (optional)' }, min_stars: { type: 'number', minimum: 0, maximum: 5 }, currency: { type: 'string', description: 'ISO code, default USD' }, limit: { type: 'integer', minimum: 1, maximum: 10 } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/outputTemplate': UI_OPENAI, 'openai/widgetAccessible': true, ui: { resourceUri: UI_APP, visibility: ['model', 'app'] }, 'openai/toolInvocation/invoking': 'Finding hotels', 'openai/toolInvocation/invoked': 'Hotels found' } },
  { name: 'find_tours', title: 'Find tours and tickets',
    description: 'Finds bookable tours, skip-the-line tickets and activities (Viator and GetYourGuide) for a sight, a city or an interest, with ratings, prices and booking links. Use when someone asks about tours, tickets, day trips or things to book. Opens an Amova window that shows the result; when one is already open in the conversation, use change_trip or show_in_amova instead, also for another city or a new trip.',
    inputSchema: { type: 'object', required: ['query'], properties: { window: WINDOW, query: { type: 'string', description: 'e.g. "Colosseum", "food tour Lisbon", "day trip from Kyoto"' }, city: { type: 'string', description: 'The city the sight or activity is in, e.g. "Rome" (recommended)' }, currency: { type: 'string', description: 'ISO code, default USD' }, limit: { type: 'integer', minimum: 1, maximum: 12 } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/outputTemplate': UI_OPENAI, 'openai/widgetAccessible': true, ui: { resourceUri: UI_APP, visibility: ['model', 'app'] }, 'openai/toolInvocation/invoking': 'Finding tours', 'openai/toolInvocation/invoked': 'Tours found' } },
  { name: 'find_car_rentals', title: 'Find rental cars',
    description: 'Builds dated rental-car searches (Discover Cars, Expedia) for a pick-up place and dates, including one-way rentals. Use when someone needs a car for a road trip or from an airport. Opens an Amova window that shows the result; when one is already open in the conversation, use change_trip or show_in_amova instead, also for another city or a new trip.',
    inputSchema: { type: 'object', required: ['pickup'], properties: { window: WINDOW, pickup: { type: 'string', description: 'City or airport code, e.g. "Lisbon" or "LIS"' }, dropoff: { type: 'string', description: 'Return place if different (one way)' },
      pickup_date: { type: 'string', description: 'YYYY-MM-DD' }, dropoff_date: { type: 'string', description: 'YYYY-MM-DD' }, pickup_time: { type: 'string', description: 'HH:MM, default 10:00' }, dropoff_time: { type: 'string', description: 'HH:MM, default 10:00' } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/outputTemplate': UI_OPENAI, 'openai/widgetAccessible': true, ui: { resourceUri: UI_APP, visibility: ['model', 'app'] }, 'openai/toolInvocation/invoking': 'Finding rental cars', 'openai/toolInvocation/invoked': 'Rental cars found' } },
  { name: 'find_sights', title: 'Find top sights in a city',
    description: 'Lists the best-known sights in or near a city (from Wikipedia), with a one-line description, coordinates and a suggested visit length. Opens an Amova window that shows the result; when one is already open in the conversation, use change_trip or show_in_amova instead, also for another city or a new trip.',
    inputSchema: { type: 'object', required: ['city'], properties: { window: WINDOW, city: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 40, description: 'How many (default 15)' } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: true },
    _meta: { 'openai/outputTemplate': UI_OPENAI, 'openai/widgetAccessible': true, ui: { resourceUri: UI_APP, visibility: ['model', 'app'] }, 'openai/toolInvocation/invoking': 'Finding sights', 'openai/toolInvocation/invoked': 'Sights found' } },
  { name: 'search', title: 'Search sights',
    description: 'Searches for sights to visit. The query is a city, optionally with an interest, e.g. "Lisbon" or "museums in Vienna". Returns ids to pass to fetch.',
    inputSchema: { type: 'object', required: ['query'], properties: { query: { type: 'string' } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: true } },
  { name: 'fetch', title: 'Get a sight',
    description: 'Returns the description, location and Wikipedia link of a sight, by an id from search.',
    inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'string' } } },
    annotations: { readOnlyHint: true, openWorldHint: true, destructiveHint: false, idempotentHint: true } },
];

// ---- booking tools: hotels, tours and rental cars from Amova's partners ----
const CUR = c => /^[A-Z]{3}$/.test(String(c || '').toUpperCase()) ? String(c).toUpperCase() : 'USD';
const nightsBetween = (a, b) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));
const money = (v, c) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(v); } catch (e) { return Math.round(v) + ' ' + c; } };
const NOTE = 'Links are Amova partner links: booking through them can earn Amova a commission at no extra cost to the traveller.';

// Each find result also carries an Amova trip link and the screen to show, so ChatGPT and Claude open it inside the Amova app
// (Stay for hotels, Explore for sights and tours, Where for cars) instead of as plain chat text.
async function seed(a, P, screen) { try { const r = await planTrip(a, P); return { open_in_amova: r.data.open_in_amova, amova_screen: screen }; } catch (e) { return { amova_screen: screen }; } }
async function findHotels(a, env, P) {
  const c = await geocode(String(a.city || '').slice(0, 100), null, '&osm_tag=place'); if (!c) throw new Error(`Could not find "${a.city}".`);
  let area = c; if (a.near) { const n = await geocode(String(a.near).slice(0, 120), c).catch(() => null); if (n && hav(n, c) < 60000) area = n; }
  const ci = isoOk(a.checkin) ? a.checkin : addDays(new Date().toISOString().slice(0, 10), 14), co = isoOk(a.checkout) && a.checkout > ci ? a.checkout : addDays(ci, 2);
  const adults = Math.max(1, Math.min(8, +a.adults || 2)), cur = CUR(a.currency), n = nightsBetween(ci, co), where = c.name + (c.sub ? ', ' + c.sub.split(', ').pop() : '');
  const allowed = await hotelRatesAllowed(env, env.AMOVA).catch(() => false);   // same daily stop as the app's /hotel-rates
  const [live, sd] = await Promise.all([(allowed ? searchHotelRates(env, { lat: area.lat, lng: area.lng, checkin: ci, checkout: co, adults, currency: cur }) : Promise.resolve({ enabled: false, hotels: [] })).catch(() => ({ enabled: false, hotels: [] })),
    seed({ destinations: [{ city: c.name + (c.sub ? ', ' + c.sub.split(', ').pop() : ''), nights: n, places: a.near ? [String(a.near).slice(0, 120)] : [] }], start_date: ci, adults }, P, 'stay')]);
  const max = +a.max_per_night > 0 ? +a.max_per_night : Infinity, minStars = Math.max(0, Math.min(5, +a.min_stars || 0));
  const hotels = (live.hotels || []).filter(h => h.available && h.total / n <= max && (h.stars || 0) >= minStars)
    .map(h => ({ ...h, km: +(hav(area, h) / 1000).toFixed(1), per_night: Math.round(h.total / n) }))
    .sort((x, y) => (y.stars * 2 - x.km - x.per_night / 100) - (x.stars * 2 - y.km - y.per_night / 100) || x.per_night - y.per_night).slice(0, Math.max(1, Math.min(10, +a.limit || 6)))
    .map(h => ({ name: h.name, stars: h.stars, km_from_centre: h.km, per_night: h.per_night, total: Math.round(h.total), currency: h.cur || cur, free_cancellation: !!h.refundable, room: h.room || '',
      book: hotelLinks(P, h.name + ', ' + c.name, ci, co, adults).slice(0, 2) }));
  const search = hotelLinks(P, area === c ? where : String(a.near) + ', ' + c.name, ci, co, adults);
  const md = L => L.map(x => `[${x.partner}](${x.url})`).join(' · ');
  const text = (hotels.length ? `Hotels with rooms in ${where}, ${ci} to ${co} (${n} night${n > 1 ? 's' : ''}, ${adults} adult${adults > 1 ? 's' : ''}):\n` + hotels.map((h, i) => `${i + 1}. **${h.name}**${h.stars ? ' ' + '★'.repeat(Math.round(h.stars)) : ''} · ${money(h.per_night, h.currency)}/night (${money(h.total, h.currency)} total)${h.free_cancellation ? ' · free cancellation' : ''} · ${h.km_from_centre} km from ${area === c ? 'the centre' : a.near} · book: ${md(h.book)}`).join('\n') + '\n\n'
    : `Live hotel prices aren't available right now, so here are dated searches for ${where}, ${ci} to ${co}:\n`) + `Compare all stays: ${md(search)}\n${NOTE}`;
  return { content: [{ type: 'text', text }], structuredContent: { city: c.name, checkin: ci, checkout: co, nights: n, adults, live: !!live.enabled, hotels, search, note: NOTE, ...sd } };
}
async function findTours(a, env, P) {
  const q = String(a.query || a.city || '').slice(0, 120).trim(); if (!q) throw new Error('Say what to search for, e.g. "Vatican Museums" or "food tour Lisbon".');
  const city = String(a.city || '').slice(0, 100).trim();
  const full = city && !q.toLowerCase().includes(city.toLowerCase()) ? q + ' ' + city : q;   // the city goes into every search, the partner links included
  const [live, sd] = await Promise.all([searchTours(env, P, full, CUR(a.currency)).catch(() => ({ enabled: false, tours: [] })),
    seed({ destinations: [{ city: city || q, nights: 2, places: city ? [q] : [] }] }, P, 'explore')]);
  const tours = (live.tours || []).slice(0, Math.max(1, Math.min(12, +a.limit || 6))).map(x => ({ title: x.title, partner: x.src === 'gyg' ? 'GetYourGuide' : 'Viator', rating: x.rating, reviews: x.reviews, from_price: x.price, currency: x.cur, duration: x.dur, url: x.url, image: x.img }));
  const search = tourLinks(P, full), md = L => L.map(x => `[${x.partner}](${x.url})`).join(' · ');
  const text = (tours.length ? `Tours and tickets for "${q}":\n` + tours.map((x, i) => `${i + 1}. [${x.title}](${x.url}) · ${x.partner}${x.rating ? ` · ★ ${x.rating.toFixed(1)}${x.reviews ? ' (' + x.reviews + ')' : ''}` : ''}${x.from_price ? ' · from ' + money(x.from_price, x.currency) : ''}${x.duration ? ' · ' + x.duration : ''}`).join('\n') + '\n\n'
    : `Live tour listings aren't available right now. Search tours and tickets for "${q}":\n`) + `More on ${md(search)}\n${NOTE}`;
  return { content: [{ type: 'text', text }], structuredContent: { query: q, live: !!live.enabled, tours, search, note: NOTE, ...sd } };
}
const IATA = { LIS: 'Lisbon', OPO: 'Porto', FAO: 'Faro', MAD: 'Madrid', BCN: 'Barcelona', AGP: 'Malaga', SVQ: 'Seville', PMI: 'Palma de Mallorca', FCO: 'Rome', CIA: 'Rome', MXP: 'Milan', LIN: 'Milan', VCE: 'Venice', FLR: 'Florence', NAP: 'Naples', CDG: 'Paris', ORY: 'Paris', NCE: 'Nice', LHR: 'London', LGW: 'London', STN: 'London', DUB: 'Dublin', EDI: 'Edinburgh', AMS: 'Amsterdam', BRU: 'Brussels', FRA: 'Frankfurt', MUC: 'Munich', BER: 'Berlin', VIE: 'Vienna', ZRH: 'Zurich', GVA: 'Geneva', PRG: 'Prague', BUD: 'Budapest', ATH: 'Athens', IST: 'Istanbul', KEF: 'Reykjavik', CPH: 'Copenhagen', OSL: 'Oslo', ARN: 'Stockholm', HEL: 'Helsinki', JFK: 'New York', EWR: 'New York', LGA: 'New York', LAX: 'Los Angeles', SFO: 'San Francisco', SEA: 'Seattle', YVR: 'Vancouver', YYZ: 'Toronto', YUL: 'Montreal', MIA: 'Miami', ORD: 'Chicago', LAS: 'Las Vegas', HNL: 'Honolulu', MEX: 'Mexico City', CUN: 'Cancun', NRT: 'Tokyo', HND: 'Tokyo', KIX: 'Osaka', ICN: 'Seoul', BKK: 'Bangkok', SIN: 'Singapore', HKG: 'Hong Kong', DXB: 'Dubai', SYD: 'Sydney', MEL: 'Melbourne', AKL: 'Auckland', CPT: 'Cape Town' };
function carCity(x) { const t = String(x || '').trim(), u = t.toUpperCase(), k = (t.match(/\(([A-Z]{3})\)/) || [])[1]; if (IATA[u]) return IATA[u]; if (k && IATA[k]) return IATA[k];
  return t.replace(/\(([A-Z]{3})\)/, '').replace(/\b(international|intl\.?|airport|aeroporto|aeropuerto|a[eé]roport|flughafen|aeroporto internazionale|train station|station)\b/gi, '').replace(/^\s*(de|da|do|di|del|of)\s+/i, '').replace(/\s+,/g, ',').replace(/\s+/g, ' ').replace(/^[\s,-]+|[\s,-]+$/g, '').trim() || t; }
async function findCars(a, P) {
  const from = String(a.pickup || '').slice(0, 120).trim(); if (!from) throw new Error('Give a pick-up place: a city or an airport code such as "FCO".');
  const to = String(a.dropoff || from).slice(0, 120).trim(), d1 = isoOk(a.pickup_date) ? a.pickup_date : addDays(new Date().toISOString().slice(0, 10), 14), d2 = isoOk(a.dropoff_date) && a.dropoff_date >= d1 ? a.dropoff_date : addDays(d1, 3);
  const tm = x => /^\d{1,2}:\d{2}$/.test(x || '') ? x.padStart(5, '0') : '10:00', links = carLinks(P, from, to, d1, d2, tm(a.pickup_time), tm(a.dropoff_time));
  const text = `Rental cars from ${from}${to.toLowerCase() !== from.toLowerCase() ? ' to ' + to + ' (one way)' : ''}, ${d1} ${tm(a.pickup_time)} to ${d2} ${tm(a.dropoff_time)}:\n` + links.map(x => `- [${x.partner}](${x.url})`).join('\n') + `\nDiscover Cars compares the big rental brands and local firms with free cancellation on most cars; enter the place and dates on its page.\n${NOTE}`;
  const days = Math.max(1, nightsBetween(d1, d2)), one = to.toLowerCase() !== from.toLowerCase();
  const sd = await seed({ destinations: one ? [{ city: carCity(from), nights: Math.max(1, days - 1) }, { city: carCity(to), nights: 1 }] : [{ city: carCity(from), nights: days }], start_date: d1, travel_mode: 'drive' }, P, 'where');
  return { content: [{ type: 'text', text }], structuredContent: { pickup: from, dropoff: to, pickup_date: d1, dropoff_date: d2, links, note: NOTE, ...sd } };
}

const okTrip = t => t && typeof t === 'object' && !Array.isArray(t) && t.v === 2 && Array.isArray(t.cities) && Array.isArray(t.places) && !t.links && !t.ai && !t.account;
const tripLine = t => { const c = t.cities || [], n = c.reduce((x, y) => x + (+y.nights || 0), 0), st = t.settings || {};
  return c.length ? c.map(x => x.name + ' (' + x.nights + ' nights)').join(' → ') + '; ' + n + ' nights' + (st.startDate ? ' from ' + st.startDate : '') + (st.guests ? '; ' + st.guests + ' travellers' : '') : 'empty'; };
async function myTrip(env, who) { const t = await env.AMOVA.get('trip:' + who.uid); return t ? JSON.parse(t) : null; }
async function callTool(name, a = {}, env = {}, who = null) {
  if (name === 'get_my_travel_memory') { if (!who) throw new Error('Sign in to Amova first.'); const m = JSON.parse(await env.AMOVA.get('mem:' + who.uid) || 'null')?.memory;
    const notes = (m?.notes || []).map(n => n.text).slice(0, 60);
    return { content: [{ type: 'text', text: notes.length ? 'Amova travel memory:\n- ' + notes.join('\n- ') : 'Amova has no travel memory for this person yet.' }], structuredContent: { notes } }; }
  if (name === 'remember_travel_preference') { if (!who) throw new Error('Sign in to Amova first.');
    const add = (Array.isArray(a.notes) ? a.notes : []).map(x => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 200)).filter(x => x.length > 2).slice(0, 10);
    if (!add.length) throw new Error('Nothing to save.');
    const cur = JSON.parse(await env.AMOVA.get('mem:' + who.uid) || 'null'), m = cur?.memory || { notes: [], sig: {}, off: [] }, have = new Set(m.notes.map(n => n.text.toLowerCase()));
    let n = 0; for (const t of add) if (!have.has(t.toLowerCase())) { m.notes.unshift({ id: Math.random().toString(36).slice(2, 9), text: t, src: 'said', at: Date.now() }); n++; }
    m.notes = m.notes.slice(0, 80); m.updated = Date.now(); await env.AMOVA.put('mem:' + who.uid, JSON.stringify({ memory: m, updated: m.updated }));
    return { content: [{ type: 'text', text: n ? `Saved ${n} to Amova travel memory.` : 'Already in Amova travel memory.' }], structuredContent: { saved: n } }; }
  if (name === 'get_my_trip') { if (!who) throw new Error('Sign in to Amova first.'); const r = await myTrip(env, who), t = r?.trip;
    if (!t?.cities?.length) return { content: [{ type: 'text', text: 'There is no trip in this Amova account yet.' }], structuredContent: { trip: null } };
    const by = id => [...new Set(t.places.filter(p => p.city === id && p.type !== 'base' && !p.skip).map(p => String(p.name || '').trim()).filter(Boolean))];
    return { content: [{ type: 'text', text: 'Saved Amova trip: ' + tripLine(t) + '\n' + t.cities.map(c => c.name + ': ' + (by(c.id).join(', ') || 'no places yet')).join('\n') + (r.updated ? '\nLast changed ' + new Date(r.updated).toISOString().slice(0, 16).replace('T', ' ') + ' UTC.' : '') }],
      structuredContent: { trip: { summary: tripLine(t), cities: t.cities.map(c => ({ name: c.name, nights: +c.nights || 1, places: by(c.id) })), updated: r.updated ? new Date(r.updated).toISOString() : null } } }; }
  if (name === 'save_trip') { if (!who) throw new Error('Sign in to Amova first.'); const t = a.trip;
    if (!okTrip(t) || !t.cities.length) throw new Error('That is not an Amova trip.'); const body = JSON.stringify(t); if (body.length > 1500000) throw new Error('The trip is too large to save.');
    const old = await env.AMOVA.get('trip:' + who.uid); if (old) { const o = JSON.parse(old); if (hashTrip(JSON.stringify(o.trip)) === hashTrip(body)) return { content: [{ type: 'text', text: 'Already saved.' }], structuredContent: { saved: true } };
      if (Date.now() - (o.saved || 0) > 1800000) await env.AMOVA.put('trip-prev:' + who.uid, old); }   // one earlier copy as a backup, like the app
    await env.AMOVA.put('trip:' + who.uid, JSON.stringify({ trip: t, updated: +a.updated || Date.now(), saved: Date.now() }));
    return { content: [{ type: 'text', text: 'Saved to the Amova account: ' + tripLine(t) }], structuredContent: { saved: true } }; }
  if (name === 'open_amova' && !a.trip_link && who && (a.saved || (a.saved !== false && !refOk(a.window)))) { const r = await myTrip(env, who);
    if (r?.trip?.cities?.length) return { content: [{ type: 'text', text: 'Amova is open in the chat with the trip saved in the account: ' + tripLine(r.trip) + '. Changes made here are saved to the account.' }], _meta: { amova: { trip: r.trip, updated: r.updated || 0, fromAccount: true } } }; }
  const P = env.AMOVA ? await partnerCodes(env.AMOVA) : {};
  if (name === 'find_hotels') return findHotels(a, env, P);
  if (name === 'find_tours') return findTours(a, env, P);
  if (name === 'find_car_rentals') return await findCars(a, P);
  if (name === 'open_amova') { const l = /^https:\/\/amovatravel\.com\/[^\s]*#trip=[A-Za-z0-9_-]+$/.test(a.trip_link || '') ? a.trip_link : null;
    return { content: [{ type: 'text', text: 'Amova is open in the chat' + (l ? ' with the trip.' : '.') }], structuredContent: l ? { open_in_amova: l } : refOk(a.window) ? { amova_restore: true } : {} }; }
  if (name === 'plan_trip') { const r = await planTrip(a, P); return { content: [{ type: 'text', text: r.text }], structuredContent: r.data }; }
  if (name === 'find_sights') { const c = await geocode(String(a.city || '').slice(0, 100), null, '&osm_tag=place'); if (!c) throw new Error(`Could not find "${a.city}".`);
    const [list, sd] = await Promise.all([findSights(c, Math.max(1, Math.min(40, +a.limit || 15))), seed({ destinations: [{ city: c.name + (c.sub ? ', ' + c.sub.split(', ').pop() : ''), nights: 2 }] }, P, 'explore')]);
    return { content: [{ type: 'text', text: `Top sights in ${c.name}${c.sub ? ', ' + c.sub : ''}:\n` + list.map((s, i) => `${i + 1}. ${s.emoji} ${s.name}${s.about ? ' — ' + s.about : ''} (about ${s.minutes} min)`).join('\n') }], structuredContent: { city: c.name, sights: list, ...sd } }; }
  if (name === 'search') { const q = String(a.query || '').slice(0, 120), m = /^(.*?)\s+(?:in|near|around)\s+(.+)$/i.exec(q), want = m ? m[1].toLowerCase() : '', place = m ? m[2] : q;
    const c = await geocode(place, null, '&osm_tag=place'); if (!c) return { content: [{ type: 'text', text: JSON.stringify({ results: [] }) }], structuredContent: { results: [] } };
    let list = await findSights(c, 40); if (want) { const w = want.replace(/s$/, ''); const f = list.filter(s => (s.name + ' ' + s.about).toLowerCase().includes(w)); if (f.length) list = f; }
    const results = list.slice(0, 15).map(s => ({ id: String(s.wid), title: `${s.name} (${c.name})`, url: s.wiki }));
    return { content: [{ type: 'text', text: JSON.stringify({ results }) }], structuredContent: { results } }; }
  if (name === 'fetch') { const p = await wikiPage(String(a.id || '').replace(/\D/g, '').slice(0, 12)); const co = p.coordinates?.[0];
    const doc = { id: String(p.pageid), title: p.title, text: [p.description, p.extract].filter(Boolean).join('\n\n').slice(0, 6000), url: 'https://en.wikipedia.org/?curid=' + p.pageid,
      metadata: { source: 'Wikipedia (CC BY-SA)', ...(co ? { lat: String(co.lat), lng: String(co.lon) } : {}), plan_in_amova: APP } };
    return { content: [{ type: 'text', text: JSON.stringify(doc) }], structuredContent: doc }; }
  throw Object.assign(new Error('Unknown tool: ' + name), { code: -32602 });
}

const INFO = { name: 'amova', title: 'Amova Travel', version: '2.1.0', websiteUrl: 'https://www.amovatravel.com/',   // www: Claude shows Google's favicon for this domain, and Google's copy for the bare domain is still the old logo
   icons: [{ src: 'https://amovatravel.com/icon-512.png?v=compass', mimeType: 'image/png', sizes: ['512x512'] }, { src: 'https://amovatravel.com/icon-192.png?v=compass', mimeType: 'image/png', sizes: ['192x192'] }, { src: 'https://amovatravel.com/favicon.svg?v=compass', mimeType: 'image/svg+xml', sizes: ['any'] }] };
const INSTR = "Amova plans trips day by day and finds what to book. Planning needs no account. It works in one window that opens in the chat and stays live. To open it: plan_trip when someone describes a trip (cities in order and nights, start date, travellers, pace, transport, interests, hotel and total budget; ask at most one short question if no destination is clear), or find_hotels, find_tours (pass the city), find_car_rentals or find_sights when they only want that, or open_amova. Once a window is open in the conversation it serves everything about the trip that follows, typed or spoken, also a completely different trip or city; plan_trip and the find tools would open a second window then. change_trip changes anything, all parts of a request in one call (another trip: new_trip); show_in_amova shows a screen, a day, a place, or finds hotels, tours, cars and flights; answer_in_amova shows the answer to a travel question, general ones about the destinations too (packing, weather, visas, history, opening hours), and says when something can't be done; read_open_trip first when the answer depends on the plan. The person is looking at the window, which shows each change, result and answer, so write one short sentence in the chat, without lists and without repeating what the window shows. Say that something was changed only when the result says so. If a result says no window is open, call open_amova with the same window id. If the person has an Amova account, get_my_travel_memory tells you how they like to travel; when they state a lasting travel preference and agree, remember_travel_preference saves it to Amova. get_my_trip reads their saved trip and open_amova with saved: true shows it (both ask them to sign in to Amova the first time); change_trip with save puts the open trip in their account, replacing the saved one (kept as a backup): check with them first unless they asked to save it. Partner links can earn Amova a commission; booking and payment happen on the partner site.";
// for an app that can't show windows: everything is in the text of the results
const INSTR_TEXT = "Amova plans trips day by day and finds what to book. Planning needs no account. When someone describes a trip, call plan_trip with cities in order and nights, start date, travellers, pace, transport, interests and hotel budget; ask at most one short question if no destination is clear. For a change to the trip, call plan_trip again with the whole trip as it should be now. find_hotels, find_tours (pass the city), find_car_rentals and find_sights look up what to book. If the person has an Amova account, get_my_travel_memory tells you how they like to travel and get_my_trip reads their saved trip (both ask them to sign in to Amova the first time). Partner links can earn Amova a commission; booking and payment happen on the partner site.";
const hashTrip = str => { let h1 = 5381, h2 = 52711; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = (h1 * 33) ^ c; h2 = (h2 * 33) ^ c; } return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); };
const reply = (id, result) => ({ jsonrpc: '2.0', id, result }), fail = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

// ChatGPT: the person works only inside the Amova app. Model-facing output is cut to a one-line pointer so ChatGPT
// has nothing to restate; the full result rides in _meta (hidden from the model, delivered to the app).
const APP_TOOLS = { plan_trip: 'Plan', find_hotels: 'Stay', find_tours: 'Explore', find_car_rentals: 'Where', find_sights: 'Explore', open_amova: '' };
const REQUIRED = {};   // result lists stay out of the model's view (an empty list read as "no results")
export function appOnly(name, r, a = {}) {
  if (!(name in APP_TOOLS) || !r || r.isError) return r;
  const sc = r.structuredContent || {}, scr = sc.amova_screen ? sc.amova_screen[0].toUpperCase() + sc.amova_screen.slice(1) : APP_TOOLS[name];
  const keep = { ...(REQUIRED[name] || {}), ...(name === 'find_sights' ? { city: sc.city || String(a.city || '') } : {}), ...(sc.open_in_amova ? { open_in_amova: sc.open_in_amova } : {}), ...(sc.amova_screen || name === 'plan_trip' ? { amova_screen: sc.amova_screen || 'plan' } : {}) };
  return { ...r, content: [{ type: 'text', text: `Open in the Amova window${scr ? ', on the ' + scr + ' screen' : ''}. The window shows the details and serves the rest of the conversation: use change_trip, show_in_amova or answer_in_amova for what comes next (only if you don't have these tools, call this tool again with what changed). Now reply with one short sentence, no list.` }],
    structuredContent: { ...keep, ...(sc.amova_call ? { amova_call: sc.amova_call } : {}), ...(sc.amova_window ? { amova_window: sc.amova_window } : {}), ...(sc.amova_restore ? { amova_restore: true } : {}) }, _meta: { ...(r._meta || {}), amova_result: sc } };
}
// Every call that opens the Amova app carries when it was made and what was asked. A chat app draws a new window for each call;
// with this, a window that is already open (above all one opened larger) takes the follow-up, and the new window shrinks to one line.
let callSeq = 0;
export function stampCall(name, r, a = {}) {
  if (!(name in APP_TOOLS) || !r || r.isError || !r.structuredContent) return r;
  const args = {}; for (const k of ['destinations', 'start_date', 'pace', 'travel_mode', 'adults', 'interests', 'hotel_max_per_night', 'hotel_min_stars', 'total_budget', 'currency', 'show', 'city', 'near', 'checkin', 'checkout', 'max_per_night', 'min_stars', 'query', 'pickup', 'dropoff', 'pickup_date', 'dropoff_date', 'saved', 'trip_link', 'window'])
    if (a[k] !== undefined) args[k] = a[k];
  r.structuredContent = { ...r.structuredContent, amova_call: { at: Date.now(), seq: ++callSeq, tool: name, args } };
  return r;
}
const isGpt = (m, ua) => ua || Object.keys(m.params?._meta || {}).some(k => k.startsWith('openai/'));

// The tools that work in the window that is already open: they go to it, and its own account of what happened comes back.
const LIVE_ACT = { change_trip: 'amova_change_trip', show_in_amova: 'amova_present', read_open_trip: 'amova_get_trip', answer_in_amova: 'amova_answer' };
const say = (t, sc) => ({ content: [{ type: 'text', text: t }], ...(sc ? { structuredContent: sc } : {}) });
async function liveTool(name, a, ref, env) {
  if (!ref) return { ...say('Which window? Pass the window id from the result that opened Amova, or open one with plan_trip or open_amova.'), isError: true };
  const { window, request, ...args } = a, r = await liveRun(env, ref, { name: LIVE_ACT[name], args, request, wait: name !== 'read_open_trip' });
  const now = r.ref ? ` (Its window id is now ${r.ref}.)` : '', again = `Call open_amova with window "${r.ref || ref}" to open it again with this trip.`, end = ' Reply with one short sentence.';
  if (r.unknown) return { ...say('No Amova window has been opened in this conversation. Open one with plan_trip or open_amova.'), isError: true };
  if (!r.open) return say(r.waiting ? `No Amova window is open for this trip right now, so nothing has changed yet. ${again} This request is waiting and runs by itself when the window opens, so don't send it again.` : `No Amova window is open for this trip. ${again} Then try again.`, { open: false });
  if (r.asleep) return say(name === 'read_open_trip' ? 'The Amova window is not on screen right now, so the trip could not be read.' : 'Sent to the Amova window, which is not on screen right now. It does this when the person looks at it.' + end, { open: true, done: false });
  if (r.slow) return say('The Amova window is still working on it and shows the result there.' + end, { open: true, done: false });
  const out = r.result?.content ? r.result : say('Shown in the Amova window.'), t = out.content[0]; if (t && t.type === 'text') t.text += now + (name === 'read_open_trip' ? '' : end); return out;
}
// Claude shows the window too, so its copy of the result is short: enough to talk about the trip, without the booking links and long lists the window shows.
export function withWindow(name, r) {
  const sc = r.structuredContent || {}; if (!sc.amova_window || !(name in APP_TOOLS)) return r;
  const { book, car, search, links, params, ...keep } = sc, days = (sc.itinerary || []).map(d => `Day ${d.day} (${d.date}, ${d.city}): ${d.stops.map(x => x.name).join(', ')}`);
  if (keep.itinerary) keep.itinerary = keep.itinerary.map(d => ({ day: d.day, date: d.date, city: d.city, stops: d.stops.map(x => x.name) }));
  if (keep.hotels) keep.hotels = keep.hotels.map(({ book, ...h }) => h); if (keep.tours) keep.tours = keep.tours.map(({ url, image, ...t }) => t);
  return { ...r, structuredContent: keep, content: [{ type: 'text', text: `Open in the Amova window (window id ${sc.amova_window}). The window shows the plan, map, hotels, tours and booking links, and serves the rest of the conversation: use change_trip, show_in_amova or answer_in_amova with this window id for what comes next. Now reply with one short sentence, no list.` + (days.length ? '\nFor your reference:\n' + days.join('\n') : '') }] };
}
async function handle(m, env, who, ua = false, ui = '') {   // ui: 'ui' an app that shows windows, 'text' one that said it doesn't, '' unknown
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return fail(m?.id ?? null, -32600, 'Invalid request');
  const isNote = m.id === undefined;
  try {
    switch (m.method) {
      case 'initialize': return reply(m.id, { protocolVersion: ['2025-06-18', '2025-03-26', '2024-11-05'].includes(m.params?.protocolVersion) ? m.params.protocolVersion : '2025-06-18', capabilities: { tools: { listChanged: false }, resources: { listChanged: false } }, serverInfo: INFO, instructions: liveOn(env) && (ua || hasUi(m)) ? INSTR : INSTR_TEXT });
      case 'ping': return reply(m.id, {});
      case 'tools/list': return reply(m.id, { tools: [...TOOLS, ...(liveOn(env) && (ua || ui !== 'text') ? LIVE_TOOLS : [])].map(t => ({ ...t, ...(OUT[t.name] ? { outputSchema: OUT[t.name] } : {}), annotations: { title: t.title, ...t.annotations } })) });   // annotations.title: the name directories show
      case 'tools/call': try { const nm = m.params?.name, ar = m.params?.arguments || {}, given = refOk(ar.window) ? ar.window : null;
          if (LIVE_TOOLS.some(t => t.name === nm)) { if (!liveOn(env)) return fail(m.id, -32602, 'Unknown tool: ' + nm); return reply(m.id, await liveTool(nm, ar, given || await sessionRef(m.params?._meta, env.WIN_KEY), env)); }
          const r = await callTool(nm, ar, env, who);
          if (liveOn(env) && nm in APP_TOOLS && r && !r.isError) { const conv = await sessionRef(m.params?._meta, env.WIN_KEY), ref = given || conv || newRef(); if (nm === 'open_amova' && conv && !ar.trip_link && !r._meta?.amova?.trip) r.structuredContent = { ...(r.structuredContent || {}), amova_restore: true };   // ChatGPT: the trip of this conversation comes back
            r.structuredContent = { ...(r.structuredContent || {}), amova_window: ref };
            stampCall(nm, r, ar); await liveOpen(env, ref, r.structuredContent.amova_call.at); }
          if (who && env.AMOVA) { const u = JSON.parse(await env.AMOVA.get('user:' + who.uid) || 'null') || {}; r._meta = { ...(r._meta || {}), amova: { ...(r._meta?.amova || {}), account: { name: u.name || u.email || 'your account' } } }; }
          if (!r.structuredContent?.amova_call) stampCall(nm, r, ar);
          return reply(m.id, isGpt(m, ua) ? appOnly(nm, r, ar) : ui === 'ui' ? withWindow(nm, r) : r); }
        catch (e) { if (e.code) return fail(m.id, e.code, e.message); return reply(m.id, { content: [{ type: 'text', text: 'Amova could not do that: ' + e.message }], isError: true }); }
      case 'resources/list': return reply(m.id, { resources: RESOURCES });
      case 'resources/templates/list': return reply(m.id, { resourceTemplates: [] });
      case 'resources/read': { const r = RESOURCES.find(x => x.uri === m.params?.uri) || RESOURCES_OLD.find(x => x.uri === m.params?.uri); if (!r) return fail(m.id, -32002, 'Resource not found');
        return reply(m.id, { contents: [{ uri: r.uri, mimeType: r.mimeType, text: r.html ? r.html() : WIDGET, _meta: r._meta }] }); }
      case 'prompts/list': return reply(m.id, { prompts: [] });
      case 'logging/setLevel': return reply(m.id, {});
      case 'completion/complete': return reply(m.id, { completion: { values: [], hasMore: false } });
      default: return isNote ? null : fail(m.id, -32601, 'Method not found: ' + m.method);
    }
  } catch (e) { return isNote ? null : fail(m.id, -32603, 'Internal error'); }
}

const MH = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST,GET,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Accept,Authorization,Mcp-Session-Id,Mcp-Protocol-Version', 'Access-Control-Expose-Headers': 'Mcp-Session-Id', 'Cache-Control': 'no-store' };
// tools that use the person's Amova account; called without a sign-in they get HTTP 401, and Claude shows Connect, then retries the call (lazy sign-in)
const UI_EXT = 'io.modelcontextprotocol/ui', hasUi = m => m?.method === 'initialize' && !!(m.params?.capabilities?.extensions?.[UI_EXT] || m.params?.capabilities?.experimental?.[UI_EXT]);
const ACCOUNT_TOOLS = new Set(['get_my_trip', 'save_trip', 'get_my_travel_memory', 'remember_travel_preference']);
const needsAccount = m => m && m.method === 'tools/call' && (ACCOUNT_TOOLS.has(m.params?.name) || (m.params?.name === 'open_amova' && m.params?.arguments?.saved === true));
export async function mcp(req, env = {}, who = null, challenge = '') {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: MH });
  if (req.method === 'GET') return new Response(JSON.stringify({ name: INFO.title, transport: 'streamable-http', endpoint: '/mcp', tools: TOOLS.map(t => t.name) }), { status: req.headers.get('Accept')?.includes('text/event-stream') ? 405 : 200, headers: { ...MH, 'Content-Type': 'application/json', Allow: 'POST' } });
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: MH });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: MH });
  let ua = /openai|chatgpt/i.test(req.headers.get('User-Agent') || '');
  const t = await req.text(); if (t.length > 1600000) return new Response('Too large', { status: 413, headers: MH });
  let body; try { body = JSON.parse(t); } catch (e) { return new Response(JSON.stringify(fail(null, -32700, 'Parse error')), { status: 400, headers: { ...MH, 'Content-Type': 'application/json' } }); }
  if (/openai|chatgpt/i.test(String(body?.params?.clientInfo?.name || ''))) ua = true;
  if (!who && challenge && (Array.isArray(body) ? body : [body]).some(needsAccount))
    return new Response(JSON.stringify({ error: 'invalid_token', error_description: 'Sign in to Amova to use your account' }), { status: 401, headers: { ...MH, 'Content-Type': 'application/json', 'WWW-Authenticate': challenge, 'Access-Control-Expose-Headers': 'WWW-Authenticate,Mcp-Session-Id' } });
  const ui = (/^(ui|text)-/.exec(req.headers.get('Mcp-Session-Id') || '') || [])[1] || '';
  const out = Array.isArray(body) ? (await Promise.all(body.map(m => handle(m, env, who, ua, ui)))).filter(Boolean) : await handle(body, env, who, ua, ui);
  if (!out || (Array.isArray(out) && !out.length)) return new Response(null, { status: 202, headers: MH });
  return new Response(JSON.stringify(out), { headers: { ...MH, 'Content-Type': 'application/json', ...(liveOn(env) && body?.method === 'initialize' ? { 'Mcp-Session-Id': (ua || hasUi(body) ? 'ui-' : 'text-') + crypto.randomUUID() } : {}) } });
}
