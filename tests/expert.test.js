// Expert computer (js/expert.js, plan phase 1): seat view, card counting, knobs, live state untouched,
// the engine's monopoly count, and the page's worker client falling back to Hard.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const AD = require('../js/adapter.js');
const XP = require('../js/expert.js');
const XC = require('../js/expert-client.js');
const H = require('./hard-2026-12.js');
const { mulberry } = require('./arena.js');

function playTo(st, stop, rng) { // frozen Hard plays every seat until stop(st)
  while (st.phase !== 'over' && !stop(st)) { const p = E.actors(st)[0]; st = E.apply(st, p, H.choose(st, p, rng)); }
  return st;
}
const seats = (n, lv0) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === 0 ? (lv0 || 'hard') : 'hard' }));

test('seat view keeps the card of every steal the seat was in (privateView keeps only the last)', () => {
  let st = playTo(E.newGame(seats(4), {}, 31), s => s.phase === 'roll', mulberry(1));
  st.players.forEach(P => { P.res = [3, 3, 3, 3, 3]; });
  const g = E.geo(st);
  const hexOf = q => g.hexVerts.findIndex((vs, h) => h !== st.robber && vs.some(v => st.vOwner[v] === q) && !vs.some(v => st.vOwner[v] === 0));
  const rob = (thief, victim) => { st.phase = 'robber'; st.turn = thief; st.robberBack = 'main'; const h = g.hexVerts.findIndex((vs, h) => h !== st.robber && vs.some(v => st.vOwner[v] === victim) && !vs.some(v => st.vOwner[v] === thief)); st = E.apply(st, thief, { t: 'robber', h, from: victim }); };
  assert.ok(hexOf(1) >= 0);
  rob(0, 1); rob(2, 3); rob(1, 0); rob(0, 2);
  const steals = st.log.filter(e => e.k === 'robber');
  assert.strictEqual(steals.length, 4);
  const vw = AD.seatView(st, 0);
  for (const e of vw.log.filter(x => x.k === 'robber')) {
    const real = steals.find(x => x.n === e.n);
    if (real.p === 0 || real.from === 0) assert.strictEqual(e.r, real.r, 'own steal keeps its card');
    else assert.strictEqual(e.r, -2, 'other steals stay hidden');
  }
  const old = AD.merge(E.view(st), AD.game.privateView(st, 0), 0);
  assert.strictEqual(old.log.filter(x => x.k === 'robber' && x.r >= 0).length, 1, 'privateView alone keeps one');
  assert.strictEqual(vw.log.filter(x => x.k === 'robber' && x.r >= 0).length, 3, 'seat view keeps all three');
  assert.deepStrictEqual(vw.players[0].res, st.players[0].res);
  assert.strictEqual(typeof vw.players[1].res, 'number');
  assert.strictEqual(typeof vw.deck, 'number');
  assert.ok(!('seed' in vw));
});

test('engine: monopoly logs the count as c (e.n stays the sequence number)', () => {
  let st = playTo(E.newGame(seats(4), {}, 8), s => s.phase === 'main', mulberry(2));
  const p = st.turn;
  st.players.forEach((P, i) => { P.res = i === p ? [0, 0, 0, 0, 0] : [0, 0, 2, 0, i]; });
  st.players[p].dev = ['M']; st.players[p].fresh = [];
  const want = st.players.reduce((a, P, i) => a + (i === p ? 0 : P.res[2]), 0);
  st = E.apply(st, p, { t: 'play', card: 'M', r1: 2 });
  const e = st.log[st.log.length - 1];
  assert.strictEqual(e.card, 'M'); assert.strictEqual(e.c, want); assert.strictEqual(e.n, st.logN);
  assert.strictEqual(st.players[p].res[2], want);
});

