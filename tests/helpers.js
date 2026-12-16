// Shared setup: the page runs fully offline. Outside services are replaced with small fixtures,
// so tests are fast, repeatable and never touch real accounts or the real Amova server.
const path = require('path'), fs = require('fs');
const FX = f => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');
const ML = path.join(__dirname, 'node_modules/maplibre-gl/dist');
async function offline(page, opts = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://localhost:8080/')) return route.fallback();
    // the page pins the map library with integrity hashes: cdnjs's minified copy fails here, so the page's own fallback (jsDelivr's npm copy, byte-identical to node_modules) is used
    if (/maplibre-gl\.min\.(js|css)$/.test(u)) return route.abort();
    if (/maplibre-gl@4\.7\.1\/dist\/maplibre-gl\.js$/.test(u)) return route.fulfill({ path: path.join(ML, 'maplibre-gl.js'), contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' } });
    if (/maplibre-gl@4\.7\.1\/dist\/maplibre-gl\.css$/.test(u)) return route.fulfill({ path: path.join(ML, 'maplibre-gl.css'), contentType: 'text/css', headers: { 'Access-Control-Allow-Origin': '*' } });
    if (u.includes('tiles.openfreemap.org/styles')) return route.fulfill({ body: FX('style.json'), contentType: 'application/json' });
    if (u.includes('photon.komoot.io/api') && /q=rom/i.test(u)) return route.fulfill({ body: FX('photon-rome.json'), contentType: 'application/json' });
    if (u.includes('photon.komoot.io') || u.includes('nominatim')) return route.fulfill({ body: '{"type":"FeatureCollection","features":[]}', contentType: 'application/json' });
    if (u.includes('api.amovatravel.com')) return route.fulfill({ status: opts.api || 503, body: '{"error":"offline in tests"}', contentType: 'application/json' });
    return route.abort();
  });
  return errors;
}
// The app opens on Who; most tests start from Where, so open() moves there (openWho() keeps the first screen)
const openWho = (page, q = '') => page.goto((process.env.AMOVA_PAGE || '') + '?test=1' + q);
const open = async (page, q = '') => { const r = await openWho(page, q); try { await page.waitForFunction(() => typeof go === 'function' && document.querySelector('.step[data-step="where"]'), null, { timeout: 8000 }); await page.evaluate(() => { if (!cities().length) go('where'); }); } catch (e) {} return r; };
module.exports = { offline, open, openWho };
