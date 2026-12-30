// Amova end-to-end tests (phone size, fully offline — see helpers.js)
const { test, expect } = require('@playwright/test');
const { offline, open, openWho } = require('./helpers');
// Features that are on the staging copy only until they are published: their tests skip on the live page.
const stagingOnly = () => test.skip(!/staging/.test(process.env.AMOVA_PAGE || ''), 'staging-only feature (not published yet)');

async function skipWelcome(page) {   // since the 7 Dec review, new travellers land on Where with no welcome sheet
  await page.waitForSelector('#dest', { state: 'visible' });
  if (await page.locator('#welSkip').isVisible().catch(() => false)) await page.click('#welSkip');
  const not = page.locator('#welIn button', { hasText: 'Not now' }); if (await not.count()) await not.click();
  await expect(page.locator('#welSheet')).not.toHaveClass(/\bon\b/);
}
// the minimal pass (staging) puts the extra plan actions under More: open it when the button is folded away
async function planAct(page, sel) { await page.locator('#planOut .seg').waitFor(); const b = page.locator(sel);
  await expect(async () => { if (!(await b.isVisible())) { const m = page.locator('#planOut .seg .mtog'); if (await m.count()) await m.click({ timeout: 2000 }); } await expect(b).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 20000 });   // the plan can redraw mid-step: retry until the button shows
  return b; }
async function demoTrip(page) {
  await skipWelcome(page); await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load');
  await expect(page.locator('#cityList')).toContainText('Roma');
}
async function axeViolations(page) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: require.resolve('axe-core') });
  return page.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'], rules: { region: { enabled: false } } }))
    .violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).slice(0, 3).join(', ')));
}

test('opens with no errors even when every outside service is down', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await page.waitForTimeout(1500);   // AT-09: no modal before the traveller can type a city
  await expect(page.locator('#welSheet')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('#dest')).toHaveAttribute('placeholder', 'Where are you going?');
  await skipWelcome(page); await page.waitForTimeout(800);
  expect(errors).toEqual([]);
});

test('adds a city from search', async ({ page }) => {
  await offline(page); await open(page); await skipWelcome(page);
  await page.fill('#dest', 'Rome');
  await page.locator('#destDrop div').first().click();
  await expect(page.locator('#cityList')).toContainText('Rome');
});

test('a planned trip with every place removed still opens Go without an error (crash seen Dec 29 on Safari)', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  expect(await page.evaluate(() => { try { return JSON.stringify(Core.simulateDay({ dur: [], stops: [], s: { lunch: false } }, { baseIdx: -1, start: 540, end: 1200 }, []).ok); } catch (e) { return 'crash: ' + e.message; } })).toBe('true');
  await page.evaluate(() => { S.places = []; save(); });
  await page.click('.step[data-step="go"]'); await page.waitForTimeout(600);
  expect(errors).toEqual([]);
});

test('demo trip builds a day-by-day plan', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]');
  await expect(page.locator('#planOut')).toContainText('Day 1');
  await expect(page.locator('#planOut')).toContainText('Colosseum');
  await page.click('.step[data-step="go"]');
  await expect(page.locator('#goOut')).toContainText('Navigate to next stop');
  expect(errors).toEqual([]);
});

test('the sample trip is a preview: no free-plan warning and it takes no trip slot', async ({ page }) => {
  const errors = await offline(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('amova.trips', JSON.stringify([{ id: 'tA', name: 'Naples', updated: 1, trip: { cities: [{ name: 'Naples' }] } }, { id: 'tB', name: 'Paris', updated: 2, trip: { cities: [{ name: 'Paris' }] } }])); } });
  await openWho(page); await page.waitForFunction(() => typeof tlKeep === 'function');
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => bpSample())]);
  await page.waitForFunction(() => typeof tlKeep === 'function' && cities().length > 0);
  const r = await page.evaluate(() => { const toasts = []; const o = window.toast; window.toast = m => { toasts.push(m); return o(m); }; tlKeep(); return { n: TLIB.length, toasts, sample: S.sample }; });
  expect(r.sample).toBe('cLis|cPor'); expect(r.n).toBe(2); expect(r.toasts.join(' ')).not.toContain('free plan');
  expect(errors).toEqual([]);
});
test('a hotel you booked yourself also gets the To your picks tile', async ({ page }) => {
  const errors = await offline(page); await openWho(page); await page.waitForFunction(() => typeof bpStay === 'function');
  const r = await page.evaluate(() => { S.cities = [{ id: 'cT', name: 'Lisbon', nights: 2, lat: 38.7139, lng: -9.1394 }]; S.cur = 'cT';
    S.places = [{ id: 'pb', type: 'base', city: 'cT', name: 'My Lisbon flat', lat: 38.7115, lng: -9.1366 }, { id: 'p1', city: 'cT', name: 'Lisbon Cathedral', lat: 38.7098, lng: -9.1335 }];
    go('stay'); const tl = document.querySelector('.bp-tiles'); return tl ? tl.textContent : ''; });
  expect(r).toContain('To your picks');
  expect(errors).toEqual([]);
});
test('a family with a toddler and a dog sees hotels that take pets before hostels and no-pet hotels', async ({ page }) => {
  const errors = await offline(page); await openWho(page); await page.waitForFunction(() => typeof renderStay === 'function');
  const names = async party => page.evaluate(party => { S.cities = [{ id: 'cB', name: 'Barcelona', nights: 2, lat: 41.3874, lng: 2.1686 }]; S.cur = 'cB';
    S.places = [{ id: 'p1', city: 'cB', name: 'Casa Batllo', lat: 41.3916, lng: 2.1649 }]; S.settings.party = party;
    const c = picksCentre(), h = (name, kind, pets, d) => ({ name, kind, pets, lat: c.lat + d, lng: c.lng, walk: 5 });
    (S.hotelBy ||= {}).cB = { key: c.lat.toFixed(3) + c.lng.toFixed(3), list: [h('Jam Hostel', 'hostel', '', 0.001), h('Casa del Sol', 'hotel', 'no', 0.002), h('Hotel Dogs Ok', 'hotel', 'yes', 0.003), h('Hotel Plain', 'hotel', '', 0.004)] };
    go('stay'); return [...document.querySelectorAll('#stayList .hcard[data-h]')].map(e => e.querySelector('h3, .hn, b')?.textContent || e.textContent).map(t => (t.match(/Jam Hostel|Casa del Sol|Hotel Dogs Ok|Hotel Plain/) || [''])[0]); }, party);
  const fam = await names([{ age: 'adult' }, { age: 'toddler' }, { age: 'dog' }]);
  expect(fam.slice(0, 2)).toEqual(['Hotel Dogs Ok', 'Hotel Plain']); expect(fam.indexOf('Jam Hostel')).toBeGreaterThan(1); expect(fam[fam.length - 1]).toBe('Casa del Sol');
  const solo = await names([{ age: 'adult' }]);
  expect(solo[0]).toBe('Jam Hostel');   // a solo adult keeps the order by location
  expect(errors).toEqual([]);
});
test('the day hero second line names what else the day holds, not the title again', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const ps = [{ name: 'Belém Tower', priority: 'must', duration: 60 }, { name: 'Jerónimos Monastery', priority: 'must', duration: 90 }, { name: 'LX Factory', duration: 60 }, { name: 'MAAT', duration: 60 }, { name: 'Pastéis de Belém', duration: 30 }];
    const keep = dayPlaces; dayPlaces = () => ps; const out = [dayTitle(0), highlights(0)]; ps.length = 2; out.push(highlights(0)); dayPlaces = keep; return out; });
  expect(r[1]).not.toContain('Belém Tower'); expect(r[1]).toMatch(/^Also .+ and 1 more$/); expect(r[2]).toBe('');
  expect(errors).toEqual([]);
});
test('Arabic keeps the Pro name in Latin letters and the ~ in front of the number', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=ar');
  const r = await page.evaluate(() => [t('Amova Pro is coming soon.'), t('~8 دقائق'), t('~2 دقائق')]);
  expect(r[0]).toContain('Amova Pro'); expect(r[0]).not.toContain('برو');
  expect(r[1]).toBe('\u2066~8\u2069 دقائق'); expect(r[2]).toBe('~دقيقتان');
  expect(errors).toEqual([]);
});
test('sweep 2: Explore ticks a sight already in the plan even with a slightly different map point', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const keep = S.places; S.places = [{ id: 'q1', name: 'Livraria Lello', lat: 41.1469, lng: -8.6147, city: 'c1' }, { id: 'q2', name: 'Clérigos Tower', lat: 41.1457, lng: -8.6146, city: 'c1' }];
    const out = [isPicked({ name: 'Livraria Lello', wid: 9, lat: 41.1472, lng: -8.6150 }), isPicked({ name: 'Clérigos Church', lat: 41.1456, lng: -8.6145 }), isPicked({ name: 'Porto Cathedral', lat: 41.1428, lng: -8.6113 })]; S.places = keep; return out; });
  expect(r).toEqual([true, true, false]);
  expect(errors).toEqual([]);
});
test('sweep 2: durations like "About 1h 30m" translate whole', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  expect(await page.evaluate(() => t('About 1h 30m'))).toBe('Environ 1 h 30');
  expect(errors).toEqual([]);
});
test('sweep 2: ancient towns (Portus Cale, Olisipo) are not sights, ancient temples still are', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => ['Ancient town and port in current-day northern Portugal', 'Lisbon, Portugal in Roman times', 'Ancient Roman temple in Évora', 'Roman Catholic church in Lisbon'].map(d => EXCL.test(d)))).toEqual([true, true, false, false]);
  expect(errors).toEqual([]);
});
test('sweep 2b: a suggested stop that is now filtered out leaves the plan; the traveller\'s own pick stays', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const t = { suggBy: { c1: [{ wid: 1, name: 'Portus Cale', desc: 'Ancient town and port in current-day northern Portugal' }, { wid: 2, name: 'Porto Cathedral', desc: 'Catholic cathedral in Porto, Portugal' }] },
      places: [{ id: 'a', wid: 1, name: 'Portus Cale', auto: true }, { id: 'b', wid: 2, name: 'Porto Cathedral', auto: true }, { id: 'c', wid: 1, name: 'Portus Cale' }], planHash: 'x' };
    const n = dropFiltered(t); return [n, t.places.map(p => p.id).join(','), t.planHash]; });
  expect(r).toEqual([1, 'b,c', null]);
  expect(await page.evaluate(() => { const keep = S.places; S.places = [{ id: 'r', name: 'Ribeira', lat: 41.1405, lng: -8.6132 }]; const v = isPicked({ name: 'Ribeira Square', lat: 41.1407, lng: -8.613 }); S.places = keep; return v; })).toBe(true);
  expect(errors).toEqual([]);
});
test('Settings opens at its top even after it was scrolled down', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(async () => { $('#gear').click(); const sc = $('#setSheet .in'); sc.scrollTop = 400; $('#setSheet').classList.remove('on'); $('#gear').click(); await new Promise(x => setTimeout(x, 50)); return sc.scrollTop; });
  expect(r).toBe(0);
  expect(errors).toEqual([]);
});
test('coffee and meal stops leave out sports clubs and school canteens', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => ['Clube Desportivo do Torrão', 'Bar da Associação Recreativa', 'Cantina Escola', 'Café Majestic', 'A Brasileira', 'Club Café Lisboa'].map(n => NOT_SPOT.test(n)))).toEqual([true, true, true, false, false, true]);
  expect(errors).toEqual([]);
});
test('in Arabic the Settings day line runs the same way as its start and end times', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=ar');
  expect(await page.evaluate(() => { renderRhythm(); return ['.ends', '.trk', '.ax'].map(q => getComputedStyle(document.querySelector('#rhythm ' + q)).direction); })).toEqual(['ltr', 'ltr', 'ltr']);
  expect(errors).toEqual([]);
});
test('in Farsi the Settings day line also runs left to right', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fa');
  expect(await page.evaluate(() => { renderRhythm(); return getComputedStyle(document.querySelector('#rhythm .trk')).direction; })).toBe('ltr');
  expect(errors).toEqual([]);
});
test('Spanish and Farsi check: cuisine words, from-prices, digits and commas translate', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fa');
  const fa = await page.evaluate(() => [t('★ 5.0 (27801) · from \u200e$ 3 · 2.5 h'), t('Add to day 1'), t('Also Episcopal Palace, Porto Cathedral and 4 more'), t('Often picks churches')]);
  expect(fa[0]).toContain('از'); expect(fa[0]).not.toContain('from'); expect(fa[1]).not.toMatch(/[۰-۹]/); expect(fa[2]).toContain('\u060C'); expect(fa[3]).not.toContain('churches');
  expect(errors).toEqual([]);
});
test('Spanish uses Aprox. for durations and translates cuisine words', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=es');
  expect(await page.evaluate(() => [t('About 1 h'), t('About 1h 30m'), t('20 min · 1 min walk · breakfast').endsWith('desayuno')])).toEqual(['Aprox. 1 h', 'Aprox. 1 h 30 min', true]);
  expect(errors).toEqual([]);
});
test('settings tabs show a fade when more tabs are off to the side', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await page.locator('#gear').dispatchEvent('click'); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const el = document.querySelector('.stabs'); return { over: el.scrollWidth > el.clientWidth + 4, more: el.classList.contains('more-r') }; });
  if (r.over) expect(r.more).toBe(true);
  await page.click('#stb-help'); await page.waitForTimeout(600);
  const end = await page.evaluate(() => { const el = document.querySelector('.stabs'), b = document.getElementById('stb-help').getBoundingClientRect(), e = el.getBoundingClientRect(); return b.right <= e.right + 2; });
  expect(end).toBe(true); expect(errors).toEqual([]);
});
test('French: the new trip pass, steps and buttons are translated', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  await expect(page.locator('body')).toContainText('Votre pass voyage');
  await expect(page.locator('body')).toContainText('Étape 1');
  await expect(page.locator('body')).toContainText('Voir un exemple de voyage');
  await expect(page.locator('body')).not.toContainText('Start by picking who is coming');
  expect(errors).toEqual([]);
});
test('Farsi: logo reads left to right, the trip-pass arrow points to the destination, age ranges stay in order', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fa');
  await expect(page.locator('body')).toContainText('کارت سفر شما');
  const r = await page.evaluate(() => ({ logo: getComputedStyle(document.querySelector('.logo')).direction, arrow: getComputedStyle(document.querySelector('.bp-mid svg')).transform, pt: document.body.innerText.includes('Personal trip') }));
  expect(r.logo).toBe('ltr'); expect(r.arrow).not.toBe('none'); expect(r.pt).toBe(false);
  expect(await page.evaluate(() => t('18–64'))).toBe('\u206618–64\u2069');
  expect(errors).toEqual([]);
});
test('French and Spanish trip titles put the day before the month', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  expect(await page.evaluate(() => t('Rome · Dec 5 – 17, 2026'))).toBe('Rome · 5–17 déc. 2026');
  expect(await page.evaluate(() => t('Rome + Zurich · Nov 26 – Dec 7, 2026'))).toBe('Rome + Zurich · 26 nov. – 7 déc. 2026');
  expect(errors).toEqual([]);
});
test('French: trip pass and city card phrases are translated', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  const r = await page.evaluate(() => [t('In 14 days'), t('Choose your Porto hotel'), t('Walk, Metro +3'), t('Porto, 2 nights: Needs a hotel'), t('1 of 4')]);
  expect(r).toEqual(['Dans 14 jours', 'Choisissez votre hôtel à Porto', 'À pied, Métro +3', 'Porto, 2 nuits : Hôtel à choisir', '1 sur 4']);
  expect(errors).toEqual([]);
});
test('Settings reopens on the remembered Trips tab with the trips drawn', async ({ page }) => {
  const errors = await offline(page);
  await page.addInitScript(() => { localStorage.setItem('amova_stab', 'trips'); localStorage.setItem('amova.trips', JSON.stringify([{ id: 'tA', name: 'Naples', updated: 1, trip: { cities: [{ name: 'Naples' }] } }])); });
  await open(page); await page.locator('#gear').dispatchEvent('click');
  await expect(page.locator('#tripsBox')).toContainText('Naples');
  expect(errors).toEqual([]);
});
test('an expired Microsoft link refreshes quietly and never opens a sign-in window by itself', async ({ page }) => {
  const errors = await offline(page);
  await page.route('**/login.microsoftonline.com/**', r => r.fulfill({ status: 400, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"error":"invalid_grant"}' }));
  await open(page);
  const r = await page.evaluate(async () => { let opened = 0; const o = window.open; window.open = (...a) => { opened++; return null; };
    let err = ''; try { await linkToken({ prov: 'microsoft', email: 'test@example.com', refresh: 'old', exp: 0 }, false); } catch (e) { err = e.message; } window.open = o; return { opened, err }; });
  expect(r.opened).toBe(0); expect(r.err).toBe('needs sign-in');
  expect(errors).toEqual([]);
});
test('tapping + on an Explore place never opens a sign-in window', async ({ page }) => {
  const errors = await offline(page); await open(page);
  const n = await page.evaluate(async () => { let opened = 0; const o = window.open; window.open = () => { opened++; return null; };
    const b = document.createElement('button'); b.className = 'add'; b.dataset.add = '12345'; document.body.appendChild(b); b.click(); await new Promise(r => setTimeout(r, 500)); b.remove(); window.open = o; return opened; });
  expect(n).toBe(0); expect(errors).toEqual([]);
});
test('French tour rows say dès before the price', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  expect(await page.evaluate(() => t('★ 5.0 (27801) · from 49 US$ · 2.5h'))).toContain('dès 49');
  expect(await page.evaluate(() => t('★ 4.9 (722) · from 17 US$ · 2.5 h'))).toBe('★ 4,9 (722) · dès 17 US$ · 2,5 h');
  expect(errors).toEqual([]);
});
test('Settings puts keyboard focus on the selected tab', async ({ page }) => {
  const errors = await offline(page);
  await page.addInitScript(() => localStorage.setItem('amova_stab', 'trips'));
  await open(page); await page.locator('#gear').dispatchEvent('click'); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('stb-trips');
  expect(errors).toEqual([]);
});
test('must-see lists cover Porto, Madrid, Seville, Vienna, Berlin, Athens and Budapest', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => ['Porto', 'Oporto', 'Madrid', 'Sevilla', 'Wien', 'Berlin', 'Athens', 'Budapest'].map(n => coreOf(n).length > 5))).toEqual([true, true, true, true, true, true, true, true]);
  expect(await page.evaluate(() => coreOf('Porto').includes('São Bento railway station'))).toBe(true);
  expect(errors).toEqual([]);
});
test('a saved Porto list without the must-sees is fetched again once', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => { const c = { id: 'cq', name: 'Porto' }; S.suggBy = { cq: [{ name: 'Porto Cathedral' }, { name: 'Clérigos Church' }] }; S.coreV = {};
    const first = coreStale(c), again = coreStale(c);
    S.suggBy.cq = coreOf('Porto').map(n => ({ name: n.replace(/ \(Porto\)$/, '') })); S.coreV = {};
    return [first, again, coreStale(c), coreStale({ id: 'cx', name: 'Porto' })]; })).toEqual([true, false, false, false]);
  expect(errors).toEqual([]);
});
test('learned tastes reorder Explore but the must-sees stay on top', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => { const old = JSON.stringify(MEM.sig); MEM.sig.pick = { church: 12 }; MEM.sig.skip = {};
    const L = [{ name: 'Kadoorie Synagogue', cat: 'church', core: 0, views: 300 }, { name: 'Igreja dos Grilos', cat: 'church', core: 0, views: 200 }, { name: 'Livraria Lello', cat: 'shop', core: 1, views: 900 }, { name: 'Serralves', cat: 'museum', core: 9, views: 400 }];
    const r = rankSugg(L).map(x => x.name); Object.assign(MEM.sig, JSON.parse(old)); return r.slice(0, 2).sort(); })).toEqual(['Livraria Lello', 'Serralves']);
  expect(errors).toEqual([]);
});
test('the travel-day "To station" button builds a directions link; the map app is picked at the tap', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => { const h = { lat: 41.1456, lng: -8.6103 }; const g = navTo(h); return [g.startsWith('https://www.google.com/maps/dir/'), g.includes('41.1456,-8.6103'), !!document.querySelector('select[data-s="nav"]')]; })).toEqual([true, true, false]);
  expect(errors).toEqual([]);
});
test('Settings and the car card use the same clock as the day plan', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => [hm12(540), hm12(870), hm12(1440), hm12(1170) === Core.fmt(1170)])).toEqual(['09:00', '14:30', '00:00', true]);
  expect(errors).toEqual([]);
});
test('the Settings day summary with the 24-hour clock still translates', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  expect(await page.evaluate(() => t('to explore · lunch 12:00–14:30 · dinner 19:00 · 2 short breaks'))).toBe('à explorer · déjeuner 12:00–14:30 · dîner 19:00 · 2 courtes pauses');
  expect(errors).toEqual([]);
});
test('the Arabic day summary uses the dual for two breaks', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=ar');
  expect(await page.evaluate(() => t('to explore · lunch 12:00–14:30 · dinner 19:00 · 2 short breaks'))).toContain('استراحتان قصيرتان');
  expect(errors).toEqual([]);
});
test('Explore leaves out military units, research centres and race circuits', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => ['NATO military unit', 'Portuguese research center', 'Street circuit in Portugal', 'Museum in Lisbon, Portugal', 'Archival institution in Porto', 'Bridge under construction in Portugal', 'Customshouse/Congress Centre in Porto, Portugal', 'River in Portugal and Spain'].map(d => EXCL.test(d)))).toEqual([true, true, true, false, true, true, true, true]);
  expect(errors).toEqual([]);
});
test('Explore drops place subtitles that are only a list name or a slogan', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => ['Squares', 'Welcome To Portugal', 'Places', 'Church in Lisbon, Portugal', 'Gothic cathedral in Porto'].map(goodDesc))).toEqual(['', '', '', 'Church in Lisbon, Portugal', 'Gothic cathedral in Porto']);
  expect(errors).toEqual([]);
});
test('dinner does not default to the restaurant picked for lunch', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const L = [{ name: 'Adega do Conde', lat: 41.14, lng: -8.61 }, { name: 'Tasca B', lat: 41.141, lng: -8.611 }];
    const oldSF = window.spotsFor; S.places = [{ id: 'p', name: 'X', lat: 41.14, lng: -8.61, city: 'c', type: 'stop' }]; S.picks = {};
    for (const k of ['lunch', 'dinner']) spotCache[k + '|41.1400,-8.6100'] = L;
    const lu = pickFor(4, { type: 'lunch', at: 0, start: 750 }, {}), di = pickFor(4, { type: 'dinner', at: 0, start: 1140 }, {}); return [lu.name, di.name]; });
  expect(r).toEqual(['Adega do Conde', 'Tasca B']);
  expect(errors).toEqual([]);
});
test('the same sight saved twice becomes one stop', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const t = { places: [{ id: 'a', name: 'Jerónimos Monastery', lat: 38.6979, lng: -9.2068, city: 'cA', type: 'stop', duration: 90, open: '09:30' }, { id: 'b', name: 'Jeronimos Monastery', lat: 38.6975, lng: -9.2050, city: 'cA', type: 'stop', duration: 40 }, { id: 'c', name: 'Belém Tower', lat: 38.6916, lng: -9.2160, city: 'cA', type: 'stop' }] };
    dedupePlaces(t); S.places = []; S.cur = 'cA'; const first = addPlace({ name: 'Belém Tower', lat: 38.6916, lng: -9.2160, city: 'cA' }), again = addPlace({ name: 'Belem Tower', lat: 38.6930, lng: -9.2150, city: 'cA' });
    return [t.places.length, t.places[0].duration, first, again]; });
  expect(r).toEqual([2, 90, true, false]);
  expect(errors).toEqual([]);
});
test('walk to your picks uses the typical (middle) distance, so one far sight does not dominate', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const h = { lat: 38.7107, lng: -9.1365 }, near = [0, 1, 2, 3].map(i => ({ lat: 38.711 + i * 0.002, lng: -9.137 })), far = { lat: 38.6916, lng: -9.2160 };
    return [walkToPicks(h, near.concat([far])), walkToPicks(h, near)]; });
  expect(r[0]).toBeLessThan(10); expect(r[1]).toBeLessThan(10);
  expect(errors).toEqual([]);
});
test('Explore: switching city updates the bottom button', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { S.cities = [{ id: 'cA', name: 'Lisbon', nights: 3, lat: 38.72, lng: -9.14 }, { id: 'cB', name: 'Porto', nights: 2, lat: 41.15, lng: -8.61 }];
    S.places = [{ id: 'p1', name: 'A', lat: 38.7, lng: -9.1, city: 'cA', type: 'sight' }, { id: 'p2', name: 'B', lat: 41.1, lng: -8.6, city: 'cB', type: 'sight' }]; S.cur = 'cA'; S.step = 'explore'; renderFoot();
    const before = document.querySelector('#foot').textContent; cityTabs('#foot', () => {}); return before; });
  expect(r).toContain('Next: Porto');
  await page.evaluate(() => { const el = document.createElement('div'); el.id = 'ctTest'; document.body.appendChild(el); cityTabs('#ctTest', () => {}); el.querySelector('[data-city="cB"]').click(); });
  expect(await page.evaluate(() => document.querySelector('#foot').textContent)).toContain('Where to stay');
  expect(errors).toEqual([]);
});
test('the flight home is searched for the morning after the last night', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { S.settings.startDate = '2027-01-06'; S.cities = [{ id: 'cA', name: 'Lisbon', nights: 3, lat: 38.72, lng: -9.14 }, { id: 'cB', name: 'Porto', nights: 2, lat: 41.15, lng: -8.61 }]; S.outbound = null;
    const o = bookItems().find(x => x.k === 'out'); return o ? (o.url || '') + ' | ' + o.sub : ''; });
  expect(r).toContain('2027-01-11');
  expect(await page.evaluate(() => [webUrl('www.ribeiradoportohotel.com'), webUrl('https://a.pt'), webUrl('javascript:x')])).toEqual(['https://www.ribeiradoportohotel.com', 'https://a.pt', '']);
  expect(errors).toEqual([]);
});
test('the flight home keeps the last full day: with only its time typed it goes on the leaving day, and that morning has no stop after leaving the hotel', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { S.settings.startDate = '2027-04-14'; S.cities = [{ id: 'cP', name: 'Porto', nights: 3, lat: 41.15, lng: -8.61 }];
    S.outbound = { mode: 'flight', hub: { name: 'Porto Airport', code: 'OPO', lat: 41.248, lng: -8.681 }, dep: 660 };   // time typed, date left as offered
    const box = document.createElement('div'); box.innerHTML = endCard('out');
    const a = { dates: tripDates(), days: buildDays(), car: carCfg().d2, out: bookItems().find(x => x.k === 'out')?.url || '', offered: box.querySelector('[data-enddate]')?.value };
    S.outbound.date = '2027-04-17'; renderWhere();   // the same date typed
    return { ...a, dates2: tripDates(), d2: document.querySelector('#d2')?.textContent || '' }; });
  expect(r.dates).toEqual(['2027-04-14', '2027-04-15', '2027-04-16', '2027-04-17']);
  const [, , full, leave] = r.days;
  expect(full.out).toBeFalsy(); expect(full.end).toBeGreaterThan(1000);   // the last full day keeps its whole day
  expect(leave.out).toBeTruthy(); expect(leave.end).toBeLessThanOrEqual(leave.out.leave); expect(leave.start).toBeLessThanOrEqual(leave.end);   // nothing planned after leaving the hotel
  expect(r.car).toBe('2027-04-17'); expect(r.out).toContain('2027-04-17'); expect(r.offered).toBe('2027-04-17');   // the date box offers the leaving day, not the day after
  expect(r.dates2).toEqual(r.dates); expect(r.d2).toContain('Apr 17'); expect(r.d2).toContain('3 nights');
  expect(errors).toEqual([]);
});
test('site test fixes: children reach every hotel site (and no empty Trip.com or Agoda link), one room for a couple with a toddler, slower trains where there are no fast lines, booked can be undone, own checklist items can be removed', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { S.settings.startDate = '2027-04-14';
    S.cities = [{ id: 'cP', name: 'Porto', sub: 'Portugal', nights: 3, lat: 41.15, lng: -8.61 }, { id: 'cL', name: 'Lisbon', sub: 'Portugal', nights: 2, lat: 38.72, lng: -9.14 }];
    S.settings.party = [{ id: 'a', age: 'adult' }, { id: 'b', age: 'adult' }, { id: 'c', age: 'toddler' }];
    const links = compareLinks({ name: 'Hotel X', lat: 41.15, lng: -8.61 }).filter(([n]) => /expedia|hotels\.com|trip\.com|agoda/i.test(n)).map(([n, u]) => [n, /children=/.test(u)]);
    const pt = MODES.train.dur(275, slowRail(S.cities[0], S.cities[1])), fr = MODES.train.dur(390, slowRail({ name: 'Paris', sub: 'France' }, { name: 'Lyon', sub: 'France' }));
    openBook(); const k = document.querySelector('#bookIn [data-bdone]')?.dataset.bdone; document.querySelector(`#bookIn [data-bdone="${k}"]`).click(); const booked = !!S.booked?.[k];
    document.querySelector(`#bookIn [data-bundo="${k}"]`).click(); const undone = !S.booked?.[k]; document.querySelector('#bookSheet')?.classList.remove('on');
    S.checkMine = ['Pack the stroller', 'Call grandma']; S.checked = { mine1: 5 }; openCheck(); document.querySelector('#checkIn [data-ckrm="0"]').click();
    return { links, rooms: roomCount(), pt, fr, booked, undone, mine: S.checkMine, checked: S.checked }; });
  expect(r.links.length).toBe(2); expect(r.links.every(([, has]) => has)).toBe(true);
  expect(r.rooms).toBe(1);
  expect(r.pt).toBeGreaterThan(160); expect(r.fr).toBeLessThan(160);   // Porto to Lisbon about 3 hours; Paris to Lyon about 2
  expect(r.booked).toBe(true); expect(r.undone).toBe(true);
  expect(r.mine).toEqual(['Call grandma']); expect(r.checked.mine0).toBe(5); expect(r.checked.mine1).toBeUndefined();
  expect(errors).toEqual([]);
});
test('Go on a trip day: the next-stop and day-complete cards stay readable in the light and dark looks', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const box = document.querySelector('#goOut'), out = {};
    box.insertAdjacentHTML('beforeend', `<div id="qcGo"><div class="navcard"><div class="navtop"><div><small>Next stop</small><b>Livraria Lello</b></div></div><div class="navstats"><div><b>1 km</b><span>to go</span></div></div><div class="trcard"><b>Departures near you</b><div class="trrow"><span class="trto">Hospital<small>Aliados</small></span><span class="trt">3 min</span></div></div><div class="navbtns"><button class="mini">I'm here</button></div></div><div class="donecard"><b>Day 2 complete</b><div class="navstats"><div><b>3</b><span>places</span></div></div><div class="navbtns"><button class="mini">Tomorrow</button></div></div></div>`);
    const light = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (m[0] + m[1] + m[2]) / 3 > 200; };
    for (const th of ['light', 'dark']) { document.documentElement.dataset.theme = th;
      out[th] = ['.navtop b', '.navstats b', '.navstats span', '.trcard b', '.trto', '.trt', '.navcard .mini', '.donecard > b', '.donecard .navstats span', '.donecard .mini'].filter(q => !light(getComputedStyle(document.querySelector('#qcGo ' + q)).color)); }
    document.querySelector('#qcGo').remove(); return out; });
  expect(r).toEqual({ light: [], dark: [] });   // every word is light on the dark cards
  expect(errors).toEqual([]);
});
test('saved trips show the leaving day, matching the trip title', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  expect(await page.evaluate(() => tlOut({ start: '2027-01-05', nights: 5, end: '2027-01-09' }))).toBe('2027-01-10');
  expect(errors).toEqual([]);
});
test('costs and hotel searches count the same travellers as Who', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { S.settings.party = []; delete S.settings.guests; const a = [pplCount(), adultCount()];
    S.settings.party = [{ id: 'm1', role: 'me', age: 'adult' }, { id: 'm2', role: 'partner', age: 'adult' }, { id: 'm3', role: 'child', age: KIDA[0] }]; return a.concat([pplCount(), adultCount()]); });
  expect(r).toEqual([1, 1, 3, 2]);
  expect(errors).toEqual([]);
});
test('Arabic: number agreement and right-to-left order of names, numbers and degrees', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=ar');
  expect(await page.evaluate(() => t('Change ›'))).not.toContain('‹');
  const r = await page.evaluate(() => [t('Porto · 2 nights'), t('Lisbon · 3 nights'), t('In 14 days'), t('18° / 12°')]);
  expect(r[0]).toBe('Porto · \u200Fليلتان'); expect(r[1]).toBe('Lisbon · \u200F3 ليالٍ'); expect(r[2]).toBe('بعد 14 يومًا');
  expect(r[3]).toContain('\u206618°\u2069');
  expect(errors).toEqual([]);
});
test('French: Book, Costs and Checklist sheets, Clear day and plurals are translated', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fr');
  const r = await page.evaluate(() => [t('Nonstop only'), t('Travel insurance'), t('Clear day'), t('3 things still to book'), t('Portugal: plug types C and F'), t('about $357 a day, $892 per person'), t('1 traveller'), t('3 nights'), t('Lisbon, 3 nights: Ready')]);
  expect(r[0]).toBe('Vols directs'); expect(r[1]).toBe('Assurance voyage'); expect(r[2]).toBe('Effacer la journée');
  expect(r[3]).toBe('3 choses encore à réserver'); expect(r[4]).toBe('Portugal : prises de type C et F');
  expect(r[5]).toContain('par jour'); expect(await page.evaluate(() => t('Passports valid at least 6 months after you come home, for everyone'))).toBe('Passeports valides au moins 6 mois après le retour, pour tous'); expect(r[6]).toBe('1 voyageur'); expect(r[7]).toBe('3 nuits'); expect(r[8]).not.toContain('(s)');
  expect(errors).toEqual([]);
});
test('Farsi: cuisine words on Plan stops are in Persian', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=fa');
  expect(await page.evaluate(() => [t(' · pizza'), t(' · tapas')])).toEqual([' · پیتزا', ' · تاپاس']);
  expect(errors).toEqual([]);
});
test('travel day says "to the centre" until a hotel is picked in the next city', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=es');
  expect(await page.evaluate(() => t('🚕 10 min to the centre'))).toBe('🚕 10 min hasta el centro');
  expect(errors).toEqual([]);
});
test('the 2-trip notice shows at most once a day, not on every visit', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { localStorage.removeItem('amova_tltold'); localStorage.removeItem(PRO_KEY); PAY.year = PAY.year || 'price_test';
    S.cities = [{ id: 'cX', name: 'Lisbon', nights: 2, lat: 38.72, lng: -9.14 }]; delete S.sample; TLIB = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]; S.tripId = 'c';
    const el = document.getElementById('toast'); el.textContent = ''; tlKeep.told = 0; tlKeep(); const first = el.textContent;
    el.textContent = ''; tlKeep.told = 0; tlKeep(); return { full: tlFull(), first, second: el.textContent }; });
  expect(r.full).toBe(true);
  expect(r.first).toContain('keeps 2 trips');
  expect(r.second).toBe('');
  expect(errors).toEqual([]);
});
test('Spanish: stay pass band, tiles, singular nights; Farsi trip date kept in one run', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=es');
  const r = await page.evaluate(() => [t('Best match'), t('To your picks'), t('✓ Free cancellation'), t('Porto · 1 night'), t('Lisbon · 3 nights'), t('Café do Forte · coffee shop')]);
  expect(r).toEqual(['Mejor opción', 'Hasta tus elecciones', '✓ Cancelación gratuita', 'Porto · 1 noche', 'Lisbon · 3 noches', 'Café do Forte · cafetería']);
  expect(await page.evaluate(() => [t(' · coffee shop'), t(' · ★ 4.5 · coffee shop')])).toEqual([' · cafetería', ' · ★ 4,5 · cafetería']);
  await openWho(page, '&lang=fa');
  const n = await page.evaluate(() => autoTripName({ cities: [{ name: 'Lisbon', nights: 3 }, { name: 'Porto', nights: 2 }], settings: { startDate: '2027-01-06' } }));
  expect(n.startsWith(/staging/.test(process.env.AMOVA_PAGE || '') ? 'Lisbon و Porto · \u2067' : 'Lisbon + Porto · \u2067')).toBe(true);   // staging: trip titles
  expect(n.endsWith('\u2069')).toBe(true);
  expect(errors).toEqual([]);
});
test('Spanish: travel-day block and hotel cards are translated', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=es');
  const r = await page.evaluate(() => [t('Check out · Hotel Lisboa Plaza'), t('🚕 10 min to your hotel'), t('Stay here'), t('🛏️ 55 rooms'), t('🚶 ~44 min to your picks'), t('Wander, or ')]);
  expect(r).toEqual(['Salida del hotel · Hotel Lisboa Plaza', '🚕 10 min hasta tu hotel', 'Alojarme aquí', '🛏️ 55 habitaciones', '🚶 ~44 min hasta tus elecciones', 'Pasea, o ']);
  expect(errors).toEqual([]);
});
test('Spanish: Stay heading, wait time and rain chance are translated', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&lang=es');
  const r = await page.evaluate(() => [t('Where will you stay in Lisbon?'), t('09:30 · 60 min · ⏳ 4 min wait'), t('18° / 12° · 23% chance of rain'), t('NEXT UP')]);
  expect(r).toEqual(['¿Dónde te alojarás en Lisbon?', '09:30 · 60 min · ⏳ 4 min de espera', '18° / 12° · 23 % de probabilidad de lluvia', 'A CONTINUACIÓN']);
  expect(errors).toEqual([]);
});
test('a re-plan from far away leaves the day as it is; nearby it re-plans', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  const r = await page.evaluate(async () => {
    S.track.day = 0; const ids = dayOrder(0).map(o => o.id), first = pById(ids[0]), before = JSON.stringify(PL().days[0].seq);
    S.track.points.push({ lat: first.lat + 10, lng: first.lng, t: Date.now(), on: true, d: 0, c: 600 });   // a phone in another country
    await replan(false);
    const far = { same: JSON.stringify(PL().days[0].seq) === before, replan: PL().days[0].replan };
    S.track.points.push({ lat: first.lat + 0.001, lng: first.lng, t: Date.now(), on: true, d: 0, c: 600 });   // next to the day's first stop
    await replan(false);
    return { far, nearReplan: !!PL().days[0].replan };
  });
  expect(r.far.same).toBe(true); expect(r.far.replan).toBeFalsy(); expect(r.nearReplan).toBe(true);
  expect(errors).toEqual([]);
});
test('trip survives a reload and stays in test storage', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  await page.reload(); await expect(page.locator('#cityList')).toContainText('Roma');
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys).toContain('roam_v2_test'); expect(keys).not.toContain('roam_v2');
});

