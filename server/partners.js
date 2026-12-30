// Amova's booking partners on the server: the same affiliate links the app builds (so hotels, tours and car rentals
// recommended by the AI connector earn a commission too), plus the live tour and hotel searches behind /tours and /hotel-rates.
// Partner codes are public (the owner saves them in the dashboard, KV cfg:partners); API keys are Cloudflare secrets.
import { sharedGet, sharedAdd } from './edgecache.js';

const TP_DEFAULT = { marker: '815320', trs: '610013', klook: '4110', tiqets: '2074' };   // Travelpayouts programs approved 13 Dec 2026 (public codes); trs = the amovatravel project
const TP_CAMPAIGN = { klook: '137', tiqets: '89' };   // Travelpayouts brand ids, as in the links its own link builder makes (checked 22 Dec 2026)
export async function partnerCodes(kv) { try { const P = JSON.parse(await kv.get('cfg:partners') || '{}') || {}; P.tp = { ...TP_DEFAULT, ...(P.tp || {}) }; return P; } catch (e) { return { tp: { ...TP_DEFAULT } }; } }

// Same rules as aff() in src/app.html: no code = a plain link, no commission.
export function affLink(P, brand, url) { try {
  const b = P.booking || {}, e = P.expedia || {}, t = P.trip || {}, v = P.viator || {}, tp = P.tp || {};
  if (brand === 'booking' && b.awinaffid && b.awinmid) return `https://www.awin1.com/cread.php?awinmid=${b.awinmid}&awinaffid=${b.awinaffid}&ued=${encodeURIComponent(url)}`;
  const ec = brand === 'hotels' ? (P.hotels || {}) : e;   // Expedia and Hotels.com each have their own camref + creativeref (Expedia Group link builder)
  if ((brand === 'expedia' || brand === 'hotels') && ec.camref) return `${new URL(url).origin}/affiliate?${brand === 'expedia' ? 'siteid=1&' : ''}landingPage=${encodeURIComponent(url)}&camref=${ec.camref}${ec.creativeref ? '&creativeref=' + ec.creativeref : ''}`;
  const u = new URL(url);
  if (brand === 'booking' && b.aid) { u.searchParams.set('aid', b.aid); u.searchParams.set('label', 'amova-ai'); }
  if ((brand === 'expedia' || brand === 'hotels') && e.params) new URLSearchParams(e.params.replace(/^[?&]/, '')).forEach((val, k) => u.searchParams.set(k, val));
  if (brand === 'trip' && t.allianceid && t.sid) { u.searchParams.set('Allianceid', t.allianceid); u.searchParams.set('SID', t.sid); u.searchParams.set('trip_sub1', 'amova-ai'); return u.toString(); }
  if (brand === 'dcars' && P.dcars?.aid) u.searchParams.set('a_aid', P.dcars.aid);
  if (brand === 'viator' && v.pid) { u.searchParams.set('pid', v.pid); u.searchParams.set('mcid', v.mcid || '42383'); u.searchParams.set('medium', 'link'); }
  if (brand === 'gyg' && P.gyg?.pid) { u.searchParams.set('partner_id', P.gyg.pid); u.searchParams.set('utm_medium', 'online_publisher'); }
  if (['trip', 'klook', 'tiqets'].includes(brand) && tp.marker && tp[brand]) return `https://tp.media/r?${TP_CAMPAIGN[brand] ? 'campaign_id=' + TP_CAMPAIGN[brand] + '&' : ''}marker=${tp.marker}&p=${tp[brand]}${tp.trs ? '&trs=' + tp.trs : ''}&u=${encodeURIComponent(u.toString())}`;
  return u.toString(); } catch (e) { return url; } }

const isoOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d));
const us = d => d ? d.slice(5, 7) + '/' + d.slice(8, 10) + '/' + d.slice(0, 4) : '';

