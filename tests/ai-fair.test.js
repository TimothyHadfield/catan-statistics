// Fair play: a computer's move must not change when only things hidden from its seat change
// (other players' card kinds with the same counts, their dev cards and point cards, the deck order, the seed).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const { mulberry } = require('./arena.js');

function hide(st, me, r) { // same public table, different hidden facts
  const s = JSON.parse(JSON.stringify(st));
  s.seed = (Math.floor(r() * 2 ** 31) | 0) || 7;
  for (let i = s.deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [s.deck[i], s.deck[j]] = [s.deck[j], s.deck[i]]; }
  s.players.forEach((P, i) => {
    if (i === me) return;
    const n = E.sum(P.res); P.res = [0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) P.res[Math.floor(r() * 5)]++;
    const kinds = ['K', 'V', 'R', 'P', 'M'];
    P.dev = P.dev.map(() => kinds[Math.floor(r() * 5)]); P.fresh = P.fresh.map(() => kinds[Math.floor(r() * 5)]);
    P.vpCards = Math.floor(r() * 3);
  });
  return s;
}
function check(ai, level, games, players) {
  let checked = 0, diff = 0, first = null;
  for (let g = 0; g < games; g++) {
    const seats = Array.from({ length: players }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === 0 ? level : 'hard' }));
    let st = E.newGame(seats, {}, 1000 + g); const r = mulberry(55 + g), mv = mulberry(99 + g);
    while (st.phase !== 'over' && st.turns < 120) {
      const p = E.actors(st)[0];
      const seed = Math.floor(mv() * 1e9);
      const a = ai.choose(st, p, mulberry(seed));
      if (p === 0) {
        checked++;
        const b = ai.choose(hide(st, p, r), p, mulberry(seed));
        if (JSON.stringify(a) !== JSON.stringify(b)) { diff++; first = first || { phase: st.phase, a, b }; }
      }
      st = E.apply(st, p, a);
    }
  }
  return { checked, diff, first };
}

test('Hard computer decides only from what its seat can see', () => {
  const r = check(AI, 'hard', 4, 4);
  assert.ok(r.checked > 200, 'enough decisions checked: ' + r.checked);
  assert.strictEqual(r.diff, 0, 'move changed when hidden facts changed: ' + JSON.stringify(r.first));
});

test('the check catches a computer that peeks at the deck', () => {
  const peek = { choose(st, p, rng) { const a = AI.choose(st, p, rng); if (st.phase === 'main' && st.deck[st.deck.length - 1] === 'V') return { t: 'end' }; return a; } };
  const r = check(peek, 'hard', 2, 4);
  assert.ok(r.diff > 0, 'a peeking computer must be caught');
});
