// Runs only when the Amova app is shown inside Claude (MCP Apps view, see server/mcp.js). Connects the app to Claude:
// - opens the trip that plan_trip returned
// - stays connected to its own channel on Amova's server (server/live.js), so what the person types or says next changes this window
//   at once, in every chat app: the server's tools change_trip, show_in_amova, read_open_trip and answer_in_amova arrive here
// - shows each request with what was done, the answer to a question, and what couldn't be done and why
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
  // compact layout in a chat: the panel at the side when the window is wide enough, otherwise the map on top (see .embed rules in the app's CSS)
  function shape() { var de = document.documentElement, side = innerWidth >= 600; de.classList.toggle('emb-side', side); de.classList.toggle('emb-narrow', !side); }
  shape();
  var lastW = 0, lastH = 0; setInterval(function () { if (innerWidth !== lastW || innerHeight !== lastH) { lastW = innerWidth; lastH = innerHeight; shape(); refit(); } }, 1000);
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
  setInterval(function () { if (PASSIVE || !AUTO || !cities().length || saving) return; var h = curHash(); if (h === savedHash) return; if (h !== lastSeen) { lastSeen = h; lastChange = Date.now(); return; } if (Date.now() - lastChange >= 20000) saveToAccount(); }, 5000);
  function summary() {
    var c = cities(); if (!c.length) return 'No trip yet.' + (ACC ? ' Signed in as ' + ACC + '.' : '');
    var st = S.settings || {}, n = c.reduce(function (s, x) { return s + (+x.nights || 0); }, 0);
    return c.map(function (x) { return x.name + ' (' + x.nights + ' nights)'; }).join(' → ') + '; ' + n + ' nights from ' + (st.startDate || '?') + '; ' + (st.guests || 2) + ' travellers; pace ' + (st.pace || 'balanced') + (+st.budget ? '; budget ' + st.budget + ' ' + myCurrency() : '') + (S.purpose ? '; business trip' : '') + '; hotels: ' + c.map(function (x) { var b = baseOf(x.id); return x.name + ' ' + (b && !b.temp ? b.name : 'not chosen'); }).join(', ') + '; places: ' +
      S.places.filter(function (p) { return p.type !== 'base' && !p.skip; }).slice(0, 40).map(function (p) { return p.name; }).join(', ') + '; screen: ' + S.step + '.' + (ACC ? (AUTO ? ' Saved to the Amova account; changes save on their own.' : ' Not saved to the Amova account yet.') : '');
  }
  function tellClaude() { if (PASSIVE) return; var t = summary() + (LV.ref ? ' Amova window id: ' + LV.ref + '.' : ''); if (t === lastSent) return; lastSent = t; req('ui/update-model-context', { content: [{ type: 'text', annotations: { audience: ['assistant'] }, text: 'The Amova trip open in the view (the user may have changed it by hand): ' + t }] }).catch(function () {}); }
  setInterval(tellClaude, 4000);
  function redraw() { try { if (S.step === 'plan') renderPlan(false); else refresh(false); renderFoot(); } catch (e) {} saveNow(); }

  async function call(name, a) {
    a = a || {};
    if (name === 'amova_save_to_account') return txt(await saveToAccount());
    if (name === 'amova_get_trip') return txt(JSON.stringify({ summary: summary(), trip: tripContext(), from_hotel: fromHotel() }).slice(0, 60000));
    if (name === 'amova_present') return present(a);
    if (name === 'amova_answer') return answer(a);
    if (name === 'amova_show') { if (a.screen === 'flights' || a.screen === 'costs') { if (!cities().length) return txt('There is no trip yet. Set one up first.'); go('plan'); setTimeout(function () { try { a.screen === 'flights' ? openBook() : openCosts(); } catch (e) {} }, 400); return txt('Showing ' + (a.screen === 'flights' ? 'flights and other things to book' : 'trip costs and budget') + '. ' + summary()); }
      var sc = { where: 'where', explore: 'explore', stay: 'stay', plan: 'plan', go: 'go' }[a.screen]; if (!sc) return txt('Use one of: where, explore, stay, plan, go, flights, costs.'); if (sc !== 'where' && !cities().length) return txt('There is no trip yet. Set one up first.'); go(sc); return txt('Showing ' + sc + '. ' + summary()); }
    if (name === 'amova_change_trip') return change(a);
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
  function openTrip(sc) { var link = sc && sc.open_in_amova, m = link && link.match(/trip=([^&]+)/), scr = sc && SCREENS[sc.amova_screen] ? sc.amova_screen : null; if (!m && scr) { try { go(scr); refit(); } catch (e) {} } if (m) Promise.resolve(window.openSharedCode(m[1])).then(function () { refit(); if (scr) setTimeout(function () { try { go(scr); refit(); } catch (e) {} }, 400); aim(); var b = document.getElementById('roCopy'); if (b) b.click(); var x = document.getElementById('roX'); if (x) x.click(); tellClaude(); }); }
  // ---- the map goes to the trip at once, not after the days are built (it starts on another city)
  function aim() { try { var c = cities()[0]; if (c && map) map.jumpTo({ center: [c.lng, c.lat], zoom: 11 }); } catch (e) {} }

  // ---- what the person sees after each request: their words, what was done or the answer, and Undo ----
  var cardT = null;
  function css() { if (document.getElementById('embedSayCss')) return; var st = document.createElement('style'); st.id = 'embedSayCss';
    st.textContent = '#embedSay{position:fixed;z-index:99990;right:12px;top:54px;width:min(360px,calc(100vw - 24px));max-height:min(62vh,520px);overflow:auto;border-radius:20px;padding:14px 16px;background:#fffdf8;color:#0f2a2c;box-shadow:0 12px 40px rgba(10,40,40,.22);font:500 14.5px/1.45 inherit;font-family:inherit}'
      + 'html.emb-side #embedSay{max-width:calc(100vw - min(330px,43vw) - 28px)}html.emb-narrow #embedSay{left:12px;right:12px;top:50px;width:auto;max-height:44vh}'
      + 'html[data-theme="dark"] #embedSay{background:#16302f;color:#eaf5f3}#embedSay .q{display:block;font-size:13px;opacity:.66;margin:0 26px 6px 0;overflow-wrap:anywhere}#embedSay p{margin:0 0 6px;overflow-wrap:anywhere}#embedSay p:last-child{margin:0}'
      + '#embedSay ul{list-style:none;margin:0;padding:0}#embedSay li{margin:0 0 5px}#embedSay li.no{color:#a3472f}html[data-theme="dark"] #embedSay li.no{color:#ffb59d}'
      + '#embedSay .x{position:absolute;right:6px;top:6px;width:36px;height:36px;border:0;border-radius:50%;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.7}'
      + '#embedSay .esrow{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#embedSay .eschip{max-width:100%;overflow-wrap:anywhere;text-align:start;border:0;border-radius:999px;padding:9px 14px;min-height:38px;font:600 13.5px inherit;font-family:inherit;background:rgba(11,125,112,.12);color:inherit;cursor:pointer}'
      + '#embedSay .dots i{display:inline-block;width:6px;height:6px;margin-right:4px;border-radius:50%;background:currentColor;opacity:.3;animation:embDot 1.1s infinite}#embedSay .dots i:nth-child(2){animation-delay:.18s}#embedSay .dots i:nth-child(3){animation-delay:.36s}@keyframes embDot{40%{opacity:1}}@media (prefers-reduced-motion:reduce){#embedSay .dots i{animation:none}}';
    document.head.appendChild(st); }
  function sayCard(o) {   // o: request, busy, body, done[], failed[], html, options[], undo, keep
    css(); clearTimeout(cardT); var d = document.getElementById('embedSay'); if (!d) { d = document.createElement('div'); d.id = 'embedSay'; d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite'); d.hidden = true; document.body.appendChild(d); }
    var h = '<button type="button" class="x" aria-label="Close">×</button>' + (o.request ? '<span class="q">“' + esc(String(o.request).slice(0, 220)) + '”</span>' : '');
    if (o.busy) h += '<p><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span> ' + esc(o.busy) + '</p>';
    if (o.body) h += String(o.body).split(/\n+/).filter(Boolean).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
    if ((o.done || []).length || (o.failed || []).length) h += '<ul>' + (o.done || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + (o.failed || []).map(function (t) { return '<li class="no">' + esc(t) + '</li>'; }).join('') + '</ul>';
    if (o.html) h += o.html;
    if (o.undo || (o.options || []).length) h += '<div class="esrow">' + (o.options || []).map(function (t) { return '<button type="button" class="eschip" data-opt="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + (o.undo ? '<button type="button" class="eschip" data-emundo="' + (o.undo === 'sure' ? 'sure' : '') + '">' + (o.undo === 'sure' ? 'Undo anyway' : 'Undo') + '</button>' : '') + '</div>';
    d.innerHTML = h; d.hidden = false; d.scrollTop = 0;
    d.onclick = function (e) { var b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('x')) { d.hidden = true; return; }
      if (b.dataset.opt) { d.hidden = true; req('ui/message', { role: 'user', content: [{ type: 'text', text: b.dataset.opt }] }).catch(function () {}); return; }   // the choice goes back to the assistant, as the person's own message
      if ('emundo' in b.dataset) { if (b.dataset.emundo !== 'sure' && laterEdits()) { sayCard({ body: 'You changed the trip after this. Undo takes those changes back too.', undo: 'sure', keep: 1 }); return; }
        sayCard({ body: undoLast() ? 'Undone. The trip is as it was before.' : 'There is nothing to undo.' }); push(); } };
    var later = function (ms) { cardT = setTimeout(function () { if (d.matches(':hover') || d.contains(document.activeElement)) return later(4000); d.hidden = true; }, ms); }; if (!o.keep && !o.busy) later(14000);
  }

  // a request typed in the window goes to the person's own assistant, as their message; what it does shows here through Amova's tools
  window.AMOVA_ASKCHAT = function (t) { sayCard({ request: t, body: 'Asked in your chat. It shows here in a moment.' });
    req('ui/message', { role: 'user', content: [{ type: 'text', text: t }] }).then(function (r) { if (r && r.isError) throw 0; }).catch(function () { sayCard({ request: t, body: 'Please type this in the chat, and it happens here.', keep: 1 }); }); };
  function hideCard() { var d = document.getElementById('embedSay'); if (d) d.hidden = true; }

  // ---- changes ----
  function plain(x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function placeByName(n, sure) {   // "Petrin" finds Petřín, "the castle" finds Prague Castle when it is the only one; sure: for removing and moving, not when several fit
    var w = plain(n).replace(/^(the|la|le|el|il) /, ''); if (!w) return null; var L = S.places.filter(function (p) { return p.type !== 'base' && !(p.auto && p.skip); }), k = L.map(function (p) { return plain(p.name); });
    var i = k.indexOf(w); if (i >= 0) return L[i]; var W = w.split(' ').filter(function (x) { return x.length > 2; }), has = function (name, x) { return (' ' + name).includes(' ' + x); };
    var m = L.filter(function (p, j) { return W.length && W.every(function (x) { return has(k[j], x); }); }), live = m.filter(function (p) { return !p.skip; }); if (live.length) m = live;
    if (!m.length && !sure) m = L.filter(function (p, j) { return k[j].length > 3 && has(w, k[j]); });
    if (!m.length && sure && W.length > 1) m = L.filter(function (p, j) { var q = W.filter(function (x) { return has(k[j], x); }).length; return q && q >= W.length - 1 && k[j].split(' ').length <= W.length && has(k[j], W[0]); });   // "Petrin tower" for Petřín Lookout Tower's short name, not "Prague Castle restaurant" for Prague Castle
    return m.length === 1 || (m.length && !sure) ? m[0] : m.length ? { many: m.map(function (p) { return p.name; }) } : null; }
  function planOk() { return !!(S.plans && S.planHash === planHash() && PL().days.length === tripDates().length); }
  async function built(ms) { var t = Date.now(); while (Date.now() - t < ms) { if (planOk()) return true; if (S.step !== 'plan') { await ensurePlan(); return planOk(); } await amovaSleep(200); } return planOk(); }
  var AGE = function (n) { return n < 1 ? 'baby' : n < 4 ? 'toddler' : n < 6 ? 'preschool' : n < 10 ? 'kid' : n < 13 ? 'tween' : 'teen'; };
  function setTravellers(a) {   // the people on the trip, so pace, breaks, meals and sights follow them
    var me = famEnsureMe(), kids = Array.isArray(a.children_ages) ? a.children_ages.filter(function (n) { return n >= 0 && n < 18; }) : null, pets = Array.isArray(a.pets) ? a.pets : null, ad = +a.adults || +a.count || 0, st = S.settings, M = FAM.members;
    if (!kids && !pets && !(M.length > 1)) { if (!(ad >= 1)) return null; st.guests = Math.min(20, Math.round(ad)); return '👥 ' + st.guests + (st.guests === 1 ? ' traveler' : ' travelers'); }
    var was = M.filter(function (m) { return m !== me; }), isKid = function (m) { return KIDA.includes(m.age); }, mk = function (role, age, x) { return Object.assign({ id: 'f' + uid(), role: role, age: age, int: [], walk: '', needs: famNeeds0(age) }, x || {}); };
    var A = ad ? Array.from({ length: Math.min(12, ad) - 1 }, function (_, i) { return was.filter(function (m) { return !isKid(m) && !isPet(m); })[i] || mk('adult', 'adult'); }) : (was.some(function (m) { return !isKid(m) && !isPet(m); }) ? was.filter(function (m) { return !isKid(m) && !isPet(m); }) : Array.from({ length: Math.max(0, (+st.guests || 2) - 1) }, function () { return mk('adult', 'adult'); }));
    var K = kids ? kids.slice(0, 8).map(function (n) { return mk('child', AGE(n), { needs: famNeeds0(AGE(n)) }); }) : was.filter(isKid), P = pets ? pets.slice(0, 4).map(function (t) { return mk('pet', t === 'cat' ? 'cat' : t === 'dog' ? 'dog' : 'otherpet', { needs: [], comes: 'day' }); }) : was.filter(isPet);
    FAM.members = [me].concat(A, K, P); delete st.who; famSave(); S.planHash = null;
    var n = 1 + A.length, o = [n + (n === 1 ? ' adult' : ' adults')]; if (K.length) o.push(K.length + (K.length === 1 ? ' child' : ' children') + (kids ? ' (' + kids.join(', ') + ')' : '')); if (P.length) o.push(P.map(function (p) { return famAge(p.age)[1].toLowerCase(); }).join(', ')); return '👥 ' + o.join(', '); }
  var FOODW = { local: /local|traditional/, seafood: /sea ?food|fish/, italian: /italian|pizza|pasta/, asian: /asian|japanese|chinese|thai|sushi|korean|vietnam/, veg: /vegetarian|veggie/, vegan: /vegan/, halal: /halal/, street: /street/, fine: /fine|michelin|gourmet/, sweet: /sweet|dessert|pastr|gelato|cake/ };
  // an amount said in a currency (10000 CAD) before anyone chose one in Amova: the window counts in it too, instead of turning it into a guessed currency
  function ownCur(text) { var c = (String(text || '').toUpperCase().match(/\b[A-Z]{3}\b/g) || []).filter(function (x) { return FX[x]; })[0], had = S.settings.currency && !S.settings.curSaid; try { had = had || localStorage.getItem('amova.currency'); } catch (e) {} if (c && !had) { var was = myCurrency(); S.settings.currency = c; S.settings.curSaid = 1; if (+S.settings.budget && was !== c) S.settings.budget = Math.round(fxTo(+S.settings.budget, was, c)); } }
  function toMine(n, text) { var cc = (String(text || '').toUpperCase().match(/\b[A-Z]{3}\b/g) || []).filter(function (c) { return FX[c]; })[0] || (/€/.test(text) ? 'EUR' : /£/.test(text) ? 'GBP' : ''); return cc && cc !== myCurrency() ? fxTo(n, cc, myCurrency()) : n; }
  function setPref(a) { var st = S.settings, k = a.key, v = String(a.value == null ? '' : a.value).trim(), l = v.toLowerCase();
    if (k === 'budget' || k === 'hotel_max_per_night') ownCur(v);
    if (k === 'currency') { var c = v.toUpperCase(); if (!FX[c]) return { no: 'Amova doesn\'t have the currency ' + v }; try { localStorage.setItem('amova.currency', c); } catch (e) {} if (+st.budget) st.budget = Math.round(fxTo(+st.budget, a.from, c)); st.currency = c; return { ok: '💱 Prices in ' + c }; }
    if (k === 'transport') { var md = l === 'drive' ? ['walk', 'drive'] : l === 'transit' ? ['walk', 'metro', 'bus'] : l === 'walk' ? ['walk'] : null; if (!md) return { no: 'Getting around can be walk, transit or drive' }; st.modes = md; st.mode = l === 'drive' ? 'car' : 'foot'; S.matrix = null; return { ok: '🧭 Getting around: ' + (l === 'drive' ? 'by car' : l === 'transit' ? 'walking and public transport' : 'on foot'), re: 1 }; }
    if (k === 'food') { var fd = Object.keys(FOODW).filter(function (f) { return FOODW[f].test(l); }); if (!fd.length) return { no: 'No food choice in Amova matches “' + v + '”' }; famEnsureMe().foods = fd; st.foods = fd; try { famSave(); } catch (e) {} for (var sk in spotCache) delete spotCache[sk]; return { ok: '🍽️ Food: ' + v }; }
    if (k === 'hotel_stars') { PREF.hotel.stars = Math.max(0, Math.min(5, Math.round(+v || 0))); savePref(); return { ok: '🏨 Hotels with ' + PREF.hotel.stars + ' stars or more', stay: 1 }; }
    if (k === 'hotel_max_per_night') { var hm = parseFloat(v.replace(/[^\d.]/g, '')); if (!(hm > 0)) return { no: 'How much a night at most?' }; PREF.hotel.max = String(Math.round(toMine(hm, v))); savePref(); return { ok: '🏨 Hotels up to ' + money(+PREF.hotel.max, myCurrency()) + ' a night', stay: 1 }; }
    if (k === 'budget' && !/\d/.test(v) && !/^(none|no|0|)$/.test(l)) return { no: 'What is the budget, as a number?' };
    if (k === 'step_free') { var mm = famEnsureMe(), yes = !/^(no|false|off)$/.test(l); mm.needs = (mm.needs || []).filter(function (q) { return q !== 'stepfree'; }).concat(yes ? ['stepfree'] : []); mm.walk = yes ? 'easy' : mm.walk; famSave(); try { famLimits(); } catch (e) {} return { ok: yes ? '♿ Step-free access and shorter walks' : 'Step-free access off', re: 1 }; }
    var D = { crowds: ['crowds', { avoid: 'Avoid crowds', fine: 'Crowds are fine' }], mornings: ['chrono', { early: 'Early start', either: 'Any morning', late: 'Late start' }], evenings: ['nightlife', { quiet: 'Quiet evenings', either: 'Any evening', out: 'Evenings out' }] }[k];
    if (D) { if (!D[1][l]) return { no: 'Not a choice for ' + k + ': ' + v }; st[D[0]] = l; var me = famEnsureMe(); me[D[0]] = l; try { famLimits(); } catch (e) {} return { ok: '⚙️ ' + D[1][l], re: 1 }; }
    return null; }
  function laterEdits() { var u = askUndos[askUndos.length - 1]; return !!(u && u.trip === (S.tripId || '') && u.after !== undoMark()); }
  function undoLast() { var u = askUndos[askUndos.length - 1]; if (u && u.old) { askUndos.pop(); try { adoptRemote(u.old, Date.now()); aim(); refit(); } catch (e) {} return true; } if (!u || u.trip !== (S.tripId || '')) return false; if (u.x) { try { FAM.members = JSON.parse(u.x.fam); famSave(); } catch (e) {} try { localStorage.setItem('amova.currency', u.x.cur); } catch (e) {} S.purpose = u.x.pur; PREF.hotel = JSON.parse(u.x.hotel); savePref(); } u.sure = true; var b = document.createElement('button'); b.hidden = true; b.dataset.askundo = u.id; document.body.appendChild(b); b.click(); b.remove(); return true; }
  var LAB = { pace: function (v) { return { relaxed: 'A relaxed pace', balanced: 'A balanced pace', packed: 'Full days' }[v] || 'Pace: ' + v; }, stamina: function (v) { return { easy: 'Easy on the legs', moderate: 'A moderate amount of walking', strong: 'Lots of walking is fine' }[v] || 'Walking: ' + v; }, dayStarts: function (v) { return 'Days start at ' + v; }, dayEnds: function (v) { return 'Days end around ' + v; } };
  var STRUCT = { new_trip: -1, undo: -2, add_city: 1, remove_city: 1, move_city: 1, replace_city: 1, swap_cities: 1, set_nights: 1, set_start: 1, set_travellers: 1, set_preference: 1, set_purpose: 1, save: 9 };
  function miss(a) {   // why nothing happened, in words the person can use
    var d = +a.day, n = tripDates().length;
    if (/_place$|set_meal/.test(a.type) && a.day != null && (d < 1 || d > n)) return 'This trip has ' + n + ' days, so there is no day ' + a.day;
    if (/^(remove|move)_place$/.test(a.type)) return (a.name || 'That place') + ' isn\'t on this trip';
    if (a.type === 'set_nights' || a.type === 'move_city') return (a.city || 'That city') + ' isn\'t on this trip';
    if (a.type === 'set_start') return 'The start date has to be a day from today on';
    return 'Couldn\'t do this one: ' + (a.name || a.city || a.key || a.type).toString().replace(/_/g, ' '); }
  function hhmm(t) { t = String(t || '').trim().toLowerCase(); if (WHEN[t]) return WHEN[t]; var m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(t); if (!m) return ''; var h = +m[1] % (m[3] ? 12 : 24) + (m[3] === 'pm' ? 12 : 0); return (h < 10 ? '0' : '') + h + ':' + (m[2] || '00'); }
  var WHEN = { morning: '09:30', noon: '12:00', afternoon: '14:00', evening: '18:00' };
  // a stop with a set time (meetings at 9, a show at 21:00) outside the hours a day runs would be left out of the plan: the day runs longer, and the window says so
  function fitDay() { var st = S.settings, ds = Core.toMin(st.dayStart), de = Core.toMin(st.dayEnd), lo = ds, hi = de, who = []; if (ds == null || de == null) return '';
    S.places.forEach(function (p) { var f = p.type !== 'base' && !p.skip && Core.toMin(p.fixed); if (typeof f !== 'number') return; var b = baseOf(p.city), go = b && Core.hav(b, p) < 60 ? 0 : 45, a1 = Math.max(0, f - go), a2 = Math.min(23 * 60 + 45, f + (+p.duration || 60) + go); if (a1 < ds || a2 > de) who.push(p.name); lo = Math.min(lo, a1); hi = Math.max(hi, a2); });
    if (!who.length) return ''; st.dayStart = Core.fmt(lo); st.dayEnd = Core.fmt(hi); return '⏰ Days now run ' + st.dayStart + ' to ' + st.dayEnd + ', so ' + who.slice(0, 2).join(' and ') + (who.length > 2 ? ' and others fit' : who.length > 1 ? ' fit' : ' fits'); }
  async function change(a) {
    var missing = function (list) { (Array.isArray(list) ? list : []).slice(0, 8).forEach(function (n) { if (!placeByName(n)) failed.push('Couldn\'t find ' + n + ' on the map'); }); };
    var acts = (Array.isArray(a.actions) ? a.actions : []).filter(function (x) { return x && typeof x === 'object' && typeof x.type === 'string'; }).slice(0, 20), done = [], failed = [], undo = null, again = false, stay = false, undone = false, needPlan = false, day = 0, sign = false;
    if (!acts.length) { sayCard({ request: a._request, failed: ['Say what to change, for example "add Rome for two nights"'], keep: 1 }); return txt('Nothing was changed: no action was given.'); }
    if (!cities().length && acts[0].type !== 'new_trip') { if (acts[0].type === 'add_city') acts = [{ type: 'new_trip', destinations: acts.filter(function (x) { return x.type === 'add_city'; }).map(function (x) { return { city: x.name || x.city, nights: x.nights, places: x.places }; }) }].concat(acts.filter(function (x) { return x.type !== 'add_city'; })); else { sayCard({ request: a._request, failed: ['There is no trip here yet. Say where you want to go.'], keep: 1 }); return txt('Nothing was changed: there is no trip in the window yet. Use change_trip with new_trip and the cities first.'); } }
    document.querySelectorAll('.sheet.on').forEach(function (x) { x.classList.remove('on'); });
    var fresh = acts.some(function (x) { return x.type === 'new_trip'; }), cur0 = myCurrency();
    if (!fresh && acts[0].type !== 'undo') { if (!S.tripId && cities().length) try { tlKeep(); } catch (e) {} cities().forEach(function (c) { legFor(c); }); }
    var old = fresh && cities().length ? tripForCloud() : null, before = JSON.stringify(UNDO_KEYS.map(function (k) { return S[k] == null ? null : S[k]; })), trip0 = S.tripId || '', more = function () { return { fam: JSON.stringify(FAM.members), cur: myCurrency(), pur: S.purpose || '', hotel: JSON.stringify(PREF.hotel) }; }, x0 = more();
    acts = acts.map(function (x, i) { return [x, i]; }).sort(function (x, y) { var r = function (t) { return t in STRUCT ? STRUCT[t] : 2; }; return r(x[0].type) - r(y[0].type) || x[1] - y[1]; }).map(function (x) { return x[0]; });
    for (var i = 0; i < acts.length; i++) { var x = Object.assign({}, acts[i]), t = x.type, r = null;
      try {
        if (t === 'undo') { if (undoLast()) { done.push('↩️ Last change undone'); before = JSON.stringify(UNDO_KEYS.map(function (k) { return S[k] == null ? null : S[k]; })); trip0 = S.tripId || ''; x0 = more(); undone = true; } else failed.push('There is no change to undo'); continue; }
        if (t === 'save') { r = await saveToAccount(); if (r === NEED) { sign = true; failed.push('Sign in to Amova to save this trip'); } else done.push('☁️ ' + r); continue; }
        if (t === 'new_trip') { var want = (Array.isArray(x.destinations) ? x.destinations : []).filter(function (d) { return d && d.city; }).slice(0, 8), st0 = S.settings || {}; r = await call('amova_set_up_trip', { destinations: want, start_date: x.date || (st0.startDate > isoDay(new Date()) ? st0.startDate : undefined), pace: st0.pace, travellers: +st0.guests || undefined });
          if (!/^Set up/.test(r.content[0].text)) { failed.push(want.length ? 'Couldn\'t find ' + want.map(function (d) { return d.city; }).join(', ') : 'Which cities should the new trip have?'); continue; }
          done.push('🧳 New trip: ' + cities().map(function (c) { return c.name; }).join(', ')); want.forEach(function (d) { if (!cityByName(d.city)) return failed.push('Couldn\'t find ' + d.city + ' on the map'); missing(d.places); }); AUTO = false; savedHash = ''; needPlan = false; again = false;
          if (old) { undo = uid(); askUndos.push({ id: undo, trip: '', old: old, after: undoMark() }); } before = null; continue; }
        if (t === 'clear_day' || t === 'swap_days') { if (again || !planOk()) { if (again) S.planHash = null; await built(15000); again = false; } needPlan = true; var d1 = +x.day, d2 = +x.to_day, N = tripDates().length;
          if (!(d1 >= 1 && d1 <= N) || (t === 'swap_days' && !(d2 >= 1 && d2 <= N && d2 !== d1))) { failed.push(t === 'swap_days' && !d2 ? 'Which two days?' : miss({ type: 'move_place', day: d1 >= 1 && d1 <= N ? x.to_day : x.day })); continue; }
          var on = function (n) { return PL().days[n - 1].seq.map(pById).filter(function (p) { return p && p.type !== 'base'; }); }, A1 = on(d1);
          if (t === 'clear_day') { if (A1.length) await aiApply(A1.map(function (p) { return { type: 'remove_place', name: p.name }; })); S.planHash = planHash(); done.push('🌿 Day ' + d1 + ' is free'); day = d1; continue; }
          if (dayCity(d1 - 1).id !== dayCity(d2 - 1).id) { failed.push('Days ' + d1 + ' and ' + d2 + ' are in different cities'); continue; } var A2 = on(d2);
          await aiApply(A1.map(function (p) { return { type: 'move_place', name: p.name, day: d2 }; }).concat(A2.map(function (p) { return { type: 'move_place', name: p.name, day: d1 }; }))); done.push('🔁 Days ' + d1 + ' and ' + d2 + ' swapped'); day = d1; continue; }
        if (t === 'block_time') { var t1 = Core.toMin(hhmm(x.time)), t2 = Core.toMin(hhmm(x.until)), bd = +x.day; if (!(bd >= 1 && bd <= tripDates().length)) { failed.push(miss({ type: 'move_place', day: x.day || '?' })); continue; } if (t1 == null || t2 == null || t2 <= t1) { failed.push('From when to when?'); continue; }
          var bc = dayCity(bd - 1), bb = baseOf(bc.id) || bc; var bp = { id: uid(), city: bc.id, name: String(x.name || 'Busy').slice(0, 80), lat: bb.lat, lng: bb.lng, type: 'stop', duration: t2 - t1, priority: 'must', open: '', close: '', fixed: hhmm(x.time), pin: bd - 1, emoji: '💼', img: '', cat: '', auto: false }; S.places.push(bp); again = true; day = bd; done.push('💼 ' + bp.name + ', day ' + bd + ', ' + hhmm(x.time) + ' to ' + hhmm(x.until)); continue; }
        if (t === 'set_travellers') { r = setTravellers(x); r ? (done.push(r), again = true) : failed.push('How many people are travelling?'); continue; }
        if (t === 'set_purpose') { var per = /^(personal|none|no|)$/i.test(String(x.value || '').trim()); S.purpose = per ? '' : String(x.value).slice(0, 120); done.push(per ? 'A personal trip' : '💼 Business trip: ' + S.purpose); continue; }
        if (t === 'set_preference') { x.from = cur0; r = setPref(x); if (r) { r.ok ? done.push(r.ok) : failed.push(r.no); if (r.re) again = true; if (r.stay) stay = true; continue; } }
        if (t === 'swap_cities') { var c1 = cityByName(x.city), c2 = cityByName(x.name); if (!c1 || !c2 || c1 === c2) { failed.push(((!c1 ? x.city : x.name) || 'That city') + ' isn\'t on this trip'); continue; }
          var L = cities().slice(), p1 = L.indexOf(c1), p2 = L.indexOf(c2); L[p1] = c2; L[p2] = c1; S.cities = L; again = true; done.push('🔁 ' + L.map(function (c) { return c.name; }).join(' → ')); continue; }
        if (t === 'set_hotel') { var hc = x.city ? cityByName(x.city) : cur() || cities()[0]; if (!hc) { failed.push((x.city || 'That city') + ' isn\'t on this trip'); continue; }
          var known = ((S.hotelBy || {})[hc.id] || {}).list || [], w = plain(x.name), hit = known.find(function (h) { return plain(h.name) === w; }) || known.find(function (h) { return w.length > 3 && (plain(h.name).includes(w) || w.includes(plain(h.name))); });
          if (!hit) { var g = await geoNear(x.name, hc.name); if (g) hit = { name: x.name, lat: g.lat, lng: g.lng }; }
          if (!hit) { failed.push('Couldn\'t find the hotel ' + x.name + ' in ' + hc.name); continue; } S.cur = hc.id; setBase(hit); again = true; done.push('🏨 ' + hit.name + ', ' + hc.name); continue; }
        if (t === 'add_place') { var ap = S.places.find(function (p) { return p.type !== 'base' && plain(p.name) === plain(x.name); });   // already there, or taken off before: it is put on the asked day, not added twice
          if (ap && +x.day) { t = x.type = 'move_place'; x.name = ap.name; } else if (ap && !ap.skip) { done.push('📍 ' + ap.name + ' is already on the trip'); if (!x.time) continue; t = x.type = 'time'; r = ['']; } else if (ap) { ap.skip = false; delete ap.dismissed; ap.priority = 'must'; again = true; done.push('➕ ' + ap.name); continue; } }
        if (t === 'time') { var tq = placeByName(x.name), tn = hhmm(x.time); if (tq && tn) { tq.fixed = tn; again = true; done.push('🕘 ' + tq.name + ' at ' + tn); } continue; }
        if (/^(remove|move)_place$/.test(t)) { var pl = placeByName(x.name, true); if (pl && pl.many) { failed.push('Which one: ' + pl.many.slice(0, 4).join(', ') + '?'); continue; } if (!pl || (t === 'remove_place' && pl.skip)) { failed.push(miss(x)); continue; } x.name = pl.name; }
        if (!(t in STRUCT) && !needPlan) { needPlan = true; if (again || !planOk()) { if (again) S.planHash = null; await built(15000); } }
        if (x.day != null && (+x.day < 1 || +x.day > tripDates().length)) { failed.push(miss(x)); continue; }
        if (t === 'set_nights' && !cityByName(x.city) && (x.city || cities().length > 1)) { failed.push(miss(x)); continue; }
        r = await aiApply([x]); if (S.planHash === null) again = true;
        if (!r.length && t !== 'rebuild') { failed.push(miss(x)); continue; } if (t === 'rebuild') { again = true; done.push('🔄 Days planned again'); }
        if (t === 'set_preference' && LAB[x.key] && !/^⚠️/.test(r[0])) r = ['⚙️ ' + LAB[x.key](String(x.value).toLowerCase())]; if (t === 'set_start') try { r = ['📅 Starts ' + new Date(S.settings.startDate + 'T12:00').toLocaleDateString(document.documentElement.lang || 'en', { weekday: 'long', month: 'long', day: 'numeric' })]; } catch (e) {}
        // no meal at that time that day (a short day): the restaurant still goes on the day, as a stop
        if (t === 'set_meal' && /^⚠️ No /.test(r[0]) && x.name) r = await aiApply([{ type: 'add_place', name: x.name, city: x.city, day: x.day, category: x.meal === 'coffee' ? 'coffee' : 'food' }]);
        r.forEach(function (m) { /^⚠️/.test(m) ? failed.push(m.replace(/^⚠️\s*/, '')) : done.push(m); });
        if ((t === 'add_city' || t === 'replace_city') && !/^⚠️/.test(r[0] || '')) missing(x.places);
        if (x.time && /^(add|move)_place$/.test(t) && !/^⚠️/.test(r[0] || '')) { var tm = hhmm(x.time), tp = placeByName(x.name); if (!tm) failed.push('What time should ' + x.name + ' be?'); else if (tp && !tp.many) { tp.fixed = tm; again = true; done.push('🕘 ' + tp.name + ' at ' + tm); } }
        if (+x.day && !/^⚠️/.test(r[0] || '')) day = +x.day;
      } catch (e) { failed.push(miss(x)); } }
    if (again) { var fit = fitDay(); if (fit) done.push(fit); S.planHash = null; }   // one rebuild at the end, whatever the order was
    if (!fresh && done.length && trip0 === (S.tripId || '') && (before !== JSON.stringify(UNDO_KEYS.map(function (k) { return S[k] == null ? null : S[k]; })) || JSON.stringify(x0) !== JSON.stringify(more()))) { undo = uid(); askUndos.push({ id: undo, trip: trip0, before: before, after: undoMark(), sure: false, x: x0 }); if (askUndos.length > 10) askUndos.shift(); }
    save(); if (day) planDay = day - 1;
    if (stay && S.step === 'stay') { try { renderStay(); drawStay(); } catch (e) {} } else if (done.length) { if (S.step === 'plan' && !again) redraw(); else go(S.step === 'where' || S.step === 'who' ? S.step : 'plan'); refit(); }
    saveNow(); bar();
    sayCard({ request: a._request, done: done, failed: failed, undo: undo, keep: failed.length > 0 });
    return txt((done.length ? 'Done and showing in the Amova window: ' + done.join('; ') + '.' : 'Nothing was changed.') + (failed.length ? ' Not done: ' + failed.join('; ') + '. The window says this too.' : '') + (sign ? ' To save, call get_my_trip first (it asks the person to sign in to Amova), then change_trip with save again.' : '') + (again ? ' The days are being planned again with this.' : '') + '\nTrip now: ' + summary());
  }

  // ---- showing something ----
  function fromHotel() {   // so "is it far from the hotel?" can be answered from the plan
    return cities().map(function (c) { var b = baseOf(c.id); return { city: c.name, hotel: b && !b.temp ? b.name : null, measured_from: b && !b.temp ? b.name : 'the middle of the stops (no hotel chosen yet)', stops: b ? S.places.filter(function (p) { return p.city === c.id && p.type !== 'base' && !p.skip; }).slice(0, 40).map(function (p) { var m = Core.hav(b, p); return p.name + ': ' + (m / 1000).toFixed(1) + ' km, about ' + Math.max(1, Math.round(m * 1.3 / 80)) + ' min walk'; }) : [] }; }); }
  function pointAt(p) { try { var di = S.plans ? PL().days.findIndex(function (d) { return d.seq.includes(p.id); }) : -1; if (di >= 0) { planDay = di; if (S.step === 'plan') renderPlan(false); else go('plan'); } setTimeout(function () { try { map.flyTo({ center: [p.lng, p.lat], zoom: 15, padding: pad(), duration: 700 }); } catch (e) {} }, 900); return di; } catch (e) { return -1; } }
  async function present(a) {
    var w = a.show, c = a.city ? cityByName(a.city) : null; if (!cities().length) return txt('There is no trip in the window yet.');
    if (a.city && !c && w !== 'cars') { sayCard({ request: a._request, failed: [a.city + ' isn\'t on this trip'], keep: 1 }); return txt(a.city + ' is not on the open trip (' + cities().map(function (x) { return x.name; }).join(', ') + '). Nothing was shown.'); }
    hideCard(); document.querySelectorAll('.sheet.on').forEach(function (x) { x.classList.remove('on'); }); if (c) S.cur = c.id; var ok = function (t) { refit(); return txt('Showing ' + t + ' in the Amova window. ' + summary()); };
    if (w === 'hotels' || w === 'tours' || w === 'cars') {
      if (w === 'hotels') { if (+a.min_stars) PREF.hotel.stars = Math.min(5, Math.round(+a.min_stars)); if (+a.max_per_night) { a.max_per_night = Math.round(toMine(+a.max_per_night, a.currency)); PREF.hotel.max = String(a.max_per_night); } if (+a.min_stars || +a.max_per_night) savePref(); var np = null; if (a.near) { sayCard({ request: a._request, busy: 'Looking…' }); try { np = await geoNear(String(a.near).slice(0, 120), (cur() || cities()[0]).name); } catch (e) {} } stayNear(np && { name: String(a.near).slice(0, 80), lat: np.lat, lng: np.lng }); go('stay'); refit();
        if (a.near && !np) { sayCard({ request: a._request, failed: ['Couldn\'t find ' + a.near + ' on the map'], keep: 1 }); return txt('Couldn\'t find ' + a.near + ' on the map, so the window shows hotels in ' + cur().name + ' and says so.'); }
        if (np) { for (var hw = 0; hw < 40 && !(HB() && HB().list.length); hw++) await amovaSleep(200); var near = ((HB() || {}).list || []).slice(0, 4); if (near.length) { hideCard(); return ok('hotels near ' + a.near + ' (' + near.map(function (x) { return x.name; }).join(', ') + ')'); } }
        if (!a.near && !+a.max_per_night && !+a.min_stars) return ok('hotels in ' + cur().name); }
      if (w === 'tours' && !a.query && !a.near) a.query = (cur() || cities()[0]).name;
      sayCard({ request: a._request, busy: 'Looking…' });
      var q = w === 'hotels' ? { type: 'find_hotels', city: (cur() || {}).name, near: a.near, max_per_night: a.max_per_night, min_stars: a.min_stars } : w === 'tours' ? { type: 'find_tours', query: a.query || a.near, city: (cur() || cities()[0]).name } : { type: 'find_cars', from: a.from || a.city, to: a.to }, r = null; try { r = await aiFind(q); } catch (e) {}
      if (!r) { sayCard({ request: a._request, body: 'Amova couldn\'t find that right now. Try again in a moment.', keep: 1 }); return txt('Nothing was found right now; the window says so.'); }
      var L = (r.list || []).slice(0, 4), lk = (r.links || []).slice(0, 4).map(function (l) { return '<a class="mini" target="_blank" rel="noopener sponsored" href="' + esc(l[1]) + '">' + esc(l[0]) + ' ↗</a>'; }).join('');
      sayCard({ request: a._request, keep: 1, html: '<div class="aibook">' + L.map(function (x) { return bookCard(x); }).join('') + '<small>' + (L.length ? 'More options:' : w === 'cars' ? 'Rental cars for your dates:' : 'Compare for your dates:') + '</small><div class="ra">' + lk + '</div></div>' });
      return txt('Showing ' + (L.length ? L.length + ' ' + w + ' in the Amova window: ' + L.map(function (x) { return (x.name || x.title) + (x.night ? ' (' + Math.round(x.night) + ' ' + (x.cur || '') + ' a night)' : x.price ? ' (from ' + x.price + ' ' + (x.cur || '') + ')' : ''); }).join('; ') : 'links to ' + w + ' for the trip\'s dates in the Amova window') + '. Booking happens on the partner\'s site.'); }
    if (w === 'place') { var p = placeByName(a.name); if (!p) { sayCard({ request: a._request, failed: [(a.name || 'That place') + ' isn\'t on this trip'], keep: 1 }); return txt((a.name || 'That place') + ' is not on the open trip. Nothing was shown; the window says so.'); } var pd = pointAt(p); return ok(p.name + (pd >= 0 ? ' (day ' + (pd + 1) + ')' : '')); }
    if (w === 'day') { var n = +a.day || 1; if (n < 1 || n > tripDates().length) { sayCard({ request: a._request, failed: [miss({ type: 'move_place', day: n })], keep: 1 }); return txt(miss({ type: 'move_place', day: n }) + '. The window says so.'); } planDay = n - 1; go('plan'); return ok('day ' + n); }
    if (w === 'map') { try { document.getElementById('panel'); fit(stops().map(function (p) { return [p.lat, p.lng]; }), 14); } catch (e) {} return ok('the whole trip on the map'); }
    if (w === 'flights' || w === 'costs' || w === 'checklist') { if (S.step !== 'plan') go('plan'); await built(9000); setTimeout(function () { try { w === 'flights' ? openBook() : w === 'costs' ? openCosts() : openCheck(); } catch (e) {} }, 300); return ok(w === 'flights' ? 'flights and what else to book' : w === 'costs' ? 'the costs and budget' : 'the checklist'); }
    var sc = { plan: 'plan', cities: 'where', sights: 'explore', today: 'go', travellers: document.querySelector('.step[data-step="who"]') ? 'who' : 'where' }; sc = Object.prototype.hasOwnProperty.call(sc, w) ? sc[w] : ''; if (!sc) return txt('Unknown screen ' + w + '.'); go(sc); return ok(w === 'plan' ? 'the day plan' : w);
  }

  // ---- answering ----
  function answer(a) {
    var P = (Array.isArray(a.places) ? a.places : []).slice(0, 3).map(function (n) { return placeByName(n); }).filter(Boolean);
    sayCard({ request: a._request, body: String(a.answer || '').slice(0, 700), options: (Array.isArray(a.options) ? a.options : []).slice(0, 4).map(function (x) { return String(x).slice(0, 60); }), keep: 1 });
    if (P.length === 1) pointAt(P[0]); else if (P.length > 1) try { fit(P.map(function (p) { return [p.lat, p.lng]; }), 15); } catch (e) {}
    return txt('The answer is showing in the Amova window' + (P.length ? ', with ' + P.map(function (p) { return p.name; }).join(', ') + ' on the map' : '') + '. No need to repeat it in the chat.'); }

  // ---- the channel to Amova's server: requests come in, what happened and the trip go out ----
  var LV = { ref: '', at: 0, rev: 0, ws: null, fails: 0, opened: false, poll: null, out: [], hello: null, synced: false, ready: false, seen: {}, line: Promise.resolve(), hash: '', busy: 0 };
  function me(t) { return { t: t, w: ME, at: Math.max(LV.at, myAt), large: large(), seen: seen(), passive: PASSIVE, ready: LV.ready }; }
  function tx(o) { if (!LV.ref) return; if (LV.ws && LV.ws.readyState === 1) { try { LV.ws.send(JSON.stringify(o)); return; } catch (e) {} } LV.out.push(o); if (LV.poll) pull(); }
  var hereT = 0; function here() { if (!LV.ref) return; clearTimeout(hereT); hereT = setTimeout(function () { tx(me('here')); }, 60); }
  function ready() { if (LV.ready) return; LV.ready = true; here(); }
  function join(ref, at, cb, wait) { var said = false, once = function (h) { if (said) return; said = true; cb(h); }; LV.ref = ref; LV.at = at; LV.hello = once; if (!wait) once(null); else setTimeout(function () { once(null); }, wait); dial(); }
  function dial() { if (!LV.ref || LV.poll) return; var ws; try { ws = new WebSocket(API.replace(/^http/, 'ws') + '/window/' + LV.ref); } catch (e) { return plainMode(); }
    LV.ws = ws; ws.onopen = function () { LV.opened = true; setTimeout(function () { if (LV.ws === ws) LV.fails = 0; }, 20000); ws.send(JSON.stringify(me('join'))); LV.out.splice(0).forEach(tx); if (LV.ready) here(); };
    ws.onmessage = function (e) { try { rx(JSON.parse(e.data)); } catch (x) {} };
    ws.onclose = function () { if (LV.ws !== ws) return; LV.ws = null; LV.fails++; if (LV.fails >= (LV.opened ? 5 : 2)) return plainMode(); setTimeout(dial, Math.min(30000, 800 * Math.pow(1.7, LV.fails))); }; }
  // where a chat app doesn't allow the connection: ask every 3 seconds while the window is on screen, every 12 when nothing has happened for two minutes
  var lastBusy = Date.now(), tick = 0;
  function plainMode() { if (LV.poll) return; LV.out.unshift(me('join')); LV.poll = setInterval(function () { tick++; if (seen() && !PASSIVE && (Date.now() - lastBusy < 120000 || tick % 4 === 0)) pull(); }, 3000); pull(); }
  var pulling = false; function pull() { if (pulling) return; pulling = true; var msgs = LV.out.splice(0); if (!msgs.length) msgs = [me('here')];
    fetch(API + '/window/' + LV.ref, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ w: ME, msgs: msgs }) }).then(function (r) { if (r.status === 404) { clearInterval(LV.poll); LV.ref = ''; throw 0; } return r.json(); }).then(function (j) { pulling = false; (j.msgs || []).forEach(rx); if ((j.msgs || []).length) lastBusy = Date.now(); if (LV.out.length) pull(); }, function () { pulling = false; }); }
  function rx(m) {
    if (m.t === 'hello') { var h = LV.hello, first = !LV.synced; LV.hello = null; LV.synced = true;
      if (h) return h(m);
      if (first && LV.late) { var l = LV.late; LV.late = null; return l(m); }   // the answer came after the wait: the kept trip still wins over the first one
      if (m.trip && m.at >= LV.at && m.rev > LV.rev) take(m);   // reconnected, and another device changed the trip meanwhile
      return; }
    if (m.t === 'kept') { LV.rev = m.rev; return; }
    if (m.t === 'trip') { if (!PASSIVE && m.rev > LV.rev && m.at >= LV.at) take(m); return; }
    if (m.t === 'newer') { if (m.at > Math.max(LV.at, myAt) && !stays()) setTimeout(function () { if (!PASSIVE && m.at > Math.max(LV.at, myAt)) stepAside(); }, 2500); return; }
    if (m.t !== 'run' || PASSIVE || LV.seen[m.id]) return; LV.seen[m.id] = 1; tx({ t: 'got', id: m.id });
    LV.line = LV.line.then(function () { var a = Object.assign({}, m.args, { _request: m.request });
      if (m.name === 'amova_change_trip') sayCard({ request: m.request, busy: 'Changing your trip…' });
      return Promise.resolve(call(m.name, a)).then(function (r) { tx({ t: 'ans', id: m.id, result: r }); push(); tellClaude(); }, function (e) { sayCard({ request: m.request, failed: ['Amova couldn\'t do that just now. Please try again.'], keep: 1 }); tx({ t: 'ans', id: m.id, result: { content: [{ type: 'text', text: 'Amova could not do that: ' + (e && e.message) + '. The window says so.' }], isError: true } }); }); }); }
  function take(m) { LV.rev = m.rev; try { var d = planDay; adoptRemote(m.trip, m.updated || Date.now()); LV.hash = curHash(); planDay = Math.min(d, Math.max(0, tripDates().length - 1)); if (S.step === 'plan' && !planOk()) go('plan'); refit(); } catch (e) {} bar(); tellClaude(); }
  // a window opened larger that takes a call made under another id works under that id from now on; the old id points to it
  function moveTo(ref) { if (!ref || ref === LV.ref || !LV.ref) return; tx({ t: 'moved', to: ref }); var ws = LV.ws; LV.ws = null; setTimeout(function () { try { if (ws) ws.close(); } catch (e) {} }, 400);
    LV.ref = ref; LV.rev = 0; LV.hash = ''; LV.synced = false; LV.late = function () {}; LV.fails = 0; LV.opened = false; if (LV.poll) { var o = LV.out; LV.out = []; setTimeout(function () { LV.out.unshift(me('join')); pull(); }, 500); } else dial(); }
  function push() { if (!LV.ref || PASSIVE || !cities().length || !LV.ready || !LV.synced) return; var h = curHash(); if (h === LV.hash) return; LV.hash = h; tx({ t: 'state', trip: tripForCloud(), rev: LV.rev }); }
  setInterval(push, 4000); setInterval(function () { if (LV.ws) here(); }, 50000); document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') push(); else if (LV.ref && !LV.ws && !LV.poll) dial(); here(); });

  // ChatGPT floats its message box over a full-size window: the panel and its buttons stay above it
  function occ() { var L = hostCtx['openai/occludingRects'] || [], up = 0, all = 0, pw = innerWidth >= 600 ? Math.min(330, innerWidth * .43) + 8 : innerWidth;
    L.forEach(function (r) { if (!r || r.height >= innerHeight * .45 || r.y <= innerHeight * .4) return; var h = innerHeight - r.y + 6; all = Math.max(all, h); if (r.x < pw) up = Math.max(up, h); });
    try { map.setPadding({ top: 0, left: 0, right: 0, bottom: all }); } catch (e) {}   // the map's middle moves up too, so no pin hides behind the box
    var st = document.getElementById('embedOcc') || document.createElement('style'); st.id = 'embedOcc'; st.textContent = (all ? 'html.embed .sheet{padding-bottom:' + all + 'px!important;box-sizing:border-box}html.embed .sheet .in{max-height:calc(100vh - ' + (all + 20) + 'px)!important}' : '') + (up ? 'html.embed.emb-side #panel{bottom:' + (up + 62) + 'px!important}html.embed.emb-side .steps{bottom:' + up + 'px!important}html.embed.emb-narrow #panel{bottom:' + (up + 52) + 'px!important}html.embed.emb-narrow .steps{bottom:' + up + 'px!important}' : ''); if (!st.parentNode) document.head.appendChild(st); }

  // ---- one live window: a chat app draws a new Amova window for every tool call. The window that is already open hears about
  // the new call on a shared channel (every Amova window in a chat has the same origin) and offers to take it:
  // opened larger, it applies the change itself and the new window shrinks to one line; inline, it hands its trip to the new
  // window and steps aside. Nothing happens until the new window accepts one offer (go), so two windows never both act.
  var BC = null; try { BC = new BroadcastChannel('amova-embed-v2'); } catch (e) {}
  var ME = Math.random().toString(36).slice(2), myAt = 0, PASSIVE = false, offers = {};
  var FRESH = 120000;   // a window drawn again when a chat is reopened is not a new call
  function large() { return !!hostCtx.displayMode && hostCtx.displayMode !== 'inline'; }
  // ChatGPT leaves a window that is open large where it is and draws the next one small in the chat, so the large one keeps the trip.
  // Claude puts the next one in the large place and moves the old one back into the chat, so there the next one takes the trip over.
  function stays() { return large() && (!!window.openai || Object.keys(hostCtx).some(function (k) { return k.indexOf('openai/') === 0; })); }
  function seen() { return document.visibilityState === 'visible'; }   // another chat in another tab is not this chat
  function callAt(sc) { var c = sc && sc.amova_call; return c && +c.at ? +c.at + (+c.seq || 0) / 1e6 : 0; }
  function norm(s) { return String(s || '').split(',')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
  function cityIdx(name) { var n = norm(name); return cities().findIndex(function (c) { return norm(c.name) === n; }); }
  // can this call change the trip open here, keeping hotels and picks? (same cities in the same order, nothing that rebuilds it)
  function inPlace(sc) {
    var c = sc && sc.amova_call, a = (c && c.args) || {}; if (!c || !cities().length) return false;
    if (c.tool === 'open_amova') return false;
    if (c.tool === 'plan_trip') { var d = a.destinations || [];
      if (d.length !== cities().length || d.some(function (x, i) { return cityIdx(x.city) !== i || (x.places && x.places.length); })) return false;
      return !(a.travel_mode || (a.interests && a.interests.length) || a.hotel_max_per_night || a.hotel_min_stars); }
    var place = a.city || a.pickup; return !place || cityIdx(place) >= 0;
  }
  var SHOWS = { plan: 'plan', flights: 'plan', costs: 'plan', stays: 'stay', sights: 'explore', travellers: 'who' };
  function extras(sc) {   // what a call asks beyond the trip itself: a total budget and the screen to show
    var c = sc && sc.amova_call, a = (c && c.args) || {}, st = S.settings || (S.settings = {});
    if (+a.total_budget > 0) { var v = +a.total_budget; try { ownCur(a.currency); if (a.currency && String(a.currency).toUpperCase() !== myCurrency()) v = fxTo(v, String(a.currency).toUpperCase(), myCurrency()); } catch (e) {}
      st.budget = Math.round(v); try { save(); renderBud(); } catch (e) {} }
    var show = a.show, scr = SHOWS[show] || (sc && sc.amova_screen);
    if (scr && (SCREENS[scr] || scr === 'who')) { try { go(scr); refit(); } catch (e) {} }
    if (show === 'flights') setTimeout(function () { try { openBook(); } catch (e) {} }, 500);
    if (show === 'costs') setTimeout(function () { try { openCosts(); } catch (e) {} }, 500);
  }
  async function applyCall(sc) {   // a follow-up for the trip that is open here
    if (sc && sc.saved_trip) { try { adoptRemote(sc.saved_trip, sc.saved_updated || Date.now()); go('plan'); refit(); AUTO = true; savedHash = curHash(); } catch (e) {} bar(); tellClaude(); return; }
    if (!inPlace(sc)) { AUTO = false; savedHash = ''; bar(); openTrip(sc); setTimeout(function () { extras(sc); tellClaude(); }, 1500); return; }   // another trip: it isn't the account's saved one
    var c = sc.amova_call, a = c.args || {}, st = S.settings || {}, acts = [];
    if (c.tool === 'plan_trip') (a.destinations || []).forEach(function (x, i) { if (+x.nights > 0 && +cities()[i].nights !== +x.nights) acts.push({ type: 'set_nights', city: cities()[i].name, nights: +x.nights }); });
    if (a.pace && st.pace !== a.pace) acts.push({ type: 'set_preference', key: 'pace', value: a.pace });
    if (a.start_date && st.startDate !== a.start_date) acts.push({ type: 'set_start', date: a.start_date });
    if (+a.adults > 0 && +st.guests !== +a.adults) acts.push({ type: 'set_travellers', count: +a.adults });
    if (acts.length) { try { await aiApply(acts); } catch (e) {} }
    extras(sc); redraw(); tellClaude();
  }
  function quiet() { PASSIVE = true; here(); try { viewOnly = true; } catch (e) {} }   // a window that stepped aside never writes the shared trip again
  function cover(text, full) { var d = document.getElementById('embedNote') || document.createElement('div'); d.id = 'embedNote';
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    d.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:' + (full ? 'flex-start' : 'center') + ';gap:8px;padding:0 16px;text-align:center;font:600 14px system-ui,sans-serif;'
      + (full ? 'background:' + (dark ? '#12201f;color:#e6f2f0' : '#f4f7f6;color:#0f2a2c') : 'background:' + (dark ? 'rgba(10,20,20,.72);color:#fff' : 'rgba(244,247,246,.78);color:#0f2a2c'));
    d.textContent = text; if (!d.parentNode) document.body.appendChild(d); }
  function shrink() { quiet(); cover('✓ Updated in your open Amova window', true); note('ui/notifications/size-changed', { height: 52 }); }
  function stepAside() { if (PASSIVE) return; quiet(); cover('This trip continues in the newer Amova window.', true); layout(); }
  function handoff(sc, open) {
    myAt = callAt(sc);
    if (!BC || !myAt || Date.now() - myAt > FRESH || !seen()) return open();   // an old or unstamped result opens as before
    var settled = false;
    function on(e) { var m = e.data || {}; if (m.to !== ME || settled || (m.t !== 'take' && m.t !== 'state')) return;
      settled = true; BC.removeEventListener('message', on); BC.postMessage({ t: 'go', to: m.from, at: myAt });
      if (m.t === 'take') return shrink();
      try { adoptRemote(m.trip, m.updated || Date.now()); if (m.auto) AUTO = true; } catch (x) {}
      applyCall(sc).then(function () { refit(); bar(); ready(); }); }
    BC.addEventListener('message', on);
    BC.postMessage({ t: 'new', from: ME, at: myAt, sc: sc });
    setTimeout(function () { if (settled) return; settled = true; BC.removeEventListener('message', on); open(); }, 900);
  }
  // Claude sends an app tool call to one window only, often the one in the chat while the person looks at the one opened larger.
  // A window in the chat passes the call to a live window opened larger, if there is one, so the change shows where they look.
  function tripKey() { return cities().map(function (c) { return norm(c.name); }).join('|'); }
  function viaFront(name, args) {
    if (!BC || large() || !seen()) return Promise.resolve(null);
    return new Promise(function (res) { var id = ME + Math.random().toString(36).slice(2), chosen = null, done = false;
      function finish(r) { if (done) return; done = true; BC.removeEventListener('message', on); res(r); }
      function on(e) { var m = e.data || {}; if (m.to !== ME || m.id !== id) return;
        if (m.t === 'busy' && !chosen && !done) { chosen = m.from; BC.postMessage({ t: 'run', id: id, to: m.from }); }   // only the first window that offers runs it
        if (m.t === 'ans' && m.from === chosen) { if (m.trip) { try { adoptRemote(m.trip, m.updated || Date.now()); refit(); } catch (x) {} } finish(m.result); } }   // this window shows the same trip afterwards
      BC.addEventListener('message', on);
      BC.postMessage({ t: 'ask', from: ME, id: id, name: name, args: args || {}, passive: PASSIVE, key: tripKey() });
      setTimeout(function () { if (!chosen) finish(null); }, 900);
      setTimeout(function () { finish({ content: [{ type: 'text', text: 'The open Amova window did not answer in time; the change may still have happened there.' }], isError: true }); }, 40000); });
  }
  var asks = {};
  if (BC) BC.addEventListener('message', function (e) { var m = e.data || {};
    if (m.t === 'ask') { if (m.from === ME || PASSIVE || !seen() || !(large() || m.passive)) return;
      if (m.key && cities().length && m.key !== tripKey()) return;   // another trip: not this window's change
      asks[m.id] = m; BC.postMessage({ t: 'busy', to: m.from, from: ME, id: m.id }); return; }
    if (m.t === 'run' && m.to === ME) { var a = asks[m.id]; delete asks[m.id]; if (!a || PASSIVE) return;
      call(a.name, a.args).then(function (r) { tellClaude(); BC.postMessage({ t: 'ans', to: a.from, from: ME, id: a.id, result: r, trip: cities().length ? tripForCloud() : null, updated: Date.now() }); },
        function (err) { BC.postMessage({ t: 'ans', to: a.from, from: ME, id: a.id, result: { content: [{ type: 'text', text: 'Amova could not do that: ' + err.message }], isError: true } }); }); }
  });
  if (BC) BC.addEventListener('message', function (e) { var m = e.data || {};
    if (m.t === 'go' && m.to === ME && offers[m.at]) { var o = offers[m.at]; delete offers[m.at]; if (PASSIVE) return;
      myAt = Math.max(myAt, m.at); here();
      var nref = o.sc && o.sc.amova_window; if (o.kind === 'take') { moveTo(nref); applyCall(o.sc); try { toast('Updated from your message'); } catch (x) {} } else { if (nref && nref !== LV.ref) tx({ t: 'moved', to: nref }); stepAside(); } return; }
    if (m.t !== 'new' || m.from === ME || PASSIVE || !myAt || !(m.at > myAt) || !cities().length || !seen()) return;
    if (Date.now() - m.at > FRESH) return;
    if (stays()) { offers[m.at] = { kind: 'take', sc: m.sc }; BC.postMessage({ t: 'take', to: m.from, from: ME }); return; }
    if (inPlace(m.sc)) { if (Object.keys(offers).some(function (k) { return offers[k].kind === 'state'; })) return; offers[m.at] = { kind: 'state', sc: m.sc }; setTimeout(function () { delete offers[m.at]; }, 3000); BC.postMessage({ t: 'state', to: m.from, from: ME, trip: tripForCloud(), updated: Date.now(), auto: AUTO }); return; }
    if (m.sc && m.sc.amova_window && m.sc.amova_window !== LV.ref) tx({ t: 'moved', to: m.sc.amova_window }); myAt = m.at; setTimeout(stepAside, 1000);   // a different trip: the new window opens it, this one steps aside
  });

  window.addEventListener('message', function (e) {
    var m = e.data; if (!m || m.jsonrpc !== '2.0') return;
    if (m.id != null && !m.method && pend[m.id]) { var p = pend[m.id]; delete pend[m.id]; m.error ? p.rej(new Error(m.error.message || 'error')) : p.res(m.result); return; }
    if (m.method === 'ui/notifications/tool-result') { var r = m.params || {}, am = r._meta && r._meta.amova, rsc = r.structuredContent || (r.result && r.result.structuredContent) || {};
      if (am && am.account) ACC = am.account.name || 'your';
      var ref = rsc.amova_window, at = callAt(rsc), fresh = Date.now() - at < FRESH;
      var first = function () {
        if (am && am.trip) { var ssc = { amova_call: { at: at || Date.now(), seq: 0, tool: 'open_amova', args: { saved: true } }, saved_trip: am.trip, saved_updated: am.updated };
          handoff(ssc, function () { try { adoptRemote(am.trip, am.updated || Date.now()); aim(); go('plan'); refit(); AUTO = fresh || !at; savedHash = curHash(); } catch (e) {} bar(); ready(); }); return; }
        handoff(rsc, function () { openTrip(rsc); if (Date.now() - callAt(rsc) < FRESH) setTimeout(function () { extras(rsc); }, 1500); bar(); setTimeout(ready, 1200); }); };
      if (!ref) { first(); return; }
      // a chat opened again later, or a window opened again: the trip as it was left, not as it was first asked for
      var restore = function (h) { myAt = at; LV.rev = h.rev; LV.at = Math.max(at, h.at); try { adoptRemote(h.trip, h.updated); LV.hash = curHash(); aim(); go('plan'); refit(); } catch (e) {} bar(); ready(); }, c = rsc.amova_call || {}, finds = /^find_/.test(c.tool || '');
      var place = finds && c.args && (c.args.city || c.args.pickup), has = function (h) { return h.trip && (!place || (h.trip.cities || []).some(function (x) { return norm(x.name) === norm(place); })); };
      LV.late = function (h) { if (h.moved && !stays()) { myAt = at; stepAside(); return; } if (h.trip && h.at >= at) restore(h); };
      join(ref, at, function (h) { if (h && (h.latest > at + 1 || h.moved) && !stays()) { myAt = at; stepAside(); return; }
        if (h && h.trip && (rsc.amova_restore || h.at >= at)) return restore(h);
        if (h && fresh && finds && has(h)) { handoff(rsc, function () { restore(h); applyCall(rsc); }); return; }   // looking for hotels or tours for the trip of this chat, whose window isn't there: the trip comes back first
        if (rsc.amova_restore && fresh && c.args && c.args.window) sayCard({ body: 'That trip is no longer kept here. Say where you want to go and Amova plans it again.' });
        first(); }, fresh && !rsc.amova_restore ? 1200 : 3000);
      return; }
    if (m.method === 'ui/notifications/host-context-changed') { hostCtx = Object.assign(hostCtx, m.params || {}); layout(); return; }
    if (m.method === 'tools/list') return reply(m.id, { tools: [] });   // the server's tools reach this window in every chat app
    if (m.method === 'tools/call' && PASSIVE) { var pn = m.params && m.params.name, pa = m.params && m.params.arguments;   // a shrunk or stepped-aside window passes the call to the live one
      viaFront(pn, pa).then(function (fr) { reply(m.id, fr || { content: [{ type: 'text', text: 'This Amova window was replaced by a newer one in the chat; use that one.' }], isError: true }); }); return; }
    if (m.method === 'tools/call') { var nm = m.params && m.params.name, ag = m.params && m.params.arguments;
      viaFront(nm, ag).then(function (fr) { return fr || call(nm, ag); }).then(function (r) { reply(m.id, r); tellClaude(); }, function (err) { reply(m.id, { content: [{ type: 'text', text: 'Amova could not do that: ' + err.message }], isError: true }); }); return; }
    if (m.method === 'ping') return reply(m.id, {});
    if (m.id != null && m.method) post({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found' } });
  });

  // full-screen button (Claude needs a click to move the view to the side panel)
  var fs = document.createElement('button'); fs.id = 'embedFs'; fs.type = 'button'; fs.textContent = '⤢ Open larger'; fs.setAttribute('aria-label', 'Open Amova in the side panel');
  fs.style.cssText = 'border:0;border-radius:999px;padding:7px 12px;font:600 13px system-ui,sans-serif;background:#0c1633;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
  fs.onclick = function () { req('ui/request-display-mode', { mode: 'fullscreen' }).then(function (r) { hostCtx.displayMode = r && r.mode; layout(); }).catch(function () {}); };
  var leaveT = 0;
  function layout() { here(); occ(); var full = hostCtx.displayMode === 'fullscreen', can = !hostCtx.availableDisplayModes || hostCtx.availableDisplayModes.indexOf('fullscreen') >= 0; fs.hidden = full || !can;
    if (full && PASSIVE && !leaveT) leaveT = setTimeout(function () { leaveT = 0; if (large() && PASSIVE) req('ui/request-display-mode', { mode: 'inline' }).catch(function () {}); }, 4000);   // never stays in the large place with nothing in it
    if (!full && PASSIVE) note('ui/notifications/size-changed', { height: 52 });   // one line, also when Claude moves it back into the chat later
    if (!full && !PASSIVE) note('ui/notifications/size-changed', { height: Math.min(760, Math.max(560, document.documentElement.scrollHeight)) }); }
  var sv = document.createElement('button'); sv.id = 'embedSave'; sv.type = 'button'; sv.hidden = true;
  sv.style.cssText = 'border:0;border-radius:999px;padding:7px 12px;font:600 13px system-ui,sans-serif;background:#0b7d70;color:#fff;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer';
  sv.onclick = function () { if (AUTO) return; saveToAccount().then(function (t) { if (t === NEED) { req('ui/message', { role: 'user', content: [{ type: 'text', text: 'Save this trip to my Amova account.' }] }).catch(function () { try { toast('Ask Claude: "Save this trip to my Amova account"'); } catch (e) {} }); } else { try { toast(t); } catch (e) {} } }); };
  function bar() { sv.hidden = !cities().length; sv.textContent = AUTO ? '✓ Saved to my Amova' : '☁ Save to my Amova'; sv.style.background = AUTO ? 'rgba(12,22,51,.85)' : '#0b7d70'; sv.style.cursor = AUTO ? 'default' : 'pointer'; }
  setInterval(bar, 2000);
  // one centred row, so the two never sit on top of each other in a narrow window
  var eb = document.createElement('div'); eb.id = 'embedBar'; eb.style.cssText = 'position:fixed;z-index:9999;top:10px;left:50%;transform:translateX(-50%);display:flex;gap:6px;white-space:nowrap';
  eb.appendChild(sv); eb.appendChild(fs); document.body.appendChild(eb);
  req('ui/initialize', { appInfo: { name: 'Amova Travel', version: '4.0.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2025-11-21' })
    .then(function (r) { hostCtx = (r && r.hostContext) || {}; note('ui/notifications/initialized', {}); layout(); }).catch(function () { note('ui/notifications/initialized', {}); });
})();
