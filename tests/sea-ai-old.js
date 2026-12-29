// FROZEN 2026-12-28 (commit 823e9a8): the first Islands computer, the opponent of tools/x/ck-arena.cjs --x sea and the
// yardstick for Easy and Medium (tests/x-sea-ai.test.js). Never change it. It registers nothing: call choose() yourself.
// Islands (`sea`): the computer player (Easy, Medium, Hard). It lists its plans (city, town here, town or find over there
// with so many roads or ships, longest route, card), gives each a value in points and the turns it takes with this hand and
// income, and works on the best one. It reads only what its seat may know: never hidden tiles, other hands or the deck.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../js/engine.js') : root.CatanEngine;
  const { GOLD, HIDDEN } = E.TILE, T = () => E.X.mods.sea.tools;
  const X = st => st.x.sea, scen = st => st.rules.x.sea.scenario, sum = E.sum;
  const add = (a, b, k) => a.map((c, r) => c + (k === undefined ? 1 : k) * b[r]);
  const ROAD = [1, 1, 0, 0, 0], SHIP = [1, 0, 1, 0, 0];
  const pick = (a, rng) => a[Math.floor(rng() * a.length) % a.length];

  // ------------------------------------------------------------ reading the table
  function look(st, p) {
    const g = E.geo(st), n = st.n, me = st.players[p], O = st.vOwner, inc = [0, 0, 0, 0, 0]; let gold = 0;
    for (let v = 0; v < O.length; v++) if (O[v] === p) for (const h of g.V[v].hexes) {
      if (E.blocked(st, h)) continue; const r = st.hexRes[h], x = E.pips(st.hexNum[h]) * st.vLevel[v] * n / 36;
      if (r >= 0) inc[r] += x; else if (r === GOLD) gold += x;
    }
    const vp = E.vp(st, p), goal = st.rules.vp, lead = Math.max(...st.players.map((_, i) => (i === p ? vp : E.publicVP(st, i))));
    const A = { st, p, g, n, me, hand: me.res, inc, gold, vp, goal, need: Math.max(1, goal - vp), turns: Math.max(1, 2.2 * (goal - lead)), rate: [0, 1, 2, 3, 4].map(r => E.rate(st, p, r)), lvl: me.level || 'medium' };
    A.pip = n / 36 * A.turns * 0.11; // what one dot is worth in points for the rest of the game
    A.w = inc.map(x => 0.85 + 0.6 / (1 + 2.5 * x)); // what I make little of is worth more
    return A;
  }
  /** Turns until `cost` can be paid from `hand`, with income and trades at the bank (0 = now). */
  function eta(A, cost, hand) {
    hand = hand || A.hand;
    for (let t = 0; t <= 40; t += t < 6 ? 0.5 : 2) {
      let short = 0, extra = A.gold * t;
      for (let r = 0; r < 5; r++) { const d = hand[r] + A.inc[r] * t - cost[r]; if (d < 0) short -= d; else extra += t ? d / A.rate[r] : Math.floor(d / A.rate[r]); }
      if (extra >= short - 1e-9) return t;
    }
    return 60;
  }
  function spot(A, v) { // what a town on corner v is worth beyond its point
    const { st, g } = A; let s = 0, kinds = 0;
    for (const h of g.V[v].hexes) { const r = st.hexRes[h], x = E.pips(st.hexNum[h]); if (r >= 0) { s += x * A.w[r]; if (A.inc[r] === 0 && x) kinds++; } else if (r === GOLD) s += x * 1.35; }
    s = (s + 1.5 * kinds) * A.pip;
    const pt = st.ports.find(q => g.E[q.e].v.includes(v));
    if (pt) { const r = E.RES.indexOf(pt.type); s += Math.min(1, A.turns / 15) * (r < 0 ? (A.rate[0] === 4 ? 0.35 : 0) : Math.min(0.9, 0.15 + 0.35 * A.inc[r])); }
    const W = X(st).wonder; if (W && !W.of[A.p] && (W.wall.includes(v) || W.bridge.includes(v))) s += 0.8;
    return s;
  }
  function bonus(st, p, v) { const D = X(st), r = T().regionAt(st, v); return D.each && r > 0 && !D.home[p].includes(r) && !D.got[p].includes(r) ? D.each : 0; }
  // steps over empty edges from p's own pieces to every corner: by road or by ship (a line changes kind only at an own town)
  function walk(st, p, ship, lifted) {
    const g = E.geo(st), D = X(st), O = st.vOwner, S = D.ship, coast = T().SC[scen(st)].coast, d = new Int8Array(g.V.length).fill(-1), from = new Int16Array(g.V.length).fill(-1), q = [];
    const mine = ship ? e => S[e] === p && e !== lifted : e => st.eOwner[e] === p;
    for (let v = 0; v < O.length; v++) if (O[v] === p || (O[v] < 0 && g.V[v].edges.some(mine))) { d[v] = 0; q.push(v); }
    const ok = e => st.eOwner[e] < 0 && (S[e] < 0 || e === lifted) && (ship ? E.seaEdge(st, e) && (!coast || coast(st, e)) && !(D.pirate >= 0 && g.E[e].hexes.includes(D.pirate)) : E.landEdge(st, e));
    for (let i = 0; i < q.length; i++) {
      const v = q[i]; if (d[v] >= 8 || (O[v] >= 0 && O[v] !== p)) continue;
      for (const e of g.V[v].edges) { const u = g.E[e].v[0] === v ? g.E[e].v[1] : g.E[e].v[0]; if (d[u] < 0 && e !== lifted && ok(e)) { d[u] = d[v] + 1; from[u] = e; q.push(u); } }
    }
    const path = v => { const out = []; while (d[v] > 0) { const e = from[v]; out.unshift(e); v = g.E[e].v[0] === v ? g.E[e].v[1] : g.E[e].v[0]; } return out; };
    return { d, path };
  }
  function rivals(st, p) { // how near the others are to every corner, over any empty edge
    const g = E.geo(st), S = X(st).ship, d = new Int8Array(g.V.length).fill(9), q = [];
    st.vOwner.forEach((o, v) => { if ((o >= 0 && o !== p) || (o < 0 && g.V[v].edges.some(e => (S[e] >= 0 && S[e] !== p) || (st.eOwner[e] >= 0 && st.eOwner[e] !== p)))) { d[v] = 0; q.push(v); } });
    for (const v of q) if (d[v] < 3) for (const e of g.V[v].edges) if (S[e] < 0 && st.eOwner[e] < 0) { const u = g.E[e].v[0] === v ? g.E[e].v[1] : g.E[e].v[0]; if (d[u] > d[v] + 1) { d[u] = d[v] + 1; q.push(u); } }
    return d;
  }
  const canTown = (st, p, v) => E.farEnough(st, v) && (!T().SC[scen(st)].town || T().SC[scen(st)].town(st, p, v, false));

  // ------------------------------------------------------------ plans
  // { kind, gain, pts, cost, step (the move to make first), stepCost, path, ship }
  function plansOf(A, opt) {
    const { st, p, g } = A, out = [], o = opt || {};
    const put = x => { x.turns = eta(A, x.cost); x.score = x.gain * Math.exp(-x.turns / 14) / (x.turns + 2); if (x.pts >= A.need) x.score += 20 / (x.turns + 1); out.push(x); };
    if (!o.only && E.left(st, p, 'city') > 0) st.vOwner.forEach((w, v) => {
      if (w !== p || !E.cityOk(st, p, v)) return; let s = 0;
      for (const h of g.V[v].hexes) { const r = st.hexRes[h], x = E.pips(st.hexNum[h]); s += r >= 0 ? x * A.w[r] : r === GOLD ? x * 1.35 : 0; }
      put({ kind: 'city', v, gain: 1 + s * A.pip + (E.left(st, p, 'settle') < 2 ? 0.6 : 0) + (X(st).wonder && !X(st).wonder.of[p] ? 0.6 : 0), pts: 1, cost: E.costOf(st, p, 'city'), step: { t: 'city', v } });
    });
    const roads = E.left(st, p, 'road'), ships = E.left(st, p, 'sea.ship'), W = [walk(st, p, false, o.lifted), walk(st, p, true, o.lifted)], near = rivals(st, p), towns = E.left(st, p, 'settle') > 0;
    A.W = W; const coast = st.vOwner.some((w, v) => w === p && g.V[v].edges.some(e => E.seaEdge(st, e)));
    const way = (v, x) => { // the cheaper way to corner v
      let best = null;
      W.forEach((w, i) => { const k = w.d[v]; if (k < 0 || k > (i ? ships + (o.lifted === undefined ? 0 : 1) : roads)) return; if (!best || k < best.k) best = { k, i, w }; });
      if (!best || best.k > 7) return;
      const path = best.w.path(v), one = best.i ? SHIP : ROAD;
      put(Object.assign(x, { path, ship: !!best.i, gain: x.gain * (near[v] <= best.k && best.k > 0 ? 0.65 : 1), cost: add(x.cost, one, path.length),
        step: path.length ? { t: best.i ? 'sea.ship' : 'road', e: path[0] } : x.step, stepCost: path.length ? one : x.cost }));
    };
    for (let v = 0; v < g.V.length; v++) {
      if (W[0].d[v] < 0 && W[1].d[v] < 0) continue;
      if (towns && canTown(st, p, v)) { const b = bonus(st, p, v); way(v, { kind: 'settle', v, gain: 1 + 1.4 * b + spot(A, v) + (!coast && g.V[v].edges.some(e => E.seaEdge(st, e)) ? 0.5 : 0), pts: 1 + b, cost: E.costOf(st, p, 'settle'), step: { t: 'settle', v } }); }
      const k = g.V[v].hexes.filter(h => st.hexRes[h] === HIDDEN).length;
      if (k) way(v, { kind: 'find', v, gain: (0.5 + 0.7 * k) * Math.min(1, A.turns / 8), pts: 0, cost: [0, 0, 0, 0, 0] });
    }
    const own = EXTRA[scen(st)]; if (own) own(A, put, way);
    if (!o.only) {
      if (E.left(st, p, 'dev') > 0) put({ kind: 'buy', gain: 0.62, pts: 0, cost: E.costOf(st, p, 'dev'), step: { t: 'buy' } });
      if (!T().SC[scen(st)].noRoute) routePlan(A, put, roads, ships);
    }
    return out.sort((a, b) => b.score - a.score);
  }
  // the scenarios' own plans
  const EXTRA = {
    tribe(A, put) {
      const Z = X(A.st).tribe; for (const [L, gain, pts] of [[Z.pts, 1.8, 1], [Z.cards, 1.1, 0], [Z.ports, 0.7, 0]]) for (const e of Object.keys(L)) toEdge(A, put, +e, { kind: 'token', gain, pts });
    },
    cloth(A, put, way) {
      const C = X(A.st).cloth; C.v.forEach((V, i) => {
        if (!V.left || C.link[A.p].includes(i)) return;
        way(V.at, { kind: 'cloth', v: V.at, gain: 0.9 + 1.1 * Math.min(V.left, E.pips(V.n) * A.pip / 0.11), pts: C.have[A.p] % 2, cost: [0, 0, 0, 0, 0] });
      });
    },
    wonders(A, put) {
      const W = X(A.st).wonder, l = W.lvl[A.p]; if (!W.of[A.p] || l > 3) return; const top = Math.max(...W.lvl.filter((_, i) => i !== A.p)), wins = l === 3 || (A.vp >= A.goal && l + 1 > top);
      put({ kind: 'wonder', gain: 1.4 + 0.5 * l + (A.vp >= A.goal ? 3 : 0), pts: wins ? A.need : 0, cost: E.costOf(A.st, A.p, 'sea.wonder'), step: { t: 'sea.wonder' } });
    },
    pirates(A, put) {
      const { st, p } = A, F = X(st).fleet; if (!F.lairs[p]) return; const a = T().ahead(st, p), late = A.vp >= A.goal ? 2 : 1;
      // more warships than the die may show, before the last ship makes contact
      const arms = F.war[p] + st.players[p].dev.filter(c => c === 'sea.war').length;
      if (a.edges.length && E.left(st, p, 'sea.ship') > 0) put({ kind: 'line', gain: (a.left === 1 && F.war[p] < 4 ? 0.1 : a.land ? 1.2 : 1.7) * late, pts: 0, cost: SHIP, path: [a.edges[0]], ship: true, step: { t: 'sea.ship', e: a.edges[0] } });
      if (arms < 6 && E.left(st, p, 'dev') > 0) put({ kind: 'buy', gain: 1.3 * late, pts: 0, cost: E.costOf(st, p, 'dev'), step: { t: 'buy' } });
    },
  };
  function toEdge(A, put, e, x) { // a ship laid on edge e brings something: the way there
    const { st, p, g } = A, w = A.W[1], D = X(st); let best = null; if (D.ship[e] >= 0 || (D.pirate >= 0 && g.E[e].hexes.includes(D.pirate))) return;
    for (const v of g.E[e].v) { if (w.d[v] < 0) continue; const P = w.path(v), path = P.includes(e) ? P : P.concat(e); if (!best || path.length < best.length) best = path; }
    if (best && best.length <= E.left(st, p, 'sea.ship')) put(Object.assign(x, { path: best, ship: true, cost: SHIP.map(c => c * best.length), stepCost: SHIP, step: { t: 'sea.ship', e: best[0] } }));
  }
  const without = (st, f) => { const D = X(st), c = Object.assign({}, st, { eOwner: st.eOwner.slice(), x: Object.assign({}, st.x, { sea: Object.assign({}, D, { ship: D.ship.slice() }) }) }); f(c, c.x.sea); return c; };
  function longer(A, e, ship) { // p's longest route with one more piece on edge e
    const c = A.copy || (A.copy = without(A.st, () => {})), L = ship ? c.x.sea.ship : c.eOwner; L[e] = A.p; const l = E.longestRoad(c, A.p); L[e] = -1; return l;
  }
  function routePlan(A, put, roads, ships) {
    const { st, p } = A, L = st.roadLen[p] || 0, held = st.longest.p === p, top = Math.max(0, ...st.roadLen.filter((_, i) => i !== p));
    if (held && top < L) return;
    const want = held ? 1 : Math.max(5, st.longest.p >= 0 ? st.longest.len + 1 : top + 1) - L; if (want < 1 || want > 3) return;
    const edges = [].concat(roads > 0 ? E.legalRoads(st, p).map(e => [e, false]) : [], ships > 0 ? T().shipEdges(st, p).map(e => [e, true]) : []);
    let best = null; for (const [e, ship] of edges) { const l = longer(A, e, ship); if (l > L && (!best || l > best.l)) best = { e, ship, l }; }
    if (!best) return;
    const one = best.ship ? SHIP : ROAD, k = Math.max(1, want - (best.l - L) + 1), pts = held ? 0 : 2;
    put({ kind: 'route', gain: held ? 0.8 : k === 1 ? 1.9 : 1.5, pts, cost: one.map(c => c * k), stepCost: one, path: [best.e], ship: best.ship, step: { t: best.ship ? 'sea.ship' : 'road', e: best.e } });
  }

  // ------------------------------------------------------------ getting the cards for a plan
  const pays = (hand, cost) => cost.every((c, r) => hand[r] >= c);
  function bankFor(A, cost, keep) { // one bank trade on the way to `cost`, if all the trades it takes are possible now
    const { st, hand } = A, miss = cost.map((c, r) => Math.max(0, c - hand[r])), need = sum(miss); if (!need) return null;
    const spare = hand.map((c, r) => Math.max(0, c - Math.max(cost[r], keep ? keep[r] : 0)));
    let could = 0, give = -1; for (let r = 0; r < 5; r++) { could += Math.floor(spare[r] / A.rate[r]); if (spare[r] >= A.rate[r] && (give < 0 || A.rate[r] < A.rate[give] || (A.rate[r] === A.rate[give] && spare[r] > spare[give]))) give = r; }
    const get = miss.findIndex((m, r) => m > 0 && st.bank[r] > 0);
    return could >= need && give >= 0 && get >= 0 && miss.every((m, r) => st.bank[r] >= m) ? { t: 'bank', give, get } : null;
  }
  function offerFor(A, cost, all) {
    const { st, p, hand } = A; if (st.offers >= (A.lvl === 'hard' ? 2 : 1) || E.can(st, p, 'offer') !== true) return null;
    const miss = cost.map((c, r) => Math.max(0, c - hand[r])); if (sum(miss) < 1 || sum(miss) > 2) return null;
    if (!st.players.some((Q, i) => i !== p && Q.kind !== 'none' && sum(Q.res) > 0)) return null;
    const get = [0, 0, 0, 0, 0]; get[miss.findIndex(m => m)] = 1;
    const spare = hand.slice(0, 5).map((c, r) => c - Math.max(cost[r], all[r])), R = [0, 1, 2, 3, 4].filter(r => spare[r] > 0 && !miss[r]).sort((a, b) => spare[b] - spare[a]);
    for (const c of [1, 2]) for (const r of R) { if (spare[r] < c) continue; const give = [0, 0, 0, 0, 0]; give[r] = c; if (!(st.offered || []).includes(E.offerKey(give, get))) return { t: 'offer', give, get }; }
    return null;
  }

  // ------------------------------------------------------------ the turn
  function cardMove(A, best) {
    const { st, p } = A; if (st.devUsed || E.can(st, p, 'play') !== true) return null;
    const has = k => E.playable(st, p, k) > 0, P = st.players[p];
    if (has('K')) {
      const army = P.knights + 1 >= 3 && P.knights + 1 > st.army.size && st.army.p !== p, stuck = (E.geo(st).hexVerts[st.robber] || []).some(v => st.vOwner[v] === p);
      if (A.lvl === 'hard' || army || stuck) return { t: 'play', card: 'K' };
    }
    const F = X(st).fleet; if (F && F.lairs[p] && has('sea.war') && F.war[p] < F.line[p].length) return { t: 'play', card: 'sea.war' };
    if (st.phase !== 'main' || !best) return null;
    if (has('R') && best.path && best.path.length >= 1 && (best.path.length >= 2 || best.kind === 'route' || A.turns < 8) && E.left(st, p, best.ship ? 'sea.ship' : 'road') > 0) return { t: 'play', card: 'R' };
    const cost = best.stepCost || best.cost, miss = cost.map((c, r) => Math.max(0, c - A.hand[r]));
    if (has('P')) {
      const rs = []; for (const m of [miss, best.cost.map((c, r) => Math.max(0, c - A.hand[r]))]) m.forEach((c, r) => { for (let i = rs.filter(x => x === r).length; i < c && rs.length < 2; i++) rs.push(r); });
      while (rs.length && rs.length < 2) rs.push(A.w.indexOf(Math.max(...A.w)));
      if (sum(miss) <= 2 && rs.length === 2 && rs.every(r => st.bank[r] >= rs.filter(x => x === r).length)) return { t: 'play', card: 'P', r1: rs[0], r2: rs[1] };
    }
    if (has('M') && A.lvl !== 'easy' && st.players.reduce((a, Q, i) => a + (i === p ? 0 : sum(Q.res)), 0) >= 9) {
      const left = best.cost.map((c, r) => c - A.hand[r]); let r = left.indexOf(Math.max(...left)); if (left[r] <= 0) r = A.w.indexOf(Math.max(...A.w)); return { t: 'play', card: 'M', r1: r };
    }
    return null;
  }
  function moveShip(A, best) { // Hard: a ship that leads nowhere goes to the front of the line to the goal
    const { st, p } = A; if (!best || !best.ship || !best.path || !best.path.length) return null;
    const len = st.roadLen[p] || 0, keep = st.longest.p === p || len >= 5;
    for (const from of T().movable(st, p)) {
      const w = walk(st, p, true, from), end = best.v !== undefined ? best.v : null; if (end === null || w.d[end] < 0 || w.d[end] > best.path.length) continue;
      const to = w.path(end)[0]; if (to === undefined || T().shipWhy(st, p, to, from)) continue;
      if (keep && E.longestRoad(without(st, (c, D) => { D.ship[from] = -1; D.ship[to] = p; }), p) < len) continue;
      return { t: 'sea.move', from, to };
    }
    return null;
  }
  function turn(A, rng) {
    const { st, p, hand, lvl } = A, main = st.phase === 'main', free = main ? T().claims(st, p) : [];
    if (free.length) return { t: 'sea.claim', w: free.map(w => [w, eta(A, T().WONDERS[w].cost.map(c => 2 * c), [0, 0, 0, 0, 0])]).sort((a, b) => a[1] - b[1])[0][0] };
    const L = plansOf(A).filter(x => x.turns < 60);
    if (!L.length) return main ? cardMove(A, null) || { t: 'end' } : { t: 'end' };
    if (lvl === 'medium') { L.forEach(x => { x.score *= 0.9 + 0.2 * noise(st, x); }); L.sort((a, b) => b.score - a.score); }
    let best = L[0];
    if (lvl === 'easy') { best = L.filter(x => x.pts >= A.need && x.turns === 0)[0] || pick(L.slice(0, 5), rng); if (rng() < 0.1) return { t: 'end' }; }
    if (main) { const c = cardMove(A, best); if (c) return c; }
    const cost = x => x.stepCost || x.cost;
    if (main && lvl === 'hard') { const m = moveShip(A, best); if (m) return m; }
    if (pays(hand, cost(best))) return best.step;
    if (main) {
      const b = bankFor(A, cost(best), best.cost) || (best.stepCost && (sum(hand) > 7 || best.turns === 0) ? bankFor(A, cost(best)) : null);
      const o = lvl !== 'easy' && offerFor(A, cost(best), best.cost); if (o && (!b || lvl === 'hard')) return o; if (b) return b;
    }
    // something else that doesn't make the best plan wait, or anything rather than losing half the hand to a 7
    const full = sum(hand) > E.handLimit(st, p);
    for (const x of L) if (x !== best && pays(hand, cost(x)) && (full || eta(A, best.cost, add(hand, cost(x), -1)) <= best.turns + (lvl === 'easy' ? 6 : 0.5))) return x.step;
    if (main && full) for (const x of L) { const b = bankFor(A, cost(x)); if (b) return b; }
    if (main && lvl === 'hard' && sum(hand) >= 6) { const buy = L.find(x => x.kind === 'buy' && x.turns === 0); if (buy && eta(A, best.cost, add(hand, buy.cost, -1)) <= best.turns + 1.5 && pays(hand, buy.cost)) return buy.step; }
    return { t: 'end' };
  }
  // Medium isn't sure of its plans; the same doubt all turn long, so that it doesn't change its mind with every card
  function noise(st, x) { let a = (st.turns * 131 + st.turn * 17 + (x.v || 0) * 7 + x.kind.length * 1009) | 0; a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a ^= a >>> 12; return ((a >>> 0) % 1000) / 1000; }

  // ------------------------------------------------------------ setup, free pieces, gold, robber or pirate
  function setupTown(next, st, p, rng) {
    const S = T().SC[scen(st)], g = E.geo(st), L = E.setupSpots(st), lvl = st.players[p].level;
    if (lvl === 'easy') { const m = next(); return m && L.includes(m.v) ? m : { t: 'settle', v: pick(L, rng) }; }
    const own = st.vOwner.map((o, v) => (o === p ? v : -1)).filter(v => v >= 0), last = st.order.slice(st.step + 1).indexOf(p) < 0;
    const sea = v => g.V[v].edges.some(e => E.seaEdge(st, e)), sail = S.each > 0 || S.sail;
    const tot = [0, 0, 0, 0, 0]; st.hexRes.forEach((r, h) => { if (r >= 0) tot[r] += E.pips(st.hexNum[h]); });
    const avg = sum(tot) / 5, w = tot.map((x, r) => [1, 1, 0.9, 1.05, 1][r] * Math.sqrt(avg / Math.max(3, x)));
    const port = v => st.ports.find(q => g.E[q.e].v.includes(v)), pips = V => { const a = [0, 0, 0, 0, 0, 0]; for (const v of V) for (const h of g.V[v].hexes) { const r = st.hexRes[h]; if (r >= 0) a[r] += E.pips(st.hexNum[h]); else if (r === GOLD) a[5] += E.pips(st.hexNum[h]); } return a; };
    // what these start towns are worth together: dots, different kinds, harbours, one of them able to sail
    const val = V => {
      const a = pips(V); let s = a[5] * 1.35, kinds = 0;
      for (let r = 0; r < 5; r++) { s += w[r] * (a[r] <= 7 ? a[r] : 7 + 0.7 * (a[r] - 7)); if (a[r]) kinds++; }
      s += 2 * kinds + (kinds === 5 ? 1 : 0); for (const v of V) { const q = port(v); if (q) s += q.type === 'any' ? 1.2 : Math.min(3.5, 0.25 * a[E.RES.indexOf(q.type)]); }
      return s + (sail && V.some(sea) ? 4 : 0);
    };
    const one = L.map(v => ({ v, s: val(own.concat(v)) })).sort((x, y) => y.s - x.s); if (lvl === 'medium') return { t: 'settle', v: pick(one.slice(0, 2), rng).v };
    if (last || lvl !== 'hard') return { t: 'settle', v: one[0].v };
    // Hard: which first town leaves the best pair, when the others take the best corners before my next turn?
    const between = st.order.slice(st.step + 1, st.order.indexOf(p, st.step + 1)).length; let best = one[0].v, bs = -1;
    for (const c of one.slice(0, 10)) {
      const gone = new Set([c.v, ...g.V[c.v].adj]); let k = 0, s = 0;
      for (const x of one) { if (k >= between) break; if (gone.has(x.v)) continue; k++; gone.add(x.v); g.V[x.v].adj.forEach(u => gone.add(u)); }
      for (const x of one) if (!gone.has(x.v)) s = Math.max(s, val(own.concat(c.v, x.v)));
      if (s > bs) { bs = s; best = c.v; }
    }
    return { t: 'settle', v: best };
  }
  function firstPiece(st, p, rng) { // the piece beside a new start town: where does it lead?
    const L = E.legal(st, p).filter(m => m.e !== undefined), lvl = st.players[p].level; if (lvl === 'easy') return pick(L, rng);
    let best = L[0], bs = -1;
    for (const m of L) {
      const ship = m.t === 'sea.ship', c = without(st, (s, D) => { if (ship) D.ship[m.e] = p; else s.eOwner[m.e] = p; }), A = look(c, p); c.sub = 'settle';
      const g = A.g, far = g.E[m.e].v[0] === st.lastV ? g.E[m.e].v[1] : g.E[m.e].v[0], w = walk(c, p, ship), near = rivals(st, p); let s = 0;
      for (let v = 0; v < g.V.length; v++) { // only what lies beyond this piece
        if (w.d[v] < 0 || w.d[v] > 4 || v === st.lastV || g.V[st.lastV].adj.includes(v) && v !== far) continue;
        const path = w.path(v), first = path.length ? g.E[path[0]].v : [v]; if (!first.includes(far)) continue;
        const k = path.length, hid = g.V[v].hexes.filter(h => st.hexRes[h] === HIDDEN).length;
        const val = Math.max(canTown(c, p, v) ? 1 + bonus(st, p, v) * 1.3 + spot(A, v) : 0, hid ? 0.6 + 0.6 * hid : 0) * (near[v] <= k ? 0.6 : 1); s = Math.max(s, val / (k + 2));
      }
      if (ship) s += lead(st, far);
      if (s > bs) { bs = s; best = m; }
    }
    return best;
  }
  function lead(st, from) { // how near a first ship brings the villages or the tribe's edges
    const D = X(st), g = E.geo(st), goal = new Set(D.cloth ? D.cloth.v.map(V => V.at) : D.tribe ? [].concat(...[D.tribe.pts, D.tribe.cards].map(L => [].concat(...Object.keys(L).map(e => g.E[e].v)))) : []); if (!goal.size) return 0;
    const d = { [from]: 0 }, q = [from]; for (const v of q) { if (goal.has(v)) return 2 / (d[v] + 2); for (const e of g.V[v].edges) { const u = g.E[e].v[0] === v ? g.E[e].v[1] : g.E[e].v[0]; if (!(u in d) && E.seaEdge(st, e)) { d[u] = d[v] + 1; q.push(u); } } } return 0;
  }
  function freePiece(st, p, rng) {
    const legal = E.legal(st, p), L = legal.filter(m => m.t === 'road' || m.t === 'sea.ship'); if (!L.length) return { t: 'stop' };
    const A = look(st, p), ok = x => x.path && x.path.length && L.some(m => m.t === x.step.t && m.e === x.step.e);
    if (A.lvl === 'easy' && rng() < 0.4) return pick(L, rng);
    const P = plansOf(A).filter(ok).sort((a, b) => b.gain / (Math.max(0, b.path.length - st.freeRoads) + 1.5) - a.gain / (Math.max(0, a.path.length - st.freeRoads) + 1.5));
    if (P.length) return P[0].step;
    return L.slice().sort((a, b) => longer(A, b.e, b.t !== 'road') - longer(A, a.e, a.t !== 'road'))[0];
  }
  function goldPick(st, p) {
    const A = look(st, p), can = [0, 1, 2, 3, 4].filter(r => st.bank[r] > 0), best = plansOf(A)[0];
    const val = r => { const h = A.hand.slice(); h[r]++; const c = best ? best.stepCost || best.cost : [0, 0, 0, 0, 0]; return (best ? -eta(A, best.cost, h) * 3 : 0) + (best && A.hand[r] < best.cost[r] ? 1 : 0) + (A.hand[r] < c[r] ? 1 : 0) - A.inc[r] * 0.3; };
    return { t: 'sea.gold', r: can.sort((a, b) => val(b) - val(a) || a - b)[0] };
  }
  function robber(next, st, p) {
    const A = look(st, p), { g } = A, R = E.robberHexes(st, p), V = T().pirateHexes(st, p), w = o => { const v = E.publicVP(st, o); return 0.5 + 0.15 * v + (v >= A.goal - 3 ? 1.2 : 0); };
    if (A.lvl === 'easy' && R.length) { const m = next(); if (m) return m; }
    const steal = (L, has) => { let from = -1, s = 0; for (const o of L) { const x = 1.3 * w(o) * Math.min(1, 0.4 + 0.1 * has(o)); if (x > s) { s = x; from = o; } } return { from, s }; };
    const cards = o => sum(st.players[o].res); let best = null, bs = -1e9;
    for (const h of R) {
      const x = st.hexRes[h], pv = x >= 0 ? E.pips(st.hexNum[h]) : x === GOLD ? 1.35 * E.pips(st.hexNum[h]) : 0; let s = 0;
      for (const v of g.hexVerts[h]) { const o = st.vOwner[v]; if (o >= 0) s += (o === p ? -3 : w(o)) * pv * st.vLevel[v] * 0.25; }
      const f = steal(E.victims(st, p, h), cards); s += f.s; if (s > bs) { bs = s; best = { t: 'robber', h, from: f.from }; }
    }
    const D = X(st), stuck = D.pirate >= 0 && T().shipsOf(st, p).some(e => g.E[e].hexes.includes(D.pirate)) ? 0.8 : 0;
    for (const h of V) {
      let s = stuck; const L = T().pirateVictims(st, p, h), f = steal(L, o => cards(o) + (D.cloth ? D.cloth.have[o] : 0)); s += f.s;
      if (h >= 0) g.hexVerts[h].forEach((v, i) => { const o = D.ship[E.edgeOf(g, h, i)]; if (o === p) s -= 0.6; else if (o >= 0 && g.E[E.edgeOf(g, h, i)].v.some(u => st.vOwner[u] !== o && g.V[u].edges.filter(e => D.ship[e] === o).length === 1)) s += 0.35 * w(o); });
      if (s > bs) { bs = s; best = { t: 'sea.pirate', h, from: f.from }; if (D.cloth && f.from >= 0 && (D.cloth.have[f.from] > 0 && (A.lvl === 'hard' || !cards(f.from)))) best.cloth = 1; }
    }
    return best || next();
  }

  if (node) module.exports = {
    choose(next, st, p, rng) {
      switch (st.phase) {
        case 'setup': return st.sub === 'settle' ? setupTown(next, st, p, rng) : firstPiece(st, p, rng);
        case 'sea.gold': return goldPick(st, p);
        case 'robber': return robber(next, st, p);
        case 'roads': return freePiece(st, p, rng);
        case 'roll': { const A = look(st, p); return (A.lvl !== 'easy' && cardMove(A, null)) || (E.can(st, p, 'roll') === true ? { t: 'roll' } : next()); }
        case 'main': case 'build': return turn(look(st, p), rng);
      }
      return (OWN[st.phase] || (() => next()))(st, p, rng);
    },
    plansOf, look, // for tests
  };
  const OWN = { // answers in the scenarios' own phases
    'sea.port'(st, p, rng) { const L = E.legal(st, p), A = look(st, p), val = m => { const r = E.RES.indexOf(m.type); return r < 0 ? (A.rate[0] === 4 ? 1.2 : 0) : A.inc[r]; }; return A.lvl === 'easy' ? pick(L, rng) : L.sort((a, b) => val(b) - val(a) || a.e - b.e)[0]; },
    'sea.take'(st, p, rng) { const L = E.legal(st, p).filter(m => m.from >= 0), val = m => sum(st.players[m.from].res) + 2 * E.publicVP(st, m.from); return st.players[p].level === 'easy' ? pick(L, rng) : L.sort((a, b) => val(b) - val(a))[0]; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