test('share and export never include accounts or keys', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  const t = await page.evaluate(() => { S.account = { email: 'a@b.c' }; S.links = [{ email: 'a@b.c', tok: 'x' }]; S.ai = { key: 'sk-secret' }; S.settings.gkey = 'AIzaSecret'; return JSON.stringify(tripForCloud()); });
  expect(t).not.toMatch(/sk-secret|AIzaSecret|a@b\.c/);
  const c = await page.evaluate(() => JSON.stringify(cleanTrip({ v: 2, cities: [{ name: '<img src=x onerror=alert(1)>', lat: 1, lng: 2 }], places: [], links: [1], ai: { key: 'k' }, account: {} })));
  expect(c).not.toMatch(/"links"|"ai"|"account"/);
});

test('settings work as a dialog from the keyboard', async ({ page }) => {
  await offline(page); await open(page); await skipWelcome(page);
  if (await page.locator('#gear').isVisible()) { await page.focus('#gear'); await page.keyboard.press('Enter'); }
  else { await page.focus('#pRow'); await page.keyboard.press('Enter'); await page.focus('#acMenu [data-a="set"]'); await page.keyboard.press('Enter'); }   // staging: Settings opens from the account menu
  const sheet = page.locator('#setSheet'); await expect(sheet).toHaveClass(/\bon\b/);
  await expect(sheet).toHaveAttribute('role', 'dialog');
  await page.keyboard.press('Escape'); await expect(sheet).not.toHaveClass(/\bon\b/);
});

test('day rhythm can be changed with arrow keys', async ({ page }) => {
  await offline(page); await open(page); await skipWelcome(page); await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-prefs');
  const h = page.locator('#rhTrk [data-rh="start"]'); const before = await h.getAttribute('aria-valuenow');
  await h.focus(); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#rhTrk [data-rh="start"]')).toHaveAttribute('aria-valuenow', String(+before + 15));
  await expect(page.locator('#rhTrk [data-rh="start"]')).toBeFocused();
});

test('no serious accessibility problems on any screen', async ({ page }) => {
  await offline(page); await open(page); await page.waitForTimeout(1000);
  expect(await axeViolations(page), 'welcome').toEqual([]);
  await skipWelcome(page); await page.waitForTimeout(600);
  expect(await axeViolations(page), 'empty trip').toEqual([]);
  await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load');
  for (const s of ['where', 'explore', 'stay', 'plan', 'go']) { await page.click(`.step[data-step="${s}"]`); await page.waitForTimeout(700); expect(await axeViolations(page), s).toEqual([]); }
  await page.locator('#gear').dispatchEvent('click'); expect(await axeViolations(page), 'settings').toEqual([]);
});

test('a crash is reported once to the Amova server, without trip data', async ({ page }) => {
  await offline(page); const sent = [];
  await page.route('**/api.amovatravel.com/err', r => { sent.push(r.request().postData()); r.fulfill({ body: '{}' }); });
  await open(page); await skipWelcome(page);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) setTimeout(() => { throw new Error('test boom'); }, 10 * i); });
  await page.waitForTimeout(600);
  expect(sent.length).toBe(1); const b = JSON.parse(sent[0]);
  expect(b.m).toContain('test boom'); expect(b.t).toBe(1); expect(Object.keys(b).sort()).toEqual(['m', 's', 't', 'ua', 'v']);
});

test('rental car: compare links use trip dates, and a booked car shows in the plan', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="where"]');
  await expect(page.locator('[data-car="want"]')).toHaveCount(0);   // one-city trip: no car prompt until the traveller picks driving
  if (await page.locator('#v-where.bp-fold').count()) await page.locator('[data-bpedit]').first().click();   // Bento Pass: trip details fold behind a tile
  await page.click('#mode .pill[data-v="drive"]');
  const kayak = page.locator('#carBox a', { hasText: 'KAYAK' });
  const d1 = await page.evaluate(() => tripDates()[0]);
  await expect(kayak).toHaveAttribute('href', new RegExp('kayak\\.com/cars/Roma.*/' + d1 + '-10h/'));
  await expect(page.locator('#mode .pill[data-v="drive"]')).toHaveClass(/\bon\b/);
  await page.screenshot({ path: 'test-results/car-card.png' });
  await page.click('[data-car="book"]'); await page.fill('[data-cardr="company"]', 'Hertz'); await page.click('[data-car="save"]');
  await expect(page.locator('#carBox')).toContainText('Hertz · booked');
  await page.click('.step[data-step="plan"]');
  await expect(page.locator('#planOut .carline').first()).toContainText('Pick up Hertz car');
  expect(errors).toEqual([]);
});

test('map switches to the backup style when the main map service is down', async ({ page }) => {
  await offline(page); let backup = 0;
  await page.route('**/tiles.openfreemap.org/**', r => r.abort());
  await page.route('**/tiles.versatiles.org/**', r => { backup++; r.fulfill({ body: '{"version":8,"sources":{},"layers":[{"id":"background","type":"background"}]}', contentType: 'application/json' }); });
  await open(page); await skipWelcome(page);
  await expect.poll(() => page.evaluate(() => typeof mapOK !== 'undefined' && mapOK), { timeout: 15000 }).toBe(true);
  expect(backup).toBeGreaterThan(0);
});

test('feedback form sends the message to the Amova server', async ({ page }) => {
  await offline(page); let body = null;
  await page.route('**/api.amovatravel.com/feedback', r => { body = JSON.parse(r.request().postData()); r.fulfill({ body: '{"ok":true}', contentType: 'application/json' }); });
  await open(page); await skipWelcome(page); await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-help'); await page.click('#stab-help button.hrow');
  await expect(page.locator('#fbSheet')).toHaveClass(/\bon\b/);
  await page.fill('#fbMsg', 'Love the rental car option'); await page.click('#fbSend');
  await expect(page.locator('#fbSheet')).not.toHaveClass(/\bon\b/);
  expect(body.m).toBe('Love the rental car option');
});

test('a trip link made by the Claude/ChatGPT connector opens as a plan, before any hotel is chosen', async ({ page }) => {
  const errors = await offline(page); const hash = require('fs').readFileSync(require('path').join(__dirname, 'fixtures/mcp-hash.txt'), 'utf8').trim();
  await open(page, '#' + hash);
  await expect(page.locator('#welSheet')).not.toHaveClass(/\bon\b/);
  await expect(page.locator('.step[data-step="plan"]')).toHaveClass(/\bon\b/);
  await expect(page.locator('#planOut')).toContainText('Days in Rome start from the city centre until you choose a hotel', { timeout: 20000 });
  expect(await page.evaluate(() => PL().days.length === tripDates().length && PL().days.length > 0)).toBe(true);
  await page.evaluate(() => { S.cur = cities()[0].id; addPlace({ name: 'Hotel Artemide', lat: 41.9003, lng: 12.4925, type: 'base' }); });
  expect(await page.evaluate(() => bases().map(b => b.name))).toEqual(['Hotel Artemide']);
  expect(await page.evaluate(() => S.places.map(p => p.name))).toContain("St. Peter's Basilica");
  expect(errors).toEqual([]);
});

test('Add to calendar writes the plan into the connected Google calendar', async ({ page }) => {
  await offline(page); const posted = [];
  await page.route('**/api.amovatravel.com/wx**', r => r.fulfill({ body: '{"timezone":"Europe/Rome"}', contentType: 'application/json' }));
  await page.route('**/www.googleapis.com/calendar/v3/calendars/primary/events', r => { posted.push(JSON.parse(r.request().postData())); r.fulfill({ body: JSON.stringify({ id: 'ev' + posted.length }), contentType: 'application/json' }); });
  await open(page); await page.evaluate(() => { if (typeof PRO_KEY !== 'undefined') localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 1e10, plan: 'year' })); }); await demoTrip(page);
  await page.evaluate(() => { S.account = { provider: 'google', email: 't@example.com', name: 'T' }; S.links = [{ prov: 'google', email: 't@example.com', token: 'x', exp: Date.now() + 3e6, mail: true, cal: true, calw: true }]; saveNow(); });
  await page.click('.step[data-step="plan"]'); await page.click('#ics');
  await expect.poll(() => posted.length, { timeout: 15000 }).toBeGreaterThan(3);
  expect(posted[0].start.timeZone).toBe('Europe/Rome'); expect(posted[0].start.dateTime).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/);
  await expect(page.locator('#toast')).toContainText('added to Google Calendar');
});

