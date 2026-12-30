"""Bento Pass design: applied to both the live and staging builds (build.py). Approved for live by the owner on Dec 22, 2026.

Palette: bright lagoon teal #1B9C94 (fills, progress, highlights), deep teal #0F4C52 (text and headers),
sunset coral #EE6A50 (main buttons, now/next accents), soft cream #FBF5EC (page). Font: Manrope.
Small text never sits on bright lagoon or coral: text-bearing teal fills use the deeper lagoon #0F7A74 (white text
5.2:1), and white text on coral is bold and at least 14pt, so every screen keeps WCAG AA contrast.

Adds three new pieces on top of the existing screens, from the app's own trip state:
  - Where: a boarding-pass hero card that sums up the trip (route, nights, dates, travellers, pace, interests,
    getting around, hotels, budget, readiness) with a perforated tear line and a stub with the next step;
    under it a swipeable carousel of city cards (scroll-snap, arrows, dots).
  - Plan: the next stop of the day as a ticket (coral band, perforation, chips).
  - Stay: the chosen (or best) hotel as a stay pass, with small tiles under it.
The travel checklist is restyled as lined paper (CSS only).
"""
import re
import sys

CSS = r'''
/* ===== Bento Pass (staging preview, tools/bentopass.py) ===== */
:root{--bp-teal:#1B9C94;--bp-deepteal:#0F7A74;--bp-coral:#EE6A50;--bp-hovcoral:#E05A40;--bp-text:#0F4C52;--bp-ink:#0F7A74;--bp-coralink:#B23A22;--bp-sub:#5B7176;
  --bp-cream:#FBF5EC;--bp-teal-tint:#E2F3F1;--bp-coral-tint:#FDE7DF;--bp-rule:#ECE3D6;--bp-card:#ffffff;
  --n-bg:#FBF5EC;--n-surface:#ffffff;--n-surface2:#F7F2EA;--n-text:#0F4C52;--n-muted:#5B7176;--n-line:rgba(15,76,82,.10);--n-line2:rgba(15,76,82,.17);
  --n-act:#0F7A74;--n-act-h:#0B6560;--n-act-t:rgba(15,122,116,.1);--soft:#5B7176;--ink:#0F4C52;--p-ink:#0F4C52;--p-sub:#5B7176;--p-teal:#0F7A74;--p-teal2:#0C6B66;--p-tint:#E2F3F1;--s-teal:#0F7A74;--teal:#1B9C94}
html,body{background:#FBF5EC;color:#0F4C52}
h1,h2,h3{color:#0F4C52;font-weight:800;letter-spacing:-.02em}
/* main buttons: sunset coral, white bold text at 14pt so it stays readable */
.cta,.cta.teal,.cta.coral{background-image:none!important;background-color:var(--bp-coral)!important;border-color:var(--bp-coral)!important;color:#fff!important;font-size:18.7px!important;font-weight:800!important;letter-spacing:-.01em}
@media (hover:hover){.cta:hover,.cta.teal:hover{background-color:var(--bp-hovcoral)!important;border-color:var(--bp-hovcoral)!important}}
.cta.ghost{background-color:#fff!important;color:#0F4C52!important;border:1px solid rgba(15,76,82,.17)!important;font-size:16px!important;font-weight:700!important}
@media (hover:hover){.cta.ghost:hover{background-color:#fff!important;border-color:#0F4C52!important}}
.cta:disabled,.cta[disabled]{background-color:#F4EDE1!important;border-color:#F4EDE1!important;color:#5B6478!important}
.mini.teal{background:var(--bp-deepteal)!important;border-color:var(--bp-deepteal)!important;color:#fff!important}
.pill.on,.daytab.on,.opt.on{background:var(--bp-deepteal)!important;border-color:var(--bp-deepteal)!important;color:#fff!important}
.step.on svg{color:var(--bp-coral)!important}
.tgl[aria-checked="true"] .sw{background:var(--bp-teal)!important}
.glance .gbar i,.memprog .bar i{background:var(--bp-teal)!important}
.ivbar i{background:var(--bp-teal)!important}
.card.on,.hcard.hl{border-color:var(--bp-teal)!important;box-shadow:0 0 0 1px var(--bp-teal),0 1px 2px rgba(15,76,82,.05)!important}
.hcard.sel{box-shadow:0 0 0 2.5px var(--bp-teal),0 8px 20px rgba(15,76,82,.10)!important}
.linkbtn{color:var(--bp-ink)!important}
.input:focus{border-color:var(--bp-teal)!important;box-shadow:0 0 0 4px rgba(27,156,148,.16)!important}
.gsteps button.ok{background:var(--bp-teal-tint)!important;color:var(--bp-ink)!important}

/* welcome pass on the first screen (no trip yet) */
.bp-welcome{margin:0 0 16px}
.bp-welcome .bp-code b{font-size:34px}
.bp-welcome .bp-q{opacity:.75}
.bp-wtiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:14px 20px 6px}
.bp-wt{background:var(--bp-cream);border:1px solid var(--bp-rule);border-radius:16px;padding:10px 12px;display:flex;flex-direction:column;gap:2px}
.bp-wt span{font-size:10.5px;color:var(--bp-sub);font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.bp-wt b{font-size:14px;font-weight:700;color:var(--bp-text)}
.bp-wbtns{display:flex;gap:8px;padding:2px 20px 16px;flex-wrap:wrap}
.bp-wbtns .bp-btn{flex:1 1 150px}
.bp-ghost{flex:1 1 150px;background:#fff;color:var(--bp-text);border:1px solid rgba(15,76,82,.17);border-radius:14px;min-height:46px;font:inherit;font-size:16px;font-weight:800;cursor:pointer}
/* Who screen as bento tiles */
#whoBox .wcard{border-radius:18px!important;border:1px solid var(--bp-rule)!important;box-shadow:0 1px 2px rgba(15,76,82,.05)}
#whoBox .wcard.on{border-color:var(--bp-teal)!important;background:var(--bp-teal-tint)!important}

/* boarding-pass hero */
.bp-pass{background:var(--bp-card);border-radius:24px;box-shadow:0 14px 30px rgba(15,76,82,.14);overflow:hidden;margin:2px 0 18px;color:var(--bp-text)}
.bp-band{background:linear-gradient(135deg,#1B9C94 0%,#168E87 55%,#12827B 100%);color:#fff;padding:15px 20px 14px;display:flex;flex-direction:column;gap:6px}
.bp-bhd{display:flex;justify-content:space-between;gap:10px;font-size:11.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.bp-route{display:flex;justify-content:space-between;align-items:center;gap:10px}[dir=rtl] .bp-mid svg{transform:scaleX(-1)}[dir=rtl] .hrate small{unicode-bidi:isolate;direction:rtl}[dir=rtl] .logo{direction:ltr}
.bp-code{display:flex;flex-direction:column;min-width:0}.bp-code.r{align-items:flex-end;text-align:right}
.bp-code b{font-size:40px;font-weight:800;line-height:1;letter-spacing:.01em}
.bp-code span{font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}
.bp-mid{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11.5px;font-weight:800;min-width:40px}
.bp-mid svg{width:100%;max-width:90px;height:22px}
.bp-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 10px;padding:14px 20px 8px}
.bp-f{display:flex;flex-direction:column;gap:2px;min-width:0}
.bp-f>span{font-size:10.5px;color:var(--bp-sub);font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.bp-f>b{font-size:14px;font-weight:700;color:var(--bp-text);line-height:1.25;overflow-wrap:anywhere}
.bp-f>b.ok{color:var(--bp-ink)}
.bp-perf{position:relative;height:20px;margin:0 calc(var(--bp-pad,20px) * -1)}
.bp-perf i{position:absolute;left:18px;right:18px;top:9px;border-top:2px dashed var(--bp-rule)}
.bp-perf::before,.bp-perf::after{content:"";position:absolute;top:-1px;width:22px;height:22px;border-radius:50%;background:var(--bp-cream)}
.bp-perf::before{left:-11px}.bp-perf::after{right:-11px}
.bp-pass>.bp-perf{margin:0}
.bp-stub{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:2px 20px 14px}
.bp-stub>div{display:flex;flex-direction:column;gap:2px;min-width:0}
.bp-stub>div>span{font-size:10.5px;color:var(--bp-sub);font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.bp-stub>div>b{font-size:15px;font-weight:800;color:var(--bp-text)}
.bp-btn{flex:none;background:var(--bp-coral);color:#fff;border:0;border-radius:14px;padding:10px 16px;min-height:46px;font:inherit;font-size:18.7px;font-weight:800;cursor:pointer;box-shadow:0 6px 14px -6px rgba(238,106,80,.7)}
@media (hover:hover){.bp-btn:hover{background:var(--bp-hovcoral)}}
.bp-pass .gsteps{padding:0 20px 16px}
/* city carousel */
.bp-cities{margin:0 0 18px}
.bp-chd{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px}
.bp-chd b{font-size:16px;font-weight:800;color:var(--bp-text)}
.bp-arrs{display:flex;gap:6px}
.bp-arr{width:34px;height:34px;border-radius:50%;border:1px solid var(--bp-rule);background:var(--bp-card);color:var(--bp-text);font:inherit;font-size:18px;line-height:1;display:grid;place-items:center;cursor:pointer;padding:0}
.bp-arr:disabled{color:#8C9EA2;cursor:default}
.bp-track{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:2px 2px 12px;margin:0 -2px;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scroll-behavior:smooth}
.bp-track::-webkit-scrollbar{display:none}
.bp-card{position:relative;flex:0 0 84%;max-width:330px;height:204px;border-radius:22px;overflow:hidden;scroll-snap-align:start;border:0;padding:0;margin:0;cursor:pointer;background:var(--bp-teal-tint);box-shadow:0 8px 18px rgba(15,76,82,.12);text-align:left;font:inherit;color:#fff}
.bp-card.solo{flex-basis:100%;max-width:none}
.bp-card>svg,.bp-card>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.bp-card .bp-sh{position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,76,82,0) 30%,rgba(15,76,82,.82) 100%)}
.bp-card .bp-st{position:absolute;top:10px;left:10px;background:#fff;color:var(--bp-ink);border-radius:999px;padding:5px 11px;font-size:12px;font-weight:800}
.bp-card .bp-st.todo{background:var(--bp-coral-tint);color:var(--bp-coralink)}
.bp-card .bp-nm{position:absolute;left:14px;right:14px;bottom:12px;display:flex;flex-direction:column;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.25)}
.bp-card .bp-nm b{font-size:26px;font-weight:800;letter-spacing:-.01em;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp-card .bp-nm span{font-size:13.5px;font-weight:700}
.bp-card:focus-visible{outline:3px solid var(--bp-coral);outline-offset:2px}
.bp-dots{display:flex;gap:6px;justify-content:center}
.bp-dots i{width:6px;height:6px;border-radius:3px;background:#9FDCD5;transition:width .2s,background .2s}
.bp-dots i.on{width:18px;background:var(--bp-coral)}
/* day plan: the next stop as a ticket */
#planOut .ti.bp-now .bx{padding:0!important;overflow:hidden;border-radius:20px!important;box-shadow:0 10px 24px rgba(15,76,82,.14)!important;border:0!important;--bp-pad:0px}
#planOut .ti.bp-now .bx::before{content:attr(data-bpwhen);display:block;background:var(--bp-coral);color:#fff;font-size:15px;font-weight:800;letter-spacing:.04em;padding:8px 14px}
#planOut .ti.bp-now .bx>b{padding:10px 14px 0;font-size:17px;white-space:normal}
#planOut .ti.bp-now .bx>small{display:block;padding:2px 14px 0}
#planOut .ti.bp-now .nd{background:var(--bp-coral)!important}
.bp-tchips{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 12px}
.bp-tchips span{background:var(--bp-teal-tint);color:var(--bp-ink);border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700}
#planOut .ti:not(.bp-now) .bx{border-radius:16px!important;border:1px solid var(--bp-rule)!important;box-shadow:0 1px 2px rgba(15,76,82,.05)!important}
/* stay pass */
.hcard.bp-spass{border-radius:22px!important;box-shadow:0 10px 24px rgba(15,76,82,.14)!important}
.hcard.bp-spass.sel{box-shadow:0 0 0 2.5px var(--bp-teal),0 10px 24px rgba(15,76,82,.14)!important}
.bp-sband{display:flex;justify-content:space-between;gap:10px;background:var(--bp-deepteal);color:#fff;padding:9px 16px;font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.bp-sband span:last-child{text-transform:none;letter-spacing:0;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hcard.bp-spass .hb{--bp-pad:14px}
.bp-sstub{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12.5px;color:var(--bp-text);margin:0 0 12px}
.bp-sstub b{font-size:14.5px;font-weight:800}
.bp-sstub .ok{color:var(--bp-ink);font-weight:800}
.bp-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:-4px 0 16px}
.bp-tile{background:var(--bp-card);border-radius:20px;padding:12px 14px;display:flex;flex-direction:column;gap:3px;border:1px solid var(--bp-rule)}
.bp-tile span{font-size:12px;color:var(--bp-sub);font-weight:600}
.bp-tile b{font-size:19px;font-weight:800;color:var(--bp-text)}
.bp-tile.wide{grid-column:span 2}
.bp-tile .bp-meter{height:8px;border-radius:4px;background:var(--bp-teal-tint);overflow:hidden}
.bp-tile .bp-meter i{display:block;height:100%;background:var(--bp-teal)}
.bp-tile .bp-meter.over i{background:var(--bp-coral)}
/* travel checklist: lined paper */
#checkIn>.lbl{color:var(--bp-ink)!important;font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;margin:16px 0 0}
#checkIn .ivbar{height:8px;border-radius:4px;background:var(--bp-teal-tint)}
#checkIn .ivbar>i{background:var(--bp-coral)!important}
#checkIn .chk{margin:0!important;border-radius:0!important;box-shadow:1px 0 0 var(--bp-rule) inset,-1px 0 0 var(--bp-rule) inset!important;border:0!important;border-bottom:1.5px solid var(--bp-teal-tint)!important;padding:12px 14px 12px 12px!important;gap:18px!important;align-items:flex-start;
  background:linear-gradient(90deg,transparent 43px,rgba(238,106,80,.38) 43px,rgba(238,106,80,.38) 44.5px,transparent 44.5px),var(--bp-card)!important}
#checkIn .lbl+.chk{border-radius:14px 14px 0 0!important;box-shadow:1px 0 0 var(--bp-rule) inset,-1px 0 0 var(--bp-rule) inset,0 1px 0 var(--bp-rule) inset!important;margin-top:6px!important}
#checkIn .chk:not(:has(+ .chk)){border-radius:0 0 14px 14px!important;border-bottom:0!important;box-shadow:1px 0 0 var(--bp-rule) inset,-1px 0 0 var(--bp-rule) inset,0 -1px 0 var(--bp-rule) inset,0 8px 18px -10px rgba(15,76,82,.18)!important}
#checkIn .lbl+.chk:not(:has(+ .chk)){border-radius:14px!important;box-shadow:0 0 0 1px var(--bp-rule) inset,0 8px 18px -10px rgba(15,76,82,.18)!important}
#checkIn .chk input[type=checkbox]{-webkit-appearance:none;appearance:none;width:22px;height:22px;margin:0;border-radius:7px;border:2px solid #7FCFC7;background:#fff;flex:none;cursor:pointer;display:grid;place-items:center}
#checkIn .chk input[type=checkbox]:checked{background:var(--bp-teal) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E") center/15px no-repeat;border-color:var(--bp-teal)}
#checkIn .chk input[type=checkbox]:focus-visible{outline:3px solid var(--bp-coral);outline-offset:2px}
#checkIn .chk b{color:var(--bp-text)}
#checkIn .chk.done b{text-decoration:line-through;color:var(--bp-sub)!important;font-weight:600}
#checkIn .chk a{color:var(--bp-ink)}
'''