// "Where to stay" links: Booking.com, Expedia, Hotels.com, dated when dates are known. Trip.com is left out, as in the app: a city name in its link opens "0 properties" (site test, Dec 29)
export function hotelLinks(P, place, checkin, checkout, adults = 2) {
  const q = encodeURIComponent(place), ci = isoOk(checkin) ? checkin : '', co = isoOk(checkout) ? checkout : '', ad = Math.max(1, Math.min(8, +adults || 2));
  return [
    { partner: 'Booking.com', url: affLink(P, 'booking', `https://www.booking.com/searchresults.html?ss=${q}${ci ? '&checkin=' + ci : ''}${co ? '&checkout=' + co : ''}&group_adults=${ad}&no_rooms=1`) },
    { partner: 'Expedia', url: affLink(P, 'expedia', `https://www.expedia.com/Hotel-Search?destination=${q}${ci ? '&startDate=' + ci : ''}${co ? '&endDate=' + co : ''}&adults=${ad}&rooms=1`) },
    { partner: 'Hotels.com', url: affLink(P, 'hotels', `https://www.hotels.com/Hotel-Search?destination=${q}${ci ? '&startDate=' + ci : ''}${co ? '&endDate=' + co : ''}&adults=${ad}&rooms=1`) }];
}
export function tourLinks(P, q) { const t = encodeURIComponent(q);
  return [{ partner: 'Viator', url: affLink(P, 'viator', `https://www.viator.com/searchResults/all?text=${t}`) }, { partner: 'GetYourGuide', url: affLink(P, 'gyg', `https://www.getyourguide.com/s/?q=${t}`) },
    { partner: 'Tiqets', url: affLink(P, 'tiqets', `https://www.tiqets.com/en/search?q=${t}`) }, { partner: 'Klook', url: affLink(P, 'klook', `https://www.klook.com/search/result/?query=${t}`) }]; }
export function carLinks(P, from, to, d1, d2, t1 = '10:00', t2 = '10:00') {
  const oneWay = to && to.toLowerCase() !== from.toLowerCase(), a = d1 && isoOk(d1) ? d1 : '', b = d2 && isoOk(d2) ? d2 : '';
  const at = t => { const h = +String(t).split(':')[0] || 10; return (h % 12 || 12) + '00' + (h < 12 ? 'AM' : 'PM'); };
  return [
    { partner: 'Discover Cars', url: affLink(P, 'dcars', 'https://www.discovercars.com/') },   // its search address needs Discover Cars' own place numbers: a made-up search opened "Page not found"
    { partner: 'Expedia', url: affLink(P, 'expedia', `https://www.expedia.com/carsearch?locn=${encodeURIComponent(from)}${oneWay ? '&loc2=' + encodeURIComponent(to) : ''}${a ? '&date1=' + us(a) + '&time1=' + at(t1) : ''}${b ? '&date2=' + us(b) + '&time2=' + at(t2) : ''}`) }];
}

const dur = m => m ? (m >= 60 ? Math.round(m / 60 * 10) / 10 + ' h' : Math.round(m) + ' min') : '';
// Live tours and tickets (Viator and GetYourGuide partner APIs), alternating the two. { enabled, tours, attribution, error? }
// Where a tour runs, read from the partner's own page address: viator.com/tours/Lisbon/…, getyourguide.com/lisbon-l42/…
const plain = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function tourPlace(url) { let u; try { u = new URL(url); } catch (e) { return ''; }
  const m = /(^|\.)viator\.com$/.test(u.hostname) ? /\/tours\/([^/]+)\//.exec(u.pathname) : /(^|\.)getyourguide\.\w+$/.test(u.hostname) ? /^\/(?:[a-z]{2}-[a-z]{2}\/)?([^/]+)-l\d+\//.exec(u.pathname) : null;
  let d = ''; try { d = m ? decodeURIComponent(m[1]) : ''; } catch (e) {} return plain(d).replace(/ city$/, ''); }
// Tours that run in another city go (a Porto food tour search also returned a Lisbon tour), but only when most of the partner's list runs where the search asked: partners file some places under a bigger neighbour (Sintra under Lisbon),
// so a single odd match must not empty the list. A tour that names the place in its title always stays.
export function inCity(tours, q) { const Q = ' ' + plain(q) + ' ', known = tours.filter(t => tourPlace(t.url)), here = known.filter(t => Q.includes(' ' + tourPlace(t.url) + ' ')), names = [...new Set(here.map(t => tourPlace(t.url)))];
  return here.length && here.length * 2 >= known.length ? tours.filter(t => !tourPlace(t.url) || here.includes(t) || names.some(n => (' ' + plain(t.title) + ' ').includes(' ' + n + ' '))) : tours; }
