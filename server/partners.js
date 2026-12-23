// Amova's booking partners on the server: the same affiliate links the app builds (so hotels, tours and car rentals
// recommended by the AI connector earn a commission too), plus the live tour and hotel searches behind /tours and /hotel-rates.
// Partner codes are public (the owner saves them in the dashboard, KV cfg:partners); API keys are Cloudflare secrets.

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

// "Where to stay" links: Booking.com, Expedia, Hotels.com, Trip.com, dated when dates are known
export function hotelLinks(P, place, checkin, checkout, adults = 2) {
  const q = encodeURIComponent(place), ci = isoOk(checkin) ? checkin : '', co = isoOk(checkout) ? checkout : '', ad = Math.max(1, Math.min(8, +adults || 2));
  return [
    { partner: 'Booking.com', url: affLink(P, 'booking', `https://www.booking.com/searchresults.html?ss=${q}${ci ? '&checkin=' + ci : ''}${co ? '&checkout=' + co : ''}&group_adults=${ad}&no_rooms=1`) },
    { partner: 'Expedia', url: affLink(P, 'expedia', `https://www.expedia.com/Hotel-Search?destination=${q}${ci ? '&startDate=' + ci : ''}${co ? '&endDate=' + co : ''}&adults=${ad}&rooms=1`) },
    { partner: 'Hotels.com', url: affLink(P, 'hotels', `https://www.hotels.com/Hotel-Search?destination=${q}${ci ? '&startDate=' + ci : ''}${co ? '&endDate=' + co : ''}&adults=${ad}&rooms=1`) },
    { partner: 'Trip.com', url: affLink(P, 'trip', `https://www.trip.com/hotels/list?keyword=${q}${ci ? '&checkin=' + ci : ''}${co ? '&checkout=' + co : ''}&adult=${ad}`) }];
}
export function tourLinks(P, q) { const t = encodeURIComponent(q);
  return [{ partner: 'Viator', url: affLink(P, 'viator', `https://www.viator.com/searchResults/all?text=${t}`) }, { partner: 'GetYourGuide', url: affLink(P, 'gyg', `https://www.getyourguide.com/s/?q=${t}`) },
    { partner: 'Tiqets', url: affLink(P, 'tiqets', `https://www.tiqets.com/en/search?q=${t}`) }, { partner: 'Klook', url: affLink(P, 'klook', `https://www.klook.com/search/result/?query=${t}`) }]; }
export function carLinks(P, from, to, d1, d2, t1 = '10:00', t2 = '10:00') {
  const oneWay = to && to.toLowerCase() !== from.toLowerCase(), a = d1 && isoOk(d1) ? d1 : '', b = d2 && isoOk(d2) ? d2 : '';
  const at = t => { const h = +String(t).split(':')[0] || 10; return (h % 12 || 12) + '00' + (h < 12 ? 'AM' : 'PM'); };
  return [
    { partner: 'Discover Cars', url: affLink(P, 'dcars', `https://www.discovercars.com/search?location=${encodeURIComponent(from)}${oneWay ? '&dropoff=' + encodeURIComponent(to) : ''}${a ? '&pickup_date=' + a + '&pickup_time=' + t1 : ''}${b ? '&dropoff_date=' + b + '&dropoff_time=' + t2 : ''}`) },
    { partner: 'Expedia', url: affLink(P, 'expedia', `https://www.expedia.com/carsearch?locn=${encodeURIComponent(from)}${oneWay ? '&loc2=' + encodeURIComponent(to) : ''}${a ? '&date1=' + us(a) + '&time1=' + at(t1) : ''}${b ? '&date2=' + us(b) + '&time2=' + at(t2) : ''}`) }];
}

const dur = m => m ? (m >= 60 ? Math.round(m / 60 * 10) / 10 + ' h' : Math.round(m) + ' min') : '';
// Live tours and tickets (Viator and GetYourGuide partner APIs), alternating the two. { enabled, tours, attribution, error? }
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
  const pool = a.concat(b).filter(t => !NOT_TOUR.test(t.title)).sort((x, y) => bayes(y) - bayes(x));
  const top = pool.filter(t => t.reviews >= 100).slice(0, 3), tours = top.concat(pool.filter(t => !top.includes(t)));
  const by = [a.length && 'Viator', b.length && 'GetYourGuide'].filter(Boolean);
  return { enabled: true, tours, attribution: by.length ? 'Tours from ' + by.join(' and ') : '', ...(errs.length ? { error: errs.join(', ') } : {}) };
}

// Daily stop on live hotel-price searches, shared by the app (/hotel-rates) and the AI connector (find_hotels).
// Nuitée's free use assumes about 5,000 searches per booking, so 150 a day keeps a month under 5,000 even with one booking.
export const HOTEL_RATES_DAILY_DEFAULT = 150;
export async function hotelRatesAllowed(env, kv, later = p => p) {
  if (!env.LITEAPI_KEY || !kv) return true;   // no key: no paid-plan search happens, nothing to count
  const dk = 'hrday:' + new Date().toISOString().slice(0, 10), used = +(await kv.get(dk) || 0), cap = +env.HOTEL_RATES_DAILY || HOTEL_RATES_DAILY_DEFAULT;
  if (used >= cap) return false;
  await later(kv.put(dk, String(used + 1), { expirationTtl: 172800 }));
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
  const r = await fetch(`https://api.liteapi.travel/v3.0/data/hotels?latitude=${(+lat).toFixed(4)}&longitude=${(+lng).toFixed(4)}&radius=3000&limit=150`, { headers: { 'X-API-Key': env.LITEAPI_KEY, accept: 'application/json' } });
  if (!r.ok) return { enabled: true, hotels: [], error: 'hotel list ' + r.status };
  const j = await r.json();
  return { enabled: true, hotels: (j.data || []).filter(h => h.name && hotelPic(h)).map(h => ({ name: h.name, lat: +h.latitude, lng: +h.longitude, stars: +h.stars || 0, img: hotelPic(h) })) };
}