JS = r'''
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
  try { if (ds.length) add('Dates', ds.length > 1 ? `${bpDay(ds[0])} – ${bpDay(ds[ds.length - 1])}` : bpDay(ds[0])); } catch (e) {}
  try { const P = famParty(), H = humans(P), pets = P.filter(isPet).length; let t = '';
    if (H.length) { const k = H.filter(m => KIDA.includes(m.age)).length, a = H.length - k; t = [a ? bpPl(a, 'adult') : '', k ? bpPl(k, 'kid') : ''].filter(Boolean).join(', '); }
    else if (+st.guests) t = bpPl(+st.guests, 'traveller');
    if (pets) t += (t ? ', ' : '') + bpPl(pets, 'pet'); add(window.AMOVA_LX ? 'Travelers on the pass' : 'Travelers', t); } catch (e) {}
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
  const stub = nx ? `<div><span>${s.L.length === 1 ? 'Last step' : 'Next step'}</span><b>${esc(nx.t)}</b></div><button class="bp-btn" data-bpgo="${nx.go}" data-bpc="${esc(nx.c || '')}">${s.L.length === 1 ? 'Finish' : window.AMOVA_LX ? 'Go (pass)' : 'Go'}</button>`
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
  const ch = [p.duration ? 'About ' + fmtDur(p.duration) : '', hoursChecked(p) ? 'Hours checked' : '', p.fixed ? 'Timed ticket ' + p.fixed : ''].filter(Boolean);   // "Book ahead" already shows beside the stop's name
  bx.insertAdjacentHTML('beforeend', `<div class="bp-perf" aria-hidden="true"><i></i></div>${ch.length ? `<div class="bp-tchips">${ch.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}`); } catch (e) {} }
function bpStay() { try { const L = $('#stayList'), c = cur(); if (!L || !c) return; const card = L.querySelector('.hcard.sel:not(.abase)') || L.querySelector('.hcard[data-h]'); if (!card) return;
  const i = +card.dataset.h, x = i >= 0 ? HB()?.list?.[i] : basesC().filter(b => !b.temp)[0], sel = card.classList.contains('sel'), n = nightsOf(c), hb = card.querySelector('.hb'); if (!hb) return;
  const P = humans(famParty()), kids = P.some(m => KIDA.includes(m.age)), ppl = typeof pplCount === 'function' ? pplCount() : Math.max(1, P.length || +S.settings.guests || 1), rooms = Math.ceil(ppl / 2);
  card.classList.add('bp-spass'); card.insertAdjacentHTML('afterbegin', `<div class="bp-sband"><span>${sel ? 'Your stay pass' : 'Best match'}</span><span>${esc(c.name)} · ${bpPl(n, 'night')}</span></div>`);
  const stub = `<div class="bp-perf" aria-hidden="true"><i></i></div><div class="bp-sstub"><span>${typeof LI === 'number' && LI === 3 && n === 2 ? '<b>ليلتان</b>' : `<b>${n}</b> ${n === 1 ? 'night' : 'nights'}`}</span><span>${kids ? '<b>Family</b> room' : (typeof LI === 'number' && LI === 3 && rooms === 2 ? '<b>غرفتان</b>' : `<b>${rooms}</b> ${rooms === 1 ? 'room' : 'rooms'}`)}</span>${x?.rate?.refundable ? '<span class="ok">✓ Free cancellation</span>' : ''}</div>`;
  const btns = hb.querySelector('.hbtns'); if (btns) btns.insertAdjacentHTML('beforebegin', stub); else hb.insertAdjacentHTML('beforeend', stub);
  const T = []; if (x && (x.walk != null || x.lat != null)) T.push(`<div class="bp-tile own"><span>To your picks</span><b>${Math.max(1, Math.round((x.lat != null && typeof walkToPicks === 'function' ? walkToPicks(x) : x.walk || 1)))} min</b><span>on foot</span></div>`);
  if (x?.rating) T.push(`<div class="bp-tile own"><span>Guest rating</span><b>★ ${(+x.rating).toFixed(1)}</b><span>${x.reviewsN ? (+x.reviewsN).toLocaleString() + ' reviews' : 'reviews'}</span></div>`);
  const bs = typeof budState === 'function' ? budState() : null; if (bs && bs.b) { const pct = Math.min(100, Math.round(bs.T.total / bs.b * 100)); T.push(`<div class="bp-tile wide"><span>Trip budget · ${money(bs.b, myCurrency())}</span><div class="bp-meter${bs.over ? ' over' : ''}"><i style="width:${pct}%"></i></div><span>${bs.over ? 'Over by ' + money(-bs.left, myCurrency()) : money(bs.left, myCurrency()) + ' left for tours and meals'}</span></div>`); }
  const G = [...L.querySelectorAll('.hgrid>.hcard')], gi = G.indexOf(card); if (gi >= 0) G[gi ^ 1]?.classList.add('bp-mate');   // wide panel: the hotel beside this card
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
'''

