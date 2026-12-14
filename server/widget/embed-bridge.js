// Runs only when the Amova app is shown inside Claude (MCP Apps view, see server/mcp.js). Connects the app to Claude:
// - opens the trip that plan_trip returned
// - registers app tools, so Claude (typed or in voice mode) can read and change the open trip, switch screens and find stays, tours and cars
// - sends links to Claude to open (pop-ups don't work in the view), and keeps Claude told about what the user changed by hand
(function () {
  if (!window.AMOVA_EMBED) return;
  var rid = 1, pend = {}, lastSent = '', hostCtx = {};
  var ACC = '', AUTO = false, savedHash = '', saving = false;   // ACC: the signed-in Amova account's name; AUTO: changes save to the account
  function post(m) { try { parent.postMessage(m, '*'); } catch (e) {} }
  function req(method, params) { var id = 'a' + rid++; post({ jsonrpc: '2.0', id: id, method: method, params: params || {} }); return new Promise(function (res, rej) { pend[id] = { res: res, rej: rej }; setTimeout(function () { if (pend[id]) { delete pend[id]; rej(new Error('timeout')); } }, 30000); }); }
  function note(method, params) { post({ jsonrpc: '2.0', method: method, params: params || {} }); }
  function reply(id, result) { post({ jsonrpc: '2.0', id: id, result: result }); }
  function txt(t) { return { content: [{ type: 'text', text: t }] }; }
  ['replaceState', 'pushState'].forEach(function (k) { var f = history[k].bind(history); history[k] = function (st, t, u) { try { return f(st, t, u); } catch (e) { try { return f(st, t); } catch (e2) {} } }; });
  window.confirm = function () { return true; };
  window.alert = function (m) { try { toast(String(m)); } catch (e) {} };
  window.open = function (u) { if (u) req('ui/open-link', { url: String(u) }).catch(function () {}); return null; };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]'); if (!a) return; var u = a.href;
    if (/^https?:/.test(u) && (a.target === '_blank' || new URL(u).origin !== location.origin)) { e.preventDefault(); e.stopPropagation(); req('ui/open-link', { url: u }).catch(function () {}); }
  }, true);

  function refit() { [700, 2500, 6000].forEach(function (t) { setTimeout(function () { try { if (map) { map.resize(); refresh(true); } } catch (e) {} }, t); }); }   // again later: the map style may still be loading at first
  var lastW = 0, lastH = 0; setInterval(function () { if (innerWidth !== lastW || innerHeight !== lastH) { lastW = innerWidth; lastH = innerHeight; refit(); } }, 1000);
  var NEED = 'Not signed in to Amova yet. Call get_my_trip (it asks the person to sign in to Amova), then call amova_save_to_account again.';
  function curHash() { return hashStr(JSON.stringify(tripForCloud())); }
  function saveToAccount() {
    if (!cities().length) return Promise.resolve('There is no trip to save yet.'); if (saving) return Promise.resolve('Saving…');
    saving = true; var h = curHash();
    return req('tools/call', { name: 'save_trip', arguments: { trip: tripForCloud(), updated: Date.now() } }).then(function (r) { saving = false;
      var am = r && r._meta && r._meta.amova; if (am && am.account) ACC = am.account.name || ACC;
      if (r && !r.isError) { AUTO = true; savedHash = h; bar(); return 'Saved to ' + (ACC ? ACC + '\'s' : 'your') + ' Amova account. Later changes save on their own.'; }
      return NEED; }, function () { saving = false; return NEED; });
  }
  var lastChange = 0, lastSeen = '';   // autosave 20 s after the last change, so a burst of edits is one save (the server's storage has a daily write limit)
  setInterval(function () { if (!AUTO || !cities().length || saving) return; var h = curHash(); if (h === savedHash) return; if (h !== lastSeen) { lastSeen = h; lastChange = Date.now(); return; } if (Date.now() - lastChange >= 20000) saveToAccount(); }, 5000);
  function summary() {
    var c = cities(); if (!c.length) return 'No trip yet.' + (ACC ? ' Signed in as ' + ACC + '.' : '');
    var st = S.settings || {}, n = c.reduce(function (s, x) { return s + (+x.nights || 0); }, 0);
    return c.map(function (x) { return x.name + ' (' + x.nights + ' nights)'; }).join(' → ') + '; ' + n + ' nights from ' + (st.startDate || '?') + '; ' + (st.guests || 2) + ' travellers; pace ' + (st.pace || 'balanced') + '; places: ' +
      S.places.filter(function (p) { return p.type !== 'base' && !p.skip; }).slice(0, 40).map(function (p) { return p.name; }).join(', ') + '; screen: ' + S.step + '.' + (ACC ? (AUTO ? ' Saved to the Amova account; changes save on their own.' : ' Not saved to the Amova account yet.') : '');
  }
  function tellClaude() { var t = summary(); if (t === lastSent) return; lastSent = t; req('ui/update-model-context', { content: [{ type: 'text', text: 'The Amova trip open in the view (the user may have changed it by hand): ' + t }] }).catch(function () {}); }
  setInterval(tellClaude, 4000);
  function redraw() { try { if (S.step === 'plan') renderPlan(false); else refresh(false); renderFoot(); } catch (e) {} saveNow(); }

  var ACT = { type: 'object', properties: {
    type: { type: 'string', enum: ['add_place', 'remove_place', 'move_place', 'set_meal', 'set_preference', 'set_nights', 'set_start', 'set_travellers', 'add_city', 'remove_city', 'move_city', 'replace_city', 'rebuild'] },
    name: { type: 'string', description: 'Place name; for add_city and replace_city the new city as "City, Country"' }, city: { type: 'string', description: 'A city already on the trip (for remove_city, move_city, replace_city, set_nights)' },
    after: { type: 'string', description: 'add_city / move_city: put it after this city' }, before: { type: 'string', description: 'add_city / move_city: put it before this city' }, position: { type: 'integer', description: 'add_city / move_city: stop number, 1 = first' },
    places: { type: 'array', items: { type: 'string' }, description: 'add_city / replace_city: must-see places in the new city' }, day: { type: 'integer' }, minutes: { type: 'integer' },
    category: { type: 'string', enum: ['sight', 'museum', 'food', 'drinks', 'coffee', 'show', 'shopping', 'park', 'view'] },
    meal: { type: 'string', enum: ['lunch', 'dinner', 'coffee'] }, key: { type: 'string', enum: ['pace', 'stamina', 'dayStarts', 'dayEnds'] }, value: { type: 'string' },
    nights: { type: 'integer' }, date: { type: 'string' }, count: { type: 'integer' } }, required: ['type'] };
  var TOOLS = [
    { name: 'amova_save_to_account', title: 'Save the trip to my Amova account', description: 'Saves the trip open in the Amova view to the signed-in person\'s Amova account (the saved trip it replaces is kept as a backup); later changes then save on their own.', inputSchema: { type: 'object', properties: {} } },
    { name: 'amova_get_trip', title: 'Read the open Amova trip', description: 'Returns the trip that is open in the Amova view: cities, nights, dates, travellers, settings and the plan day by day.', inputSchema: { type: 'object', properties: {} } },
    { name: 'amova_set_up_trip', title: 'Set up a new trip in Amova', description: 'Replaces the open trip with a new one and plans it: cities in order with nights and must-see places, start date, travellers, pace, transport, food and hotel budget.',
      inputSchema: { type: 'object', required: ['destinations'], properties: {
        destinations: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', required: ['city'], properties: { city: { type: 'string', description: 'City, Country' }, nights: { type: 'integer', minimum: 1, maximum: 30 }, places: { type: 'array', items: { type: 'string' }, description: 'Must-see places named by the traveller' } } } },
        start_date: { type: 'string', description: 'YYYY-MM-DD' }, travellers: { type: 'integer', minimum: 1, maximum: 20 },
        pace: { type: 'string', enum: ['relaxed', 'balanced', 'packed'] }, stamina: { type: 'string', enum: ['easy', 'moderate', 'strong'] },
        modes: { type: 'array', items: { type: 'string', enum: ['walk', 'metro', 'bus', 'taxi', 'uber', 'drive'] } },
        foods: { type: 'array', items: { type: 'string', enum: ['local', 'seafood', 'italian', 'asian', 'veg', 'vegan', 'halal', 'street', 'fine', 'sweet'] } },
        day_start: { type: 'string', description: 'HH:MM' }, day_end: { type: 'string', description: 'HH:MM' },
        hotel_max_per_night: { type: 'number' }, hotel_min_stars: { type: 'number' } } } },
    { name: 'amova_change_trip', title: 'Change the open Amova trip', description: 'Applies changes to the open trip and re-plans: add, remove, move or swap cities (with nights and must-see places), add, remove or move places, set lunch or dinner, nights per city, start date, travellers, pace, stamina or day hours.',
      inputSchema: { type: 'object', required: ['actions'], properties: { actions: { type: 'array', minItems: 1, maxItems: 20, items: ACT } } } },
    { name: 'amova_show', title: 'Show a screen in Amova', description: 'Switches the Amova view to a screen: where (cities and dates), explore (sights), stay (hotels), plan (day by day) or go (today, step by step).',
      inputSchema: { type: 'object', required: ['screen'], properties: { screen: { type: 'string', enum: ['where', 'explore', 'stay', 'plan', 'go'] } } } },
    { name: 'amova_find', title: 'Find stays, tours or cars for the open trip', description: 'Finds hotels with live prices, tours and tickets, or rental cars for the open trip\'s dates from Amova\'s booking partners, and returns them with booking links.',
      inputSchema: { type: 'object', required: ['kind'], properties: { kind: { type: 'string', enum: ['hotels', 'tours', 'cars'] }, city: { type: 'string' }, near: { type: 'string' }, query: { type: 'string', description: 'For tours: sight, activity or interest' },
        max_per_night: { type: 'number' }, min_stars: { type: 'number' }, from: { type: 'string' }, to: { type: 'string' } } } }
  ];
  async function call(name, a) {
    a = a || {};
    if (name === 'amova_save_to_account') return txt(await saveToAccount());
    if (name === 'amova_get_trip') return txt(JSON.stringify({ summary: summary(), trip: tripContext() }).slice(0, 90000));
    if (name === 'amova_show') { var sc = { where: 'where', explore: 'explore', stay: 'stay', plan: 'plan', go: 'go' }[a.screen]; if (!sc) return txt('Use one of: where, explore, stay, plan, go.'); if (sc !== 'where' && !cities().length) return txt('There is no trip yet. Set one up first.'); go(sc); return txt('Showing ' + sc + '. ' + summary()); }
    if (name === 'amova_change_trip') {
      if (!cities().length) return txt('There is no trip open yet. Use amova_set_up_trip first.');
      var done = await aiApply((a.actions || []).slice(0, 20)); redraw();
      return txt((done.length ? 'Done: ' + done.join('; ') : 'Nothing changed: check the place, city and day names.') + '\nTrip now: ' + summary());
    }
    if (name === 'amova_set_up_trip') {
      var dests = (a.destinations || []).slice(0, 8), geo = [];
      for (var i = 0; i < dests.length; i++) { try { var r = (await photon(String(dests[i].city), 1, '&layer=city&layer=state&layer=county&layer=district'))[0]; if (r) geo.push({ r: r, c: { nights: dests[i].nights || 3, mustSee: (dests[i].places || []).slice(0, 8) } }); } catch (e) {} }
      if (!geo.length) return txt('Couldn\'t find those cities on the map. Use the form "City, Country".');
      await applyTripSetup({ startDate: a.start_date, travellers: a.travellers, pace: a.pace, stamina: a.stamina, modes: a.modes, foods: a.foods, dayStart: a.day_start, dayEnd: a.day_end,
        hotel: { maxPerNight: a.hotel_max_per_night, minStars: a.hotel_min_stars } }, geo);
      return txt('Set up and planned: ' + summary() + (geo.length < dests.length ? ' (some cities weren\'t found)' : ''));
    }
    if (name === 'amova_find') {
      if (!cities().length) return txt('There is no trip open yet.');
      var act = a.kind === 'hotels' ? { type: 'find_hotels', city: a.city || cities()[0].name, near: a.near, max_per_night: a.max_per_night, min_stars: a.min_stars }
        : a.kind === 'tours' ? { type: 'find_tours', query: a.query || a.city || cities()[0].name, city: a.city || cities()[0].name } : { type: 'find_cars', from: a.from, to: a.to };
      var r2 = await aiFind(act); var out = [];
      (r2.list || []).slice(0, 6).forEach(function (x) { out.push(x.kind === 'hotel' ? '- ' + x.name + (x.stars ? ' ' + x.stars + '★' : '') + (x.night ? ', about ' + Math.round(x.night) + ' ' + (x.cur || '') + '/night' : '') + (x.refundable ? ', free cancellation' : '') + (x.links && x.links[0] ? ' — book: ' + x.links[0][1] : '')
        : '- ' + (x.title || x.name) + (x.rating ? ', ★ ' + x.rating : '') + (x.price ? ', from ' + x.price + ' ' + (x.cur || '') : '') + (x.url ? ' — ' + x.url : '')); });
      (r2.links || []).forEach(function (l) { out.push('- Compare on ' + l[0] + ': ' + l[1]); });
      return txt((out.length ? out.join('\n') : 'No results right now.') + '\nThese are Amova partner links (Amova may earn a commission). Booking and payment happen on the partner site.');
    }
    return txt('Unknown tool ' + name);
  }

  var SCREENS = { where: 1, explore: 1, stay: 1, plan: 1, go: 1 };
  function openTrip(sc) { var link = sc && sc.open_in_amova, m = link && link.match(/trip=([^&]+)/), scr = sc && SCREENS[sc.amova_screen] ? sc.amova_screen : null; if (!m && scr) { try { go(scr); refit(); } catch (e) {} } if (m) Promise.resolve(window.openSharedCode(m[1])).then(function () { refit(); if (scr) setTimeout(function () { try { go(scr); refit(); } catch (e) {} }, 400); var b = document.getElementById('roCopy'); if (b) b.click(); var x = document.getElementById('roX'); if (x) x.click(); tellClaude(); }); }
  window.addEventListener('message', function (e) {
    var m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    if (m.id != null && !m.method && pend[m.id]) { var p = pend[m.id]; delete pend[m.id]; m.error ? p.rej(new Error(m.error.message || 'error')) : p.res(m.result); return; }
    if (m.method === 'ui/notifications/tool-result') { var r = m.params || {}, am = r._meta && r._meta.amova;
      if (am && am.account) ACC = am.account.name || 'your';
      if (am && am.trip) { try { adoptRemote(am.trip, am.updated || Date.now()); go('plan'); refit(); AUTO = true; savedHash = curHash(); } catch (e) {} }
      else openTrip(r.structuredContent || (r.result && r.result.structuredContent));
      bar(); return; }
    if (m.method === 'ui/notifications/host-context-changed') { hostCtx = Object.assign(hostCtx, m.params || {}); layout(); return; }
    if (m.method === 'tools/list') return reply(m.id, { tools: TOOLS });
    if (m.method === 'tools/call') { call(m.params && m.params.name, m.params && m.params.arguments).then(function (r) { reply(m.id, r); tellClaude(); }, function (err) { reply(m.id, { content: [{ type: 'text', text: 'Amova could not do that: ' + err.message }], isError: true }); }); return; }
    if (m.method === 'ping') return reply(m.id, {});
    if (m.id != null && m.method) post({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found' } });
  });

  // full-screen button (Claude needs a click to move the view to the side panel)
  var fs = document.createElement('button'); fs.id = 'embedFs'; fs.type = 'button'; fs.textContent = '⤢ Open larger'; fs.setAttribute('aria-label', 'Open Amova in the side panel');
  fs.style.cssText = 'position:fixed;z-index:9999;top:10px;left:50%;transform:translateX(-50%);border:0;border-radius:999px;padding:7px 12px;font:600 13px system-ui,sans-serif;background:#0c1633;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
  fs.onclick = function () { req('ui/request-display-mode', { mode: 'fullscreen' }).then(function (r) { hostCtx.displayMode = r && r.mode; layout(); }).catch(function () {}); };
  function layout() { var full = hostCtx.displayMode === 'fullscreen', can = !hostCtx.availableDisplayModes || hostCtx.availableDisplayModes.indexOf('fullscreen') >= 0; fs.hidden = full || !can;
    if (!full) note('ui/notifications/size-changed', { height: Math.min(760, Math.max(560, document.documentElement.scrollHeight)) }); }
  var sv = document.createElement('button'); sv.id = 'embedSave'; sv.type = 'button'; sv.hidden = true;
  sv.style.cssText = 'position:fixed;z-index:9999;top:10px;left:64px;border:0;border-radius:999px;padding:7px 12px;font:600 13px system-ui,sans-serif;background:#0b7d70;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
  sv.onclick = function () { if (AUTO) return; saveToAccount().then(function (t) { if (t === NEED) { req('ui/message', { role: 'user', content: [{ type: 'text', text: 'Save this trip to my Amova account.' }] }).catch(function () { try { toast('Ask Claude: "Save this trip to my Amova account"'); } catch (e) {} }); } else { try { toast(t); } catch (e) {} } }); };
  function bar() { sv.hidden = !cities().length; sv.textContent = AUTO ? '✓ Saved to my Amova' : '☁ Save to my Amova'; sv.style.background = AUTO ? 'rgba(12,22,51,.85)' : '#0b7d70'; sv.style.cursor = AUTO ? 'default' : 'pointer'; }
  setInterval(bar, 2000);
  document.body.appendChild(fs); document.body.appendChild(sv);
  req('ui/initialize', { appInfo: { name: 'Amova Travel', version: '3.0.0' }, appCapabilities: { tools: { listChanged: true }, availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2025-11-21' })
    .then(function (r) { hostCtx = (r && r.hostContext) || {}; note('ui/notifications/initialized', {}); layout(); }).catch(function () { note('ui/notifications/initialized', {}); });
})();
