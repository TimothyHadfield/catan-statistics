// Islands (`sea`): the computer player (Easy, Medium, Hard). It lists its plans (city, town here, town or find over there
// with so many roads or ships, longest route, card), gives each a value in points and the turns it takes with this hand and
// income, and works on the best one. It reads only what its seat may know: never hidden tiles, other hands or the deck.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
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

  // ============================================================ Hard: a small net that judges a position, and a search over the turn
  // lookH() is what the seat may know, as a state moves can be tried on; feats() describes it in numbers that mean the same on every
  // map (dots, distances, points; never a tile or corner number). The net was trained on the results of the computer's own games
  // (tools/x/ck-data.cjs --x sea, ck-train.cjs): its answer rises with the chance that p wins. turnH() tries whole turns, move after
  // move on copies, and plays the first move of the best one.
  const H = { W: 4, D: 6, MAX: 40, EPS: 0.004, OFF: 0.03, ACC: 0.07, LEAD: 0.2, MAXOFF: 2, SETUP: 1, S1: 7, MOVES: 2 };
  const PIP = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1], SEA = E.TILE.SEA, MAPIDS = ['shores', 'four', 'fog', 'desert', 'world', 'tribe', 'cloth', 'wonders', 'pirates'];
  const PB = { wood: 1, brick: 2, sheep: 4, wheat: 8, ore: 16, any: 32 }, CARDS = ['K', 'V', 'R', 'P', 'M'], clip = (x, a) => Math.max(-a, Math.min(a, x));
  function lookH(st, p) {
    const g = E.xShow(E.view(Object.assign({}, st, { hist: undefined, histVp: undefined, stats: undefined, log: [] })), E.xMine(st, p)), P = g.players[p], M = st.players[p], D = X(g);
    P.res = M.res.slice(); P.dev = M.dev.slice(); P.fresh = M.fresh.slice(); P.vpCards = M.vpCards; g.stats = g.hist = g.histVp = null; g.seed = 1;
    const war = D.fleet ? 'sea.war' : 'K'; g.deck = Array(st.deck.length).fill(war); D.hid = null; // a card nobody has seen counts as a knight, the most common one
    if (D.tribe) { const o = {}; Object.keys(st.x.sea.tribe.cards).forEach(e => { o[e] = 'K'; }); D.tribe.cards = o; }
    return g;
  }
  const lists = L => L.map(a => (Array.isArray(a) ? a.slice() : a));
  function cloneSea(D) {
    const c = { ...D, ship: D.ship.slice(), built: D.built.slice(), home: lists(D.home), got: lists(D.got) };
    if (D.tribe) c.tribe = { ...D.tribe, pts: { ...D.tribe.pts }, cards: { ...D.tribe.cards }, ports: { ...D.tribe.ports }, held: lists(D.tribe.held), vp: D.tribe.vp.slice() };
    if (D.cloth) c.cloth = { ...D.cloth, v: D.cloth.v.map(V => ({ ...V })), have: D.cloth.have.slice(), link: lists(D.cloth.link) };
    if (D.wonder) c.wonder = { ...D.wonder, of: D.wonder.of.slice(), lvl: D.wonder.lvl.slice() };
    if (D.fleet) c.fleet = { ...D.fleet, line: lists(D.fleet.line), war: D.fleet.war.slice(), lairs: D.fleet.lairs.slice() };
    return c;
  }
  function clone(g) { // (hexRes and hexNum are shared: nothing is turned over in these copies)
    return { ...g, players: g.players.map(Q => ({ ...Q, res: Array.isArray(Q.res) ? Q.res.slice() : Q.res, dev: Array.isArray(Q.dev) ? Q.dev.slice() : Q.dev, fresh: Array.isArray(Q.fresh) ? Q.fresh.slice() : Q.fresh })),
      vOwner: g.vOwner.slice(), vLevel: g.vLevel.slice(), eOwner: g.eOwner.slice(), bank: g.bank.slice(), deck: g.deck.slice(), ports: g.ports.slice(), longest: { ...g.longest }, army: { ...g.army }, roadLen: g.roadLen.slice(), log: [], offered: (g.offered || []).slice(), build: null, discard: null,
      x: { ...g.x, ask: [], at: [], sea: cloneSea(X(g)) } };
  }
  function after(g, p, ...moves) { // a copy after p's moves, as if it were p's own turn; null if one isn't legal
    let c = clone(g); c.phase = 'main'; c.turn = p; try { for (const m of moves) { if (c.phase !== 'main') return c.phase === 'over' ? c : null; c = E.apply(c, p, m); } } catch (e) { return null; } return c;
  }

  // ------------------------------------------------------------ the table in numbers
  // what the tiles alone say, kept as long as they stay the same: dots and kinds of tile at a corner, water and land edges
  const BOARDS = new WeakMap();
  function boardOf(g) {
    const R = g.hexRes; let hid = 0; for (let h = 0; h < R.length; h++) if (R[h] === HIDDEN) hid++;
    let S = BOARDS.get(R); if (S && S.hid === hid) return S; const B = E.tables(E.geo(g)), geo = E.geo(g), W = B.W;
    S = { hid, B, spot: new Float64Array(B.nV), land: new Uint8Array(B.nV), nh: new Uint8Array(B.nV), sea: new Uint8Array(B.nE), road: new Uint8Array(B.nE), region: new Int8Array(B.nV) }; const reg = X(g).region;
    for (let v = 0; v < B.nV; v++) for (let j = v * W; j < v * W + W; j++) { const h = B.hexes[j]; if (h < 0) break; const r = R[h]; if (r === HIDDEN) S.nh[v]++; else if (r !== SEA) S.land[v] = 1; if (r >= 0) S.spot[v] += PIP[g.hexNum[h]]; else if (r === GOLD) S.spot[v] += 1.3 * PIP[g.hexNum[h]]; if (reg[h] > S.region[v]) S.region[v] = reg[h]; }
    const coast = T().SC[scen(g)].coast; for (let e = 0; e < B.nE; e++) { const L = geo.E[e].hexes; let w = L.length === 1, l = false; for (const h of L) if (R[h] === SEA) w = true; else if (R[h] !== HIDDEN) l = true; S.sea[e] = w && (!coast || coast(g, e)) ? 1 : 0; S.road[e] = l ? 1 : 0; }
    BOARDS.set(R, S); return S;
  }
  const NV = 260, Z = { town: new Int8Array(8), city: new Int8Array(8), road: new Int8Array(8), ship: new Int8Array(8), prod: new Float64Array(40), gold: new Float64Array(8), blk: new Float64Array(8), cover: new Int32Array(8), port: new Uint8Array(8), vp: new Int16Array(8), dr: new Int8Array(NV), ds: new Int8Array(NV), opp: new Int8Array(NV) };
  function scan(g, S) {
    const n = g.players.length, D = X(g), B = S.B, W = B.W; for (const k of ['town', 'city', 'road', 'ship', 'prod', 'gold', 'blk', 'cover', 'port']) Z[k].fill(0);
    for (let v = 0; v < B.nV; v++) { const o = g.vOwner[v]; if (o < 0) continue; const l = g.vLevel[v]; if (l === 2) Z.city[o]++; else Z.town[o]++; for (let j = v * W; j < v * W + W; j++) { const h = B.hexes[j]; if (h < 0) break; const r = g.hexRes[h], x = PIP[g.hexNum[h]] * l; if (!x || (r < 0 && r !== GOLD)) continue; if (h === g.robber) { Z.blk[o] += x; continue; } Z.cover[o] |= 1 << g.hexNum[h]; if (r < 0) Z.gold[o] += x; else Z.prod[o * 5 + r] += x; } }
    for (let e = 0; e < B.nE; e++) { if (g.eOwner[e] >= 0) Z.road[g.eOwner[e]]++; if (D.ship[e] >= 0) Z.ship[D.ship[e]]++; }
    for (const pt of g.ports) { const m = PB[pt.type]; for (let i = 2 * pt.e; i < 2 * pt.e + 2; i++) { const o = g.vOwner[B.ends[i]]; if (o >= 0) Z.port[o] |= m; } }
    for (let q = 0; q < n; q++) Z.vp[q] = Z.town[q] + 2 * Z.city[q] + (g.longest.p === q ? 2 : 0) + (g.army.p === q ? 2 : 0) + D.each * D.got[q].length + (D.tribe ? D.tribe.vp[q] : 0) + (D.cloth ? D.cloth.have[q] >> 1 : 0);
  }
  const Q0 = new Int16Array(NV);
  // steps from p's pieces to every corner over empty edges, by road (ship = false) or by ship, up to `max`; 9 = further
  function stepsOut(g, S, p, d, ship, max) {
    const B = S.B, { W, edges, ends, nV, nE } = B, O = g.vOwner, R = g.eOwner, F = X(g).ship, own = ship ? F : R, ok = ship ? S.sea : S.road, pir = ship ? X(g).pirate : -1, geo = pir >= 0 ? E.geo(g) : null; let k = 0; d.fill(9);
    for (let v = 0; v < nV; v++) if (O[v] === p) { d[v] = 0; Q0[k++] = v; }
    for (let e = 0; e < nE; e++) if (own[e] === p) for (let i = 2 * e; i < 2 * e + 2; i++) { const v = ends[i]; if (d[v] === 9 && O[v] < 0) { d[v] = 0; Q0[k++] = v; } }
    for (let i = 0; i < k; i++) { const v = Q0[i], dv = d[v]; if (dv >= max) break; if (O[v] >= 0 && O[v] !== p) continue; for (let j = v * W; j < v * W + W; j++) { const e = edges[j]; if (e < 0 || !ok[e] || R[e] >= 0 || F[e] >= 0 || (geo && geo.E[e].hexes.includes(pir))) continue; const u = ends[2 * e] === v ? ends[2 * e + 1] : ends[2 * e]; if (d[u] > dv + 1) { d[u] = dv + 1; Q0[k++] = u; } } }
  }
  function othersOut(g, S, p, d) { // the same for everybody but p, by any way, up to 3
    const B = S.B, { W, edges, ends, nV, nE } = B, O = g.vOwner, R = g.eOwner, F = X(g).ship; let k = 0; d.fill(9);
    for (let v = 0; v < nV; v++) if (O[v] >= 0 && O[v] !== p) { d[v] = 0; Q0[k++] = v; }
    for (let e = 0; e < nE; e++) if ((R[e] >= 0 && R[e] !== p) || (F[e] >= 0 && F[e] !== p)) for (let i = 2 * e; i < 2 * e + 2; i++) { const v = ends[i]; if (d[v] === 9 && O[v] < 0) { d[v] = 0; Q0[k++] = v; } }
    for (let i = 0; i < k; i++) { const v = Q0[i], dv = d[v]; if (dv >= 3) break; if (O[v] === p) continue; for (let j = v * W; j < v * W + W; j++) { const e = edges[j]; if (e < 0 || !(S.sea[e] || S.road[e]) || R[e] >= 0 || F[e] >= 0) continue; const u = ends[2 * e] === v ? ends[2 * e + 1] : ends[2 * e]; if (d[u] > dv + 1) { d[u] = dv + 1; Q0[k++] = u; } } }
  }
  function openAt(g, S, v) { const B = S.B; if (g.vOwner[v] >= 0 || !S.land[v]) return false; for (let j = v * B.W; j < v * B.W + B.W; j++) if (B.adj[j] >= 0 && g.vOwner[B.adj[j]] >= 0) return false; return true; }
  const COSTS = { city: [0, 0, 0, 2, 3], settle: [1, 1, 1, 1, 0], road: ROAD, ship: SHIP, dev: [0, 0, 1, 1, 1] };
  let F = new Float64Array(400), fi = 0; const put = x => { F[fi++] = x; }, RATE = new Int8Array(5);
  function reachFor(cost, res, ok) { // how far the hand is from it: cards missing, and what is still missing after bank trades
    if (!ok) { put(1); put(1); put(0); return; }
    let all = 0, miss = 0, tr = 0; for (let r = 0; r < 5; r++) { const c = cost[r]; all += c; if (res[r] < c) miss += c - res[r]; else tr += Math.floor((res[r] - c) / RATE[r]); }
    put(miss / all); put(Math.max(0, miss - tr) / all); put(miss <= tr ? 1 : 0);
  }
  const nearE = (B, d, L) => { let b = 9; for (const e of L) { const x = Math.min(d[B.ends[2 * e]], d[B.ends[2 * e + 1]]); if (x < b) b = x; } return b; }, close = d => Math.max(0, 1 - d / 6);
  const towns5 = (g, q) => 5 + (X(g).fleet && X(g).fleet.lairs[q] === 0 && g.vLevel[X(g).fleet.fort[q]] === 1 ? 1 : 0);
  const linked = (C, q) => { let s = 0; for (const i of C.link[q]) if (C.v[i].left > 0 || C.pool > 0) s += PIP[C.v[i].n]; return s; };
  const AHEAD = new Map(); // Pirate islands: q's way to the fortress, kept while the pieces stay the same
  function aheadH(g, q) {
    const D = X(g), F = D.fleet, S = boardOf(g); if (!S.wetE) { const V = new Set(); S.wetE = g.eOwner.map((_, e) => e).filter(e => E.seaEdge(g, e)); S.wetE.forEach(e => E.geo(g).E[e].v.forEach(v => V.add(v))); S.wetV = [...V]; }
    let a = q + 1, b = q + 7; const mix = (L, I) => { for (let i = 0; i < I.length; i++) { const x = L[I[i]]; a = Math.imul(a ^ (x + 2), 0x01000193); b = Math.imul(b + x + 3, 0x5bd1e995) ^ (b >>> 13); } }; mix(D.ship, S.wetE); mix(g.eOwner, S.wetE); mix(g.vOwner, S.wetV); mix(F.line[q], F.line[q].map((_, i) => i));
    const key = (a >>> 0) * 2097152 + (b >>> 11); let x = AHEAD.get(key); if (!x) { x = T().ahead(g, q); if (AHEAD.size > 4000) AHEAD.clear(); AHEAD.set(key, x); } return x;
  }
  const NF = 230, ISL = new Float64Array(6), DOT = new Float64Array(6), MINP = [0, 11, 9, 7, 5, 3, 1];
  // what seat p may know, as numbers. R = rolls until p can act again (its own next roll included)
  function feats(g, p, R, out) {
    const n = g.n, D = X(g), P = g.players[p], res = P.res, goal = g.rules.vp, S = boardOf(g), B = S.B, SCN = T().SC[scen(g)], canTownAt = SCN.town; if (out) F = out; fi = 0;
    scan(g, S); Z.vp[p] += P.vpCards; const need = goal - Z.vp[p], tot = res[0] + res[1] + res[2] + res[3] + res[4], at = p * 5, lim = 7;
    put(need / 10); put(need <= 1 ? 1 : 0); put(need <= 2 ? 1 : 0); put(need <= 3 ? 1 : 0); put(need <= 5 ? 1 : 0);
    const canT = Z.town[p] < towns5(g, p), canC = Z.town[p] > 0 && Z.city[p] < 4;
    put(Z.town[p] / 5); put(Z.city[p] / 4); put(canT ? 1 : 0); put(canC ? 1 : 0); put(Z.road[p] / 15); put(Z.ship[p] / 15);
    let sumR = 0, kinds = 0; for (let r = 0; r < 5; r++) { const x = Z.prod[at + r]; put(x / 10); sumR += x; if (x > 0) kinds++; } const gold = Z.gold[p];
    put(gold / 10); put((sumR + gold) / 30); put(kinds / 5); put(kinds === 5 ? 1 : 0); put(Z.blk[p] / 10); let cov = 0; for (let t = 2; t <= 12; t++) if (Z.cover[p] >> t & 1) cov += PIP[t]; put(cov / 30);
    for (let r = 0; r < 5; r++) put(res[r] / 4); for (let r = 0; r < 5; r++) put(res[r] > 0 ? 1 : 0); put(res[3] >= 2 ? 1 : 0); put(res[4] >= 2 ? 1 : 0); put(res[4] >= 3 ? 1 : 0);
    put(tot / 10); put(Math.max(0, tot - lim) / 5); put(tot > lim ? 1 : 0); put(tot > lim ? (1 - Math.pow(5 / 6, R)) * (tot >> 1) / 5 : 0); put(Math.max(0, tot + (sumR + gold) * R / 36 - lim) / 5);
    for (let r = 0; r < 5; r++) { let k = Z.port[p] & 32 ? 3 : 4; if (Z.port[p] >> r & 1) k = 2; RATE[r] = k; put((4 - k) / 2); }
    // where a town could go, by road or by ship, and what lies on other islands
    stepsOut(g, S, p, Z.dr, false, 4); stepsOut(g, S, p, Z.ds, true, 5); othersOut(g, S, p, Z.opp); DOT.fill(0); ISL.fill(0); let d0b = 0, c0 = 0, c2 = 0, hd = 9, hc = 0, isle = 0, port = 0;
    for (let v = 0; v < B.nV; v++) {
      const d = Z.dr[v] < Z.ds[v] ? Z.dr[v] : Z.ds[v]; if (d > 5) continue; if (S.nh[v]) { if (d < hd) hd = d; if (d <= 1) hc++; }
      if (!openAt(g, S, v) || (canTownAt && !canTownAt(g, p, v, false))) continue; let val = S.spot[v] + 0.5;
      for (let j = v * B.W; j < v * B.W + B.W; j++) { const h = B.hexes[j]; if (h < 0) break; const r = g.hexRes[h]; if (r >= 0 && Z.prod[at + r] === 0) val += 0.5 * PIP[g.hexNum[h]] + 0.5; }
      if (d === 0) { c0++; if (val > DOT[0]) { d0b = DOT[0]; DOT[0] = val; } else if (val > d0b) d0b = val; } if (d <= 2) c2++; if (Z.opp[v] <= d && d) val *= 0.6; if (d && val > DOT[d]) DOT[d] = val;
      if (D.each) { const r = S.region[v]; if (r > 0 && !D.home[p].includes(r) && !D.got[p].includes(r)) { isle |= 1 << r; const w = 4 + val; if (w > ISL[d]) ISL[d] = w; } }
    }
    for (let d = 1; d < 6; d++) { if (DOT[d - 1] > DOT[d]) DOT[d] = DOT[d - 1]; if (ISL[d - 1] > ISL[d]) ISL[d] = ISL[d - 1]; }
    for (let d = 0; d < 6; d++) put(canT ? DOT[d] / 12 : 0); put(canT ? d0b / 12 : 0); put(canT && c0 ? 1 : 0); put(Math.min(c0, 4) / 4); put(Math.min(c2, 10) / 10);
    for (let d = 0; d < 6; d++) put(canT ? D.each * ISL[d] / 24 : 0); for (; isle; isle &= isle - 1) port++; put(D.each * port / 6); put(D.each * D.got[p].length / 6);
    put(S.hid / 12); put(S.hid ? close(hd) : 0); put(S.hid ? hc / 4 : 0);
    reachFor(COSTS.city, res, canC); reachFor(COSTS.settle, res, canT && c0 > 0); reachFor(COSTS.road, res, Z.road[p] < 15); reachFor(COSTS.ship, res, Z.ship[p] < 15); reachFor(COSTS.dev, res, true);
    // routes, cards, the pirate
    const len = g.roadLen[p] || 0; let olen = 0; for (let q = 0; q < n; q++) if (q !== p && (g.roadLen[q] || 0) > olen) olen = g.roadLen[q]; const has = g.longest.p === p, route = !SCN.noRoute;
    put(len / 10); put(has ? 1 : 0); put(has ? Math.min(4, len - olen) / 4 : 0); put(has || !route ? 0 : Math.max(0, 5 - (Math.max(5, olen + 1) - len)) / 5); put(route && !has && g.longest.p < 0 ? 1 : 0);
    let nk = 0, nv = 0, nr = 0, np = 0, nm = 0, nw = 0; if (Array.isArray(P.dev)) for (const c of P.dev) { if (c === 'K') nk++; else if (c === 'V') nv++; else if (c === 'R') nr++; else if (c === 'P') np++; else if (c === 'M') nm++; else nw++; }
    put(nk / 3); put(nk > 0 ? 1 : 0); put(nv / 3); put(nr); put(np); put(nm); put(nw / 3); put(nw > 0 ? 1 : 0);
    const armed = g.army.p === p, short = Math.max(3, g.army.size + 1) - P.knights; let ok2 = 0; for (let q = 0; q < n; q++) if (q !== p && g.players[q].knights > ok2) ok2 = g.players[q].knights;
    put(P.knights / 4); put(armed ? 1 : 0); put(armed ? Math.min(3, P.knights - ok2) / 3 : 0); put(armed || D.fleet ? 0 : Math.max(0, 4 - short) / 4); put(!armed && nk >= short ? 1 : 0); put(Math.min(1, cnt(g.deck) / 25));
    let hold = 0; if (D.pirate >= 0) { const geo = E.geo(g); for (let i = 0; i < 6; i++) if (D.ship[E.edgeOf(geo, D.pirate, i)] === p) hold++; } put(D.pirate >= 0 ? 1 : 0); put(hold / 3); put(Z.blk[p] > 0 ? 1 : 0);
    put(R / 6); put(R === n ? 1 : 0); put(n === 3 ? 1 : 0); put(n >= 5 ? 1 : 0); put(Math.min(1, g.turns / 120)); const id = scen(g); for (let i = 0; i < 9; i++) put(MAPIDS[i] === id ? 1 : 0);
    // the maps with rules of their own
    if (D.tribe) { const Y = D.tribe, k = Object.keys(Y.pts); put(Y.vp[p] / 3); put(k.length / 8); put(k.length ? close(nearE(B, Z.ds, k)) : 0); const c = Object.keys(Y.cards), q = Object.keys(Y.ports); put(c.length / 4); put(c.length ? close(nearE(B, Z.ds, c)) : 0); put(q.length ? close(nearE(B, Z.ds, q)) : 0); put(Y.held[p].length / 2); } else for (let i = 0; i < 7; i++) put(0);
    if (D.cloth) {
      const C = D.cloth; let nd = 9, nl = 0, empty = 0, first = 1; C.v.forEach((V, i) => { if (V.left < 1) empty++; else if (!C.link[p].includes(i)) { const d = Math.min(Z.ds[V.at], Z.dr[V.at]); if (d < nd || (d === nd && V.left > nl)) { nd = d; nl = V.left; } } }); for (let q = 0; q < n; q++) if (q !== p && (Z.vp[q] > Z.vp[p] || (Z.vp[q] === Z.vp[p] && C.have[q] >= C.have[p]))) first = 0;
      put(C.have[p] / 10); put(C.have[p] % 2); put(C.link[p].length / 4); put(linked(C, p) / 15); put(close(nd)); put(nl / 5); put(empty / 5); put(first); put(empty >= 3 ? first : 0); put(C.pool / 10);
    } else for (let i = 0; i < 10; i++) put(0);
    if (D.wonder) {
      const Y = D.wonder, w = Y.of[p]; let top1 = 0; for (let q = 0; q < n; q++) if (q !== p && Y.lvl[q] > top1) top1 = Y.lvl[q]; let nd = 9; if (!w) for (const v of Y.wall.concat(Y.bridge)) { const d = Math.min(Z.ds[v], Z.dr[v]); if (d < nd && openAt(g, S, v)) nd = d; }
      put(w ? 1 : 0); put(Y.lvl[p] / 4); put(top1 / 4); put(Y.lvl[p] > top1 ? 1 : 0); put(Y.lvl[p] === 3 ? 1 : 0); if (w && Y.lvl[p] < 4) { const c = T().WONDERS[w].cost; reachFor(c, res, true); let slow = 0; for (let r = 0; r < 5; r++) if (c[r]) slow = Math.max(slow, c[r] / (Z.prod[at + r] + gold / 3 + (sumR / 5) / RATE[r] + 0.5)); put(Math.min(2, slow)); } else { put(1); put(1); put(0); put(0); }
      put(w ? 0 : Math.min(3, T().claims(g, p).length) / 3); put(w ? 0 : close(nd)); put(need <= 0 ? 1 : 0);
    } else for (let i = 0; i < 12; i++) put(0);
    if (D.fleet) {
      const Y = D.fleet, a = Y.lairs[p] ? aheadH(g, p) : null, there = a && a.left === 0, w = Y.war[p]; put(Y.lairs[p] / 3); put(Y.lairs[p] ? 0 : 1); put(w / 6); put(a ? Math.min(10, a.left) / 10 : 0); put(a && a.land ? 1 : 0); put(there ? 1 : 0); put(there ? Math.max(0, w - 1) / 6 : 0); put(there && w > 0 ? 1 : 0); put(Y.line[p].length / 12); put(need <= 0 ? 1 : 0);
      let lose = 0, win = 0; if (Y.at >= 0) for (let s = 1; s <= 6; s++) { const h = Y.ring[(Y.at + s) % Y.ring.length]; for (const v of E.geo(g).hexVerts[h]) if (g.vOwner[v] === p) { if (w < s) lose += MINP[s] / 36; else if (w > s) win += MINP[s] / 36; break; } } put(lose); put(win);
    } else for (let i = 0; i < 12; i++) put(0);
    // the others, the one nearest to winning first
    let used = 0; for (let s = 0; s < 3; s++) {
      let q = -1; for (let i = 1; i < n; i++) { const o = (p + i) % n; if (!(used >> o & 1) && (q < 0 || Z.vp[o] > Z.vp[q])) q = o; } if (q < 0) { for (let i = 0; i < 24; i++) put(0); continue; } used |= 1 << q;
      const nd = goal - Z.vp[q], Q = g.players[q]; let r5 = 0; for (let r = 0; r < 5; r++) r5 += Z.prod[q * 5 + r];
      put(1); put(nd / 10); put(nd <= 1 ? 1 : 0); put(nd <= 2 ? 1 : 0); put(nd <= 4 ? 1 : 0); put(r5 / 25); put(Z.gold[q] / 10); put(sum(Q.res) / 10); put(cnt(Q.dev) / 5); put(Q.knights / 4); put(g.longest.p === q ? 1 : 0); put(g.army.p === q ? 1 : 0); put(Z.town[q] / 5); put(Z.city[q] / 4); put(((q - g.turn + n) % n) / n); put((g.roadLen[q] || 0) / 10); put(Z.blk[q] / 10);
      let b0 = 0, b1 = 0, bi = 0; if (Z.town[q] < towns5(g, q)) { stepsOut(g, S, q, Z.dr, false, 1); stepsOut(g, S, q, Z.ds, true, 2); for (let v = 0; v < B.nV; v++) { const d = Z.dr[v] < Z.ds[v] ? Z.dr[v] : Z.ds[v]; if (d > 2) continue; const x = S.spot[v] + 0.5, r = S.region[v], far = D.each && r > 0 && !D.home[q].includes(r) && !D.got[q].includes(r) ? D.each * (3 - d) / 6 : 0; if (!(x > (d ? b1 : b0) || far > bi) || !openAt(g, S, v) || (canTownAt && !canTownAt(g, q, v, false))) continue; if (d) b1 = Math.max(b1, x); else b0 = Math.max(b0, x); if (far > bi) bi = far; } } put(b0 / 12); put(b1 / 12); put(bi);
      let s1 = 0, s2 = 0, s3 = 0, s4 = 0; if (D.tribe) s1 = D.tribe.vp[q] / 3; else if (D.cloth) { s1 = D.cloth.have[q] / 10; s2 = linked(D.cloth, q) / 15; } else if (D.wonder) { s1 = D.wonder.lvl[q] / 4; s2 = D.wonder.of[q] ? 1 : 0; s3 = nd <= 0 ? 1 : 0; s4 = D.wonder.lvl[q] === 3 ? 1 : 0; } else if (D.fleet) { const Y = D.fleet, a = Y.lairs[q] ? aheadH(g, q) : null; s1 = Y.lairs[q] / 3; s2 = Y.war[q] / 6; s3 = a ? Math.min(10, a.left) / 10 : 0; s4 = nd <= 0 ? 1 : 0; } put(s1); put(s2); put(s3); put(s4);
    }
    if (fi !== NF) throw new Error('feats: ' + fi + ' numbers, not ' + NF); return F;
  }
  const cnt = h => (Array.isArray(h) ? h.length : h);
  let NET = null;
  function setNet(o) { // { nf, h: [sizes], w: [numbers x 1000 as whole numbers: per layer, per neuron: bias, weights] }
    const L = []; let i = 0, a = o.nf; for (const b of o.h.concat([1])) { const w = new Float32Array(b * (a + 1)); for (let k = 0; k < w.length; k++) w[k] = o.w[i++] / 1000; L.push({ a, b, w, y: new Float64Array(b) }); a = b; } NET = o.nf === NF ? L : null; if (!NET) throw new Error('net for ' + o.nf + ' numbers, not ' + NF);
  }
  // the net in use, 16-bit numbers in base64 (tools/x/ck-embed.cjs --x sea writes this line)
  const TRAINED = null;
  if (TRAINED) { const s = root.atob(TRAINED.b), w = []; for (let i = 0; i < s.length; i += 2) w.push((s.charCodeAt(i) | s.charCodeAt(i + 1) << 8) << 16 >> 16); setNet({ nf: TRAINED.nf, h: TRAINED.h, w }); }
  const NZ = new Int32Array(NF); // the numbers that are not 0: the first layer needs only those
  function run(x) {
    let n = 0, y = x; for (let k = 0; k < NF; k++) if (x[k]) NZ[n++] = k;
    for (let l = 0; l < NET.length; l++) { const { a, b, w, y: z } = NET[l], last = l === NET.length - 1; for (let j = 0, i = 0; j < b; j++, i += a + 1) { let s = w[i]; if (l) for (let k = 0; k < a; k++) s += w[i + 1 + k] * y[k]; else for (let q = 0; q < n; q++) s += w[i + 1 + NZ[q]] * y[NZ[q]]; z[j] = last || s > 0 ? s : 0.05 * s; } y = z; }
    return y[0];
  }
  // how good the position is for p once it has done what it wants to do now
  const turnOf = g => (g.real === undefined ? g.turn : g.real); // after() makes it p's turn for a moment, also in the build step
  const rollsTo = (g, p) => ((p - turnOf(g) - 1 + 2 * g.n) % g.n) + 1;
  function judgeH(g, p, R) {
    const f = feats(g, p, R || rollsTo(g, p)), S = T().SC[scen(g)], enough = Z.vp[p] >= g.rules.vp;
    if (!(S.wins ? S.wins(enough, g, p) : enough)) return run(f); return turnOf(g) === p ? 50 : 4 + run(f);
  }

  // ------------------------------------------------------------ what a card or a tile nobody has seen would bring
  const five = () => [0, 0, 0, 0, 0];
  const likely = (g, q) => { scan(g, boardOf(g)); const a = [0, 1, 2, 3, 4].map(r => Z.prod[q * 5 + r] + Z.gold[q] / 5 + 0.3), t = sum(a); return a.map(x => x / t); };
  function withCard(s, p, q) { const L = likely(s, q), res = s.players[p].res; let v = 0; for (let r = 0; r < 5; r++) { res[r]++; v += L[r] * judgeH(s, p); res[r]--; } return v; } // one unknown card of q more
  function unseen(g, p) { // the cards left in the deck and in the other hands, by kind
    const D = X(g), big = g.rules.big, dev = g.players[p].dev; if (D.fleet) return { 'sea.war': g.n === 4 ? 19 : 14, R: 2, P: 2, M: 2 };
    const o = { K: 14 + (big ? 6 : 0), V: 5, R: 2 + (big ? 1 : 0), P: 2 + (big ? 1 : 0), M: 2 + (big ? 1 : 0) }; for (const Q of g.players) o.K -= Q.knights; for (const c of dev) if (o[c] > 0) o[c]--; o.K = Math.max(1, o.K); return o;
  }
  function bought(s, p) { // s = after buying a card that counts as a knight: the mean over what it may be
    const P = s.players[p], o = unseen(s, p), i = P.dev.length - 1, was = P.dev[i]; o[was] = (o[was] || 0) + 1; let v = 0, w = 0; for (const c of Object.keys(o)) if (o[c] > 0) { P.dev[i] = c; if (c === 'V') P.vpCards++; v += o[c] * judgeH(s, p); if (c === 'V') P.vpCards--; w += o[c]; } P.dev[i] = was; return v / w;
  }
  const UNDER = [{ '-2': 2, '-4': 2, 1: 2, 0: 1, 2: 1, 3: 2, 4: 2 }, { '-2': 3, '-4': 3, 1: 2, 0: 2, 2: 2, 3: 2, 4: 3, '-1': 1 }], LETTER = { W: 0, B: 1, S: 2, H: 3, O: 4, D: -1, '~': SEA, G: GOLD };
  function under(g) { // what the hidden tiles can still be: the box holds a known mix, the open part of the map had known tiles
    const o = Object.assign({}, UNDER[g.n > 4 ? 1 : 0]); T().MAPS[X(g).map].rows.join(' ').split(' ').forEach(t => { const r = LETTER[t[0]]; if (r in o) o[r]++; }); for (const r of g.hexRes) if (r in o) o[r]--; return o;
  }
  // a new piece on edge e turns hidden tiles over: the mean over what they may be, or null if there are none
  function found(s, p, e) {
    if (scen(s) !== 'fog' || s.phase === 'over') return null; const geo = E.geo(s), near = [...new Set([].concat(...geo.E[e].v.map(v => geo.V[v].hexes)))].filter(h => s.hexRes[h] === HIDDEN); if (!near.length) return null;
    const o = under(s), K = Object.keys(o).filter(k => o[k] > 0).map(Number), res = s.players[p].res, keep = [s.hexRes, s.hexNum]; let v = 0, w = 0;
    const S = boardOf(s), M = S.maybe = S.maybe || {}, L = M[near] = M[near] || K.map((k, i) => { const x = { res: keep[0].slice(), num: keep[1].slice(), got: five() }; near.forEach((h, j) => { const r = K[(i + j) % K.length]; x.res[h] = r; x.num[h] = r >= 0 || r === GOLD ? 4 : 0; if (r >= 0) x.got[r]++; else if (r === GOLD) x.got[3]++; }); return x; });
    K.forEach((k, i) => { const { got } = L[i]; s.hexRes = L[i].res; s.hexNum = L[i].num; for (let r = 0; r < 5; r++) res[r] += got[r]; v += o[k] * judgeH(s, p); w += o[k]; for (let r = 0; r < 5; r++) res[r] -= got[r]; }); [s.hexRes, s.hexNum] = keep; return v / w;
  }
  function lay(g, p, m) { // a free piece (road or ship) on a copy: { s, v, m }
    const c = clone(g), ship = m.t !== 'road'; if (ship) X(c).ship[m.e] = p; else c.eOwner[m.e] = p; E.built(c, p, ship ? 'sea.ship' : 'road', m.e); c.x.ask = []; E.updateLongest(c); const f = found(c, p, m.e); return { s: c, m, f };
  }
  const freeSpots = (g, p) => [].concat(E.left(g, p, 'road') > 0 ? E.legalRoads(g, p).map(e => ({ t: 'road', e })) : [], E.left(g, p, 'sea.ship') > 0 ? T().shipEdges(g, p).map(e => ({ t: 'sea.ship', e })) : []);
  function freeH(g, p, count, R) { // the best free pieces: { s, m (the first), v } or null
    const L = freeSpots(g, p).map(m => { const x = lay(g, p, m); x.v = x.f === null ? judgeH(x.s, p, R) : x.f; return x; }).sort((a, b) => b.v - a.v); if (!L.length) return null; if (count < 2) return L[0];
    let b = null; for (const x of L.slice(0, 6)) { const y = x.f === null ? freeH(x.s, p, 1, R) : null, v = y && y.v > x.v ? y.v : x.v; if (!b || v > b.v) b = { s: y && y.v > x.v ? y.s : x.s, m: x.m, v }; } return b;
  }
  function robH(g, p, few, R) { // the best tile for the robber or the pirate, and whom to rob: { m, s, v }
    const D = X(g), geo = E.geo(g), c = clone(g), CD = X(c); let b = null; const hurt = h => { const r = g.hexRes[h]; let s = 0, own = 0; if (r >= 0 || r === GOLD) for (const v of geo.hexVerts[h]) { const o = g.vOwner[v]; if (o === p) own = 1; else if (o >= 0) s += PIP[g.hexNum[h]] * g.vLevel[v] * (0.12 + 0.02 * E.publicVP(g, o)); } return own ? s - 9 : s; };
    const vote = (m, from) => { const one = v => { if (!b || v > b.v) b = { m, v, from }; }; if (from < 0) return one(judgeH(c, p, R)); if (m.cloth) { CD.cloth.have[from]--; CD.cloth.have[p]++; const v = judgeH(c, p, R); CD.cloth.have[from]++; CD.cloth.have[p]--; return one(v); } const Q = c.players[from], was = Q.res; Q.res = sum(was) - 1; const v = withCard(c, p, from); Q.res = was; one(v); };
    if (g.phase !== 'x' && T().SC[scen(g)].noRobber !== true) { const L = E.robberHexes(g, p).map(h => ({ h, w: hurt(h) })).sort((x, y) => y.w - x.w).slice(0, few); for (const { h } of L) { c.robber = h; const V = E.victims(g, p, h); if (V.length) V.forEach(from => vote({ t: 'robber', h, from }, from)); else vote({ t: 'robber', h, from: -1 }, -1); } c.robber = g.robber; }
    const S = T().pirateHexes(g, p).map(h => { const V = T().pirateVictims(g, p, h); let w = 0; if (h >= 0) for (let i = 0; i < 6; i++) { const o = D.ship[E.edgeOf(geo, h, i)]; if (o === p) w -= 3; else if (o >= 0) w += 1; } return { h, V, w }; }).filter(x => x.h < 0 || x.w > 0).sort((x, y) => y.w - x.w).slice(0, few);
    for (const { h, V } of S) { CD.pirate = h; if (!V.length) { vote({ t: 'sea.pirate', h, from: -1 }, -1); continue; } for (const from of V) { if (sum(g.players[from].res)) vote({ t: 'sea.pirate', h, from }, from); if (D.cloth && D.cloth.have[from]) vote({ t: 'sea.pirate', h, from, cloth: 1 }, from); } } CD.pirate = D.pirate;
    if (!b) return null; const s = clone(g); s.phase = 'main'; if (b.m.t === 'robber') s.robber = b.m.h; else X(s).pirate = b.m.h; if (b.from >= 0) { if (b.m.cloth) { X(s).cloth.have[b.from]--; X(s).cloth.have[p]++; } else { s.players[b.from].res = sum(s.players[b.from].res) - 1; const L = likely(s, b.from); s.players[p].res[L.indexOf(Math.max(...L))]++; } } b.s = s; return b;
  }

  // ------------------------------------------------------------ the turn: move after move on copies, the best few go on
  function tradesFor(g, p, cost) { // bank trades that turn the hand into `cost`; null if impossible
    const res = g.players[p].res.slice(), bank = g.bank.slice(), out = [], rate = res.map((_, r) => E.rate(g, p, r));
    for (let k = 0; k < 6; k++) { const miss = res.findIndex((x, r) => x < cost[r]); if (miss < 0) return out; let give = -1, gs = 1e9; for (let r = 0; r < 5; r++) { const s = rate[r] - 0.05 * (res[r] - cost[r]); if (r !== miss && res[r] - cost[r] >= rate[r] && s < gs) { gs = s; give = r; } } if (give < 0 || bank[miss] < 1) return null; res[give] -= rate[give]; bank[give] += rate[give]; res[miss]++; bank[miss]--; out.push({ t: 'bank', give, get: miss }); }
    return null;
  }
  function buildsH(g, p) { // everything p could build, paid for or not: { m, cost }
    const out = [], add1 = (m, cost) => out.push({ m, cost }), c = w => E.costOf(g, p, w), W = X(g).wonder;
    if (E.left(g, p, 'city') > 0) g.vOwner.forEach((o, v) => { if (o === p && E.cityOk(g, p, v)) add1({ t: 'city', v }, c('city')); }); if (E.left(g, p, 'settle') > 0) E.legalSettles(g, p).forEach(v => add1({ t: 'settle', v }, c('settle')));
    if (E.left(g, p, 'road') > 0) E.legalRoads(g, p).forEach(e => add1({ t: 'road', e }, ROAD)); if (E.left(g, p, 'sea.ship') > 0) T().shipEdges(g, p).forEach(e => add1({ t: 'sea.ship', e }, SHIP)); if (g.deck.length) add1({ t: 'buy' }, c('dev')); if (W && W.of[p] && W.lvl[p] < 4) add1({ t: 'sea.wonder' }, c('sea.wonder')); return out;
  }
  function cardsH(g, p) { // the cards in hand and the free moves: { m, s, v }
    const out = [], P = g.players[p]; T().claims(g, p).forEach(w => { const m = { t: 'sea.claim', w }, s = after(g, p, m); if (s) out.push({ m, s }); });
    if (!g.devUsed) for (const card of new Set(P.dev)) {
      if (card === 'V' || E.playable(g, p, card) < 1) continue; const s = card === 'M' ? null : after(g, p, { t: 'play', card, r1: 0, r2: 1 }); if (!s && card !== 'P' && card !== 'M') continue; if (s && s.phase === 'over') { out.push({ m: { t: 'play', card, r1: 0, r2: 1 }, s }); continue; }
      if (card === 'K') { if (s.phase === 'robber') { const b = robH(s, p, 6); if (b) out.push({ m: { t: 'play', card }, s: b.s, v: b.v }); } }
      else if (card === 'sea.war') out.push({ m: { t: 'play', card }, s });
      else if (card === 'R') { const k = s.freeRoads; s.phase = 'main'; s.freeRoads = 0; const x = k > 0 ? freeH(s, p, k) : null; if (x) out.push({ m: { t: 'play', card }, s: x.s, v: x.v }); }
      else if (card === 'P') { for (let a = 0; a < 5; a++) for (let b = a; b < 5; b++) { const m = { t: 'play', card, r1: a, r2: b }, c = after(g, p, m); if (c) out.push({ m, s: c }); } }
      else if (card === 'M') for (let r = 0; r < 5; r++) { // (the others' hands are only counts here, so the rules can't play it: what they would lose is a guess)
        const x = clone(g), I = x.players[p]; x.phase = 'main'; x.turn = p; I.dev.splice(I.dev.indexOf('M'), 1); x.devUsed = true; let c = 0; x.players.forEach((Q, q) => { if (q === p || !Q.res) return; const k = 0.85 * Q.res * likely(g, q)[r]; c += k; Q.res = Math.max(0, Math.round(Q.res - k)); }); c = Math.round(c); if (!c) continue; I.res[r] += c; out.push({ m: { t: 'play', card, r1: r }, s: x }); }
    }
    return out;
  }
  const keyOf = s => { const D = X(s); let k = s.robber + '|' + D.pirate + '|'; for (const P of s.players) k += (Array.isArray(P.res) ? P.res.join() : P.res) + '|' + cnt(P.dev) + '|'; for (let e = 0; e < s.eOwner.length; e++) if (s.eOwner[e] >= 0) k += e + ','; for (let e = 0; e < D.ship.length; e++) if (D.ship[e] >= 0) k += '~' + e; for (let v = 0; v < s.vOwner.length; v++) if (s.vOwner[v] >= 0) k += v + ':' + s.vLevel[v]; if (D.wonder) k += D.wonder.of + '' + D.wonder.lvl; if (D.fleet) k += D.fleet.war; return k; };
  // { m (the move), s (the position after it), v (its worth), more (what v knows beyond s), end = nothing to plan after it }
  function optionsH(g, p, inBuild, deep) {
    const P = g.players[p], out = inBuild ? [] : cardsH(g, p);
    for (const x of buildsH(g, p)) { x.tr = E.canPay(P.res, x.cost) ? [] : inBuild ? null : tradesFor(g, p, x.cost); if (!x.tr) continue; x.s = after(g, p, ...x.tr, x.m); if (!x.s) continue; if (x.s.phase !== 'over') { if (x.m.t === 'buy') x.v = bought(x.s, p); else if (x.m.e !== undefined) { const f = found(x.s, p, x.m.e); if (f !== null) { x.v = f; x.end = true; } } } out.push(x); }
    if (!inBuild) {
      for (let r = 0; r < 5; r++) if (P.res[r] >= E.rate(g, p, r)) for (let w = 0; w < 5; w++) if (w !== r && g.bank[w] > 0) { const m = { t: 'bank', give: r, get: w }, s = after(g, p, m); if (s) out.push({ m, s }); }
      if (deep < H.MOVES) for (const from of T().movable(g, p)) for (const to of T().shipEdges(g, p, from)) { const m = { t: 'sea.move', from, to }, s = after(g, p, m); if (!s) continue; const f = found(s, p, to); out.push(f === null ? { m, s } : { m, s, v: f, end: true }); }
    }
    for (const x of out) { const over = x.s.phase === 'over', v = over ? (x.s.winner === p ? 50 : -50) : x.v === undefined || !x.end ? judgeH(x.s, p) : 0; if (over) x.v = v; else if (x.v === undefined) x.v = v; x.more = x.end || over ? 0 : x.v - v; if (over) x.end = true; }
    return out;
  }
  function planH(g, p, inBuild) {
    const v0 = judgeH(g, p), seen = new Set([keyOf(g)]); let best = { v: v0 }, beam = [{ s: g, v: v0, x: null, more: 0 }], left = H.MAX;
    for (let d = 0; d < H.D && beam.length && left > 0 && best.v < 40; d++) {
      const kids = []; for (const b of beam) { if (left-- <= 0) break; for (const x of optionsH(b.s, p, inBuild, d)) { const v = x.v + b.more; if (v > best.v) best = { v, x: b.x || x }; if (x.end) continue; const k = keyOf(x.s); if (seen.has(k)) continue; seen.add(k); kids.push({ s: x.s, v, x: b.x || x, more: b.more + x.more }); } }
      kids.sort((a, b) => b.v - a.v); beam = kids.slice(0, H.W);
    }
    return { v0, v: best.v, x: best.x || null };
  }
  function offerH(g, p, now, cost) { // one card for one: what helps me most, now or for something I lack one card for
    const P = g.players[p], made = g.offered || []; if (g.phase !== 'main' || g.offers >= H.MAXOFF || E.can(g, p, 'offer') !== true || !g.players.some((Q, q) => q !== p && Q.kind !== 'none' && sum(Q.res) > 0)) return null;
    const c = clone(g); c.phase = 'main'; c.turn = p; const L = buildsH(g, p).filter(x => { let m = 0; for (let r = 0; r < 5; r++) m += Math.max(0, x.cost[r] - P.res[r]); return m === 1; }).slice(0, 25); let b = null, bg = H.OFF;
    for (let w = 0; w < 5; w++) for (let r = 0; r < 5; r++) {
      if (r === w || P.res[r] < 1 || (cost && !(P.res[w] < cost[w] && P.res[r] > cost[r]))) continue; const give = five(), get = five(); give[r] = 1; get[w] = 1; if (made.includes(E.offerKey(give, get))) continue;
      const res = c.players[p].res; res[r]--; res[w]++; let v = judgeH(c, p); for (const x of L) if (x.cost[w] > P.res[w] && E.canPay(res, x.cost)) { const s = after(c, p, x.m); if (s) v = Math.max(v, s.phase === 'over' ? 50 : x.m.t === 'buy' ? bought(s, p) : judgeH(s, p)); } res[r]++; res[w]--; if (v - now > bg) { bg = v - now; b = { t: 'offer', give, get }; }
    }
    return b;
  }
  function turnH(g, p) {
    const inBuild = g.phase === 'build'; if (inBuild) g.real = g.turn; const { v0, v, x } = planH(g, p, inBuild);
    if (x && v > v0 + H.EPS) { if (x.tr && x.tr.length) return (v < 40 && offerH(g, p, v0, x.cost)) || x.tr[0]; return x.m; }
    return (inBuild ? null : offerH(g, p, v0, null)) || { t: 'end' };
  }

  // ------------------------------------------------------------ Hard's answers
  const top = (L, f) => { let b = L[0], bv = -1e9; for (const x of L) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; };
  function giveH(g, p, count) { // the cards it misses least, one by one
    const res = g.players[p].res, keep = res.slice(), out = five(); for (let i = 0; i < count; i++) { const r = top([0, 1, 2, 3, 4].filter(k => res[k] > 0), k => { res[k]--; const v = judgeH(g, p); res[k]++; return v; }); res[r]--; out[r]++; } g.players[p].res = keep; return out;
  }
  // the setup: the others are expected to take the best open corners, then the finished table is judged
  function setupH(g, p) {
    const S = boardOf(g), geo = E.geo(g), at = s => judgeH(s, p, ((p - s.x.first + s.n) % s.n) + 1), worth = (s, q, v) => { scan(s, S); let x = S.spot[v] + (S.sea[geo.V[v].edges[0]] || S.sea[geo.V[v].edges[1]] ? 1 : 0), k = 0; for (const h of geo.V[v].hexes) { const r = s.hexRes[h]; if (r < 0 || k >> r & 1) continue; k |= 1 << r; x += Z.prod[q * 5 + r] ? 0.7 : 1.8; } for (const pt of s.ports) if (geo.E[pt.e].v.includes(v)) x += 1; return x; };
    const put1 = (s, q, m) => { // (the others' cards are only a count here: a list while the rules deal, then a count again)
      let c = clone(s); c.phase = 'setup'; const P = c.players[q], hid = !Array.isArray(P.res), k = hid ? P.res : 0; if (hid) P.res = five(); c = E.apply(c, q, m); while (c.phase === 'sea.gold') c = E.apply(c, q, { t: 'sea.gold', r: c.bank[3] ? 3 : 0 }); if (hid) c.players[q].res = k + sum(c.players[q].res); return c;
    };
    const pieces = s => E.legal(s, s.order[s.step]).filter(m => m.e !== undefined), piece = (s, q) => (q === p ? top(pieces(s), m => { const x = lay(s, p, m); return x.f === null ? at(x.s) : x.f; }) : top(pieces(s), m => { const c = clone(s); if (m.t === 'road') c.eOwner[m.e] = q; else X(c).ship[m.e] = q; const u = geo.E[m.e].v[0] === s.lastV ? geo.E[m.e].v[1] : geo.E[m.e].v[0]; return Math.max(0, ...geo.V[u].adj.map(w => (w !== s.lastV && openAt(c, S, w) ? S.spot[w] : 0))); }));
    const lastOne = s => s.order.slice(s.step + 1).indexOf(p) < 0, one = (s, v) => { const c = put1(s, p, { t: 'settle', v }); return Math.max(...pieces(c).map(m => { const x = lay(c, p, m); return x.f === null ? at(x.s) : x.f; })); };
    function finish(s) { while (s.phase === 'setup') { const q = s.order[s.step]; let m; if (s.sub !== 'settle') m = piece(s, q); else { const L = E.setupSpots(s); m = { t: 'settle', v: q === p && lastOne(s) ? top(L.map(v => ({ v, w: worth(s, q, v) })).sort((a, b) => b.w - a.w).slice(0, 12), x => one(s, x.v)).v : top(L, v => worth(s, q, v)) }; } s = put1(s, q, m); } return at(s); }
    if (g.sub !== 'settle') return top(pieces(g), m => { const x = lay(g, p, m); if (x.f !== null) return x.f; return finish(put1(g, p, m)); });
    const L = E.setupSpots(g); if (lastOne(g)) return { t: 'settle', v: top(L, v => one(g, v)) };
    return { t: 'settle', v: top(L.map(v => ({ v, w: worth(g, p, v) })).sort((a, b) => b.w - a.w).slice(0, H.S1), x => finish(put1(g, p, { t: 'settle', v: x.v }))).v };
  }
  function hard(next, g, p) {
    const phase = g.phase, d = E.phaseData(g), P = g.players[p], D = X(g), can5 = [0, 1, 2, 3, 4].filter(r => g.bank[r] > 0), plus = r => { P.res[r]++; const v = judgeH(g, p); P.res[r]--; return v; };
    switch (phase) {
      case 'setup': return H.SETUP ? setupH(g, p) : null;
      case 'roll': { // a card before the dice: a knight if the robber sits on a tile of mine or it wins, a warship before the fleet comes
        if (g.devUsed) return next(); const v0 = judgeH(g, p, 1); let b = null, bv = v0 + H.EPS;
        if (E.playable(g, p, 'K') > 0) { const c = after(g, p, { t: 'play', card: 'K' }); if (c && c.phase === 'over') return { t: 'play', card: 'K' }; if (c && c.phase === 'robber' && (boardOf(g), scan(g, boardOf(g)), Z.blk[p] > 0)) { const r = robH(c, p, 6, 1), v = r ? judgeH(r.s, p, 1) : -99; if (v > bv) { bv = v; b = 'K'; } } }
        if (E.playable(g, p, 'sea.war') > 0) { const c = after(g, p, { t: 'play', card: 'sea.war' }), v = c ? judgeH(c, p, 1) : -99; if (v > bv) { bv = v; b = 'sea.war'; } }
        return b ? { t: 'play', card: b } : next();
      }
      case 'robber': { const b = robH(g, p, 12); return b ? b.m : null; }
      case 'roads': { const x = freeH(g, p, g.freeRoads); return x ? x.m : { t: 'stop' }; }
      case 'discard': return { t: 'discard', cards: giveH(g, p, g.discard[p]) };
      case 'trade': {
        const o = g.offer, no = { t: 'answer', yes: false }; if (!E.canPay(P.res, o.get) || o.gx || o.wx) return no; const his = E.publicVP(g, o.from); if (his >= g.rules.vp - 2) return no;
        const a = judgeH(g, p), was = P.res; P.res = was.map((c, r) => c + o.give[r] - o.get[r]); const b = judgeH(g, p); P.res = was; return { t: 'answer', yes: b - a > (his > E.publicVP(g, p) + 1 ? H.LEAD : H.ACC) };
      }
      case 'main': case 'build': return turnH(g, p);
      case 'sea.gold': return { t: phase, r: top(can5, plus) };
      case 'sea.port': return top(E.legal(g, p), m => { const c = clone(g); c.ports.push({ e: m.e, type: m.type }); X(c).tribe.held[p].pop(); return judgeH(c, p); });
      case 'sea.take': return top(E.legal(g, p).filter(m => m.from >= 0), m => { const Q = g.players[m.from], was = Q.res; Q.res = sum(was) - 1; const v = withCard(g, p, m.from); Q.res = was; return v; });
    }
    return null;
  }

  E.X.ai('sea', {
    choose(next, st, p, rng) {
      if (NET && st.players[p].level === 'hard') { if (st.phase === 'trade' && st.offer.stage !== 'ask') return next(); const m = hard(next, lookH(st, p), p); if (m) return m; }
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
  });
  const OWN = { // answers in the scenarios' own phases
    'sea.port'(st, p, rng) { const L = E.legal(st, p), A = look(st, p), val = m => { const r = E.RES.indexOf(m.type); return r < 0 ? (A.rate[0] === 4 ? 1.2 : 0) : A.inc[r]; }; return A.lvl === 'easy' ? pick(L, rng) : L.sort((a, b) => val(b) - val(a) || a.e - b.e)[0]; },
    'sea.take'(st, p, rng) { const L = E.legal(st, p).filter(m => m.from >= 0), val = m => sum(st.players[m.from].res) + 2 * E.publicVP(st, m.from); return st.players[p].level === 'easy' ? pick(L, rng) : L.sort((a, b) => val(b) - val(a))[0]; },
  };
  if (node) module.exports = { choose: E.X.ais.sea.choose, plansOf, look: lookH, feats, NF, rollsTo, judgeH, setNet, tune(o) { if (o.net) setNet(JSON.parse(require('fs').readFileSync(o.net, 'utf8'))); if (o.net === null) NET = null; Object.keys(o).forEach(k => { if (k in H) H[k] = o[k]; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
