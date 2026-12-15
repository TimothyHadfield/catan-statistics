// Frozen Hard (tests/hard-2026-12.js) must make exactly the same moves as today's Hard (js/ai.js) on a fixed
// set of real game states: 4, 3 and 5 players, and the friendly-robber + 8-point rules. Every decision of
// every seat is compared, with the same random numbers given to both. If js/ai.js Hard is changed on purpose
// later, this test is expected to fail: then pin it to the commit the freeze came from (2f02772) or retire it.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const FROZEN = require('./hard-2026-12.js');
const { mulberry } = require('./arena.js');

function compare(n, rules, seed, maxTurns) {
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), rules, seed);
  const mv = mulberry(seed * 13 + 1);
  let checked = 0, diff = null;
  const phases = {};
  while (st.phase !== 'over' && st.turns < maxTurns) {
    const p = E.actors(st)[0], s = Math.floor(mv() * 1e9);
    const a = AI.choose(st, p, mulberry(s)), b = FROZEN.choose(st, p, mulberry(s));
    checked++; phases[st.phase] = (phases[st.phase] || 0) + 1;
    if (!diff && JSON.stringify(a) !== JSON.stringify(b)) diff = { turn: st.turns, phase: st.phase, p, a, b };
    st = E.apply(st, p, a);
  }
  return { checked, diff, phases };
}

test('frozen Hard = js/ai.js Hard, move for move (4 players, 2 games)', () => {
  for (const seed of [11, 4242]) {
    const r = compare(4, {}, seed, 400);
    assert.ok(r.checked > 300, 'enough decisions: ' + r.checked);
    assert.strictEqual(r.diff, null, 'moves differ: ' + JSON.stringify(r.diff));
    for (const ph of ['setup', 'roll', 'main', 'robber', 'discard', 'trade']) assert.ok(r.phases[ph] > 0, 'phase seen: ' + ph + ' ' + JSON.stringify(r.phases));
  }
});

test('frozen Hard = js/ai.js Hard, 3 and 5 players, friendly robber + 8 points', () => {
  for (const [n, rules, seed] of [[3, {}, 77], [5, {}, 5], [4, { friendly: true, vp: 8 }, 909]]) {
    const r = compare(n, rules, seed, 400);
    assert.ok(r.checked > 150, 'enough decisions: ' + r.checked);
    assert.strictEqual(r.diff, null, n + 'p moves differ: ' + JSON.stringify(r.diff));
    if (n === 5) assert.ok(r.phases.build > 0, '5 players: extra build step seen');
  }
});