test('opening hours from OpenStreetMap set visit times and flag closed days', async ({ page }) => {
  await offline(page);
  await page.route('**/api.amovatravel.com/cache/overpass', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ elements: [
    { type: 'way', center: { lat: 41.8902, lon: 12.4922 }, tags: { name: 'Colosseo', 'name:en': 'Colosseum', opening_hours: 'Mo-Su 08:30-19:15' } },
    { type: 'node', lat: 41.8986, lon: 12.4769, tags: { name: 'Pantheon', opening_hours: 'Mo-Su 09:00-19:00; ' + ['Su','Mo','Tu','We','Th','Fr','Sa'][new Date(Date.now() + 864e5).getDay()] + ' off' } }] }) }));
  await open(page); await demoTrip(page);
  await page.evaluate(() => { S.places.forEach(p => { delete p.ohChk; if (p.name === 'Colosseum') { p.open = ''; p.close = ''; } }); S.planHash = null; save(); });
  await page.click('.step[data-step="plan"]');
  await expect(page.locator('#planOut')).toContainText('Day 1');
  const col = await page.evaluate(() => S.places.find(p => p.name === 'Colosseum'));
  expect(col.oh).toBe('Mo-Su 08:30-19:15'); expect(col.open).toBe('08:30');
  const pan = await page.evaluate(() => [S.places.find(p => p.name === 'Pantheon').oh, closedOn(S.places.find(p => p.name === 'Pantheon'), 0)]);
  expect(pan[1]).toBe(true);
});

test('Save map offline stores the trip area map pieces', async ({ browser }) => {
  test.setTimeout(150000);
  // the app's service worker would fetch map pieces itself, past these fakes, from the real tile server: block it so the test stays offline
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage();
  await offline(page);
  await page.route('**/tiles.openfreemap.org/planet', r => r.fulfill({ contentType: 'application/json', body: '{"tiles":["https://tiles.openfreemap.org/planet/v1/{z}/{x}/{y}.pbf"],"maxzoom":14}' }));
  await page.route('**/tiles.openfreemap.org/styles/liberty', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: 8, sprite: 'https://tiles.openfreemap.org/sprites/x/ofm', glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: {}, layers: [{ id: 'l', type: 'symbol', layout: { 'text-font': ['Noto Sans Regular'] } }] }) }));
  await page.route(/tiles\.openfreemap\.org\/(planet\/v1|fonts|sprites)/, r => r.fulfill({ body: 'x' }));
  await page.route('**/cdnjs.cloudflare.com/**', r => r.fulfill({ body: '/* lib */', contentType: 'text/javascript' }));
  await open(page); await page.evaluate(() => { if (typeof PRO_KEY !== 'undefined') localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 1e10, plan: 'year' })); }); await demoTrip(page); await page.click('.step[data-step="plan"]');
  await expect(page.locator('#planOut')).toContainText('Day 1');
  // the plan can redraw right after it appears and swap in a new button, losing the click: click again until saving starts
  const offl = await planAct(page, '#offl');
  await expect(async () => { if ((await offl.textContent()).trim() === 'Save map offline') await offl.click(); await expect(offl).not.toHaveText('Save map offline', { timeout: 3000 }); }).toPass({ timeout: 30000 });
  await expect(offl).toHaveText('Map saved offline ✓', { timeout: 90000 });   // thousands of map pieces: slow CI runners need more than 30 s
  const n = await page.evaluate(async () => (await (await caches.open('amova-offline-v1')).keys()).filter(r => r.url.endsWith('.pbf') && r.url.includes('/planet/v1/14/')).length);
  expect(n).toBeGreaterThan(4);
  await ctx.close();
});

test('live trip: a companion with the edit link changes the trip and the owner sees it', async ({ browser }) => {
  const rooms = {}; let n = 0;
  const mockLive = async page => { await offline(page); await page.route(/api\.amovatravel\.com\/live/, async r => {
    const req = r.request(), u = new URL(req.url()), m = u.pathname.match(/^\/live\/?([^/]*)$/), key = req.headers()['x-live-key'], J = (b, s = 200) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(b) });
    if (req.method() === 'POST') { const id = 'room' + (++n) + 'abcd'; rooms[id] = { trip: JSON.parse(req.postData()).trip, rev: 1 }; return J({ id, edit: 'editkey123456', owner: 'ownerkey123456', rev: 1 }); }
    const room = rooms[m[1]]; if (!room) return J({ error: 'not found' }, 404);
    if (req.method() === 'GET') { const since = +u.searchParams.get('since') || 0; return J(since >= room.rev ? { rev: room.rev } : room); }
    if (req.method() === 'PUT') { const b = JSON.parse(req.postData()); if (b.base !== room.rev) return J({ error: 'changed', ...room }, 409); room.trip = b.trip; room.rev++; return J({ ok: true, rev: room.rev }); }
    return J({ ok: true }); }); };
  const a = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(); await mockLive(a); await open(a); await a.evaluate(() => { if (typeof PRO_KEY !== 'undefined') localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 1e10, plan: 'year' })); }); await demoTrip(a);
  await a.click('.step[data-step="plan"]'); await a.click('#shareB'); await a.click('#liveGo');
  await expect(a.locator('#shareIn')).toContainText('Live trip is on');
  const editLink = await a.evaluate(() => liveUrl(true)); expect(editLink).toMatch(/#live=room1abcd\.editkey123456$/);
  const b = await (await browser.newContext({ serviceWorkers: 'block' })).newPage(); await mockLive(b);
  await open(b, '#live=room1abcd.editkey123456');
  await expect.poll(() => b.evaluate(() => S.live?.role)).toBe('edit');
  await b.evaluate(() => { S.cur = S.cities[0].id; addPlace({ name: 'Mouth of Truth', lat: 41.8881, lng: 12.4814 }); saveNow(); });
  await expect.poll(() => rooms.room1abcd.rev, { timeout: 10000 }).toBe(2);
  await a.evaluate(() => livePoll());
  await expect.poll(() => a.evaluate(() => S.places.some(p => p.name === 'Mouth of Truth'))).toBe(true);
});

test('Farsi: the app switches language and reads right to left', async ({ page }) => {
  const errors = await offline(page); await page.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('amova_lang', 'fa'); } });
  await open(page); await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#dest')).toHaveAttribute('placeholder', /\S/); await expect(page.locator('#welSheet')).not.toHaveClass(/\bon\b/);
  await page.locator('#gear').dispatchEvent('click');
  await expect(page.locator('#setSheet h2').first()).toHaveText('تنظیمات');
  await page.selectOption('#langSel', 'en'); await page.waitForLoadState('load');
  await expect(page.locator('html')).not.toHaveAttribute('dir', 'rtl');
  expect(errors).toEqual([]);
});

// Chinese (simplified), Russian and Italian (Dec 29): each keeps its words in assets/lang/<code>.js, loaded only when chosen
for (const [lang, tag, home, city] of [['zh', 'zh-Hans', '设置', '罗马'], ['ru', 'ru', 'Настройки', 'Рим'], ['it', 'it', 'Impostazioni', 'Roma']]) test(`new language ${lang}: words load, Settings translate, a city typed in it is found, English comes back`, async ({ page }) => {
  const errors = await offline(page), asked = []; page.on('request', r => { if (/assets\/lang\//.test(r.url())) asked.push(r.url()); });
  let q = ''; page.on('request', r => { if (/photon\.komoot\.io\/api/.test(r.url())) q = new URL(r.url()).searchParams.get('q'); });
  await page.addInitScript(l => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.setItem('amova_lang', l); } }, lang);
  await open(page); await expect(page.locator('html')).toHaveAttribute('lang', tag); await expect(page.locator('html')).not.toHaveAttribute('dir', 'rtl');
  expect(asked.length).toBe(1); expect(asked[0]).toContain(`assets/lang/${lang}.js?v=`);
  await expect(page.locator('#dest')).not.toHaveAttribute('placeholder', 'Where are you going?');
  await page.locator('#gear').dispatchEvent('click'); await expect(page.locator('#setSheet h2').first()).toHaveText(home);
  const w = await page.evaluate(() => [t('1 night'), t('3 nights'), t('5 nights'), t('21 nights')]); expect(new Set(w).size).toBe(4); for (const x of w) expect(x).not.toMatch(/night/);
  if (lang === 'ru') { expect(w[0]).toMatch(/ночь$/); expect(w[1]).toMatch(/ночи$/); expect(w[2]).toMatch(/ночей$/); expect(w[3]).toMatch(/ночь$/); }
  await page.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); go('where'); });
  await page.locator('#dest').fill(city); await expect(page.locator('#destDrop div').first()).toBeVisible(); expect(q).toMatch(/^Rom[ea]$/);
  await page.locator('#gear').dispatchEvent('click'); await page.selectOption('#langSel', 'en'); await page.waitForLoadState('load'); asked.length = 0;
  await expect(page.locator('html')).toHaveAttribute('lang', 'en'); await expect(page.locator('#dest')).toHaveAttribute('placeholder', /^(Where are you going\?|Add a city)$/); expect(asked).toEqual([]);
  expect(errors).toEqual([]);
});

test('rain-aware days: on a rainy forecast day, outdoor sights move to a dry day', async ({ page }) => {
  // The demo trip starts a set number of days from today, so which weekday each sight lands on (and its closing days)
  // moves with the calendar. Pin "today" to a date where a swap is possible, so the test checks the logic, not the date.
  await page.addInitScript(() => { const off = new Date('2026-12-22T12:00:00Z') - Date.now(), D = Date;
    class FD extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }
    window.Date = FD; });
  const errors = await offline(page);
  await page.route('**/api.amovatravel.com/wx?k=forecast**', r => { const u = new URL(r.request().url()), s = u.searchParams.get('start_date'), e = u.searchParams.get('end_date');
    if (!s) return r.fulfill({ body: '{"timezone":"Europe/Rome"}', contentType: 'application/json' });
    const time = []; for (let d = new Date(s + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= e; d.setUTCDate(d.getUTCDate() + 1)) time.push(d.toISOString().slice(0, 10));
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ timezone: 'Europe/Rome', daily: { time, weather_code: time.map((_, i) => i === 0 ? 63 : 1), temperature_2m_max: time.map(() => 20), temperature_2m_min: time.map(() => 12), precipitation_probability_max: time.map((_, i) => i === 0 ? 90 : 5) } }) }); });
  await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]');
  await expect.poll(() => page.evaluate(() => !!S.plans && (PL().days[0]?.rainSwap != null || (wxOf(0)?.rain === 90 && PL().days.length > 1))), { timeout: 20000 }).toBe(true);
  const r = await page.evaluate(() => { const out = di => PL().days[di].seq.filter(id => wxKind(pById(id)) < 0).length; return { wet: out(0), dry: Math.max(...PL().days.slice(1).map((_, i) => out(i + 1))), swapped: PL().days[0].rainSwap != null }; });
  expect(r.wet).toBeLessThanOrEqual(r.dry);
  if (r.swapped) { await expect(page.locator('#planOut')).toContainText('Rain is likely'); await page.getByText('Keep the original order').click(); expect(await page.evaluate(() => PL().days[0].noRain)).toBe(true); }
  console.log('rain test', JSON.stringify(r));
  expect(errors).toEqual([]);
});

test('a place added while the travel times are still loading does not break the day planner (Dec 25 error report)', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]');
  await expect.poll(() => page.evaluate(() => !!S.plans && !!S.matrix)).toBe(true);
  const r = await page.evaluate(() => {
    // the race: the matrix was built for the old list, then a place arrives before the next matrix is ready
    const src = S.places.find(p => p.type !== 'base'), n = { ...src, id: 'race-' + Date.now(), lat: src.lat + 0.004, lng: src.lng + 0.003, pin: null };
    S.places.push(n);
    const ctx = buildCtx(), k = ctx.stops.findIndex(st => st.id === n.id), other = ctx.stops.findIndex(st => st.id !== n.id);
    let threw = null; try { Core.simulateDay(ctx, buildDays()[0], [k, other]); } catch (e) { threw = String(e); }
    const out = { rows: ctx.dur.length, places: S.places.length, cell: ctx.dur[ctx.stops[k].idx][ctx.stops[other].idx], threw };
    S.places = S.places.filter(p => p.id !== n.id); return out;
  });
  expect(r.threw).toBeNull(); expect(r.rows).toBe(r.places); expect(Number.isFinite(r.cell)).toBe(true);
  expect(errors).toEqual([]);
});

test('book-ahead warnings link timed-ticket sights to their official sites', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]');
  const notes = page.locator('#planOut .navnote', { hasText: 'Book ahead' });
  for (let i = 0; i < 3 && !(await notes.count()); i++) { await page.locator('.dcard').nth(i + 1).click().catch(() => {}); await page.waitForTimeout(500); }
  await expect(notes.first()).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => PL().days.map((_, i) => bookNote(i)).join(' '))).toContain('https://ticketing.colosseo.it');
  await expect(page.locator('#planOut .sug', { hasText: 'Book ahead' }).first()).toBeVisible();
  expect(await page.evaluate(() => [bookInfo({ name: 'Palazzo Ducale', city: null })?.url ?? null, bookInfo({ name: 'Pantheon' })])).toEqual([null, null]);
  expect(errors).toEqual([]);
});

test('Trip costs: total and per day for everyone; breakdown, ways to save and CSV with Pro', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  stagingOnly();
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  await page.evaluate(() => { S.settings.modes = ['walk', 'metro', 'taxi']; PAY.year = ''; });   // payments off: Pro features open
  await (await planAct(page, '#costB')).click(); await expect(page.locator('#costSheet')).toBeVisible();
  const T = await page.evaluate(() => tripCosts());
  expect(T.total).toBeGreaterThan(0); expect(T.perDay.length).toBe(await page.evaluate(() => tripDates().length));
  expect(T.perDay.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(T.total);
  expect(Object.keys(T.by)).toEqual(expect.arrayContaining(['Stay', 'Food', 'Getting around']));
  expect(T.save[0].t).toContain('metro');
  await expect(page.locator('#costIn .cbar').first()).toBeVisible();   
  await expect(page.locator('#costIn .csave').first()).toContainText('saves about');
  const dl = page.waitForEvent('download'); await page.click('#costCsv'); expect((await dl).suggestedFilename()).toBe('amova-trip-costs.csv');
  await page.click('#costIn [data-close]'); await expect(page.locator('#costSheet')).toBeHidden();
  await page.evaluate(() => { PAY.year = 'https://buy.stripe.com/test_year'; localStorage.removeItem(PRO_KEY); });   // payments on, not Pro: total only, then the paywall
  await (await planAct(page, '#costB')).click(); await expect(page.locator('#costIn .ctot')).toBeVisible(); await expect(page.locator('#costIn .cbar')).toHaveCount(0);
  await page.click('#costPro'); await expect(page.locator('#costSheet')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Print day sheets makes one page per day', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await page.evaluate(() => { window.print = () => { window.__printed = 1; }; });
  await (await planAct(page, '#printB')).click(); await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);
  expect(await page.locator('#printBox .psheet').count()).toBe(await page.evaluate(() => tripDates().length));
  await page.emulateMedia({ media: 'print' }); await expect(page.locator('#printBox')).toBeVisible(); await expect(page.locator('#body')).toBeHidden();
  expect(errors).toEqual([]);
});

test('hotel prices: live prices from the Amova server, compare links with trip dates, cheapest first', async ({ page }) => {
  const errors = await offline(page); let asked = null;
  const H = (name, lat, lng) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: { name, osm_value: 'hotel', district: 'Monti' } });
  await page.route(/photon\.komoot\.io\/api\/\?.*osm_tag=tourism%3Ahotel|photon\.komoot\.io\/api\/\?.*osm_tag=tourism:hotel/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [H('Hotel Artemide', 41.9003, 12.4935), H('Hotel Quirinale', 41.9009, 12.4951)] }) }));
  await page.route('**/api.amovatravel.com/hotel-rates', r => { asked = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, currency: 'CAD', hotels: [
    { name: 'Hotel Artemide', lat: 41.9003, lng: 12.4935, available: true, total: 900, cur: 'CAD', refundable: true },
    { name: 'Hotel Quirinale', lat: 41.9009, lng: 12.4951, available: false },
    { name: 'Hotel Centro Budget', lat: 41.8990, lng: 12.4960, stars: 2, available: true, total: 300, cur: 'CAD', refundable: false }] }) }); });
  await open(page); await demoTrip(page);
  await page.click('.step[data-step="stay"]');
  const art = page.locator('.hcard', { hasText: 'Hotel Artemide' });
  await expect(art.locator('.hrate')).toContainText('per night');
  await expect(art.locator('.hrate')).toContainText('Free cancellation');
  await expect(page.locator('.hcard', { hasText: 'Hotel Quirinale' }).locator('.hrate')).toContainText('No rooms left for your dates');
  const { ci, co, n } = await page.evaluate(() => { const s = stayOf({ city: cur().id }); return { ci: s.ci, co: s.co, n: s.n }; });
  expect(asked.checkin).toBe(ci); expect(asked.checkout).toBe(co);
  await expect(art.locator('.hrate b')).toContainText(String(Math.round(900 / n)));
  await art.locator('[data-cmp]').click();
  await expect(art.locator('.hcmp a', { hasText: 'Expedia' })).toHaveAttribute('href', new RegExp('startDate=' + ci + '&endDate=' + co));
  await expect(art.locator('.hcmp a', { hasText: 'Agoda' })).toHaveCount(0); await expect(art.locator('.hcmp a', { hasText: 'Trip.com' })).toHaveCount(0);   // removed: their links opened empty (site test Dec 29)
  await page.screenshot({ path: 'test-results/hotel-prices.png' });
  await page.click('[data-hf="cheap"]');
  await expect(page.locator('.hcard').first()).toContainText('Hotel Centro Budget');
  expect(errors).toEqual([]);
});

test('hotel prices stay hidden until the server has a price source; compare links still work', async ({ page }) => {
  const errors = await offline(page);
  await page.route(/photon\.komoot\.io\/api\/\?.*osm_tag=tourism/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [12.4935, 41.9003] }, properties: { name: 'Hotel Artemide', osm_value: 'hotel' } }] }) }));
  await page.route('**/api.amovatravel.com/hotel-rates', r => r.fulfill({ contentType: 'application/json', body: '{"enabled":false}' }));
  await open(page); await demoTrip(page);
  await page.click('.step[data-step="stay"]');
  const art = page.locator('.hcard', { hasText: 'Hotel Artemide' });
  await expect(art).toBeVisible(); await expect(art.locator('.hrate')).toHaveCount(0);
  await expect(page.locator('[data-hf="cheap"]')).toHaveCount(0);
  await art.locator('[data-cmp]').click();
  await expect(art.locator('.hcmp a')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('iPhone Live Activity: Go navigation sends the next stop to the lock screen and ends it on exit', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  await page.click('.step[data-step="go"]');
  await page.evaluate(() => { window.__la = []; const rec = n => b => { window.__la.push([n, b]); return Promise.resolve(n === 'start' ? { started: true } : { ok: true }); };
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AmovaLiveActivity: { start: rec('start'), update: rec('update'), end: rec('end') } } }; });
  await page.click('#navStart');
  await expect.poll(() => page.evaluate(() => window.__la.length)).toBeGreaterThan(0);   // the lock screen started; only then move, so the move is a change it must receive
  await page.evaluate(() => { const t = navTarget(); navUpdate({ lat: t.p.lat + 0.004, lng: t.p.lng }); });
  await expect.poll(() => page.evaluate(() => window.__la.length), { timeout: 20000 }).toBeGreaterThan(1);
  const kind = await page.evaluate(() => window.__la[0][0]), body = await page.evaluate(() => window.__la[window.__la.length - 1][1]);
  const next = await page.evaluate(() => navTarget().p.name);
  expect(kind).toBe('start'); expect(body.stop).toBe(next); expect(body.day).toMatch(/^Day 1 · /);
  expect(body.distance).toMatch(/m|km/); expect(body.arrive).toBeGreaterThan(Date.now()); expect(body.stopsLeft).toBeGreaterThan(0);
  await page.click('#navExit');
  await expect.poll(() => page.evaluate(() => window.__la.some(x => x[0] === 'end'))).toBe(true);
  expect(errors).toEqual([]);
});

test('leave-time reminders: the phone gets "Leave in 10 min for …" at the right moment in the city time zone', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  expect(await page.evaluate(() => zonedMs('2026-12-03', 600, 'Europe/Rome'))).toBe(Date.UTC(2026, 11, 3, 9, 0));
  await page.evaluate(() => { window.__sched = []; window.Capacitor = { isNativePlatform: () => true, Plugins: { LocalNotifications: {
    requestPermissions: async () => ({ display: 'granted' }), cancel: async () => ({}), schedule: async o => { window.__sched.push(...o.notifications); return {}; } } } };
    S.cities.forEach(c => c.tz = 'Europe/Rome'); const d = new Date(Date.now() + 3 * 864e5); S.settings.startDate = d.toISOString().slice(0, 10); save(); });
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-prefs'); await page.click('[data-rem="10"]');
  await expect.poll(() => page.evaluate(() => window.__sched.length)).toBeGreaterThan(2);
  const first = await page.evaluate(() => { const n = window.__sched[0], ctx = buildCtx(), days = buildDays(), leg = daySim(ctx, days, 0).sim.ev.find(e => e.type === 'leg' && e.min >= 3 && S.places[e.to]?.type !== 'base');
    return { title: n.title, at: +new Date(n.schedule.at), want: zonedMs(days[0].date, Math.round(leg.start - 10), 'Europe/Rome'), name: S.places[leg.to].name }; });
  expect(first.title).toBe('Leave in 10 min for ' + first.name); expect(first.at).toBe(first.want);
  expect(await page.locator('#remNote').textContent()).toContain('even when Amova is closed');
  expect(errors).toEqual([]);
});

test('Amova Pro: free until payments are switched on; then Pro features open the paywall and buying goes to Stripe for this account', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  stagingOnly();
  const errors = await offline(page); await open(page); await demoTrip(page);
  const links = await page.evaluate(() => ({ ...PAY })); expect(links.year).toMatch(/^https:\/\/buy\.stripe\.com\//); expect(links.portal).toMatch(/^https:\/\/billing\.stripe\.com\//);
  await page.evaluate(() => { PAY.year = ''; });
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  expect(await page.evaluate(() => isPro())).toBe(true);   // payments off → everything free
  await page.evaluate(() => { PAY.year = 'https://buy.stripe.com/test_year'; PAY.pass = 'https://buy.stripe.com/test_pass'; localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); S.account = { provider: 'google', email: 'a@b.com', name: 'A' }; });
  await page.route('**/api.amovatravel.com/me/pro', r => r.fulfill({ contentType: 'application/json', body: '{"pro":false}' }));
  await (await planAct(page, '#offl')).click();
  await expect(page.locator('#proSheet')).toHaveClass(/\bon\b/);
  await expect(page.locator('#proIn')).toContainText('Offline maps comes with Trip Pass and Pro.');
  await expect(page.locator('#proIn')).toContainText('$39.99'); await expect(page.locator('#proIn')).toContainText('$9.99'); await expect(page.locator('#proIn .tier')).toHaveCount(3);
  let went = null; await page.route('https://buy.stripe.com/**', r => { went = r.request().url(); r.fulfill({ body: 'stripe' }); });
  await page.click('#proIn [data-buy="pass"]');
  await expect.poll(() => went).not.toBeNull(); await page.waitForURL(/buy\.stripe\.com/);   // arrived there, so going back does not race with the way there
  const u = new URL(went); expect(u.pathname).toBe('/test_pass');
  expect(Buffer.from(u.searchParams.get('client_reference_id'), 'base64url').toString()).toBe('google:42');
  expect(u.searchParams.get('prefilled_email')).toBe('a@b.com');
  let asked = null; await page.route('**/api.amovatravel.com/pay/checkout', r => { asked = r.request().postDataJSON(); r.fulfill({ contentType: 'application/json', body: '{"enabled":true,"url":"https://checkout.stripe.com/c/pay/cs_test_amova"}' }); });
  let branded = null; await page.route('https://checkout.stripe.com/**', r => { branded = r.request().url(); r.fulfill({ body: 'stripe' }); });
  await page.goBack().catch(() => {}); await open(page); await page.evaluate(() => { PAY.year = 'https://buy.stripe.com/test_year'; localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); openPaywall(); });
  await page.$eval('#proIn [data-buy="year"]', e => e.click());
  await expect.poll(() => branded).toContain('cs_test_amova'); expect(asked.kind).toBe('year');
  expect(errors).toEqual([]);
});

