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
  const H = { W: 4, D: 6, MAX: 40, EPS: 0.004, OFF: 0.03, ACC: 0.15, LEAD: 0.3, MAXOFF: 2, SETUP: 1, S1: 7, S2: 5, ALCH: 0.05, LOOK: 0 };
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
  const TRAINED = { nf: 237, h: [64,24], b: '7v99ABAF4AGsAHkBuP94ADMAMP9Y/1MCPf/J/NwAh/9nAP3/OADHAKUBeP9EAJP/+ADq/GX/vAB+/2f/QQAKABcDGwCVAAAAeP9FAJMA0f/MALT/mgASAGv+hv8JAOv99APJAD0BiABD/2EAAgCG/1oAWwBZACz/zf86/+IAjv8rANr/BAAUAEkAhv/J/wD/Ov8u/0YACv9DAAQAvgCj/wQBZf/y/8cAU/9tAD//dgDQALkCKP8aAMT/lABa/x4Av//s/wAC7v6z/fT/6/8r/3gBhP/OAU0ACQA6AOv/dwK+Ae3/DAHP/VAB4ACV/5b/uwBc/w7/QP2t/4D9FQCM/20A8P5tAMv+agBg/7T9AwDbACIBCQG7AGD/Xf8tAIv/ogE0/YwCQ/1BAAcBCwGVAaP9x//MAKsBewCzAPH+/QBtAggA/ACTAC79wgEv/6YA8P/pAKf/QQAUANcAOv///5AG4/+0/1D/oP3s9Rj5DQ6CB2ECqP5n/6IMsgNF/xP/8QC9+7AAtgTPAmruoASLA6nz9gCb/An8K/2z/8z/DP5w/wX+IgALALUDOAE//k//8gQSAA7+GwAhACQBVwNX/9X/df8z/5n/4P+8/2oBvgDOAB8AxPzwAVQAvwAAAP3/AwD//wEAAAD///7//v//////AgAEAP7/AAAAAP7/AAD+/////v////3/AQD//////v/+//////////v//f/+//////8AAP/////+///////////////8//3//v/6/wAA/v8BAAIAAAAAAAEA//////////////////////7//v8AAAAA//8AAAAA/P8AAAAA/////wAA///+//////8BAP7//v///wAAEwABAAAA//////7/AAD+/////f/////////+/wEAAQD///7/AAD//wEABAD+/wAA/f8EAB8A//8AAAIAAAADAP7/AAABAAAA//8BAAIA//8CAAEAAAAAAP7/AwAAAAAAAAACAAIAAQABAAEA//8AAAAAAAD+/wAAAwD+//////8AAAIA+/8AAP//AwD//wAA///9/wEAAgABAP7/AAAAAAEAAAD9//r////+//7//P///wAAAQAAAAAAAAD//5n/AAADAAQAAAD8/////v8AAP////8BAP////8AAAAA/////wAAmf///wAABwADAAAA/v/+/wAA/v/+//7//////wMAAAD///7///////7/AAAHAAQAAAD//////////wAA//8AAAAAAQABAP//AQD+/wAA/v8DAP//AQABAAIAAAABAAAAAAAFAAYA//8BAAAAAAAAAAAAAAABAAEA/v8AAAEA+P8AAP/////+/wEAAQD9/wEAAAAAAP////8AAP//AAAAAP//AAACAP7//P////n/AQD+/wAAAQABAAIAAAAAAAAAAAABAAAAAQAAAAEAAQACAAEAAQAAAAAAAAABAAEA//8BAAAAAAAAAAAAAQABAP7/AQAAAAAA///+/wEAAgD+////AQABAP//AQAAAAEA/v8DABQA9v///wAAAQABAAEAAQD///7/AgD///7/BAAGAAMA/v8AAAAAAgADAAIA//8AAAEA//8AAAIAAgABAAEA9v/7////AgADAPv//f8BAAAAAAABAAEAAQAAAAEA//8AAAQA//8AAAIABgABAAEAAQADAP//AwAAAP3/AAADAP7////+/wAA/v8BAP/////+//7/AQADAAEAAAD+////AQAAAAIAnP////7//v8BAP//AQABAAMAAgACAAEAAAAAAAEAAgABAAIAAACc/wMA7P/3//3/AAD//wIAAQABAAEAAgABAP//AwD//wEAAAAEAP///v8AAAIA//////////8BAP/////9/wAAAQABAAMA/v8BAP3/9P9K+iwTVw9RB4gAnwFL/6n9Yf+r/6H+AgM3/2j/BgA2AJ0Arf/s/8v+GABK/0X81f/BAAsCrwGdAGwBhQFs/RAAFwBbAKUAKgBfAA0Aiv85/+T/oQAWAWYBcQL8Ap8ALvWpAAv7ggDfANoAOQHd/6f+j/6n/j7/9/1uAW0BRQCx/iIATvt3+8cCZPtL/NwD8v2j/64AgP+r/xMASP/D/xcAXf99/xgAlf97AlX+TgG+/9392f/4/t//H/5zAmb+ZgDK/w0CtwMuA4QBq/+//bH+iP9q/xMBJwEr/tIAtwJPDt4BTQHV/tn9J/+NAbsAkAAoABQAtv73/uQArv/E/7T/YPuD/8IDr//Q/1r+EP9D/mkApP8A/5T/nP8+AfP/6/7x/9cCLvn8/00DEv2CAlIA4AOMA3wB4/+4/NECs/2vAosBXwGC/rH/vv5f//v/z/3cAXkBDQGbALT/C//q/zfv6P6lADgAJQHx9gcBkf/i//UAFwECACYCJgD2/xUBZQBwATEAjf/I/6oFBwCJABz1w/6oBkv8lwE8ALb/AgAHAHf/bwD8/5cCZAEY/4EAogOKAcz/Kv/v/p76PAqnBcn/yv/V/5T+c//H/6b/AgGqAbv/kwCFARAA/QAAAAQAAAD7//3/AAABAP///f8AAAEA/f8DAAUAAQABAAEA/v/+/wEA/v8BAAAAAQD+/wQAAQD//wAAAwAAAP3///8BAAAAAQAAAAIAAQD//wAAAAABAAAA/f8BAP7/AAACAAEA/////wEAAAD//wIA////////AAD+/wAAAQABAAIAAwABAAEA/f8CAAEA/v8AAAAA//8BAAEAAAD///////8AAAEAAAACAAAABAD9/wEAAQD//wAAAAD//wYA/v8BAAIABgAcABAA/P8AAP7/AAAAAAIAAwD//wEA/P8DABcAAQABAAAAAAD9/wMAAAD9/wYAAAD/////AQD//wAA//8GAPb/BAADAP//AwD8//z//v/9//7/AAD7//z/+/8BAAAAAgADAAEABAABAP///v8AAAAAAwADAAMAAgAFAAYAAQD//wEA9/8BAAQA//8CAP////8GAAMABQABAP//AQAAAP3/AAAAAMr/AwABAAAAAAAAAAAA/v8CAAAA/////wIAAQD9/wAA///9/wMAyv8CAAEAAAAEAAEAAAADAAIAAAABAP///v8DAAIAAgD///3/AQADAAQAAQDs/wIAAwACAAMAAwACAAIAAQAEAAEABAD9/wUAAgAFAAAA/v8IAAEA/v8CAAIAAwADAAAA//8DACAA/v8EAAAAAAD9//7/AQAAAAQAAAD+/wMABgAAAP/////9//7/AgACAAMA//8AAAAAAAD//wEAAQABAP7//v////7//v8AAP//AgD+////AgAAAAEAAQACAAIAAgD//////////////////wUABAD4/wMAAwD9/wAAAQD//wIAAgD//wEA//8BAAQAAQAAAAEABgAFAPv/AAD//wAAAQAAAAIAAAAAAAAA///+/wgAAwACAP7/AQD+/wAA/v/8/wEA/P8AAPz/AAABAAEA//8CAAEABAAHAAIAAwAAAAEAAgABAAAAAQABAP3/AQADAAEAAAD+/wAAAAAAAAAAAQAAAAMAAwAAAAMA///+/wMAAAABAAQA/f/+/////////wEAAAD7/wcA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AAAAAAAA//8DAP///P//////+f8AAAMA+P8EAAUA/f8AAAMA/f8AAAEAAAD+//7/AQD5//7/AAD///j/NAAHAAQA+////wAAAAAAAAcA+/8EAP//CgDk/ygAAQD+//7/AQAAAAMACQACAP//AAAIAAEABAD9/wIAAgAGAP//AwADAP////////7/+/8DAAMAAgD2//H/BwD//wEA9v/2//z/AwACAAEA/v///wAABwADAAEACQD6/////f8EAAUA+/8AAAEA/v8BAAIABwD/////AQD+/wUA+f/8/wUAAQD///3/AAD+/////////wEA/f8AAAEA/v8GABv//v8EAAQAAQD//wMAAwD//wMAAQACAAAABAABAAIA/f8AAP//G//2/wAA8P8CAAQA//8BAAAA/////wIAAgD//wIA/v8AAAAA/v///wAAAAA3AAEAAQAAAP//AAD9/wAA+/8GAAAAAgADAAEAAAD+////+P8lAA4ABQADAAIAAQAFAP7//v9EAFEAAAADAP//AAAAAAEAAwACAAIAAQAEAP//CQACAPf////0//7/BwANAPv/AgD+/wEA+v/9/wEAAQD7//r///8EAPr/9v////P/AgD6/wAA/v8HAP///v8CAAIAAgD//wEA+//6///////5/wQAAwABAAMAAgACAP7//f8CAP////8AAP3/AAD///j/AQD9/wMA+f8TAAwABAD5//7/AwAAAAEABwACAP////8KABcAFgD/////AwAFAAAACAAHAAIA///7/wIA7P87APv/BAAFAAEAAwAAAP//DgD9/wIABgAEAP7/AAAAAAwA8f/6/wIA/f8iAPX/+P8DAP7/AgD+//b/+//4//3/9v/x/wUAAAAKAA0ACwD///j///8HAPr/BQAGAAMABwAHAA0ACAAEAAMA9v/9/wcADQADAAcACAARAP//AgD7//7//P8EAAIAaP/8//7//v8CAP3/AgABAAQAAwAEAP///v8DAAcABQACAP7/9/9o//v/AwAfAAkAAAAAAP7/BAACAAIABwD///z//v8GAPr/+v/+/wMAAgAJAFQA/P8CAAMA/v8AAAUABAACABAACAAGAAYACgD8/wMAAAACAPX/BAD+/wAAAAAEAAIA///+/wIACgALAAAA/v/9////AwACAAQAAgD9//z/AwABAAMABAAAAAAAAgAPAP7/BgABAAIA//8CAAEAAgABAAIAAQAAAAIAAwAFAAIAAwAFAP///////wAAAQACAAIAAgACAAEAAwACAAMA//8BAP3/AQABAP//BQAGAAQA///+/wIAAgACAAAABwABAAQABgAEAAMAAQAHAPr/CQAAAAUAAAAHAAEAAwADAAQAAgD8/wMAFwAoAAAAAwAGAAIAAQACAPv/AAADAAEA+//p/wwA/P///wUAAgACAAIAAwABAAEA///8//3/AAABAAIA+f8BAPz/AQACAPr/+//9/wEAAAD+/wIAAwACAP///f/9//X/BAD//wIAAQD9/wMA//8FAP3/AgACAAUABwAAAAMA/f8HAAMA/v8BAAIAAQAMAP//BwAEAAQAAgACAPX///8BAP3/BgCx//z////7/wMA/f8AAAAABQABAAEAAAD//wQABQAEAAQA///8/7H/AgDt/+//+/8FAAQAAwACAAUAAQACAAEAAAD9/wEAAwD//wEAAAAAAP//8v/+/wAAAgAAAAYAAwACAPb/BAACAAQABgAAAP7///8AAAIADwD9//3/AQACAAAAAQAAAAAA+f8HAAEAAgD//wAA//8AAP//AAABAP////8BAAAAAQADAP7////+/wIA/v/+/wAAAgD///////8BAAAA/////////v///wAAAQD+/wAA/f/+/wEAAAAAAAAAAAAAAAAAAQACAAEAAwABAAIAAQABAAEAAAAAAAAAAwD/////AQACAAEAAAABAAAAAQABAAAAAgAAAP//DQAKAP//AAABAP//AAD/////AQD///7/AAD//wgAAAD8//7/AAAAAAAAAgD//wEAAAD7//X/FQD///3/AAAAAAEAAAD//wQAAAD+//7/AgAAAAAAAAD+//n//v///wAA/v/7//z/AQD///7/AAD//wAAAQACAAAAAwABAAAAAAABAAAACQD9/wIAAwABAP7//v8BAP//AQD///3/+v8DAP//AAAAAAYA///9/////v8BAAAA+//+////AQAAAMT/AAABAP7/AAD//////v/+/wAAAQD//wIAAAADAAIAAQD+/wEAxP8AABQA//8CAAMAAwD+/wEAAgACAAMAAAAAAP7//v8CAPz/AAACAAEAAAAGAAcAAQABAAEAAwADAAMACwADAAAAAwAAAAMAAAD+/wAA/v8kAP3/CQAEAAcA///9///////r/73/+/8GAPv//v/+/wAA/P8BAAoAAAD+/wUA9//8/wUA/f/7//3/AQD8/wEA//8EAP7/AQD8/wIA/f8BAPr/AAABAPz/+f/8////CQD9//7//v8EAAMA/v8BAAEAAQAEAAkA/f/9/wMADgADAP7//P8CAPz//f8KAPv/9v8HAAYAAwD/////+/8BAAYAAgD9/wsAAgDr/yEAAAD+//n/AQD+/wEACQABAAEA/f8IAC4AHgAGAAEA+f8BAAAABAAEAP3/AgAFAPv/xf8KAPf/CQAEAP7/BwAAAP7/FwD8//7/+v/6/wUABQACAPX/EgAIAAAA/f/+/xUAAAD9////BAABAAUA/P/9/wcAAgAEAAEA/f8AAAYA///o//T/AgD+//X/9//5/woAAwACAPj/CQACAOz/AwAEAAEABgAEAAYA/v8BAPn/AwD5//7/AgADAAAAuf/8//L//f8DAAIAAAAAAAIABAABAAgA9//7//v//v8EAPr/AAC5////3P/W//z/+////wEA9v/7//7/+v8HAP7/BgAGAPz//v8DAP3//v8AANj/+P/+////9f/7//v/+v/w/xYA9f/3/w4A/v8EAPv/AAD//x8ACgAEAAEAAAAAAP3///8AAPb/HQAAAP////8AAAEABAD//wMA//8AAAQA///8////AQABAAIAAQAAAP///f8AAAAAAAABAAAA////////AQAAAAAAAAD//wAA+////wAA/v///wEAAQAAAAAAAAAAAAEAAgABAAIAAAAAAAAA//8AAP//AQACAAEAAAD//wIAAAAAAAAAAAD//wEA///+/wEA//8EABIACQD//wEA/v8AAP//AQACAAAAAQAAAAIA+v8WAAAA//8AAAAA//8AAAcA//8BAAEADgD5/x0A/f/+////AAAAAP7/AAACAAAAAAAAAP3///8AAAAA/P8HAAMAAAABAPz/BAD//wAAAAD//////v///wEAAAACAAEA//8AAP3//v///wMA//8CAAIAAwABAPv//f///wEAAQD+/wEAAAD+//7/AQAAAP7/AQD/////AAAAAP//AAAAAAAA/v+q////+////wAA/f////3/////////AAD+/wEA//8AAP/////+/6r////x/+n/AAAAAAAA//8BAAIAAgACAAEAAgACAAMAAgD+/wMAAAAAAAEA+v/8/wAAAQAAAAEAAgABAP////8BAAIA/f///wAA//8AAPz/9f/v/w0AAwAAAAAAAAD/////BAD3//H/AgD+/wcAAAD+/wYA/f8DAAEA8//+//z/AgD8/////f8BAAcA/f8GAAAAAAABAAAAAQAAAP//AQD//wEA///9/wMAAQAAAAQA/v///wIAAQAEAAAABQAFAAUAAgABAPz/9/8CAAUA9//9//v////6//j/CwABAP7/AgD+//7/AwAAAAAA//8CAAIA/v8BAPz/BQAMAAIA/////wsAAAAIABoAAgAFAAIAFgA/AA0A/f8HAAQA/v///wEABQAAAP7/AAD5/+H/JwD4/wEAAgD+/w4AEAAFAAUAAAD8//7/CgD9////AQACAPz/9v8BAAMAAwD+//3////+/wEAAAD9/wAA//8IAAEA/P8FAAAA/v/8/wQABgD7////BwAFAAMAAQAAAPv/BwAAAAsACgABAP7/BAABAAQA+v8AAAQADQADAAEA/P///wEAAAACAGv//f8FAP7/AgD+/////f8EAAAAAwABAPr/BQAEAAEAAAABAPf/a//5//r/BwACAAIAAQAAAP3//v//////AQD+//7/AwABAAUA/v8AAP//AgBEAAYAAAACAP//AgACAAQABwAEAAIA+//+/wEA/////wAA/v8TAAkABgAAAAEAAQABAP//AAAAAAsAAQABAP//AAAAAP7////+/wIA//8BAAEAAQADAP7////9/////v/+////AQD//////v8AAAAAAAAAAP7///////3//v8AAAAA/////wIAAgAAAP//AQABAAEAAQAAAAAA/v/+/wAAAAAAAAEAAQD+/wEAAQABAP//AAAAAAAA//8AAP7///8AAAAAAQD//wIA//8CAAUAAAD+////AQD//wEACgAAAAIAAAAKAAsAJQAAAAAA/v8AAAIA///7/wAAAQD///v//v8IAAAAAAABAP//AgACAAIA/P8AAAEA/v8BAAAAAQAAAAMA/v8AAP//AAAFAP///v8AAP//AQD//wAA//////////8EAAAAAAAAAP7///8DAAQAAgACAAAAAQABAAQA/f8DAP7////7/wEA//8AAAAAAgACAAAAAQD+/wAAAAD//wAAAAABAAAAq/////3//f8BAAAAAAABAP//AQAAAAEAAAD///3////9/////v+r////6v/7//3/AgAAAAAA//8AAAAAAAADAP7/AQADAAEAAAACAAAAAAABAPr///8BAAEA/////wAAAAAAAAIAAQD//wIAAQAAAP//AAAAAP3///8AAAAAAQACAAIAAAABAAYABQAFAAEAAQABAAAAAAACAAAAAAABAAIAAQAFAAIA//8BAP//AAADAAAAAAABAAAAAAAAAAAAAQAAAAAA////////AQABAAAA//8BAAAA//8BAAEAAgABAAAAAAAAAP///v8AAAAAAAD//wAAAgABAP7/AwACAAEAAAD//wEAAQABAAAAAAAAAAAA//8AAAAAAQD///v//v8BAP7/AAABAAEAAAADAAAAAQAAAAMADQD7/wAAAQAAAAEAAAABAP//AAABAP///v8OAP7/AAABAAEAAAACAAMAAQAAAAAAAAD//wEAAAAAAAAAAAD7//7/AAABAAAA/v8CAAEAAAABAAAAAAAAAP///v////7/AwAAAAAA//8BAAIAAAD//wEAAQABAAEAAQD//wEA/////wEAAAAAAAEAAQD+//3/AwABAAEAAQAAAAAAAAAAAAAAAgC+/wEAAAD+/wAAAgABAAEAAQABAAEAAAD//wEAAQAAAAEAAQACAL7/AgADAP///v8AAAAAAwABAAEAAQABAP//AAABAAIAAAABAAAAAAAAAAAAAQD//wAA//8AAAAA//8AAP7//f8AAAEAAAABAAAAAAAAAAUA7v/5//7/AAACAP3//f8DAAIA8/+4/wcABAD9/wMAAQAHAAEABQAFAAMAAQD8/wQABQD6/wEABwAFAP//CAAAAAIA/v8CAAIAAgAAAAIAAAAFAAMABQAGAAQABQAOAAQABQACAAIA//8AAAIAAQABAAEAAwABAAAAAAAAAP3////+//7/BQACAAIAAQACAAAAAQD+//3/BAACAAEAAQAEAAIABAADAAcA+f/w/wIABQACAAMAAgD+//f/AgADAP7/9/8JACAABgD5/wIABgACAAQABQACAAMAAgAAAAQACwAFAP3/AAAAAP7//P/8/wkAAAAAAP7/AQD+//7/AAANAP7/9/8EAAQAFAD5//7/AAABAAAAAgD9//7////+/wEA/v8CAAIAAgD4/wMA9v8BAAgA8v8JAAAABAAFAAUA+/8FAPr/AgAEAP3//P///wYACAADAAIA/P8BAP//AQAAAAIA//8CALv/AgD7//3/AQAAAP7//P8FAAIABAABAAAA/f8GAP3/BQAAAP7/u/8CAOb/9/8FAP//AwAHAAAABQAEAAcA/f8BAP7/AgD//wEAAQD///7/9v/8/woA//8CAAEAAgAFAAUABgAAAAgA/P/0/////v///wcAwOxxA2kCEwEDA3ABfgQbA6P/1v+2+5j7GABhAKIAp/9WAcMAWgEiAez/iQE+Ab0AhgDBANoAbwAXAc4AKANDAY//NQAiACIAfwDw/w7/yP8AAGQAYABGAKQB+gAsAEL+uQJ//jgAZwGV/wMAXQDl/w0ALwD+/zj/VwA8ACcAtgDPASX/v//n/wn/ZAA7/yP/vf8vAPr/JAAeAG0Cd/8+AiwAOQOWAo0A5wJ3+XMBhQDkCLABBQBO/9sAjAHQ/ub92f47BIf1MPZUAr8BFwJi/gsA6gAVA3L/Xf69/4AEMgr3/CcBXP+vAIICkACKAhQB4AAtAIoA2/988+sAQAGtAdb60AMJ/9D+gAAi/kYAZv/G/pgAvgA3ASsAawAKAMUADv32CxgFs/8hAQUA0P/d/3QBAwIUAfEBQQAA//f8AAEdADYA8P4M/6gBaADEACkAygBN/9H7cgAG/9H+rwC4+wcAjQAy/B0FcP64CCf47fuUAE7/6/3I/aP9yf4y/LcAJP6MAfb+cQKe/kUACwDCAHQG3P1/++v9K//J/6X+G/1+/tT9JQD5/0IBy/6xAB8AJP+aAIn/pwA5AGj82//+/wEAkv8y/XYAnv4oAKb+9gHB/bQAYQAxAGAACABpAMH+wwH3AUcAKf+0AloCWv+G/ysAQwUFASMDQ//sA+ECowQZAmwAxAFmBF7/wQPlAZgB0AE3Ae8A9wBk/y3+tP/n/zEAJwBqAIMAz/8dAEb/4//h/6r/xgGWADEAv/0PAuL+5gFt/wMBWgB0/0T/QP9B/0QBpgBlABEAo/9P/3kB0/6G/2gAdP+KAHYAQABsAMP/fv9VAGQAoQIRAB0BSQDUASwARgHg///6i/8R/7YBqgP/Aav/tgDyAOj/SgHl/g4BAQmgBg4CZf2lACX/RwBAAJ//3P/0/00Ad/9w+iEDFwEZBGj/MQPP/x0G8/9e/k0BgQEXAMrrFAHdAM/8/vnq/M3/QABAAOsDxP86AZcAkgICAjb/3ABPANz9Mf3U/+j95Py1/xQAbAD0AE4BBQCMAZkBzP5cAYf+wwE3AgUAUQHF/MEA2ABkAYj/RQFAAS4Dqf/qAfz/zACzAOf8HwCGADj5bP+aB0UGHPxq/ZwAMv4A/e77B/1N/lH8NAC79Zr8qwQqANcA+ACJ/oT5BAXM/e7/BQES/4/8Evy1/N/+LPymAE32V/2IBP8AQAD5AKP+AADY/xQA2P9DAKD/3PyV/dz99P/d/DYBLvtP/70BygHX/xoBj/4AAAAADQADAAEAAAAEAAIAAgAAAAAAEgD//wQABAAAAAMA/////wQA//8DAAIABgD//wMAAQD+/wAA/////wIA/P8BAAAAAAAAAAAAAAABAAAAAQD////////+/wAAAQAAAAAA//8BAAMAAgADAAMAAgACAAIAAAD//wAA//8AAAAAAQACAAIAAAACAAIABAABAP//AQABAAAAAQABAAEAAQD//wEAAQABAAAA+v8DAAAAAAABAAQAAQACAAUAAQADAAEAAwAJAAQA//8CAAMAAQABAP//+////wMA///6//z//////wAABAAAAAIAAwACAP//AAAAAP//AAAAAAAAAAAEAPv//P8AAAIABgD//wIAAAABAAIAAgD//wAA/v8BAP7//P8FAAAAAgAAAP////8BAP7///8FAAMA//8EAAIABAD7////AgABAAAAAAAEAAEAAAACAAIABwACAAAA//8AAAEA//8CAJD/AQD7//z/AAAAAAIAAQABAAMAAwAAAAQAAAD//wAAAgAAAAIAkP8CAPH/9P/9////AAAFAAEAAgABAAEA/f///wIAAwD//wMABQD//wAA//8EAPn//////wAAAAD/////+//+////AAADAAAAAQD//wAA+v8BAAYACAADAAsACQAPAAAA//9YAIUA/P8IAAIA/P8CAAAA/f8CAAgABAD8/wcAAQADAPr/AQD2//v////8//7/AwD5/wEA/f////7////+//v//f/3//n/9f/6/9n////3////AgAAAAcAAAACAAIAAgD9//v/8//1//z/+f/z/wYABQD1/wcACAD5/wMAAQABAAEA/v8EAAIAAAABAAwA/v8DAAQAAgDm/yMA/v8EAP7/AQD//wQA+v/8/wIA/f/5//v/PgALAPf/AAD6/wIA8//5/////f8DAPf/9f89AAcA7f/1//b/AAD4/wEA6v/9//z//P8EAPr/+f///wIA8P8FAAQA/P8HAPf/9v////3/+v8AAAEA/v/7/wUAAAAGAAYAAAD+/wAAAAD//wYACAARAAoA/P8KAAwA9f8RAAwABAAPAAEA/v8BAPv/+//9/wkABQABAP7/AgD1//7//f/+/wEASv/8//v/+v8CAP3///8GAAgAAgAEAAUA+v8OAAYA//8CAPv/+f9K//j/3P8QAAMAAQADAAMAAAAHAAcACgABAAgA+v/3/wcAAQD9/wMAAQD9//X/DAABAAUAAQANAAsABgAZAAMACgAEACUABQAAAAAA9P+7/w8AAgCg/+7/R/7CAPkAQQBCAKz+5AJCAEL/kgDq+2IAuAHY/6UAegBW/5H8gf/9AB8AIQEM/f3/qwAfAFb/ef/G/zoAlf3BANkAAgCL//D/uP8NAAMAXf/t/+D/GgFgAOX/+v4fAJsBcP8E/woACgAKACwAfQG6APv/GQAtAMj/a/9m/30Bgv+G/7z/rv+I/4oAPAF9AKz/rP9bAOT/b/+L/wwAiwAXAO7+fAAlANAAjv/p/8L/7f9d//j/oP8c/8H/BgPx/ggAbwCSAA0At/8BAO3/Wf/n/64ApgCAAT8DRwBy/xoAVP+O/8r9FQCS/xP+NwMH/24Axf+3/1T/1/4lAOj/oQMLAG7/BwDw/rn+RQAcABwAzv/U/3AAtv9iAFkAs//e/5//GABj/yQB3v98AGr+3gBrASwA0P+5/7z/oP9GAMUAmAAyALn/hAD5/hH8XP+V/xEB//8hAFn/7v/m/6n/VwDMA4P/iv/a/z8A6//e/5wAXACt/7z/OQBtAAT/dP8HALL/egDw/yn/iv8FAKkAfgDt//b/RgAsAHT/fv9tAFYAcP/6/5kANQAaAC//7f/s/w0Af/4y//r/BgCcAJ4AcwAgAPz/JQA+AND/NQCF//L/OgAAAAAAEwALAAIAAgAAAAEA/v8BAAAAAAABAAgAAQAAAP//AQABAP//AQABAP7/AQD///r//v8AAAAAAgABAPv/AQAAAAAAAAAAAAIAAQD//wAAAAABAAEA//8BAP/////9/wAAAAABAAEAAAABAAAAAQABAAEAAAABAAEAAgAAAAAAAQADAAMA//8FAAQAAwABAAIA//8BAAEAAAABAAAAAQADAP//AQAAAAQACwAFAAAAAAAAAAAA//8BAAIA/v8BAAIAAAAZAAEAAwD//wAAAgAAAAIABwAAAAIAAAAHAA0AAAACAAAAAQACAAIAAQABAAgAAAABAAEAAAD//wAAAAD5/wgABAABAAAA+v8EAAEAAQABAAEAAAAAAAAA/////wIAAgD9/wEAAAACAP7//f8DAAIA//8EAAEA/P8DAP///f////////8AAAAA/v8CAAAAAQD//wAAAgAAAAAAAQABAAAA//8BAJj/AQAAAAMAAQAAAAIA//8BAAEAAQABAAMAAQD+///////9/wEAmP8CAAcADwAFAAQAAQAEAAAA/////wEA/v8DAAAAAAABAAAABQABAAIAAADu/wcAAgAAAAIAAQACAAEAAgAAAAAAAgAAAAIAAgACAAAA//8NAAIAAAAAAAAAAAABAAAAAAADAAcAAAACAAAAAgD///7/AQD//wAAAAAAAAAAAAD//wAAAAD///7/AgD//wIA//8AAAAAAAAAAAEAAAAAAAAA/v/+/wAAAAAAAP3//////wAAAQABAAEA//8BAAEAAQAAAAAAAQABAAAAAAAAAP////8BAP////8CAAAAAAAAAAEAAAAAAAEAAAABAAEAAAAAAP//AQAJAAMA//8BAAAAAAAAAAEA/v8BAAAAAQD//wgA/P///wEAAQD//wAA///9////AAD///z//v/9/wAA/v8BAP7/AgD//wAAAgD//wAAAQABAP//AAAAAP//+/8AAAAAAAD+////AQAAAAAAAQAAAP//AAD+/wAA/v/9/wIAAAACAAAAAAADAP//AAAAAP3/AgD//wAA//8AAP7/AQAAAAIAAAAAAAEAAgD+/wIAAQADAAEAAAD9/wAAAAD//wEAr/////3//f//////AAD//wAAAAABAAAAAQD//wAAAAAAAAIA//+v////AgACAP//AAABAAEAAAABAAEAAAD//wIA//8AAAAAAAACAAAAAAAAAPn/AAAAAAAAAQABAAAAAAD///////8AAAQAAAD//wAAAAD6/x8A/P/+/wQA+/////3//v///wwADAAIAAEAAQD4/wEADQD7/w0AAAD+//3////7//3/AAD6//n/BwD5/xQA/v///wAA///+/wAA/P8DAP7//f8EAAkA/f/9////9f8FAPv//v8CAP///f8BAAAAAAAAAP//AwD5//z//f/8//v/AAAAAAQABQAGAAEAAQACAP7/AAAEAP7/AAD//wIAAAD//wMAAgAFAAAACAD//wAA//8AAAEA///7//v/AgD5/wwAYQDm/wUA+f/8/w8AAAASAB0ABgADAAEAFQD9/2sABAAIAAEA/v8PAAgAAAAYAAEA/v/+/wEA/f8BAAEA/f/3/+3/AQD//wQA9v/t//7//v/+/////f8CAAYA9P/2//r/AQAAAAwAAgAKABMABAD3/xMA///6/wAAAgAEAAQAEQAPAAUADwDs/wAAAQD8/wkADAAEAAEA//8BAPr//v////v/AQCM//r/BwAFAAIA+P////r/BAD//wAAAwD7/wYABwADAAYA/f/9/4z/+v8SAE4ACgADAAYA+v8FAAMABQAGAAQADwDy/wwA/v/9/wQAAAD//w8AVwAjAP//AAACAPv/AwADAAAACQAEAAIA+//8//j///8AAPv/BgD7//3/AgD//////f///////P8OAP7///8AAPz/AAD9//3///////z/8/8BAPz/AAAAAAAA/f8AAAIAAgD9/wAA//8AAP7/AAAAAAAA////////AAAAAP3////+/wEA//8AAAEA/////wAA////////AAAAAP////8AAP//+v8AAAAAAAD///////8AAAAA//8AAAAA//8AAAAA//8CAAAAAQAAAAMABAD9/wEA/v/+////AQD+///////9//3////z//j/AgD///7/AQAAAAAAAgAAAAAA/f8DAP7/9P8CAAIAAAACAAAAAgAAAAMA//8BAAEA//8CAAEAAQAFAPj/AQD//wAABAD8//3/AAAAAP//AAABAAEAAgAAAAAAAwD+//////8DAAMA/f//////AgD9//7/AwD9/wEAAQABAAEA/v/+/wMAAgD9/wAAAAD//wAA/f8AAAEAAQD//wAAAAAEAIj//v8CAAUAAgAAAAEAAQD//wEAAAABAPz/AgAAAAIAAAAAAP7/iP8AAP7/AwABAAEA/v///wAA/v//////AwD//wMA/v8AAP7//v//////AAAJAAIAAQAAAAAA/////wAAAQACAAAAAQAAAP7/AAD+/wIAlwdfB/MBbP+T/qz+SACYAXAASABQBNACbP8qAKD+WwHnAOP/zf9fABf/bv/O/hf/kwA6AJH/LABoAM3/awAz/2j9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AAAAAPv/AQAAAAAA//8BAAAAAAABAAAAAAACAAAAAQABAP//AAAIAAAA/f/9/////v8AAAIAAgACAP3/CQAKAAAAAAD+/wEA////////AQD//wUAAQACAAIA/v//////AQD9/wMA//8BAP//AAD//wAAAAABAP//AAABAAAAAAD+///////+/wAAAQABAP7///8AAP///////wAAAAACAAQAAAAAAAIAAwADAAAABQAFAPv/AgACAP//AgACAP////8AAP////8AAP//AgD9/wQA//8AAP7/AAD9/////v/+/////v8AAP//9f/4/wEA/v/9/wEAAAABAAAAAQD//wAA//8FAP3///8EAAIABAD//wQAAAABAAIAAgABAAAAAAAAAP//AQAKAAUAAQAAAAAABQAEAAEAAQABAP//AQABAAQA//8BAAQA//8BAPz/AAABAPr/AgD//wAAAQD//wMAAQABAAAAAwAAAP3/AAABAP///v///wEAAAD///z//v8AAAMAAAD//wEA/v+k/wYAAwADAAAAAQABAAAA/v//////AAD//wAAAAD//////v8EAKT/CQADAAgAAgABAP//AAD///3//f/+/wAA/v8EAAAAAQD/////AgACAAAADgAAAAEAAAAAAP3/AAAAAAEAAAD//wIA/v8DAAAAAgD///EAkgC3AHH/nACABMD7jPqd+qX6n/p0AbsBTgCBAOEA8/4++lz+c//Y/kf9C/0N//YBrwBuALcAggA5/pECCAJHBJf/IABqAIwA6f55ANwAbwEYABT+uP/JAef9CQEq+/39iv8U/3X/Of80/xUAbABsAGwAqP88Ae7+hv4MAG8ARv3UAVYBq/tfAN3/jwC1AC//+//KAFj/IABP/xj/A/+1AEUDKv5e/oICCv9hAYr/D/7e/lX+SP///17/ZgFC/Tr+qP8lATUADgDe/oD/l/6M/6H/l//JABz96P4EABsBr/77/8UA7v5VAQP/zv9NAGUAy/9t+0QBiACLAFoABgAg/20ADAEP/yMA0/+TAL3//wEtANj/nQA9AHEARP/kAiQBMwAYA6H/rgGmAcMAeQDVAKf8IgARAGcADwLK/3UAngBs/lIB0QDwAB//+/9ZASUApgCt/UP/qABSAQAA2QAaADYAHwAR/9MFTP4n/9n/nf+I/wwAYQBxAIIAZQDV/5UADADw/xYAggBVAFj/cgS9/8D9vP/mAAQAAABaAGcA1ABUAOr/f/+i/ykA+/9cACkAQP/I/7j/1f+tAlYC9v/R/5f/7v/j/3n/CQDZ/7b/MwBZAE4AvP80AAAA8f81AA8ABQACAP//+f/0//j/+v8GAD8A9v/7/wAA9v8CAP7/+v8BAPv/9f/X//3/5v/+//r/+//+/wIA9P/7//n///////3///8BAPz//v/9/wAAAQABAPf/9//9//D/AQD7//7/AAD//wAAAgD+//7//v/9/wAA+P/t//3/+//p//7/AgD5/wcACQD3//7/AgD8////AAD+//z//f////r//v/8//7//P9LAAUAAwD7//3//v/+//7/DgD5/wIA+v8NAOT/PwABAAIA/P8BAP//BAASAP7/AgD+/xAABwAcAPb/BgABAAgA/P8BAAQAAAD8//3//f/6/wQAAwAAAPz/8P8JAAAAAQD9//X//v8CAAMAAgD9////AAAGAP7//f8GAPn////7/wcABwD6/////P8AAP7/AgACAPj/AgAEAAAABQD8//v/BwAAAPv/+/8BAPz/AAAAAAAA/////wAAAwD9/wUABv/+/wkACQABAPz/BQD+////AQD+/wIAAwACAP//AgD///z//f8G//T/6v/6/wIA/f/5//r////6//z//v/8/wAACgD9//v//f/7//z//P////v/CgD///7/AQD///v//f/2/wAA/P8BAAQA/P8BAPz/9f/OAYkAkwHL/8P/ugNn+yT7CADB/8wAVQHV/1oArQHJ/0sB8fT/AIX/Zf/p/jD7/v62BdL+f/+eAS4Acv0eAHUA8gL3/+n/jv8mAK39dAAIANMAdgDF/7n+ev+R/ygAFgAlAe7+Rf3u/+L+lv78ADYANgA2ALH/L/9u/5v+CgA2/tD87v+r/5j/8f7o/tr/FQA//0IA+QI1AEH+AP/5/zL/W//c/kz+BgD/ALgE9/4uAKABNf+D/xYAQ/+Q/9T+DP5g/5n/gQVJBpL/JwDH/yP/gf85AGMA6v9N/tX+MAHR/94B9v4/AMn/7fxlAaz8VAD3/8H7BwmO/U0AzP8fALf+gAwF/9r9Mgjt/wAAQgFS/jT9lgA6ATj/ZgBU/xX/xQFHAC4ALgRxANr/SADT/3AA1ACk/zkBWgCeACMByQABAC8AF//lAen/9/58AEoALQAv/3P6i//j/hMAtgC4/3/9w/9NAH7/GgAZBVf+J/+R/3L/PACqALP+sf/d/7f/HwBfAOz+t/50/3gAqv6w/u0ExP+LC4cC6v+9AF0Al//X/woAYf80/4oAef7F/uz/7v+V/5r/kP+r/xcA+wFi/noAxgBJAJwAzABKABAAZgFa/kj/mACy/zgA4P8AAPb/GwALAAUAAwADAAMAAgD//wAABwAIAPv/AwABAP7////9/wIA//8DAP3/9P8BAPv/AwD9/wAA/P/8/wEAAAD8/wEAAQAAAP7///8AAAEA///+//z//f/7//r/AAD6/wEA+//+/wQAAwABAAIAAgACAAIAAQACAAEA//8AAAEA+/8HAAcA9P8CAAMAAgD//wAAAAACAAIAAQABAAEAAgD9/wEAAgADAP3/7/8MAAQA/P///wUAAgABAA0A/v8FAP7/EAD7/wEAAAACAAAAAgACAAEAAgAAAAIA//8DAPv/9////wAABQAFAAMABgAEAAMA//////z///8AAAEAAQAGAOv/+////wQACQDz//7/AwACAAMAAQD+////BgAEAP3//v8EAP//AgADAAQA/f8BAP///f8BAAQABgABAAEABwD7/wYA/f8AAAMAAgABAAQA/v8BAAMACgACAAEA+////wIAAAAHAC7//f/8//7/AgADAAQAAwAAAAYABQACAAEABAACAAIABAABAAIALv/9/+r/9P/+/wQAAAAHAAMAAgABAAUA/f/9/wYAAQD//wAAAQD/////AAAFAPz/AAAAAP3/AAD+////+/8AAAAAAgAKAAEAAAD+/wAA+P9GABAABwADAAkABwAGAAEAAgAnAEgAAQAKAAIAAwAAAP7/AwD7/wwABQAFAAMAAwD4//7/+P/5//7/7//2//T//P/+//z//f////v/+//5//r////8//L/+P/8/+r/AAD5/wAAAQD9/wMAAQACAAIAAgD9//7/AAAAAAEAAwAAAAYABgD7/wcABwD4/wkADQD3/wkACQD8/wIAAQAAAAQA+f8FAAYABQAaAAgAAAAGAAEAAwABAAEACQD3/woAAQADADAA+v8AAAAAAAACAAEAAwADAPj/BwD7/wIA9P8CAPz/BAAHAAkABAALAAUABQACAAcADAABAAgACwACAP//+f8fAP7/BgD//wwACwAAAP7/BgACAAAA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AQD//wAAAAD7/wEA//8CAPr/FAD7/wIAAAABAAEAAQAAAP///v8DAAAA/v8GAP////8CAAMA//8DAAIAAAAEAAEAAQABAAMA//8AAP//CAAEAAMAAQABAAgABgAFAAAA//8DAAAA/v/+//3/AAD+//z/BgACAP3//f///wAAAgD+/wIAAwACAP3/BAD//wEAAgD//wUAAgD+//7/AAACAAAAAgAAAAIAAAD//wMAAQAAAAIA/f98/wQA/v/+//////8AAP////8AAAAAAAABAP/////+/wEA//8DAHz/AwAFAAEA/f/+/wEAAAAAAP//AAD+//////8AAAMA//8BAAIAAQABAP//BAAAAAAAAAABAAAAAQAAAAEA/v8BAAAAAAABAAAAAgAAAP//CQAQAP///v8CAAIABQABAAAAEQALAPv/AQD//wIAAQABAAQAAAAAAAEA//8AAAkAAQD///3/AAD//wEAAAAFAAAAAAD+/////v8AAAEAAgAAAP//AQD//////v/8/wUA/v8AAP7/BAD+/wIAAAAAAAAA//8AAP7//P///wAA//////7///8BAAEAAQAAAP7/AgADAAEAAAAAAAAAAQD//wMA/////wAA8/8EAAAAAQAAAAIAAQABAAAA/v8BAAAA/v8VAA8A//8CAAEA/v8AAAAA9f8AAP7/AADy/wUACAD7/wEABQAAAAAAAAABAP3///8CAAEA/v8BAAEAAAAIAAAA/P8BAAEACAABAAIA//8BAAEAAAD///7/AgACAP3/+v8GAP//AgAAAAIAAgD9/wIA+v/9/wAA+P8DAP//+////wIAAAD+/wQAAQAAAP7/AwACAAAAAwAAAAEA/f8BAAQA//8DAL/////9//v////7/wAAAgACAAEAAgD//wIAAAADAAEAAQD///7/v/8AAPT/AQD8/wEAAQAEAAEA///+//3//////wQAAgD//wIAAQD9//z////8/wEA/f/+//3/AQD+////CAABAP7/+v8AAP3//v/8//j/XgEAABf/7v8W/zkAZfvU+xEAhv8P/lH+QAE3AV8DpQGE9lcD3wCI/7MARPyF+dD+rgPN/5n/sf8n/SkB3P8i/wgBTgCNABAABf11ADQAjAB2ACz+ggG7ADT+uP+DADD/RAGVAE/+Jv6f/lYBYP9dAF0AXQABAVYARQAr/xgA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XQIO/20Ax/97AKsADv/G/xr/hf/u/40BUQDXAwgAAgD1/+L/rP+U/cf+CP8mACAAJQCg/5//mwAwAHMA2/8v/7//Af8y/5QAq/+y/4wAKAEo/2UAnv/D/+b/zP/o/8b/pgGMAC4A7P/m/swAoP8eALz+OQD2/2H/VwAYAAgArf8AAOT/sgArAWf/IQA8/44Byv64AO/8Xvi1/dj2nwFX/sD/7v8jABUAigCFAGP9h/6E/OX+hP+9/1j+2P4P/7D+sf83/78AQ/8dAE37QP8nBVH/uQAnARUBwAC4AXYA9f8EAJwBmv/G/wf/+wIM/w8ADgA5AEj/KgE///3/s/9S/xMAMADO/7gAnv6xAs/7T/0GAHP/cP97ADkBL//E/gAA6v4VAcP/d/8h/50ASwDV/5f/TgAG/iL/qv8sANH+Nf8U/pX/2gB8/0L/sf/N/x78MgE5/XoBNP2w/WX9hv7u/Q3+Cv7f/EL7H/+K+yr99v+RAH4AYgAc/8/9GekPC8kFxAM5BFgEMAfhBW0LGg58/QoJHwSeBFT9Nf0RAskDXADWADQDFfc0/fv+tP5f/mH+sv3K/QgA2P0B/nYB2P5DAMj/c/8AAPr/CAACAAIAAgAAAAEAAAD//////v8UAP7/AQAAAAAA//8AAAAAAAABAP///v8BAAEA/////wAA/v8AAAAA//8AAAAAAAAAAP//AAD//wAAAAD/////AAD+////AAD8/wAA/v8AAAEAAQABAAEAAQABAAEAAAD///7//v8AAP///f8BAAEA/////wAAAQD/////AAD//wAAAAAAAAAAAQAAAP//AQD//wEABAACAAEA/v///wEAAAAAAAMA//8BAP//BQAEAP//AQD/////AQAAAAEAAAD//wEAAAAAAAMABQAAAP//AQABAAIAAgACAAEA//8BAAAAAAABAAEAAQABAPj//f///wEAAgD9/wAAAQAAAAAAAAAAAAEA//8BAP////8AAP////8BAAMAAwD//wAAAgD//wIA/v///wAAAgD///7//v8AAAEAAQAAAP3//v8AAAAAAQAAAAAA/f///wAAAAADAKD//f8BAAAAAQD//wAAAQABAAEAAgABAAEAAAABAAEA//8BAP//oP/+//b/+v///wAAAAABAAEAAQABAAEAAQAAAAAAAAAAAAAAAAAAAP//AAD/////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0v6D/Q0C7wrjBAL63/oL+0j6+vy88Y/2Kf4h/5ABugJgAMEF2gCJ/0H+TgAkAKYBbwDM/xD/WQKt/8gAewCb/zYA2QCVACkAwwAZ/60Ah//0AFYAkAC/AIn/1/7z/8T/ZAAZACEB2/99APr+T//6/wwAJwCB/wb/jP++AVQEwf71AeoA9v8PAJH9kf6AAdX/mP+V9of+Tv+jAIv/tv+Q/9H6zgGU+BwCwQI+AJL/p/6y/fQAM/+b/8j6xv2B/1z/QQBvAEwAZgCqABYA3fua+zAAAgBx/pr96QAo/8T/uPx//s7+rv8cADAAPQAAAPv/6//+/wQAAgD/////AQD+//7/7f/4//P/AgABAP3/AAD8//3/AAADAP7//v/+//j////+/wAA/v8BAAMA/v8BAP///v////3/AQD///7//v/9/wAA/f///wQABAAGAPz/AAAAAAIAAwAEAAIA////////AwAIAP3//P8CAAcA/v8AAP3/AgD8//v/CQD///3/AgD+//7/AgACAAAAAgAEAP//AQD+/wIABQAEAAIAAQD/////AAD+//v/AQD9//3/AAAGABkAAQD7/wAAAQACAP3//f/9/wMAAAD4/yMAJwADAPv/AwD+/wUAAgADAP3//v/9//7//f8AAAIAAQD7//v/BgD+/wAA///9//b/AQD//wAAAAD//wEA//8FAAUACwABAP7/CAABAAEAAwABAAEAAwAAAP//BgAAAPz/BQD8//f//f/8/wIAAwD8/wIA+v8BAP7/+/8AAAAA+P8AAAEA/f8AAKX/+f8HAAEABAD7/wEA/v8FAAMABQAEAAIAAAD6/wAA/v/+//7/pf/5//X/7f8DAAAAAgD+/wMAAgACAAQABAACAPv////+/wAA/v/+////AQD0/wUA/f/9//7/AAD///7//v///wIAAAAIAAAA///+//z/1gTg/KT/oP51/in90P7I/xD/6/9Q+F8EkwELAM//MQDx/nj9yv+r/wD/GP3d/qv+ZAav/9YANgDS/zn/XgC9/hP+SwDm/5wAcgDP/4P/z//r/1QAbv/y/yz/BQH//jAAEv6BAE7/Df/2/sf/yP9CADkANwD+ANAA9P4c/z7/cv6p+0UA1gAS/sEAugAFADAAEwAGADf/KgDm/6n9Wf9H/3sAQv/2/lP+N/+pANr7yf6G/TIAVv7y/jEAiQGB//f+KABQ/6D5ngTN/x3+Mf9b/n7/nADm/1f/W/4L/4b/+Pvb/I3/1f++/sz/3gDSALT/ggFNAfn9CQGuBu4AGAHlAMMAr/0cAPH+1v9uAMQAfwBaAND/hgCL/5gAPQAD/qT/pQHc/3X/uP/XAP//pwAu/8X+gv+Y/xL/ZgAk/0f/QgAf//39V/6AAHv/Xv+MADcAvf6KAb39UP5wAHkCaP/o/4r/2v8F/28DdABoALf7t/5U/3/+Xf6H/R/+s/x//Zr+4fvG/l0BfP/tAMAAOP9gBo78MwDN/M7/b/7r/hn+mv38/G7+KP8T/dH+zQDb/4sAZwDu/hsAT/toBCb8cAi6BDAFBAY2BuMGmArg/68HQwSgAv7+fv7AASMBAAD//////v8BAAEA//8BAAAA//8AAPj/IQABAP//AAABAAAAAAABAAEA/v8AAAEAAAADAAAAAAAAAP7/AAACAAMA/f8AAAAAAAAAAAAAAAAAAP///v8AAP//AAAFAAEAAAD+/wAA/v8BAAAA//8CAAAAAAAAAP///f8BAAIA///9/wEAAAAAAP//AQABAP7///8AAAAAAAABAP//////////AQD//wAAAAACABcA//////7////+/wAA/////wAA/f8AAAAA+////wMA/v/9/wEAAAABAAMAAQD//wAAAwARAO3///8EAAEA/v8BAP////////////8AAP////8AAP//+f/+/wEAAQAAAPr//v///wAAAAABAP///v8AAPz//v8AAAMA//8AAAAAAQAAAP7/AgD//wEA/P///wAAAAD9//7/AQD+//7///8CAP////8AAP7//v/+//////8AAP7/AAAAAP/////F/wAABgAAAAAAAAAAAAIAAQD//wAAAAD//////v////3/AAABAMX/AAAKAAUA/v/+/wAA//8AAAAAAAD/////AgD8/wAAAQAAAAEAAAAAAAAA8f8FAAAA/v/+/////v/+/wAA/f///wMAAAABAP//AAD//wEAAAAAAP7/AAAAAP3/AAD+/wEAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAD//wEAAgAAAAAAAAAAAAAAAAAAAAEA/f8BAAAAAAAAAAAAAAAAAP//AAD//wAA/f8AAP7/AAAAAP//AAD//wAAi//t/wEAAQBFAAEA///Q/wAAZv/w/wAAEABJAAYAAQADAAEAAQAGAAMABQABAAUA/v+c//7/AwAUAAIA/f8IAAAA3P/rAMP/BAAAAAMAAgCf//7//v+WAPH+ZgABAP7/DAASAAcAwf8tAAIAvwABADYBAABsAAMA5f+j/wUA//8AANr/lP8CAAIACgEBAAIALQH//2b/uQD+/wAAVgAFAP3/BAABAP//AwACAP//AQD//0YBCwH/////kv8FAAAAAAAGAMD/Bv96AA0A/v/+/wUA6/8EAP//DgBRAdv/+////5T/AgABAC0AZv8BABoA/v8XAAEAFAABAOD/ZwD//5j/AgCo/93/BAADADwAAAD//xsAAQC3/+z/AQD4/8D/+f8AAAIAAQAEAAMA/f8BAAAABwDy/3sB//8AAFP//f///wEABwDK/tj/mwD//wEAHQAHAOb/BwD9/xMAdv6v/wQAAQD3//7/AQAdANn/AQD+/wEA6v8FAOL/AgDw/+kBAACa//7/zv5T////AACtAP//AQCLAAIAkf4iAQYAAgAs/wsAAgADAAAA/f////7/AAD/////0wBbAPz//P+V//7///8CAAMAfP+B/lcA/P8BAJP/CABf/wMA/f9I/qwA8/75////bv8FAAEAIv7M/gEApv4DABr/+P+E//r/S/+NAAAAjf4BAAAAAQAAAAAAAAAAAAAAAQAAAAEA//8AAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v8AAAAAAAAAAAAAAAAAAAIA/////wAAAAAAAAAAAAAAAAAAAAD//wIAAAAAAP//AAAAAP//AQAAAAIAAAABAAAAAgAAAAAAAAAAAAAAAACk/+r/AQAEAEgA/v/8/zn//v9N/5P+///9/7X/BQAEAPz/AgAAAAUA/f8AAP7////YAMH/AQAGAPL//P8CAP//AAB//x4AGQAEAP7/7P8NAOP/CwADAEb/qgAKAP//+//5/wAAAgD7/6X/AQDp//3/CgABACoA/f+X/8j/AQCo//3/3/8CAAYAAwAvAAEA//+q//v/xv/1/wEACgCw/wQAAAD8//7/+f8DAPj//v/9/wAAPABJAP//AwAuAAcA/v8FAAAApP8ZAPT//v8DAOf/EQDN//f////I/7n/BwH9//3/yP////z/wf8BAAIAEQD//wYA/P+wAP7/BwDw//v/ZAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACi/ywABAAHAGMAAAACABUA+f/F/1AA//8BABwAAQAGAAQA/////wMAAwD+/wAAAADv/3z/BgACALUAAQAEAAUAAgBrAOr/0f8AAPz/EwIJAD8BAwD+/1D/5/+L//3/AgAWAv//BQBsAYb/BAC+/wEAyf8DAFoAAQAFAHb///+D/wAAbf5MAAIAAgC+AAUACABRAAYA0v4XAAAAAQCm/wwADgD//wMAAwD9/wQABgAEAP//4AAWAA0ADADB/wgABQADAP7/d/9r/40ABQABACgACgBEABQADwCI/hgADf8LAAQAHQABAAQA3v4B/wYAD/8JAFr/BwDO/wMAl/9EAAUAI/8DAAEAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAA//8AAAAA/v///wMAAAAAAP//AAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAQAAAAEAAABT//f////+/1oAAgAAALD//f+W/6L/AgD+/3YABQD9/wsAAAD9/wEA/v/+/wEA///u/yD//f8BAJYAAwD+/////P+r/7wA2P///wEAzAAJAFMABQADAOAAtf72/wAAAAARAQMABAB1AYsA/f8NAP//cwADADAABABGACP///9oAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALH/1gADAAEAaf8AAP//l/8GAJUBDv8DAAIA6wD//wIA/v8AAP////8DAAIAAwD//1P/pf///wQAoQD9////AQAFAGgAIgGW/wYAAwCcAf3/wAAFAP//igF2/yUBAQABAFYB/f8CAPABJQEBAAEBBgD2AP7/5AD//9IAU/8BAEoBAgDm/8//AAD9/woAAwAAAO3/AABo/9D//P/8/yYA/v/+//////8DAAUAAwABAP///P9pABAA/v/+/93/AgD///f/AQDZ/7//BAD8//3/SQD+/5IB9////4//pP9SAP7/+v/X//3/BQASAE0C/v+w//j/TAD+////AABmAAoAAADZ/wEAdv+xAfr/BADy/v//AgCO/wEAov+n/////P+SAP7/BAAOAAIABAADAAoAAAABAAEAMQAqAAUACwAYAAAABQADAPv/8f84Afv/AgD3//cA/P/t/wYAAQA7Aob/Bv/+/wMA7v8KAA0ASP+1/wMA7/8CAPT/AAAbAP7/kgDZ/wUArf///4z/cP8AAP//aAEAAAEAPQIFAO//RQACABAAM//1/wEAAAABAP3/AQAHAP7/AwABABwAwP/+/wgA3P/+/wEABwD9/wYAjAAfAP///v/w//3/9f/3/wIADAAW/9P/BgACAP7//P8IAC0AEwACAND//v9k/wEAIv8CAJT/yv8BAAsABgABAAAAAAAAAP//AAAAAP//AAD/////AAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAIAAAAAAAAAAAD+/wYA//8AAAAAAQAAAAIAAAAAAAAA+//+/wAAAAADAAAAAAADAAEAAAABAAAAAAAAAAAAAAABAP//AAAAAAAAAAABAAAAAAD//wAAAAD//wAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAACAP7/AwAAAAAAAAAAAAAA//8AAAAAAAAAAP7/AAABAAAAAAD//wAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wEAAAAAAAAAAAAAAP//AAAAAAEAAAAAAAAAAQAAAAAAAAAAAAEAAAC0/7EBBAD9/7j/AQABAHD///9O/+D//v8DAKQA/v/+//j/AwD8/wMA8v/+//3//f+eANn/+v/8/wAAAwADAAYAAgAmAOX/DwD8/wQAtf/6/wMC+P///4ABJP8B/wEA/f+Z//j/8f9+AET////T//n/nf/7/wMABAASAIz/AwD6/wQAsf+9/wIAAAA1AAIAAwASAP//9//P////+f+C//7//f8GAAEAAQAAAP7/AQACAP3/NQDaAQEAAACl//3/AAAAAAMAfP9I//YAAAACAPf/BwD6//7/AwBtACj/+P////7/zP8DAP3/0/98//7/0v/+/9L/AADN/wAACgBq/wUAeP8DAOP/JwAFAAUA/f/+/wIAZgABAN3/CQABAP//RwABAAMA/f/6/wAAAAACAAEAAwD7/9T//P8CAP7/DAD8/wEABgACACUAFgD3/wAAAgA9AAcA+P8BAAIA0f/W/9H/CgACAC0A+/8HAPH/NwAEACwABAChAAIA3f8BABAA3P/9/2YA/f/o/wAAd/9VAMQACQH//2wAk/8AAC//PgH//2z/AAAz/0X/b//MAP7///8AACn/lACh/w==' };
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