export async function searchTours(env, P, q, cur = 'USD') {
  if (!env.VIATOR_KEY && !env.GYG_KEY) return { enabled: false, tours: [] };
  const errs = [];
  const viator = async () => { if (!env.VIATOR_KEY) return [];
    const r = await fetch('https://api.viator.com/partner/search/freetext', { method: 'POST', headers: { 'exp-api-key': env.VIATOR_KEY, Accept: 'application/json;version=2.0', 'Accept-Language': 'en-US', 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchTerm: q, currency: cur, searchTypes: [{ searchType: 'PRODUCTS', pagination: { start: 1, count: 8 } }] }) });
    if (!r.ok) { errs.push('viator ' + r.status); return []; } const j = await r.json();
    return (j.products?.results || []).map(x => ({ src: 'viator', code: x.productCode, title: String(x.title || '').slice(0, 140), url: x.productUrl ? affLink(P, 'viator', x.productUrl) : '', img: (x.images?.[0]?.variants || []).sort((a, b) => Math.abs(a.width - 240) - Math.abs(b.width - 240))[0]?.url || '',
      rating: +x.reviews?.combinedAverageRating || 0, reviews: +x.reviews?.totalReviews || 0, price: +x.pricing?.summary?.fromPrice || 0, cur: x.pricing?.currency || cur, dur: dur(x.duration?.fixedDurationInMinutes) })).filter(t => t.url && t.title); };
  const gyg = async () => { if (!env.GYG_KEY) return [];
    const r = await fetch(`https://api.getyourguide.com/1/tours?q=${encodeURIComponent(q)}&cnt_language=en&currency=${cur}&limit=8&sortfield=popularity&sortdirection=DESC`, { headers: { 'X-ACCESS-TOKEN': env.GYG_KEY, Accept: 'application/json' } });
    if (!r.ok) { errs.push('gyg ' + r.status); return []; } const j = await r.json();
    return (j.data?.tours || []).map(x => ({ src: 'gyg', code: String(x.tour_id || ''), title: String(x.title || '').slice(0, 140), url: x.url ? affLink(P, 'gyg', x.url) : '', img: String(x.pictures?.[0]?.url || '').replace('[format_id]', '21'),
      rating: +x.overall_rating || 0, reviews: +x.number_of_ratings || 0, price: +x.price?.values?.amount || 0, cur: x.price?.values?.currency || cur,
      dur: dur(x.durations?.[0] ? (x.durations[0].unit === 'hour' ? x.durations[0].duration * 60 : x.durations[0].unit === 'day' ? x.durations[0].duration * 1440 : x.durations[0].duration) : 0) })).filter(t => t.url && t.title); };
  const [a, b] = await Promise.all([viator().catch(() => (errs.push('viator'), [])), gyg().catch(() => (errs.push('gyg'), []))]);
  // AT-27: rank by a review-weighted rating (a 4.9 from 8 reviews doesn't beat a 4.7 from 20,000), no airport transfers, at least 100 reviews for the top three
  const NOT_TOUR = /\b(transfer|airport|shuttle|private car|chauffeur|limousine|taxi|pick-?up service|sim card|esim|luggage storage)\b/i;
  const bayes = t => (t.rating * t.reviews + 4.4 * 150) / (t.reviews + 150);
  const pool = inCity(a, q).concat(inCity(b, q)).filter(t => !NOT_TOUR.test(t.title)).sort((x, y) => bayes(y) - bayes(x));
  const top = pool.filter(t => t.reviews >= 100).slice(0, 3), tours = top.concat(pool.filter(t => !top.includes(t)));
  const by = [a.length && 'Viator', b.length && 'GetYourGuide'].filter(Boolean);
  return { enabled: true, tours, attribution: by.length ? 'Tours from ' + by.join(' and ') : '', ...(errs.length ? { error: errs.join(', ') } : {}) };
}

// Daily stop on live hotel-price searches, shared by the app (/hotel-rates) and the AI connector (find_hotels).
// Nuitée's free use assumes about 5,000 searches per booking, so 150 a day keeps a month under 5,000 even with one booking.
export const HOTEL_RATES_DAILY_DEFAULT = 150;
// Counted in the edge cache (edgecache.js), with each server copy adding its searches to a KV total every 10th search, so the stop holds across
// data centres (within about 9 searches per other busy server copy) for about 15 KV writes a day at full use (the free plan has 1,000). KV is still read for a count kept there before 31 Dec 2026.
export async function hotelRatesAllowed(env, kv, later = p => p) {
  if (!env.LITEAPI_KEY || !kv) return true;   // no key: no paid-plan search happens, nothing to count
  const dk = 'hrday:' + new Date().toISOString().slice(0, 10), used = Math.max(await sharedGet(kv, dk), +(await kv.get(dk) || 0)), cap = +env.HOTEL_RATES_DAILY || HOTEL_RATES_DAILY_DEFAULT;
  if (used >= cap) return false;
  await later(sharedAdd(kv, dk, used, 172800, 10));
  return true;
}

