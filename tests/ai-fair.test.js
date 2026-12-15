// Fair play: a computer's move must not change when only things hidden from its seat change
// (other players' card kinds with the same counts, their dev cards and point cards, the deck order, the seed,
// and which card was taken in a steal the computer wasn't part of).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const XP = require('../js/expert.js');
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
  // a steal this seat wasn't in: any card could have been taken (its own steals stay as they were)
  s.log.forEach(e => { if (e.k === 'robber' && e.from >= 0 && e.p !== me && e.from !== me) e.r = Math.floor(r() * 5); });
  return s;
}
// ctx: computers that keep notes per game (Expert's card counting) get a memory; the hidden copy gets a copy of it
const copyMem = m => new Map([...m].map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]));
function check(ai, level, games, players, maxTurns) {
  let checked = 0, diff = 0, first = null;
  for (let g = 0; g < games; g++) {
    const seats = Array.from({ length: players }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === 0 ? level : 'hard' }));
    let st = E.newGame(seats, {}, 1000 + g); const r = mulberry(55 + g), mv = mulberry(99 + g);
    const memory = new Map();
    while (st.phase !== 'over' && st.turns < (maxTurns || 120)) {
      const p = E.actors(st)[0];
      const seed = Math.floor(mv() * 1e9);
      const before = p === 0 ? copyMem(memory) : null;
      const a = ai.choose(st, p, mulberry(seed), { memory });
      if (p === 0) {
        checked++;
        const b = ai.choose(hide(st, p, r), p, mulberry(seed), { memory: before });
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

test('Expert decides only from its seat view (steals it was in keep their card)', () => {
  const r = check(XP, 'expert', 2, 4, 90);
  assert.ok(r.checked > 200, 'enough decisions checked: ' + r.checked);
  assert.strictEqual(r.diff, 0, 'Expert move changed when hidden facts changed: ' + JSON.stringify(r.first));
});

test('the check catches an Expert that skips the seat view (sees real hands, deck, dev cards)', () => {
  // same search, but handed the full game state instead of its seat view
  const peeking = { choose: (st, p, rng, ctx) => (st.players[p].level === 'expert' ? XP.decide(JSON.parse(JSON.stringify(st)), p, rng, ctx) : AI.choose(st, p, rng)) };
  const r = check(peeking, 'expert', 2, 4, 120);
  assert.ok(r.diff > 0, 'a peeking Expert must be caught (' + r.checked + ' checked)');
});
