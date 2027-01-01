// Master in the Benchmark (docs/master-plan.md, C2): a series for each version, a fixed amount of thinking, replays without any computer.
// FAULT=ahead | worlds | moves | version | keys plants a fault these tests must catch.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../js/engine.js'), AI = require('../js/ai.js'), L = require('../js/gamelog.js'), B = require('../js/bench.js'), R = require('../js/review.js'), XP = require('../js/expert.js');
const K = require('../tools/look/kit.js'), Look = require('../js/own/own-look.js'), F = require('./bench-fixture.cjs'), { MASTER } = K, FAULT = process.env.FAULT || '', J = x => JSON.parse(JSON.stringify(x));
const LV = B.masterId(MASTER.tag), BUILD = B.masterTag(MASTER.tag);

test('the level: its version is in its id, its keys and its tag; the page says Master; versions never mix', () => {
  assert.equal(LV, 'master-v5.1'); assert.equal(BUILD, 'expert@v5.1-ahead/s30m/w16'); assert.equal(B.key(LV), 'catan.bench.master-v5.1');
  assert.ok(B.valid(LV) && B.valid('master-v6') && !B.valid('master') && !B.valid('master-5.1') && !B.valid('master-v5.1.game'));
  assert.equal(B.label(LV), 'Master'); assert.equal(B.cpuLevel(LV), 'expert'); assert.equal(B.master(LV), 'v5.1');
  assert.equal(B.version(LV), null, 'not one of Expert\'s versions'); assert.equal(B.expertKnobs(LV), null); assert.ok(!B.playable(LV, 'v5.1') && !B.playable(LV, null), 'only the page lets it play, on a fast enough computer');
  assert.throws(() => B.masterId('expert@v5.2/s30m'));
  const store = F.memStore(), other = FAULT === 'version' ? LV : 'master-v5.10'; B.startSeries(store, LV); B.startSeries(store, other); B.startSeries(store, 'expert-v5.1');
  for (const k of ['.game', '.r1']) store.set('catan.bench.' + LV + k, {});
  for (const id of [LV, other, 'expert-v5.1']) assert.equal(B.load(store, id).series.length, 1, id);
  assert.deepEqual(B.masterIds(Object.keys(store.m)), ['master-v5.1', 'master-v5.10']); assert.deepEqual(B.expertIds(Object.keys(store.m)), ['expert-v5.1']);
});

test('the table: the deal every level has, three seats that look ahead, yours doesn\'t', () => {
  const st = B.newGame(E, 2, LV), h = B.newGame(E, 2, 'hard'), x = B.newGame(E, 2, 'expert-v5.2');
  if (FAULT === 'ahead') st.players.forEach(P => delete P.ahead);
  assert.deepEqual(st.players.map(P => [P.kind, P.level, P.ahead]), [['human', h.players[0].level, undefined], ['cpu', 'expert', 1], ['cpu', 'expert', 1], ['cpu', 'expert', 1]]);
  const bare = J(st); bare.players.forEach(P => delete P.ahead); assert.deepEqual(bare, J(x), 'nothing else is different from Expert\'s game');
  assert.deepEqual([st.hexRes, st.hexNum, st.ports, st.dseed, st.order], [h.hexRes, h.hexNum, h.ports, h.dseed, h.order]); assert.ok(!h.players.some(P => 'ahead' in P));
});

test('a finished game replays to the very same end from the deal and the moves: no computer is asked', () => {
  const store = F.memStore(), rng = F.rngOf(7), actions = []; B.startSeries(store, LV); let st = B.newGame(E, 1, LV); st.gid = 'm1'; L.track(st);
  for (let k = 0; k < 20000 && st.phase !== 'over'; k++) { const p = E.actors(st)[0], s = J(st); s.players[p].level = 'hard'; const a = AI.choose(s, p, rng); st = E.apply(J(st), p, a); actions.push([p, a]); L.track(st); }
  assert.equal(st.phase, 'over'); B.finish(store, LV, { E, st, deal: 1, build: BUILD, actions, det: L.details(st, 0, st.lk), fell: 2, t: 1 });
  const rec = store.get(B.replayKey(LV, 1), null), keep = AI.choose, keep2 = XP.choose; if (FAULT === 'moves') rec.actions.splice(rec.actions.length - 3, 1);
  AI.choose = XP.choose = () => { throw new Error('a computer was asked'); };
  try {
    const back = B.replay(E, rec), bare = s => { const x = J(s); delete x.lk; delete x.gid; return x; }; assert.deepEqual(bare(back), bare(st));
    const steps = R.steps(E, rec, 0); assert.ok(steps && (steps.length || Object.keys(steps).length));
  } finally { AI.choose = keep; XP.choose = keep2; }
  const g = B.load(store, LV).series[0].games[0]; assert.equal(g.build, BUILD); assert.equal(g.won, st.winner === 0); assert.equal(g.fell, 2, 'moves it didn\'t make itself are kept with the game');
  const v = R.vsLevels([{ i: 'a', e: 1, r: 'w', l: 'expert', n: 4, m: 'benchmark', x: { build: BUILD, bench: 1 } }], 'all'); assert.ok(v.rows.some(r => /Master/.test(r.name)), JSON.stringify(v.rows.map(r => r.name)));
});

