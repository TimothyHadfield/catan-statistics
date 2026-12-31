// Benchmark: dice stream, deals, replays, saved series. node --test "tests/bench.test.js"
const { test } = require('node:test'), assert = require('node:assert/strict');
const crypto = require('crypto');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), L = require('../js/gamelog.js');
const B = require('../js/bench.js'), D = require('../js/bench-deals.js');
const rngOf = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const memStore = () => { const m = {}; return { m, get: (k, d) => (k in m ? JSON.parse(m[k]) : d), set: (k, v) => { m[k] = JSON.stringify(v); }, del: k => { delete m[k]; } }; };

// play a game to the end; returns the state, every applied [seat, action] and the dice in order
function play(st, pickFor, limit = 20000) {
  const actions = [], dice = [];
  for (let k = 0; k < limit && st.phase !== 'over'; k++) {
    const p = E.actors(st)[0], a = pickFor(st, p), before = st.logN || 0;
    st = E.apply(JSON.parse(JSON.stringify(st)), p, a); actions.push([p, a]); L.track(st);
    st.log.forEach(e => { if (e.k === 'roll' && e.n > before) dice.push(e.d.join('')); });
  }
  return { st, actions, dice };
}

test('dice stream: the k-th roll of a deal is the same whatever the players do', () => {
  const s = B.setup(3, 'hard'), cpu = lvl => s.seats.map(q => ({ name: q.name, kind: 'cpu', level: lvl }));
  const a = play(E.newGame(cpu('hard'), s.rules, s.seed), (st, p) => AI.choose(st, p, rngOf(1)));
  const b = play(E.newGame(cpu('easy'), s.rules, s.seed), (st, p) => AI.choose(st, p, rngOf(2)));
  assert.notDeepEqual(a.actions.slice(0, 200), b.actions.slice(0, 200), 'the two games really went differently');
  const n = Math.min(a.dice.length, b.dice.length); assert.ok(n > 30, 'enough rolls: ' + n);
  assert.deepEqual(a.dice.slice(0, n), b.dice.slice(0, n));
  // without the dice stream the same two games get different dice (the old shared stream)
  const r = Object.assign({}, s.rules); delete r.diceSeed;
  const c = play(E.newGame(cpu('hard'), r, s.seed), (st, p) => AI.choose(st, p, rngOf(1)));
  const d = play(E.newGame(cpu('easy'), r, s.seed), (st, p) => AI.choose(st, p, rngOf(2)));
  assert.notDeepEqual(c.dice.slice(0, 30), d.dice.slice(0, 30));
});

test('no dice seed: games are exactly as before (fingerprint made with the engine before the change)', () => {
  const out = [];
  for (const seed of [3, 11]) {
    const r = rngOf(seed);
    let st = E.newGame([0, 1, 2, 3].map(i => ({ kind: 'cpu', level: ['hard', 'medium', 'easy', 'hard'][i] })), { first: 1 }, seed);
    assert.equal(st.dseed, undefined); assert.equal(st.rules.diceSeed, undefined);
    for (let k = 0; k < 20000 && st.phase !== 'over'; k++) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, r)); }
    out.push(crypto.createHash('sha1').update(JSON.stringify(st, (k, v) => (k === 'spent' || k === 'rec' ? undefined : v))).digest('hex').slice(0, 16)); // spent, rec: counters newer than the fingerprint
  }
  assert.deepEqual(out, ['98852ec42623f6c7', 'a9702af9bf626897']);
});

test('views hide the dice seed (computers and online never see future dice)', () => {
  const st = B.newGame(E, 1, 'hard');
  assert.ok(st.dseed > 0); assert.equal(st.rules.diceSeed, undefined, 'not left in the rules (rules are public)');
  const v = E.view(st); assert.equal(v.dseed, undefined); assert.equal(v.seed, undefined);
  assert.ok(!JSON.stringify(v).includes(String(st.dseed)));
});

test('Hard decides the same whatever the hidden dice seed is', () => {
  const s = B.setup(5, 'hard'); let st = E.newGame(s.seats.map(q => ({ name: q.name, kind: 'cpu', level: 'hard' })), s.rules, s.seed);
  let checked = 0;
  for (let k = 0; k < 600 && st.phase !== 'over'; k++) {
    const p = E.actors(st)[0], a = AI.choose(st, p, rngOf(k));
    const o = JSON.parse(JSON.stringify(st)); o.dseed = (o.dseed * 7 + 12345) | 0 || 3;
    assert.deepEqual(AI.choose(o, p, rngOf(k)), a); checked++;
    st = E.apply(st, p, a);
  }
  assert.ok(checked > 300);
});

