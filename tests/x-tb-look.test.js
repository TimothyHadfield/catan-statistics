// The look-ahead TEST for Traders & Barbarians (tools/x/tb-look.cjs, docs/expansions/tb-look-log.md). Not on the site.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { E, CG, mulberry, stir, check, copy } = require('./x-tb-kit.cjs'), HARD = require('../js/x/tb-ai.js'), { make } = require('../tools/x/tb-look.cjs'), K = require('../tools/x/kits.cjs');
const KIT = K.kits.tb, SMALL = { mover: 'old', worlds: 4, top: 3, rounds: 1, k: 1 };
function start(scen, n, seed) { const G = KIT.game({ g: seed, n, seed, scen }), st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 977 + n); st.stats = null; return st; }
const ask = (ai, st, p, seed) => { const rng = mulberry(seed); return ai.choose(() => KIT.next(st, p, rng), st, p, rng); };
const looksAt = st => st.phase === 'main' || st.phase === 'build' || st.phase === 'robber' || (st.phase === 'setup' && st.sub === 'settle');
// Hard plays; at every step-th moment the look-ahead would think, see(st, p, k)
function walk(scen, n, seed, step, see) { const rng = mulberry(seed); let st = start(scen, n, seed), k = 0; while (st.phase !== 'over') { const p = E.actors(st)[0]; if (looksAt(st) && k++ % step === 0) see(st, p, k); st = E.apply(st, p, QUICK.choose(() => KIT.next(st, p, rng), st, p, rng)); } return k; }
const QUICK = make(SMALL).mover; QUICK.tune({ net: null }); // the first version's Hard leads the walks: quick, and the positions are as real

test('a made-up table is a possible one, and the seat sees exactly what it sees at the real one', () => {
  const L = make(SMALL); let seen = 0, other = 0;
  for (const n of [2, 4, 6]) K.TB.forEach((scen, i) => walk(scen, n, 40 + i, 7, (st, p, k) => {
    const W = L.world(HARD.look(st, p), p, mulberry(k)), V = copy(CG.seatView(W, p)), R = copy(CG.seatView(st, p)); check(W);
    for (const v of [V, R]) for (const x of ['log', 'logN', 'stats', 'hist', 'histVp', 'seed']) delete v[x]; for (const v of [V, R]) delete v.x.tb.me.last; /* the card I last got, only a note for the page */ assert.deepStrictEqual(V, R, `${scen} ${n}: seat ${p} sees another table in ${st.phase}`); seen++;
    if (W.players.some((P, q) => q !== p && JSON.stringify(P.res) !== JSON.stringify(st.players[q].res))) other++;
  }));
  assert.ok(seen > 200 && other > seen / 2, `${seen} tables, other hands in ${other}`);
});

test('nothing hidden is used: the same choice when everything the seat cannot see is changed; a planted peek is caught', () => {
  const run = peek => { const L = make(Object.assign({}, SMALL, { peek })); let n = 0, off = 0; K.TB.forEach((scen, i) => walk(scen, 4, 60 + i, 17, (st, p, k) => { n++; if (JSON.stringify(ask(L, st, p, k)) !== JSON.stringify(ask(L, stir(st, p), p, k))) off++; })); return { n, off, looks: L.stats.looks }; };
  const fair = run(0), peeking = run(1); assert.ok(fair.looks > 60, JSON.stringify(fair)); assert.strictEqual(fair.off, 0, JSON.stringify(fair)); assert.ok(peeking.off > 0, 'the planted peek was not noticed ' + JSON.stringify(peeking));
});

test('whole games: no refused moves, the same seed gives the same game, moves of its own, and Hard beside it stays as it is', () => {
  const play = (scen, n, seed, L) => { const C = []; E.X.ai('tb', { choose: (next, st, p, rng) => (p === seed % n ? L : HARD).choose(next, st, p, rng) }); try { const rng = mulberry(seed), r0 = CG.refused.n; let st = start(scen, n, seed); while (st.phase !== 'over') { const p = E.actors(st)[0], m = CG.game.bot({ state: st }, p, rng); C.push([p, m]); st = E.apply(st, p, m); } assert.strictEqual(CG.refused.n, r0, `${scen} ${n}: ` + JSON.stringify(CG.refused.last)); return C; } finally { E.X.ai('tb', HARD); } };
  let changed = 0; K.TB.forEach((scen, i) => { const n = [4, 2, 3, 6][i % 4], L = make(SMALL), a = play(scen, n, 80 + i, L), M = make(SMALL); if (i % 3 === 1) assert.deepStrictEqual(play(scen, n, 80 + i, M), a, scen + ': another game from the same seed'); changed += L.stats.changed; assert.strictEqual(L.stats.broken, 0, scen + ': moves refused in the made-up games'); });
  assert.ok(changed > 20, 'the look-ahead changed only ' + changed + ' moves');
});

test('loading and using it changes nothing in plain Hard, and no page knows it', () => {
  const f = require.resolve('../js/x/tb-ai.js'), old = require.cache[f]; delete require.cache[f]; const CLEAN = require(f); require.cache[f] = old; E.X.ai('tb', HARD); const L = make(SMALL); let n = 0;
  walk('traders', 4, 101, 9, (st, p, k) => { ask(L, st, p, k); n++; assert.deepStrictEqual(ask(HARD, st, p, k), ask(CLEAN, st, p, k)); }); assert.ok(n > 10); assert.deepStrictEqual(HARD.H.W, CLEAN.H.W);
  const root = path.join(__dirname, '..'); for (const file of ['index.html', 'js/x/list.js', 'js/x/tb-ai.js', 'sw.js']) if (fs.existsSync(path.join(root, file))) assert.ok(!fs.readFileSync(path.join(root, file), 'utf8').includes('tb-look'), file);
});
