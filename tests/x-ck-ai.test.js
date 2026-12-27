// The Cities and Knights computer. The first version is frozen in tests/ck-ai-old.js: Easy and Medium must still play exactly like it,
// and Hard must do what the first version never did.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { E, CG, mulberry, copy } = require('./x-base-kit.cjs'), T = require('../js/x/ck.js');
const OLD = require('./ck-ai-old.js'), NEW = require('../js/x/ck-ai.js');
let who = NEW; E.X.ai('ck', { choose: (...a) => who.choose(...a) });
const ask = (V, st, p, seed) => { who = V; return CG.game.bot({ state: st }, p, mulberry(seed)); };
const table = (levels, seed, x) => E.newGame(levels.map((level, i) => ({ name: 'P' + i, kind: 'cpu', level })), { vp: 13, x: x || { ck: {} } }, seed);

// one computer V at Hard against three of the first version, over whole games: what it does, per game
function habits(V, games) {
  const R = { wins: 0, comms: 0, chase: 0, march: 0, tops: 0 };
  for (let g = 0; g < games; g++) {
    const me = g % 4; let st = table(['hard', 'hard', 'hard', 'hard'], 7000 + g), k = 0, seen = 0;
    while (st.phase !== 'over') {
      const L = E.actors(st), p = L[k++ % L.length], a = ask(p === me ? V : OLD, st, p, 100000 * g + k); if (p === me) { if (a.t === 'ck.chase') R.chase++; if (a.t === 'ck.move' || a.t === 'ck.displace') R.march++; }
      st = E.apply(st, p, a);
      for (const e of st.log) if (e.n > seen) { seen = e.n; if ((e.k === 'roll' || e.k === 'gain') && e.gain && e.gain[me]) R.comms += e.gain[me][5] + e.gain[me][6] + e.gain[me][7]; if (e.k === 'ck.metro' && e.p === me) R.tops++; }
    }
    if (st.winner === me) R.wins++;
  }
  return R;
}
test('Hard against three of the first version: wins far more than its share, gets more commodities and metropolises, chases the robber, moves knights and pushes others away', () => {
  const a = habits(NEW, 16), b = habits(OLD, 16); console.log('new', JSON.stringify(a), 'first version in the same seat', JSON.stringify(b));
  const want = R => R.wins >= 8 && R.comms >= 14 * 16 && R.chase >= 7 && R.march >= 1 && R.tops >= 10;
  assert.ok(want(a), JSON.stringify(a)); for (const k of ['wins', 'comms', 'chase', 'march', 'tops']) assert.ok(a[k] > b[k], k); assert.ok(!want(b) && b.march === 0, 'the first version must fail this');
});

test('Hard answers quickly, also with six at the table', () => {
  let st = table(Array(6).fill('hard'), 71), k = 0, slow = 0, all = 0;
  while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], t = process.hrtime.bigint(), a = ask(NEW, st, p, k), ms = Number(process.hrtime.bigint() - t) / 1e6; all += ms; if (ms > slow) slow = ms; st = E.apply(st, p, a); }
  console.log('six players:', (all / k).toFixed(1), 'ms a move, slowest', slow.toFixed(0)); assert.ok(all / k < 100); assert.ok(slow < 1500);
});

test('Easy and Medium play exactly as before, move for move', () => {
  let moves = 0;
  for (const [levels, seed, x] of [[['easy', 'medium', 'easy', 'medium'], 1], [['medium', 'medium', 'medium'], 2], [['easy', 'easy', 'easy'], 3], [['medium', 'medium', 'medium', 'medium'], 4], [['medium', 'easy', 'medium', 'easy', 'medium'], 5], [['medium', 'medium', 'easy', 'medium', 'medium', 'easy'], 6]]) {
    let st = table(levels, seed, x), k = 0;
    while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], a = ask(OLD, st, p, seed * 1e5 + k), b = ask(NEW, st, p, seed * 1e5 + k); assert.deepStrictEqual(b, a, `move ${k} of game ${seed}`); st = E.apply(st, p, a); }
    moves += k;
  }
  assert.ok(moves > 2000, moves + ' moves compared');
});
