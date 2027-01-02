// A TEST, loaded only by ck-arena.cjs --look: Traders & Barbarians Hard (js/x/tb-ai.js, net g1c) with the base game's look-ahead on top
// (docs/expansions/tb-look-log.md, after js/own/own-deep.js). Hard's best few first moves are played on by a mover in every seat on the
// same made-up tables with the same dice, and judged by g1c's chance to win at the start of my n-th next turn.
//   const ai = require('./tb-look.cjs').make({ worlds: 16, top: 4, rounds: 1, mover: 'light', k: 8 });   ai.choose(next, st, seat, rng)
// Everything starts from Hard's own view of the table (lookH): made-up hands, cards, piles and dice, never the real ones.
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '../..'), E = require(path.join(ROOT, 'js/engine.js')); require(path.join(ROOT, 'js/x/tb.js'));
const AI = require(path.join(ROOT, 'js/ai.js')), { fn: F, data: D } = E.X.mods.tb, { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs'));
const { rank } = require('./look-tables.cjs');
const sig = z => 1 / (1 + Math.exp(-z)), copy = x => JSON.parse(JSON.stringify(x)), S = g => g.x.tb, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fresh = file => { const f = require.resolve(path.resolve(ROOT, file)), old = require.cache[f]; delete require.cache[f]; const m = require(f); if (old) require.cache[f] = old; else delete require.cache[f]; return m; };
// how the made-up games are played on: g1c always judges, only how far a seat searches its turn differs
const MOVERS = { full: {}, mid: { W: 2, D: 4, MAX: 8, K: 2, MAXOFF: 0, S1: 4 }, light: { W: 1, D: 3, MAX: 3, K: 0, MAXOFF: 0, S1: 3, MW: 1, FMAX: 6 }, step: { W: 1, D: 1, MAX: 1, K: 0, MAXOFF: 0, S1: 3, MW: 1, FMAX: 4 } };
// 'old' = the first version's Hard (no net) in every seat; 'light+old' = light for me, old for the others
// worlds of a look, the candidates, turns ahead; k: Hard's own judgement counts like k more worlds; gap: no candidate that Hard thinks
// this much worse (chance to win); wide: first moves whose plan is worked out;
// peek: planted faults for the leak test: 1 = plays on the real table, 2 = a made-up table with the real random seeds
const BASE = { ai: 'js/x/tb-ai.js', worlds: 16, top: 4, rounds: 1, mover: 'light', k: 8, gap: 0.08, wide: 6, halve: 1, setup: 1, robber: 1, turn: 1, peek: 0 };

// ------------------------------------------------------------ made-up tables
const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const times = o => [].concat(...Object.keys(o).map(k => Array(Math.max(0, o[k])).fill(k))), total = a => a.reduce((x, y) => x + y, 0);
function devsOf(g) { // the whole deck of this game: how many of each (tb.js deck)
  const b = g.rules.big, s = S(g); if (s.attack) return null;
  return s.traders ? (b ? { 'tb.knight': 22, 'tb.road': 6, 'tb.swift': 6, V: 3 } : { 'tb.knight': 16, 'tb.road': 3, 'tb.swift': 3, V: 3 }) : { K: b ? 20 : 14, V: 5, [s.ev ? 'tb.road' : 'R']: b ? 3 : 2, P: b ? 3 : 2, M: b ? 3 : 2 };
}
/** A full table that fits what seat me can see. g = lookH(st, me) and nothing else. */
function world(g, me, rng) { for (let k = 0; ; k++) { const w = deal(g, me, rng); if (k > 10 || !w.players.some((P, q) => q !== me && P.kind !== 'none' && E.vp(w, q) >= w.rules.vp)) return w; } } // who had the points would have won
function deal(g, me, rng) {
  const w = copy(g), s = S(w), n = w.players.length, big = g.rules.big ? 1 : 0, each = big ? 24 : 19, mine = w.players[me]; delete w.real; w.log = []; w.stats = null; w.hist = w.histVp = null;
  const cards = shuffle([].concat(...w.bank.map((b, r) => Array(each - b - mine.res[r]).fill(r))), rng);
  for (let q = 0; q < n; q++) if (q !== me) { const k = w.players[q].res, res = [0, 0, 0, 0, 0]; for (let i = 0; i < k; i++) res[cards.pop()]++; w.players[q].res = res; }
  if (cards.length) throw new Error('made-up hands: ' + cards.length + ' cards left over');
  const all = devsOf(g); let left = [];
  if (all) { // what is neither played nor mine; which of the rarer cards were played isn't in the view: any
    const k = s.traders ? 'tb.knight' : 'K', o = Object.assign({}, all); for (const c of mine.dev) o[c]--; o[k] -= total(w.players.map(P => P.knights)); const need = w.deck + total(w.players.map((P, q) => (q === me ? 0 : P.dev)));
    const rare = shuffle(times(Object.assign({}, o, { V: 0, [k]: 0 })), rng), sure = times({ V: o.V, [k]: o[k] }); while (rare.length && rare.length + sure.length > need) rare.pop(); left = sure.concat(rare);
    while (left.length > need) left.splice(left.indexOf(k) < 0 ? 0 : left.indexOf(k), 1); while (left.length < need) left.push(k); shuffle(left, rng);
  }
  for (let q = 0; q < n; q++) if (q !== me) { const P = w.players[q]; P.dev = left.splice(0, P.dev); P.fresh = P.dev.slice(0, P.fresh); P.vpCards = P.dev.filter(c => c === 'V').length; }
  w.deck = left;
  if (s.ev) { // the New Year card always has five cards under it
    const out = s.ev.out.slice(), L = shuffle(D.EVENTS.map(c => ({ n: c.n, k: c.k })), rng), now = s.ev.card; if (now) { const i = L.findIndex(c => c.n === now.n && c.k === now.k); if (i >= 0 && out[now.n] > 0) { L.splice(i, 1); out[now.n]--; } }
    const d = L.filter(c => !(out[c.n] > 0 && out[c.n]--)); if (d.length + 1 !== s.ev.deck) throw new Error('made-up event cards: ' + d.length + ' for ' + s.ev.deck); s.ev.deck = d.slice(0, 5).concat([{ n: 0, k: 'year' }], d.slice(5));
  }
  if (s.fish) {
    const T = big ? [15, 15, 13] : [11, 10, 8], L = shuffle([].concat(...T.map((c, i) => Array(c - s.fish.used[i] - s.fish.have[me][i]).fill(i + 1))), rng);
    s.fish.have = s.fish.have.map((h, q) => { if (q === me) return h; const a = [0, 0, 0]; for (let i = 0; i < h; i++) a[L.pop() - 1]++; return a; }); if (s.fish.boot < 0) L.push('boot'); if (L.length !== s.fish.pile) throw new Error('made-up fish: ' + L.length + ' for ' + s.fish.pile); s.fish.pile = shuffle(L, rng);
  }
  if (s.attack) { const o = { K: 14, S: 4, C: 4, T: 4 }; for (const c of s.attack.used) o[c]--; s.attack.deck = shuffle(times(o), rng); }
  if (s.traders) for (const k of Object.keys(s.traders.piles)) s.traders.piles[k] = shuffle([].concat(...D.GIVES[k].map(x => Array(D.TRADE[big].each).fill(x))), rng).slice(0, s.traders.piles[k]);
  w.seed = Math.floor(rng() * 2147483647) || 7; w.dseed = Math.floor(rng() * 2147483647) || 7; return w;
}

// ------------------------------------------------------------ the look-ahead
function make(options) {
  const o = Object.assign({}, BASE, options), hard = fresh(o.ai), [mine_, theirs] = String(o.mover).split('+'), mover = fresh(o.ai); if (MOVERS[mine_]) mover.tune(MOVERS[mine_]);
  let old = null; if (mine_ === 'old' || theirs === 'old') { old = fresh(o.ai); old.tune({ net: null }); } const moverOf = (p, me) => ((p === me ? mine_ : theirs || mine_) === 'old' ? old : mover), T = hard.test, H = hard.H;
  const stats = { looks: 0, changed: 0, playouts: 0, steps: 0, broken: 0, skipped: 0, rest: 0, left: 0, kinds: {}, ms: 0 };
  const nextOf = (st, p, rng) => () => (st.phase.includes('.') ? null : st.phase === 'trade' && st.offer.stage === 'ask' && (st.offer.gx || st.offer.wx) ? { t: 'answer', yes: false } : AI.chooseOwn(st, p, rng));
  const chance = (s, me) => (s.phase === 'over' ? (s.winner === me ? 1 : 0) : sig(mover.judgeH(mover.look(s, me), me)));

  // one made-up table played on: my moves of the candidate, then the mover in every seat, until my rounds-th next turn begins
  function playout(w, me, forced, rounds, seed) {
    const s = copy(w), rng = mulberry(seed), t0 = s.turns, first = s.phase === 'setup'; let seen = -1, mine = 0; stats.playouts++;
    for (const m of forced) { if (s.phase === 'over') break; try { E.apply(s, me, m); } catch (e) { stats.broken++; break; } }
    for (let i = 0; s.phase !== 'over'; i++) {
      if (i > 3000) throw new Error('a made-up game is stuck in ' + s.phase);
      if (s.phase === 'roll' && s.turn === me && (first || s.turns > t0) && s.turns !== seen) { seen = s.turns; if (++mine >= rounds) break; }
      if (s.phase === 'main') s.offers = 99; // no offers between players in the made-up games: slow, and the same for every candidate
      const p = E.actors(s)[0]; let a = null; try { a = moverOf(p, me).choose(nextOf(s, p, rng), s, p, rng); } catch (e) { stats.broken++; } stats.steps++; s.log = [];
      try { if (!a) throw new Error('no move'); E.apply(s, p, a); } catch (e) { stats.broken++; const L = E.legal(s, p), x = L.find(m => m.t === 'end' || m.t === 'roll') || L[Math.floor(rng() * L.length)]; E.apply(s, p, x); }
    }
    return chance(s, me);
  }

  // ------------------------------------------------------------ candidates { L: moves, q: Hard's own chance to win with it }, Hard's move first
  function finished(g, p) { // ending the turn here, with the wagon's journey or the knights' march behind it (tb-ai.js finished)
    const s = S(g); if (s.traders && s.traders.wagon[p] >= 0) return T.journey(g, p, { mp: D.TRACK.mp[s.traders.col[p]], wheat: false, over: false, steps: 1, tried: [] }, false).v;
    if (s.attack && !s.pend && s.attack.knights.some(k => k.p === p)) return T.marchH(g, p, { moved: [] }, 1, Date.now()).v; return hard.judgeH(g, p);
  }
  function turnMoves(g, p, m0) {
    const inBuild = g.phase === 'build', by = new Map(), out = [], sure = m0.t === 'offer' ? null : JSON.stringify(m0); for (const x of T.optionsH(g, p, inBuild)) { const L = x.tr.concat(x.m), key = JSON.stringify(L[0]), y = by.get(key); if (!y || x.v > y.x.v) by.set(key, { x, L, key }); }
    const list = [...by.values()].sort((a, b) => b.x.v - a.x.v), take = list.slice(0, o.wide); if (sure && m0.t !== 'end' && !take.some(y => y.key === sure)) { const y = list.find(z => z.key === sure); if (y) take.push(y); else return null; }
    for (const { x, L, key } of take) out.push({ L, key, q: sig(x.end ? x.v : T.planH(x.s, p, inBuild).v + x.more) }); out.push({ L: [{ t: 'end' }], key: JSON.stringify({ t: 'end' }), q: sig(finished(g, p)) });
    const top = Math.max(...out.map(c => c.q)); if (m0.t === 'offer') out.push({ L: [m0], key: 'offer', q: top }); return out;
  }
  function robberMoves(g, p, m0) {
    const out = []; for (const h of E.robberHexes(g, p)) { const V = E.victims(g, p, h), c = T.fork(g); c.robber = h; const v = hard.judgeH(c, p); for (const from of V.length ? V : [-1]) out.push({ L: [{ t: 'robber', h, from }], key: JSON.stringify({ t: 'robber', h, from }), q: sig(v + (from >= 0 ? 0.06 + 0.01 * E.publicVP(g, from) : 0)) }); } return out;
  }
  function townMoves(g, p, m0) { // the best corners by their dots, each judged by one plain end of the setup
    const B = T.boardOf(g), L = E.legal(g, p).filter(m => m.t === 'settle').sort((a, b) => B.spot[b.v] + B.plus[b.v] - B.spot[a.v] - B.plus[a.v]).slice(0, o.wide); if (!L.some(m => same(m, m0))) L.push(m0);
    return L.map(m => ({ L: [m], key: JSON.stringify(m), q: 0.25 }));
  }

  // ------------------------------------------------------------ the choice
  const REST = new Map(), stamp = (g, p) => [p, g.turns, g.logN, g.phase, g.players[p].res, g.players[p].dev, S(g).gold].join('/'); // swaps of a chosen plan: what they pay for follows without another look
  // the same thinking for one core (choose) and for a crew of workers (chooseWith): think() hands out the made-up tables of one halving
  // at a time and gets back how they went, in order
  // ctx (look-tables.cjs timer().look): a look gets 8 or 4 tables or none and a hard deadline
  const choose = (next, st, p, rng, ctx) => { const it = think(next, st, p, rng, ctx); let s = it.next(); while (!s.done) s = it.next(s.value.map(g => playout(g.w, p, g.forced, g.rounds, g.seed))); return s.value; };
  /** crew = js/own/own-look.js pool: as the base game's Master divides its work */
  async function chooseWith(crew, next, st, p, rng, ctx) { const it = think(next, st, p, rng, ctx); let s = it.next(); while (!s.done) { const got = await crew.run({ me: p, notes: null, vw: { phase: st.phase } }, s.value, s.value.until); stats.playouts += got.length; stats.broken += got.calls; s = it.next(Array.from(got)); } return s.value; }
  function* think(next, st, p, rng, ctx) {
    if ((st.players[p].level || 'medium') !== 'hard') return hard.choose(next, st, p, rng);
    const g = o.peek ? Object.assign(hard.look(st, p), { peek: st }) : hard.look(st, p), at = REST.size ? stamp(g, p) : ''; if (REST.has(at)) { stats.rest++; return REST.get(at); } if (REST.size) stats.left++; REST.clear();
    const m0 = hard.choose(next, st, p, rng), kind = (st.phase === 'main' || st.phase === 'build') && o.turn ? 'turn' : st.phase === 'robber' && o.robber ? 'robber' : st.phase === 'setup' && st.sub === 'settle' && o.setup ? 'setup' : null; if (!m0 || !kind) return m0;
    const t0 = process.hrtime.bigint(), real = g.peek; delete g.peek;
    let C = kind === 'turn' ? turnMoves(g, p, m0) : kind === 'robber' ? robberMoves(g, p, m0) : townMoves(g, p, m0); if (!C) { stats.skipped++; return m0; }
    const key0 = m0.t === 'offer' ? 'offer' : JSON.stringify(kind === 'robber' ? { t: 'robber', h: m0.h, from: m0.from } : m0), i0 = C.findIndex(c => c.key === key0); if (i0 < 0) { stats.skipped++; return m0; }
    const own = C.splice(i0, 1)[0], best = Math.max(own.q, ...C.map(c => c.q)); own.q = best; C = [own].concat(C.filter(c => c.q > best - o.gap).sort((a, b) => b.q - a.q).slice(0, o.top - 1)); // Hard's pick is at least as good as the others in its own eyes
    const done = m => { const ms = Number(process.hrtime.bigint() - t0) / 1e6; stats.ms += ms; const k = stats.kinds[kind] || (stats.kinds[kind] = { looks: 0, ms: 0, changed: 0 }); k.looks++; k.ms += ms; if (m) { stats.changed++; k.changed++; } };
    if (C.length < 2) return m0; const y = ctx && ctx.plan(kind, C.length); if (ctx && !y) { stats.none = (stats.none || 0) + 1; return m0; }
    stats.looks++; const wr = mulberry(Math.floor(rng() * 4294967296)), W = [], seeds = [], n = o.worlds, q = C.map(() => []), rounds = kind === 'setup' ? Math.max(2, o.rounds) : o.rounds; let alive = C.map((_, i) => i);
    const mean = i => (total(q[i]) + o.k * C[i].q) / (q[i].length + o.k); let b = -1;
    if (y) { const r = yield* rank(C.length, y, k => { W[k] = world(g, p, wr); seeds[k] = Math.floor(wr() * 4294967296); }, (k, i) => ({ w: W[k], forced: C[i].L, rounds, seed: seeds[k] }), (i, v) => (total(v) + o.k * C[i].q) / (v.length + o.k)); ctx.done(kind, C.length, r); b = r.best; r.q.forEach((v, i) => { q[i] = v; }); }
    else {
    for (const m of o.halve ? [n >> 2, n >> 1, n] : [n]) {
      const games = [], who = []; for (let k = q[0].length; k < m; k++) { W[k] = o.peek === 1 ? copy(real) : world(g, p, wr); if (o.peek === 2) { W[k].seed = real.seed; W[k].dseed = real.dseed; } seeds[k] = Math.floor(wr() * 4294967296); for (const i of alive) { games.push({ w: W[k], forced: C[i].L, rounds, seed: seeds[k] }); who.push(i); } }
      const got = yield games; got.forEach((v, j) => q[who[j]].push(v));
      alive.sort((i, j) => mean(j) - mean(i)); if (m === n) break; const keep = new Set(alive.slice(0, Math.max(2, Math.ceil(alive.length / 2)))); keep.add(0); alive = alive.filter(i => keep.has(i)).sort((i, j) => i - j);
    }
    b = alive[0]; }
    done(b); if (o.onLook) o.onLook({ kind, C, q, b, st, p, W }); if (!b) return m0;
    const L = C[b].L; if (L.length > 1) { const c = T.clone(g); if (g.build) c.build = copy(g.build); for (let i = 0; i + 1 < L.length; i++) { E.apply(c, p, L[i]); REST.set(stamp(c, p), L[i + 1]); } } return L[0];
  }
  return { choose, chooseWith, stats, options: o, playout, world, mover, hard };
}
module.exports = { make, world, MOVERS, BASE };
