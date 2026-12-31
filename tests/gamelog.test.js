// What Catan writes in the game log (js/gamelog.js). node --test "tests/gamelog.test.js"
const { test } = require('node:test'), assert = require('node:assert/strict');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), L = require('../js/gamelog.js');
const rngOf = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('a game\'s row says Master when its build tag does, and the saved record stays as it is', () => {
  const A = { build: 'expert@v5.1-ahead/s30m' }, B = { build: 'expert@v5.1/s30m' }, q = { l: 'expert', x: A }, was = JSON.stringify(q);
  assert.equal(L.shownFoe(q, 'Expert · 4 players'), 'Master · 4 players'); assert.equal(JSON.stringify(q), was);
  for (const r of [{ l: 'expert', x: B }, { l: 'expert' }, { l: 'hard', x: A }, undefined]) assert.equal(L.shownFoe(r, 'Expert · 4 players'), 'Expert · 4 players');
  assert.equal(L.shownFoe({ o: ['hard', 'expert', 'hard'], x: A }, 'vs Hard, Expert, Hard'), 'vs Hard, Master, Hard');
  assert.equal(L.shownFoe({ o: ['expert', 'expert', 'hard'], x: A }, 'vs Expert, Expert, Hard'), 'vs Expert, Expert, Hard', 'which of the two was Master is not saved');
});

function play(seed, n, first, tracked) {
  const rng = rngOf(seed);
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ kind: i ? 'cpu' : 'human', level: i === 2 ? 'medium' : 'easy' })), { first }, seed);
  if (tracked !== false) L.track(st);
  let rolls = 0;
  for (let k = 0; k < 6000 && st.phase !== 'over'; k++) {
    const p = E.actors(st)[0], before = st.logN || 0;
    st = E.apply(JSON.parse(JSON.stringify(st)), p, AI.choose(st, p, rng));
    rolls += st.log.filter(e => e.k === 'roll' && e.n > before).length;
    if (tracked !== false) L.track(st);
  }
  return { st, rolls };
}

test('a whole game: points, place in the turn order, buildings and counts match the table', () => {
  const { st } = play(5, 4, 2); assert.equal(st.phase, 'over');
  const d = L.details(st, 0, st.lk);
  assert.equal(d.players, 4); assert.equal(d.seat, 3, 'seat 2 starts, so seat 0 goes third');
  assert.equal(d.score, E.vp(st, 0)); assert.equal(d.others.length, 3); assert.equal(Math.max(d.score, ...d.others), E.vp(st, st.winner));
  assert.equal(d.x.got, st.stats[0].got.reduce((a, b) => a + b, 0)); assert.equal(d.rounds, st.turns);
  assert.deepEqual(d.opp, ['easy', 'medium', 'easy']); assert.equal(d.level, null);
  assert.equal(L.start(E.newGame([{}, { kind: 'cpu', level: 'hard' }, { kind: 'cpu', level: 'hard' }], {}, 1), 0).level, 'hard');
});

test('dice luck: every card from a roll is counted once, and it averages about 100%', () => {
  let got = 0, exp = 0;
  for (let s = 1; s <= 12; s++) {
    const { st } = play(s, 3, 0);
    st.players.forEach((_, p) => { const start = st.stats[p].got.reduce((a, b) => a + b, 0) - st.lk.got[p]; assert.ok(start >= 0 && start <= 3, 'only the cards from the second town are not from dice: ' + start); got += st.lk.got[p]; exp += st.lk.exp[p]; });
  }
  assert.ok(Math.abs(got / exp - 1) < 0.08, 'over 12 games: ' + (got / exp).toFixed(3));
});

test('a game saved before luck was kept has no luck number; the view (online) works too', () => {
  const { st } = play(7, 3, 0, false); L.track(st);
  assert.equal(L.details(st, 0, st.lk).x.luck, undefined);
  const g = E.view(st); assert.equal(L.details(g, 1, null).score, E.vp(st, 1));
});

test('rules get a short name', () => {
  assert.equal(L.ruleName({ vp: 10, board: 'random' }), 'Standard');
  assert.equal(L.ruleName({ vp: 12, board: 'beginner', friendly: true }), 'To 12, Beginner board, Friendly robber');
});