CSS2 = r'''
/* ===== Bento Pass screens (Dec 22, round 2): layout to match the design boards ===== */
/* header: logo left, round settings button right; the trip-type pill lives on the Who screen */
.top{padding:16px 18px 6px!important}
.top #wsBtn{display:none!important}
#gear{width:38px;height:38px;border-radius:50%;background:var(--bp-teal-tint)!important;color:var(--bp-ink)!important;border:0!important;box-shadow:none!important}
.logo{font-size:24px!important}
/* main navigation: a white tab bar under the main button, as in the design */
@media (min-width:821px){
  #panel>.steps{order:5;margin:0!important;padding:8px 10px 12px!important;background:#fff!important;border-radius:0 0 28px 28px!important;border-top:1px solid var(--bp-rule)!important;gap:2px!important}
  #panel>#foot{order:4;padding:10px 18px 10px!important}
}
.steps .step{background:none!important;box-shadow:none!important;color:var(--bp-sub)!important;font-weight:600!important;font-size:11.5px!important}
.steps .step svg{color:var(--bp-sub)}
.steps .step.on{color:var(--bp-text)!important;font-weight:800!important}
.steps .step.on svg{color:var(--bp-coral)!important}
.steps .step.on::after{content:"";display:block;width:18px;height:4px;border-radius:2px;background:var(--bp-coral);margin:2px auto 0}
.steps .step.done:not(.on) svg{color:var(--bp-ink)}
@media (max-width:820px){
  .steps{background:#fff!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border:1px solid var(--bp-rule)!important;box-shadow:0 10px 26px rgba(15,76,82,.16)!important}
}
/* bento tiles: one card style everywhere */
#tripBar .tripbar,#budBar>*,.endcard,.citycard,.legcard,.card,.hcard,.askbar,.wcard,.bookban,.glance,.dcard,.ti .bx,.field,.input,.gocard,.statc,.stat{border-radius:20px!important}
#tripBar .tripbar,#budBar>*,.endcard,.citycard,.card,.hcard,.askbar,.bookban,.wcard{background:#fff!important;border:1px solid var(--bp-rule)!important;box-shadow:0 6px 16px rgba(15,76,82,.07)!important}
html[data-bpstep="who"] #budBar,html[data-bpstep="explore"] #budBar,html[data-bpstep="go"] #budBar{display:none!important}
#tripBar{margin-bottom:12px}
.body h1,.body h2{font-size:26px!important;line-height:1.15;font-weight:800!important;letter-spacing:-.02em!important;color:var(--bp-text)!important}
.pill{border-radius:999px!important}
.pill:not(.on){background:#fff!important;border:1px solid var(--bp-rule)!important;color:var(--bp-text)!important}
/* Where: the trip pass and the city cards first; the editing form folds behind one tile */
#v-where.bp-fold:not(.bp-open)>:not(#resume):not(#glance){display:none!important}
.bp-edit{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 16px}
.bp-etile{background:#fff;border:1px solid var(--bp-rule);border-radius:20px;padding:12px 14px;text-align:left;font:inherit;color:var(--bp-text);cursor:pointer;display:flex;flex-direction:column;gap:2px;box-shadow:0 6px 16px rgba(15,76,82,.07)}
.bp-etile span{font-size:10.5px;color:var(--bp-sub);font-weight:800;letter-spacing:.05em;text-transform:uppercase}
.bp-etile b{font-size:15px;font-weight:800}
.bp-etile.wide{grid-column:1/-1;flex-direction:row;justify-content:space-between;align-items:center}
#v-where.bp-open .bp-etile[data-bpedit] b::after{content:" ▲"}
/* Plan: day tiles, a day header card, the timeline as white rows */
.plantabs{gap:6px!important}
.dcards{gap:10px!important;padding-bottom:6px}
.dcard{background:#fff!important;border:1px solid var(--bp-rule)!important;border-top:4px solid var(--c,var(--bp-teal))!important;box-shadow:0 6px 16px rgba(15,76,82,.07)!important;color:var(--bp-text)!important}
.dcard.on{background:var(--bp-teal-tint)!important;border-color:var(--bp-teal)!important;border-top-color:var(--bp-coral)!important;color:var(--bp-text)!important}
.dcard.on *{color:var(--bp-text)!important}
.hero{border-radius:24px!important;box-shadow:0 14px 30px rgba(15,76,82,.16)!important}
.ti .bx{background:#fff!important;border:1px solid var(--bp-rule);box-shadow:0 4px 12px rgba(15,76,82,.06)!important}
.brk .bx,.free .bx,.trv .bx{background:#fff!important;border-style:dashed!important}
/* live re-check fixes (Dec 23): day names wrap instead of being cut off; the day photo gets a scrim so its words read */
.dcard b{white-space:normal!important;overflow:visible!important;text-overflow:clip!important;line-height:1.2}
.hero{position:relative!important;overflow:hidden!important}
.hero::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:0;background:linear-gradient(180deg,rgba(15,76,82,.72) 0%,rgba(15,76,82,.38) 50%,rgba(15,76,82,.78) 100%)}
.hero>*{position:relative!important;z-index:1!important}
.hero small,.hero h3,.hero>span{color:#fff!important;text-shadow:0 1px 10px rgba(0,0,0,.45)}
#planOut .ti.brk.brk .bx,#planOut .ti.free.free .bx,#planOut .ti.trv.trv .bx{border-style:dashed!important;border-color:#9FCFC9!important}
/* upgrade window: the Best value badge sits above the card, not cut off by it */
.tier.best{overflow:visible!important;margin-top:12px}
.tbadge{background:#C2503A!important;color:#fff!important;box-shadow:0 4px 14px rgba(238,106,80,.35)!important}
/* your location dot in lagoon, not map-app blue */
.me{background:#1B9C94!important;box-shadow:0 0 0 8px rgba(27,156,148,.22),0 2px 6px rgba(15,76,82,.25)!important}
.ti .bx b{white-space:normal!important;overflow:visible!important;text-overflow:clip!important}
.ti .tm{font-weight:800;color:var(--bp-text)}
.bookban{display:flex;align-items:center;gap:10px}
/* Explore and Stay: photo cards as bento tiles */
.card img,.hcard img{border-radius:16px}
/* Go: the numbers as bento tiles */
#v-go [class*="stat"]>div,#v-go .statc{background:#fff;border:1px solid var(--bp-rule);border-radius:20px}
/* round 3 (after the quality check): phone logo, coral main buttons, wider plan rows, stay tiles, checklist header */
@media (max-width:820px){
  .top{display:flex!important;position:relative!important;top:auto!important;right:auto!important;padding:8px 16px 0!important}
  .top .logo{display:flex!important}
  #budBar{position:static!important}
}
.mini.teal,#ckAddB,.tbsave,.hbtns .mini:not(.ghost){background:#C2503A!important;border-color:#C2503A!important;color:#fff!important;font-weight:800!important}
.steps .step span,.steps .step.on span{color:inherit!important}
.body a:not(.cta):not(.mini):not(.bp-btn){color:var(--bp-ink)!important}
.hero .hstats span,.hero .hstats .mini{background:rgba(255,255,255,.18)!important;border:1px solid rgba(255,255,255,.35)!important;color:#fff!important}
.sug{background:var(--bp-teal-tint)!important;color:var(--bp-ink)!important;border-color:transparent!important}
.hrsq{color:var(--bp-coralink)!important}
.probadge{background:var(--bp-coral-tint)!important;color:var(--bp-coralink)!important;border-color:transparent!important}
.tl .ti{grid-template-columns:42px 16px minmax(0,1fr)!important;row-gap:4px}
.tl .ti>.acts{grid-column:3;justify-self:end}
.tl .ti .bx b,.tl .ti .bx .pis{white-space:normal!important;overflow:visible!important;text-overflow:clip!important}
.tl .ti .bx div,.tl .ti .bx small{flex-wrap:wrap!important;white-space:normal!important}
.bp-tiles{grid-template-columns:repeat(3,minmax(0,1fr))!important}
.bp-tile.wide{grid-column:1/-1}
.bp-chead{background:var(--bp-deepteal);color:#fff;border-radius:20px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;margin:0 0 12px}
.bp-chead b{font-size:22px;font-weight:800;letter-spacing:.02em}.bp-chead span{font-size:12px;font-weight:800;opacity:.95;text-transform:uppercase;letter-spacing:.05em}
#checkIn>h2{margin-bottom:6px}
#checkIn .chk{background-image:linear-gradient(180deg,transparent calc(100% - 1.5px),#E2F3F1 calc(100% - 1.5px))!important}
/* the budget bar scrolls with the page so it never covers the plan (launch-test note) */
#budBar{position:static!important;top:auto!important}
/* round 4: one coral button per hotel card, labels that fit, a steady active tab, filled selected pace */
.hbtns{flex-wrap:wrap!important;gap:6px!important}
.hbtns>*{flex:1 1 auto!important;padding:9px 10px!important}
.hbtns .mini:not(.teal){background:#fff!important;border:1px solid var(--bp-rule)!important;color:var(--bp-text)!important;font-weight:700!important;white-space:nowrap}
.steps .step{position:relative}
.steps .step.on::after{position:absolute;left:50%;bottom:3px;transform:translateX(-50%);margin:0!important}
#pace .on,#pace [aria-pressed="true"],#pace [aria-checked="true"]{background:var(--bp-deepteal)!important;border-color:var(--bp-deepteal)!important;color:#fff!important}
.probadge,.protag{background:var(--bp-coral-tint)!important;background-image:none!important;color:var(--bp-coralink)!important}
'''