test('Amova Pro: a paid account unlocks the features and Settings shows the plan', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  stagingOnly();
  const errors = await offline(page);
  await page.route('**/api.amovatravel.com/me/pro', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ pro: true, plan: 'year', until: Date.now() + 300 * 864e5 }) }));
  await open(page); await demoTrip(page);
  await page.evaluate(async () => { PAY.year = 'https://buy.stripe.com/test_year'; localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); await refreshPro(); });
  expect(await page.evaluate(() => isPro())).toBe(true);
  await page.locator('#gear').dispatchEvent('click'); await expect(page.locator('#proBox')).toContainText('Amova Pro'); await expect(page.locator('#proBox')).toContainText('Renews');
  expect(errors).toEqual([]);
});

test('Transit: on a metro or bus leg, Go shows live departures near you with Transit credit; nothing when the server has no key', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page);
  let key = true;
  await page.route('**/api.amovatravel.com/transit/near**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(key ? { enabled: true, routes: [{ name: 'M1', color: '0055aa', text: 'ffffff', headsign: 'Duomo', stop: 'Cairoli', dist: 140, times: [{ t: Date.now() / 1000 + 240, rt: true }] }] } : { enabled: false }) }));
  await open(page);
  const first = await page.evaluate(async () => { transitCard({ lm: 'metro' }, { lat: 45.468, lng: 9.18 }); await new Promise(r => setTimeout(r, 600)); return transitCard({ lm: 'metro' }, { lat: 45.468, lng: 9.18 }); });
  expect(first).toContain('Departures near you'); expect(first).toContain('M1'); expect(first).toContain('4 min'); expect(first).toContain('alt="Powered by Transit"');
  expect(await page.evaluate(() => transitCard({ lm: 'walk' }, { lat: 45.468, lng: 9.18 }))).toBe('');
  key = false;
  const off = await page.evaluate(async () => { TR.data = null; TR.key = ''; transitCard({ lm: 'bus' }, { lat: 40, lng: 10 }); await new Promise(r => setTimeout(r, 600)); return transitCard({ lm: 'bus' }, { lat: 40, lng: 10 }); });
  expect(off).toBe('');
  expect(errors).toEqual([]);
});

test('Travel preferences: hotel and flight defaults are saved, shape the search links, and mark hotels that fit', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page);
  await open(page);
  await page.evaluate(() => openPrefs('hotel'));
  await page.$eval('#prefIn [data-ps="hotel.stars"][data-v="4"]', e => e.click());
  await page.$eval('#prefIn [data-pi="hotel.max"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, '300');
  await page.$eval('#prefIn [data-pam="breakfast"]', e => e.click());
  await page.evaluate(() => openPrefs('flight'));
  await expect(page.locator('#prefIn [data-ptab]')).toHaveCount(0); await expect(page.locator('#prefIn [data-ps="flight.stops"]')).toHaveCount(0);   // one topic per sheet; stops are chosen per trip
  await page.$eval('#prefIn [data-ps="flight.cabin"][data-v="business"]', e => e.click());
  await page.evaluate(() => { S.settings.fstops = '0'; });
  await page.$eval('#prefIn [data-pi="flight.airlines"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, 'Air Canada');
  const r = await page.evaluate(() => ({
    saved: JSON.parse(localStorage.getItem('amova.prefs')),
    book: decodeURIComponent(bookingFilters()),
    fly: flightPrefWords(),
    fit: hotelFits({ name: 'A', stars: 4, kind: 'hotel', rate: { night: 250 } }), nofit: hotelFits({ name: 'B', stars: 3, kind: 'hotel' }),
    sum: document.querySelector('#prefHotelSum').textContent }));
  expect(r.saved.hotel.stars).toBe(4); expect(r.saved.flight.cabin).toBe('business');
  expect(r.book).toContain('class=4'); expect(r.book).toContain('class=5'); expect(r.book).toContain('mealplan=1'); expect(r.book).toMatch(/price=\w+-0-300-1/);
  expect(r.fly).toContain('business class'); expect(r.fly).toContain('nonstop'); expect(r.fly).toContain('on Air Canada');
  expect(r.fit).toBe(true); expect(r.nofit).toBe(false); expect(r.sum).toContain('4★ and up');
  expect(errors).toEqual([]);
});

test('Business trips and payment information: business details and cards (last 4 only) are kept on the device', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page);
  await open(page);
  await page.evaluate(() => openBiz('biz'));
  expect(await page.locator('#bz_company').count()).toBe(0);
  await page.$eval('[data-bizon]', e => e.click());
  await page.$eval('#bz_company', e => { e.value = 'Amova Solutions Inc.'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.evaluate(() => openBiz('pay'));
  await page.$eval('[data-cadd]', e => e.click());
  await page.$eval('#cdLabel', e => { e.value = 'Work Visa'; });
  await page.$eval('#cdLast', e => { e.value = '4242424242424242'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(await page.$eval('#cdLast', e => e.value)).toBe('4242');
  await page.$eval('[data-csave]', e => e.click());
  const biz = await page.evaluate(() => JSON.parse(localStorage.getItem('amova.biz')));
  expect(biz.on).toBe(true); expect(biz.company).toBe('Amova Solutions Inc.');
  expect(biz.cards).toEqual([{ label: 'Work Visa', last4: '4242', kind: 'visa', corp: true, dflt: true }]);
  expect(JSON.stringify(biz)).not.toContain('42424242');
  expect(await page.$eval('#paySum', e => e.textContent)).toContain('Visa');
  expect(errors).toEqual([]);
});

test('Partner links carry Amova\'s partner codes once set, and Explore shows tours and tickets', async ({ page }) => {
  const errors = await offline(page, { api: 200 });
  await page.route('**/api.amovatravel.com/tours**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, tours: [{ title: 'Colosseum skip-the-line tour', url: 'https://www.viator.com/tours/x', rating: 4.7, reviews: 900, price: 59, cur: 'USD', dur: '3 h' }] }) }));
  await open(page);
  const plain = await page.evaluate(() => [aff('booking', 'https://www.booking.com/x'), aff('viator', 'https://www.viator.com/a')]);
  expect(plain).toEqual(['https://www.booking.com/x', 'https://www.viator.com/a']);
  const tagged = await page.evaluate(() => { Object.assign(AFF.booking, { awinmid: '6776', awinaffid: '123' }); AFF.expedia.camref = 'CR1'; AFF.dcars.aid = 'amova'; AFF.viator.pid = 'P00123'; AFF.gyg.pid = 'GYG1'; Object.assign(AFF.tp, { marker: '999', kiwi: '647' });
    return [aff('booking', 'https://www.booking.com/x'), aff('expedia', 'https://www.expedia.com/h'), aff('dcars', 'https://www.discovercars.com/search?location=FCO'), aff('viator', 'https://www.viator.com/a'), aff('gyg', 'https://www.getyourguide.com/s/?q=rome'), aff('kiwi', 'https://www.kiwi.com/deep?from=YVR'), aff('trip', 'https://www.trip.com/x')]; });
  expect(tagged[0]).toBe('https://www.awin1.com/cread.php?awinmid=6776&awinaffid=123&ued=' + encodeURIComponent('https://www.booking.com/x'));
  expect(tagged[1]).toContain('/affiliate?siteid=1&landingPage=');   // Expedia Group link-builder format
  expect(tagged[1]).toContain('&camref=CR1');
  expect(tagged[2]).toContain('a_aid=amova'); expect(tagged[3]).toContain('pid=P00123'); expect(tagged[4]).toContain('partner_id=GYG1');
  expect(tagged[5]).toContain('awin1.com/cread.php?awinmid=19859&awinaffid=3174242');   // Kiwi.com goes through Awin first expect(tagged[6]).toBe('https://www.trip.com/x');
  await page.evaluate(() => { S.cities = [{ id: 'c1', name: 'Rome', lat: 41.9, lng: 12.5, nights: 3 }]; S.cur = 'c1'; saveNow(); go('explore'); });
  await expect(page.locator('#exTours')).toContainText('Tours and tickets in Rome');
  await expect(page.locator('#exTours')).toContainText('Colosseum skip-the-line tour');
  await expect(page.locator('#exTours a', { hasText: 'GetYourGuide' })).toHaveAttribute('href', /partner_id=GYG1/);
  await expect(page.locator('#exTours')).toContainText('partner links');
  expect(errors.filter(e => !/503|offline/.test(e))).toEqual([]);
});

test('Amova Business: co-owners, handing over ownership, and booking travel for a traveller', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page); const API = '**/api.amovatravel.com';
  let org = { id: 'o1', name: 'Amova', owner: true, role: 'owner', ownerName: 'Hamid', ownerEmail: 'hamid@amova.com', seats: 10, members: [{ name: 'Roja', email: 'roja@amova.com', status: 'active', role: 'traveller' }] }, co = null, xfer = null, booked = null;
  await page.route(API + '/org', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ org, role: org.role, active: true }) }));
  await page.route(API + '/org/coowner', r => { co = r.request().postDataJSON(); org = { ...org, members: [{ ...org.members[0], role: co.coowner ? 'coowner' : 'traveller' }] }; r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, org }) }); });
  await page.route(API + '/org/transfer', r => { xfer = r.request().postDataJSON(); org = { ...org, owner: false, role: 'coowner', ownerName: 'Roja', ownerEmail: 'roja@amova.com', members: [{ name: 'Hamid', email: 'hamid@amova.com', status: 'active', role: 'coowner' }] }; r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, org, role: 'coowner' }) }); });
  await page.route(API + '/org/bookings', r => { if (r.request().method() === 'POST') { booked = r.request().postDataJSON(); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, booking: { ...booked, id: 'b1abcdef', name: 'Roja', added: false } }) }); } r.fulfill({ contentType: 'application/json', body: JSON.stringify({ bookings: [] }) }); });
  await open(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); openTeam('team'); });
  await expect(page.locator('#teamIn')).toContainText('Main owner');
  await page.$eval('[data-tco="roja@amova.com|1"]', e => e.click());
  await expect.poll(() => co).toMatchObject({ email: 'roja@amova.com', coowner: true }); await expect(page.locator('[data-txfer]')).toHaveCount(1);
  await page.$eval('[data-ttab="book"]', e => e.click()); await expect(page.locator('#teamIn')).toContainText('No bookings yet'); await page.$eval('[data-bknew]', e => e.click()); await page.waitForSelector('#bk_city');
  await expect(page.locator('#teamIn')).toContainText('Book for a traveller');
  await page.$eval('#bk_city', e => { e.value = 'Rome'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(page.locator('#teamIn a', { hasText: 'Booking.com' })).toHaveAttribute('href', /ss=Rome/);
  await page.$eval('#bk_title', e => { e.value = 'Hotel Artemide'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('#bk_cost', e => { e.value = '600'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('[data-bksave]', e => e.click());
  await expect.poll(() => booked).not.toBeNull(); expect(booked).toMatchObject({ kind: 'hotel', city: 'Rome', title: 'Hotel Artemide', cost: '600', email: 'roja@amova.com' });
  await expect(page.locator('#teamIn')).toContainText('Hotel Artemide');
  await page.$eval('[data-ttab="team"]', e => e.click());
  await page.$eval('[data-txfer]', e => e.click()); await page.$eval('[data-txfer]', e => e.click());
  await expect.poll(() => xfer).toMatchObject({ email: 'roja@amova.com' });
  await expect(page.locator('#teamIn')).toContainText('Co-owner'); await expect(page.locator('#teamIn')).toContainText('Roja');
  expect(errors).toEqual([]);
});

test('Amova Business: a traveller keeps Personal and Business apart, adds a company booking and attaches a receipt', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page); const API = '**/api.amovatravel.com';
  const org = { id: 'o1', name: 'Amova', owner: false, role: 'member', ownerName: 'Hamid', seats: 10 }; let put = null, up = null, sent = null;
  await page.route(API + '/org', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ org, role: 'member', active: true }) }));
  await page.route(API + '/org/bookings', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ bookings: [{ id: 'b1abcdef', email: 'roja@amova.com', name: 'Roja', kind: 'car', title: 'Hertz compact', city: 'Rome', start: '2026-12-01T10:00', cost: 90, cur: 'EUR', added: false }] }) }));
  await page.route(API + '/org/bookings/b1abcdef', r => { put = r.request().postDataJSON(); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await page.route(API + '/org/receipts', r => { up = r.request().postDataJSON(); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, id: 'rc1234567890' }) }); });
  await page.route(API + '/org/reports', r => { if (r.request().method() === 'POST') { sent = r.request().postDataJSON(); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, report: { id: 'r9abcdef', title: sent.title, items: sent.items, currency: sent.currency, total: 90, status: 'submitted' } }) }); } r.fulfill({ contentType: 'application/json', body: '{"reports":[]}' }); });
  await page.route(API + '/me/trip**', r => r.fulfill({ contentType: 'application/json', body: '{"trip":null}' }));
  await open(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('microsoft:7') + '.9999999999.sig'); S.account = { name: 'Roja', email: 'roja@amova.com' }; S.cities = [{ id: 'cP', name: 'Lisbon', lat: 38.7, lng: -9.1, nights: 2 }]; saveNow(); keepOrg({ org: { id: 'o1', name: 'Amova', role: 'member', seats: 10 }, role: 'member', active: true }); });
  await expect(page.locator('#wsBtn')).toBeVisible(); await expect(page.locator('#wsBtn')).toContainText('Personal');
  await expect(page.locator('#wsBtn [data-ws]')).toHaveCount(0);   // the top only shows the trip type; it is picked on Who
  await page.evaluate(() => { go('who'); renderWho(); }); await page.waitForTimeout(600); await page.$eval('#whoBox [data-ws="biz"]', e => e.click()); await expect.poll(() => page.evaluate(() => typeof WS !== 'undefined' && WS === 'biz' && document.readyState === 'complete').catch(() => false), { timeout: 15000 }).toBe(true); await page.waitForTimeout(1200); await page.waitForTimeout(800);
  await expect(page.locator('#wsBtn')).toContainText('Business trip');
  await expect(page.locator(`.step[data-step="${/staging/.test(process.env.AMOVA_PAGE || '') ? 'where' : 'who'}"]`)).toHaveClass(/\bon\b/);   // switching to Business stays on Who (staging: Who's coming on Where)
  expect(await page.evaluate(() => [WS, cities().length, JSON.parse(localStorage.getItem(SKEY)).cities.length])).toEqual(['biz', 0, 1]);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('microsoft:7') + '.9999999999.sig'); S.account = { name: 'Roja', email: 'roja@amova.com' }; keepOrg({ org: { id: 'o1', name: 'Amova', role: 'member', seats: 10 }, role: 'member', active: true }); });
  await page.evaluate(() => openTeam('book'));
  await expect(page.locator('#teamIn')).toContainText('Hertz compact'); await expect(page.locator('[data-bkadd]')).toHaveCount(1);
  await page.$eval('[data-bkadd]', e => e.click());
  await expect.poll(() => put).toMatchObject({ added: true }); await expect(page.locator('#teamIn')).toContainText('In the trip');
  expect(await page.evaluate(() => S.cobook.map(b => b.title))).toEqual(['Hertz compact']);
  await page.$eval('[data-ttab="reports"]', e => e.click()); await expect(page.locator('#teamIn')).toContainText('not submitted a cost report');
  await expect(async () => { await page.$eval('[data-rnew]', e => e.click()); await expect(page.locator('#teamIn')).toContainText('Paid by company', { timeout: 1000 }); }).toPass({ timeout: 8000 });
  await expect(page.locator('#teamIn')).toContainText('Paid by company');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('#teamIn [data-xrc="0"]', { name: 'taxi.png', mimeType: 'image/png', buffer: png });
  await expect.poll(() => up?.data?.slice(0, 15)).toBe('data:image/jpeg');
  await expect(page.locator('#teamIn')).toContainText('✓ Receipt');
  await page.$eval('[data-rsend]', e => e.click());
  await expect.poll(() => sent).not.toBeNull(); expect(sent.items[0]).toMatchObject({ desc: 'Hertz compact', amount: '90', card: 'Paid by company', receipt: 'rc1234567890' }); expect(sent.items[0].rdata).toBeUndefined();
  await page.evaluate(() => { go('who'); renderWho(); }); await page.waitForTimeout(600); await page.$eval('#whoBox [data-ws="me"]', e => e.click()); await expect.poll(() => page.evaluate(() => typeof WS !== 'undefined' && WS === 'me' && document.readyState === 'complete').catch(() => false), { timeout: 15000 }).toBe(true); await page.waitForTimeout(1200); await page.waitForTimeout(800);
  expect(await page.evaluate(() => [WS, cities().map(c => c.name)])).toEqual(['me', ['Lisbon']]);
  expect(errors).toEqual([]);
});

test('Cost reports without a company account: save, print to PDF and CSV', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page);
  await open(page);
  await page.evaluate(() => { BIZ.on = true; BIZ.company = 'Nexen Biosystems'; BIZ.taxId = 'GST 123'; saveBiz(); S.cities = [{ id: 'c1', name: 'Rome', lat: 41.9, lng: 12.5, nights: 3 }]; S.settings.startDate = '2026-12-01'; saveNow(); openTeam('local'); });
  await page.$eval('[data-rnew]', e => e.click());
  await page.$eval('#teamIn [data-xk="amount"]', e => { e.value = '450'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('#teamIn [data-xk="tax"]', e => { e.value = '40'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('[data-rsave]', e => e.click());
  await expect(page.locator('#teamIn')).toContainText('Trip to Rome'); await expect(page.locator('#teamIn')).toContainText('Saved');
  const html = await page.evaluate(() => reportHtml(LREP[0], { name: BIZ.company, taxId: BIZ.taxId }));
  for (const t of ['Travel cost report', 'Trip to Rome', 'Summary by category', 'includes tax', '450.00', 'Approval', 'amovatravel.com']) expect(html).toContain(t);
  await page.$eval('[data-rpdf]', e => e.click());
  await expect.poll(() => page.evaluate(() => document.querySelector('#printFrame')?.contentDocument?.body?.textContent || '')).toContain('Trip to Rome');
  const dl = page.waitForEvent('download'); await page.$eval('[data-rlcsv]', e => e.click()); expect((await dl).suggestedFilename()).toMatch(/\.csv$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('amova.reports')).length)).toBe(1);
  expect(errors).toEqual([]);
});

test('Amova Business: the owner adds a traveller, sees reports and downloads them; a traveller submits a cost report', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page);
  let org = { id: 'o1', name: 'Amova Solutions Inc.', owner: true, seats: 10, members: [] }, added = null, sent = null;
  const R = [{ id: 'r1abcdef', name: 'Roja', email: 'roja@amova.com', title: 'Trip to Rome', purpose: 'Client', from: '2026-12-01', to: '2026-12-04', currency: 'EUR', total: 510.5, status: 'submitted', submitted: Date.now(), items: [{ date: '2026-12-01', cat: 'Hotel', desc: 'Hotel', amount: 450, cur: 'EUR', card: '' }] }];
  await page.route('**/api.amovatravel.com/org', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ org, role: 'owner', active: true }) }));
  await page.route('**/api.amovatravel.com/org/members', r => { added = r.request().postDataJSON(); org = { ...org, members: [{ name: added.name, email: added.email, status: 'invited', link: 'tok1234567890' }] }; r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, link: 'x?join=tok1234567890', emailed: true, org }) }); });
  await page.route('**/api.amovatravel.com/org/reports', r => { if (r.request().method() === 'POST') { sent = r.request().postDataJSON(); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, report: { ...R[0], id: 'r2abcdef', title: sent.title, total: 120, items: sent.items } }) }); } r.fulfill({ contentType: 'application/json', body: JSON.stringify({ reports: R }) }); });
  await open(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig'); openTeam('team'); });
  await expect(page.locator('#teamIn')).toContainText('0 of 10 travellers');
  await page.fill('#tmName', 'Sara Ahmadi'); await page.fill('#tmEmail', 'sara@amova.com'); await page.$eval('[data-tadd]', e => e.click());
  await expect(page.locator('#teamIn')).toContainText('sara@amova.com');
  expect(added).toMatchObject({ name: 'Sara Ahmadi', email: 'sara@amova.com' });
  await page.$eval('[data-ttab="reports"]', e => e.click());
  await expect(page.locator('#teamIn')).toContainText('Trip to Rome');
  const dl = page.waitForEvent('download'); await page.$eval('[data-rcsv]', e => e.click()); expect((await dl).suggestedFilename()).toMatch(/^amova-cost-reports-.*\.csv$/);
  await page.$eval('[data-rnew]', e => e.click());
  await page.$eval('#teamIn [data-xk="desc"]', e => { e.value = 'Taxi to client'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('#teamIn [data-xk="amount"]', e => { e.value = '120'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('[data-rsend]', e => e.click());
  await expect.poll(() => sent).not.toBeNull();
  expect(sent.items[0]).toMatchObject({ desc: 'Taxi to client', amount: '120' });
  expect(errors).toEqual([]);
});
test('Plans: Free, Trip Pass and Pro side by side; the plan badge sits in Account; no company plan', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page); await open(page); await skipWelcome(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:1') + '.9999999999.sig'); renderPro(); });
  await page.locator('#gear').dispatchEvent('click'); await expect(page.locator('#stab-account #proBox')).toContainText('Amova Free'); await expect(page.locator('#proBox')).not.toContainText('Business');
  await page.evaluate(() => { document.querySelectorAll('.sheet.on').forEach(x => x.classList.remove('on')); openPaywall(); });
  const tiers = page.locator('#proIn .tier'); await expect(tiers).toHaveCount(3);
  await expect(tiers.nth(0)).toContainText('Free'); await expect(tiers.nth(1)).toContainText('$9.99'); await expect(tiers.nth(2)).toContainText('$39.99'); await expect(tiers.nth(2)).toContainText('Best value');
  await expect(page.locator('#proIn')).not.toContainText('Amova Business');
  expect(await axeViolations(page), 'plans').toEqual([]);
  expect(errors.filter(e => !/503|offline/.test(e))).toEqual([]);
});

test('partner codes from the server turn plain links into commission links', async ({ page }) => {
  stagingOnly(); await offline(page); await open(page);
  const r = await page.evaluate(() => {
    const before = aff('booking', 'https://www.booking.com/searchresults.html?ss=Roma');
    setPartners({ booking: { aid: '1234567' }, expedia: { params: 'affcid=US.DIRECT.X&my_ad=AFF.US' }, trip: { allianceid: '111', sid: '222' }, viator: { pid: 'P00123' }, gyg: { pid: 'ABC12' }, dcars: { aid: 'amova' }, bad: { x: '1' }, tp: { marker: '<script>' } });
    const out = { before, on: affOn(), booking: aff('booking', 'https://www.booking.com/searchresults.html?ss=Roma'), hotels: aff('hotels', 'https://www.hotels.com/Hotel-Search?destination=Roma'),
      trip: aff('trip', 'https://www.trip.com/hotels/list?keyword=Roma'), viator: aff('viator', 'https://www.viator.com/searchResults/all?text=Roma'), gyg: aff('gyg', 'https://www.getyourguide.com/s/?q=Roma'),
      dcars: aff('dcars', 'https://www.discovercars.com/search?location=FCO'), marker: AFF.tp.marker };
    setPartners(null); out.after = aff('booking', 'https://www.booking.com/searchresults.html?ss=Roma'); out.offAgain = affOn(); return out;
  });
  expect(r.before).not.toContain('aid='); expect(r.on).toBe(true);
  expect(r.booking).toContain('aid=1234567'); expect(r.hotels).toContain('affcid=US.DIRECT.X'); expect(r.hotels).toContain('my_ad=AFF.US');
  expect(r.trip).toContain('Allianceid=111'); expect(r.trip).toContain('SID=222'); expect(r.viator).toContain('pid=P00123'); expect(r.gyg).toContain('partner_id=ABC12'); expect(r.dcars).toContain('a_aid=amova');
  expect(r.marker).toBe('815320'); expect(r.after).not.toContain('aid='); expect(r.offAgain).toBe(true);   // a bad marker is rejected; Travelpayouts default (Klook, Tiqets) stays
});

test('Ask Amova: the AI finds hotels, tours and rental cars from Amova\'s partners and recommends them with partner links', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page, { api: 200 }); const asks = [];
  await page.route('**/api.amovatravel.com/ai', r => { if (r.request().method() !== 'POST') return r.fulfill({ contentType: 'application/json', body: '{"enabled":true}' }); const b = JSON.parse(r.request().postData()); asks.push(b);
    const text = /Pick the 2-3/.test(b.system) ? JSON.stringify({ reply: 'Hotel Artemide is the best base: central and refundable.', picks: [{ id: 'h0', why: 'Central, refundable, near your sights' }, { id: 't2', why: 'Skip the line at the Colosseum' }] })
      : JSON.stringify({ reply: 'Let me check stays, tours and cars for you.', actions: [{ type: 'find_hotels', city: 'Roma' }, { type: 'find_tours', query: 'Colosseum', city: 'Roma' }, { type: 'find_cars' }] });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ text }) }); });
  let rates = null;
  await page.route('**/api.amovatravel.com/hotel-rates', r => { rates = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, currency: 'CAD', hotels: [
    { name: 'Hotel Artemide', lat: 41.9003, lng: 12.4935, stars: 4, available: true, total: 900, cur: 'CAD', refundable: true },
    { name: 'Hotel Centro Budget', lat: 41.8990, lng: 12.4960, stars: 2, available: true, total: 300, cur: 'CAD' }] }) }); });
  await page.route('**/api.amovatravel.com/tours**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ enabled: true, tours: [{ src: 'viator', title: 'Colosseum skip-the-line tour', url: 'https://www.viator.com/tours/x?pid=P00123', rating: 4.7, reviews: 900, price: 59, cur: 'USD', dur: '3 h' }] }) }));
  await open(page); await demoTrip(page);
  await page.evaluate(() => { AFF.booking.aid = '1234567'; AFF.dcars.aid = 'amova'; AFF.viator.pid = 'P00123'; SRV_AI = true; localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 864e5 })); save(); openAsk(); });
  await page.fill('#askQ', 'Where should we stay, what should we book, and we need a car'); await page.click('#askGo');
  const box = page.locator('#askLog .msg.assistant').last();
  await expect(box.locator('.aibook')).toHaveCount(3);
  await expect(box).toContainText('Hotel Artemide is the best base');
  const top = box.locator('.aibook').first().locator('.aiopt').first();
  await expect(top).toContainText('Central, refundable, near your sights'); await expect(top).toContainText('Hotel Artemide'); await expect(top).toContainText('Free cancellation');
  await expect(top.locator('a', { hasText: 'Booking.com' })).toHaveAttribute('href', /aid=1234567/);
  const { ci, co } = await page.evaluate(() => stayOf({ city: cities()[0].id })); expect(rates.checkin).toBe(ci); expect(rates.checkout).toBe(co);
  await expect(box.locator('.aibook').nth(1)).toContainText('Skip the line at the Colosseum');
  await expect(box.locator('.aibook').nth(1).locator('a.tour')).toHaveAttribute('href', /pid=P00123/);
  await expect(box.locator('.aibook').nth(2).locator('a', { hasText: 'Discover Cars' })).toHaveAttribute('href', /a_aid=amova/);
  await expect(box).toContainText('partner links');
  expect(asks.length).toBe(2); expect(asks[1].messages[0].content).toContain('Hotel Artemide');
  await page.screenshot({ path: 'test-results/ask-amova-booking.png' });
  expect(errors.filter(e => !/503|offline/.test(e))).toEqual([]);
});