test('deals: 4 players, standard random board, 10 points, turn place rotates 1-4, every board different', () => {
  const boards = new Set();
  for (let id = 1; id <= 20; id++) {
    const d = D.deal(id); assert.equal(d.pos, ((id - 1) % 4) + 1);
    const st = B.newGame(E, id, 'hard');
    assert.equal(st.n, 4); assert.equal(st.rules.vp, 10); assert.equal(st.rules.board, 'random');
    assert.ok(!st.rules.friendly && !st.rules.balanced && !st.rules.spread && !st.rules.big);
    assert.equal(st.order.indexOf(0) + 1, d.pos, 'you are ' + d.pos + ' in the turn order');
    assert.equal(st.players[0].kind, 'human'); assert.ok(st.players.slice(1).every(P => P.kind === 'cpu' && P.level === 'hard'));
    boards.add(JSON.stringify([st.hexRes, st.hexNum, st.ports]));
  }
  assert.equal(boards.size, 20);
  assert.deepEqual(D.stream(20), D.LIST, 'the listed deals are the stream (so deals past 20 follow on)');
  assert.ok(D.deal(31).seed > 0 && D.deal(31).pos === 3);
});

test('replay: deal + every move rebuilds the exact final state, and it is small', () => {
  const r = rngOf(9);
  const { st, actions } = play(B.newGame(E, 2, 'hard'), (s, p) => AI.choose(s, p, r));
  assert.equal(st.phase, 'over');
  const back = B.replay(E, { deal: 2, level: 'hard', actions: JSON.parse(JSON.stringify(actions)) });
  const strip = s => { const o = JSON.parse(JSON.stringify(s)); delete o.lk; return o; };
  assert.deepEqual(strip(back), strip(st));
  const size = JSON.stringify({ deal: 2, level: 'hard', build: 'hard@5', actions }).length;
  assert.ok(size < 50000, 'replay ' + size + ' bytes for ' + actions.length + ' moves');
});

test('series: saved progress, exactly 10 games, no new series while one is unfinished', () => {
  const store = memStore(), lv = 'hard';
  let S = B.load(store, lv); assert.equal(B.nextDeal(S), null, 'nothing started');
  S = B.startSeries(store, lv); assert.equal(B.nextDeal(S), 1);
  const fin = (deal, quit) => {
    const st = B.newGame(E, deal, lv); st.phase = 'over'; st.winner = deal % 3 === 0 ? 0 : 1;
    return B.finish(store, lv, { E, st, deal, build: 'hard@5', actions: [[0, { t: 'roll' }]], det: { x: { got: 40, town: 2 }, rounds: 60 }, quit });
  };
  store.set(B.gameKey(lv), { deal: 1, st: {} });
  assert.ok(fin(1)); assert.equal(store.get(B.gameKey(lv), null), null, 'the game save goes once it is written');
  assert.equal(fin(1), null, 'a deal is written once');
  assert.equal(fin(5), null, 'only the next deal');
  S = B.startSeries(store, lv); assert.equal(S.series.length, 1, 'no restart while unfinished');
  // a reload: everything comes back from storage
  S = B.load(memStoreFrom(store), lv); assert.equal(B.nextDeal(S), 2);
  const q = fin(2, true); assert.equal(q.quit, 1); assert.equal(q.won, false); assert.equal(q.place, 4);
  for (let d = 3; d <= 10; d++) fin(d);
  S = B.load(store, lv); assert.equal(B.nextDeal(S), null, '10 played: series over'); assert.equal(S.series[0].games.length, 10);
  assert.equal(fin(11), null, 'no 11th game in a series');
  const sum = B.summary(S.series[0], { deals: { 1: { win: 0.5, vp: 8, place: 2, x: { got: 50, town: 3 } } } });
  assert.equal(sum.final, true); assert.equal(sum.wins, [3, 6, 9].length); assert.equal(sum.missing, 9); assert.equal(sum.exp, 0.5);
  assert.deepEqual(sum.stats.map(s => [s.k, s.you, s.hard]), [['got', 40, 50], ['town', 2, 3]]);
  S = B.startSeries(store, lv); assert.equal(S.series.length, 2); assert.equal(B.nextDeal(S), 11, 'series 2 = deals 11-20');
  const rp = store.get(B.replayKey(lv, 2), null); assert.equal(rp.result.quit, true); assert.equal(rp.build, 'hard@5');
  assert.equal(B.summary(S.series[1], null).final, false);
});
function memStoreFrom(s) { const t = memStore(); Object.assign(t.m, s.m); return t; }