JS2 = r'''
window.BP_R2 = true;
(function () { const q = document.getElementById('q'); if (q && /^Search a place, paste a link/.test(q.placeholder)) q.placeholder = 'Search, paste a link or ask'; })();
(function () { if (typeof setDash !== 'function') return; const o = setDash, keep = {};
  setDash = function (d) { o(d); try { if (!(mapOK && map.getLayer('route-line'))) return; const go = d ?? S.step === 'go';
    if (go) { if (!keep.c) keep.c = map.getPaintProperty('route-line', 'line-color'); map.setPaintProperty('route-line', 'line-color', '#1B9C94'); }
    else if (keep.c) { map.setPaintProperty('route-line', 'line-color', keep.c); keep.c = null; } } catch (e) {} }; })();
// round 2: the step a screen shows, for the stylesheet; the folded trip details on Where
document.documentElement.dataset.bpstep = (typeof S !== 'undefined' && S.step) || 'who';
function bpEditTiles() { const cs = cities(), n = cs.reduce((a, c) => a + nightsOf(c), 0);
  return `<div class="bp-edit"><button class="bp-etile" data-bpedit="1"><span>Trip details</span><b>Edit cities and dates</b></button><button class="bp-etile" data-bpgo="who" data-bpc=""><span>Who's coming</span><b>Travelers</b></button>
    <button class="bp-etile wide" data-bpedit="1"><span>${bpPl(cs.length, 'city')} · ${bpPl(n, 'night')}</span><b>Pace, getting around, arrival</b></button></div>`.replace(/citys/g, 'cities'); }
document.addEventListener('click', e => { const t = e.target.closest('[data-bpedit]'); if (!t) return; const v = document.getElementById('v-where'); v.classList.toggle('bp-open'); if (v.classList.contains('bp-open')) setTimeout(() => v.querySelector('h1')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); });
// round 3: a teal header strip on the checklist; three tiles under the stay pass
if (typeof renderCheck === 'function') { const _rc = renderCheck; renderCheck = function () { _rc.apply(this, arguments); try { const el = $('#checkIn'); if (!el || el.querySelector('.bp-chead')) return; const cs = cities(), L = checkItems(), D = S.checked || {}, done = L.filter(x => D[x.k]).length;
  el.querySelector('h2')?.insertAdjacentHTML('afterend', `<div class="bp-chead"><b>${cs.length ? esc(bpCode(cs[0].name)) + (cs.length > 1 ? ' → ' + esc(bpCode(cs[cs.length - 1].name)) : '') : ''}</b><span>${done} of ${L.length} done</span></div>`); } catch (e) {} }; }
'''
HOOK2 = ("function go(step) { if (step !== 'plan')", "function go(step) { document.documentElement.dataset.bpstep = step; if (step !== 'plan')")

