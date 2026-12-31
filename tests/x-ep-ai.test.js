// The Explorers computer. The first version is frozen in tests/ep-ai-old.js: Easy and Medium must still play exactly like it,
// and Hard must win far more than its share against three of it.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry } = require('./x-base-kit.cjs'); require('../js/x/ep.js');
const OLD = require('./ep-ai-old.js'), NEW = require('../js/x/ep-ai.js'), { SCEN, scensFor } = require('../tools/x/kits.cjs');
let who = NEW; E.X.ai('ep', { choose: (...a) => who.choose(...a) });
const ask = (V, st, p, seed) => { who = V; return CG.game.bot({ state: st }, p, mulberry(seed)); };
const table = (levels, seed, scenario) => E.newGame(levels.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level })), { x: { ep: { scenario } } }, seed);

// one computer V at Hard against three of the first version, the scenarios in turn: what it does in all
function habits(V, games) {
  const R = { wins: 0, points: 0 };
  for (let g = 0; g < games; g++) {
    const me = g % 4; let st = table(['hard', 'hard', 'hard', 'hard'], 7000 + g, SCEN[(g >> 2) % 5]), k = 0;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(p === me ? V : OLD, st, p, 100000 * g + k); st = E.apply(st, p, a); }
    if (st.winner === me) R.wins++; R.points += E.vp(st, me);
  }
  return R;
}
test('Hard against three of the first version: wins far more than its share', () => {
  const a = habits(NEW, 40), b = habits(OLD, 40); console.log('new', JSON.stringify(a), 'first version in the same seat', JSON.stringify(b));
  const want = R => R.wins >= 18; assert.ok(want(a), JSON.stringify(a)); assert.ok(!want(b), 'the first version must fail this');
});

test('Hard answers quickly, also with six at the table', () => {
  for (const id of ['s4', 's5']) {
    let st = table(Array(6).fill('hard'), 71, id), k = 0, slow = 0, all = 0; const r0 = CG.refused.n;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], t = process.hrtime.bigint(), a = ask(NEW, st, p, k), ms = Number(process.hrtime.bigint() - t) / 1e6; all += ms; if (ms > slow) slow = ms; st = E.apply(st, p, a); }
    console.log('six players:', id, (all / k).toFixed(1), 'ms a move, slowest', slow.toFixed(0)); assert.ok(all / k < 100); assert.ok(slow < 1500); assert.strictEqual(CG.refused.n, r0);
  }
});

test('Easy and Medium play exactly as before, move for move, in every scenario', () => {
  let moves = 0; const mix = [['easy', 'medium', 'easy', 'medium'], ['medium', 'medium'], ['easy', 'easy', 'medium'], ['medium', 'medium', 'medium', 'medium']];
  const games = SCEN.map((id, i) => [mix[i % 4], i + 1, id]).concat(SCEN.map((id, i) => [mix[(i + 1) % 4], i + 11, id]), scensFor(6).map((id, i) => [i % 2 ? ['medium', 'easy', 'medium', 'easy', 'medium'] : ['medium', 'medium', 'easy', 'medium', 'medium', 'easy'], 20 + i, id]));
  for (const [levels, seed, id] of games) {
    let st = table(levels, seed, id), k = 0;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(OLD, st, p, seed * 1e5 + k), b = ask(NEW, st, p, seed * 1e5 + k); assert.deepStrictEqual(b, a, `move ${k} in ${id}`); st = E.apply(st, p, a); }
    moves += k;
  }
  console.log(moves, 'moves compared'); assert.ok(moves > 5000);
});
