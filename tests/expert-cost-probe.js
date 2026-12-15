// ROUGH PROTOTYPE, A MEASUREMENT ONLY (Expert plan phase 0, "Expert cost per move"). Not Expert, not a player.
// Times the planned v1 search shape on real mid-game states from frozen-Hard self-play:
//   seat view (public view + own hand) -> 4 sampled worlds (opponent hands from production-weighted guesses, dev
//   cards and deck from the unseen pool, fresh seed) x top 4 Hard turn moves (Hard's one-ply evalX ranking of
//   every build + the bank trades it needs, "end" included) -> my move, then every opponent takes one turn with
//   EXPECTED dice (each gets its expected cards per roll, fractional) and the cheap rule "build what you can
//   afford" (city, town, road, card), then my expected roll -> score = my evalX minus the best opponent's evalX,
//   averaged over the worlds. Prints ms per decision (avg, median, 95th pct, max) and decisions per seat per game.
//   node tests/expert-cost-probe.js [games=6] [worlds=4] [top=4]
'use strict';
const E = require('../js/engine.js');
const H = require('./hard-2026-12.js');
const { game: AD, merge } = require('../js/adapter.js');
const { mulberry } = require('./arena.js');
const { evalX } = H._x;
const { COST, sum, canPay } = E;

const GAMES = +(process.argv[2] || 6), WORLDS = +(process.argv[3] || 4), TOP = +(process.argv[4] || 4);

function clone(st) { // like Hard's cloneLite, plus own deck / log arrays so E.apply can't touch the source
  return Object.assign({}, st, {
    players: st.players.map(Q => Object.assign({}, Q, { res: Array.isArray(Q.res) ? Q.res.slice() : Q.res, dev: Array.isArray(Q.dev) ? Q.dev.slice() : Q.dev, fresh: Array.isArray(Q.fresh) ? Q.fresh.slice() : Q.fresh })),
    vOwner: st.vOwner.slice(), vLevel: st.vLevel.slice(), eOwner: st.eOwner.slice(), bank: st.bank.slice(),
    longest: Object.assign({}, st.longest), army: Object.assign({}, st.army), roadLen: (st.roadLen || []).slice(),
    deck: Array.isArray(st.deck) ? st.deck.slice() : st.deck, log: [], offered: (st.offered || []).slice(),
    stats: null, hist: null, histVp: null, offer: null,
  });
}
function prodOf(st, p) { const out = [0, 0, 0, 0, 0], g = E.geo(st); st.vOwner.forEach((o, v) => { if (o !== p) return; for (const h of g.V[v].hexes) { const r = st.hexRes[h]; if (r >= 0 && h !== st.robber) out[r] += E.pips(st.hexNum[h]) * st.vLevel[v]; } }); return out; }

// a world: the seat view with opponents' hands, dev cards and the deck filled in from beliefs
function sampleWorld(vw, me, rng) {
  const s = clone(vw);
  s.seed = (Math.floor(rng() * 2 ** 31) | 0) || 7;
  const pool = []; for (const k in E.DEV) for (let i = 0; i < E.DEV[k]; i++) pool.push(k);
  const take = c => { const i = pool.indexOf(c); if (i >= 0) pool.splice(i, 1); };
  vw.players[me].dev.forEach(take);
  vw.players.forEach(Q => { for (let i = 0; i < (Q.knights || 0); i++) take('K'); });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  s.players.forEach((Q, q) => {
    if (q === me) return;
    const n = Q.res, pr = prodOf(vw, q).map(x => x + 1), tot = sum(pr);
    Q.res = [0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) { let x = rng() * tot, r = 0; while (x > pr[r] && r < 4) { x -= pr[r]; r++; } Q.res[r]++; }
    const nd = Q.dev, nf = Q.fresh;
    Q.dev = pool.splice(0, nd); Q.fresh = Q.dev.slice(0, nf); Q.vpCards = Q.dev.filter(c => c === 'V').length;
  });
  s.deck = pool.splice(0, vw.deck);
  return s;
}

