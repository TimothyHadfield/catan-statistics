// Numbers worked out for our own network, so it needn't learn the arithmetic itself (docs/own-aids-plan.md). Everything comes from one
// seat's view (CatanGame.seatView) and its notes from the public log (own-encode.js), like the rest of the input, and works for 3 to 6
// players, any number of points and any trade rule (bank and harbour trades only; what other players might trade is never counted on).
//   encode(vw, me, sit, notes, on) -> Uint8Array to put behind own-encode.js's input: seats (me first) x fieldsOf(on), then a byte a corner with 'race'
//   on = the groups switched on, a list out of
//     'next'  chance, in 36ths, to be able to pay for a town, a city, a road, a card the next time that seat may build
//     'win'   chance, in 36ths, that it wins then
//     'dev'   what its unplayed cards are likely to be: points and knights expected, chance of at least one, of two points
//     'turns' rolls of the dice until it can pay for a town, a city, a road, a card with its average income
//     'long'  roads it still needs for Longest Road, knights for Largest Army, length a new town of somebody else would cut off its road
//     'race'  for each open corner: rolls until I can build there, and how many sooner or later than the quickest other seat
// With 5-6 players everybody may also build between turns (no trading then): 'next' counts that step, 'win' only its own turn, when points
// built in between start to count.
// "The next time it may build": now, for the seat whose turn it is after its roll; else after the dice came round to it. Its own roll is
// counted exactly (all 36), the rolls before it as average income; a 7 brings nothing; cards lost to a 7 or a robber aren't foreseen.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const W = node ? require('./own-wins.js') : root.CatanOwnWins;
  const C = E.COST, R5 = [0, 1, 2, 3, 4], sum = a => { let s = 0; for (const x of a) s += x; return s; }, count = x => (Array.isArray(x) ? x.length : x);

  const p36 = [36, 1, 6, 12, 18, 24, 30, 36], rolls = [20, 1, 2, 3, 4, 6, 8, 12, 16, 24], p20 = [20, 1, 4, 8, 12, 16, 20];
  const FIELDS = {
    next: [['nTown', 37, p36], ['nCity', 37, p36], ['nRoad', 37, p36], ['nCard', 37, p36]],
    win: [['nWin', 37, [36, 1, 3, 6, 12, 18, 24, 30, 36]]],
    dev: [['dPoints', 41, [16, 2, 4, 8, 12, 16]], ['dPoint1', 21, p20], ['dPoint2', 21, p20], ['dKnights', 41, [16, 2, 4, 8, 12, 16]], ['dKnight1', 21, p20]],
    turns: [['tTown', 41, rolls], ['tCity', 41, rolls], ['tRoad', 41, rolls], ['tCard', 41, rolls]],
    long: [['lRoads', 8, 'hot'], ['lKnights', 6, 'hot'], ['lCut', 8, 'hot']],
    race: [],
  };
  const GROUPS = Object.keys(FIELDS), RACE = 43; // race byte: 0 = no place for a town or out of reach, else 1 + my rolls (6 steps) * 7 + who is first (7 steps)
  const fieldsOf = on => GROUPS.filter(g => on.includes(g)).flatMap(g => FIELDS[g]);
  const schema = on => ({ v: 1, on: GROUPS.filter(g => on.includes(g)), seat: fieldsOf(on), corner: on.includes('race') ? RACE : 0 });
  const size = (n, nV, on) => n * fieldsOf(on).length + (on.includes('race') ? nV : 0);

  // How often a card is still in hand after its owner had 0, 1, 2, ... own turns to play it (the last number goes on for ever). Points stay.
  // MEASURED on 22,800 recorded games of strong computers (tools/own/replay.js --mode rates, run 52724649025; 218,000 knights, 32,000 of each
  // other kind). Never under 1 in 100, so a player who sits on a card for long isn't taken to hold a point for sure. People may differ.
  const KEPT = {
    K: [1, 0.351, 0.186, 0.111, 0.071, 0.046, 0.03, 0.02, 0.013, 0.01], R: [1, 0.27, 0.121, 0.061, 0.032, 0.017, 0.01], P: [1, 0.452, 0.225, 0.118, 0.061, 0.032, 0.018, 0.01],
    M: [1, 0.698, 0.498, 0.367, 0.273, 0.205, 0.156, 0.117, 0.086, 0.065, 0.048, 0.035, 0.025, 0.015, 0.01],
  };
  const TYPES = ['K', 'V', 'R', 'P', 'M'];
  const kept = (t, a) => (t === 1 ? 1 : (l => l[Math.min(a, l.length - 1)])(KEPT[TYPES[t]]));

  // ------------------------------------------------------------ hands, income, costs
  function income(vw) { // [seat][kind] chances in 36ths, and [seat][dice total][kind] cards; the robber's tile gives nothing
    const g = E.geo(vw), n = vw.n, avg = Array.from({ length: n }, () => [0, 0, 0, 0, 0]), by = Array.from({ length: n }, () => Array.from({ length: 13 }, () => [0, 0, 0, 0, 0]));
    for (let h = 0; h < g.HEXES.length; h++) { const r = vw.hexRes[h], k = vw.hexNum[h]; if (r < 0 || h === vw.robber || !k) continue; for (const v of g.hexVerts[h]) { const p = vw.vOwner[v]; if (p >= 0) { avg[p][r] += E.pips(k) * vw.vLevel[v]; by[p][k][r] += vw.vLevel[v]; } } }
    return { avg, by };
  }
  // rolls of the dice until seat p may build: 0 = now
  function rollsTo(vw, p) {
    const early = vw.phase === 'roll' || (vw.phase === 'robber' && vw.robberBack === 'roll') || (vw.phase === 'roads' && vw.roadsBack === 'roll') ? 1 : 0;
    return vw.phase === 'build' && p === vw.turn ? vw.n : (p - vw.turn + vw.n) % vw.n + early;
  }
  // the same with the extra building step of 5-6 players: [rolls, may it trade with the bank then]
  function soonest(vw, p) {
    const own = rollsTo(vw, p); if (!vw.rules.big) return [own, true];
    if (vw.phase === 'build') return vw.build.queue.includes(p) ? [0, false] : own === 1 ? [1, true] : [1, false];
    return own < vw.n && p === vw.turn ? [own, true] : [rollsTo(vw, vw.turn), false];
  }
  const pays = (h, cost, rate) => { let k = 0; for (let r = 0; r < 5; r++) { const x = h[r] - cost[r] + 1e-6; k += x < 0 ? x - 1e-6 : Math.floor(x / rate[r]); } return k >= -1e-6; };
  // hands seat p may hold: a part of a card = the chance of one more, each kind on its own -> [[chance, hand], ...]
  function hands(h) {
    let out = [[1, []]];
    for (let r = 0; r < 5; r++) { const lo = Math.floor(h[r] + 0.02), f = h[r] - lo; if (f < 0.02) out = out.map(([w, a]) => [w, a.concat(lo)]); else out = out.flatMap(([w, a]) => [[w * (1 - f), a.concat(lo)], [w * f, a.concat(lo + 1)]]); }
    return out;
  }
  const addRoads = (cost, k) => [cost[0] + k, cost[1] + k, cost[2], cost[3], cost[4]];
  // roads to each corner a town may go on (99 = no way), as in own-encode.js reach() but without its limit of 4
  function reach(vw, p) {
    const g = E.geo(vw), nV = g.V.length, d = new Uint8Array(nV).fill(99), q = [], O = vw.vOwner, R = vw.eOwner, at = (v, k) => { if (d[v] > k) { d[v] = k; q.push(v); } };
    for (let e = 0; e < R.length; e++) if (R[e] === p) for (const v of g.E[e].v) at(v, 0);
    for (let v = 0; v < nV; v++) if (O[v] === p) at(v, 0);
    for (let i = 0; i < q.length; i++) { const v = q[i]; if ((O[v] >= 0 && O[v] !== p) || d[v] >= 5) continue; for (const e of g.V[v].edges) if (R[e] < 0) { const [a, b] = g.E[e].v; at(a === v ? b : a, d[v] + 1); } }
    return d;
  }
  // what seat p can still build, and what it costs with the roads to get there (null = it can't)
  function plans(vw, p) {
    const g = E.geo(vw), O = vw.vOwner, L = vw.vLevel, d = reach(vw, p), left = E.roadsLeft(vw, p); let near = 99, towns = 0;
    for (let v = 0; v < O.length; v++) { if (O[v] === p && L[v] === 1) towns++; if (O[v] < 0 && d[v] < near && !g.V[v].adj.some(u => O[u] >= 0)) near = d[v]; }
    const cities = Math.min(towns, E.citiesLeft(vw, p));
    return { d, near, cities, town: E.settlesLeft(vw, p) > 0 && near <= Math.min(3, left) ? addRoads(C.settle, near) : null, city: cities > 0 ? C.city : null, road: left > 0 ? C.road : null, card: count(vw.deck) > 0 ? C.dev : null };
  }

  // ------------------------------------------------------------ unplayed cards: which they are, from what is left and how long each was held
  // -> [seat] { points: [chance of 0, 1, 2, ...], knights: expected, knight1: chance of one that may be played, cards: [[chance a type] a card] }
  // flat: how long they were held left out (only to measure what it adds)
  function cards(vw, me, m, flat) {
    const n = vw.n, P = vw.players, left = N.mixOf(vw).slice(), goal = vw.rules.vp;
    if (vw.stats) for (const s of vw.stats) TYPES.forEach((t, i) => { left[i] -= s.play[t] || 0; }); else P.forEach(Q => { left[0] -= Q.knights || 0; });
    for (const c of P[me].dev) left[TYPES.indexOf(c)]--;
    const rows = []; for (let p = 0; p < n; p++) if (p !== me) { const k = count(P[p].dev), ages = N.ages(m, p, k); for (let i = 0; i < k; i++) rows.push({ p, a: ages[i], w: TYPES.map((_, t) => Math.max(0, left[t]) * (flat ? 1 : kept(t, ages[i]))) }); }
    const deck = { size: count(vw.deck), w: left.map(c => Math.max(0, c)) };
    // made to fit: every card is one of the types, and each type is there as often as it is still missing
    const all = rows.map(r => ({ size: 1, w: r.w })).concat(deck.size ? [deck] : []);
    for (let it = 0; it < 12; it++) {
      for (const r of all) { const s = sum(r.w), k = s > 0 ? r.size / s : 0; for (let t = 0; t < 5; t++) r.w[t] *= k; }
      for (let t = 0; t < 5; t++) { let s = 0; for (const r of all) s += r.w[t]; const k = s > 0 ? Math.max(0, left[t]) / s : 0; for (const r of all) r.w[t] *= k; }
    }
    for (const r of all) { const s = sum(r.w), k = s > 0 ? r.size / s : 0; for (let t = 0; t < 5; t++) r.w[t] *= k; }
    return P.map((Q, p) => {
      if (p === me) { const v = Q.dev.filter(c => c === 'V').length, k = Q.dev.filter(c => c === 'K').length, points = Array(v + 1).fill(0); points[v] = 1; return { points, knights: k, knight1: E.playable(vw, me, 'K') > 0 ? 1 : 0, cards: [] }; }
      const mine = rows.filter(r => r.p === p), old = mine.slice().sort((a, b) => b.a - a.a).slice(0, mine.length - (rollsTo(vw, p) ? 0 : count(Q.fresh))); let points = [1], none = 1;
      for (const r of mine) { const x = r.w[1], y = points.concat(0); for (let i = y.length - 1; i >= 0; i--) y[i] = y[i] * (1 - x) + (i ? y[i - 1] * x : 0); points = y; }
      const most = Math.max(0, goal - 1 - E.publicVP(vw, p)); // with more it would have won already
      if (points.length > most + 1) points = points.slice(0, most + 1); const s = sum(points); points = s > 0 ? points.map(x => x / s) : [1];
      for (const r of old) none *= 1 - r.w[0];
      return { points, knights: mine.reduce((a, r) => a + r.w[0], 0), knight1: 1 - none, cards: mine.map(r => r.w) };
    });
  }

  // ------------------------------------------------------------ the next time a seat may build
  const NOTRADE = Array(5).fill(Infinity), DICE = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  // f(hand) for every hand seat p may have then, with its chance
  function then(h, inc, p, k, f) {
    const early = k > 1 ? h.map((c, r) => c + (k - 1) * inc.avg[p][r] / 36) : h;
    for (const [w, a] of hands(early)) { if (!k) { f(w, a); continue; } for (const s of DICE) { const g = inc.by[p][s], b = [a[0] + g[0], a[1] + g[1], a[2] + g[2], a[3] + g[3], a[4] + g[4]]; f(w * (s === 7 ? 6 : 6 - Math.abs(7 - s)) / 36, b); } }
  }
  // most points builds can bring with this hand: lists [points, cost], dearest last
  function bundles(vw, p, plan, roadsFor) {
    const l = [], put = (pts, t, c, L) => { const r = Math.max(t ? plan.near : 0, L ? roadsFor : 0); l.push([pts, addRoads([t, t, t, t + 2 * c, 3 * c], r)]); };
    for (let L = 0; L < (roadsFor < 5 ? 2 : 1); L++) for (let t = 0; t < (plan.town ? 2 : 1); t++) for (let c = 0; c <= Math.min(3, plan.cities); c++) if (L || t || c) put(2 * L + t + c, t, c, L);
    return l.sort((a, b) => b[0] - a[0]);
  }
  function encode(vw, me, sit, m, on) {
    const g = E.geo(vw), n = vw.n, nV = g.V.length, F = fieldsOf(on), out = new Uint8Array(size(n, nV, on)); if (vw.phase === 'setup' || vw.phase === 'over' || vw.x) return out;
    const has = {}; for (const k of GROUPS) has[k] = on.includes(k); const goal = vw.rules.vp, s = sit || {}, res = s.discard ? s.discard.res : vw.players[me].res, bank = s.discard ? vw.bank.map((c, r) => c + s.discard.back[r]) : vw.bank;
    const est = N.hands(vw, me, m, res, bank), inc = income(vw), dev = has.dev || has.win ? cards(vw, me, m) : null, arrive = [], q = x => Math.round(36 * x);
    let at = 0, f = 0; const put = v => { const r = F[f++][1]; out[at++] = v < 0 ? 0 : v > r - 1 ? r - 1 : Math.round(v); };
    for (let k = 0; k < n; k++) {
      const p = (me + k) % n, plan = plans(vw, p), rate = R5.map(r => E.rate(vw, p, r)), wait = rollsTo(vw, p), four = [plan.town, plan.city, plan.road, plan.card], [soon, trades] = soonest(vw, p), ownRate = trades ? rate : NOTRADE, one = soon === wait && trades; f = 0;
      const need = goal - (p === me ? E.vp(vw, me) : E.publicVP(vw, p)), army = W.knightsNeeded(vw, p) === 1 ? 2 : 0, hidden = p === me ? 0 : count(vw.players[p].dev);
      const close = has.win && need <= 5 + army + hidden, roadsFor = has.long || close ? (vw.longest.p === p ? 0 : W.roadsNeeded(vw, p, W.roadGoal(vw, p), 4)) : 99;
      const can = [0, 0, 0, 0], brings = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sets = close ? bundles(vw, p, plan, vw.longest.p === p ? 99 : roadsFor) : [];
      const build = (w, h) => { for (let i = 0; i < 4; i++) if (four[i] && pays(h, four[i], ownRate)) can[i] += w; };
      if (has.next && !one) then(est[p], inc, p, soon, build);
      if ((has.next && one) || close) then(est[p], inc, p, wait, (w, h) => {
        if (has.next && one) build(w, h);
        if (close) { let b = 0; for (const [pts, cost] of sets) if (pays(h, cost, rate)) { b = pts; break; } brings[b] += w; }
      });
      if (has.next) can.forEach(x => put(q(x)));
      if (has.win) {
        let win = 0; if (close) { const d = dev[p], pts = p === me ? [1] : d.points, kn = army ? d.knight1 : 0; for (let v = 0; v < pts.length; v++) for (const [a, w] of [[0, 1 - kn], [2, kn]]) if (w > 0) for (let b = 0; b < brings.length; b++) if (v + a + b >= need) win += pts[v] * w * brings[b]; }
        put(q(win));
      }
      if (has.dev) { const d = dev[p]; put(8 * d.points.reduce((a, x, i) => a + i * x, 0)); put(20 * (1 - d.points[0])); put(20 * (1 - d.points[0] - (d.points[1] || 0))); put(8 * d.knights); put(20 * d.knight1); }
      const later = c => (c ? until(est[p], inc.avg[p], c, rate, wait) : 40);
      if (has.turns) four.forEach(c => put(later(c)));
      if (has.long) { put(Math.min(7, roadsFor)); put(Math.min(5, W.knightsNeeded(vw, p))); put(cutOff(vw, p)); }
      if (has.race) { const by = [0, 1, 2, 3].map(j => later(E.settlesLeft(vw, p) > 0 && j <= E.roadsLeft(vw, p) ? addRoads(C.settle, j) : null)); arrive.push(v => (plan.d[v] < 4 ? by[plan.d[v]] : 40)); }
    }
    if (has.race) for (let v = 0; v < nV; v++) {
      if (vw.vOwner[v] >= 0 || g.V[v].adj.some(u => vw.vOwner[u] >= 0)) { at++; continue; }
      const a = arrive[0](v); if (a >= 40) { at++; continue; } let b = 40; for (let k = 1; k < n; k++) b = Math.min(b, arrive[k](v));
      const step = (x, l) => l.reduce((i, y) => i + (x >= y ? 1 : 0), 0); out[at++] = 1 + step(a, [1, 3, 6, 10, 16]) * 7 + (b >= 40 ? 6 : step(b - a, [-8, -3, 0, 3, 8]));
    }
    return out;
  }
  // rolls until the average income pays for it, trades counted in parts of a card; never before the seat may build; 40 = 40 or more
  function until(h, inc, cost, rate, wait) {
    const ok = t => { let k = 0; for (let r = 0; r < 5; r++) { const x = h[r] + t * inc[r] / 36 - cost[r]; k += x < 0 ? x : x / rate[r]; } return k >= -1e-9; };
    if (ok(wait)) return wait; let lo = wait, hi = 40; if (!ok(hi)) return 40; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (ok(k)) hi = k; else lo = k; } return hi;
  }
  // how much shorter the worst new town somebody else can reach with at most one more road would make p's longest road
  function cutOff(vw, p) {
    if (vw.roadLen[p] < 4) return 0; const g = E.geo(vw), O = vw.vOwner, R = vw.eOwner; let worst = 0; const near = [];
    for (let v = 0; v < O.length; v++) {
      if (O[v] >= 0 || g.V[v].edges.reduce((a, e) => a + (R[e] === p ? 1 : 0), 0) < 2 || g.V[v].adj.some(u => O[u] >= 0)) continue;
      for (let q = 0; q < vw.n; q++) if (q !== p && E.settlesLeft(vw, q) > 0 && (near[q] || (near[q] = reach(vw, q)))[v] <= 1) { const st = { ...vw, vOwner: O.slice() }; st.vOwner[v] = q; worst = Math.max(worst, vw.roadLen[p] - E.longestRoad(st, p)); break; }
    }
    return worst;
  }
  const api = { GROUPS, FIELDS, RACE, KEPT, TYPES, fieldsOf, schema, size, encode, income, rollsTo, soonest, hands, plans, cards, until, cutOff, bundles, pays };
  if (node) module.exports = api; else root.CatanOwnAids = api;
})(typeof window !== 'undefined' ? window : globalThis);