test('Hard\'s and Expert\'s saved series, games and replays are the same bytes after a Master series beside them', () => {
  const { store } = F.series({ quitDeal: 4 }); B.startSeries(store, 'hard'); store.set(B.gameKey('hard'), { deal: 11, level: 'hard', build: 'hard@5', st: B.newGame(E, 11, 'hard'), actions: [] });
  for (const lv of ['expert-v3.2', 'expert-v5.2']) { B.startSeries(store, lv); const g = B.newGame(E, 1, lv); g.phase = 'over'; g.winner = 1; B.finish(store, lv, { E, st: g, deal: 1, build: 'expert@' + B.version(lv), actions: [], det: { x: { got: 30 }, rounds: 50 } }); }
  const before = { ...store.m }, hard = J(R.seriesReview(B.load(store, 'hard').series[0], require('../js/bench-data.js'), 'hard'));
  const lv = FAULT === 'keys' ? 'expert-v5.2' : LV; B.startSeries(store, lv); for (const deal of B.load(store, lv).series[0].games.length ? [2, 3] : [1, 2]) { const g = B.newGame(E, deal, lv); g.phase = 'over'; g.winner = 0; store.set(B.gameKey(lv), { deal, st: g }); B.finish(store, lv, { E, st: g, deal, build: BUILD, actions: [], det: { x: {}, rounds: 9 } }); }
  for (const k in before) assert.equal(store.m[k], before[k], k); assert.ok(Object.keys(store.m).filter(k => !(k in before)).every(k => k.startsWith('catan.bench.' + LV)));
  assert.deepEqual(J(R.seriesReview(B.load(store, 'hard').series[0], require('../js/bench-data.js'), 'hard')), hard);
  assert.ok(!('fell' in B.load(store, 'hard').series[0].games[0]), 'no new field in Hard\'s games');
});

test('16 made-up tables a look, whatever the clock says: the moves of own-deep.js at 16 worlds, also when no time is left', async () => {
  const quick = () => ({ run: (x, g, n) => { let h = 7; for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x[i], 16777619) + i | 0; const r = K.mulberry(h), A = require('../js/own/own-encode.js').idsOf({ n }), l = Float32Array.from({ length: A.count }, () => r() * 2); for (let a = 0; a < A.road; a++) l[a] += 3; l[A.buy] += 1; for (let a = A.give; a < A.open; a++) l[a] -= 1; return { logits: l, value: r() }; } });
  const mate = K.D.make(quick(), {}), worker = () => { const w = { postMessage(d) { const m = J(d); setImmediate(() => { const c = mate.counter.calls, r = mate.playout(m.g.w, { me: m.S.me, notes: m.S.notes, vw: { phase: m.S.setup ? 'setup' : 'main' } }, m.g.forced, [m.g.rounds], false); w.onmessage({ job: m.job, at: m.at, v: r.v[0], calls: mate.counter.calls - c }); }); } }; return w; };
  const lead = Look.lead(quick(), Look.pool([worker(), worker()]), { limits: K.LIMITS, rate: 1e-6 }), ref = K.D.make(quick(), { plans: { all: { ...Look.SET, worlds: 16 } }, limits: K.LIMITS, everyone: K.LIMITS, looks: 12 }), plain = K.P.make(K.P.brain(quick()), { quick: true, limits: K.LIMITS });
  let st = B.newGame(E, 3, LV), looks = 0, changed = 0; const ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() })), rng = K.mulberry(4);
  for (let i = 0; i < 260 && st.phase !== 'over'; i++) {
    const p = K.D.actor(st); let a;
    if (st.players[p].ahead && (st.phase === 'setup' || rng() < 0.15)) {
      const m = ctx[p].memory, notes = J(m.get('own:' + p) || null) || K.P.notesOf({ memory: new Map() }, p, 4), view = XP.seatView(st, p), q = { view, seat: p, notes: J(notes), tracker: null, seed: i, budget: { free: 0, left: FAULT === 'worlds' ? 20000 : 0, ahead: 0, worlds: FAULT === 'worlds' ? 8 : B.WORLDS } };
      const seen = [], want = ref.choose(view, p, K.mulberry(i), { memory: new Map([['own:' + p, J(notes)]]), look: x => seen.push([x.kind, x.q[x.best === x.C[0].a ? 0 : x.C.findIndex(c => c.a === x.best)].length, x.C.length]) }), got = await lead.move(q);
      assert.deepEqual(got.a, want, 'move ' + i); assert.deepEqual(got.looks.map(l => l.slice(0, 3)), seen, 'looks of move ' + i); assert.ok(got.looks.every(l => !l[5]), 'none cut short'); looks += seen.length; changed += seen.filter(s => s[1] === 16).length; a = want;
    } else a = plain.choose(st, p, null, ctx[p]);
    st = E.apply(st, p, a); for (let q = 0; q < 4; q++) plain.observe(st, q, ctx[q]);
  }
  assert.ok(looks > 20 && changed > 10, looks + ' looks, with all 16 tables: ' + changed);
});

test('the yardstick\'s file has the version in its name and registers under the level', () => {
  const file = B.dataFile(LV); assert.equal(file, 'js/bench-data-master-v5.1.js'); const win = {};
  new Function('window', 'module', require('../tools/bench-baseline.js').fileText(LV, { build: BUILD, n: 100, made: 'x', deals: { 1: { g: 100 } } }, 'cmd', 'note'))(win, undefined); assert.equal(win.CatanBenchYard[LV].build, BUILD);
  const real = require('path').join(__dirname, '..', file); if (require('fs').existsSync(real)) { const d = require(real); assert.equal(d.level, LV); assert.equal(d.build, BUILD); Object.values(d.deals).forEach(y => assert.equal(y.g, d.n)); }
});
