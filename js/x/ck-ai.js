// Cities and Knights: the computer player (Easy, Medium, Hard). docs/expansions/ck-spec.md, section 8.
// It thinks only on look(): the public table plus this seat's own hand and cards, so it can't see anything hidden.
// Every build, card and knight action (with the bank trades it needs) is tried on a copy and scored by value(): the
// base computer's evaluation of the table plus commodities, levels, knights, walls and the next barbarian attack.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine, AI = node ? require('../ai.js') : root.CatanAI;
  const T = node ? require('./ck.js') : E.X.mods.ck.tools;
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
  const lists = L => L.map(a => (Array.isArray(a) ? a.slice() : a));
  const cloneCk = D => ({ ...D, last: D.last && { ...D.last, lost: D.last.lost.slice() }, lvl: lists(D.lvl), metro: D.metro.slice(), walls: D.walls.slice(), side: D.side.slice(), kn: D.kn.map(k => ({ ...k })), def: D.def.slice(), pts: lists(D.pts), decks: lists(D.decks), hand: lists(D.hand), fleet: D.fleet.slice(), harbor: D.harbor.slice(), notes: lists(D.notes) });
  function clone(g) {
    return { ...g,
      players: g.players.map(Q => ({ ...Q, res: Array.isArray(Q.res) ? Q.res.slice() : Q.res })), vOwner: g.vOwner.slice(), vLevel: g.vLevel.slice(), eOwner: g.eOwner.slice(), hexNum: g.hexNum.slice(), bank: g.bank.slice(),
      longest: { ...g.longest }, roadLen: g.roadLen.slice(), log: [], offered: (g.offered || []).slice(), build: null, x: { ...g.x, ask: [], at: [], ck: cloneCk(X(g)) },
    };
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

  // ============================================================ Hard: a small net that judges a position, and a search over the turn
  // feats() describes the table as seat p may see it (own hand and cards, for the others only counts). The net was trained on
  // the results of the computer's own games (tools/x/ck-data.cjs, ck-train.cjs): its answer rises with the chance that p wins.
  // turnH() tries whole turns, move after move on copies, and plays the first move of the best one.
  const H = { W: 4, D: 6, MAX: 40, EPS: 0.004, OFF: 0.03, ACC: 0.02, LEAD: 0.06, MAXOFF: 2, SETUP: 1, S1: 7, S2: 5, ALCH: 0.05, LOOK: 0 };
  const PIP = [0, 0, 1, 2, 3, 4, 5, 0, 5, 4, 3, 2, 1], KIND2 = [7, -1, 5, -1, 6], TK = [7, 5, 6], IDS = Object.keys(WORTH), CARDAT = {}; IDS.forEach((id, i) => { CARDAT[id] = i; });
  const SHIPS = []; for (let n = 0; n <= 7; n++) { const row = []; for (let k = 0; k <= 7; k++) { let s = 0, c = 1; for (let i = 0; i <= n; i++) { if (i >= k) s += c; c = c * (n - i) / (i + 1); } row.push(s / Math.pow(2, n)); } SHIPS.push(row); } // chance of k ships in n rolls
  const Z = { town: new Int8Array(8), city: new Int8Array(8), road: new Int8Array(8), prod: new Float64Array(64), blk: new Float64Array(8), cover: new Int32Array(8), metro: new Int8Array(8), act: new Int8Array(8), ina: new Int8Array(8), ns: new Int8Array(8), n2: new Int8Array(8), n3: new Int8Array(8), vp: new Int16Array(8), port: new Uint8Array(8), wall: new Int8Array(8),
    kn: new Int8Array(120), dist: new Int8Array(120), opp: new Int8Array(120), spot: new Float64Array(120), g1: new Float64Array(8), g2: new Float64Array(8) };
  const PB = { wood: 1, brick: 2, sheep: 4, wheat: 8, ore: 16, any: 32 };
  function scan(g) {
    const n = g.players.length, D = X(g), B = E.tables(E.geo(g)), W = B.W;
    for (const k of ['town', 'city', 'road', 'blk', 'cover', 'metro', 'act', 'ina', 'ns', 'n2', 'n3', 'port', 'wall']) Z[k].fill(0); Z.prod.fill(0); Z.kn.fill(-1);
    for (let v = 0; v < B.nV; v++) {
      const o = g.vOwner[v]; let s = 0, hit = 0;
      for (let j = v * W; j < v * W + W; j++) {
        const h = B.hexes[j]; if (h < 0) break; const r = g.hexRes[h], x = PIP[g.hexNum[h]]; if (r < 0 || !x) continue; s += x;
        if (o < 0) continue;
        if (h === g.robber) { Z.blk[o] += x * g.vLevel[v]; continue; }
        hit |= 1 << g.hexNum[h]; const at = o * 8;
        if (g.vLevel[v] === 2) { const c = KIND2[r]; if (c < 0) Z.prod[at + r] += 2 * x; else { Z.prod[at + r] += x; Z.prod[at + c] += x; } } else Z.prod[at + r] += x;
      }
      Z.spot[v] = s; if (o >= 0) { Z.cover[o] |= hit; if (g.vLevel[v] === 2) Z.city[o]++; else Z.town[o]++; }
    }
    for (let e = 0; e < B.nE; e++) if (g.eOwner[e] >= 0) Z.road[g.eOwner[e]]++;
    const V = E.geo(g).E; for (const pt of g.ports) { const [a, b] = V[pt.e].v, m = PB[pt.type]; if (g.vOwner[a] >= 0) Z.port[g.vOwner[a]] |= m; if (g.vOwner[b] >= 0) Z.port[g.vOwner[b]] |= m; }
    for (const m of D.metro) if (m) Z.metro[m.p]++;
    for (const v of D.walls) if (g.vOwner[v] >= 0) Z.wall[g.vOwner[v]]++;
    for (const k of D.kn) { Z.kn[k.v] = k.p; if (k.on) Z.act[k.p] += k.s; else Z.ina[k.p] += k.s; Z.ns[k.p]++; if (k.s === 2) Z.n2[k.p]++; else if (k.s === 3) Z.n3[k.p]++; }
    for (let q = 0; q < n; q++) Z.vp[q] = Z.town[q] + 2 * Z.city[q] + 2 * Z.metro[q] + (g.longest.p === q ? 2 : 0) + D.def[q] + (D.merch.p === q ? 1 : 0) + D.pts[q].length;
  }
  // road distance from p's network (0-3, 9 = further); others' pieces stop it. all = everybody but p at once, knights not counted
  const Q0 = new Int16Array(240);
  function walkOut(g, p, d, all) {
    const B = E.tables(E.geo(g)), { W, edges, ends, nV, nE } = B, O = g.vOwner, R = g.eOwner; let k = 0; d.fill(9);
    const own = o => (all ? o >= 0 && o !== p : o === p), open = v => (O[v] < 0 ? all || Z.kn[v] < 0 || Z.kn[v] === p : own(O[v]));
    for (let v = 0; v < nV; v++) if (own(O[v])) { d[v] = 0; Q0[k++] = v; }
    for (let e = 0; e < nE; e++) if (own(R[e])) for (let i = 2 * e; i < 2 * e + 2; i++) { const v = ends[i]; if (d[v] === 9 && open(v)) { d[v] = 0; Q0[k++] = v; } }
    for (let i = 0; i < k; i++) { const v = Q0[i], dv = d[v]; if (dv >= 3) break; if (!open(v)) continue; for (let j = v * W; j < v * W + W; j++) { const e = edges[j]; if (e < 0 || R[e] >= 0) continue; const u = ends[2 * e] === v ? ends[2 * e + 1] : ends[2 * e]; if (d[u] > dv + 1) { d[u] = dv + 1; Q0[k++] = u; } } }
  }
  function openAt(g, B, v) { if (g.vOwner[v] >= 0 || Z.kn[v] >= 0 || !Z.spot[v]) return false; for (let j = v * B.W; j < v * B.W + B.W; j++) if (B.adj[j] >= 0 && g.vOwner[B.adj[j]] >= 0) return false; return true; }
  const COSTS = { city: [0, 0, 0, 2, 3], settle: [1, 1, 1, 1, 0], road: [1, 1, 0, 0, 0], recruit: [0, 0, 1, 0, 1], wall: [0, 2, 0, 0, 0] };
  const NF = 237; let F = new Float64Array(NF), fi = 0; const put = x => { F[fi++] = x; };
  function reachFor(cost, res, rate, ok) { // how far the hand is from it: cards missing, and what is still missing after bank trades
    if (!ok) { put(1); put(1); put(0); return; }
    let all = 0, miss = 0, tr = 0; for (let r = 0; r < 8; r++) { const c = cost[r] || 0; all += c; if (res[r] < c) miss += c - res[r]; else tr += Math.floor((res[r] - c) / rate[r]); }
    put(miss / all); put(Math.max(0, miss - tr) / all); put(miss <= tr ? 1 : 0);
  }
  const RATE = new Int8Array(8), clip = (x, a) => Math.max(-a, Math.min(a, x));
  // what seat p may know, as numbers. R = rolls until p can act again (its own next roll included)
  function feats(g, p, R, out) {
    const n = g.n, D = X(g), P = g.players[p], res = P.res, hand = D.hand[p], goal = g.rules.vp, L = D.lvl[p], B = E.tables(E.geo(g)); if (out) F = out; fi = 0;
    scan(g); const need = goal - Z.vp[p], tot = sum(res), lim = 7 + 2 * Z.wall[p], at = p * 8, plain = Z.city[p] - Z.metro[p];
    put(need / 10); put(need <= 1 ? 1 : 0); put(need <= 2 ? 1 : 0); put(need <= 3 ? 1 : 0); put(need <= 5 ? 1 : 0);
    put(Z.town[p] / 4); put(Z.city[p] / 4); put(plain / 4); put(plain > 0 ? 1 : 0); put(Z.city[p] > 0 ? 1 : 0); put(Z.town[p] >= 5 ? 1 : 0); put(Z.city[p] >= 4 ? 1 : 0); put(Math.max(0, 15 - Z.road[p]) / 15);
    let sumR = 0, sumC = 0, kinds = 0; for (let r = 0; r < 8; r++) { const x = Z.prod[at + r]; put(x / 10); if (r < 5) { sumR += x; if (x > 0) kinds++; } else sumC += x; }
    put((sumR + sumC) / 30); put(kinds / 5); put(Z.blk[p] / 10); let cov = 0; for (let t = 2; t <= 12; t++) if (Z.cover[p] >> t & 1) cov += PIP[t]; put(cov / 30);
    for (let r = 0; r < 8; r++) put(res[r] / 4); for (let r = 0; r < 8; r++) put(res[r] > 0 ? 1 : 0); put(res[3] >= 2 ? 1 : 0); put(res[4] >= 2 ? 1 : 0); put(res[4] >= 3 ? 1 : 0);
    put(tot / 10); put(Math.max(0, tot - lim) / 5); put(tot > lim ? 1 : 0); put(tot > lim ? (1 - Math.pow(5 / 6, R)) * (tot >> 1) / 5 : 0); put(Z.wall[p] / 3); put(Math.max(0, tot + (sumR + sumC) * R / 36 - lim) / 5);
    for (let r = 0; r < 8; r++) { let k = Z.port[p] & 32 ? 3 : 4; if (r < 5 && Z.port[p] >> r & 1) k = 2; if (D.merch.p === p && g.hexRes[D.merch.h] === r) k = 2; if (r >= 5 && L[1] >= 3) k = 2; RATE[r] = k; put((4 - k) / 2); }
    // where a town could go
    walkOut(g, p, Z.dist, false); walkOut(g, p, Z.opp, true); let d0 = 0, d0b = 0, d1 = 0, d2 = 0, c0 = 0, c2 = 0; const canT = Z.town[p] < 5;
    for (let v = 0; v < B.nV; v++) {
      const d = Z.dist[v]; if (d > 2 || !openAt(g, B, v)) continue; let val = Z.spot[v];
      for (let j = v * B.W; j < v * B.W + B.W; j++) { const h = B.hexes[j]; if (h < 0) break; const r = g.hexRes[h]; if (r >= 0 && Z.prod[at + r] === 0) val += 0.5 * PIP[g.hexNum[h]] + 0.5; }
      if (d === 0) { c0++; if (val > d0) { d0b = d0; d0 = val; } else if (val > d0b) d0b = val; } c2++; if (Z.opp[v] <= d) val *= 0.6; if (d <= 1 && val > d1) d1 = val; if (val > d2) d2 = val;
    }
    put(canT ? d0 / 12 : 0); put(canT ? d0b / 12 : 0); put(canT ? d1 / 12 : 0); put(canT ? d2 / 12 : 0); put(canT && c0 ? 1 : 0); put(Math.min(c0, 4) / 4); put(Math.min(c2, 10) / 10);
    reachFor(COSTS.city, res, RATE, Z.town[p] > 0 && Z.city[p] < 4); reachFor(COSTS.settle, res, RATE, canT && c0 > 0); reachFor(COSTS.road, res, RATE, Z.road[p] < 15); reachFor(COSTS.recruit, res, RATE, Z.ns[p] < 6);
    // levels and metropolises
    for (let k = 0; k < 3; k++) {
      const l = L[k], c = res[TK[k]], m = D.metro[k]; let top = 0; for (let q = 0; q < n; q++) if (q !== p && D.lvl[q][k] > top) top = D.lvl[q][k];
      put(l / 5); put(l >= 1 ? 1 : 0); put(l >= 3 ? 1 : 0); put(l >= 4 ? 1 : 0); put(l < 5 ? Math.min(1, c / (l + 1)) : 0); put(l < 5 ? Math.max(0, l + 1 - c) / 5 : 1); put(l < 5 ? Z.prod[at + TK[k]] / (l + 1) / 5 : 0);
      put(m && m.p === p ? 1 : 0); put(m && m.p === p && l === 5 ? 1 : 0); put(m && m.p !== p && D.lvl[m.p][k] === 5 ? 1 : 0); put(m && m.p !== p && D.lvl[m.p][k] === 4 ? 1 : 0); put((l - top) / 5); put(m ? 0 : l * l / 9);
    }
    // knights and the raiders
    let barb = 0, def = 0, top = 0, low = 99, all = 0, topAll = 0; for (let q = 0; q < n; q++) { barb += Z.city[q]; def += Z.act[q]; if (q === p) continue; if (Z.act[q] > top) top = Z.act[q]; if (Z.city[q] > Z.metro[q] && Z.act[q] < low) low = Z.act[q]; if (Z.act[q] + Z.ina[q] > topAll) topAll = Z.act[q] + Z.ina[q]; all += Z.ina[q]; }
    const me = Z.act[p], mine = me + Z.ina[p], k7 = T.STEPS - D.ship, risk = SHIPS[Math.min(7, R)][k7], win = def >= barb, winA = def + Z.ina[p] >= barb;
    put(me / 6); put(Z.ina[p] / 6); put(Z.ns[p] / 6); put(Z.n2[p] / 2); put(Z.n3[p] / 2); put(Z.ns[p] > 0 ? 1 : 0); put(D.ship / 7); put(risk); put(barb / 12); put(clip(def - barb, 6) / 6); put(clip(def + Z.ina[p] - barb, 6) / 6); put(clip(def + all + Z.ina[p] - barb, 6) / 6);
    const lose = !win && plain > 0 && me <= low, loseA = !winA && plain > 0 && mine <= low;
    put(risk * lose); put(risk * (win && me > top)); put(risk * (win && me === top && me > 0)); put((1 - risk) * loseA); put((1 - risk) * (winA && mine > top)); put(risk * loseA); put(risk * (winA && mine > top)); put(D.ship / 7 * (mine > topAll)); put(clip(me - (low === 99 ? 3 : low), 3) / 3); put(clip(me - top, 3) / 3); put(clip(mine - topAll, 4) / 4);
    let near = 0, blockd = 0; for (const k of D.kn) { if (k.p !== p) continue; const V = E.geo(g).V[k.v]; if (V.hexes.includes(g.robber)) near = 1; let free = canT; if (free) for (const u of V.adj) if (g.vOwner[u] >= 0) free = false; if (free) blockd = Math.max(blockd, Z.spot[k.v]); }
    put(D.attacks > 0 ? 1 : 0); put(D.attacks > 0 && near ? Z.blk[p] / 10 : 0); put(near); put(blockd / 12);
    // roads
    const len = g.roadLen[p] || 0; let olen = 0; for (let q = 0; q < n; q++) if (q !== p && (g.roadLen[q] || 0) > olen) olen = g.roadLen[q]; const has = g.longest.p === p;
    put(len / 10); put(has ? 1 : 0); put(has ? Math.min(4, len - olen) / 4 : 0); put(has ? 0 : Math.max(0, 5 - (Math.max(5, olen + 1) - len)) / 5); put(!has && g.longest.p < 0 ? 1 : 0);
    // cards
    const c0i = fi; for (let i = 0; i < IDS.length; i++) put(0); let nc = 0; if (Array.isArray(hand)) for (const id of hand) { F[c0i + CARDAT[id]]++; nc++; } put(nc / 4); put(nc >= 4 ? 1 : 0); put(D.merch.p === p ? 1 : 0); put(D.merch.p >= 0 && D.merch.p !== p ? 1 : 0);
    put(R / 6); put(R === n ? 1 : 0); put(n === 3 ? 1 : 0); put(n >= 5 ? 1 : 0); put(Math.min(1, g.turns / 120));
    // the others, the one nearest to winning first
    let used = 0; for (let s = 0; s < 3; s++) {
      let q = -1; for (let i = 1; i < n; i++) { const o = (p + i) % n; if (!(used >> o & 1) && (q < 0 || Z.vp[o] > Z.vp[q])) q = o; } if (q < 0) { for (let i = 0; i < 19; i++) put(0); continue; } used |= 1 << q;
      const nd = goal - Z.vp[q], a = q * 8, Lq = D.lvl[q]; let r5 = 0, r3 = 0; for (let r = 0; r < 5; r++) r5 += Z.prod[a + r]; for (let r = 5; r < 8; r++) r3 += Z.prod[a + r];
      put(1); put(nd / 10); put(nd <= 1 ? 1 : 0); put(nd <= 2 ? 1 : 0); put(nd <= 4 ? 1 : 0); put(r5 / 25); put(r3 / 12); put(sum(g.players[q].res) / 10); put(cnt(D.hand[q]) / 4); put(Math.max(Lq[0], Lq[1], Lq[2]) / 5); put((Lq[0] + Lq[1] + Lq[2]) / 10); put(Z.metro[q]); put(Z.act[q] / 6); put(Z.ina[q] / 6); put(Z.town[q] / 4);
      put(g.longest.p === q ? 1 : 0); put(((q - g.turn + n) % n) / n); let b0 = 0, b1 = 0; if (Z.town[q] < 5) { walkOut(g, q, Z.dist, false); for (let v = 0; v < B.nV; v++) { const d = Z.dist[v]; if (d > 1 || !(Z.spot[v] > (d ? b1 : b0)) || !openAt(g, B, v)) continue; if (d) b1 = Z.spot[v]; else b0 = Z.spot[v]; } } put(b0 / 12); put(b1 / 12);
    }
    if (fi !== NF) throw new Error('feats: ' + fi + ' numbers, not ' + NF); return F;
  }
  const cnt = h => (Array.isArray(h) ? h.length : h);
  let NET = null;
  function setNet(o) { // { nf, h: [sizes], w: [numbers x 1000 as whole numbers: per layer, per neuron: bias, weights] }
    const L = []; let i = 0, a = o.nf; for (const b of o.h.concat([1])) { const w = new Float32Array(b * (a + 1)); for (let k = 0; k < w.length; k++) w[k] = o.w[i++] / 1000; L.push({ a, b, w, y: new Float64Array(b) }); a = b; } NET = o.nf === NF ? L : null; if (!NET) throw new Error('net for ' + o.nf + ' numbers, not ' + NF);
  }
  // the net in use, 16-bit numbers in base64 (tools/x/ck-embed.cjs writes this line)
  const TRAINED = null;
  if (TRAINED) { const s = root.atob(TRAINED.b), w = []; for (let i = 0; i < s.length; i += 2) w.push((s.charCodeAt(i) | s.charCodeAt(i + 1) << 8) << 16 >> 16); setNet({ nf: TRAINED.nf, h: TRAINED.h, w }); }
  function run(x) { let y = x; for (let l = 0; l < NET.length; l++) { const { a, b, w, y: z } = NET[l], last = l === NET.length - 1; for (let j = 0, i = 0; j < b; j++) { let s = w[i++]; for (let k = 0; k < a; k++) s += w[i++] * y[k]; z[j] = last || s > 0 ? s : 0.05 * s; } y = z; } return y[0]; }
  // how good the position is for p once it has done what it wants to do now
  const turnOf = g => (g.real === undefined ? g.turn : g.real); // after() makes it p's turn for a moment, also in the build step
  const rollsTo = (g, p) => ((p - turnOf(g) - 1 + 2 * g.n) % g.n) + 1;
  function judgeH(g, p, R) { const f = feats(g, p, R || rollsTo(g, p)); return Z.vp[p] < g.rules.vp ? run(f) : turnOf(g) === p ? 50 : 4 + run(f); }

  // ------------------------------------------------------------ what a card or a knight would bring, as a position
  const ALLC = [0, 1, 2, 3, 4, 5, 6, 7];
  function made(g, p, id, f) { const c = clone(g), D = X(c); c.phase = 'main'; c.turn = p; if (id) { const h = D.hand[p]; h.splice(h.indexOf(id), 1); } f(c, D, c.players[p].res); E.updateLongest(c); return c; }
  const likely = (g, q, c) => { // c cards of q, by what q makes: a count per kind (parts of a card add up to c)
    const sh = shares(g, q), t = sum(sh) || 1; return sh.map(x => c * x / t);
  };
  // the position with c unknown cards more: the mean over the kinds they are likely to be
  function withCards(s, p, q, c) {
    const L = likely(s, q, 1), res = s.players[p].res; let v = 0, w = 0; for (let r = 0; r < 8; r++) if (L[r] > 0.04) { res[r] += c; v += L[r] * judgeH(s, p); res[r] -= c; w += L[r]; }
    return w ? v / w : judgeH(s, p);
  }
  function roadsH(g, p, count) { // the best free roads: { s, e } or null
    let s = g, first = -1; for (let i = 0; i < count && E.roadsLeft(s, p) > 0; i++) { let b = null, bv = -1e9; for (const e of E.legalRoads(s, p)) { const c = clone(s); c.eOwner[e] = p; E.updateLongest(c); const v = judgeH(c, p); if (v > bv) { bv = v; b = { c, e }; } } if (!b) break; s = b.c; if (first < 0) first = b.e; }
    return first < 0 ? null : { s, e: first };
  }
  function robH(g, p, few) { // the best tile for the robber and whom to rob: { h, from, v }
    let L = E.robberHexes(g, p); const w = new Map(L.map(h => [h, hurt(g, p, h)])); L = L.sort((a, b) => w.get(b) - w.get(a)); const own = L.filter(h => !E.geo(g).hexVerts[h].some(v => g.vOwner[v] === p)); if (own.length > 2) L = own; L = L.slice(0, few || 8);
    let b = null; const c = clone(g), keep = g.robber;
    for (const h of L) { c.robber = h; const V = E.victims(g, p, h); if (!V.length) { const v = judgeH(c, p); if (!b || v > b.v) b = { h, from: -1, v }; continue; } for (const from of V) { const Q = c.players[from], num = Q.res; Q.res = T.hand(g, from) - 1; const v = withCards(c, p, from, 1); Q.res = num; if (!b || v > b.v) b = { h, from, v }; } }
    c.robber = keep; return b;
  }
  function cardsH(g, p, A) { // { m, cost } to try for real, { m, s } = the position it should lead to, or { m, v } = already judged
    const out = [], D = X(g), foes = T.others(g, p), none = [0, 0, 0, 0, 0], num = q => T.hand(g, q), res0 = g.players[p].res;
    const real = (id, L, cost) => L.forEach(a => out.push({ m: Object.assign({ t: 'ck.play', card: id }, a), cost: cost || none })), as = (id, a, s) => { if (s) out.push({ m: Object.assign({ t: 'ck.play', card: id }, a), s }); };
    const best = (id, s, c, from) => { const res = s.players[p].res; for (let i = 0; i < c; i++) { let b = -1, bv = -1e9; for (const r of from) { res[r]++; const v = judgeH(s, p); res[r]--; if (v > bv) { bv = v; b = r; } } if (b >= 0) res[b]++; } return s; };
    for (const id of new Set(D.hand[p])) { const list = () => T.CARDS[id].list(g, p); switch (id) {
      case 'irrigation': case 'mining': case 'encourage': case 'merchant': case 'smithing': case 'fleet': real(id, id === 'fleet' ? list().filter(a => res0[a.r] > 1 && E.rate(g, p, a.r) > 2) : list()); break;
      case 'engineering': real(id, list().slice(0, 1)); break;
      case 'crane': out.push(...improvements(g, p, 1, A, (k, v, cost) => ({ m: { t: 'ck.play', card: 'crane', k, v }, cost }))); break;
      case 'medicine': if (E.citiesLeft(g, p) > 0) T.corners(g, p, 1).forEach(v => { if (E.cityOk(g, p, v)) real(id, [{ v }], T.MEDICINE); }); break;
      case 'invention': { const own = T.tilesBeside(g, p), gain = a => PIP[g.hexNum[own.includes(a.h) ? a.h2 : a.h]] - PIP[g.hexNum[own.includes(a.h) ? a.h : a.h2]]; real(id, list().filter(a => own.includes(a.h) !== own.includes(a.h2) && gain(a) > 0).sort((a, b) => gain(b) - gain(a)).slice(0, 12)); break; }
      case 'roads': if (list().length) { const x = roadsH(made(g, p, id, () => {}), p, 2); if (x) as(id, {}, x.s); } break;
      case 'harbor': { const q = foes.filter(o => Z.city[o] > 0 && num(o) > 2).slice(0, sum(res0.slice(0, 5))); if (list().length && q.length) as(id, {}, made(g, p, id, (c, C, res) => q.slice(0, 2).forEach(o => { let b = -1, bv = -1e9; for (let r = 0; r < 5; r++) if (res[r]) { res[r]--; const v = judgeH(c, p); res[r]++; if (v > bv) { bv = v; b = r; } } const L = likely(g, o, 1), k = [5, 6, 7].sort((x, y) => L[y] - L[x])[0]; if (b >= 0 && L[k] > 0) { res[b]--; res[k]++; } }))); break; }
      case 'guild': list().forEach(a => { const L = likely(g, a.to, num(a.to)), k = ALLC.filter(r => L[r] >= 0.6); as(id, a, best(id, made(g, p, id, c => { c.players[a.to].res = Math.max(0, num(a.to) - 2); }), Math.min(2, num(a.to)), k.length ? k : [2])); }); break;
      case 'monoRes': case 'monoCom': { const max = id === 'monoRes' ? 2 : 1; list().forEach(a => { let c = 0; foes.forEach(q => { c += Math.min(max, 0.85 * likely(g, q, num(q))[a.r]); }); c = Math.round(c); if (c) as(id, a, made(g, p, id, (s, S, res) => { res[a.r] += c; })); }); break; }
      case 'spy': list().forEach(a => as(id, a, made(g, p, id, (c, C) => { C.hand[p].push('mining'); C.hand[a.to]--; }))); break;
      case 'sabotage': if (list().length) as(id, {}, made(g, p, id, c => { const o = T.sabotaged(g, p); Object.keys(o).forEach(q => { c.players[q].res = num(+q) - o[q]; }); })); break;
      case 'wedding': if (list().length) as(id, {}, made(g, p, id, (c, C, res) => { const o = T.guests(g, p); Object.keys(o).forEach((q, i) => { c.players[q].res = num(+q) - o[q]; const L = likely(g, +q, 1), k = ALLC.filter(r => L[r] > 0).sort((x, y) => L[y] - L[x]); for (let j = 0; j < o[q]; j++) res[k.length ? k[(i + j) % k.length] : 2]++; }); })); break;
      case 'tax': list().map(a => ({ a, w: hurt(g, p, a.h) + 0.5 * E.victims(g, p, a.h).length - (E.geo(g).hexVerts[a.h].some(v => g.vOwner[v] === p) ? 2 : 0) })).sort((x, y) => y.w - x.w).slice(0, 5).forEach(({ a }) => as(id, a, made(g, p, id, (c, C, res) => { c.robber = a.h; E.victims(g, p, a.h).forEach((q, i) => { c.players[q].res = num(q) - 1; const L = likely(g, q, 1), k = ALLC.filter(r => L[r] > 0).sort((x, y) => L[y] - L[x]); res[k.length ? k[i % k.length] : 2]++; }); }))); break;
      case 'treason': foes.forEach(q => { const K = T.knightsOf(g, q).sort((a, b) => a.s - b.s || a.on - b.on)[0]; if (!K) return; const s = made(g, p, id, (c, C) => { C.kn = C.kn.filter(k => k.v !== K.v); }), x = postH(s, p, K.s, K.on); as(id, { to: q }, x.s || s); }); break;
      case 'intrigue': list().forEach(a => { const k = T.knightAt(g, a.v), to = T.reach(g, k.p, k.v).to; as(id, a, made(g, p, id, (c, C) => { if (to.length) T.knightAt(c, a.v).v = to[0]; else C.kn = C.kn.filter(j => j.v !== a.v); })); }); break;
      case 'diplomacy': list().forEach(a => { const mine = g.eOwner[a.e] === p, s = made(g, p, id, c => { c.eOwner[a.e] = -1; }); as(id, a, mine ? (roadsH(s, p, 1) || { s }).s : s); }); break;
    } }
    return out;
  }
  function postH(g, p, s, on) { let b = { v: -1, s: 0, j: judgeH(g, p) }; for (const m of T.postSpots(g, p, s)) { const c = clone(g); X(c).kn.push({ p, v: m.v, s: m.s, on, rest: 0, up: 0 }); E.updateLongest(c); const j = judgeH(c, p); if (j > b.j) b = { v: m.v, s: m.s, j, s1: c }; } return { m: { v: b.v, s: b.s }, s: b.s1 }; }
  function knightsH(g, p) {
    const out = [], D = X(g), K = T.knightsOf(g, p).filter(T.ready); if (!K.length) return out;
    const by = K.filter(k => E.geo(g).V[k.v].hexes.includes(g.robber));
    if (D.attacks && by.length) { const b = robH(g, p, 5); if (b) for (const k of by) { const s = clone(g); s.phase = 'main'; s.turn = p; T.knightAt(s, k.v).on = 0; s.robber = b.h; if (b.from >= 0) { s.players[b.from].res = T.hand(g, b.from) - 1; const L = likely(g, b.from, 1), r = L.indexOf(Math.max(...L)); s.players[p].res[r]++; } out.push({ m: { t: 'ck.chase', v: k.v, h: b.h, from: b.from }, s }); } }
    for (const k of K) { const R = T.reach(g, p, k.v); for (const f of R.foes) if (f.s < k.s) { const m = { t: 'ck.displace', v: k.v, to: f.v }, s = after(g, p, m); if (s) out.push({ m, s }); } for (const to of R.to) { const m = { t: 'ck.move', v: k.v, to }, s = after(g, p, m); if (s) out.push({ m, s }); } }
    return out;
  }

  // ------------------------------------------------------------ the turn: move after move on copies, the best few go on
  const keyOf = s => { const D = X(s); let k = s.robber + '|' + D.merch.h + '|' + D.fleet; for (const P of s.players) k += '|' + (Array.isArray(P.res) ? P.res.join() : P.res); k += '|'; for (let e = 0; e < s.eOwner.length; e++) if (s.eOwner[e] >= 0) k += e + ','; for (let v = 0; v < s.vOwner.length; v++) if (s.vOwner[v] >= 0) k += v + ':' + s.vLevel[v]; return k + D.lvl.join() + '|' + D.walls + '|' + D.kn.map(q => q.v + '.' + q.s + q.on + q.up).sort() + '|' + D.hand.map(h => (Array.isArray(h) ? h.slice().sort().join() : h)).join(';'); };
  function optionsH(g, p, A, inBuild, deep) {
    const P = g.players[p], L = builds(g, p, A), out = []; if (!inBuild) L.push(...cardsH(g, p, A), ...knightsH(g, p));
    for (const x of L) {
      if (!x.s) { x.tr = E.canPay(P.res, x.cost) ? [] : inBuild ? null : tradesFor(g, p, x.cost, A); if (!x.tr) continue; x.s = after(g, p, ...x.tr, x.m); if (!x.s) continue; }
      out.push(x);
    }
    if (!inBuild) for (let r = 0; r < 8; r++) if (P.res[r] >= E.rate(g, p, r)) for (let w = 0; w < 8; w++) if (w !== r && g.bank[w] > 0) { const m = { t: 'bank', give: r, get: w }, s = after(g, p, m); if (s) out.push({ m, s }); }
    for (const x of out) if (x.v === undefined) x.v = judgeH(x.s, p);
    return out;
  }
  function planH(g, p, A, inBuild) {
    const v0 = judgeH(g, p), seen = new Set([keyOf(g)]), all = []; let best = { v: v0 }, beam = [{ s: g, v: v0, x: null }], left = H.MAX;
    for (let d = 0; d < H.D && beam.length && left > 0 && best.v < 40; d++) {
      const kids = []; for (const b of beam) { if (left-- <= 0) break; for (const x of optionsH(b.s, p, A, inBuild)) { if (x.v > best.v) best = { v: x.v, x: b.x || x, n: d + 1 }; const k = keyOf(x.s); if (seen.has(k)) continue; seen.add(k); kids.push({ s: x.s, v: x.v, x: b.x || x }); } } if (H.LOOK) for (const k of kids) if (k.v > best.v - 0.3) all.push(k);
      kids.sort((a, b) => b.v - a.v); beam = kids.slice(0, H.W);
    }
    if (H.LOOK && best.v < 40 && all.length) { // the best few once more, over the next roll of the dice
      all.sort((a, b) => b.v - a.v); let top1 = { w: expect(g, p) + H.EPS, x: null, v: v0 }; for (const k of all.slice(0, H.LOOK)) { const w = expect(k.s, p); if (w > top1.w) top1 = { w, x: k.x, v: Math.max(k.v, v0 + 2 * H.EPS) }; } return { v0, v: top1.v, x: top1.x };
    }
    return { v0, v: best.v, x: best.x || null };
  }
  function offerH(g, p, A, now, cost) { // one card for one: what helps me most, now or for something I lack one card for
    const P = g.players[p], made1 = g.offered || []; if (g.phase !== 'main' || g.offers >= H.MAXOFF || E.can(g, p, 'offer') !== true || !T.others(g, p).some(q => T.hand(g, q) > 0)) return null;
    const c = clone(g); c.phase = 'main'; c.turn = p; const L = builds(g, p, A).filter(x => { let m = 0; for (let r = 0; r < 8; r++) m += Math.max(0, (x.cost[r] || 0) - P.res[r]); return m === 1; }).slice(0, 25); let b = null, bg = H.OFF;
    for (let w = 0; w < 8; w++) for (let r = 0; r < 8; r++) {
      if (r === w || P.res[r] < 1 || (cost && !(P.res[w] < (cost[w] || 0) && P.res[r] > (cost[r] || 0)))) continue; const give = zero8(), get = zero8(); give[r] = 1; get[w] = 1; if (made1.includes(E.offerKey(give, get))) continue;
      const res = c.players[p].res; res[r]--; res[w]++; let v = judgeH(c, p); for (const x of L) if ((x.cost[w] || 0) > P.res[w] && E.canPay(res, x.cost)) { const s = after(c, p, x.m); if (s) v = Math.max(v, judgeH(s, p)); } res[r]++; res[w]--; if (v - now > bg) { bg = v - now; b = { t: 'offer', give, get }; }
    }
    return b;
  }
  const zero8 = () => [0, 0, 0, 0, 0, 0, 0, 0];
  function turnH(g, p, A) {
    const inBuild = g.phase === 'build', D = X(g); if (inBuild) g.real = g.turn; const { v0, v, x } = planH(g, p, A, inBuild), P = g.players[p];
    if (x && v > v0 + H.EPS) { if (x.tr && x.tr.length) return (v < 40 && offerH(g, p, A, v0, x.cost)) || x.tr[0]; return x.m; }
    if (inBuild) return { t: 'end' };
    if (D.harbor.some(c => c > 0)) { // the offers of a Commercial Harbor: the card I miss least
      const L = [0, 1, 2, 3, 4].filter(r => P.res[r] > 0).map(r => { P.res[r]--; const w = judgeH(g, p); P.res[r]++; return { r, w }; }).sort((a, b) => b.w - a.w)[0], to = T.others(g, p).filter(q => D.harbor[q] > 0 && T.hand(g, q) > 0 && T.corners(g, q, 2).length)[0];
      if (L && to !== undefined) { P.res[L.r]--; const w = withComm(g, p, to), pr = Math.min(1, T.hand(g, to) / 5); P.res[L.r]++; if (pr * (w - v0) > 0) return { t: 'ck.offer', to, r: L.r }; }
    }
    return offerH(g, p, A, v0, null) || { t: 'end' };
  }
  function withComm(g, p, q) { const L = likely(g, q, 1), res = g.players[p].res; let v = 0, w = 0; for (const r of [5, 6, 7]) if (L[r] > 0) { res[r]++; v += L[r] * judgeH(g, p); w += L[r]; res[r]--; } return w ? v / w : -1e9; }

  // ------------------------------------------------------------ Hard's answers
  function giveH(g, p, count, only) { // the cards it misses least, one by one
    const res = g.players[p].res, keep = res.slice(), out = zero8(); for (let i = 0; i < count; i++) { let b = -1, bv = -1e9; for (let r = 0; r < 8; r++) if (res[r] && (!only || only.includes(r))) { res[r]--; const v = judgeH(g, p); res[r]++; if (v > bv) { bv = v; b = r; } } res[b]--; out[b]++; }
    g.players[p].res = keep; return out;
  }
  // the setup: the others are expected to take the best open corners, then the finished table is judged
  function setupH(g, p) {
    const w = AI.weights(g, 'hard'), pickFor = s => { const q = s.order[s.step]; if (s.sub !== 'settle') return AI._x.hardSetup(s, q); const have = AI.prodOf(s, q), none = have.every(x => x === 0); return { t: 'settle', v: top(E.setupSpots(s), v => AI.spotValue(s, v, w, none ? null : have, 'hard')) }; };
    const at = s => judgeH(s, p, ((p - s.turn + s.n) % s.n) + 1);
    // (the others' cards are only a count here: a list while the rules deal, then a count again)
    const put1 = (s, m) => { const c = clone(s), q = s.order[s.step], P = c.players[q], hid = !Array.isArray(P.res), n = hid ? P.res : 0; if (hid) P.res = c.players[p].res.map(() => 0); const d = E.apply(c, q, m); if (hid) d.players[q].res = n + sum(d.players[q].res); return d; };
    const roads = s => E.geo(s).V[s.lastV].edges.filter(e => s.eOwner[e] < 0).map(e => ({ t: 'road', e }));
    const second = s => { let b = null, bv = -1e9; for (const v of E.setupSpots(s)) { const c = put1(s, { t: 'settle', v }); for (const m of roads(c)) { const q = clone(c); q.eOwner[m.e] = p; const x = at(q); if (x > bv) { bv = x; b = { v, m, c }; } } } return b; };
    function finish(s) { while (s.phase === 'setup') { const q = s.order[s.step]; if (q === p && s.sub === 'settle') { const b = second(s); s = put1(b.c, b.m); } else if (q === p) s = put1(s, AI._x.hardSetup(s, p)); else s = put1(s, pickFor(s)); } return at(s); }
    if (g.sub !== 'settle') return top(roads(g), m => finish(put1(g, m)));
    const first = !g.vOwner.includes(p), L = E.setupSpots(g).map(v => { const c = put1(g, { t: 'settle', v }); return { m: { t: 'settle', v }, c, s: first ? AI.spotValue(g, v, w, null, 'hard') : Math.max(...roads(c).map(m => { const q = clone(c); q.eOwner[m.e] = p; return at(q); })) }; }).sort((a, b) => b.s - a.s).slice(0, first ? H.S1 : H.S2);
    return top(L, x => finish(put1(x.c, AI._x.hardSetup(x.c, p)))).m;
  }
  function rolled(g, p, t) { // the position after a roll of t: what everybody gets, or what p gives back on a 7
    const c = clone(g), P = c.players[p]; if (Array.isArray(P.res)) c.players.forEach(Q => { if (Array.isArray(Q.res) && Q !== P) Q.res = sum(Q.res); });
    if (t === 7) { if (sum(P.res) > E.handLimit(c, p)) giveH(c, p, sum(P.res) >> 1).forEach((x, r) => { P.res[r] -= x; }); return c; }
    for (let h = 0; h < c.hexNum.length; h++) if (E.hits(c, h, t) && !E.blocked(c, h)) for (const v of E.geo(c).hexVerts[h]) { const o = c.vOwner[v]; if (o < 0) continue; const y = E.yields(c, h, v); if (o === p) for (let r = 0; r < y.length; r++) P.res[r] += y[r]; else c.players[o].res += sum(y); }
    return c;
  }
  function expect(g, p) { let s = 0; for (let t = 2; t <= 12; t++) s += judgeH(rolled(g, p, t), p) * (t === 7 ? 6 : PIP[t]) / 36; return s; }
  // Alchemy: the roll that helps me most, if it beats an ordinary one by more than the card is worth
  function diceH(g, p) {
    const V = [], c0 = clone(g), D = X(c0); D.hand[p].splice(D.hand[p].indexOf('alchemy'), 1); const draw = (() => { const c = clone(c0); X(c).hand[p].push('mining'); return judgeH(c, p) - judgeH(c0, p); })();
    let mean = 0; for (let t = 2; t <= 12; t++) { V[t] = judgeH(rolled(c0, p, t), p); mean += V[t] * (t === 7 ? 6 : PIP[t]) / 36; }
    let b = null, bv = -1e9; for (let y = 1; y <= 6; y++) for (let r = 1; r <= 6; r++) { let v = V[y + r]; for (let k = 0; k < 3; k++) { const l = D.lvl[p][k]; if (l > 0 && r <= l + 1) v += draw / 6; } if (v > bv) { bv = v; b = { t: 'ck.alchemy', y, r }; } }
    const loss = judgeH(g, p) - judgeH(c0, p); return bv - mean > loss + H.ALCH ? b : null;
  }
  const top = (L, f) => { let b = L[0], bv = -1e9; for (const x of L) { const v = f(x); if (v > bv) { bv = v; b = x; } } return b; };
  function hard(next, g, p, A) {
    const phase = g.phase, d = E.phaseData(g), D = X(g), P = g.players[p], t = phase, judge1 = f => { const c = clone(g); f(c, X(c), c.players[p].res); return judgeH(c, p); };
    const newCard = id => judge1((c, C) => { C.hand[p].push(id); });
    switch (phase) {
      case 'setup': return H.SETUP && g.x.on[0] === 'ck' ? setupH(g, p) : null;
      case 'roll': return (!D.force && D.hand[p].includes('alchemy') && diceH(g, p)) || next();
      case 'robber': { const b = robH(g, p, 10); return b ? { t: 'robber', h: b.h, from: b.from } : next(); }
      case 'discard': return { t: 'discard', cards: giveH(g, p, g.discard[p]) };
      case 'trade': {
        if (g.offer.stage !== 'ask') return next(); const o = g.offer, no = { t: 'answer', yes: false }; if (!E.canPay(P.res, o.get) || o.gx || o.wx) return no; const his = E.publicVP(g, o.from); if (his >= g.rules.vp - 2) return no;
        const a = judgeH(g, p), b = judge1((c, C, res) => { for (let r = 0; r < 8; r++) res[r] += o.give[r] - o.get[r]; }); return { t: 'answer', yes: b - a > (his > E.publicVP(g, p) + 1 ? H.LEAD : H.ACC) };
      }
      case 'main': case 'build': return turnH(g, p, A);
      case 'ck.pillage': return { t, v: top(T.plainCities(g, p), v => judge1((c, C) => { c.vLevel[v] = 1; C.walls = C.walls.filter(u => u !== v); })) };
      case 'ck.reward': return { t, k: top([0, 1, 2].filter(k => g.decksLeft[k] > 0), k => { let s = 0, w = 0; for (const id of Object.keys(T.COUNT[k])) { const c = T.COUNT[k][id] - D.hand[p].filter(x => x === id).length; if (T.POINT.includes(id)) { if (!D.pts.some(L => L.includes(id))) { s += judge1((q, C) => { C.pts[p].push(id); }); w++; } } else if (c > 0) { s += c * newCard(id); w += c; } } return s / w; }) };
      case 'ck.toss': return { t, i: top([...new Set(D.hand[p])], id => judge1((c, C) => { C.hand[p].splice(C.hand[p].indexOf(id), 1); })) };
      case 'ck.aqua': return { t, r: top([-1, 0, 1, 2, 3, 4].filter(r => r < 0 || g.bank[r] > 0), r => judge1((c, C, res) => { if (r >= 0) res[r]++; })) };
      case 'ck.flee': return { t, to: top(T.reach(g, p, d.from).to, v => { const c = clone(g); X(c).kn.push(Object.assign({ p, v }, d.kn)); E.updateLongest(c); return judgeH(c, p); }) };
      case 'ck.pay': return { t, cards: giveH(g, p, d.left[p], d.why === 'harbor' ? [5, 6, 7] : null) };
      case 'ck.guild': { const from = g.me.peek.res.slice(), out = zero8(), res = P.res; for (let i = 0; i < d.count; i++) { const r = top(ALLC.filter(x => from[x] > 0), x => { res[x]++; const v = judgeH(g, p); res[x]--; return v; }); from[r]--; res[r]++; out[r]++; } return { t, cards: out }; }
      case 'ck.spy': return { t, i: top(g.me.peek.cards, newCard) };
      case 'ck.desert': return { t, v: top(T.knightsOf(g, p), k => judge1((c, C) => { C.kn = C.kn.filter(j => j.v !== k.v); })).v };
      case 'ck.post': return Object.assign({ t }, postH(g, p, d.s, d.on).m);
      case 'ck.roads': return { t, e: (roadsH(g, p, 1) || { e: -1 }).e };
    }
    return null;
  }

  function choose(next, st, p, rng) {
    const lvl = st.players[p].level || 'medium', phase = st.phase; rng = rng || Math.random;
    if (lvl === 'hard' && NET && (phase !== 'roll' || X(st).hand[p].includes('alchemy'))) { if (phase === 'trade' && st.offer.stage !== 'ask') return next(); const g = look(st, p), m = hard(next, g, p, ctx(g, p, lvl, rng)); if (m) return m.t === 'end' && phase === 'main' && st.x.on.length > 1 ? next() : m; }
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
  E.X.ai('ck', { choose });
  if (node) module.exports = { choose, look, value, ctx, risk, feats, NF, rollsTo, judgeH, setNet, tune(o) { if (o.net) setNet(JSON.parse(require('fs').readFileSync(o.net, 'utf8'))); if (o.net === null) NET = null; Object.keys(o).forEach(k => { if (k in H) H[k] = o[k]; }); } };
})(typeof window !== 'undefined' ? window : globalThis);
