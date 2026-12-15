// Frozen Expert v1.1 (tests/expert-v1.js, on frozen Hard) must make exactly the same moves as today's js/expert.js
// on real games (4 and 3 players, friendly robber + 8 points). If js/expert.js is changed on purpose later, this test
// is expected to fail: then retire it (the milestone stays as it is). Since Expert v2 (value net) the comparison runs
// js/expert.js with the net switched off (knob "nonet"), which must still be v1.1 move for move.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const XP = require('../js/expert.js');
const FROZEN = require('./expert-v1.js');
const { mulberry } = require('./arena.js');

function compare(n, rules, seed, maxTurns) {
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i < 2 ? 'expert' : 'hard' })), rules, seed);
  const mv = mulberry(seed * 13 + 1), ma = new Map(), mb = new Map();
  let checked = 0, diff = null;
  while (st.phase !== 'over' && st.turns < maxTurns) {
    const p = E.actors(st)[0], s = Math.floor(mv() * 1e9);
    const a = XP.choose(st, p, mulberry(s), { memory: ma, knobs: 'b16/nonet' }), b = FROZEN.choose(st, p, mulberry(s), { memory: mb });
    if (st.players[p].level === 'expert') checked++;
    if (!diff && JSON.stringify(a) !== JSON.stringify(b)) diff = { turn: st.turns, phase: st.phase, p, a, b };
    st = E.apply(st, p, a);
  }
  return { checked, diff };
}

test('frozen Expert v1.1 = js/expert.js, move for move', () => {
  assert.strictEqual(FROZEN.tag({}), 'expert@v1.1/b16/s0/neutral');
  for (const [n, rules, seed] of [[4, {}, 21], [3, {}, 22], [4, { friendly: true, vp: 8 }, 23]]) {
    const r = compare(n, rules, seed, 120);
    assert.ok(r.checked > 100, 'enough Expert decisions: ' + r.checked);
    assert.strictEqual(r.diff, null, n + 'p moves differ: ' + JSON.stringify(r.diff));
  }
});