// Live hotel prices near a point (LiteAPI). { enabled, currency, hotels: [{ name, lat, lng, stars, available, total, cur, refundable, room }] }
export async function searchHotelRates(env, { lat, lng, checkin, checkout, adults = 2, currency = 'USD', country = '' }) {
  if (!env.LITEAPI_KEY) return { enabled: false, hotels: [] };
  const L = 'https://api.liteapi.travel/v3.0', H = { 'X-API-Key': env.LITEAPI_KEY, accept: 'application/json', 'content-type': 'application/json' };
  const near = await (await fetch(`${L}/data/hotels?latitude=${(+lat).toFixed(5)}&longitude=${(+lng).toFixed(5)}&radius=2500&limit=60`, { headers: H })).json();
  const hotels = (near.data || []).filter(h => h.id && h.name), out = { enabled: true, currency, hotels: [] };
  if (!hotels.length) return out;
  const r = await (await fetch(`${L}/hotels/rates`, { method: 'POST', headers: H, body: JSON.stringify({ hotelIds: hotels.map(h => h.id), checkin, checkout, currency, guestNationality: /^[A-Z]{2}$/.test(country || '') ? country : 'CA', occupancies: [{ adults }], timeout: 8 }) })).json();
  const price = new Map();
  for (const x of r.data || []) { let best = null;
    for (const rt of x.roomTypes || []) { const a = +(rt.offerRetailRate?.amount ?? rt.rates?.[0]?.retailRate?.total?.[0]?.amount); if (!(a > 0)) continue;
      if (!best || a < best.total) best = { total: a, cur: rt.offerRetailRate?.currency || rt.rates?.[0]?.retailRate?.total?.[0]?.currency || currency, refundable: (rt.rates || []).some(z => z.cancellationPolicies?.refundableTag === 'RFN'), room: rt.rates?.[0]?.name || '' }; }
    if (best) price.set(x.hotelId, best); }
  out.hotels = hotels.map(h => ({ name: h.name, lat: +h.latitude, lng: +h.longitude, stars: +h.stars || 0, ...(hotelPic(h) ? { img: hotelPic(h) } : {}), ...(price.has(h.id) ? { available: true, ...price.get(h.id) } : { available: false }) }));
  return out;
}