test('Travelers: a family with a toddler gets gentler days, nap time, kid-friendly picks and the right hotel search, with no names or gender in the trip', async ({ page }) => {
    const errors = await offline(page); await open(page); await demoTrip(page);
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-family');
  await expect(page.locator('#famBox')).toContainText('Everyone you travel with');
  await expect(page.locator('#famBox .fmem')).toHaveCount(1);   // the person using Amova is always the first traveler
  await page.click('[data-fedit="me"]'); await expect(page.locator('#famSheet')).toHaveClass(/\bon\b/); await expect(page.locator('#famIn')).toContainText('About you');
  await expect(page.locator('#famIn [data-frole]')).toHaveCount(0); await expect(page.locator('#famIn [data-ffood]').first()).toBeVisible();
  await expect(page.locator('#famIn')).not.toContainText(/\b(boy|girl|gender|male|female)\b/i);
  expect(await axeViolations(page), 'traveler editor').toEqual([]);
  await page.click('#famIn [data-fint="history"]'); await page.click('#famIn [data-fsave]');
  await page.click('[data-fedit="new"]'); await expect(page.locator('#famIn [data-frole="partner"]')).toHaveClass(/\bon\b/); await expect(page.locator('#famIn [data-frole="me"]')).toHaveCount(0);
  await page.fill('#famIn [data-fe="name"]', 'Mina');
  await page.click('#famIn [data-frole="child"]'); await page.click('#famIn [data-fage="toddler"]');
  await expect(page.locator('#famIn [data-fneed="stroller"]')).toHaveClass(/\bon\b/); await expect(page.locator('#famIn [data-fneed="nap"]')).toHaveClass(/\bon\b/);
  await page.click('#famIn [data-fint="animals"]'); await page.click('#famIn [data-fsave]');
  await expect(page.locator('#famBox .fmem')).toHaveCount(2); await expect(page.locator('#famBox')).toContainText('Mina');
  expect(await axeViolations(page), 'travelers tab').toEqual([]);
  const fx = page.locator('#famBox .famfx').first();
  await expect(fx).toContainText('Days 09:30–18:30'); await expect(fx).toContainText('Rest after lunch (90 min)'); await expect(fx).toContainText('Walks up to 15 min'); await expect(fx).toContainText('Dinner around 17:30');
  const st = await page.evaluate(() => ({ party: S.settings.party, guests: S.settings.guests, booking: famBookingParty(), saved: localStorage.getItem('roam_v2_test') }));
  expect(st.party.map(m => m.age)).toEqual(['adult', 'toddler']); expect(st.guests).toBe(2);
  expect(st.saved).not.toContain('Mina'); for (const m of st.party) expect(Object.keys(m).sort()).toEqual(['age', 'int', 'needs', 'walk']);
  expect(st.booking).toBe('&group_adults=1&group_children=1&age=2');
  // kid-friendly picks rise to the top
  expect(await page.evaluate(() => famRank([{ name: 'Galleria Borghese', cat: 'museum', desc: 'art gallery', views: 90000 }, { name: 'Bioparco di Roma', cat: 'kids', desc: 'zoo', views: 20000 }])[0].name)).toBe('Bioparco di Roma');
  await page.click('#setSheet [data-close]'); await page.click('.step[data-step="plan"]');
  await expect(page.locator('.famnote')).toContainText('Planned around your travelers', { timeout: 20000 });
  await expect(page.locator('#panel')).toContainText('Rest and nap time');
  // leaving the toddler at home puts the normal pace back
  await page.evaluate(() => { $$('.sheet.on').forEach(x => x.classList.remove('on')); go('who'); }); await page.locator('#whoBox [data-wwho]').nth(1).click();
  expect(await page.evaluate(() => [S.settings.famOn, S.settings.dayStart, S.settings.restDur, famBookingParty()])).toEqual([false, '09:00', 0, '&group_adults=1&group_children=0']);
  expect(errors).toEqual([]);
});

test('Budget: the meter turns red when over, Fit my budget brings it back, and hotels show whether they fit', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
    const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#budBar .budbar.unset')).toContainText('Set a trip budget', { timeout: 20000 });
  await page.click('#budBar .budbar'); await expect(page.locator('#costSheet')).toHaveClass(/\bon\b/);
  await page.click('#costIn [data-bstyle="luxury"]');
  const est = await page.evaluate(() => tripCosts().total);
  await page.fill('#budAmt', String(Math.round(est * 0.7))); await page.click('#budSave');
  await expect(page.locator('#costIn .budstat.over')).toContainText('over budget');
  await expect(page.locator('#budBar .budbar.over')).toBeVisible();
  await page.click('#budFit'); await expect(page.locator('#proSheet')).toHaveClass(/\bon\b/); await expect(page.locator('#proIn')).toContainText('Fit my budget comes with Trip Pass and Pro');
  await page.click('#proSheet [data-close]').catch(() => page.keyboard.press('Escape'));
  await page.evaluate(() => { localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 864e5 })); openCosts(); }); await page.click('#budFit');
  const after = await page.evaluate(() => ({ style: S.settings.style, total: tripCosts().total, budget: S.settings.budget, cap: budNightCap(), max: PREF.hotel.max }));
  expect(after.style).not.toBe('luxury'); expect(after.total).toBeLessThan(est);
  expect(await page.evaluate(() => hotelBud({ rate: { night: 1, cur: myCurrency() } }))).toEqual(after.cap ? { ok: true } : null);
  expect(errors).toEqual([]);
});

test('Confirm and book: one list of what to book, each item filled in, ticked off when booked', async ({ page }) => {
    const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('.bookban')).toContainText('to book', { timeout: 20000 });
  await page.click('.bookban button'); await expect(page.locator('#bookSheet')).toHaveClass(/\bon\b/);
  const items = page.locator('#bookIn .bitem'); expect(await items.count()).toBeGreaterThan(2);
  await expect(page.locator('#bookIn')).toContainText('Getting to Roma');
  const hotelLink = await page.locator('#bookIn .bitem', { hasText: 'nights' }).first().locator('a').getAttribute('href');
  expect(hotelLink).toContain('booking.com'); expect(hotelLink).toContain('checkin=');
  const before = await page.locator('#bookIn .bitem.done').count();
  await page.locator('#bookIn [data-bdone]').first().click();
  await expect(page.locator('#bookIn .bitem.done')).toHaveCount(before + 1);
  expect(errors).toEqual([]);
});

test('Memory: notes can be added, imported and forgotten; picks teach Amova and go to the AI with every request', async ({ page }) => {
    const errors = await offline(page); await open(page); await demoTrip(page);
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-memory'); await expect(page.locator('#memBox')).toContainText("Amova's memory of you");
  await page.fill('#memAdd', 'We avoid early flights'); await page.click('#memAddB');
  await expect(page.locator('#memBox')).toContainText('Avoids early flights');   // saved in Amova's short form
  await page.fill('#memPaste', '- Loves food markets\n- Prefers boutique hotels'); await page.click('#memImp');
  await expect(page.locator('#memBox')).toContainText('Loves food markets'); expect(await page.evaluate(() => MEM.notes.find(n => n.text === 'Loves food markets').src)).toBe('import');
  await page.evaluate(() => { for (let i = 0; i < 3; i++) memLearn('pick', 'museum'); });
  await page.click('#stb-prefs'); await page.click('#stb-memory'); await expect(page.locator('#memBox')).toContainText('Often picks museums');
  const ai = await page.evaluate(() => memForAI()); expect(ai).toContain('Avoids early flights'); expect(ai).toContain('Often picks museums');
  expect(await page.evaluate(() => rankSugg([{ name: 'A park', cat: 'park', views: 1000 }, { name: 'A museum', cat: 'museum', views: 900 }])[0].name)).toBe('A museum');
  // the living page groups what Amova knows, and can be taken elsewhere
  await expect(page.locator('.livemem')).toContainText('How you like to travel'); await expect(page.locator('.livemem')).toContainText('Often picks museums');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#memExpTxt')]); expect(dl.suggestedFilename()).toBe('Amova travel memory.md');
  const md = require('fs').readFileSync(await dl.path(), 'utf8'); expect(md).toContain('Avoids early flights'); expect(md).toContain('## How you like to travel');
  const [dj] = await Promise.all([page.waitForEvent('download'), page.click('#memExpJson')]); const backup = require('fs').readFileSync(await dj.path(), 'utf8'); expect(JSON.parse(backup).amovaMemory).toBe(1);
  // change a line: tap it, type the new version, Update
  await page.click('.lmitem:has-text("Avoids early flights")'); await expect(page.locator('.lmedchip')).toContainText('Avoids early flights');
  await page.fill('#memAdd', 'we never take red-eye flights'); await page.click('#memAddB');
  await expect(page.locator('.livemem')).toContainText('Never takes red-eye flights'); await expect(page.locator('.livemem')).not.toContainText('Avoids early flights');
  // remove one, and a home airport replaces the old one instead of adding a second
  await page.click('.lmitem:has-text("Loves food markets")'); await page.click('[data-medrm]'); await expect(page.locator('.livemem')).not.toContainText('Loves food markets');
  await page.fill('#memAdd', 'My home airport is Vancouver'); await page.click('#memAddB'); await page.fill('#memAdd', 'home airport: Seattle'); await page.click('#memAddB');
  expect(await page.evaluate(() => MEM.notes.filter(n => n.text.startsWith('Home airport')).map(n => n.text))).toEqual(['Home airport: Seattle']);
  await expect(page.locator('#memWipe')).toHaveCount(0);
  // a saved backup file merges back in
  await page.setInputFiles('#memFileIn', { name: 'Amova travel memory.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
  await expect(page.locator('.livemem')).toContainText('Loves food markets');
  // interviews: four cards, level 2 answers land in memory and the card shows done
  await expect(page.locator('.ivcard')).toHaveCount(4);
  await page.click('.ivcard[data-ivset="style"]'); await page.click('[data-ivo="train"]'); await page.evaluate(() => { IV.i = IVQ.length - 1; renderInterview(); }); await page.click('[data-iv="next"]');
  await expect(page.locator('#ivIn')).toContainText("You're all set"); await page.click('[data-iv="close"]');
  expect(await page.evaluate(() => MEM.notes.some(n => /Gets around by: trains between cities/.test(n.text)))).toBe(true);
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-memory'); await expect(page.locator('.ivcard[data-ivset="style"]')).toHaveClass(/done/);
  expect(errors).toEqual([]);
});

test('Pets and pictures: a dog changes hotel search, outdoor picks and flags museums; travelers get an icon or photo', async ({ page }) => {
    const errors = await offline(page); await open(page); await demoTrip(page);
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-family');
  await page.click('[data-fedit="new"]'); await page.click('#famIn [data-frole="pet"]');
  await expect(page.locator('#famIn')).toContainText('8 kg'); await page.click('#famIn [data-ffly="cabin"]'); await expect(page.locator('#famIn [data-ffly="cabin"]')).toHaveClass(/\bon\b/);
  await expect(page.locator('#famIn [data-fage="dog"]')).toHaveClass(/\bon\b/); await expect(page.locator('#famIn [data-fint]')).toHaveCount(0);
  await page.click('#famIn [data-fsize="m"]'); await page.click('#famIn [data-ficon="🐾"]'); await expect(page.locator('#famIn .fav.big')).toHaveText('🐾');
  await page.locator('#famIn [data-fphoto]').setInputFiles({ name: 'pet.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYGJAQoAHxcCAqD2uJ0AAAAASUVORK5CYII=', 'base64') });
  await expect(page.locator('#famIn .fav.big img')).toBeVisible();
  await page.click('#famIn [data-fsave]');
  await expect(page.locator('#famBox .fmem')).toHaveCount(2); await expect(page.locator('#famBox')).toContainText('Tips for traveling with a pet');
  const r = await page.evaluate(() => ({ guests: S.settings.guests, booking: famBookingParty(), filt: decodeURIComponent(bookingFilters()), saved: localStorage.getItem('roam_v2_test'), rank: rankSugg([{ name: 'Museo X', cat: 'museum', views: 5000 }, { name: 'Parco Y', cat: 'park', views: 3000 }])[0].name, flag: petFlag({ name: 'Vatican Museums', cat: 'museum' }) }));
  expect(r.guests).toBe(1); expect(r.booking).toBe('&group_adults=1&group_children=0'); expect(r.filt).toContain('hotelfacility=4');
  expect(r.saved).not.toContain('data:image'); expect(r.rank).toBe('Parco Y'); expect(r.flag).toContain('Pets usually not allowed');
  expect(errors).toEqual([]);
});

test('Audio guide: 🎧 on a planned stop plays the guide in the phone voice, with the text to read', async ({ page }) => {
    const errors = await offline(page);
  await page.route('**/api.amovatravel.com/guide', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: 'Welcome to the Colosseum. Look up at the arches first.', by: 'wikipedia', source: 'https://en.wikipedia.org/wiki/Colosseum' }) }));
  await page.addInitScript(() => { window.__spoken = []; const S0 = window.speechSynthesis; if (S0) S0.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend({}), 10); }; });   // the device voice may read the guide in one go or sentence by sentence
  await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); const b = page.locator('#panel [data-guide]').first(); await expect(b).toBeVisible({ timeout: 20000 });
  await b.click();
  await expect(page.locator('#guideBar')).toContainText('Phone voice');
  await expect.poll(() => page.evaluate(() => window.__spoken.filter(Boolean).join(' ')), { timeout: 5000 }).toBe('Welcome to the Colosseum. Look up at the arches first.');
  await page.click('#guideBar [data-gctl="text"]'); await expect(page.locator('#guideBar .gtext')).toContainText('Look up at the arches');
  await page.click('#guideBar [data-gctl="close"]'); await expect(page.locator('#guideBar')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Preferences (each traveler): night owl moves the day, avoiding crowds lowers the busiest sights, and searches teach interests', async ({ page }) => {
    const errors = await offline(page); await open(page); await demoTrip(page);
  const before = await page.evaluate(() => [S.settings.dayStart, S.settings.dayEnd]);
  await page.evaluate(() => openFamEd(famEnsureMe().id)); await page.click('[data-fday="chrono:late"]'); await page.click('[data-fday="crowds:avoid"]'); await page.click('[data-fsave]');
  const after = await page.evaluate(() => [S.settings.dayStart, S.settings.dayEnd, S.settings.dinnerStart]);
  expect(after[0] > before[0]).toBe(true); expect(after[2]).toBe('20:00');
  expect(await page.evaluate(() => rankSugg([{ name: 'Huge', cat: 'landmark', views: 200000 }, { name: 'Quiet', cat: 'landmark', views: 90000 }])[0].name)).toBe('Quiet');
  await page.evaluate(() => { memSearch('science museum for the kids'); memSearch('planetarium'); });
  await page.click('#stb-memory'); await expect(page.locator('#memBox')).toContainText('Interested in science');
  await expect(page.locator('#memBox')).toContainText('A night owl');
  expect(await page.evaluate(() => JSON.stringify(MEM))).not.toContain('planetarium');
  expect(errors).toEqual([]);
});

test('Settings: sections are tabs with keyboard support, and the last tab is remembered', async ({ page }) => {
  await open(page); await skipWelcome(page); await page.locator('#gear').dispatchEvent('click');
  const tabs = page.locator('#setSheet [role="tab"]');
  const fam = true;   // Travelers and Memory are live
  await expect(tabs).toHaveText([/Account/, /Trips/, /Travelers/, /Days/, /Integrations/, /Memory/, /Help/]);   // owner, Dec 29 2026: "Move Days before Memory", "Move Memory after Integration"
  await expect(page.locator('#stab-account')).toBeVisible(); await expect(page.locator('#curSel')).toBeVisible();
  await page.click('#stb-prefs'); await expect(page.locator('#rhythm')).toBeVisible(); await expect(page.locator('#prefBudget')).toBeVisible(); await expect(page.locator('#stamPref')).toBeHidden();
  await expect(page.locator('#stb-prefs')).toHaveAttribute('aria-selected', 'true');
  if (fam) { await page.click('#stb-family'); await expect(page.locator('#famBox')).toBeVisible(); }
  await page.locator('#stb-prefs').focus(); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#stb-int')).toBeFocused(); await page.click('#stb-prefs'); await expect(page.locator('#rhythm')).toBeVisible();
  await page.click('#stb-int'); await expect(page.locator('#intApps')).toBeVisible(); await expect(page.locator('select[data-s="nav"]')).toHaveCount(0); await page.click('#stb-help'); await expect(page.locator('#stab-help')).toContainText('Contact us');
  await expect(page.locator('#stb-pay')).toHaveCount(0);   // no Payment tab: the plan lives in the membership card
  await page.click('#stb-account'); await expect(page.locator('#bizOpen')).toBeVisible(); await expect(page.locator('#teamOpen')).toHaveCount(0);   // business trips stay, the company plan is gone
  await page.reload(); await page.waitForLoadState('load'); if (await page.locator('#welSheet.on').count()) await skipWelcome(page); await page.locator('#gear').dispatchEvent('click'); await expect(page.locator('#bizOpen')).toBeVisible();
});

test('Voice conversation: speak the trip, the connected AI sets it up, Amova plans and answers out loud, then a spoken change updates the plan', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page); const asks = [];
  await page.addInitScript(() => {
    const said = ['Three relaxed days in Rome in May, we love local food, hotel under 200 dollars', 'make Rome four nights', 'thanks, that is all'];
    window.__spoken = []; window.__heard = 0;
    window.SpeechRecognition = class { start() { const t = said[window.__heard++] || ''; setTimeout(() => { if (t) this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] }); this.onend?.(); }, 40); } stop() { this.onend?.(); } abort() {} };
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', { value: { speaking: false, getVoices: () => [], cancel() {}, speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend?.(), 20); } } });
  });
  await page.route('**/api.amovatravel.com/ai', r => { if (r.request().method() !== 'POST') return r.fulfill({ contentType: 'application/json', body: '{"enabled":true}' }); const b = JSON.parse(r.request().postData()); asks.push(b); const m = b.messages[0].content;
    const text = /spoken trip description/.test(b.system) ? JSON.stringify({ reply: 'Three easy days in Rome with local food. Want hotels near the centre?', ready: true, startDate: '2099-05-10', travellers: 2, cities: [{ city: 'Rome, Italy', nights: 3, mustSee: [] }], pace: 'relaxed', stamina: 'easy', modes: ['walk', 'metro'], foods: ['local'], dayStart: null, dayEnd: null, hotel: { minStars: 3, maxPerNight: 200, near: null }, tours: [], car: false })
      : /User \(spoken\): make Rome four nights/.test(m) ? JSON.stringify({ reply: 'Rome is now four nights.', actions: [{ type: 'set_nights', city: 'Roma', nights: 4 }] })
      : /User \(spoken\): thanks/.test(m) ? JSON.stringify({ reply: 'Enjoy Rome!', actions: [], end: true }) : JSON.stringify({ reply: 'ok', actions: [] });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ text }) }); });
  await open(page); await skipWelcome(page);
  await page.evaluate(() => { SRV_AI = true; localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 864e5 })); save(); });
  if (await page.locator('#voiceOpen').isVisible()) await page.click('#voiceOpen');
  else { await page.locator('#askTop').dispatchEvent('click'); await page.click('#askTalk'); }   // staging: voice starts from the Ask Amova button's sheet (Dec 23 round)
  await expect(page.locator('#voiceSheet')).toHaveClass(/\bon\b/);
  await page.click('#vMic');
  await expect(page.locator('#vLog')).toContainText('Enjoy Rome!', { timeout: 20000 });
  const st = await page.evaluate(() => ({ cities: cities().map(c => c.nights), pace: S.settings.pace, foods: S.settings.foods, start: S.settings.startDate, step: S.step, max: PREF.hotel.max, spoken: window.__spoken, heard: window.__heard }));
  expect(st.cities).toEqual([4]); expect(st.pace).toBe('relaxed'); expect(st.foods).toEqual(['local']); expect(st.start).toBe('2099-05-10'); expect(st.step).toBe('plan'); expect(st.max).toBe('200');
  expect(st.spoken).toEqual(['Three easy days in Rome with local food. Want hotels near the centre?', 'Rome is now four nights.', 'Enjoy Rome!']); expect(st.heard).toBe(3);
  await expect(page.locator('#vState')).toContainText('Paused');
  expect(asks.length).toBe(3); expect(asks[1].messages[0].content).toContain('Current trip (JSON)');
  expect(errors.filter(e => !/503|offline/.test(e))).toEqual([]);
});