function tradesFor(st, p, cost) {
  const res = st.players[p].res.slice(), bank = st.bank.slice(), out = [];
  for (let guard = 0; guard < 6; guard++) {
    const miss = cost.findIndex((c, r) => res[r] < c);
    if (miss < 0) return out;
    let give = -1, best = 9;
    for (let r = 0; r < 5; r++) { if (r === miss) continue; const k = E.rate(st, p, r); if (res[r] - cost[r] >= k && k < best) { give = r; best = k; } }
    if (give < 0 || bank[miss] < 1) return null;
    res[give] -= best; bank[give] += best; res[miss]++; bank[miss]--; out.push({ t: 'bank', give, get: miss });
  }
  return null;
}
function tryApply(s, p, a) { try { return E.apply(s, p, a); } catch (e) { return null; } }
function candidates(st, p) { // Hard's candidate list: every build + the bank trades it needs, plus "end"
  const out = [{ a: { t: 'end' }, tr: [] }];
  if (E.citiesLeft(st, p)) st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === 1) out.push({ a: { t: 'city', v }, c: COST.city }); });
  if (E.settlesLeft(st, p)) for (const v of E.legalSettles(st, p)) out.push({ a: { t: 'settle', v }, c: COST.settle });
  if (E.roadsLeft(st, p)) for (const e of E.legalRoads(st, p)) out.push({ a: { t: 'road', e }, c: COST.road });
  if (st.deck && (st.deck.length || st.deck > 0)) out.push({ a: { t: 'buy' }, c: COST.dev });
  return out.filter(x => { if (!x.c) return true; x.tr = canPay(st.players[p].res, x.c) ? [] : tradesFor(st, p, x.c); return !!x.tr; });
}
function applyPlan(s, p, pl) {
  for (const t of pl.tr) if (!tryApply(s, p, t)) return null;
  if (pl.a.t === 'end') return s;
  if (pl.a.t === 'buy' && !Array.isArray(s.deck)) { const Q = s.players[p]; for (let r = 0; r < 5; r++) { Q.res[r] -= COST.dev[r]; s.bank[r] += COST.dev[r]; } return s; }
  return tryApply(s, p, pl.a);
}
// opponent's cheap turn: expected roll, then build what it can afford
function cheapTurn(s, q, w) {
  const pr = prodOf(s, q), Q = s.players[q];
  for (let r = 0; r < 5; r++) Q.res[r] += pr[r] / 36;
  s.turn = q; s.phase = 'main';
  for (let guard = 0; guard < 6; guard++) {
    let a = null;
    if (canPay(Q.res, COST.city) && E.citiesLeft(s, q)) { const v = s.vOwner.findIndex((o, v) => o === q && s.vLevel[v] === 1); if (v >= 0) a = { t: 'city', v }; }
    if (!a && canPay(Q.res, COST.settle) && E.settlesLeft(s, q)) { const vs = E.legalSettles(s, q); if (vs.length) a = { t: 'settle', v: vs.reduce((b, v) => (H.spotValue(s, v, w, null, 'medium') > H.spotValue(s, b, w, null, 'medium') ? v : b)) }; }
    if (!a && canPay(Q.res, COST.road) && E.roadsLeft(s, q)) { const es = E.legalRoads(s, q); if (es.length) a = { t: 'road', e: es[0] }; }
    if (!a && canPay(Q.res, COST.dev) && s.deck.length) a = { t: 'buy' };
    if (!a || !tryApply(s, q, a)) break;
  }
}

function decide(real, me, rng) {
  const vw = merge(E.view(real), AD.privateView(real, me), me); // what the seat may see
  const w = H.weights(vw, 'hard');
  // top-K plans by Hard's own one-ply score on the seat view
  const scored = candidates(vw, me).map(pl => { const s = applyPlan(clone(vw), me, pl); return { pl, v: s ? evalX(s, me, w, { endTurn: true }) : -1e9 }; });
  scored.sort((a, b) => b.v - a.v);
  const top = scored.slice(0, TOP), tot = top.map(() => 0);
  for (let k = 0; k < WORLDS; k++) {
    const world = sampleWorld(vw, me, rng);
    top.forEach((x, i) => {
      const s = applyPlan(clone(world), me, x.pl); if (!s) { tot[i] -= 1e9; failed++; return; }
      for (let j = 1; j < s.n; j++) cheapTurn(s, (me + j) % s.n, w);
      const P = s.players[me], pr = prodOf(s, me); for (let r = 0; r < 5; r++) P.res[r] += pr[r] / 36;
      let opp = -1e9; for (let q = 0; q < s.n; q++) if (q !== me) opp = Math.max(opp, evalX(s, q, w, { endTurn: true }));
      tot[i] += evalX(s, me, w, { endTurn: true }) - opp;
    });
  }
  let bi = 0; tot.forEach((t, i) => { if (t > tot[bi]) bi = i; });
  if (top.length > 1) multi++; if (bi !== 0) differs++;
  return { plan: top[bi] && top[bi].pl.a, lines: top.length * WORLDS };
}

const times = [], perSeat = { main: 0, all: 0, games: 0 }; let lines = 0, failed = 0, multi = 0, differs = 0;
for (let g = 0; g < GAMES; g++) {
  const seed = 9000 + g, rng = mulberry(seed);
  let st = E.newGame(Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, seed);
  while (st.phase !== 'over') {
    const p = E.actors(st)[0];
    perSeat.all++; if (st.phase === 'main') perSeat.main++;
    if (st.phase === 'main' && st.turns >= 16 && st.turns <= 60 && st.turn === p) { // mid-game: time the probe
      const t0 = process.hrtime.bigint(); const r = decide(st, p, rng); times.push(Number(process.hrtime.bigint() - t0) / 1e6); lines += r.lines;
    }
    st = E.apply(st, p, H.choose(st, p, rng)); // the game itself is played by frozen Hard
  }
  perSeat.games++;
}
times.sort((a, b) => a - b);
const q = f => times[Math.min(times.length - 1, Math.floor(f * times.length))];
console.log(JSON.stringify({
  label: 'ROUGH PROTOTYPE timing of the v1 search shape (not Expert)', worlds: WORLDS, top: TOP, decisionsTimed: times.length, linesPerDecision: +(lines / times.length).toFixed(1),
  msAvg: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2), msMedian: +q(0.5).toFixed(2), ms95: +q(0.95).toFixed(2), msMax: +times[times.length - 1].toFixed(2),
  mainDecisionsPerSeatPerGame: +(perSeat.main / perSeat.games / 4).toFixed(1), allDecisionsPerSeatPerGame: +(perSeat.all / perSeat.games / 4).toFixed(1),
  decisionsWithChoice: multi, searchDisagreesWithHardTop: differs, failedLines: failed, node: process.version,
}, null, 1));
