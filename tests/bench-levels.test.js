// Benchmark levels (Tim 2026-12-16: "allow me to choose which AI difficulty to benchmark ... differentiate which
// Expert version"). node --test "tests/bench-levels.test.js"
const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const E = require('../js/engine.js');
const B = require('../js/bench.js'), R = require('../js/review.js'), XP = require('../js/expert.js');
const F = require('./bench-fixture.cjs');

test('Hard as saved today (catan.bench.hard, .game, .r<deal>, .active) is read and left byte-identical', () => {
  // a lookalike of Tim's phone: a finished Hard series 1 (real games, the page's exact format), series 2 started
  // with a game set aside, plus the active marker
  const { store } = F.series({ quitDeal: 4 });
  B.startSeries(store, 'hard');
  const st = B.newGame(E, 11, 'hard'); st.gid = 'fx11';
  store.set(B.gameKey('hard'), { deal: 11, level: 'hard', build: 'hard@5', st, actions: [] });
  store.set('catan.bench.active', 'hard');
  const hardKeys = Object.keys(store.m).filter(k => /^catan\.bench\.(hard|active)/.test(k)).sort();
  assert.deepEqual(hardKeys.slice(0, 3), ['catan.bench.active', 'catan.bench.hard', 'catan.bench.hard.game']);
  assert.equal(hardKeys.length, 13, 'the series, the game, the active marker and 10 replays');
  const before = {}; hardKeys.forEach(k => { before[k] = store.m[k]; });
  // the keys are the ones the page wrote before levels existed
  assert.equal(B.key('hard'), 'catan.bench.hard'); assert.equal(B.gameKey('hard'), 'catan.bench.hard.game'); assert.equal(B.replayKey('hard', 3), 'catan.bench.hard.r3');
  // everything the new page does with other levels around it
  for (const lv of ['easy', 'medium', 'expert-v3.2']) {
    B.startSeries(store, lv);
    const g = B.newGame(E, 1, lv); g.phase = 'over'; g.winner = 1;
    B.finish(store, lv, { E, st: g, deal: 1, build: lv + '@x', actions: [], det: { x: { got: 30 }, rounds: 50 } });
  }
  store.set('catan.bench.pick', 'expert-v3.2');
  const S = B.load(store, 'hard');
  assert.equal(S.series.length, 2); assert.equal(S.series[0].games.length, 10); assert.equal(B.nextDeal(S), 11);
  assert.equal(S.series[0].games.find(g => g.deal === 4).quit, 1);
  R.seriesReview(S.series[0], require('../js/bench-data.js'), 'hard');
  for (let d = 1; d <= 10; d++) R.steps(E, store.get(B.replayKey('hard', d), null), 0);
  assert.deepEqual(B.expertIds(Object.keys(store.m)), ['expert-v3.2']);
  hardKeys.forEach(k => assert.equal(store.m[k], before[k], k + ' unchanged'));
  assert.ok(!Object.keys(store.m).some(k => /^catan\.bench\.hard/.test(k) && !hardKeys.includes(k)), 'no new Hard keys');
  assert.equal(B.label('hard'), 'Hard'); assert.equal(B.cpuLevel('hard'), 'hard');
});

test('levels: ids, labels, the computers at the table; Expert is kept per version', () => {
  assert.deepEqual(['easy', 'medium', 'hard', 'expert-v3.2'].map(B.label), ['Easy', 'Medium', 'Hard', 'Expert v3.2']);
  assert.equal(B.version('expert-v3.2'), 'v3.2'); assert.equal(B.version('hard'), null);
  assert.ok(['easy', 'medium', 'hard', 'expert-v3.2', 'expert-v10'].every(B.valid));
  assert.ok(!['expert', 'mixed', 'nope', 'expert-3.2', ''].some(B.valid));
  for (const lv of ['easy', 'medium', 'expert-v3.2']) {
    const st = B.newGame(E, 2, lv), want = B.cpuLevel(lv);
    assert.ok(st.players.slice(1).every(P => P.kind === 'cpu' && P.level === want), lv);
    assert.equal(st.players[0].kind, 'human');
    const h = B.newGame(E, 2, 'hard'); // same deal: same board and dice whatever the level
    assert.deepEqual([st.hexRes, st.hexNum, st.ports, st.dseed, st.order], [h.hexRes, h.hexNum, h.ports, h.dseed, h.order]);
  }
  assert.equal(B.key('expert-v3.2'), 'catan.bench.expert-v3.2');
  // versions never mix: each has its own series 1; an older one can't be played once the site moved on
  const store = F.memStore();
  B.startSeries(store, 'expert-v3.2'); B.startSeries(store, 'expert-v3.10');
  assert.equal(B.load(store, 'expert-v3.2').series.length, 1); assert.equal(B.load(store, 'expert-v3.10').series.length, 1);
  store.set('catan.bench.expert-v3.2.game', {}); store.set('catan.bench.expert-v3.2.r1', {});
  assert.deepEqual(B.expertIds(Object.keys(store.m)), ['expert-v3.2', 'expert-v3.10'], 'oldest first, numeric order, no .game/.r keys');
  assert.equal(B.playable('expert-v3.2', 'v3.2'), true); assert.equal(B.playable('expert-v3.2', 'v3.3'), true, 'kept (js/bench.js KEPT)');
  assert.equal(B.playable('expert-v3.1', 'v3.2'), false, 'not kept: incomplete');
  assert.equal(B.playable('hard', 'v3.3'), true);
  assert.equal(B.expertId(XP.VERSION), 'expert-' + XP.VERSION, 'the site Expert has its level id');
});