test('card counting: follows real games closely, totals always match the public counts', () => {
  // Pooled over 3 games: one game's wrong share swings 0-6.3% with the net's play (8 seeds measured 2026-12-21,
  // v3.12 mean 3.3%, v3.13 mean 3.7%), so a single game is too noisy for the 6% bar.
  // 8 games since v4.2: over 24 games v4.2 has 4.5% and v4.1 4.7% wrong, but 3 games alone swing past 6% (12-27).
  let known = 0, wrong = 0, hand = 0, total = 0;
  for (const seed of [4242, 4243, 4244, 4245, 4246, 4247, 4248, 4249]) {
  let st = E.newGame(seats(4, 'expert'), {}, seed);
  const memory = new Map(), ctx = { memory }, rng = mulberry(5);
  let checks = 0;
  while (st.phase !== 'over' && st.turns < 100) {
    const p = E.actors(st)[0];
    st = E.apply(st, p, p === 0 ? XP.choose(st, 0, rng, ctx) : H.choose(st, p, rng));
    XP.observe(st, 0, ctx);
    const T = memory.get('game:0'), B = XP._t.beliefs(AD.seatView(st, 0), 0, T);
    assert.strictEqual(B.pool.reduce((a, b) => a + b, 0), B.unk.reduce((a, b) => a + b, 0), 'unseen cards = unknown slots');
    for (let q = 1; q < 4; q++) {
      assert.strictEqual(E.sum(T.known[q]) + T.unk[q], E.sum(st.players[q].res), 'tracker adds up to the hand count');
      hand += E.sum(st.players[q].res);
      for (let r = 0; r < 5; r++) { known += B.known[q][r]; wrong += Math.max(0, B.known[q][r] - st.players[q].res[r]); }
    }
    checks++;
  }
  total += checks;
  assert.ok(st.phase === 'over' && checks > 100, 'seed ' + seed + ': ' + checks + ' checks'); // some games are short
  assert.strictEqual(memory.get('game:0').gaps, 0);
  }
  assert.ok(total > 2400, total + ' checks');
  assert.ok(known / hand > 0.8, 'most cards known: ' + (known / hand).toFixed(3));
  assert.ok(wrong / known < 0.06, 'few wrong: ' + (wrong / known).toFixed(3));
});

test('card counting: gaps, rewinds and late starts fall back to hand counts, then follow again', () => {
  const { newTracker, observeLog } = XP._t;
  const L = (from, to, extra) => { const out = []; for (let n = from; n <= to; n++) out.push(Object.assign({ k: 'roll', p: 1, d: [3, 4], gain: [[0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0, 0, 0, 0, 0]], n }, extra && extra[n])); return out; };
  // from the start: every roll gives seat 1 a wood
  let T = newTracker(3); observeLog(T, L(1, 5), [0, 5, 0], 0);
  assert.ok(T.ok); assert.deepStrictEqual(T.known[1], [5, 0, 0, 0, 0]); assert.strictEqual(T.unk[1], 0);
  observeLog(T, L(1, 7), [0, 7, 0], 0);
  assert.deepStrictEqual(T.known[1], [7, 0, 0, 0, 0]);
  // a gap (entries 8..59 fell out of the 40-entry log): counts only
  observeLog(T, L(60, 70), [0, 30, 2], 0);
  assert.strictEqual(T.ok, false); assert.strictEqual(T.gaps, 1); assert.deepStrictEqual(T.known[1], [0, 0, 0, 0, 0]); assert.strictEqual(T.unk[1], 30);
  // ...then follows the log again from there
  observeLog(T, L(60, 72), [0, 32, 2], 0);
  assert.deepStrictEqual(T.known[1], [2, 0, 0, 0, 0]); assert.strictEqual(T.unk[1], 30);
  // a rewind (undo): the newest entry is older than what was seen
  const r0 = T.resets; observeLog(T, L(55, 68), [0, 20, 2], 0);
  assert.strictEqual(T.resets, r0 + 1); assert.strictEqual(T.unk[1], 20);
  // undo then a different move with the same number: same n, different entry
  observeLog(T, L(55, 69), [0, 21, 2], 0); const r1 = T.resets;
  observeLog(T, L(55, 69, { 69: { d: [2, 2] } }), [0, 21, 2], 0);
  assert.strictEqual(T.resets, r1 + 1);
  // a late start (first look at a game already going): counts only
  const T2 = newTracker(3); observeLog(T2, L(10, 20), [0, 11, 0], 0);
  assert.strictEqual(T2.ok, false); assert.strictEqual(T2.unk[1], 11);
});

test('Expert never changes the live state it is given', () => {
  let st = playTo(E.newGame(seats(4, 'expert'), {}, 77), s => s.turns > 20 && s.phase === 'main' && s.turn === 0, mulberry(3));
  if (st.phase === 'over') return;
  const before = JSON.stringify(st), memory = new Map();
  for (let i = 0; i < 3; i++) XP.choose(st, 0, mulberry(10 + i), { memory });
  assert.strictEqual(JSON.stringify(st), before);
});

