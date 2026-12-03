// Game stats and the per-turn history behind the time charts (Tim 2026-12-03: "Add data on more things like
// total resources blocked by rober, times stollen, etc. As well as time charts ...").
// Whole seeded computer games are played move by move; every counter is re-counted here by hand from the
// board and the log entries each move adds, and must match the engine's st.stats / st.hist.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const { mulberry } = require('../tools/sim.js');

function playCounted(n, seed, rules) {
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: ['hard', 'medium', 'easy'][i % 3] })), rules || {}, seed);
  const rng = mulberry(seed * 7 + 1), G = E.geo(st);
  const z = () => st.players.map(() => [0, 0, 0, 0, 0]);
  const want = { blk: z(), got: z(), robbed: [], stole: [], disc: [], buy: [], bank: [], port: [], deal: [], K: [], M: [], monoLost: [], sev: [] };
  for (const k of Object.keys(want)) if (!Array.isArray(want[k][0])) want[k] = st.players.map(() => 0);
  let lastN = 0, moves = 0, endTurns = 0, sevens = 0, blockedRolls = 0;
  while (st.phase !== 'over') {
    const seat = E.actors(st)[0], a = AI.choose(st, seat, rng);
    const before = st.players.map(P => P.res.slice());
    st = E.apply(st, seat, a);
    if (a.t === 'roll' && st.dice) {
      const t = st.dice[0] + st.dice[1];
      if (t === 7) { want.sev[seat]++; sevens++; }
      else if (st.hexNum[st.robber] === t) {
        let any = false;
        for (const v of G.hexVerts[st.robber]) if (st.vOwner[v] >= 0) { want.blk[st.vOwner[v]][st.hexRes[st.robber]] += st.vLevel[v]; any = true; }
        if (any) blockedRolls++;
      }
    }
    for (const e of st.log.filter(x => x.n > lastN)) {
      if (e.k === 'roll' && e.gain) e.gain.forEach((g, p) => g.forEach((c, r) => { want.got[p][r] += c; }));
      if (e.k === 'settle' && e.gain) e.gain.forEach((c, r) => { want.got[e.p][r] += c; });
      if (e.k === 'robber' && e.from >= 0) { want.robbed[e.from]++; want.stole[e.p]++; }
      if (e.k === 'discard') want.disc[e.p] += e.c;
      if (e.k === 'buy') want.buy[e.p]++;
      if (e.k === 'bank') want[e.c < 4 ? 'port' : 'bank'][e.p]++;
      if (e.k === 'deal') { want.deal[e.p]++; want.deal[e.with]++; }
      if (e.k === 'play' && e.card === 'K') want.K[e.p]++;
      if (e.k === 'play' && e.card === 'M') st.players.forEach((_, i) => { if (i !== e.p) want.monoLost[i] += before[i][e.r]; });
      if (e.k === 'end') endTurns++;
    }
    lastN = st.logN;
    if (++moves > 20000) throw new Error('stuck');
  }
  return { st, want, endTurns, sevens, blockedRolls };
}

for (const [n, seed] of [[4, 11], [4, 12], [3, 5], [6, 7]]) {
  test(`${n} players, seed ${seed}: every counter matches a hand count`, () => {
    const { st, want, sevens, blockedRolls } = playCounted(n, seed);
    const S = st.stats;
    assert.ok(Array.isArray(S) && S.length === n, 'st.stats has a row per player');
    assert.ok(blockedRolls > 0 || seed !== 11, 'seed 11 has robber-blocked rolls (otherwise the check proves little)');
    st.players.forEach((_, p) => {
      assert.deepStrictEqual(S[p].blk, want.blk[p], 'blocked by robber, player ' + p);
      assert.deepStrictEqual(S[p].got, want.got[p], 'collected, player ' + p);
      for (const k of ['robbed', 'stole', 'disc', 'buy', 'bank', 'port', 'deal', 'monoLost', 'sev']) assert.strictEqual(S[p][k], want[k][p], k + ', player ' + p);
      assert.strictEqual(S[p].play.K, want.K[p], 'knights, player ' + p);
      assert.strictEqual(S[p].play.K, st.players[p].knights);
    });
    assert.strictEqual(S.reduce((a, s) => a + s.sev, 0), sevens);
  });
}