test('Free and Pro: Amova AI, a third trip, Fit my budget and a fourth audio guide ask for Pro; Pro gets them', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page);
  // the page asks the server whether Amova AI is on 0.4 s after it opens; wait for that answer so it can't switch SRV_AI back off mid-test
  const aiAsked = page.waitForResponse(r => /\/ai(\?|$)/.test(r.url()), { timeout: 15000 }).catch(() => {});
  await open(page); await demoTrip(page); await aiAsked;
  await page.evaluate(() => { SRV_AI = true; });
  expect(await page.evaluate(() => [aiOn(), aiLocked()])).toEqual([false, true]);
  await page.evaluate(() => openVoice ? openVoice() : openAsk()); const proSheet = page.locator('.sheet.on', { hasText: 'comes with Amova Pro' }); await expect(proSheet).toBeVisible();
  await proSheet.locator('[data-pro-ai]').click(); await expect(page.locator('#proIn')).toContainText('Planning with Amova AI comes with Trip Pass and Pro');
  // two trips on the free plan
  const r = await page.evaluate(() => { TLIB = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]; S.tripId = 'c'; tlKeep(); return TLIB.length; }); expect(r).toBe(2);
  // three guides a day
  expect(await page.evaluate(() => { localStorage.removeItem(GDAY_KEY); return ['p1', 'p2', 'p3', 'p1', 'p4'].map(guideAllowed); })).toEqual([true, true, true, true, false]);
  // with Pro
  await page.evaluate(() => localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 864e5 })));
  const pro = await page.evaluate(() => [(SRV_AI = true, aiOn()), aiLocked(), guideAllowed('p9'), (() => { S.tripId = 'd'; tlKeep(); return TLIB.length; })()]); expect(pro).toEqual([true, false, true, 3]);
  expect(errors).toEqual([]);
});

test('Checklist: built from the trip and travelers, ticked items stay ticked, own items, and a printable list', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.evaluate(() => { localStorage.setItem('amova.passport', 'Canada'); FAM.members.push({ id: 'k1', role: 'child', age: 'toddler', int: [], needs: [] }, { id: 'p1', role: 'pet', age: 'dog', fly: 'cabin', int: [], needs: [] }); delete S.settings.who; famApply(); });
  await page.click('.step[data-step="plan"]'); await page.locator('.plantabs button', { hasText: 'Checklist' }).click({ timeout: 20000 });
  await expect(page.locator('#checkSheet')).toHaveClass(/\bon\b/);
  const box = page.locator('#checkIn');
  await expect(box).toContainText('Passports valid'); await expect(box).toContainText('consent letter'); await expect(box).toContainText('bassinet');
  await expect(box).toContainText('microchip'); await expect(box).toContainText('cabin place'); await expect(box).toContainText('plug types');
  await expect(box.locator('a', { hasText: 'Official page' }).first()).toHaveAttribute('href', /travel\.gc\.ca/);
  expect(await axeViolations(page), 'checklist').toEqual([]);
  const n = await box.locator('input[data-ck]').count(); await box.locator('input[data-ck]').first().check();
  await expect(box.locator('.chk.done')).toHaveCount(1); await expect(box).toContainText(`1 / ${n}`);
  await page.fill('#ckAdd', 'Pack the travel cot'); await page.click('#ckAddB'); await expect(box).toContainText('Pack the travel cot');
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#ckPrint')]);
  await expect(pop.locator('h1')).toContainText('✅'); await expect(pop.locator('.i')).toHaveCount(n + 1); await expect(pop.locator('.i.done')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Welcome interview, currency and saved trips: answers set up travelers and memory; prices follow the currency; trips can be reopened', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page); await open(page); await skipWelcome(page);
  await page.evaluate(() => openInterview(true)); await expect(page.locator('#ivSheet')).toHaveClass(/\bon\b/);
  expect(await axeViolations(page), 'interview').toEqual([]);
  await page.evaluate(() => { IV.a = { who: ['partner', 'kids'], kids: ['toddler'], style: 'comfort', pace: 'relaxed', chrono: 'early', int: ['food'], food: ['italian'], crowds: 'avoid', night: 'no' }; ivFinish(); });
  const st = await page.evaluate(() => ({ roles: FAM.members.map(m => m.role), mem: memForAI().length }));
  expect(st.roles).toContain('me'); expect(st.roles).toContain('partner'); expect(st.roles).toContain('child'); expect(st.mem).toBeGreaterThan(0);
  await page.evaluate(() => { localStorage.setItem('amova.currency', 'EUR'); }); expect(await page.evaluate(() => myCurrency())).toBe('EUR');
  await page.evaluate(() => $$('.sheet.on').forEach(x => x.classList.remove('on')));
  await page.click('[data-tbmenu]'); await page.click('[data-tbdemo]'); await page.waitForLoadState('load'); await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-trips'); await expect(page.locator('#tripsBox')).toContainText(/Rom/);
  await page.click('#stb-account'); await expect(page.locator('#proBox [data-pro]')).toHaveText('Upgrade');
  expect(errors).toEqual([]);
});

test('Trips: Amova creates and names a trip when the first destination is added, tells the person once, and the same destinations reopen it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));   // the paid screens are switched off for now (FREE_NOW); this test checks them for later
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.evaluate(() => { localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 864e5 })); window.AITRIPS = { used: 1, cap: 3, pass: false }; TLIB = []; S.tripId = ''; S.created = 0; tlKeep(); });
  await expect(page.locator('#toast')).toContainText('New trip created');
  await expect(page.locator('#toast')).toContainText('2 of 3 Amova AI trips left this month');
  const t = await page.evaluate(() => ({ name: tripName(), n: TLIB.length, id: S.tripId }));
  expect(t.name).toMatch(/^(\d{4}-\d{2}-\d{2} )?Rom/); expect(t.n).toBe(1);
  // the same destinations again, as a new trip: Amova reopens the one already saved
  const again = await page.evaluate(() => { S.tripId = ''; tlKeep(); return { id: S.tripId, n: TLIB.length }; });
  expect(again).toEqual({ id: t.id, n: 1 });
  expect(errors).toEqual([]);
});

test('Special dates and invites: a date per traveler goes to the server as month-day only; an adult can be invited by email; their answers come back', async ({ page }) => {
  const errors = await offline(page); let datesBody = null, inviteBody = null, serve = false;
  await page.route('**/api.amovatravel.com/me/dates', r => { datesBody = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await page.route('**/api.amovatravel.com/fam/invite', r => { inviteBody = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await page.route('**/api.amovatravel.com/me/invites', r => r.fulfill({ contentType: 'application/json', body: r.request().method() === 'GET' ? JSON.stringify({ answers: !serve ? [] : [{ mid: 'pt1', ans: { int: ['art'], foods: ['vegan'], walk: 'easy', md: '06-21', needs: [] }, at: Date.now() }] }) : '{"ok":true}' }));
  await open(page); await demoTrip(page);
  await page.evaluate(() => { localStorage.setItem(SESS_KEY, 'test-session'); FAM.members.push({ id: 'pt1', role: 'partner', age: 'adult', int: [], foods: [], needs: [], walk: '' }); localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); });
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-family'); await page.click('[data-fedit="pt1"]');
  const rows = page.locator('#famIn .fdate'); await expect(rows).toHaveCount(3);   // a partner: anniversary and birthday, plus one open row
  await expect(rows.nth(0)).toContainText('Anniversary'); await expect(rows.nth(1)).toContainText('Birthday'); await expect(page.locator('#famIn')).toContainText('Let them add their own preferences');
  await rows.nth(0).locator('[data-fdm]').selectOption('03'); await rows.nth(0).locator('[data-fdd]').selectOption('14');
  await rows.nth(2).locator('select[data-fdt]').selectOption('firstdate'); await expect(rows).toHaveCount(4);
  await rows.nth(2).locator('[data-fdm]').selectOption('09'); await rows.nth(2).locator('[data-fdd]').selectOption('02');
  await page.fill('#famIn [data-femail]', 'partner@example.com'); await page.click('#famIn [data-finvite]');
  await expect.poll(() => inviteBody).toEqual({ email: 'partner@example.com', mid: 'pt1', role: 'partner' });
  expect(await axeViolations(page), 'traveler editor with dates').toEqual([]);
  await page.click('#famIn [data-fsave]');
  await expect.poll(() => datesBody, { timeout: 8000 }).toEqual({ on: true, dates: [{ k: 'pt1-anniversary', occ: 'anniversary', what: 'anniversary', who: 'partner', md: '03-14' }, { k: 'pt1-firstdate', occ: 'anniversary', what: 'firstdate', who: 'partner', md: '09-02' }] });
  expect(JSON.stringify(datesBody)).not.toContain('example.com');
  // the invited partner's answers come back into their traveler
  serve = true; await page.evaluate(() => invPull()); await expect.poll(() => page.evaluate(() => { const m = FAM.members.find(x => x.id === 'pt1'); return [m.int, m.foods, m.walk, !!m.answered]; })).toEqual([['art'], ['vegan'], 'easy', true]);
  expect(errors).toEqual([]);
});

test('Invite page: the invited traveler answers a few questions without an account', async ({ page }) => {
  let posted = null;
  await page.route('**/fam/invite?t=*', r => { if (r.request().method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ by: 'Sam', role: 'partner' }) }); posted = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await page.goto('invite.html?t=abcdefghijklmnop'); await expect(page.locator('h1')).toContainText('Tell Amova how you like to travel');
  expect(await axeViolations(page), 'invite page').toEqual([]);
  await page.click('.chip[data-k="pace"][data-v="relaxed"]'); await page.click('.chip[data-k="int"][data-v="art"]'); await page.click('.chip[data-k="foods"][data-v="vegan"]');
  await page.selectOption('#bm', '06'); await page.selectOption('#bd', '21'); await page.click('#send');
  await expect(page.locator('h1')).toContainText('Thank you');
  expect(posted).toMatchObject({ pace: 'relaxed', int: ['art'], foods: ['vegan'], md: '06-21' });
});

test('Special dates follow who the traveler is: a child gets a birthday, a pet the day it joined, each with its own list', async ({ page }) => {
  const errors = await offline(page); await open(page); await skipWelcome(page);
  await page.evaluate(() => { FAM.members.push({ id: 'k1', role: 'child', age: 'kid', int: [], needs: [] }, { id: 'p1', role: 'pet', age: 'dog', int: [], needs: [] }); localStorage.setItem(FAM_KEY, JSON.stringify(FAM)); });
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-family');
  await page.click('[data-fedit="k1"]'); let rows = page.locator('#famIn .fdate'); await expect(rows).toHaveCount(2); await expect(rows.nth(0)).toContainText('Birthday');
  expect(await rows.nth(1).locator('select[data-fdt] option').allTextContents()).toEqual(['Add a date…', 'Birthday', 'Graduation', 'School break', 'Name day', 'Other special day']);
  await page.click('#famIn [data-fsave]');
  await page.click('[data-fedit="p1"]'); rows = page.locator('#famIn .fdate'); await expect(rows.nth(0)).toContainText('Joined the family');
  expect(await rows.nth(1).locator('select[data-fdt] option').allTextContents()).toEqual(['Add a date…', 'Joined the family', 'Birthday', 'Other special day']);
  expect(errors).toEqual([]);
});

test('Rows for you and the open trip are full rows, not the map dot', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  await page.locator('#gear').dispatchEvent('click'); await page.click('#stb-family');
  expect((await page.locator('#famBox .fmem').first().boundingBox()).width).toBeGreaterThan(250);
  await page.click('#stb-trips'); expect((await page.locator('#tripsBox .fmem').first().boundingBox()).width).toBeGreaterThan(250);
});

// ---- golden itinerary checks from the 7 Dec 2026 review (AT-03, AT-05, AT-06, AT-12, AT-14, AT-20) ----
test('review 7 Dec: known closing days and opening times are respected, and every planned visit is open', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  const h = await page.evaluate(() => ({
    vatSun: hoursFor({ name: 'Vatican Museums' }, '2027-05-16'), vatLastSun: hoursFor({ name: 'Sistine Chapel' }, '2027-05-30'), vatEaster: hoursFor({ name: 'Vatican Museums' }, '2027-03-29'),
    pittiMon: hoursFor({ name: 'Palazzo Pitti' }, '2027-05-17'), uffMon: hoursFor({ name: 'Uffizi' }, '2027-05-17'), accMon: hoursFor({ name: "Galleria dell'Accademia" }, '2027-05-17'),
    garnier: hoursFor({ name: 'Palais Garnier' }, '2027-05-12'), pompidou: hoursFor({ name: 'Centre Pompidou' }, '2027-05-12') }));
  expect(h.vatSun.closed).toBe(true); expect(h.vatLastSun.open).toBe(540); expect(h.vatEaster.closed).toBe(true);
  expect(h.pittiMon.closed && h.uffMon.closed && h.accMon.closed).toBe(true);
  expect(h.garnier.open).toBe(600); expect(h.pompidou.closed).toBe(true);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  const bad = await page.evaluate(() => { const ctx = buildCtx(), days = buildDays(), out = [];
    days.forEach((d, di) => (daySim(ctx, days, di).sim.ev || []).forEach(e => { if (e.type !== 'visit') return; const p = S.places[e.idx], hh = hoursFor(p, d.date);
      if (hh?.closed) out.push(p.name + ' closed on day ' + (di + 1)); else if (hh && e.start < hh.open - 0.01) out.push(p.name + ' before opening on day ' + (di + 1)); })); return out; });
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

test('review 7 Dec: fillers are real sights with sensible lengths, nothing inside a pick, and saved-for-later stays in its city', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  const r = await page.evaluate(() => ({ col: durOf('Trajan\'s Column', 'Roman triumphal column', 60), arch: durOf('Arch of Titus', 'honorific arch', 60), eiffel: durOf('Eiffel Tower', 'tower', 35), louvre: durOf('Louvre', 'art museum', 120),
    david: partOf('David', "Galleria dell'Accademia"), sistine: partOf('Sistine Chapel', 'Vatican Museums'), stadium: NO_FILL.test('Stadio Olimpico stadium'),
    name: autoTripName({ cities: [{ name: 'Paris', nights: 3 }], settings: { startDate: '2027-05-12' } }) }));
  expect(r.col).toBeLessThanOrEqual(15); expect(r.arch).toBeLessThanOrEqual(15); expect(r.eiffel).toBeGreaterThanOrEqual(120); expect(r.louvre).toBeGreaterThanOrEqual(150);
  expect(r.david && r.sistine && r.stadium).toBe(true);
  expect(r.name).toMatch(/^Paris( Getaway)? · May 12/); expect(r.name).not.toMatch(/2027-05-12/);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  const titles = await page.evaluate(() => PL().days.map((_, i) => dayTitle(i)).join('|')), fillers = await page.evaluate(() => S.places.filter(p => p.auto).map(p => shortName(p.name)));
  for (const f of fillers) expect(titles.split('|').some(t => t.split(' & ').includes(f))).toBe(false);
});

test('review 7 Dec: the calendar file uses the city time zone, with a place and a link', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  await page.evaluate(() => { cities().forEach(c => c.tz = 'Europe/Rome'); });
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  const ics = await page.evaluate(async () => { let out = ''; download = (n, t) => { out = t; }; await exportIcs(); return out; });
  expect(ics).toContain('BEGIN:VTIMEZONE'); expect(ics).toContain('TZID:Europe/Rome'); expect(ics).toMatch(/DTSTART;TZID=Europe\/Rome:\d{8}T\d{6}/);
  expect(ics).toContain('LOCATION:'); expect(ics).toContain('URL:https://amovatravel.com/'); expect(ics).not.toMatch(/\nDTSTART:(?!1970)\d/);
});

// AT-13: no English UI words left on the main screens in the other languages
for (const lang of ['fr', 'es', 'fa', 'ar', 'zh', 'ru', 'it']) test(`review 7 Dec: no English UI text on the plan in ${lang}`, async ({ page }) => {
  await offline(page); await page.addInitScript(l => localStorage.setItem('amova_lang', l), lang);
  await open(page); await demoTrip(page); await page.click('.step[data-step="plan"]'); await page.waitForSelector('#planOut .ti'); await page.waitForTimeout(600);
  const TOKENS = ['Coffee break', 'Lunch', 'Dinner', 'Free time', 'Free afternoon', 'min walk', 'Saved for later', 'Hours not checked', 'Rebuild plan', 'Save map offline', 'Tighten this day', 'getting around', 'Change ›', 'no spots found nearby', 'Try again', 'Add to calendar'];
  const left = await page.evaluate(T => { const out = new Set(), w = document.createTreeWalker(document.querySelector('#panel') || document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { const tx = n.nodeValue.trim(), el = n.parentElement; if (!tx || !el || !el.offsetParent) continue; for (const k of T) if (tx === k || tx.startsWith(k + ' ') || tx.endsWith(' ' + k)) out.add(tx); }
    return [...out]; }, TOKENS);
  expect(left).toEqual([]);
});

test('Travel insurance: See price opens SafetyWing calculator filled with the trip dates', async ({ page }) => {
  const errors = await offline(page);
  // Stand-in for SafetyWing's widget script: same shadow-DOM fields, counts the days it is given.
  await page.route('**/safetywing-price-widget-v2.js', r => r.fulfill({ contentType: 'application/javascript', body: `document.querySelectorAll('.safetywing-price-widget').forEach(c => { if (c.shadowRoot) return; const r = c.attachShadow({ mode: 'open' });
    r.innerHTML = '<input type=checkbox class=sw-dates><input type=checkbox class=sw-us><input type=date class=sw-start><input type=date class=sw-end><span class=sw-price-amount></span><span class=sw-price-period></span>';
    const u = () => { const a = r.querySelector('.sw-start').value, b = r.querySelector('.sw-end').value; if (r.querySelector('.sw-dates').checked && a && b) r.querySelector('.sw-price-period').textContent = (Math.round((new Date(b) - new Date(a)) / 864e5) + 1) + ' days'; };
    r.querySelectorAll('input').forEach(i => i.addEventListener('change', u)); c.dataset.aff = c.getAttribute('data-safetywingaffiliateid'); });` }));
  await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('.bookban')).toContainText('to book', { timeout: 20000 });
  await page.click('.bookban button'); await expect(page.locator('#bookSheet')).toHaveClass(/\bon\b/);
  const ins = page.locator('#bookIn .bitem', { hasText: 'Travel insurance' });
  expect(await ins.locator('a').getAttribute('href')).toContain('referenceID=26656793');
  await ins.locator('[data-insp]').click();
  const host = page.locator('#insBox .safetywing-price-widget');
  await expect(host).toHaveAttribute('data-aff', '26656793');
  await expect(host.locator('.sw-price-period')).toHaveText(/\d+ days/);
  const dates = await page.evaluate(() => tripDates());
  await expect(host.locator('.sw-start')).toHaveValue(dates[0]); await expect(host.locator('.sw-end')).toHaveValue(dates[dates.length - 1]);
  await ins.locator('[data-insp]').click(); await expect(page.locator('#insBox')).toBeEmpty();
  expect(errors).toEqual([]);
});

test('opens on Who, and a new trip starts on Who (staging: no Who tab; Who\'s coming sits on Where)', async ({ page }) => {
  await offline(page); await openWho(page); await page.waitForTimeout(800);
  if (/staging/.test(process.env.AMOVA_PAGE || '')) {
    await expect(page.locator('.step[data-step="where"]')).toHaveClass(/\bon\b/); await expect(page.locator('.step[data-step="who"]')).toBeHidden();
    await page.evaluate(() => go('who')); await expect(page.locator('.step[data-step="where"]')).toHaveClass(/\bon\b/);   // old links to Who open Where, with Who's coming open
    await expect(page.locator('#v-where #whoBox')).toBeVisible(); await expect(page.locator('#whoBox')).toContainText('Add a traveler');
    await page.locator('#whoBox [data-whodone]').click(); await expect(page.locator('#whoBox')).toBeHidden();
    return;
  }
  await expect(page.locator('.step[data-step="who"]')).toHaveClass(/\bon\b/);
  await expect(page.locator('#whoBox')).toContainText("Who's coming?");
});

test('past trip: cover, photos, collage and video', async ({ page }) => {
  test.setTimeout(60000);
  const errors = await offline(page); await open(page);
  await page.evaluate(() => { TLIB.unshift({ id: 'tPast', name: 'Lisbon in spring', start: '2026-04-02', end: '2026-04-06', nights: 4, updated: Date.now(), trip: { cities: [{ id: 'c1', name: 'Lisbon', nights: 4, lat: 38.7, lng: -9.1 }] } }); tlSave(false);
    $('#setSheet').classList.add('on'); setTab('trips'); });
  await expect(page.locator('[data-tcov="tPast"]')).toBeVisible();
  await page.click('[data-tmem="tPast"]');
  await expect(page.locator('#memSheet')).toHaveClass(/\bon\b/);
  await page.setInputFiles('#memFile', [require('path').join(__dirname, 'fixtures/photo1.jpg'), require('path').join(__dirname, 'fixtures/photo2.jpg')]);
  await expect(page.locator('.memgrid figure')).toHaveCount(2);
  await page.fill('#memLink', 'https://photos.app.goo.gl/abc'); await page.click('[data-memlink]');
  expect(await page.evaluate(() => TLIB.find(x => x.id === 'tPast').album)).toBe('https://photos.app.goo.gl/abc');
  await page.click('[data-mfmt="square"]'); await page.click('[data-mmk="collage"]');
  await expect(page.locator('.memres img')).toBeVisible();
  await page.click('[data-mmk="video"]');
  await expect(page.locator('.memres video')).toBeVisible({ timeout: 30000 });
  expect(await page.evaluate(() => memOut.blob.size > 1000)).toBe(true);
  // the trip row now uses the traveller's own photo as its cover
  await page.click('[data-memx]'); await page.evaluate(() => renderTrips());
  await expect(page.locator('[data-tcov="tPast"] img')).toHaveAttribute('src', /^blob:/);
  expect(errors).toEqual([]);
});

test('trip bar: save this trip, save for later and open it again', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await expect(page.locator('#tripBar')).toContainText('Roma');
  await page.click('#tripBar [data-tbsave]'); await expect(page.locator('#tripBar [data-tbsave]')).toHaveText('Saved ✓');
  await page.click('[data-tbmenu]'); await expect(page.locator('#tbSheet')).toHaveClass(/\bon\b/);
  await page.click('#tbSheet [data-tblater]'); await expect(page.locator('#tripBar')).toContainText('New trip');
  await page.click('[data-tbmenu]'); await page.click('#tbSheet [data-tbopen]');
  await expect(page.locator('#tripBar')).toContainText('Roma');
  expect(errors).toEqual([]);
});

