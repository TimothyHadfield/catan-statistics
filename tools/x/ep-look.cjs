// A TEST, loaded only by ck-arena.cjs --x ep --look: Explorers' Hard (js/x/ep-ai.js, net g2a) with a look-ahead on top
// (docs/expansions/ep-look-log.md, after tb-look.cjs). Hard's best few answers are played on by a mover in every seat on the same
// made-up tables with the same dice, and judged by g2a's chance to win at the start of my n-th next turn.
//   const ai = require('./ep-look.cjs').make({ worlds: 16, top: 4, rounds: 1, mover: 'light', k: 8 });   ai.choose(next, st, seat, rng)
// Everything starts from Hard's own view of the table (lookH): made-up hands, tiles, numbers and dice, never the real ones.
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module'), ROOT = path.join(__dirname, '../..'), E = require(path.join(ROOT, 'js/engine.js')), R = require(path.join(ROOT, 'js/x/ep.js'));
const AI = require(path.join(ROOT, 'js/ai.js')), { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs')), { rank } = require('./look-tables.cjs');
const sig = z => 1 / (1 + Math.exp(-z)), copy = x => JSON.parse(JSON.stringify(x)), X = g => g.x.ep, { HIDDEN, SEA } = E.TILE, { FIELD, SHOAL, VILLAGE } = R;
// The live file itself, as a copy of its own, with a few of its inner functions handed out too (the file on the site is not touched):
// SEEN = what Hard's last choice from a list was made of: [answer, its worth]; forget() = no plan from before is followed.
const HAND = [['test: { actsH,', 'test: { SEEN, forget: () => NEXT.clear(), optionsH, actsH,'], ['const topOf = (L, f) => { let b = L[0], bv = -1e9; for (const x of L) { const v = f(x);', 'const SEEN = [], topOf = (L, f) => { SEEN.length = 0; let b = L[0], bv = -1e9; for (const x of L) { const v = f(x); SEEN.push([x, v]);']];
function fresh(file) {
  const f = path.resolve(ROOT, file); let s = fs.readFileSync(f, 'utf8'); for (const [a, b] of HAND) { if (s.split(a).length !== 2) throw new Error(file + ' has changed, not found once: ' + a); s = s.replace(a, () => b); }
  const was = E.X.ais.ep, m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(s, f); if (was) E.X.ai('ep', was); return m.exports;
}
// how the made-up games are played on: g2a always judges, only how far a seat searches its turn differs (MS: never by the clock, so the same seed gives the same game)
const MOVERS = { full: {}, mid: { W: 2, D: 4, MAX: 8, K: 1, MAXOFF: 0, S1: 4, SW: 2, SD: 6, SMAX: 10 }, light: { W: 1, D: 3, MAX: 3, K: 0, MAXOFF: 0, S1: 3, SW: 1, SD: 4, SMAX: 4 }, step: { W: 1, D: 1, MAX: 1, K: 0, MAXOFF: 0, S1: 2, SW: 1, SD: 2, SMAX: 2 } };
// 'old' = the first version's Hard (no net) in every seat; 'light+old' = light for me, old for the others
// worlds of a look, the answers, turns ahead; k: Hard's own judgement counts like k more worlds; gap: no answer that Hard thinks
// this much worse (chance to win); wide: answers whose plan is worked out;
// peek: planted faults for the leak test: 1 = plays on the real table, 2 = made-up tables with the real random seeds, 3 = with the real unexplored tiles
const BASE = { ai: 'js/x/ep-ai.js', worlds: 16, top: 4, rounds: 1, mover: 'light', k: 8, gap: 0.08, wide: 6, halve: 1, setup: 1, pirate: 1, turn: 1, sail: 1, whole: 1, peek: 0 }; // whole: a chosen sailing plan is followed up to its first turned tile; 0 = a new look at every leg (s5: about 39 looks an own turn, too slow)
// the candidate forms (docs/expansions/ep-look-log.md), for the leak test
const FORMS = { A: { mover: 'old', worlds: 8, top: 4, rounds: 1 }, B: { mover: 'light+old', worlds: 8, top: 4, rounds: 1 } };
/** For the clock (look-tables.cjs, which knows a start only as phase 'setup' with order and step): the table as the page's time sees it, me = the person.
 *  Explorers' starting steps are [seat, what]; only towns and ports are looks, the road or ship after one is its "town" part. */
function clockView(s, me) {
  const v = Object.assign({}, s, { players: s.players.map((_, i) => ({ kind: i === me ? 'human' : 'cpu' })) }); if (s.phase !== 'ep.setup') return v;
  const d = E.phaseData(s), look = x => x[1] === 'port' || x[1] === 'town', cur = d.steps[d.i], rest = d.steps.slice(d.i + 1).filter(look); return Object.assign(v, { phase: 'setup', order: [s.turn, cur[0], ...rest.map(x => x[0])], step: 1, sub: look(cur) ? 'settle' : 'road' });
}
// where the clock starts from, 4 players: ms of 6 workers for one made-up game, looks and ms of usual pauses in one computer's turn (the log says from where)
const COST = (scen, mover) => ({ round: { s1: 6, s2: 6.5, s3: 7, s4: 9, s5: 12 }[scen] * (/light/.test(mover) ? 1.5 : 1), looks: 6, pause: 6000, weight: { setup: 3, pirate: 0.7 }, times: { setup: 2 } });

// ------------------------------------------------------------ made-up tables
const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const total = a => a.reduce((x, y) => x + y, 0), less = (L, x, what) => { const i = L.indexOf(x); if (i < 0) throw new Error('made-up table: one ' + what + ' too many, ' + x); L.splice(i, 1); };
/** What can still be in the box: { region: [{ tiles, nums, shoals }], lairs }, from what was turned over. g = lookH(st, me) and nothing else. */
function box(g) {
  const D = X(g), size = g.rules.big ? 'big' : 'small', more = R.MORE[D.board], lairs = R.LAIR_NUM[size].slice(), out = [0, 1].map(w => {
    const tiles = [].concat(...R.LAND[size][w].map((n, r) => Array(n).fill(r)), Array(more.sea).fill(SEA), Array(more.field[w]).fill(FIELD), Array(more.shoal ? more.shoal[w] : 0).fill(SHOAL), more.village ? ['wind', 'guard', 'sale'] : []), nums = R.NUMS[size][w].slice(), shoals = w ? [4, 5, 6] : [1, 2, 3], at = [];
    D.region.forEach((q, h) => {
      if (q !== w) return; const r = g.hexRes[h]; if (r === HIDDEN) return void at.push(h); less(tiles, r === VILLAGE ? D.village[h].kind : r, 'tile');
      if (r >= 0) less(nums, g.hexNum[h], 'number'); else if (r === SHOAL) less(shoals, D.shoal[h].num, 'fishing number'); else if (r === FIELD && D.lairs[h].taken) less(lairs, g.hexNum[h], 'hideout number');
    });
    if (tiles.length !== at.length) throw new Error(`made-up table: ${tiles.length} tiles for ${at.length} places`); return { at, tiles, nums, shoals };
  }); return { out, lairs };
}
/** A full table that fits what seat me can see. g = lookH(st, me) and nothing else. */
function world(g, me, rng) {
  const w = copy(g), n = w.players.length, each = g.rules.big ? 24 : 19, mine = w.players[me]; delete w.real; w.log = []; w.stats = null; w.hist = w.histVp = null; w.deck = [];
  const cards = shuffle([].concat(...w.bank.map((b, r) => Array(each - b - mine.res[r]).fill(r))), rng);
  for (let q = 0; q < n; q++) if (q !== me) { const P = w.players[q], res = [0, 0, 0, 0, 0]; for (let i = 0; i < P.res; i++) res[cards.pop()]++; P.res = res; P.dev = []; P.fresh = []; }
  if (cards.length) throw new Error('made-up hands: ' + cards.length + ' cards left over');
  const { out, lairs } = box(g), tiles = {}, nums = [];
  for (const [i, B] of out.entries()) { shuffle(B.shoals, rng); shuffle(B.tiles, rng).forEach((c, k) => { tiles[B.at[k]] = typeof c === 'string' ? { c: VILLAGE, kind: c, ...(c === 'guard' ? { num: i ? 4 : 5 } : null) } : c === SHOAL ? { c, num: B.shoals.pop() } : { c }; }); nums.push(shuffle(B.nums, rng)); }
  X(w).secret = { tiles, nums, lairs: shuffle(lairs, rng) };
  w.seed = Math.floor(rng() * 2147483647) || 7; w.dseed = Math.floor(rng() * 2147483647) || 7; return w;
}

// ------------------------------------------------------------ the look-ahead
function make(options) {
  const o = Object.assign({}, BASE, options), hard = fresh(o.ai), [mine_, theirs] = String(o.mover).split('+'), mover = fresh(o.ai); for (const m of [mine_, theirs]) if (m && m !== 'old' && !MOVERS[m]) throw new Error('no mover called ' + m);
  mover.tune(Object.assign({ MS: 1e12 }, MOVERS[mine_])); let old = null; if (mine_ === 'old' || theirs === 'old') { old = fresh(o.ai); old.tune({ net: null }); }
  const moverOf = (p, me) => ((p === me ? mine_ : theirs || mine_) === 'old' ? old : mover), T = hard.test, H = hard.H;
  const stats = { looks: 0, changed: 0, playouts: 0, steps: 0, broken: 0, skipped: 0, rest: 0, left: 0, kinds: {}, ms: 0 };
  const nextOf = (st, p, rng) => () => (st.phase.includes('.') ? null : st.phase === 'trade' && st.offer.stage === 'ask' && (st.offer.gx || st.offer.wx) ? { t: 'answer', yes: false } : AI.chooseOwn(st, p, rng));
  const chance = (s, me) => (s.phase === 'over' ? (s.winner === me ? 1 : 0) : sig(mover.judgeH(mover.look(s, me), me, 1))); // 1: my roll is the next one, as the net was trained

  // one made-up table played on: my moves of the answer, then the mover in every seat, until my rounds-th next turn begins
  function playout(w, me, forced, rounds, seed) {
    const s = copy(w), rng = mulberry(seed), t0 = s.turns, first = s.phase === 'ep.setup'; let seen = -1, mine = 0; stats.playouts++; mover.test.forget(); if (old) old.test.forget(); // no plan of another made-up table
    for (const m of forced) { if (s.phase === 'over') break; try { E.apply(s, me, m); } catch (e) { stats.broken++; stats.why = `${s.phase} ${JSON.stringify(m)}: ${e.message}`; break; } }
    for (let i = 0; s.phase !== 'over'; i++) {
      if (i > 3000) throw new Error('a made-up game is stuck in ' + s.phase);
      if (s.phase === 'roll' && s.turn === me && (first || s.turns > t0) && s.turns !== seen) { seen = s.turns; if (++mine >= rounds) break; }
      if (s.phase === 'main') s.offers = 99; // no offers between players in the made-up games: slow, and the same for every answer
      const p = E.actors(s)[0]; let a = null; try { a = moverOf(p, me).choose(nextOf(s, p, rng), s, p, rng); } catch (e) { stats.broken++; stats.why = `${s.phase}: ${e.stack}`; } stats.steps++; s.log = [];
      try { if (!a) throw new Error('no move'); E.apply(s, p, a); } catch (e) { stats.broke = (stats.broke || 0) + 1; stats.broken++; stats.why = `${s.phase} ${JSON.stringify(a)}: ${e.message}`; const L = E.legal(s, p), x = L.find(m => m.t === 'end' || m.t === 'ep.done' || m.t === 'roll') || L[Math.floor(rng() * L.length)]; E.apply(s, p, x); }
    }
    return chance(s, me);
  }

  // ------------------------------------------------------------ answers { L: moves, q: Hard's own chance to win with it, leg: how many of them are one answer }
  const now = () => Date.now(), ships = (g, p) => X(g).ships.some(s => s.p === p);
  function turnMoves(g, p, m0) {
    const inBuild = g.phase === 'build', by = new Map(), out = [], stop = { t: inBuild || !ships(g, p) ? 'end' : 'ep.sail' }, sure = m0.t === 'offer' ? null : JSON.stringify(m0); if (inBuild) g.real = g.turn;
    for (const x of T.optionsH(g, p, inBuild)) { const L = x.tr.concat(x.m), key = JSON.stringify(L[0]), y = by.get(key); if (!y || x.v > y.x.v) by.set(key, { x, L, key }); }
    const list = [...by.values()].sort((a, b) => b.x.v - a.x.v), take = list.slice(0, o.wide); if (sure && m0.t !== stop.t && !take.some(y => y.key === sure)) { const y = list.find(z => z.key === sure); if (y) take.push(y); else return null; }
    for (const { x, L, key } of take) out.push({ L, key, q: sig(x.end ? x.v : hard.planH(x.s, p, inBuild).v) });
    out.push({ L: [stop], key: JSON.stringify(stop), q: sig(stop.t === 'ep.sail' ? hard.planSail(g, p, 2, H.SMAX >> 1, now()).v : hard.judgeH(g, p)) });
    if (m0.t === 'offer') out.push({ L: [m0], key: 'offer', q: Math.max(...out.map(c => c.q)) }); return out.map(c => ({ ...c, leg: c.L.length, own: c.key === (sure || 'offer') }));
  }
  const planKey = L => L.map(m => JSON.stringify(m)).sort().join();
  function sailMoves(g, p, m0) { // whole plans up to the first tile turned over, each with another first leg
    const D = X(g), v0 = hard.judgeH(g, p), b = hard.planSail(g, p, H.SW, H.SMAX, now()), kids = [], first = JSON.stringify(m0), out = [];
    for (const s of D.ships) if (s.p === p) for (const x of T.actsH(g, p, s).map(y => ({ L: [y.m], s: y.s, h: null })).concat(T.walksH(g, p, s))) { const base = hard.judgeH(x.s, p), plus = x.h ? Math.max(...x.h.map(h => T.revealed(x.s, p, s.id, h))) - base : 0; kids.push({ x, plus, v: base + plus, key: planKey(x.L), t: JSON.stringify(x.L[0]) }); }
    kids.sort((a, c) => c.v - a.v); const take = kids.slice(0, o.wide); let own = null;
    if (m0.t !== 'ep.done') { // Hard's leg: the longest one its plan starts with; or, still on a plan made earlier, the best one with that first step
      const P = b.L.map(m => JSON.stringify(m)), at = k => k.x.L.every((m, i) => JSON.stringify(m) === P[i]); own = P[0] === first ? kids.filter(at).sort((a, c) => c.x.L.length - a.x.L.length)[0] : kids.find(k => k.t === first); if (!own) return null; if (!take.includes(own)) take.push(own);
    }
    for (const k of take) { const r = hard.planSail(k.x.s, p, H.SW, H.SMAX >> 1, now()), whole = k === own && b.L[0] && JSON.stringify(b.L[0]) === first; const L = whole ? b.L.slice(0, b.cut) : k.x.h ? k.x.L : k.x.L.concat(r.L.slice(0, r.cut)); out.push({ L, leg: o.whole ? L.length : k.x.L.length, key: planKey(L), q: sig(whole ? b.v : r.v + k.plus), own: k === own }); }
    out.push({ L: [{ t: 'ep.done' }], leg: 1, key: 'done', q: sig(v0), own: m0.t === 'ep.done' });
    out.sort((a, c) => c.own - a.own || c.q - a.q); const seen = new Set(); return out.filter(c => !seen.has(c.key) && seen.add(c.key)); // the same moves in another order are the same plan
  }
  const listMoves = m0 => T.SEEN.map(([x, v]) => { const m = x.m || x; return { L: [m], leg: 1, key: JSON.stringify(m), q: sig(v), own: JSON.stringify(m) === JSON.stringify(m0) }; }); // pirate and starting towns: what Hard has just weighed

  // ------------------------------------------------------------ the choice
  const REST = new Map(), stamp = (g, p) => [p, g.turns, g.logN, g.phase, g.players[p].res, X(g).gold, X(g).cur].join('/') + JSON.stringify(X(g).ships); // the rest of a chosen answer: followed without another look
  // ctx (look-tables.cjs timer().look, as in tb-look.cjs): a look gets 8 or 4 tables or none and a hard deadline
  const choose = (next, st, p, rng, ctx) => { const it = think(next, st, p, rng, ctx); let s = it.next(); while (!s.done) s = it.next(s.value.map(g => playout(g.w, p, g.forced, g.rounds, g.seed))); return s.value; };
  /** crew = js/own/own-look.js pool, through tb-look-crew.cjs: as the base game's Master divides its work */
  async function chooseWith(crew, next, st, p, rng, ctx) { const it = think(next, st, p, rng, ctx); let s = it.next(); while (!s.done) { const got = await crew.run({ me: p, notes: null, vw: { phase: st.phase } }, s.value, s.value.until); stats.playouts += got.length; stats.broken += got.calls; s = it.next(Array.from(got)); } return s.value; }
  function kindOf(st) {
    if (st.phase === 'main' || st.phase === 'build') return o.turn ? 'turn' : null; if (st.phase === 'ep.pirate') return o.pirate ? 'pirate' : null;
    if (st.phase === 'ep.move') { const D = X(st), c = D.cur === null ? null : D.ships.find(s => s.id === D.cur); return o.sail && !(c && R.shipsAt(st, c.e) > 2) ? 'sail' : null; } // a ship that has to get off a full edge: Hard's
    if (st.phase === 'ep.setup') { const d = E.phaseData(st), w = d.steps[d.i][1]; return o.setup && (w === 'port' || w === 'town') ? 'setup' : null; } return null;
  }
  // hands out the made-up tables of one halving at a time and gets back how they went, in order (so that workers can share them, tb-look-crew.cjs)
  function* think(next, st, p, rng, ctx) {
    if ((st.players[p].level || 'medium') !== 'hard') return hard.choose(next, st, p, rng);
    const g = hard.look(st, p), at = REST.size ? stamp(g, p) : ''; if (REST.has(at)) { stats.rest++; return REST.get(at); } if (REST.size) stats.left++; REST.clear();
    T.SEEN.length = 0; const m0 = hard.choose(next, st, p, rng), kind = kindOf(g); if (!m0 || !kind || m0.t === 'ep.nets' || m0.t === 'ep.chase') return m0;
    const t0 = process.hrtime.bigint(); let C = kind === 'turn' ? turnMoves(g, p, m0) : kind === 'sail' ? sailMoves(g, p, m0) : listMoves(m0), i0 = C ? C.findIndex(c => c.own) : -1; if (kind === 'setup' && !C.length) return m0; if (i0 < 0) { stats.skipped++; stats.skip = `${kind} ${JSON.stringify(m0)}`; return m0; }
    const own = C.splice(i0, 1)[0], best = Math.max(own.q, ...C.map(c => c.q)); own.q = best; C = [own].concat(C.filter(c => c.q > best - o.gap).sort((a, b) => b.q - a.q).slice(0, o.top - 1)); // Hard's answer is at least as good as the others in its own eyes
    const follow = c => { if (c.leg < 2) return; const s = T.clone(g); if (g.build) s.build = copy(g.build); try { for (let i = 0; i + 1 < c.leg; i++) { E.apply(s, p, c.L[i]); if (kind === 'sail' && s.phase !== 'ep.move') break; REST.set(stamp(s, p), c.L[i + 1]); } } catch (e) { stats.cut = (stats.cut || 0) + 1; } }; // as Hard follows its own plan: if it can't go on, it is thought about again
    if (C.length < 2) { if (kind === 'sail') follow(own); return m0; } const y = ctx && ctx.plan(kind, C.length); if (ctx && !y) { stats.none = (stats.none || 0) + 1; return m0; } // no time: Hard's own move, and Hard goes on with its own plan
    stats.looks++; const wr = mulberry(Math.floor(rng() * 4294967296)), W = [], seeds = [], n = o.worlds, q = C.map(() => []), rounds = kind === 'setup' ? Math.max(2, o.rounds) : o.rounds; let alive = C.map((_, i) => i);
    const mean = i => (total(q[i]) + o.k * C[i].q) / (q[i].length + o.k); let b = -1;
    if (y) { const r = yield* rank(C.length, y, k => { W[k] = world(g, p, wr); seeds[k] = Math.floor(wr() * 4294967296); }, (k, i) => ({ w: W[k], forced: C[i].L, rounds, seed: seeds[k] }), (i, v) => (total(v) + o.k * C[i].q) / (v.length + o.k)); ctx.done(kind, C.length, r); b = r.best; r.q.forEach((v, i) => { q[i] = v; }); }
    else for (const m of o.halve ? [n >> 2, n >> 1, n] : [n]) {
      const games = [], who = []; for (let k = q[0].length; k < m; k++) { W[k] = o.peek === 1 ? copy(st) : world(g, p, wr); if (o.peek === 2) { W[k].seed = st.seed; W[k].dseed = st.dseed; } if (o.peek === 3) X(W[k]).secret = copy(X(st).secret); seeds[k] = Math.floor(wr() * 4294967296); for (const i of alive) { games.push({ w: W[k], forced: C[i].L, rounds, seed: seeds[k] }); who.push(i); } }
      const got = yield games; got.forEach((v, j) => q[who[j]].push(v));
      alive.sort((i, j) => mean(j) - mean(i)); if (m === n) break; const keep = new Set(alive.slice(0, Math.max(2, Math.ceil(alive.length / 2)))); keep.add(0); alive = alive.filter(i => keep.has(i)).sort((i, j) => i - j);
    }
    if (b < 0) b = alive[0]; const ms = Number(process.hrtime.bigint() - t0) / 1e6, K = stats.kinds[kind] || (stats.kinds[kind] = { looks: 0, ms: 0, changed: 0 }); stats.ms += ms; K.looks++; K.ms += ms; if (b) { stats.changed++; K.changed++; }
    if (o.onLook) o.onLook({ kind, C, q, b, st, p, W }); if (b || kind === 'sail') follow(C[b]); return b ? C[b].L[0] : m0;
  }
  /** nothing of an earlier position is remembered (for the tests, which ask about one position twice) */
  const forget = () => { REST.clear(); for (const a of [hard, mover, old]) if (a) a.test.forget(); };
  return { choose, chooseWith, stats, options: o, playout, chance, world, mover, hard, forget };
}
module.exports = { make, world, box, MOVERS, BASE, FORMS, clockView, COST };