// A hotel's own photo from LiteAPI's hotel list (https only).
export const hotelPic = h => { const u = h.main_photo || h.thumbnail || ''; return /^https:\/\//.test(u) ? u : ''; };

// Photos of the hotels near a point (LiteAPI hotel list only: no prices, so it never counts toward the daily price-search stop).
export async function searchHotelPhotos(env, { lat, lng }) {
  if (!env.LITEAPI_KEY) return { enabled: false, hotels: [] };
  const r = await fetch(`https://api.liteapi.travel/v3.0/data/hotels?latitude=${(+lat).toFixed(4)}&longitude=${(+lng).toFixed(4)}&radius=1500&limit=300`, { headers: { 'X-API-Key': env.LITEAPI_KEY, accept: 'application/json' } });
  if (!r.ok) return { enabled: true, hotels: [], error: 'hotel list ' + r.status };
  const j = await r.json();
  return { enabled: true, hotels: (j.data || []).filter(h => h.name && hotelPic(h)).map(h => ({ name: h.name, lat: +h.latitude, lng: +h.longitude, stars: +h.stars || 0, img: hotelPic(h) })) };
}

// A hotel's description and what its guests say (LiteAPI hotel content + reviews: free content endpoints, no prices, so never a price search).
// Real reviews only: the summary (pros, cons, scores by category) is LiteAPI's own analysis of the hotel's latest guest reviews.
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const c = s.slice(0, n), k = Math.max(c.lastIndexOf('. '), c.lastIndexOf('! ')); return (k > n * 0.5 ? c.slice(0, k + 1) : c.replace(/\s+\S*$/, '') + '…'); };
const untag = s => String(s || '').replace(/<p>\s*<(strong|b)>[^<]{1,60}<\/\1>\s*/gi, '<p>').replace(/<\/(p|li|h\d)>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const GENERIC = new Set(['hotel', 'hotels', 'albergo', 'hostel', 'hostal', 'pension', 'pensione', 'residencial', 'residence', 'guest', 'house', 'guesthouse', 'apartments', 'apartment', 'apartamentos', 'suites', 'suite', 'boutique', 'resort', 'inn', 'rooms', 'the', 'and', 'del', 'della', 'dei', 'das', 'dos', 'de', 'la', 'le', 'il', 'el', 'by', 'bnb']);
const words = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 1 && !GENERIC.has(w));
// the same hotel: most of the distinctive words of the shorter name appear in the other, and it is close by. Never a neighbour picked by place alone.
export function sameHotel(a, b) { const A = words(a), B = words(b); if (!A.length || !B.length) return false; const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  const hit = s.filter(w => l.includes(w)).length; return hit >= Math.max(1, Math.ceil(s.length * 0.6)) && (s.length > 1 || (s[0].length > 3 && l.length <= 3)); }   // a one-word name ("Roma") matches only a short name
const srcName = s => { s = clip(s || '', 30); return /^nuit/i.test(s) ? 'Nuitée' : s ? s[0].toUpperCase() + s.slice(1) : ''; };
export function pickHotel(list, { lat, lng, name }) {
  const d = h => { const dy = (+h.latitude - lat) * 111320, dx = (+h.longitude - lng) * 111320 * Math.cos(lat * Math.PI / 180); return Math.hypot(dx, dy); };
  return (list || []).filter(h => h.id && h.name && d(h) < 350 && sameHotel(h.name, name)).sort((a, b) => d(a) - d(b))[0] || null;
}
export async function hotelInfo(env, { lat, lng, name }) {
  if (!env.LITEAPI_KEY) return { enabled: false };
  const L = 'https://api.liteapi.travel/v3.0', H = { 'X-API-Key': env.LITEAPI_KEY, accept: 'application/json' };
  const at = `${L}/data/hotels?latitude=${(+lat).toFixed(5)}&longitude=${(+lng).toFixed(5)}&radius=1000`;   // LiteAPI's smallest radius is 1,000 m
  let h = null;
  for (const u of [name ? `${at}&limit=20&hotelName=${encodeURIComponent(name)}` : '', `${at}&limit=200`].filter(Boolean)) {
    const near = await fetch(u, { headers: H }); if (!near.ok) return { enabled: true, found: false, error: 'hotel list ' + near.status };
    h = pickHotel((await near.json()).data, { lat: +lat, lng: +lng, name }); if (h) break; }
  if (!h) return { enabled: true, found: false };
  const [dr, rr] = await Promise.all([
    fetch(`${L}/data/hotel?hotelId=${encodeURIComponent(h.id)}&timeout=6`, { headers: H }).then(r => r.ok ? r.json() : {}).catch(() => ({})),
    fetch(`${L}/data/reviews?hotelId=${encodeURIComponent(h.id)}&limit=40&getSentiment=true&timeout=8`, { headers: H }).then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
  const d = dr.data || {}, sa = rr.sentimentAnalysis || rr.data?.sentimentAnalysis || d.sentiment_analysis || null;
  const revs = (Array.isArray(rr.data) ? rr.data : []).filter(v => (v.pros || v.headline) && String(v.pros || v.headline).length > 15)
    .sort((a, b) => (String(b.language || '').toLowerCase().startsWith('en') ? 1 : 0) - (String(a.language || '').toLowerCase().startsWith('en') ? 1 : 0));   // English reviews first
  const list = s => (Array.isArray(s) ? s : []).map(x => clip(typeof x === 'string' ? x : x?.text || x?.name || '', 140)).filter(Boolean).slice(0, 4);
  return { enabled: true, found: true, name: d.name || h.name,
    about: clip(untag(d.hotelDescription || d.description || ''), 520),
    rating: +d.rating || +h.rating || 0, reviewCount: +d.reviewCount || +h.reviewCount || 0,
    summary: sa ? { pros: list(sa.pros), cons: list(sa.cons), categories: (sa.categories || []).filter(c => c?.name && +c.rating).slice(0, 6).map(c => ({ name: String(c.name).slice(0, 30), rating: Math.round(+c.rating * 10) / 10 })) } : null,
    reviews: revs.slice(0, 2).map(v => ({ text: clip(v.pros || v.headline, 220), who: clip(v.name || 'A guest', 40), country: String(v.country || '').slice(0, 4).toUpperCase(), score: +v.averageScore || 0, date: String(v.date || '').slice(0, 10), source: srcName(v.source) })) };
}