test('airline fields suggest airlines, one after another', async ({ page }) => {
  await offline(page); await open(page); await page.evaluate(() => openPrefs('flight'));
  await page.fill('#pfAir', 'luft'); await expect(page.locator('.cbx.on')).toContainText('Lufthansa'); await page.keyboard.press('Enter');
  await expect(page.locator('#pfAir')).toHaveValue('Lufthansa, ');
  await page.keyboard.type('air can'); await expect(page.locator('.cbx.on')).toContainText('Air Canada'); await page.keyboard.press('Enter');
  await expect(page.locator('#pfAir')).toHaveValue('Lufthansa, Air Canada, ');
  expect(await page.evaluate(() => PREF.flight.airlines)).toBe('Lufthansa, Air Canada, ');
  await page.fill('#pfFf', 'Aeroplan 123'); expect(await page.evaluate(() => PREF.flight.loyalty)).toBe('Aeroplan 123');
});

test('travel details: legal name, birthday, passport and address stay on the device and fill the birthday', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await page.evaluate(() => openFamEd(famEnsureMe().id)); await page.click('.docbox summary');
  await page.fill('[data-fd="first"]', 'Sam'); await page.fill('[data-fd="last"]', 'Sample'); await page.fill('[data-fd="dob"]', '1990-05-04'); await page.fill('[data-fd="passNo"]', 'X0000000');
  await page.click('[data-fsave]');
  const me = await page.evaluate(() => famMe()); expect(me.doc.passNo).toBe('X0000000'); expect(me.dates.find(d => d.t === 'birthday').md).toBe('05-04');
  await page.evaluate(() => openFamEd('', 'friend')); await expect(page.locator('#famIn')).toContainText('Relationship to you'); await expect(page.locator('[data-fdsame]')).toHaveClass(/\bon\b/);
  expect(await page.evaluate(() => JSON.stringify(memText(false)))).not.toContain('X0000000');
  expect(errors).toEqual([]);
});

test('appearance: dark and light switch, and the Amova AI orb', async ({ page }) => {
  await offline(page); await open(page);
  await expect(page.locator('#voiceOpen .aorb')).toHaveCount(1);
  await page.evaluate(() => { localStorage.setItem('amova.theme', 'dark'); applyTheme(); });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('#voiceOpen')).backgroundColor);
  const [r, g, b] = bg.match(/\d+/g).map(Number); expect(r + g + b).toBeLessThan(250);
  await page.evaluate(() => { localStorage.setItem('amova.theme', 'light'); applyTheme(); });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
});

test('day routes follow the streets: a saved estimate no longer keeps street paths from loading (Dec 25 launch audit)', async ({ page }) => {
  await page.route('**/routed-foot/route/v1/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 'Ok', routes: [{ geometry: { coordinates: [[0, 0], [0.001, 0.0005], [0.002, 0.001], [0.003, 0.0012]] } }], waypoints: [{ location: [0, 0] }, { location: [0.003, 0.0012] }] }) }));
  await openWho(page);
  const r = await page.evaluate(async () => {
    S.matrix = S.matrix || {}; S.matrix.src = 'est';   // the state that used to block street paths
    const ll = [[38.71, -9.14], [38.712, -9.137]];
    const now = routeGeomNow(ll); const g = await routeGeom(ll); const after = routeGeomNow(ll);
    return { pendingFirst: !!now.pending, streetPts: g.line.length, cached: !after.pending && after.line.length };
  });
  expect(r.pendingFirst).toBe(true); expect(r.streetPts).toBe(4); expect(r.cached).toBe(4);
});

test('minimal pass (staging): Plan folds the Audio Guide hint, weather line, add box and extra actions; all still reachable', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  await expect(page.locator('#planOut .agplan')).toBeHidden();
  const ab = page.locator('#planOut .addbox');
  if (await ab.count()) { await expect(ab.locator('.chips')).toBeHidden(); await ab.locator('b.mbtn').click(); await expect(ab.locator('.chips')).toBeVisible(); }
  const seg = page.locator('#planOut .seg');
  await expect(seg.locator('#copy')).toBeHidden(); await seg.locator('.mtog').click(); await expect(seg.locator('#copy')).toBeVisible();
  await expect(seg.locator('#shareB')).toBeVisible(); await expect(seg.locator('#ics')).toBeVisible();
  expect(errors).toEqual([]);
});

test('sign-up source: ?from= is kept on the device and sent as the account source; a connector sign-in counts as connector', async ({ page }) => {
  const errors = await offline(page); await openWho(page, '&from=guide-lisbon');
  await page.waitForFunction(() => typeof signupFrom === 'function');
  expect(await page.evaluate(() => signupFrom())).toBe('guide-lisbon');
  expect(await page.evaluate(() => { sessionStorage.setItem('amova.connect', 'x'); const v = signupFrom(); sessionStorage.removeItem('amova.connect'); localStorage.removeItem('amova_from'); history.replaceState(null, '', location.pathname + '?test=1'); return [v, signupFrom()]; })).toEqual(['connector', 'direct']);
  expect(errors).toEqual([]);
});

test('sign-up round (staging): a shared plan offers "Save this plan", then an account; Plan shows one closable save line', async ({ page }) => {
  stagingOnly();
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  const nud = page.locator('#planOut .svnudge'); await expect(nud).toBeVisible();
  await nud.locator('.svx').click(); await expect(nud).toHaveCount(0);
  await page.evaluate(() => refresh && refresh(false)).catch(() => {}); await page.waitForTimeout(300); await expect(page.locator('#planOut .svnudge')).toHaveCount(0);
  const link = await page.evaluate(() => shareLink('view'));
  await page.goto(link.replace('#trip=', '?test=1#trip='));
  const b = page.locator('#roCopy'); await expect(b).toHaveText('Save this plan');
  await b.click(); await expect(page.locator('#welSheet.on h2')).toHaveText('Keep this plan');
  await expect(page.locator('#welSheet [data-sign="google"]')).toBeVisible();
  await page.click('#svLater'); await expect(page.locator('#welSheet')).not.toHaveClass(/\bon\b/);
  expect(errors).toEqual([]);
});

test('account menu: the bottom account button opens Settings, Language with flags, Integrations, Help, feedback and a dark mode switch that agrees with Appearance', async ({ page }) => {
  const errors = await offline(page); await open(page);
  await expect(page.locator('#gear')).toBeHidden(); await expect(page.locator('#acRow #pRow')).toBeVisible(); await expect(page.locator('#acAsk')).toBeVisible();
  await page.locator('#pRow').click(); const m = page.locator('#acMenu');
  await expect(m).toBeVisible(); for (const a of ['set', 'lang', 'int', 'help', 'fb', 'dark']) await expect(m.locator(`[data-a="${a}"]`)).toHaveCount(1);
  const was = await page.evaluate(() => document.documentElement.dataset.theme);
  await m.locator('[data-a="dark"]').click(); await expect(m).toBeVisible();
  const now = await page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem('amova.theme'), document.querySelector('#themeSeg .on')?.dataset.themePick]);
  expect(now[0]).not.toBe(was); expect(now[1]).toBe(now[0]); expect(now[2]).toBe(now[0]);
  await m.locator('[data-a="lang"]').click(); const lp = page.locator('#langPop');
  await expect(lp.locator('.lb')).toHaveCount(8); await expect(lp.locator('.lb[data-lang="en"] .fl svg')).toHaveCount(3); await expect(lp.locator('.lb[data-lang="ar"] .fl svg')).toHaveCount(3); await expect(lp.locator('.lb.on')).toHaveCount(1);
  await lp.locator('.lx').click(); await expect(lp).toHaveCount(0);
  await page.locator('#pRow').click(); await page.locator('#acMenu [data-a="int"]').click(); await expect(page.locator('#setSheet')).toHaveClass(/\bon\b/);
  expect(errors).toEqual([]);
});

test('filming fixes: a trip with a flight between cities builds its days; a skipped coffee break leaves the day', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => {
    S.settings.startDate = '2027-02-10'; S.cities = [{ id: 'cB', name: 'Barcelona', nights: 3, lat: 41.3874, lng: 2.1686 }, { id: 'cL', name: 'Lisbon', nights: 2, lat: 38.7223, lng: -9.1393 }]; S.legs = {};
    S.places = [{ id: 'bB', type: 'base', city: 'cB', name: 'Hotel B', lat: 41.3874, lng: 2.1686 }, { id: 'bL', type: 'base', city: 'cL', name: 'Hotel L', lat: 38.7139, lng: -9.1393 },
      { id: 'p1', city: 'cB', name: 'Sagrada Família', lat: 41.4036, lng: 2.1744, duration: 90 }, { id: 'p2', city: 'cB', name: 'Park Güell', lat: 41.4145, lng: 2.1527, duration: 90 },
      { id: 'p3', city: 'cB', name: 'Casa Batlló', lat: 41.3917, lng: 2.1649, duration: 60 }, { id: 'p4', city: 'cB', name: 'Picasso Museum', lat: 41.3852, lng: 2.1810, duration: 90 }];
    const L = legFor(S.cities[1]); const days = buildDays();
    const sim = (dd, seq) => Core.simulateDay(buildCtx(), dd, seq);
    const ctx = buildCtx(), seq = ['p1', 'p2', 'p3', 'p4'].map(id => kOf(ctx, id)), d0 = { ...days[0], start: 540, end: 1300 };
    const before = sim(d0, seq).ev.filter(e => e.type === 'break' && !e.rest), at = before[0] ? S.places[before[0].at].id : null;
    if (at) S.picks['0:break@' + at] = 'none';
    const allAfter = Core.simulateDay(buildCtx(), { ...buildDays()[0], start: 540, end: 1300 }, seq).ev.filter(e => e.type === 'break' && !e.rest), after = allAfter.filter(e => S.places[e.at].id === at);
    return { mode: L.mode, dep: L.dep, days: days.length, travel: !!days[3].travel, hadBreak: before.length > 0, after: after.length, fewer: allAfter.length < before.length };
  });
  expect(r.mode).toBe('flight'); expect(r.dep).toBe('10:30'); expect(r.days).toBe(5); expect(r.travel).toBe(true);
  expect(r.hadBreak).toBe(true); expect(r.after).toBe(0); expect(r.fewer).toBe(true);
  expect(errors).toEqual([]);
});
test('filming fixes: closed or members-only spots are never offered; wording for plugs, entry permits, food kinds and London', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => ({
    met: spotLive({ name: 'Met Dining Room', amenity: 'restaurant' }), petrie: spotLive({ name: 'Petrie Court Café', amenity: 'cafe' }),
    off: spotLive({ name: 'Café X', opening_hours: 'closed' }), priv: spotLive({ name: 'Staff Bar', access: 'private' }), ended: spotLive({ name: 'Old Bistro', end_date: '2024-05-01' }),
    uk: entryWord('United Kingdom'), ca: entryWord('Canada'), es: entryWord('Spain'), jp: entryWord('Japan'), cap: capFirst('french'),
    same: sameSight({ name: 'Jerónimos Monastery', lat: 38.6979, lng: -9.2068 }, { name: 'Mosteiro dos Jerónimos', lat: 38.6976, lng: -9.2061 }),
    diff: sameSight({ name: 'Belém Tower', lat: 38.6916, lng: -9.2160 }, { name: 'Jerónimos Monastery', lat: 38.6979, lng: -9.2068 }),
    tram: trWord('metro', { lat: 38.7139, lng: -9.1335 }, { lat: 38.6916, lng: -9.2160 }), metro: trWord('metro', { lat: 38.7139, lng: -9.1335 }, { lat: 38.7223, lng: -9.1393 })
  }));
  expect(r.met).toBe(false); expect(r.petrie).toBe(true); expect(r.off).toBe(false); expect(r.priv).toBe(false); expect(r.ended).toBe(false);
  expect(r.uk).toBe('visa or ETA'); expect(r.ca).toBe('visa or eTA'); expect(r.es).toBe('visa or ETIAS'); expect(r.jp).toBe('visa'); expect(r.cap).toBe('French');
  expect(r.same).toBe(true); expect(r.diff).toBe(false); expect(r.tram).toBe('tram or train'); expect(r.metro).toBe('metro');
  expect(errors).toEqual([]);
});
test('a meal or break whose stop is gone (the plan changed under it) does not crash the food spots', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(async () => { S.places = [{ id: 'p', name: 'X', lat: 41.14, lng: -8.61, city: 'c' }];
    const gone = { type: 'lunch', at: 7, start: 750 }, here = { type: 'lunch', at: -1, start: 750 };
    return [JSON.stringify(spotsFor(gone, {})), JSON.stringify(spotsFor(here, { replan: null })), atPos(gone, {}), await loadSpots([gone, here], {})]; });
  expect(r).toEqual(['[]', '[]', null, false]);
  expect(errors).toEqual([]);
});
test('ChatGPT day: the app links to the published ChatGPT app and no longer says coming soon', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => ({ url: CHATGPT_APP_URL, ld: document.querySelector('script[type="application/ld+json"]').textContent.includes('Plan in Claude or ChatGPT'), es: t('Sign in on the Account tab to use Amova inside Claude or ChatGPT.') }));
  expect(r.url).toMatch(/^https:\/\/chatgpt\.com\/plugins\/plugin_/); expect(r.ld).toBe(true);
  expect(errors).toEqual([]);
});
test('small fixes: kids list takes in more family places but museums stay museums; a new traveler form opens at the top', async ({ page }) => {
  const errors = await offline(page); await openWho(page); await page.waitForFunction(() => typeof openFamEd === 'function');
  const r = await page.evaluate(() => { const kids = CATS.find(c => c.k === 'kids').re;
    openFamEd('new'); const box = document.querySelector('#famIn'); box.scrollTop = 400; const moved = box.scrollTop; document.querySelector('#famSheet').classList.remove('on'); openFamEd('new');
    return { kids: ['Madame Tussauds', 'CosmoCaixa', 'Magic Fountain of Montjuic', 'Natural History Museum', 'Sagrada Familia'].map(n => kids.test(n)), moved, top: box.scrollTop }; });
  expect(r.kids).toEqual([true, true, true, false, false]); expect(r.moved).toBeGreaterThan(0); expect(r.top).toBe(0);
  expect(errors).toEqual([]);
});
test('top picks: in a small town the must-sees come from its centre, not from towns 20 km away', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { MEM.sig.pick = { landmark: 10 }; S.cities = [{ id: 'cB', name: 'Bruges', nights: 1, lat: 51.2085, lng: 3.2268 }]; S.cur = 'cB';
    const near = [['Basilica of the Holy Blood', 1622, 'church'], ['Church of Our Lady', 805, 'church'], ['Groeningemuseum', 348, 'museum']].concat(Array.from({ length: 14 }, (_, i) => ['Square ' + i, 100 - i, 'landmark']))
      .map(([name, views, cat], i) => ({ wid: 'n' + i, name, views, cat, lat: 51.2085 + i * 0.0004, lng: 3.2268 }));
    const L = near.concat([{ wid: 'far', name: 'Fort Napoleon, Ostend', views: 5000, cat: 'landmark', lat: 51.2369, lng: 2.9304 }]);
    return rankSugg(L).map(x => x.name); });
  expect(await page.evaluate(() => [EXCL.test('Zwijnaarde science park'), EXCL.test('Greenbridge science park'), EVT_T.test('Second Ostend Raid'), EXCL.test('Belfry of Ghent')])).toEqual([true, true, true, false]);
  expect(r.slice(0, 3)).toContain('Basilica of the Holy Blood');
  expect(r.indexOf('Fort Napoleon, Ostend')).toBeGreaterThan(r.indexOf('Groeningemuseum'));   // as a must-see (5,000 reads) it would have been first
  expect(errors).toEqual([]);
});
test('top picks: in a city with no must-see list, a few landmark picks never push its best-known sights below little-known ones', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { MEM.sig.pick = { landmark: 10 };
    const L = [['Kinkaku-ji', 16925, 'church'], ['Fushimi Inari-taisha', 4343, 'church'], ['Kiyomizu-dera', 3767, 'church'], ['Nijo Castle', 1669, 'landmark'], ['Ryoan-ji', 931, 'church'], ['Sanjusangen-do', 765, 'church'], ['To-ji', 704, 'church'], ['Ginkaku-ji', 633, 'church'], ['Tenryu-ji', 510, 'church'],
      ['Conference Center', 300, 'landmark'], ['Gojo Bridge', 250, 'landmark'], ['Theatre', 200, 'landmark'], ['Canal', 280, 'landmark'], ['Guest House', 260, 'landmark'], ['Station Building', 240, 'landmark'], ['Shopping Street', 230, 'landmark']]
      .map(([name, views, cat], i) => ({ wid: 'w' + i, name, views, cat, lat: 35, lng: 135.7 }));
    const paris = [['Eiffel Tower', 54136, 'view'], ['Louvre', 12278, 'museum'], ['Notre-Dame de Paris', 17469, 'church'], ['Arc de Triomphe', 13098, 'landmark'], ['Champs-Elysees', 7072, 'landmark'],
      ['Pantheon', 6800, 'landmark'], ['Palais Garnier', 4543, 'landmark'], ['Les Invalides', 6541, 'landmark']].map(([name, views, cat], i) => ({ wid: 'p' + i, name, views, cat, core: i + 1, lat: 48.86, lng: 2.34 }));
    window.__paris = rankSugg(paris).slice(0, 4).map(x => x.name);
    return rankSugg(L).slice(0, 5).map(x => x.name); });
  expect(await page.evaluate(() => window.__paris)).toContain('Louvre');
  expect(r).toContain('Kinkaku-ji'); expect(r).toContain('Fushimi Inari-taisha'); expect(r).toContain('Kiyomizu-dera'); expect(r).not.toContain('Conference Center');
  expect(errors).toEqual([]);
});

test('inside ChatGPT or Claude: the panel sits at the side of a wide window and below the map in a narrow one, with smaller menus', async ({ page }) => {
  await page.addInitScript(() => { window.AMOVA_EMBED = 1; document.documentElement.classList.add('embed'); });
  await offline(page); await page.setViewportSize({ width: 768, height: 540 }); await open(page);
  await page.evaluate(() => { document.documentElement.classList.add('embed', 'emb-side'); go('explore'); });   // the chat app's page adds embed in its head; an init script runs before the html element exists
  const w = await page.evaluate(() => { const p = $('#panel').getBoundingClientRect(), st = $('.steps').getBoundingClientRect();
    return { pw: p.width, pl: p.left, sw: st.width, top: getComputedStyle($('.top')).display, ex: $('#exTitle') ? getComputedStyle($('#exTitle')).display : 'none', ac: $('#acRow') ? getComputedStyle($('#acRow')).display : 'none', padL: pad().left }; });
  expect(w.pw).toBeLessThanOrEqual(340); expect(w.pl).toBeLessThan(20); expect(w.sw).toBeLessThanOrEqual(340);
  expect([w.top, w.ex, w.ac]).toEqual(['none', 'none', 'none']); expect(w.padL).toBeGreaterThan(300);   // the map fits its pins to the right of the panel
  await page.setViewportSize({ width: 390, height: 620 });
  const n = await page.evaluate(() => { const de = document.documentElement; de.classList.remove('emb-side'); de.classList.add('emb-narrow'); const p = $('#panel').getBoundingClientRect(); return { h: p.height, top: p.top, w: p.width }; });
  expect(n.h).toBeLessThanOrEqual(330); expect(n.top).toBeGreaterThan(240); expect(n.w).toBeGreaterThan(370);   // the map keeps the top part
});

