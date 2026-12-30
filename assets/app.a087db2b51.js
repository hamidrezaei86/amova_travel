
// ==CORE START== (pure logic, no DOM)
const Core = (() => {
  const toMin = s => { if (s == null || s === '') return null; const m = /^(\d{1,2}):(\d{2})/.exec(String(s).trim()); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const fmt = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = ((m % 60) + 60) % 60; return String(((h % 24) + 24) % 24).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); };
  function hav(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return 0;   // a place with no position yet (seen in the Claude app view) must not stop the whole plan
    const R = 6371000, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const SPEED = { foot: 1.3, car: 8.0 };           // effective m/s
  function estimate(a, b, mode) {
    const d = hav(a, b) * (mode === 'foot' ? 1.3 : 1.4);
    return { dur: d / SPEED[mode] + (mode === 'car' && d > 0 ? 180 : 0), dist: d };
  }
  function estimateMatrix(pts, mode) {
    const dur = [], dist = [];
    for (let i = 0; i < pts.length; i++) { dur.push([]); dist.push([]);
      for (let j = 0; j < pts.length; j++) { const e = i === j ? { dur: 0, dist: 0 } : estimate(pts[i], pts[j], mode); dur[i].push(e.dur); dist[i].push(e.dist); } }
    return { dur, dist };
  }
  function rng(seed) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Simulate one day. ctx: {dur (sec matrix), stops:[{idx,dur,es,ls,lf,must,pin}], s:{breakEvery,breakDur,lunch,lunchStart,lunchEnd,lunchDur}}
  // day: {baseIdx,start,end}; seq: indices into ctx.stops; opts: {startLoc(-1=current), startTime, curLeg[], since, lunchDone}
  function simulateDay(ctx, day, seq, opts) {
    opts = opts || {};
    const S = ctx.s;
    let t = opts.startTime != null ? opts.startTime : day.start;
    let loc = opts.startLoc != null ? opts.startLoc : day.baseIdx;
    let since = opts.since || 0;
    let lunchDone = !S.lunch || !!opts.lunchDone || (opts.startTime == null && day.start >= S.lunchEnd);
    let travel = 0, wait = 0;
    const ev = [];
    // a day with no base (every place removed from a planned trip) starts and ends nowhere: no travel time, instead of a crash (Dec 29, Safari)
    const tt = (a, b) => a === -1 ? (opts.curLeg ? opts.curLeg[b] ?? 0 : 0) : b < 0 ? 0 : ctx.dur[a][b] / 60;
    ev.push({ type: 'start', time: t, at: loc });
    for (const k of seq) {
      const st = ctx.stops[k];
      const leg = tt(loc, st.idx);
      if (!lunchDone && seq.length) {
        const Hs = (day.di != null && st.byDay?.[day.di]) || st, startEst = Math.max(t + leg, Hs.es != null ? Hs.es : -1e9);
        const late = startEst + st.dur > S.lunchEnd, gap = startEst - t - leg;
        if (gap >= S.lunchDur && startEst > S.lunchStart) {          // a long wait covers lunch: eat then
          const ls = Math.max(t, S.lunchStart); ev.push({ type: 'lunch', start: ls, end: ls + S.lunchDur, at: loc }); t = ls + S.lunchDur; since = 0; lunchDone = true;
          if (S.restDur > 0) { ev.push({ type: 'break', rest: true, start: t, end: t + S.restDur, at: loc }); t += S.restDur; }
        } else if (t >= S.lunchStart || (late && t >= S.lunchStart - 60)) {
          ev.push({ type: 'lunch', start: t, end: t + S.lunchDur, at: loc }); t += S.lunchDur; since = 0; lunchDone = true;
          if (S.restDur > 0) { ev.push({ type: 'break', rest: true, start: t, end: t + S.restDur, at: loc }); t += S.restDur; }   // nap or quiet time for young children, right after lunch
        }
      }
      if (S.breakEvery > 0 && S.breakDur > 0 && since > 0 &&
          (since >= S.breakEvery || (since + leg + st.dur > S.breakEvery * 1.25 && since >= S.breakEvery * 0.5))) {
        if (!day.skipBrk?.includes(loc)) { ev.push({ type: 'break', start: t, end: t + S.breakDur, at: loc }); t += S.breakDur; }   // a break the traveller skipped here is left out, and the next one comes a full stretch later
        since = 0;
      }
      const arrive = t + leg, H = (day.di != null && st.byDay?.[day.di]) || st;
      if (day.di != null && st.closed?.includes(day.di)) return { ok: false, why: 'closed' };
      const start = Math.max(arrive, H.es != null ? H.es : -1e9);
      const w = start - arrive;
      if (H.ls != null && start > H.ls + 0.01) return { ok: false, why: 'fixed' };
      const fin = start + st.dur;
      if (H.lf != null && fin > H.lf + 0.01) return { ok: false, why: 'closed' };
      ev.push({ type: 'leg', from: loc, to: st.idx, start: t, end: arrive, min: leg });
      ev.push({ type: 'visit', k, idx: st.idx, arrive, start, end: fin, wait: w });
      travel += leg; wait += w;
      since = (S.breakDur > 0 && w >= S.breakDur) ? st.dur : since + leg + st.dur;
      t = fin; loc = st.idx;
    }
    const back = tt(loc, day.baseIdx);
    if (!lunchDone && seq.length && t + back > S.lunchStart) {
      ev.push({ type: 'lunch', start: t, end: t + S.lunchDur, at: loc }); t += S.lunchDur;
    }
    const homeBy = t + back;                       // sightseeing must fit the day; dinner is a bonus on top
    if (S.dinner && seq.length && t >= S.dinnerStart - 120) {
      const ds = Math.max(t, S.dinnerStart);
      ev.push({ type: 'dinner', start: ds, end: ds + S.dinnerDur, at: loc, free: ds - t }); t = ds + S.dinnerDur;
    }
    if (loc !== day.baseIdx || seq.length) ev.push({ type: 'leg', from: loc, to: day.baseIdx, start: t, end: t + back, min: back });
    t += back; travel += back;
    ev.push({ type: 'end', time: t, at: day.baseIdx });
    if (homeBy > day.end + 0.01) return { ok: false, why: 'late', over: homeBy - day.end };
    const startT = opts.startTime != null ? opts.startTime : day.start;
    return { ok: true, cost: travel + 0.3 * wait, travel, wait, end: t, busy: seq.length ? homeBy - startT : 0, ev };
  }

  // Multi-day optimizer: cheapest insertion (must-sees first) + local search, several randomized runs.
  function optimize(ctx, days, objective, o) {
    o = o || {};
    const runs = o.runs || 10, rand = rng(o.seed || 1), dayOpts = o.dayOpts || [];
    const keys = o.keys || ctx.stops.map((_, k) => k);
    const D = days.length;
    const PEN = k => ctx.stops[k].must ? 5000 : 600;
    const okDay = (k, d) => (ctx.stops[k].pin == null || ctx.stops[k].pin === d || ctx.stops[k].pin >= D) && !(ctx.stops[k].closed && days[d].di != null && ctx.stops[k].closed.includes(days[d].di));
    // a day should stay in one or two neighbouring areas (AT-04): spread = summed distances between the day's stops, in walking minutes per stop
    const spread = seq => { if (D < 2 || seq.length < 2 || !ctx.dist) return 0; let t = 0; for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) t += ctx.dist[ctx.stops[seq[i]].idx][ctx.stops[seq[j]].idx] || 0; return t / 80 / (seq.length - 1); };
    const sim = (d, seq) => { const r = simulateDay(ctx, days[d], seq, dayOpts[d]); if (r.ok) r.cost += 0.35 * spread(seq); return r; };
    const bal = sims => {
      if ((objective !== 'balanced' && objective !== 'smart') || D < 2) return 0;
      const b = sims.map(s => s.busy), m = b.reduce((x, y) => x + y, 0) / D;
      return (objective === 'smart' ? 0.4 : 0.6) * b.reduce((x, y) => x + Math.abs(y - m), 0);
    };
    const total = (sims, un) => sims.reduce((x, s) => x + s.cost, 0) + bal(sims) + un.reduce((x, k) => x + PEN(k), 0);

    let best = null;
    for (let r = 0; r < runs; r++) {
      const routes = days.map(() => []);
      const sims = days.map((_, d) => sim(d, []));
      if (sims.some(s => !s.ok)) return { routes, unassigned: keys.slice(), score: Infinity, error: 'day-window' };
      let pool = keys.slice();
      const noise = r === 0 ? 0 : 0.25;
      // seeding: spread far-apart must-sees across days (helps neighbourhood clustering)
      if (D > 1 && r % 3 !== 0) {
        const musts = pool.filter(k => ctx.stops[k].must && ctx.stops[k].pin == null);
        if (musts.length >= D) {
          const seeds = [musts[Math.floor(rand() * musts.length)]];
          while (seeds.length < D) {
            let bk = null, bd = -1;
            for (const k of musts) if (!seeds.includes(k)) {
              const dmin = Math.min(...seeds.map(s => ctx.dur[ctx.stops[s].idx][ctx.stops[k].idx]));
              if (dmin > bd) { bd = dmin; bk = k; }
            }
            seeds.push(bk);
          }
          seeds.forEach((k, d) => { const s2 = sim(d, [k]); if (s2.ok) { routes[d] = [k]; sims[d] = s2; pool = pool.filter(x => x !== k); } });
        }
      }
      for (const grp of [true, false]) {
        let gp = pool.filter(k => ctx.stops[k].must === grp);
        while (gp.length) {
          let bi = null;
          const base = total(sims, []);
          for (const k of gp) for (let d = 0; d < D; d++) {
            if (!okDay(k, d)) continue;
            for (let p = 0; p <= routes[d].length; p++) {
              const seq = routes[d].slice(); seq.splice(p, 0, k);
              const s2 = sim(d, seq); if (!s2.ok) continue;
              const ns = sims.slice(); ns[d] = s2;
              let delta = total(ns, []) - base;
              if (noise) delta *= 1 + (rand() - 0.5) * noise;
              if (!bi || delta < bi.delta) bi = { k, d, seq, s2, delta };
            }
          }
          if (!bi) break;
          routes[bi.d] = bi.seq; sims[bi.d] = bi.s2;
          gp = gp.filter(x => x !== bi.k); pool = pool.filter(x => x !== bi.k);
        }
      }
      let un = pool.slice();
      // local search
      let cur = total(sims, un), improved = true, it = 0;
      const tryApply = (changes, newUn) => {   // changes: [[d, seq]]
        const ns = sims.slice();
        for (const [d, seq] of changes) { const s2 = sim(d, seq); if (!s2.ok) return false; ns[d] = s2; }
        const sc = total(ns, newUn || un);
        if (sc < cur - 0.01) { for (const [d, seq] of changes) { routes[d] = seq; sims[d] = ns[d]; } if (newUn) un = newUn; cur = sc; return true; }
        return false;
      };
      while (improved && it++ < 40) {
        improved = false;
        for (let d = 0; d < D; d++) {               // 2-opt within day
          const R0 = routes[d];
          for (let i = 0; i < R0.length - 1; i++) for (let j = i + 1; j < R0.length; j++) {
            const seq = R0.slice(0, i).concat(R0.slice(i, j + 1).reverse(), R0.slice(j + 1));
            if (tryApply([[d, seq]])) { improved = true; break; }
          }
        }
        for (let d1 = 0; d1 < D; d1++) {             // relocate (within and across days)
          for (let i = 0; i < routes[d1].length; i++) {
            const k = routes[d1][i]; let moved = false;
            for (let d2 = 0; d2 < D && !moved; d2++) {
              if (!okDay(k, d2)) continue;
              const src = routes[d1].slice(); src.splice(i, 1);
              const tgtBase = d2 === d1 ? src : routes[d2];
              for (let p = 0; p <= tgtBase.length; p++) {
                if (d2 === d1 && p === i) continue;
                const tgt = tgtBase.slice(); tgt.splice(p, 0, k);
                const ch = d2 === d1 ? [[d1, tgt]] : [[d1, src], [d2, tgt]];
                if (tryApply(ch)) { improved = moved = true; break; }
              }
            }
            if (moved) break;
          }
        }
        for (let d1 = 0; d1 < D; d1++) for (let d2 = d1 + 1; d2 < D; d2++) {   // swap across days
          let done = false;
          for (let i = 0; i < routes[d1].length && !done; i++) for (let j = 0; j < routes[d2].length && !done; j++) {
            const a = routes[d1][i], b = routes[d2][j];
            if (!okDay(a, d2) || !okDay(b, d1)) continue;
            const s1 = routes[d1].slice(), s2 = routes[d2].slice(); s1[i] = b; s2[j] = a;
            if (tryApply([[d1, s1], [d2, s2]])) { improved = done = true; }
          }
        }
        for (const k of un.slice().sort((a, b) => PEN(b) - PEN(a))) {     // re-try dropped stops
          let placed = false;
          for (let d = 0; d < D && !placed; d++) {
            if (!okDay(k, d)) continue;
            for (let p = 0; p <= routes[d].length && !placed; p++) {
              const seq = routes[d].slice(); seq.splice(p, 0, k);
              if (tryApply([[d, seq]], un.filter(x => x !== k))) placed = improved = true;
            }
          }
        }
      }
      if (!best || cur < best.score) best = { routes: routes.map(r => r.slice()), unassigned: un.slice(), score: cur, sims: sims.slice() };
    }
    return best;
  }

  // point-to-polyline distance in metres (line: [[lat,lng],...])
  function distToLine(p, line) {
    if (!line || line.length < 2) return Infinity;
    const lat0 = p.lat * Math.PI / 180, kx = 111320 * Math.cos(lat0), ky = 110540;
    let best = Infinity;
    for (let i = 0; i < line.length - 1; i++) {
      const ax = (line[i][1] - p.lng) * kx, ay = (line[i][0] - p.lat) * ky;
      const bx = (line[i + 1][1] - p.lng) * kx, by = (line[i + 1][0] - p.lat) * ky;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      let t = L ? -(ax * dx + ay * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const x = ax + t * dx, y = ay + t * dy, d = Math.sqrt(x * x + y * y);
      if (d < best) best = d;
    }
    return best;
  }
  return { toMin, fmt, hav, estimate, estimateMatrix, simulateDay, optimize, distToLine, rng };
})();
// ==CORE END==