test('history: one row after setup, one per finished turn, one at the win; last row = final board', () => {
  const { st } = playCounted(4, 11);
  const H = E.HIST, w = 2 + st.n * H.length;
  assert.ok(st.hist.every(r => r.length === w), 'every row has 2 + n×' + H.length + ' numbers');
  assert.strictEqual(st.hist[0][0], -1, 'first row is after setup');
  assert.strictEqual(st.hist.length, st.turns + 2, 'setup + one per finished turn + the win');
  const last = st.hist[st.hist.length - 1], at = (p, k) => last[2 + p * H.length + H.indexOf(k)];
  assert.strictEqual(last[0], st.winner);
  st.players.forEach((P, p) => {
    assert.strictEqual(at(p, 'vp'), E.publicVP(st, p));
    assert.strictEqual(at(p, 'hand'), E.sum(P.res));
    assert.strictEqual(at(p, 'got'), E.sum(st.stats[p].got));
    assert.strictEqual(at(p, 'blk'), E.sum(st.stats[p].blk));
    assert.strictEqual(at(p, 'kn'), P.knights);
    assert.strictEqual(at(p, 'road'), st.eOwner.filter(o => o === p).length);
  });
  // cumulative measures never go down
  for (const k of ['got', 'blk', 'stolen', 'disc', 'buy', 'kn']) for (let i = 1; i < st.hist.length; i++) for (let p = 0; p < st.n; p++)
    assert.ok(st.hist[i][2 + p * H.length + H.indexOf(k)] >= st.hist[i - 1][2 + p * H.length + H.indexOf(k)], k + ' never drops');
  assert.strictEqual(st.histVp.length, st.hist.length);
});

test('views: hidden point cards per turn only at game over; no stolen card kinds anywhere', () => {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'medium' })), {}, 21);
  const rng = mulberry(3);
  while (!(st.hist && st.hist.length > 5)) { const s = E.actors(st)[0]; st = E.apply(st, s, AI.choose(st, s, rng)); }
  const g = E.view(st);
  assert.strictEqual(g.histVp, undefined, 'mid-game view has no hidden points history');
  assert.deepStrictEqual(g.hist, st.hist);
  assert.deepStrictEqual(g.stats, st.stats);
  const keys = new Set(); JSON.stringify(st.stats, (k, v) => { keys.add(k); return v; });
  for (const bad of ['r', 'card', 'cards', 'kind']) assert.ok(!keys.has(bad), 'stats keep no card kinds: ' + bad);
  while (st.phase !== 'over') { const s = E.actors(st)[0]; st = E.apply(st, s, AI.choose(st, s, rng)); }
  assert.deepStrictEqual(E.view(st).histVp, st.histVp);
});

test('old saves without stats keep loading and start counting', () => {
  let st = E.newGame([0, 1, 2].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'medium' })), {}, 9);
  const rng = mulberry(4);
  while (st.turns < 4) { const s = E.actors(st)[0]; st = E.apply(st, s, AI.choose(st, s, rng)); }
  delete st.stats; delete st.hist; delete st.histVp;
  st = JSON.parse(JSON.stringify(st));
  while (st.phase !== 'over') { const s = E.actors(st)[0]; st = E.apply(st, s, AI.choose(st, s, rng)); }
  assert.ok(st.stats.length === 3 && st.hist.length > 0);
});

test('computer look-ahead never counts into the real stats', () => {
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'hard' })), {}, 33);
  const rng = mulberry(5);
  for (let m = 0; m < 400 && st.phase !== 'over'; m++) {
    const s = E.actors(st)[0], before = JSON.stringify([st.stats, st.hist]);
    const a = AI.choose(st, s, rng);
    assert.strictEqual(JSON.stringify([st.stats, st.hist]), before, 'choose() changed the stats');
    st = E.apply(st, s, a);
  }
});