test('Ask Amova: a change to the plan can be undone, and later changes by hand are pointed out first (site test 18)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.paidtest', '1'));
  const errors = await offline(page, { api: 200 }); let answer = null;
  await page.route('**/api.amovatravel.com/ai', r => r.request().method() !== 'POST' ? r.fulfill({ contentType: 'application/json', body: '{"enabled":true}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: JSON.stringify(answer) }) }));
  await open(page); await demoTrip(page); await page.click('.step[data-step="plan"]'); await expect(page.locator('.dcard').first()).toBeVisible();
  const plan = () => page.evaluate(() => JSON.stringify([cities().map(c => [c.name, nightsOf(c)]), stops().map(p => p.id).sort(), PL().days.map(d => d.seq), PL().unassigned, S.settings.pace, S.settings.startDate]));
  const ask = async a => { answer = a; await page.fill('#askQ', 'Change it'); await page.click('#askGo'); await expect(page.locator('#askLog .typing')).toHaveCount(0); };
  const days = await page.evaluate(() => tripContext().days.length); expect(days).toBeGreaterThan(0);
  const [n1, n2] = await page.evaluate(() => stops().slice(0, 2).map(p => p.name)), before = await plan();
  await page.evaluate(() => { SRV_AI = true; localStorage.setItem(PRO_KEY, JSON.stringify({ until: Date.now() + 864e5 })); S.booked ||= {}; save(); openAsk(); });
  await ask({ reply: 'Nothing to change.', actions: [] }); await expect(page.locator('[data-askundo]')).toHaveCount(0);   // an answer that changed nothing has no Undo
  await ask({ reply: 'Lighter now.', actions: [{ type: 'remove_place', name: n1 }, { type: 'remove_place', name: n2 }] });
  expect(await plan()).not.toBe(before); await expect(page.locator('[data-askundo]')).toHaveCount(1);
  await page.evaluate(() => { S.booked.stay = 1; save(); });   // a booking ticked afterwards stays
  await page.click('[data-askundo]'); expect(await plan()).toBe(before); expect(await page.evaluate(() => S.booked.stay)).toBe(1);
  await page.waitForFunction(() => S.matrix && S.planHash === planHash()); expect(await page.evaluate(() => tripContext().days.length)).toBe(days);   // with its travel times, not straight-line guesses
  await expect(page.locator('#askLog')).toContainText('Change undone'); await expect(page.locator('[data-askundo]')).toHaveCount(0);
  // the app fills in things by itself after a change (a new leg between cities, suggested stops): that is not an edit by hand
  await page.evaluate(() => { S.cities.push({ id: 'cFir', name: 'Firenze', sub: 'Toscana, Italy', lat: 43.77, lng: 11.25, nights: 2 }); save(); });
  await ask({ reply: 'Longer.', actions: [{ type: 'set_nights', city: 'Firenze', nights: 3 }] });
  await page.evaluate(() => { delete S.legs.cFir; S.places.push({ id: 'auto1', name: 'Suggested', lat: 43.77, lng: 11.25, city: 'cFir', type: 'sight', duration: 60, priority: 'want', auto: true }); legFor(cities()[1]); save(); });
  await page.click('[data-askundo]'); expect(await page.evaluate(() => nightsOf(cities()[1]))).toBe(2);
  await page.evaluate(() => { S.cities.pop(); save(); });
  // a stop Amova suggested itself: removing it can be undone too
  await page.evaluate(n => { const p = findPlace(n); p.auto = true; S.planHash = planHash(); save(); }, n2);
  await ask({ reply: 'Gone.', actions: [{ type: 'remove_place', name: n2 }] }); expect(await page.evaluate(n => findPlace(n)?.skip, n2)).toBe(true); await page.click('[data-askundo]'); expect(await page.evaluate(n => !!findPlace(n).skip, n2)).toBe(false);
  await page.evaluate(n => { delete findPlace(n).auto; save(); }, n2); await expect.poll(plan).toBe(before);
  // a ticket time set by hand after it: said first
  await ask({ reply: 'Done.', actions: [{ type: 'remove_place', name: n1 }] }); await page.evaluate(n => { findPlace(n).fixed = '10:00'; save(); }, n2);
  await page.click('[data-askundo]'); await expect(page.locator('.askundo', { has: page.locator('button') })).toContainText('You changed the trip after this'); expect(await page.evaluate(n => findPlace(n).fixed, n2)).toBe('10:00');
  await page.click('[data-askundo]'); await expect.poll(plan).toBe(before);
  // two changes: only the newest can be undone, then the one before it
  await ask({ reply: 'Relaxed.', actions: [{ type: 'set_nights', city: 'Roma', nights: 5 }] }); const five = await page.evaluate(() => nightsOf(cities()[0]));
  await ask({ reply: 'Done.', actions: [{ type: 'remove_place', name: n1 }] }); expect(five).toBe(5); await expect(page.locator('[data-askundo]')).toHaveCount(1);
  await page.click('[data-askundo]'); expect(await page.evaluate(() => nightsOf(cities()[0]))).toBe(5); await expect(page.locator('[data-askundo]')).toHaveText('Undo');
  // a change by hand after it: the first press says so, the second goes on
  await page.evaluate(() => { cities()[0].nights = 6; save(); }); await page.click('[data-askundo]');
  await expect(page.locator('.askundo', { has: page.locator('button') })).toContainText('You changed the trip after this'); expect(await page.evaluate(() => nightsOf(cities()[0]))).toBe(6);
  await page.click('[data-askundo]'); expect(await page.evaluate(() => nightsOf(cities()[0]))).toBe(JSON.parse(before)[0][0][1]);
  expect(errors.filter(e => !/503|offline/.test(e))).toEqual([]);
});

test('hotel names and "Add to day" use the app\'s own font (site test 40)', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  for (const [st, sel] of [['stay', '.hb > b'], ['plan', '.addbox > b']]) { await page.evaluate(s => go(s), st); await expect(page.locator(sel).first()).toBeAttached();
    await expect(page.locator(sel).first()).toHaveCSS('font-family', /^"?Manrope/); }
});

test('a child added later also counts on trips saved before (site test 53)', async ({ page }) => {
  await offline(page); await open(page); await demoTrip(page);
  const r = await page.evaluate(async () => { const out = {};
    S.settings.startDate = isoDay(new Date(Date.now() + 30 * 864e5)); save(); tlKeep(); const first = S.tripId; out.before = guideKids();
    S = freshTrip(); S.tripId = 't' + uid(); saveNow();   // another trip is open when the child is added
    FAM.members.push({ id: 'kid1', name: '', role: 'other', age: 'toddler' }); famSave(); out.other = guideKids();
    const past = JSON.parse(JSON.stringify(TLIB.find(x => x.id === first))); past.id = 'tpast'; past.trip.tripId = 'tpast'; past.trip.settings.startDate = '2020-01-05'; TLIB.push(past);
    tlOpen(first); out.kids = guideKids(); out.shown = famWho().some(m => m.age === 'toddler'); out.ages = kidAges(); out.fam = S.settings.famOn;
    S.settings.who = [FAM.members[0].id]; famApply(); tlKeep(); tlOpen('tpast'); out.past = guideKids(); tlOpen(first); out.unticked = guideKids();
    // another device whose list lacks the child, or knows the travelers under other ids: the trip keeps who is coming
    const T = TLIB.find(x => x.id === first).trip.settings; delete T.who; T.party = [{ age: 'adult', int: [], walk: 'moderate', needs: [] }, { age: 'toddler', int: [], walk: 'easy', needs: [] }]; S = freshTrip(); S.tripId = 'tx'; FAM.members = [FAM.members[0], { id: 'p9', name: '', role: 'other', age: 'adult' }]; tlOpen(first); out.kept = guideKids();
    const P2 = T.party; T.party = []; T.guests = 4; S = freshTrip(); S.tripId = 'tx'; tlOpen(first); out.guests = S.settings.guests; T.party = P2;   // four people set by hand are never lowered
    T.who = ['me', 'gone']; S = freshTrip(); S.tripId = 'tx'; tlOpen(first); out.keptIds = guideKids(); return out; });
  expect(r).toMatchObject({ guests: 4, kept: true, keptIds: true, before: false, other: true, fam: true, kids: true, shown: true, ages: [2], past: false, unticked: false });
});

test('dark theme: the estimated total in Confirm and book can be read (site test 54)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('amova.theme', 'dark')); await offline(page); await open(page); await demoTrip(page);
  const c = await page.evaluate(() => { openBook(); const e = document.querySelector('#bookIn .budstat'), lum = x => { const [r, g, b] = x.match(/[\d.]+/g).map(Number); return (r * 299 + g * 587 + b * 114) / 255000; }; return [lum(getComputedStyle(e).backgroundColor), lum(getComputedStyle(e.querySelector('b')).color)]; });
  expect(Math.abs(c[0] - c[1])).toBeGreaterThan(.5);
});

test('switching Personal to Business never sends the Personal trip list to the Business section', async ({ page }) => {
  await offline(page); const puts = [];
  await page.route('**/api.amovatravel.com/me/trip**', r => { const q = r.request(), u = q.url();
    if (q.method() === 'PUT' && u.includes('/me/trips')) { let ids = []; try { ids = (q.postDataJSON().trips || []).map(x => x.id); } catch (e) {} puts.push({ biz: /ws=biz/.test(u), ids }); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.includes('/me/trips')) return r.fulfill({ contentType: 'application/json', body: '{"trips":[],"updated":0}' });
    return r.fulfill({ contentType: 'application/json', body: q.method() === 'PUT' ? '{"ok":true}' : '{"trip":null}' }); });
  await open(page);
  const id = await page.evaluate(() => { localStorage.setItem(SESS_KEY, encodeURIComponent('microsoft:7') + '.9999999999.sig'); BIZ.on = true;
    S.account = { name: 'Roja', email: 'roja@amova.com' }; S.cities = [{ id: 'cP', name: 'Lisbon', lat: 38.7, lng: -9.1, nights: 2 }]; saveNow(); tlKeep(); return S.tripId; });
  expect(id).toBeTruthy();
  expect(await page.evaluate(() => !!tlT)).toBe(true);   // the Personal list upload is waiting (at least 5 s)
  // what switchWS does just before its reload: WS becomes the new section, then the page is hidden and the waiting upload is sent
  await page.evaluate(() => { WS = 'biz'; Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect.poll(() => puts.length, { timeout: 5000 }).toBeGreaterThan(0);
  expect(puts.filter(p => p.biz && p.ids.includes(id))).toEqual([]);   // the Personal trip never reaches the Business list (the server replaces the whole list)
  expect(puts.some(p => !p.biz && p.ids.includes(id))).toBe(true);    // it goes to the Personal list instead
});

test('a trip-list edit whose upload was cut off is sent the next time the list is read from the server', async ({ page }) => {
  await offline(page); const puts = [];
  await page.route('**/api.amovatravel.com/me/trip**', r => { const q = r.request(), u = q.url();
    if (q.method() === 'PUT' && u.includes('/me/trips')) { puts.push(q.postDataJSON()); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.includes('/me/trips')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ trips: [{ id: 'tX', name: 'Lisbon', updated: 1000, trip: { v: 2, cities: [] } }], updated: 1000 }) });
    return r.fulfill({ contentType: 'application/json', body: q.method() === 'PUT' ? '{"ok":true}' : '{"trip":null}' }); });
  await open(page);
  await page.evaluate(async () => { localStorage.setItem(SESS_KEY, encodeURIComponent('microsoft:7') + '.9999999999.sig');
    TLIB = [{ id: 'tX', name: 'Lisbon and Porto', updated: 2000, trip: { v: 2, cities: [] } }]; tlSave(false); await tlPull(); });   // same trip, newer edit on this device than on the server
  await expect.poll(() => puts.length, { timeout: 5000 }).toBeGreaterThan(0);
  expect(puts[0].trips.find(x => x.id === 'tX').name).toBe('Lisbon and Porto');
});

test('a deleted trip stays deleted: a copy saved again in another browser is dropped, and the delete is sent with the list', async ({ page }) => {
  await offline(page); const puts = []; let server = { trips: [], updated: 0 };
  await page.route('**/api.amovatravel.com/me/trip**', r => { const q = r.request(), u = q.url();
    if (q.method() === 'PUT' && u.includes('/me/trips')) { puts.push(q.postDataJSON()); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.includes('/me/trips')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(server) });
    return r.fulfill({ contentType: 'application/json', body: q.method() === 'PUT' ? '{"ok":true}' : '{"trip":null}' }); });
  await open(page);
  const now = Date.now(), row = (id, name, updated) => ({ id, name, updated, nights: 2, trip: { v: 2, cities: [{ name, nights: 2 }], places: [] } });
  // the server holds the delete; this browser still has the trip, saved again after the delete
  server = { trips: [row('tA', 'Paris', now - 9e5), { id: 'tB', deleted: true, updated: now - 6e5, name: 'Deleted trip', nights: 0, trip: { v: 2, cities: [], places: [] } }], updated: now };
  const a = await page.evaluate(async r => { localStorage.setItem(SESS_KEY, encodeURIComponent('google:42') + '.9999999999.sig');
    TLIB = [r.a, r.b]; tlSave(false); await tlPull(); return TLIB.map(x => x.id).join(','); }, { a: row('tA', 'Paris', now - 9e5), b: row('tB', 'Prague', now) });
  expect(a).toBe('tA');
  // an old browser puts the trip back on the server: this browser drops it again and sends the delete
  server = { trips: [row('tA', 'Paris', now - 9e5), row('tB', 'Prague', now + 1000)], updated: now };
  const b = await page.evaluate(async () => { await tlPull(); return TLIB.map(x => x.id).join(','); });
  expect(b).toBe('tA');
  await expect.poll(() => puts.length, { timeout: 8000 }).toBeGreaterThan(0);
  const last = puts[puts.length - 1].trips; expect(last.filter(x => !x.deleted).map(x => x.id)).toEqual(['tA']); expect(last.find(x => x.id === 'tB')?.deleted).toBe(true);
  // deleting a trip here sends its delete too, and never more than 40 rows in all
  const c = await page.evaluate(async () => { TLIB = Array.from({ length: 39 }, (_, i) => ({ id: 'k' + i, name: 'K' + i, updated: Date.now() - i, nights: 1, trip: { v: 2, cities: [{ name: 'K', nights: 1 }], places: [] } }));
    await tlDelete('k5', false); const t = TLIB.concat(tlTombs()); return { n: t.length, gone: !TLIB.some(x => x.id === 'k5'), tomb: t.some(x => x.id === 'k5' && x.deleted) }; });
  expect(c.gone).toBe(true); expect(c.tomb).toBe(true); expect(c.n).toBeLessThanOrEqual(40);
});

test('three app errors seen on Dec 29 no longer stop the page (missing plan day, day without a hotel, plan cleared while day names load)', async ({ page }) => {
  const errors = await offline(page); await open(page); await demoTrip(page);
  await page.click('.step[data-step="plan"]'); await expect(page.locator('#planOut')).toContainText('Day 1');
  const r = await page.evaluate(async () => { const out = {};
    try { out.a = dayPlaces(99).length; } catch (e) { out.a = 'ERR ' + e.message; }   // a day the plan does not have yet
    const savedPlaces = S.places; try { S.places = S.places.filter(p => p.type !== 'base'); const ctx = buildCtx(), days = buildDays(); out.b = days[0].baseIdx >= 0 && typeof daySim(ctx, days, 0).sim; } catch (e) { out.b = 'ERR ' + e.message; } S.places = savedPlaces;   // the hotel or centre is gone and the old plan is drawn before it is rebuilt
    const keep = S.plans; try { S.plans = null; await nameDays(); out.c = 'ok'; } catch (e) { out.c = 'ERR ' + e.message; } S.plans = keep;   // the plan is cleared while names load
    return out; });
  expect(r).toEqual({ a: 0, b: 'object', c: 'ok' });
  expect(errors).toEqual([]);
});

test('main coral buttons are one step smaller on phones and in the ChatGPT/Claude window, still at least 44px tall; computers keep their size', async ({ page }) => {
  await offline(page); await page.setViewportSize({ width: 1280, height: 800 }); await open(page);
  const size = () => page.evaluate(() => { const b = [...document.querySelectorAll('.foot .cta')].find(x => x.getBoundingClientRect().height > 0); if (!b) return null; const c = getComputedStyle(b), z = parseFloat(getComputedStyle(b.closest('.foot')).zoom || 1) || 1, r = b.getBoundingClientRect(); return { fs: parseFloat(c.fontSize) * (z > 1.01 || z < .99 ? z : 1), h: Math.round(r.height) }; });
  const desk = await size(); expect(desk).not.toBeNull(); expect(desk.fs).toBeGreaterThan(15.5);   // computers keep the larger size
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
  const phone = await size(); expect(phone.fs).toBeLessThanOrEqual(15.5); expect(phone.h).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => document.documentElement.classList.add('embed', 'emb-side')); await page.setViewportSize({ width: 1000, height: 700 }); await page.waitForTimeout(200);
  const emb = await size(); expect(emb).not.toBeNull(); expect(emb.fs).toBeLessThanOrEqual(15.5); expect(emb.h).toBeGreaterThanOrEqual(44);   // on screen, after the window's zoom
});
test('train times are close to real timetables: fast lines, quick countries, over the Alps, the south of Italy; an old estimate is worked out again and a typed time stays', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(() => { const C = { rome: ['Rome', 'Lazio, Italy', 41.90, 12.50], florence: ['Florence', 'Tuscany, Italy', 43.77, 11.25], milan: ['Milan', 'Lombardy, Italy', 45.46, 9.19], venice: ['Venice', 'Veneto, Italy', 45.44, 12.32], bari: ['Bari', 'Apulia, Italy', 41.12, 16.87], palermo: ['Palermo', 'Sicily, Italy', 38.12, 13.36],
      zurich: ['Zurich', 'Switzerland', 47.37, 8.54], vienna: ['Vienna', 'Austria', 48.21, 16.37], paris: ['Paris', 'Ile-de-France, France', 48.86, 2.35], lyon: ['Lyon', 'France', 45.76, 4.84], barcelona: ['Barcelona', 'Catalonia, Spain', 41.39, 2.17], madrid: ['Madrid', 'Spain', 40.42, -3.70],
      london: ['London', 'England, United Kingdom', 51.51, -0.13], edinburgh: ['Edinburgh', 'Scotland, United Kingdom', 55.95, -3.19], berlin: ['Berlin', 'Germany', 52.52, 13.40], amsterdam: ['Amsterdam', 'Netherlands', 52.37, 4.90], munich: ['Munich', 'Bavaria, Germany', 48.14, 11.58], hamburg: ['Hamburg', 'Germany', 53.55, 9.99], cologne: ['Cologne', 'North Rhine-Westphalia, Germany', 50.94, 6.96], frankfurt: ['Frankfurt', 'Hesse, Germany', 50.11, 8.68], nice: ['Nice', 'Provence-Alpes-Côte d’Azur, France', 43.70, 7.27], porto: ['Porto', 'Portugal', 41.15, -8.61], lisbon: ['Lisbon', 'Portugal', 38.72, -9.14] };
    const c = k => ({ id: k, name: C[k][0], sub: C[k][1], lat: C[k][2], lng: C[k][3], nights: 2 }), t = (a, b) => legMin('train', Core.hav(c(a), c(b)) / 1000, c(a), c(b)), out = {};
    for (const p of ['zurich-milan', 'vienna-venice', 'london-edinburgh', 'amsterdam-berlin', 'rome-bari', 'rome-palermo', 'paris-milan', 'paris-barcelona', 'rome-florence', 'paris-lyon', 'madrid-barcelona', 'london-paris', 'porto-lisbon', 'berlin-munich', 'berlin-hamburg', 'cologne-frankfurt', 'nice-milan']) { const [a, b] = p.split('-'); out[p] = [Math.round(t(a, b)), Math.round(t(b, a))]; }
    S.cities = [c('zurich'), c('milan')]; const old = r5(MODES.train.dur(Core.hav(c('zurich'), c('milan')) / 1000)); S.legs = { milan: { mode: 'train', dep: '09:30', dur: old, _m: 'train' } }; const again = legFor(S.cities[1]).dur;
    S.legs = { milan: { mode: 'train', dep: '09:30', dur: old, _m: 'train', typed: true } }; return { out, old, again, typed: legFor(S.cities[1]).dur }; });
  // the quickest direct train of each route, in minutes (thetrainline.com, Dec 30 2026; the ones from Rome-Florence on are rounded, commonly quoted times, not looked up that day)
  const real = { 'zurich-milan': 198, 'vienna-venice': 412, 'london-edinburgh': 245, 'amsterdam-berlin': 330, 'rome-bari': 254, 'rome-palermo': 597, 'paris-milan': 402, 'paris-barcelona': 410, 'rome-florence': 95, 'paris-lyon': 120, 'madrid-barcelona': 150, 'london-paris': 137, 'porto-lisbon': 171, 'berlin-munich': 240, 'berlin-hamburg': 105, 'cologne-frankfurt': 65, 'nice-milan': 275 };
  for (const [k, m] of Object.entries(real)) { expect(r.out[k][0], k).toBe(r.out[k][1]); expect(r.out[k][0], k).toBeGreaterThan(m * 0.9); expect(r.out[k][0], k).toBeLessThan(m * 1.4); }
  expect(r.old).toBeLessThan(120); expect(r.again).toBeGreaterThan(180); expect(r.typed).toBe(r.old);
  expect(errors).toEqual([]);
});
const aiThere = page => page.route(/api\.amovatravel\.com\/ai$/, r => r.fulfill({ body: '{"enabled":true}', contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } }));   // the server says its AI is on
test('the entry-rules check: a cut-off answer keeps its whole items, an empty one keeps the earlier rules and says so, and only government links are shown', async ({ page }) => {
  const errors = await offline(page); await aiThere(page); await openWho(page);
  const r = await page.evaluate(async () => { S.cities = [{ id: 'cR', name: 'Rome', sub: 'Italy', nights: 3, lat: 41.9, lng: 12.5 }]; SRV_AI = true; localStorage.setItem(SESS_KEY, 'test'); const ask = async text => { aiCall = async () => text; openCheck(); const b = document.querySelector('#ckAI'); b.click(); for (let i = 0; i < 100 && document.querySelector('#ckAI') === b; i++) await new Promise(ok => setTimeout(ok, 50)); return { n: (S.checkAI || []).map(x => x.t), links: (S.checkAI || []).map(x => x.link), toast: document.querySelector('#toast').textContent, btn: document.querySelector('#ckAI').disabled }; };
    const it = (t, link = '') => JSON.stringify({ g: 'Entry rules', t, sub: '', link });
    return { cut: await ask('```json\n{"items":[' + it('One', 'https://travel.gc.ca/x') + ',' + it('Two', 'https://www.canada.ca/en') + ',' + it('Three', 'https://visa-help.example.com/gov') + ',{"g":"Pet","t":"Fo'), empty: await ask('{"items":[]}'), junk: await ask('Sorry, I cannot do that.'), odd: await ask('{"items":{"t":"x"}}'), hole: await ask('{"items":[null,' + it('Four', 'https://www.gov.uk?x=1') + ',' + it('Five', 'https://esta-gov.us/x') + ',' + it('Six', 'https://a.gov.evil.com/') + ']}') }; });
  expect(r.cut.n).toEqual(['One', 'Two', 'Three']); expect(r.cut.links).toEqual(['https://travel.gc.ca/x', 'https://www.canada.ca/en', '']);
  expect(r.hole.n).toEqual(['Four', 'Five', 'Six']); expect(r.hole.links).toEqual(['https://www.gov.uk?x=1', '', '']);
  for (const x of [r.empty, r.junk, r.odd]) { expect(x.n).toEqual(['One', 'Two', 'Three']); expect(x.toast).toContain('Could not check the rules right now'); expect(x.btn).toBe(false); }
  expect(errors).toEqual([]);
});
test('every pop-up is solid enough to read over the map, in both looks', async ({ page }) => {
  await offline(page); await open(page);
  for (const th of ['light', 'dark']) { const bad = await page.evaluate(th => { document.documentElement.dataset.theme = th; return [...document.querySelectorAll('.sheet')].map(s => { s.classList.add('on'); const c = getComputedStyle(s.firstElementChild).backgroundColor.match(/[\d.]+/g).map(Number); s.classList.remove('on'); return [s.id, c.length < 4 ? 1 : c[3]]; }).filter(([, a]) => a < 0.95); }, th); expect(bad, th).toEqual([]); }
});
test('a better train time keeps the days already planned, fits the arrival day to it, and removing a city works out the next hop again', async ({ page }) => {
  const errors = await offline(page); await openWho(page);
  const r = await page.evaluate(async () => { const c = (id, name, sub, lat, lng) => ({ id, name, sub, lat, lng, nights: 2 }), p = (id, city, lat, lng) => ({ id, name: id, type: 'sight', city, lat, lng, duration: 60, ohChk: 1, priority: 'must' });
    const d = new Date(Date.now() + 40 * 864e5).toLocaleDateString('en-CA'); S.settings.startDate = d; S.settings.autoFill = false; S.cities = [c('z', 'Zurich', 'Switzerland', 47.37, 8.54), c('m', 'Milan', 'Lombardy, Italy', 45.46, 9.19)];
    S.places = [p('z1', 'z', 47.371, 8.542), p('z2', 'z', 47.375, 8.55), p('m1', 'm', 45.464, 9.19), p('m2', 'm', 45.47, 9.18), p('m3', 'm', 45.46, 9.17)]; go('plan'); for (let i = 0; i < 200 && !(S.plans && S.planHash === planHash()); i++) await new Promise(ok => setTimeout(ok, 50));
    const seq = () => PL().days.map(x => x.seq.join()), old = r5(MODES.train.dur(Core.hav(S.cities[0], S.cities[1]) / 1000)); S.legs.m.dur = old; delete S.legs.m.fk; S.planHash = planHash(); const before = seq();
    legFor(S.cities[1]); const out = { old, dur: S.legs.m.dur, kept: S.planHash === planHash(), same: JSON.stringify(before) === JSON.stringify(seq()), fix: S.legFix };
    await ensurePlan(); out.after = S.planHash === planHash() && !S.legFix; out.all = PL().days.flatMap(x => x.seq).concat(PL().unassigned).sort().join();
    S.cities = [c('r', 'Rome', 'Lazio, Italy', 41.9, 12.5), c('f', 'Florence', 'Tuscany, Italy', 43.77, 11.25), c('v', 'Venice', 'Veneto, Italy', 45.44, 12.32)]; S.legs = { f: { mode: 'train' }, v: { mode: 'train' } }; out.fv = legFor(S.cities[2]).dur; S.cities.splice(1, 1); out.rv = legFor(S.cities[1]).dur; return out; });
  expect(r.dur).toBeGreaterThan(r.old + 60); expect(r.kept).toBe(true); expect(r.same).toBe(true); expect(r.fix).toEqual(['m']); expect(r.after).toBe(true); expect(r.all).toBe('m1,m2,m3,z1,z2');
  expect(r.rv).toBeGreaterThan(r.fv + 40); expect(errors).toEqual([]);
});
test('signed out, Ask Amova asks for a sign-in in the traveler\'s own language, and a suggestion opens the sign-in sheet', async ({ page }) => {
  await offline(page); await aiThere(page);
  for (const l of ['fr', 'es', 'fa', 'ar', 'zh', 'ru', 'it']) { await openWho(page, '&lang=' + l);
    const r = await page.evaluate(async () => { S.cities = [{ id: 'cR', name: 'Rome', sub: 'Italy', nights: 3, lat: 41.9, lng: 12.5 }]; SRV_AI = true; openAsk(); await new Promise(ok => setTimeout(ok, 200)); const head = document.querySelector('#askIn .askhead small').textContent;
      document.querySelector('#askIn [data-tip]').click(); await new Promise(ok => setTimeout(ok, 200)); const w = document.querySelector('#welSheet'); return { head, on: w.classList.contains('on'), text: w.querySelector('h2').textContent + ' ' + w.querySelector('p').textContent }; });
    expect(r.on, l).toBe(true); expect(r.head, l).not.toMatch(/Sign in|Not available/); expect(r.text, l).not.toMatch(/Sign in|plans by chat/); } });