test('knobs: budget, slip and style change what Expert does; tags name them', () => {
  assert.strictEqual(XP.tag({}), 'expert@' + XP.VERSION + '/b' + XP.DEFAULT.budget + '/s0/neutral');
  assert.strictEqual(XP.tag('b16/s0.2/grudge'), 'expert@' + XP.VERSION + '/b16/s0.2/grudge');
  assert.deepStrictEqual(XP.parseKnobs('b16/s0.2/builder/nocount'), { budget: 16, slip: 0.2, style: 'builder', count: false });
  // decisions at many real main-phase and robber states, same random numbers, different knobs
  const states = [];
  for (const seed of [5, 6, 7]) {
    let st = E.newGame(seats(4, 'expert'), {}, seed); const rng = mulberry(seed);
    while (st.phase !== 'over' && st.turns < 90) {
      const p = E.actors(st)[0];
      if (p === 0 && (st.phase === 'main' || st.phase === 'robber')) states.push(JSON.parse(JSON.stringify(st)));
      st = E.apply(st, p, p === 0 ? XP.choose(st, 0, rng, {}) : H.choose(st, p, rng));
    }
  }
  assert.ok(states.length > 60, 'states: ' + states.length);
  const run = kn => states.map((s, i) => JSON.stringify(XP.choose(s, 0, mulberry(i), { knobs: kn })));
  const base = run({}), differ = a => a.filter((x, i) => x !== base[i]).length;
  assert.deepStrictEqual(run({}), base, 'same knobs, same rng: same moves');
  assert.ok(differ(run({ slip: 1 })) > 0, 'slip changes some moves');
  // styles are small weight nudges: some barely move these states (aggressive changed 0 of ~200 on 12-15), others do
  assert.ok(differ(run({ style: 'trader' })) + differ(run({ style: 'cautious' })) > 0, 'styles change some moves');
  assert.ok(differ(run({ budget: 4 })) > 0, 'a smaller budget changes some moves');
});

test('worker client: Expert move from the worker, Hard when the worker fails, times out or is missing', async () => {
  let st = playTo(E.newGame(seats(4, 'expert'), {}, 12), s => s.phase === 'main' && s.turn === 0 && s.turns > 8, mulberry(4));
  // a fake worker that runs the real worker code path (decide on the posted seat view)
  const good = () => { const w = { postMessage(d) { setTimeout(() => { const memory = new Map(); if (d.tracker) memory.set(d.key + ':' + d.seat, d.tracker); const a = XP.decide(d.view, d.seat, mulberry(d.seed), { memory, key: d.key }); w.onmessage({ data: { id: d.id, a, ms: 1, tracker: memory.get(d.key + ':' + d.seat) } }); }, 1); }, terminate() {} }; return w; };
  const memory = new Map();
  let c = XC.make({ Expert: XP, AI, worker: good, timeoutMs: 5000 });
  let r = await c.move(st, 0, memory);
  assert.strictEqual(r.by, 'expert'); E.apply(JSON.parse(JSON.stringify(st)), 0, r.a);
  assert.ok(memory.get('game:0'), 'tracker kept by the caller');
  const hardMove = JSON.stringify(c.hard(st, 0, mulberry(9)));
  const failing = () => { const w = { postMessage(d) { setTimeout(() => w.onmessage({ data: { id: d.id, error: 'boom' } }), 1); }, terminate() {} }; return w; };
  c = XC.make({ Expert: XP, AI, worker: failing });
  r = await c.move(st, 0, memory, null, mulberry(9));
  assert.strictEqual(r.by, 'hard'); assert.strictEqual(JSON.stringify(r.a), hardMove);
  const silent = () => ({ postMessage() {}, terminate() {} });
  c = XC.make({ Expert: XP, AI, worker: silent, timeoutMs: 30 });
  r = await c.move(st, 0, memory, null, mulberry(9));
  assert.strictEqual(r.by, 'hard'); assert.strictEqual(r.error, 'timeout');
  const throwing = () => { throw new Error('no workers here'); };
  c = XC.make({ Expert: XP, AI, worker: throwing });
  r = await c.move(st, 0, memory);
  assert.strictEqual(r.by, 'expert', 'no worker: thinks on the page thread');
});

// Trading brain (plan phase 4): at most 2 offers of its own a turn (the engine allows 3), every offer legal, the game ends
test('Expert trading brain: at most 2 offers a turn, whole games play through', () => {
  for (const seed of [61, 62]) {
    let st = E.newGame(Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i < 2 ? 'expert' : 'hard' })), {}, seed);
    const memory = new Map(), rng = mulberry(seed);
    let most = 0, offers = 0;
    while (st.phase !== 'over' && st.turns < 400) {
      const p = E.actors(st)[0];
      const a = st.players[p].level === 'expert' ? XP.choose(st, p, rng, { memory, knobs: 'b8/nettrade' }) : H.choose(st, p, rng);
      if (a.t === 'offer') offers++;
      st = E.apply(st, p, a);
      if (st.players[st.turn].level === 'expert') most = Math.max(most, st.offers || 0);
      for (let i = 0; i < 2; i++) XP.observe(st, i, { memory });
    }
    assert.strictEqual(st.phase, 'over');
    assert.ok(most <= 2, 'offers in one turn: ' + most);
    assert.ok(offers > 0, 'it made offers');
  }
});
