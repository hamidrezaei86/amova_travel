// /wx: weather for the app (forecasts, last year's weather for far-off dates, and a city's time zone) through Amova's server.
// Open-Meteo's free API is for non-commercial use only. With the secret OPEN_METEO_KEY set (commercial plan), calls go to
// Open-Meteo's customer API with the key, which stays on the server; without it they use the free API. Answers are cached
// at Cloudflare (forecasts 1 hour, archive 7 days), so the same city and dates cost one call however many people ask.
const KEEP = ['daily', 'timezone', 'start_date', 'end_date', 'forecast_days'];
const OK = { daily: /^[a-z0-9_,]{1,200}$/, timezone: /^[A-Za-z_/+-]{1,40}$/, start_date: /^\d{4}-\d{2}-\d{2}$/, end_date: /^\d{4}-\d{2}-\d{2}$/, forecast_days: /^\d{1,2}$/ };

export function wxUpstream(url, key) {
  const kind = url.searchParams.get('k') === 'archive' ? 'archive' : 'forecast';
  const lat = +url.searchParams.get('latitude'), lng = +url.searchParams.get('longitude');
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
  const q = new URLSearchParams({ latitude: lat.toFixed(3), longitude: lng.toFixed(3) });
  for (const k of KEEP) { const v = url.searchParams.get(k); if (v != null) { if (!OK[k].test(v)) return null; q.set(k, v); } }
  const host = kind === 'archive' ? (key ? 'customer-archive-api' : 'archive-api') : (key ? 'customer-api' : 'api');
  const pub = `https://${host}.open-meteo.com/v1/${kind}?${q}`;
  return { kind, pub, url: key ? pub + '&apikey=' + encodeURIComponent(key) : pub };
}

export async function weather(url, env, ctx) {
  const up = wxUpstream(url, env.OPEN_METEO_KEY || '');
  if (!up) return { status: 400, body: JSON.stringify({ error: 'bad weather request' }), ttl: 0 };
  const ttl = up.kind === 'archive' ? 604800 : 3600, cache = typeof caches !== 'undefined' ? caches.default : null, ck = new Request(up.pub);
  if (cache) { const hit = await cache.match(ck); if (hit) return { status: 200, body: await hit.text(), ttl }; }
  const r = await fetch(up.url, { headers: { 'User-Agent': 'AmovaTravel/1.0 (+https://amovatravel.com)' } });
  const body = await r.text();
  if (r.ok && cache) { const put = cache.put(ck, new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + ttl } })); ctx && ctx.waitUntil ? ctx.waitUntil(put) : await put; }
  return { status: r.ok ? 200 : 502, body: r.ok ? body : JSON.stringify({ error: 'weather service unavailable' }), ttl: r.ok ? ttl : 0 };
}
