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
  const TRAINED = { nf: 237, h: [64,24], b: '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FQAVABUADwANAPv/9f8EABAA6f8HAAQA5P8AAAMA+f8IAAkA/f8UABIA+P8EAAUAAQACAPf/BADt/wcA+P/0/xQAAAD1//j/AQALAN//FwD1//z/5P/z/iIADAD2/wcAEAD+/xEA3f/3/wkAFwD4/1kABAD6/x0AHAD+//3/6v8BABAA/v/2//r/EAD4//f/AwA8AMD/DwD9//z/MADh/wwADAD6//r/+/8NAAgADwD+/xUAOwDr//z/xf8BABAAFQASABwAMwD//wIA3/80APD/4v8QAOX/AAAyAAMAEgBAAOT/EwAPAA0A9/8dAPL/GgACAO//FwALAHP+AQDt/+7/+v8DAAIACQD5/wEABQAHAPf////q/wMA9P8XAAUAuP4BAIMA4f/6//7/DQAMAA4A/f8EAPn/9f8BABYA+v/3/wMACgAKAAsAAQDZ/y0ABQABAPb/FQAFAAQA/P8FADIAHAAIAB8A+P8gAAEA5//Y/xUACgADAAIADQAbAAkABAAIAA0AEAAAAO3/CAAEAAoADQAKAP3//P/1/wAA1f8TAPz/DwACAPT/FAALAPz/DAD8/wUAAwD+/wcABwADAAUA9//4/wMA/v/9//b/BAD7//n/+/8AAAIABgAJAAkACQD4/9j/BQD8//v/8v/q/wUAAgD9/wkACQALAPv/AAACAAQAAAAGAAIAAQADAPT//v8HAAAA5f8qAB0ABwD0/wcABQABAAsA9v8IAAIADwD7/6v/CAAVAAMA/v8DAAQABAAHAAMA/v8CABcAiQDs/+z/HQALAA0ABwAPAAsAAQADAP3/BQD5////AQAFAPD/9v8BAPr/AQDk/wYADAAJAAsABAABAAoAAwD///v/9f8PAP7/AwDr//7/+/8GAAEA//////j/DgDi/+3/+v/p/wUA9v8lAAMAFAAIAP3/4P/3/wAA/P/7//v/CAD8/wIABgDt/xsALv31/xAA//8KAPn///8SAA4ACwALAAUA+P8KAA4ACgD8/wsA9/+o/wcA9wA1AAoAFwAAAAsACgADAAcACAALAA4ACgD2////BQAHAP///v8EABABMAAFAP7//f8DAAIAAgADAPX/AwADABAA+/8AAPv/AADy/wwABwAHAAUA/P/6//H/AQADAOP//P8MAP//BQADAOf//P8EAP7/AADr/wMAAQDc////CQD6//X/7//1/xsAAQD9/wYA///+//j/AQACAAQA/f/7/+//+f8DAAUAAQACAP3/CADz//L//f8DAAAAAAAAAPv/GAD///T/+/8DAOz/+v/8/wMA/f///w4A/P/7/wAABgD///7////9/wMA//8BAP3//v8VADAA7f8NABIA/f///wAABAAFAP7/AwAEAP//rv/P/yYA/f/w/wIA+v8EAPT/BgD0////FQDR/9f/BAAJAAQAGgDx/wAACAD4/wUA+v/4/wQA/f/9/wIA8//6/wgAAgAEAPf/9P8NAA0ACgD+//7///////T/+v8BAAYA5/8BAOX/CQAQABUAOwADABMA2P/O/+f/FAAQAA4AHgAcABYA+/8GAAIA6v/h/yIAFgALAB8A9v////X/9P/2/xUA8/8b/vz//P8LAAkA+/8AAPv/6v/2//f/CAD//wUAGAABAAYABwAHAJn+5/+MATcABQALAAUA+f8AAPP/+/8GAAMABQAKAP//BQD5/wAACgAMAP3/7//u/wcABgASAAcACgAKAAgABgAaABAALQAWAA8ACwAAAOz/8P8IAA4ACgAPABEAEwAGAAkAw/9FACkACgDz//r/DAAUAPn/EQD9////CgACAOz/+v/y//P/AAAJABUAJAADAP7//P/7////CwAIAAwABAADAAAAAAAAAAYA+/8CAPb/BwAQAAQABAATAPr/AwADAAMA+f/l//7/9//6/+3/4v/8/////f8ZABUABwALABEA+P8HAAEABQD7/wAAAwDj/wIAAgD8/8r/bv9HAP7/5/8UAAcA/f8FABQABgAAAAEAKQCtAGcA+P/u/wcAGwAFABEAOgALAA8AAABnAA8Cvf/t/zMAAgAQABkALwARAAkABwAFAP//BgACAAkABgD2/9f/LwD8/wgAzf/1/xEACgD7/wIAAgARABAAEQD6/+X/x/8eAAAA//////T/FwDa//n/AQD1/xUA+//k/+f/LAABABcASgAGAAUACQAhABsAFQANAAYA1v8BAAkACwALABMA6v8vAA/+6/8jACoAFAABAAkAAwAOAAUACQD9//D/CwANAAwA+v8BAO3/gf77/4oAJAAvABQAAgAQAAEAAgAHAAcAGAABABkADQD7////IwD5//P/+f9bADwABQABAAcA/f/3////DwAPAPf//P8pAOz//v/3/wAABgAcAP//EAAJAPv//P/0//r//v////T/FQAIAPv/+v////n/+v8EAAYA+P/P//7/4f8CAPz/+f/7/wMA/P8EAAMA//8AAP////8AAP//AwACAP7/AAAFAP3/+//9/+//BAD8/wIA9//9/wQAAgAAAAAAAAD9//r//f////r/9//z/wUACgABAAMABQD5/wEAAQD+/wAAAwD//wAA/v8BAA4AAQAFAP//DAAdAPr/AAACAP3/+//8/wEAEwADAAAA/v8WANkADAAAAAEA/P8AAP///v8FAAEA/v8EABIAeQD2//3/BAABAA0A9v/6/wcA+f/7/wMA/f/7/wEA///8/wkAGQAFAAcAAgAOAAgAFgAFAAQAAwD6//r//v/+//T/BgAKAPj/AAD0//3/DAAcAP3/BAD0//7/DAADAPP/AAD6/wUA+f/y//X//P8AAAcA8v/3/w8A///5/wEAAAD4//3///8BAPf/vv4AAPb//P////v//v/+//r/+f/6//7/BQD7/wAA+v8DAAYA+P/l/gIAEQAaAP7/AQABAPT//v/6//7//P8IAPr/CAACAAQA+v8HAAEAAAD//9r/AAACAAkA/f/9/wAAAAD7/wcA/f/3/xYAAQABAAQAAQBBANn/CQACAPb/GQDw//b/AAD8/ygAEQAdABsADQABAPX/8//6//n/DwD+/woA8f8xABAAIQANAPX/AwAOAOr/BwAMABQABAD9//v/BwD+////7v8DAAcABgAQABAAAwAPAAAADgDx/woAFQAQAAcABwAHAAcAAwD4//7/AgAJAAEACAAEABsAAAD+/xwA7f/v/w8ACAAMAPv/AAABAAgA8///////BQD0/xUAEgD9/wUADAAAAAYA/P/r/wsAAAD6/+n/6//2/w4A+P8CAOz/AADt/+7/9//6/wQA//8xABEABADS/+X/8//q/9X/BADR//z//P/4/w0A8P/m//r/KQDd//v/AAD2/xMA6v8BAAcAAADv/wIA6f/t////9f/1//z///8GAPz/CQApABkAJQD6/xsAwv/w/xAABAD2/xMA5////wQAAAD5/xMA///l////GwAHAAIACQD0/xEA///u/xsA3P8f/hIABQAFAPf/+//y//r/6//y//X/AADx/wwAEAAJAA0ADAD0/w7/IwDqABIAFgD9/w0A9P/5//n//v8PAPL/BAAKAPP/CgACABIAFAAUAAAATABDAA4ADwAWAAUAFwAOAPz/CQAMAAoADgATAAgAJQAAAAEAKwAQAA0ACAAbAP3/AAD///7/egBVAP3/FQAOAPX/AAD8/+////8TAAUA/P/w/xsAAQArAOr/HAACAOD/3f8GAAAADgD3/woAAADw//X//f8OAAUA/v8AAAQABAD9/wgA/v8KAPn//P////7//P/8//z/AQAIAPv/8//9/wIA+v/+/wAAEAAIAAsA6v/6//r/BAAGAPz/BQD+//z/AwAEAAgA/v8MAP3/4P8BAAgA+f/6//X//f////7/8f8FAPD/8P+K/xUABAD+/////P/+//n/9P/t/w0AAgD6/yoA3f8MAPz/AQAJAOv/7v8KAOL/+v8GAPr/BQAIAAEA/f/3/wsACwAIAA0ACAACACEAAwADAP7/+v/u//r/FQALAA0ANAD6/wYA7v/8/wAAEwAWAPj/AwDz//3/EAD6//f/8f/v/9n/9v/3/wUA+f/7//7/AQABAO3/7v/2//z/+P/w//7/EQD7/w//CQAOABMAAQD6///////3//j/+/8DAAcA/P8IAPD/BgAJAPX/pv4NANz/+P8KAAoABQAAAP3//P8CAAwA/P8IAAAA6P8TAP//EwAFAAcA/f+2/ywAAgAIAAwA+f8CAP7//f8UAPj//f9gABIADAALAAcAu/9+AUAA+gAyANj/zwA1ARMA+//w/xUJ8v8oAPn/lv8zAOMAtv/hAD8AEwCg/xgAKP9XAN0A0f9UAAcAaQEpAEL/RACEAPf/FgAmAHIAJgDV/0YA6//u/0gA+/9//7P+8QAAAFoAQgGZAA4ATQCE/4T/hP/9/3P/l/+q/7n/SP/l/v//BAA6ABcASgABAGP/yf9QAO3/9v8QAAYA+f9GAEr/hP9HAOj/zf9dA83/9f98AJ0ArP8PAEr/zv+kAEj/CgCf/00BEgFVAF7/AABMAA4AGwD2ACoANgBtACoC/hQE/1wALADt/6n/pQD4/3oAXgAHAAYABgA6AMz/DAAkAJL/f//DAMP/IwAlAK3/DQDW/yEAyv/z/yUAMQAmANr/Tf8t/4kBKwBx/xYA1gDNAMwAtgDVAZP/WwD2ADABzP8/AHEAbwGfADYBYwDV/6cAvP5zABIBxQAsAfz/HABdAAMA3f8YAIMAsPs8ANT/8v/z/93/z/8QAGgA9f8RAPH/CwCVAAQAPQCm/wUBp/9y+gEAjwAF/9YAs//w/7L/+P/E/x4AJwAWAHkArADPAEEAcAAzACQAIgABATP+AgFWAE0AHQANACsAUAAX/7wAEwEHADT/WgCi/80AAQAWAPD/8f8TAAEAAgD7/wMA/P/7/6z/dgD+/wgA+f8JAP3/AQAEAAAACAD4/9z/+//S/xIA/P8VAPP/AQD6/wAADAAIAAEACgD7/wIABQAFAAQA+//7/wcAAgAPAAYA/P/t/wQA/P/y/woAAAD//wAAAAAAAAUABgABAAIABAAOAPH//f/8/xMA9f/4/wcA/P/9/wMA9////wUAAgADAAIA+/8CAAMAAQD3/wYA8v8LAAMAAgAAAAMA/f/0/wYA/P8IABgAEgEbAPL/9f/7/+X/+//x/9b/BwDk/wgA2//c/9r////l/wAACgDr//P//v/q//z/AwAIAAMAAQD7////FQALAPj/BgD1/wwAAQABAAgAAAD4//7//v////z/+f8EABkA8P8FAPn/+P8RAAoA6/8AAPP/+//+//z/5/8PAAQAIwD5/9T//v8IAAgAEADX//j/+v8AAPX/AgD///v/BQD7/wMA9v/+/QYA9P/v//7/9P/3/wwA/P/6/wEA+f8BAPf/AAAIAAMACQAbAA7+DwD0/10A6f/z/wUA8P8FAAgACAAPAAwACgDs/+7/CgADAAsACAALAAkAHQDM/wAACAD+/wYA///+/+T/AgAAAAYA+v8FAAcADQAAABgA+/8SAAEA///5/wYACQD5//r/+f+9APj/CwALAPn/8//5//v/AgAIAP//CgD//wEACAAEAP3/7f8AAAgAAQAPAAQABwD///f//v8FAAMAAgD1/wAABAACAAYAAwDo/wcAAQD8/+//CQAFAPv/+//7//v/CwAOAAIABgAGABAA9v/7//r/GQD0//T/EgDz//T/CAAAAP//AAD9//7/AADy/wMA9//7/wMANwDm//3/EQABAPD/AAD0//T/CQDu//j/DgBwAAUA7f/3//T/5f/5//T/1v8EAOP/DwDq/9T/BAASANj/8P8CAOX/5f/8/+D//P8JAAIAAwACAPn/+/8hAAEA/P8GAPj/JwD1//7/AwD8//P/+v/6//r/9f/9/wYAHADs/wQA8f/8/xYAHQAUAPv/BADz/+//BgD9/wUAGAASAAAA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5AD///r/HgD2/wEAAQAAAAoA+P8NAO3/DwCo/xsAAAAGAAQAAQABAAIA9f8AAAIABAD6//D/OgDy//f/EAAPAPj/BAAEAPj/AAARAAUACAAJAAkAAADp/x0A9/8GAAoA9P8SABwABwABAP///P/+/wcA//8OABAAPwD1//3/IgALABgA/f8OAA0A+//m/xMA9P8KABYADgAbAAQABwD9/wMAAgABAB8ACQAMABcANQD7/wUA8P/8////BgD5/63+BQD9//T/+P/w//7/AwD4//r////1/wcA9P/9/wUA//8PAB4AYf70/0wAUQAGAA4AAwD3/wQA+/8AAA4AIADw/wEA8/8TAPX/AgABAAMAFgDk/xkA/v8GAPv/+v8DAAQA/P/5/xkA9v8IAAoA/P8GAAAABQDV/wcAIAABAAMA+P/y//z//v8XAK//EgD9//f/BwD5/xEACwAEAPv/+P8TAAQA+v8HAPL/CwDz/wMAAwAKAPv/AgD7/wUA+f8EAAQABQACAPz/AAACAP3/+v/4/+H/BgD2//H//v8KAAIABQAFAAUABQD///f/9f/4//3/+P/t//z/+v/8/xAAEQDX/wYAAAD+//T/+P8GAPn/AAD7//v//v/+//7/AgAFAOT//f8DAAIABgABAAMAFwACAAQABgA+AEsANgDr/wIA/v/1//7/+P/v/wcA8v8HAOb/3f8nAPf//////wYA//8KAAYA8P8CAAIA///5/wIAAgABAA0A8v/2/////f8FAPv/BAAAAAIABQD8/w8ABgAEAOv/9//z//z/AwD7//n/BwAMAAAABwDz/xMABQAUAA0A/v8EABgAAQDx/wIA//8BABIA8P/1//n/BQAGAAUA///0////AgD///b/m/4BANb/4//3/wAA/v/6//3/7v/4//T/AgDz/wgACQADAAYADACw/ggA6v/R/wYACwAIAAkABwD+//z//P8MAPj/8P/+//r/+/8MAP3///8CAPr/8v/4//7/+v/8//r/+v/2/wgA9//z/+7/AQD9/wUAAAAZADkABwD2//T/BgAEABAA/////x4A0gAKAAYACgD6////+v/3/wYAAQD//+7//v8WAP7/AQD2//v/9/8LAPf/AAAAAAMA/v////3/AAD9/////f/3//7/+f/1//r/2f8IAPn/AQD6//v/AgD7/wMAAwADAAIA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qwAJAP//AQAAAAAAAQAAAAAAAQAAAPv//v8AAAAAAAAAAAAAAAAAAAAAAAAAAP7/AAAAAPr/AgAAAAAAAAAAAAAAAAAAAPv///8BAAIAAAAAAAAAAAAAAAAABADy/wYAAAAAAAAAAAAAAP//AAAAAPr////8/wAABwAAAP////8AAAAAAAAMALv/hP/6/wEAAQD0/5X/8/8UAAUA5v8AAPj/BgANABcAAwACAP3///8EAAUAAQDF/4P/BAAHAIkA/P8KAPv/DwA//97+z/8xAP//pgABAOYABwADACb/OABH//P/BwCHAgsASgBTATT/DACr/63/Qf8RABEA+//y/3X/EwA+AAMAjf4mAJEACwCSAAQAMQCTACoAsP4KAC4ACgBi/w0AGAAQAAUAGQAlAB0ApwD//xEAPgAcAAQAGgDQ/xQABgAXAAwAxv6i/pIAbP8tAC3/AQAvADIAHgAS/jgAxv5UABkAIgAFALr/n/7c/hAAW/8CAEb/DgDS/v7/ZP9VAB0AIv8XAAMA8v8EAP//BgD/////+/////3/8////wAAAwD///////8AAAAA//////L//////w0A9P8CAP3/AQD//wAA///8/+z/CwADAPX/AAAEAP//AAD//wYACQD9//7//v/////////+/wEA/f////P/JQADAP//9v8AAPT/BgABAPz/CgAq/6AASgAXAF0ANwAlAFT/EwAEABP/zP/z/8MACwDc/x4AAQANABAAFwAPAO3/KACx/vv+AgADAAYADQAEABAAJgDZ/9QAKP9PAA4AqgAIAEgAKwArAJUBS/6Z/zgABQB2ASIAqQDHAJAAEQA/ADMABwENAFYA//9nAKH+GwBjAA4A///+/wEAAAACAAAAAAADAAAAAAAHAAAAAAD+/wAAAAAAAAAAAAAAAAAA//8AAAAABAAAAAAAAQD//wAAAAAAAAAA9v8JAAIAAAAAAAAAAAAAAAAAAAAAAPf/+v8AAAAAAAAAAAYA9v8BAAAAAQABAAAAAAD7/wAAAgD+/wAA/v8AAB8A9QDw/wIAC//Z/wwAzP/y/xsBoP9VABYAqQDv/xcA0P8LAPn/1P/p/1cA/P/F/+H/n//2/xwApQD7/wMA4v8gABkAGQHS/1kB7P9eAQYANQGy/+D/UwELAAcBSAAVACoB7P8eAD4BQwESANYAuP8eAQMApQDz/6UAtv/G/9YAAADI/00AAQAVAPP/DQAmAOf/BQCJ/8H/FAD3/zwABAAGAA8ACgASAP//AQBdAAUABwBKAPD/CgD4/+MA+f8JAAsAGgB4/23/SwADAAkAif8EAN4BDgD1//n/T/+SAAcA8v86AAYAyP/s/8IA/P/h/30ApwDy/0IBBABDAEsA+v9YACAAnv9yAfkA/f8W//P/7f9D////PQC3/9n/DgC+AAwAFwAFAAoACwAIAAMA9v8bABYASQAZAA8AAQC3/wEAEgAMAOj/LwBWAaT/NAAEAGEBBAB9ACYABQByAbD/2/4mAPL//gD1/5MA+P6b//n/SgAf/5L/BwBXAPr/0wApAAcA8f/1/4//Uv9aAAIAAwIsAOz/eQEHAAX/0f/9/wgA9f8NAAQAAQAAABgAAQANAA0AMgAiAIcAjP8FABAAMAAYAAYA+f/7/wQA0gDj//T/CgBq/w4AIgAeAAsA1f8z/6//GwDo/z4ACgACALX/+v/7/43+IgCS/xIAAQD9/wQAmf/8/8n/9v8AAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAD//wIAAAAAAAAAAAAAAAAAAAAAAAAA+f8AAAAAAAAAAAAAAAD+/wAAAAD+/wAAAQAAAAAAAAAAAP//AAAAAAAA/v///wQA///4/wEA//8AAAEA8v/o/wUAAADw/wAAAAAAAP//AAD//wAADAD/////BQD8/wQABwAEAAEA/////wAAAQD4/wIA/v///wAAAAD9////BQABAAIADAD+////BAD//wgA6//6////9/8AAPX/AAAbAAAA///4/wMAEgAFAP7/GgAEAAAAAgAAAAAABwABAO7/+P8BAAAACgABAAAAAQABAAAAAAD//w8AAAAAAAYA6P8AAAEAAAABAAAAAQD5//L/EAD4//H/AAABAAAAAAAAAAAACQD9/+j/AQAAAAMAAgABAPj/BQD///v/6f8OAAAAAgAAAAwABwAAAPf//f9J/40ByADp/z3/EgDy/+P+CgCc/7r/7f/8/zIA/f8KAAwA+//9/wUA9P+q/w4ABQA3AGL/BAD3/z8BEQAFAAIA6f86ACMAMQD4/wEAf/8BAGgBEgAFAIYBpP/B/iYABQAmAO7/ff/t/9f/6v/t//z+9P/9/6P///9OAMn/9v/2/wQAMv88AIcADQBSAA0ACAAKAAgAFQCo/w4ACACkAAUABwD9/wcADQAMAPv/PwD9/woAVQBbAfj/+v/T/xYABwAFAAgAfP/q/nYBdQABAN7/CADN/wsAFQBkABX/rv8nABIAvf8NAFoArv9p//n/1P/i/xIACQDs/wcACgA3AAAAif8PAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAA//////7/AAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADQ/wMAn/94AIQAxgD//20Ap/8AAGn/QwEIAFv///9L/1z/gf/IAAAA+//7/3v/cwAAAA==' };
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