test('an Expert benchmark game replays from its deal and moves (level id with the version)', () => {
  let st = B.newGame(E, 3, 'expert-v3.2'); const actions = [];
  assert.ok(st.players.slice(1).every(P => P.level === 'expert'), 'Expert computers (not Hard playing for an unknown level)');
  const memory = new Map();
  for (let k = 0; k < 60 && st.phase !== 'over'; k++) {
    const p = E.actors(st)[0], a = XP.choose(st, p, () => 0.5, { memory, key: 'g', force: p === 0 });
    st = E.apply(st, p, a); actions.push([p, a]);
  }
  const back = B.replay(E, { deal: 3, level: 'expert-v3.2', actions: JSON.parse(JSON.stringify(actions)) });
  assert.deepEqual(back, st);
});

test('vs each level: Expert split by the version in the build tag; no tag = plain Expert', () => {
  const rec = (r, l, x, more) => Object.assign({ i: Math.random().toString(36).slice(2), e: 1, r, l, n: 4, m: 'computer' }, x ? { x } : {}, more || {});
  const log = [
    rec('w', 'expert', { build: 'expert@v3.2/b32/s0/neutral' }), rec('l', 'expert', { build: 'expert@v3.2/b32/s0/neutral', bench: 1 }, { c: 1, m: 'benchmark' }),
    rec('l', 'expert', { build: 'expert@v3.10/b32/s0/neutral' }), rec('l', 'expert', { build: 'expert@v2.0/b8/s0/neutral' }),
    rec('a', 'expert', null, { c: 1, m: 'benchmark' }), rec('w', 'hard'), rec('l', 'easy'),
  ];
  const v = R.vsLevels(log, 'all');
  assert.deepEqual(v.rows.map(r => r.name), ['Easy', 'Hard', 'Expert v2.0', 'Expert v3.2', 'Expert v3.10', 'Expert']);
  const x = v.rows.find(r => r.id === 'expert-v3.2'); assert.equal(x.games, 2); assert.equal(x.wins, 1);
  assert.equal(v.total.games, 7);
});

test('yardsticks: one per level, same deals, Hard in its first file and format', () => {
  const hard = require('../js/bench-data.js');
  assert.equal(B.dataFile('hard'), 'js/bench-data.js'); assert.equal(B.dataFile('expert-v3.2'), 'js/bench-data-expert-v3.2.js');
  for (const lv of ['easy', 'medium']) {
    const d = require('../' + B.dataFile(lv));
    assert.equal(d.level, lv); assert.equal(d.n, 300); assert.deepEqual(Object.keys(d.deals), Object.keys(hard.deals));
    Object.values(d.deals).forEach(y => { assert.equal(y.g, 300); assert.ok(y.win >= 0 && y.win <= 1 && y.vp > 0 && y.place >= 1 && y.place <= 4); });
    assert.ok(d.build.startsWith(lv + '@'));
    // the page reads it as window.CatanBenchYard[level]
    const win = {}; new Function('window', 'module', fs.readFileSync(path.join(__dirname, '..', B.dataFile(lv)), 'utf8'))(win, undefined);
    assert.equal(win.CatanBenchYard[lv].n, 300);
  }
  const x = path.join(__dirname, '..', B.dataFile('expert-v' + XP.VERSION.slice(1)));
  if (fs.existsSync(x)) { const d = require(x); assert.equal(d.level, B.expertId(XP.VERSION)); assert.ok(d.build.startsWith('expert@' + XP.VERSION + '/')); assert.deepEqual(Object.keys(d.deals), Object.keys(hard.deals)); }
  // the tool writes Hard in exactly its first shape
  const txt = require('../tools/bench-baseline.js').fileText('hard', { build: 'hard@5', n: 1, made: 'x', deals: {} }, 'cmd', 'note');
  const win = {}; new Function('window', 'module', txt)(win, undefined); assert.deepEqual(win.CatanBenchData, { build: 'hard@5', n: 1, made: 'x', deals: {} });
  assert.ok(!('level' in win.CatanBenchData));
});
