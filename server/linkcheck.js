// Official website and ticket links on place cards (place-links.json at the site root): is each address still alive?
// Used by the hourly job in worker.js and by tools/check-links.mjs on pull requests that change the list.
// A link is taken off the card only on clear evidence: the page is gone (404, 410), the name no longer exists, or the address now
// leads to a different site (sold or parked domains look like this). A site that blocks automated visits, is slow or has an error stays.
const TWO = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'co.jp', 'or.jp', 'go.jp', 'lg.jp', 'gov.tr', 'gen.tr', 'gov.it', 'fi.it', 'gob.es', 'gov.pt', 'gv.at']);
export const site = u => { const h = new URL(u).hostname.toLowerCase().split('.'); return h.slice(TWO.has(h.slice(-2).join('.')) ? -3 : -2).join('.'); };
// waiting rooms and robot checks that busy places put in front of their own shop; they lead back there
const WAIT = /(^|\.)(queue-it\.net|perfdrive\.com|captcha-delivery\.com|datadome\.co|hcaptcha\.com|google\.com|cloudflare\.com|akamai\.com|incapsula\.com|imperva\.com)$/, HOPS = 5;
// { state: 'ok' | 'gone' | 'moved' | 'unsure', why }
export async function checkLink(url, fetchFn = fetch, ms = 15000, read = null) {   // read: look at the page's text too (pull request check)
  try {
    let r, at = url; const signal = AbortSignal.timeout(ms);   // followed by hand: a page that sends visitors round in circles can't use up the run's requests
    for (let i = 0; ; i++) { r = await fetchFn(at, { redirect: 'manual', headers: { 'User-Agent': 'Amova-linkcheck/1.0 (+https://amovatravel.com/)', Accept: 'text/html,*/*' }, signal });
      const to = r.status >= 300 && r.status < 400 && r.headers?.get('location'); if (!to) break; try { await r.body?.cancel(); } catch (e) {}
      at = new URL(to, at).href; if (site(at) !== site(url)) return WAIT.test(new URL(at).hostname) ? { state: 'ok', why: 'waiting room' } : { state: 'moved', why: 'leads to ' + new URL(at).hostname };
      if (i >= HOPS) return { state: 'unsure', why: 'too many redirects' }; }
    if (read && r.ok) read(await r.text()); else try { await r.body?.cancel(); } catch (e) {}
    if (r.status === 404 || r.status === 410) return { state: 'gone', why: String(r.status) };
    if (r.status === 530) return { state: 'gone', why: 'no such site' };   // Cloudflare's answer when a name doesn't resolve
    return r.ok ? { state: 'ok', why: String(r.status) } : { state: 'unsure', why: String(r.status) };
  } catch (e) {
    const code = e?.cause?.code || e?.code || '';
    return code === 'ENOTFOUND' || code === 'ERR_TLS_CERT_ALTNAME_INVALID' || code === 'CERT_HAS_EXPIRED' ? { state: 'gone', why: code === 'ENOTFOUND' ? 'no such site' : 'bad certificate' } : { state: 'unsure', why: String(code || e?.name || 'error') };
  }
}
export const linksOf = list => [...new Set(Object.values(list?.places || {}).flatMap(p => [p.w, p.t]).filter(Boolean))];

const KEY = 'links:bad', PER_RUN = 6;   // free Workers plan: 50 requests a run, shared with the outage watch, and each redirect counts
// Hourly: checks a few links in turn (the whole list in about two and a half days) and, every hour, any link that failed once. A link that failed twice is off.
export async function linkWatch(env, now = Date.now(), fetchFn = fetch) {
  const r = await fetchFn('https://amovatravel.com/place-links.json', { signal: AbortSignal.timeout(15000) }); if (!r.ok) return null;
  const all = linksOf(await r.json()); if (!all.length) return null;
  const was = await env.AMOVA.get(KEY), bad = was ? JSON.parse(was) : {};
  for (const u of Object.keys(bad)) if (!all.includes(u)) delete bad[u];   // taken out of the list
  const from = Math.floor(now / 36e5) * PER_RUN % all.length, turn = Array.from({ length: Math.min(PER_RUN, all.length) }, (_, i) => all[(from + i) % all.length]);
  const wait = Object.keys(bad).filter(u => !turn.includes(u)), off = wait.filter(u => bad[u].n >= 2), h = Math.floor(now / 36e5);
  // looked at again every hour: links that failed once, then the hidden ones in turn, so a site that was only down is back within hours
  const once = [...wait.filter(u => bad[u].n < 2), ...off.map((_, i) => off[(h * 2 + i) % off.length])].slice(0, 4);
  await Promise.all([...turn, ...once].map(async u => { const c = await checkLink(u, fetchFn);
    if (c.state === 'ok') delete bad[u]; else if (c.state !== 'unsure') bad[u] = { n: Math.min(2, (bad[u]?.n || 0) + 1), why: c.why, since: bad[u]?.since || now }; }));
  const next = JSON.stringify(bad); if (next !== (was || '{}')) await env.AMOVA.put(KEY, next);
  return bad;
}
export const linksOff = async env => Object.entries(JSON.parse(await env.AMOVA.get(KEY) || '{}')).filter(([, v]) => v.n >= 2).map(([u]) => u);
