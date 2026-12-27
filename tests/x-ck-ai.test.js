// The Cities and Knights computer. The first version is frozen in tests/ck-ai-old.js: Easy and Medium must still play exactly like it,
// and Hard must do what the first version never did.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry, copy } = require('./x-base-kit.cjs'), T = require('../js/x/ck.js');
const OLD = require('./ck-ai-old.js'), NEW = require('../js/x/ck-ai.js');
let who = NEW; E.X.ai('ck', { choose: (...a) => who.choose(...a) });
const ask = (V, st, p, seed) => { who = V; return CG.game.bot({ state: st }, p, mulberry(seed)); };
const table = (levels, seed, x) => E.newGame(levels.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level })), { vp: 13, x: x || { ck: {} } }, seed);

test('Easy and Medium play exactly as before, move for move', () => {
  let moves = 0;
  for (const [levels, seed, x] of [[['easy', 'medium', 'easy', 'medium'], 1], [['medium', 'medium', 'medium'], 2], [['easy', 'easy', 'easy'], 3], [['medium', 'medium', 'medium', 'medium'], 4], [['medium', 'easy', 'medium', 'easy', 'medium'], 5], [['medium', 'medium', 'easy', 'medium', 'medium', 'easy'], 6]]) {
    let st = table(levels, seed, x), k = 0;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(OLD, st, p, seed * 1e5 + k), b = ask(NEW, st, p, seed * 1e5 + k); assert.deepStrictEqual(b, a, `move ${k} of game ${seed}`); st = E.apply(st, p, a); }
    moves += k;
  }
  assert.ok(moves > 2000, moves + ' moves compared');
});