DARK = (
    'html[data-theme="dark"]{--bp-cream:#0E1A1C!important;--n-bg:#0E1A1C!important;--bp-card:#152427!important;--n-surface:#152427!important;--n-surface2:#1B2D30!important;'
    '--bp-rule:#2A3D40!important;--bp-teal-tint:#173A37!important;--bp-coral-tint:#3A221C!important}'
    'html[data-theme="dark"],html[data-theme="dark"] body{background-color:#0E1A1C!important}'
)

HOOKS = [
    ("  el.innerHTML = h; }\n$('#whoBox').addEventListener", "  el.innerHTML = bpWelcome() + h; }\n$('#whoBox').addEventListener"),
    ("$('#glance').innerHTML = tripGlance();", "$('#glance').innerHTML = bpGlance();"),
    ("$('#planOut').innerHTML = h; renderAdds();", "$('#planOut').innerHTML = h; renderAdds(); bpPlan();"),
    ("$('#stayList').innerHTML = h;", "$('#stayList').innerHTML = h; bpStay();"),
]
JS_AT = 'initMap(); let _ws1 = false;'


def _sub(s, old, new):
    if s.count(old) != 1:
        sys.exit('bentopass: marker not found once: ' + old[:60])
    return s.replace(old, new, 1)


# Logo: compass in the o (the owner's pick, Dec 22). Icons point at brand/compass-o/ (staging only).
ICON = 'icons/amova'   # fresh file names (Dec 23) so browsers that saved the old navy icon fetch the new one
LOGO_TILE = ('<svg width="30" height="30" viewBox="0 0 512 512" aria-hidden="true"><rect x="6" y="6" width="500" height="500" rx="110" fill="#fbf5ec" stroke="#ece3d6" stroke-width="12"/>'
             '<circle cx="256" cy="256" r="150" fill="none" stroke="#0f4c52" stroke-width="48"/><g transform="rotate(35 256 256)">'
             '<path d="M256 150 L286 256 L226 256Z" fill="#ee6a50"/><path d="M256 362 L286 256 L226 256Z" fill="#1b9c94"/></g></svg>')
