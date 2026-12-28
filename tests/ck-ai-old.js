// FROZEN 2026-12-27 (commit 851c729): the first Cities and Knights computer, the opponent of tools/x/ck-arena.cjs and the
// yardstick for Easy and Medium (tests/x-ck-ai.test.js). Never change it. It registers nothing: call choose() yourself.
// Cities and Knights: the computer player (Easy, Medium, Hard). docs/expansions/ck-spec.md, section 8.
// It thinks only on look(): the public table plus this seat's own hand and cards, so it can't see anything hidden.
// Every build, card and knight action (with the bank trades it needs) is tried on a copy and scored by value(): the
// base computer's evaluation of the table plus commodities, levels, knights, walls and the next barbarian attack.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../js/engine.js') : root.CatanEngine, AI = node ? require('../js/ai.js') : root.CatanAI;
  const T = node ? require('../js/x/ck.js') : E.X.mods.ck.tools;
  const { evalX, handValue, hardRobber } = AI._x, VP = 20, pips = E.pips;
  const X = st => st.x.ck, sum = E.sum;
  const RISKY = [0, 1, 2, 3, 4, 5, 6, 7].map(n => 1 - Math.pow(5 / 6, n - 1)); // a 7 before my next turn, by players

  // ------------------------------------------------------------ what this seat may know, as a state moves can be tried on
  function look(st, p) {
    const g = E.xShow(E.view(Object.assign({}, st, { hist: undefined, histVp: undefined, stats: undefined, log: [] })), E.xMine(st, p)), P = g.players[p], D = X(g);
    P.res = st.players[p].res.slice(); g.players.forEach(Q => { Q.dev = []; Q.fresh = []; });
    g.stats = g.hist = g.histVp = null; g.seed = 1; g.deck = [];
    g.me = D.me; g.decksLeft = D.decks; delete D.me; D.hand[p] = g.me.hand.slice(); D.decks = [[], [], []]; D.notes = g.players.map(() => []); D.esc = null;
    return g;
  }
  function clone(g) {
    const D = X(g);
    return Object.assign({}, g, {
      players: g.players.map(Q => Object.assign({}, Q, { res: Array.isArray(Q.res) ? Q.res.slice() : Q.res })), vOwner: g.vOwner.slice(), vLevel: g.vLevel.slice(), eOwner: g.eOwner.slice(), hexNum: g.hexNum.slice(), bank: g.bank.slice(),
      longest: Object.assign({}, g.longest), roadLen: g.roadLen.slice(), log: [], offered: (g.offered || []).slice(), build: null, x: Object.assign({}, g.x, { ask: [], at: [], ck: JSON.parse(JSON.stringify(D)) }),
    });
  }
  // a copy after p's move, as if it were p's own turn; null if it isn't legal
  function after(g, p, ...moves) {
    let c = clone(g); c.phase = 'main'; c.turn = p;
    try { for (const m of moves) c = E.apply(c, p, m); } catch (e) { return null; }
    if (c.x.at.length) E.updateLongest(c); // a question is open (a pushed knight's way out): count the roads as they are now
    return c;
  }

  // ------------------------------------------------------------ value of a position for p
  const COMMS = g => T.PAYS.map(id => E.kindAt(g, id)); // by track
  function frac(res, cost) { let miss = 0, all = 0; for (let r = 0; r < cost.length; r++) { all += cost[r]; miss += Math.max(0, cost[r] - res[r]); } return all ? 1 - miss / all : 1; }
  function handVal(g, p, res, A) { // cards in hand
    let s = handValue(g, p, res, A.w, false); const L = X(g).lvl[p];
    A.comms.forEach((r, k) => { const c = res[r], need = L[k] + 1; s += L[k] >= 5 ? 0.45 * c : c * 0.95 + 3 * Math.min(c, need) / need; });
    let goal = 0; if (A.canCity) goal = 8 * Math.pow(frac(res, E.costOf(g, p, 'city')), 2); if (A.canTown) goal = Math.max(goal, 8 * Math.pow(frac(res, E.costOf(g, p, 'settle')), 2));
    return s + goal;
  }
  const logistic = x => 1 / (1 + Math.exp(-x));
  // chance that the ship lands before this seat can act again (5-6 players: there is a build step after every turn)
  function risk(g) {
    const n = g.rules.big ? 2 : g.n, k = T.STEPS - X(g).ship; let s = 0, c = 1;
    for (let i = 0; i <= n; i++) { if (i >= k) s += c; c = c * (n - i) / (i + 1); }
    return s / Math.pow(2, n);
  }
  function attackVal(g, p, by, barb, sharp, plain) { // what an attack with these strengths would bring p
    const S = T.seats(g), def = sum(by), hold = logistic((def - barb + 0.4) * sharp); let low = 99, top = 0;
    for (const q of S) if (q !== p) { if (plain[q]) low = Math.min(low, by[q]); top = Math.max(top, by[q]); }
    const lose = plain[p] ? (low === 99 ? 1 : logistic((low - by[p] + 0.4) * sharp)) : 0;
    const best = by[p] > 0 ? logistic((by[p] - top - 0.4) * sharp) : 0, tie = by[p] > 0 && by[p] === top ? 4 : 0;
    return -(1 - hold) * lose * 30 + hold * (best * 16 + tie);
  }
  function knightsVal(g, p, A) {
    const D = X(g), S = T.seats(g), now = g.players.map(() => 0), later = now.slice(), plain = now.slice(); let s = 0;
    for (const k of D.kn) { if (k.on) now[k.p] += k.s; later[k.p] += k.p === p ? k.s : k.on ? k.s : 0.6 * k.s; }
    if (A.blind) return 1.5 * later[p];
    for (const q of S) plain[q] = T.plainCities(g, q).length;
    const barb = T.cityCount(g), r = A.risk;
    s += r * attackVal(g, p, now, barb, 4, plain) + (1 - r) * 0.55 * attackVal(g, p, later, barb + 0.7, 1, plain);
    const geo = E.geo(g);
    for (const k of D.kn) if (k.p === p) {
      s += 0.4 * k.s + (k.on ? 0.3 : 0);
      const V = geo.V[k.v]; if (V.adj.every(u => g.vOwner[u] < 0) && V.hexes.some(h => g.hexRes[h] >= 0)) s -= 0.35 * V.hexes.reduce((a, h) => a + (g.hexRes[h] >= 0 ? pips(g.hexNum[h]) : 0), 0); // it stands where a town could go
      if (V.hexes.includes(g.robber) && D.attacks) s += 1;
    }
    return s;
  }
  const DRAWS = [0, 7, 12, 17, 22, 27], SKILL = [4, 5, 4];
  function value(g, p, A) {
    if (g.phase === 'over') return g.winner === p ? 1e6 : -1e6;
    const D = X(g), L = D.lvl[p], P = g.players[p], geo = E.geo(g), mineV = E.publicVP(g, p), goal = g.rules.vp, left = Math.max(1, goal - mineV);
    if (mineV >= goal) return 1e5 + mineV;
    A = Object.assign({}, A, { canCity: E.citiesLeft(g, p) > 0 && g.vOwner.some((o, v) => o === p && g.vLevel[v] === 1), canTown: E.settlesLeft(g, p) > 0 && E.legalSettles(g, p).length > 0 });
    const res = P.res; P.res = 0; let s = evalX(g, p, A.w, {}); P.res = res; // the table, without the hand
    s += handVal(g, p, res, A);
    for (const r of E.pointRows(g, p)) s += VP * r[1];
    if (D.merch.p === p) s -= 9; // somebody will take it back
    // half of what a city makes on wood, sheep and ore are commodities
    const PV = 0.35 + 0.1 * left;
    g.vOwner.forEach((o, v) => { if (o === p && g.vLevel[v] === 2) for (const h of geo.V[v].hexes) { const r = g.hexRes[h], k = r === 0 ? 0 : r === 2 ? 1 : r === 4 ? 2 : -1; if (k >= 0) s += PV * pips(g.hexNum[h]) * ((L[k] < 5 ? 1.25 : 0.5) - A.w[r]) * (h === g.robber ? 0.3 : 1); } });
    // levels: cards to come, abilities, the way to a metropolis
    const more = Math.min(1, 0.3 + left / 10), city = T.plainCities(g, p).length;
    for (let k = 0; k < 3; k++) {
      const l = L[k], m = D.metro[k]; s += DRAWS[l] * more + (l >= 3 ? SKILL[k] : 0);
      if (!m) s += [0, 2, 5, 11, 0, 0][l] * (city ? 1 : 0.5);
      else if (m.p !== p) s += D.lvl[m.p][k] < 5 ? [0, 0, 1, 3, 11, 0][l] : 0;
      else if (l < 5) s -= Math.max(0, ...D.lvl.map((q, i) => (i === p ? 0 : [0, 0, 1, 4, 13, 13][q[k]])));
    }
    s += knightsVal(g, p, A);
    s += [0, 2.6, 4.4, 5.6][Math.min(3, T.wallsOf(g, p))];
    const tot = sum(res), lim = E.handLimit(g, p); if (tot > lim) s -= RISKY[g.n] * Math.floor(tot / 2) * 1.0;
    for (const q of T.others(g, p)) { const v = E.publicVP(g, q); s -= 3 * v + (v >= goal - 2 ? 6 * (v - goal + 3) : 0); }
    return s;
  }
  const ctx = (g, p, lvl, rng) => ({ w: AI.weights(g, 'hard'), comms: COMMS(g), risk: risk(g), lvl, blind: lvl === 'easy' && rng() < 0.5, rng, noise: lvl === 'easy' ? 9 : lvl === 'medium' ? 5 : 0 });

  // ------------------------------------------------------------ bank trades that turn the hand into `cost`; null if impossible
  function tradesFor(g, p, cost, A) {
    const res = g.players[p].res.slice(), bank = g.bank.slice(), out = [], rate = res.map((_, r) => E.rate(g, p, r)), c = r => cost[r] || 0;
    const worth = r => (r < 5 ? 0.8 * A.w[r] : X(g).lvl[p][A.comms.indexOf(r)] < 5 ? 1.1 : 0.45) * rate[r] - 0.05 * (res[r] - c(r));
    for (let guard = 0; guard < 6; guard++) {
      const miss = res.findIndex((x, r) => x < c(r)); if (miss < 0) return out;
      let give = -1; for (let r = 0; r < res.length; r++) if (r !== miss && res[r] - c(r) >= rate[r] && (give < 0 || worth(r) < worth(give))) give = r;
      if (give < 0 || bank[miss] < 1) return null;
      res[give] -= rate[give]; bank[give] += rate[give]; res[miss]++; bank[miss]--; out.push({ t: 'bank', give, get: miss });
    }
    return null;
  }
  const cityPips = (g, v) => E.geo(g).V[v].hexes.reduce((a, h) => a + (g.hexRes[h] >= 0 ? pips(g.hexNum[h]) : 0), 0);
  const metroSpot = (g, p) => T.plainCities(g, p).sort((a, b) => cityPips(g, b) - cityPips(g, a))[0];
  function improvements(g, p, off, A, build) { // { m, cost }
    const out = [];
    for (let k = 0; k < 3; k++) {
      const no = T.improveWhy(g, p, k, off); if (no && !/^Need/.test(no)) continue;
      const next = X(g).lvl[p][k] + 1; out.push(build(k, T.winsMetro(g, p, k, next) ? metroSpot(g, p) : -1, T.levelCost(g, k, next - off)));
    }
    return out;
  }
  // everything p could build, paid for or not: { m, cost, hold }
  function builds(g, p, A) {
    const out = [], D = X(g), cost = w => E.costOf(g, p, w), add = (m, c) => out.push({ m, cost: c, hold: 0 });
    if (E.citiesLeft(g, p) > 0) T.corners(g, p, 1).forEach(v => { if (E.cityOk(g, p, v)) add({ t: 'city', v }, cost('city')); });
    if (E.settlesLeft(g, p) > 0) E.legalSettles(g, p).forEach(v => add({ t: 'settle', v }, cost('settle')));
    if (E.roadsLeft(g, p) > 0) E.legalRoads(g, p).forEach(e => add({ t: 'road', e }, cost('road')));
    out.push(...improvements(g, p, 0, A, (k, v, c) => ({ m: { t: 'ck.improve', k, v }, cost: c, hold: 0 })));
    if (E.left(g, p, 'ck.knight1') > 0) T.recruitSpots(g, p).forEach(v => add({ t: 'ck.recruit', v }, cost('ck.recruit')));
    T.knightsOf(g, p).forEach(k => { if (!k.on) add({ t: 'ck.activate', v: k.v }, cost('ck.activate')); if (!T.promoteWhy(g, p, k)) add({ t: 'ck.promote', v: k.v }, cost('ck.promote')); });
    const W = T.wallSpots(g, p); if (W.length) add({ t: 'ck.wall', v: W[0] }, cost('ck.wall'));
    return out;
  }

  // ------------------------------------------------------------ cards
  const WORTH = { alchemy: 2, crane: 3, engineering: 2, invention: 2, irrigation: 3.2, medicine: 5, mining: 3.4, roads: 3.6, smithing: 3.8, harbor: 2.4, guild: 3, merchant: 6, fleet: 2, monoRes: 4.5, monoCom: 3, diplomacy: 2.2, encourage: 2.4, spy: 4, intrigue: 1.8, sabotage: 2.6, tax: 3.2, treason: 3.4, wedding: 3.6 };
  function shares(g, q) { // what q makes, per kind
    const a = g.bank.map(() => 0), geo = E.geo(g); g.vOwner.forEach((o, v) => { if (o === q) for (const h of geo.V[v].hexes) E.yields(g, h, v).forEach((c, r) => { a[r] += c * pips(g.hexNum[h]); }); });
    const t = sum(a) || 1; return a.map(x => x / t);
  }
  const plus = (g, p, r, c, A) => { const res = g.players[p].res.slice(), a = handVal(g, p, res, A); res[r] += c; return handVal(g, p, res, A) - a; };
  function hurt(g, p, h) { // what a robber on h costs the others
    let s = 0; if (g.hexRes[h] >= 0) for (const v of E.geo(g).hexVerts[h]) { const o = g.vOwner[v]; if (o >= 0 && o !== p) s += pips(g.hexNum[h]) * g.vLevel[v] * (0.12 + 0.02 * E.publicVP(g, o)); }
    return s;
  }
  function cards(g, p, A, base) { // { m, cost } to try, or { m, gain } already judged
    const out = [], D = X(g), full = D.hand[p].length >= 4, hold = c => (full ? -1.5 : c), foes = T.others(g, p), cnt = q => sum(g.players[q].res), none = g.bank.map(() => 0);
    const tries = (id, cost, h) => T.CARDS[id].list(g, p).forEach(a => out.push({ m: Object.assign({ t: 'ck.play', card: id }, a), cost: cost || none, hold: hold(h) }));
    const say = (id, a, gain, h) => out.push({ m: Object.assign({ t: 'ck.play', card: id }, a), gain: gain - hold(h) });
    const state = f => { const c = clone(g); f(c, X(c)); E.updateLongest(c); return value(c, p, A) - base; };
    for (const id of new Set(D.hand[p])) switch (id) {
      case 'irrigation': case 'mining': tries(id, null, 1.5); break;
      case 'engineering': case 'encourage': case 'merchant': case 'smithing': tries(id, null, 1.5); break;
      case 'crane': out.push(...improvements(g, p, 1, A, (k, v, cost) => ({ m: { t: 'ck.play', card: 'crane', k, v }, cost, hold: hold(1) }))); break;
      case 'medicine': if (E.citiesLeft(g, p) > 0) T.corners(g, p, 1).forEach(v => { if (E.cityOk(g, p, v)) out.push({ m: { t: 'ck.play', card: 'medicine', v }, cost: T.MEDICINE, hold: hold(1) }); }); break;
      case 'invention': { // only swaps that bring a better number to a tile of mine
        const own = T.tilesBeside(g, p); let L = T.CARDS.invention.list(g, p).filter(a => own.includes(a.h) !== own.includes(a.h2)).map(a => { const mine = own.includes(a.h) ? a.h : a.h2, far = mine === a.h ? a.h2 : a.h; return { a, d: pips(g.hexNum[far]) - pips(g.hexNum[mine]) }; });
        L = L.filter(x => x.d > 0).sort((x, y) => y.d - x.d).slice(0, 12); L.forEach(x => out.push({ m: Object.assign({ t: 'ck.play', card: id }, x.a), cost: none, hold: hold(2) })); break;
      }
      case 'roads': if (T.CARDS.roads.list(g, p).length) { let c = clone(g), v = base; for (let i = 0; i < 2 && E.roadsLeft(c, p) > 0; i++) { const e = bestRoad(c, p, A); if (e.e < 0) break; c.eOwner[e.e] = p; E.updateLongest(c); v = value(c, p, A); } say(id, {}, v - base, 2); } break;
      case 'harbor': if (T.CARDS.harbor.list(g, p).length) say(id, {}, foes.reduce((a, q) => a + (T.corners(g, q, 2).length ? Math.min(1, cnt(q) / 5) : 0), 0) * 1.4, 1.6); break;
      case 'guild': T.CARDS.guild.list(g, p).forEach(a => say(id, a, 1.7 * Math.min(2, cnt(a.to)) + 0.2 * E.publicVP(g, a.to), 1)); break;
      case 'monoRes': case 'monoCom': {
        const max = id === 'monoRes' ? 2 : 1, sh = foes.map(q => shares(g, q)); T.CARDS[id].list(g, p).forEach(a => { const c = foes.reduce((x, q, i) => x + Math.min(max, cnt(q) * sh[i][a.r]), 0); say(id, a, plus(g, p, a.r, Math.round(c), A) + 0.2 * c, 2.5); }); break;
      }
      case 'fleet': T.CARDS.fleet.list(g, p).forEach(a => { const c = g.players[p].res[a.r], k = E.rate(g, p, a.r); say(id, a, k > 2 ? (Math.floor(c / 2) - Math.floor(c / k)) * 0.9 : -9, 1); }); break;
      case 'spy': T.CARDS.spy.list(g, p).forEach(a => say(id, a, 3 + 0.4 * D.hand[a.to], 0)); break;
      case 'sabotage': if (T.CARDS.sabotage.list(g, p).length) say(id, {}, 0.45 * Object.values(T.sabotaged(g, p)).reduce((a, b) => a + b, 0), 1.5); break;
      case 'wedding': if (T.CARDS.wedding.list(g, p).length) say(id, {}, 1.2 * Object.values(T.guests(g, p)).reduce((a, b) => a + b, 0), 1.5); break;
      case 'tax': { const now = hurt(g, p, g.robber); T.CARDS.tax.list(g, p).forEach(a => say(id, a, E.victims(g, p, a.h).length * 1.3 + hurt(g, p, a.h) - now + state(c => { c.robber = a.h; }), 1.2)); break; }
      case 'treason': foes.forEach(q => {
        const K = T.knightsOf(g, q).sort((a, b) => a.s - b.s || a.on - b.on)[0]; if (!K) return;
        say(id, { to: q }, 1.5 * K.s + state((c, C) => { C.kn = C.kn.filter(k => k.v !== K.v); const L = T.postSpots(c, p, K.s); if (L.length) C.kn.push({ p, v: L[0].v, s: L[0].s, on: K.on, rest: 0, up: 0 }); }), 1.5);
      }); break;
      case 'intrigue': T.CARDS.intrigue.list(g, p).forEach(a => { const k = T.knightAt(g, a.v), out1 = T.reach(g, k.p, k.v).to; say(id, a, (out1.length ? 0.5 : 2 * k.s) + state((c, C) => { const j = T.knightAt(c, a.v); if (out1.length) j.v = out1[0]; else C.kn = C.kn.filter(x => x !== j); }), 1); }); break;
      case 'diplomacy': T.CARDS.diplomacy.list(g, p).forEach(a => { if (g.eOwner[a.e] !== p) say(id, a, 0.8 + state(c => { c.eOwner[a.e] = -1; }), 1.5); }); break;
    }
    return out;
  }
  function bestRoad(g, p, A) { let best = { e: -1, v: -1e9 }; for (const e of E.legalRoads(g, p)) { const c = clone(g); c.eOwner[e] = p; E.updateLongest(c); const v = value(c, p, A); if (v > best.v) best = { e, v }; } return best; }

  // ------------------------------------------------------------ knights: { m, gain }
  function actions(g, p, A, base) {
    const out = [], K = T.knightsOf(g, p).filter(T.ready), D = X(g); if (!K.length) return out;
    const by = K.filter(k => E.geo(g).V[k.v].hexes.includes(g.robber));
    if (D.attacks && by.length) {
      const c = clone(g); c.phase = 'main'; c.turn = p; const to = hardRobber(c, p), k = by.sort((a, b) => a.s - b.s)[0];
      if (to) { const m = { t: 'ck.chase', v: k.v, h: to.h, from: to.from }, s = after(g, p, m); if (s) out.push({ m, gain: value(s, p, A) - base + hurt(g, p, to.h) - hurt(g, p, g.robber) + (to.from >= 0 ? 1.3 : 0) }); }
    }
    if (A.lvl === 'easy') return out;
    const geo = E.geo(g);
    for (const k of K) {
      const R = T.reach(g, p, k.v);
      for (const f of R.foes) if (f.s < k.s) { const m = { t: 'ck.displace', v: k.v, to: f.v }, s = after(g, p, m); if (s) out.push({ m, gain: value(s, p, A) - base - 0.5 }); }
      for (const to of R.to) if (geo.V[to].edges.some(e => g.eOwner[e] >= 0 && g.eOwner[e] !== p) || cityPips(g, k.v) > cityPips(g, to) + 2) { const m = { t: 'ck.move', v: k.v, to }, s = after(g, p, m); if (s) out.push({ m, gain: value(s, p, A) - base - 1 }); }
    }
    return out;
  }

  // ------------------------------------------------------------ the turn
  function offer(g, p, A, cost) { // ask the players for one card before paying the bank
    const max = A.lvl === 'easy' ? 0 : A.lvl === 'medium' ? 1 : 2, P = g.players[p], made = g.offered || [];
    if (g.phase !== 'main' || g.offers >= max || E.can(g, p, 'offer') !== true || !T.others(g, p).some(q => T.hand(g, q) > 0)) return null;
    const zero = () => g.bank.map(() => 0), base = handVal(g, p, P.res, A); let best = null, bg = cost ? -2 : 0.9;
    const wants = cost ? P.res.map((c, r) => r).filter(r => P.res[r] < (cost[r] || 0)) : P.res.map((_, r) => r);
    for (const w of wants) for (let r = 0; r < P.res.length; r++) {
      if (r === w || P.res[r] - (cost ? cost[r] || 0 : 0) < 1) continue;
      const give = zero(), get = zero(); give[r] = 1; get[w] = 1; if (made.includes(E.offerKey(give, get))) continue;
      const res = P.res.slice(); res[r]--; res[w]++; const d = handVal(g, p, res, A) - base; if (d > bg) { bg = d; best = { t: 'offer', give, get }; }
    }
    return best;
  }
  function judge(g, p, A, base, L, inBuild) { // tries each and fills in gain, tr = the trades it needs
    const P = g.players[p], good = [];
    for (const x of L) {
      if (x.gain === undefined) {
        x.tr = E.canPay(P.res, x.cost) ? [] : inBuild ? null : tradesFor(g, p, x.cost, A); if (!x.tr) continue;
        const s = after(g, p, ...x.tr, x.m); if (!s) continue; x.s = s; x.gain = value(s, p, A) - base - (x.hold || 0);
      }
      if (A.noise) x.gain += (A.rng() - 0.5) * A.noise;
      good.push(x);
    }
    return good.sort((a, b) => b.gain - a.gain);
  }
  function turn(g, p, A) {
    const inBuild = g.phase === 'build', base = value(g, p, A), D = X(g); let L = builds(g, p, A);
    if (!inBuild) L.push(...cards(g, p, A, base), ...actions(g, p, A, base));
    L = judge(g, p, A, base, L, inBuild);
    if (A.lvl === 'hard' && !(L[0] && L[0].gain > 1e4)) { // what the best few leave room for
      for (const x of L.slice(0, 4)) if (x.s && x.gain > 0) { const b2 = value(x.s, p, A); let more = 0; for (const y of builds(x.s, p, A)) if (y.m.t !== 'road' && E.canPay(x.s.players[p].res, y.cost)) { const s = after(x.s, p, y.m); if (s) more = Math.max(more, value(s, p, A) - b2); } x.gain += 0.8 * Math.min(more, 1000); }
      L.sort((a, b) => b.gain - a.gain);
    }
    const x = L[0];
    if (x && x.gain > 0.3) {
      if (x.tr && x.tr.length) { const o = x.gain < 1e4 ? offer(g, p, A, x.cost) : null; return o || x.tr[0]; }
      return x.m;
    }
    if (inBuild) return { t: 'end' };
    if (D.harbor.some(c => c > 0)) { // the offers of a Commercial Harbor: the card I miss least
      const P = g.players[p], now = handVal(g, p, P.res, A), cost = [0, 1, 2, 3, 4].filter(r => P.res[r] > 0).map(r => { const h = P.res.slice(); h[r]--; return { r, d: now - handVal(g, p, h, A) }; }).sort((a, b) => a.d - b.d)[0];
      const to = T.others(g, p).filter(q => D.harbor[q] > 0 && T.hand(g, q) > 0 && T.corners(g, q, 2).length)[0];
      if (cost && to !== undefined && cost.d < 2) return { t: 'ck.offer', to, r: cost.r };
    }
    const P = g.players[p];
    if (sum(P.res) > E.handLimit(g, p) || P.res.some((c, r) => c >= 5)) { // fewer cards before a 7 takes them
      let best = null, bg = 0.3;
      for (let r = 0; r < P.res.length; r++) if (P.res[r] >= E.rate(g, p, r)) for (let w = 0; w < P.res.length; w++) if (w !== r && g.bank[w] > 0) { const m = { t: 'bank', give: r, get: w }, s = after(g, p, m); if (s) { const d = value(s, p, A) - base; if (d > bg) { bg = d; best = m; } } }
      if (best) return best;
    }
    return offer(g, p, A, null) || { t: 'end' };
  }

  // ------------------------------------------------------------ answers
  function pickOut(g, p, res, count, A, only) { // give back `count` cards, the least useful first
    const keep = res.slice(), out = res.map(() => 0);
    for (let i = 0; i < count; i++) { let b = -1, bv = -1e9; for (let r = 0; r < keep.length; r++) if (keep[r] && (!only || only.includes(r))) { keep[r]--; const v = handVal(g, p, keep, A); keep[r]++; if (v > bv) { bv = v; b = r; } } keep[b]--; out[b]++; }
    return out;
  }
  const best = (L, f) => L.map(x => ({ x, s: f(x) })).sort((a, b) => b.s - a.s)[0].x;
  function answer(g, p, A) {
    const o = g.offer, P = g.players[p], no = { t: 'answer', yes: false }, goal = g.rules.vp, his = E.publicVP(g, o.from);
    if (!E.canPay(P.res, o.get) || o.gx || o.wx) return no;
    if (A.lvl === 'easy') return { t: 'answer', yes: sum(o.give) >= sum(o.get) && A.rng() < 0.5 };
    if (his >= goal - 2) return no;
    const res = P.res.map((c, r) => c + o.give[r] - o.get[r]); let d = handVal(g, p, res, A) - handVal(g, p, P.res, A);
    A.comms.forEach((r, k) => { if (o.get[r] && X(g).lvl[o.from][k] >= 3) d -= 3; }); // it may be the last one for a metropolis
    return { t: 'answer', yes: d > (his > E.publicVP(g, p) + 2 ? 1.5 : 0.4) };
  }
  function secondTown(g, p, A) { // it becomes a city: good numbers, new resources, and tiles that pay commodities
    const have = shares(g, p), geo = E.geo(g);
    return best(E.setupSpots(g), v => { const kinds = new Set(); let s = 0; for (const h of geo.V[v].hexes) { const r = g.hexRes[h]; if (r < 0) continue; const x = pips(g.hexNum[h]); s += x * (A.w[r] + (r === 0 || r === 2 || r === 4 ? 0.25 : 0)); if (!kinds.has(r)) { kinds.add(r); s += have[r] > 0 ? 0.6 : 2.2 + 0.25 * x; } } return s; });
  }
  function dice(g, p, A) { // Alchemy: the roll that pays me most
    const geo = E.geo(g), pay = Array(13).fill(0), tot = sum(g.players[p].res);
    g.vOwner.forEach((o, v) => { if (o >= 0) for (const h of geo.V[v].hexes) { if (E.blocked(g, h)) continue; const c = sum(E.yields(g, h, v)); for (let t = 2; t <= 12; t++) if (t !== 7 && E.hits(g, h, t)) pay[t] += o === p ? c : -0.3 * c; } });
    const L = X(g).lvl, red = r => L.reduce((a, l, q) => a + l.reduce((b, x) => b + (x > 0 && r <= x + 1 ? (q === p ? 0.5 : -0.15) : 0), 0), 0); let out = null, bs = -1e9;
    for (let y = 1; y <= 6; y++) for (let r = 1; r <= 6; r++) { const s = pay[y + r] + red(r) - (y + r === 7 ? 1 + (tot > E.handLimit(g, p) ? tot / 2 : 0) : 0); if (s > bs) { bs = s; out = { t: 'ck.alchemy', y, r }; } }
    return bs >= (X(g).hand[p].length >= 4 ? 1.5 : 3) ? out : null;
  }

  function choose(next, st, p, rng) {
    const lvl = st.players[p].level || 'medium', phase = st.phase; rng = rng || Math.random;
    if (phase === 'robber' || (phase === 'trade' && st.offer.stage !== 'ask')) return next();
    if (phase === 'setup') { if (lvl === 'easy' || st.sub !== 'settle' || !st.vOwner.includes(p) || st.x.on[0] !== 'ck') return next(); }
    if (phase === 'roll' && (X(st).force || !X(st).hand[p].includes('alchemy'))) return next();
    const g = look(st, p), A = ctx(g, p, lvl, rng), d = E.phaseData(st), P = g.players[p], D = X(g);
    const spot = L => best(L, m => { if (m.v === -1) return value(g, p, A); const c = clone(g), kn = d.kn || { s: m.s, on: d.on, rest: 0, up: 0 }; X(c).kn.push(Object.assign({ p, v: m.to === undefined ? m.v : m.to }, kn)); E.updateLongest(c); return value(c, p, A); });
    switch (phase) {
      case 'setup': return { t: 'settle', v: secondTown(g, p, A) };
      case 'roll': return dice(g, p, A) || next();
      case 'discard': return { t: 'discard', cards: pickOut(g, p, P.res, st.discard[p], A) };
      case 'trade': return answer(g, p, A);
      case 'main': case 'build': { const m = turn(g, p, A); return m.t === 'end' && st.x.on.length > 1 ? next() : m; }
      case 'ck.pillage': return { t: phase, v: best(T.plainCities(g, p), v => -cityPips(g, v) - (D.walls.includes(v) ? 1.5 : 0)) };
      case 'ck.reward': return { t: phase, k: best([0, 1, 2].filter(k => g.decksLeft[k] > 0), k => [2.5, 3, 2.2 + (T.knightsOf(g, p).length < 2 ? 1 : 0)][k]) };
      case 'ck.toss': return { t: phase, i: best(D.hand[p], id => -WORTH[id]) };
      case 'ck.aqua': { const L = [0, 1, 2, 3, 4].filter(r => g.bank[r] > 0); return { t: phase, r: L.length ? best(L, r => plus(g, p, r, 1, A)) : -1 }; }
      case 'ck.flee': return { t: phase, to: spot(T.reach(g, p, d.from).to.map(to => ({ to }))).to };
      case 'ck.pay': return { t: phase, cards: pickOut(g, p, P.res, d.left[p], A, d.why === 'harbor' ? A.comms : null) };
      case 'ck.guild': { const from = g.me.peek.res.slice(), mine = P.res.slice(), out = from.map(() => 0); for (let i = 0; i < d.count; i++) { const r = best(from.map((_, x) => x).filter(x => from[x] > 0), x => { const h = mine.slice(); h[x]++; return handVal(g, p, h, A); }); from[r]--; mine[r]++; out[r]++; } return { t: phase, cards: out }; }
      case 'ck.spy': return { t: phase, i: best(g.me.peek.cards, id => WORTH[id]) };
      case 'ck.desert': return { t: phase, v: best(T.knightsOf(g, p), k => -2 * k.s - k.on).v };
      case 'ck.post': { const m = spot(T.postSpots(g, p, d.s).concat([{ v: -1, s: 0 }])); return { t: phase, v: m.v, s: m.s }; }
      case 'ck.roads': return { t: phase, e: bestRoad(g, p, A).e };
    }
    return next();
  }
  if (node) module.exports = { choose, look, value, ctx, risk };
})(typeof window !== 'undefined' ? window : globalThis);