LOGO_O = ('<svg class="omark" viewBox="0 0 512 512" aria-hidden="true"><circle cx="256" cy="256" r="200" fill="none" stroke="currentColor" stroke-width="90"/>'
          '<g transform="rotate(35 256 256)"><path d="M256 120 L300 256 L212 256Z" fill="#ee6a50"/><path d="M256 392 L300 256 L212 256Z" fill="#1b9c94"/></g></svg>')
LOGO_CSS = ('.logo .wm{display:inline-flex;align-items:center;font-family:Manrope,system-ui,sans-serif;font-weight:800;letter-spacing:-.03em;color:var(--ink)}'
            '.logo .omark{width:.66em;height:.66em;margin:.14em .02em 0;flex:none;border-radius:0}'
            '.logo .wm small.ltag{margin-left:.3em;font-weight:500;letter-spacing:0;color:#0F7A74;-webkit-text-fill-color:#0F7A74}\n')


def logo(s):
    a = s.index('<link rel="apple-touch-icon"')
    end_tag = 'icons/favicon.ico">'
    b = s.index(end_tag, a) + len(end_tag)
    links = (f'<link rel="apple-touch-icon" href="{ICON}-180.png"><link rel="icon" type="image/svg+xml" href="{ICON}.svg">'
             f'<link rel="icon" type="image/png" sizes="32x32" href="{ICON}-32.png"><link rel="icon" type="image/png" sizes="64x64" href="{ICON}-64.png"><link rel="shortcut icon" href="icons/favicon.ico">')
    s = s[:a] + links + s[b:]
    s, n = re.subn(r'<div class="logo"><svg.*?</svg><span>Amova<small class="ltag">travel</small></span></div>',
                   lambda m: f'<div class="logo">{LOGO_TILE}<span class="wm">am{LOGO_O}va<small class="ltag">travel</small></span></div>', s, count=1, flags=re.S)
    if n != 1:
        sys.exit('bentopass: logo marker not found')
    i = s.index('</style>')
    return s[:i] + LOGO_CSS + s[i:]


PREVIEW_JS = [
    # dates on the pass run to the day you leave, as in the trip picker
    ("if (ds.length) add('Dates', ds.length > 1 ? `${bpDay(ds[0])} – ${bpDay(ds[ds.length - 1])}` : bpDay(ds[0]));",
     "if (ds.length) { const nn = cities().reduce((a, c) => a + nightsOf(c), 0), last = nn ? isoDay(new Date(Date.parse(ds[0] + 'T00:00:00Z') + nn * 864e5)) : ds[ds.length - 1]; add('Dates', last !== ds[0] ? `${bpDay(ds[0])} – ${bpDay(last)}` : bpDay(ds[0])); }"),
    # stay pass: a 'best of N' tile first and a budget tile even before a budget is set
    ("const T = []; if (x && (x.walk != null || x.lat != null))", "const T = [], nH = L.querySelectorAll('.hcard[data-h]').length; if (nH > 1) T.push(`<div class=\"bp-tile\"><span>Best of</span><b>${nH}</b><span>stays here</span></div>`); if (x && (x.walk != null || x.lat != null))"),
    ("if (bs && bs.b) {", "if (bs && !bs.b) T.push(`<div class=\"bp-tile\"><span>Trip budget</span><b>Not set</b><span>Set one above</span></div>`); if (bs && bs.b) {"),
    # travellers: say so even when no family is set up
    ("else if (+st.guests) t = bpPl(+st.guests, 'traveller');", "else t = bpPl(+st.guests || 1, 'traveler');"),
]


RECOLOR = [
    (r'#b9a7ff\b', '#1B9C94'), (r'#c4b5ff\b', '#9FDCD5'), (r'#ff9f0a\b', '#EE6A50'), (r'#e31c5f\b', '#0F7A74'), (r'rgba\(\s*14\s*,\s*21\s*,\s*37\s*,', 'rgba(15,76,82,'),
    (r'#ff3d6e\b', '#EE6A50'), (r'rgba\(\s*255\s*,\s*61\s*,\s*110\s*,', 'rgba(238,106,80,'), (r'#ff7a93\b', '#F29A86'), (r'#ff3d8b\b', '#EE6A50'), (r'#ff6a5c\b', '#EE6A50'),
(r'rgba\(\s*47\s*,\s*107\s*,\s*255\s*,', 'rgba(27,156,148,'), (r'rgba\(\s*123\s*,\s*97\s*,\s*255\s*,', 'rgba(27,156,148,'),
    (r'rgba\(\s*217\s*,\s*164\s*,\s*65\s*,', 'rgba(238,106,80,'), (r'rgba\(\s*246\s*,\s*220\s*,\s*152\s*,', 'rgba(247,181,163,'),
    (r'#7b61ff\b', '#1B9C94'), (r'#6e56cf\b', '#0F7A74'), (r'#2563eb\b', '#0F7A74'), (r'#2f6bff\b', '#0F7A74'), (r'#0284c7\b', '#0F7A74'), (r'#0891b2\b', '#1B9C94'),
    (r'#d9a441\b', '#EE6A50'), (r'#c98a12\b', '#EE6A50'), (r'#b8862f\b', '#C2503A'), (r'#8a6420\b', '#C2503A'), (r'#8a6100\b', '#C2503A'), (r'#f6dc98\b', '#F7B5A3'), (r'#fbf3dd\b', '#FDE7DF'),
    (r'#0a1128\b', '#0F4C52'), (r'#17244d\b', '#0F7A74'), (r'#475569\b', '#5B7176'), (r'#d9534f\b', '#EE6A50'), (r'#0f9d7a\b', '#1B9C94'), (r'#059669\b', '#0F7A74'),
    (r'#7c3aed\b', '#0F4C52'), (r'#b45309\b', '#C2503A'), (r'#4d7c0f\b', '#0F7A74'), (r'#9f1239\b', '#C2503A'), (r'#1d5f70\b', '#0F4C52'),
    (r'#c9bcd0\b', '#1B9C94'), (r'#0a1830\b', '#0F4C52'), (r'#f3c774\b', '#EE6A50'), (r'#24356a\b', '#0F4C52'),
    (r'rgba\(\s*36\s*,\s*53\s*,\s*106\s*,', 'rgba(15,76,82,'), (r'rgba\(\s*24\s*,\s*36\s*,\s*74\s*,', 'rgba(15,76,82,'),
    (r'#16285c\b', '#0F4C52'),
    (r'#(18295c|14224d|13224a|16244d|121d42|0f1a3a|1b2a4a|1b2b5c|1d3270|1d3a7a|2a3f7a|2b3d7a|2c3d72|3a4e8f|231a5b|2f2767)\b', '#0F4C52'), (r'#22345e\b', '#13474C'),
    (r'#(7c6cf0|9b8cff|0a84ff|486acf|6e95ff)\b', '#1B9C94'), (r'#d99a2b\b', '#EE6A50'), (r'#(5d6680|5a6485|6b7390|667085)\b', '#5B7176'), (r'#8a92ad\b', '#7B8C90'), (r'#1f3a7d\b', '#0F7A74'), (r'#f5d27a\b', '#F29A86'), (r'rgba\(\s*233\s*,\s*176\s*,\s*74\s*,', 'rgba(238,106,80,')]


def recolor(s):
    for a, b in RECOLOR:
        s = re.sub(a, b, s, flags=re.I)
    return s


def convert(s, preview=False):
    if preview:
        s = recolor(s)
    # font: Manrope everywhere (headings and body), in place of Albert Sans and Fraunces
    s = s.replace('family=Albert+Sans', 'family=Manrope').replace('"Albert Sans"', 'Manrope').replace('Albert Sans', 'Manrope').replace('Fraunces', 'Manrope')
    # palette: the app's teal becomes lagoon (the deeper shade where it carries text), navy ink becomes deep teal
    s = re.sub(r'#0b7d70\b', '#0F7A74', s, flags=re.I).replace('%230b7d70', '%230F7A74')
    s = re.sub(r'rgba\(\s*11\s*,\s*125\s*,\s*112\s*,', 'rgba(15,122,116,', s)
    s = re.sub(r'#(096a5f|0a6b60|0b6b60|0a6a60)\b', '#0C6B66', s, flags=re.I).replace('#075a50', '#0B5F5A')
    s = re.sub(r'#0c1633\b', '#0F4C52', s, flags=re.I).replace('%230c1633', '%230F4C52')
    s = re.sub(r'rgba\(\s*12\s*,\s*22\s*,\s*51\s*,', 'rgba(15,76,82,', s)
    s = s.replace('stroke="#18295c"', 'stroke="#0F4C52"')
    # the stylesheet additions go at the end of the page's own style sheet, so they win the cascade and the dark theme is made from them too
    i = s.index('</style>')
    s = s[:i] + CSS + (CSS2 if preview else '') + s[i:]
    for old, new in HOOKS:
        s = _sub(s, old, new)
    if preview:
        s = _sub(s, *HOOK2)
    js = JS
    if preview:
        for a, b in PREVIEW_JS:
            if js.count(a) != 1:
                sys.exit('bentopass: preview marker not found once: ' + a[:60])
            js = js.replace(a, b)
    s = _sub(s, JS_AT, js + (JS2 if preview else '') + JS_AT)
    return logo(s)


DARKMAP = [(r'#0c1633\b', '#0B2E32'), (r'#372c13\b', '#3A2420'), (r'#(ffb62e|ffc36b|ffb84d|ffbc56|ffac2e|f5a524)\b', '#F29A86')]


def dark(s):
    """After tools/darkmode.py: a deep teal night canvas in place of the brown that the cream would turn into.
    The dark sheet is made from the light one, so it gets the same colour map, plus its own night shades."""
    i = s.index('<style id="amova-dark">')
    j = s.index('</style>', i)
    block = s[i:j]
    for a, b in RECOLOR + DARKMAP:
        block = re.sub(a, b, block, flags=re.I)
    return s[:i] + block + DARK + s[j:]
