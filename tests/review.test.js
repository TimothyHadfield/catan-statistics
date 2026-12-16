// Benchmark review + "vs each level" (Tim 2026-12-16: "review my benchmark and be able to look into each of the 10
// games ... show how I do against each level AI and what's expected if It's perfectly even").
// node --test "tests/review.test.js"
const { test } = require('node:test'), assert = require('node:assert/strict');
const E = require('../js/engine.js'), CG = require('../js/adapter.js');
const B = require('../js/bench.js'), DATA = require('../js/bench-data.js');
const R = require('../js/review.js');
const F = require('./bench-fixture.cjs');

const fx = F.series({ quitDeal: 0 });            // 10 real full games, saved exactly as the page saves them
const strip = s => { const o = JSON.parse(JSON.stringify(s)); delete o.lk; delete o.gid; return o; };

test('old format: a finished series saved by today\'s code loads as is (10 games, 10 replays)', () => {
  const S = B.load(fx.store, 'hard');
  assert.equal(S.series.length, 1); assert.equal(S.series[0].games.length, 10);
  for (let d = 1; d <= 10; d++) assert.ok(fx.store.get(B.replayKey('hard', d), null).actions.length > 300, 'replay ' + d);
  const rv = R.seriesReview(S.series[0], DATA, 'hard');
  assert.equal(rv.final, true); assert.equal(rv.rows.length, 10);
  // the oldest shape of all (first builds: no t, no turns, no luck, a quit game, no replay saved)
  const old = { v: 1, level: 'hard', series: [{ n: 1, games: [{ deal: 1, build: 'hard@5', won: true, place: 1, vp: 10, x: { got: 50, town: 3 } }, { deal: 2, build: 'hard@5', won: false, place: 4, vp: 2, quit: 1 }] }] };
  const st = F.memStore(); st.set('catan.bench.hard', old);
  const r2 = R.seriesReview(B.load(st, 'hard').series[0], DATA, 'hard');
  assert.equal(r2.played, 2); assert.equal(r2.final, false); assert.equal(r2.rows[1].quit, true); assert.equal(r2.rows[0].luck, null);
});

test('review numbers: wins vs Hard in your seat (per deal) and vs perfectly even (1 in 4)', () => {
  const games = [];
  for (let d = 1; d <= 10; d++) games.push({ deal: d, build: 'hard@5', won: d === 1 || d === 9, place: d === 1 || d === 9 ? 1 : d % 3 + 2, vp: d === 1 || d === 9 ? 10 : 6, t: 1, x: { got: 50, luck: 0.9 + d / 100 } });
  const rv = R.seriesReview({ n: 1, games }, DATA, 'hard');
  const exp = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((a, d) => a + DATA.deals[d].win, 0);
  assert.equal(rv.wins, 2); assert.ok(Math.abs(rv.hard.wins - exp) < 1e-9, rv.hard.wins + ' vs ' + exp);
  assert.equal(rv.even.wins, 2.5); assert.equal(rv.even.place, 2.5);
  const place = games.reduce((a, g) => a + g.place, 0) / 10;
  assert.ok(Math.abs(rv.place - place) < 1e-9);
  assert.ok(Math.abs(rv.hard.place - [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((a, d) => a + DATA.deals[d].place, 0) / 10) < 1e-9);
  const allVp = Object.values(DATA.deals).map(y => y.vp);
  assert.ok(Math.abs(rv.even.vp - allVp.reduce((a, b) => a + b, 0) / allVp.length) < 1e-9, 'even points = the yardstick average over all its deals');
  assert.equal(rv.verdict, `Below Hard's level: −${(Math.round((exp - 2) * 10) / 10).toFixed(1)} wins`);
  assert.deepEqual(rv.rows.map(r => r.pos), [1, 2, 3, 4, 1, 2, 3, 4, 1, 2]);
  assert.equal(rv.rows[8].hardWin, DATA.deals[9].win); assert.equal(rv.rows[0].luck, 0.91);
  // above / level / no yardstick (deals past 20): falls back to even
  assert.match(R.verdict(5, 2.4, 2.5, 'Hard'), /^Above Hard's level: \+2\.6 wins$/);
  assert.equal(R.verdict(2.42, 2.4, 2.5, 'Hard'), "At Hard's level");
  assert.match(R.verdict(4, null, 2.5, 'Hard'), /^Above even: \+1\.5 wins$/);
  const far = R.seriesReview({ n: 3, games: [{ deal: 21, won: true, place: 1, vp: 10, x: {} }] }, DATA, 'hard');
  assert.equal(far.hard.wins, null); assert.match(far.verdict, /even/);
});

test('replay: every saved game rebuilds step by step to exactly the saved final state', () => {
  for (let d = 1; d <= 10; d++) {
    const rec = fx.store.get(B.replayKey('hard', d), null);
    const steps = R.steps(E, rec, 0);
    assert.ok(steps.length > 20, 'deal ' + d + ': ' + steps.length + ' steps');
    assert.deepEqual(strip(steps[steps.length - 1].st), strip(fx.finals[d]), 'deal ' + d);
    assert.equal(steps[0].st.phase, 'setup'); assert.equal(steps[0].lines.length, 0);
    const end = CG.seatView(steps[steps.length - 1].st, 0);
    assert.equal(end.phase, 'over'); assert.equal(B.place(E, steps[steps.length - 1].st, 0), rec.result.place); assert.equal(E.vp(steps[steps.length - 1].st, 0), rec.result.vp);
    assert.ok(steps.every((s, i) => i === 0 || s.label), 'every step has a label');
  }
});

test('replay hides what you could not see during the game, and shows it at the end', () => {
  let hiddenCards = 0, hiddenSteals = 0, rawSteals = 0;
  for (let d = 1; d <= 10; d++) {
    const steps = R.steps(E, fx.store.get(B.replayKey('hard', d), null), 0);
    steps.forEach((s, i) => {
      const v = R.view(CG, s, 0), last = i === steps.length - 1;
      s.lines.forEach(e => { if (e.k === 'robber' && e.p !== 0 && e.from !== 0 && e.from >= 0) { hiddenSteals++; assert.ok(e.r < 0, 'a steal between others shows no card'); } });
      if (last) { assert.ok(Array.isArray(v.hands) && v.hands[1].res.length === 5, 'end: hands shown'); return; }
      assert.equal(v.hands, undefined);
      for (let p = 1; p < 4; p++) {
        assert.equal(typeof v.players[p].res, 'number', 'opponent hand is a count');
        assert.equal(typeof v.players[p].dev, 'number'); assert.equal(v.players[p].vpCards, 0, 'hidden points hidden');
        if (E.sum(s.st.players[p].res) > 0) hiddenCards++;
      }
      assert.ok(Array.isArray(v.players[0].res), 'your own hand is shown');
      assert.equal(v.seed, undefined); assert.equal(v.dseed, undefined);
    });
    // the raw game did know those cards (so the test above is not empty)
    const rec = fx.store.get(B.replayKey('hard', d), null);
    let st = B.newGame(E, rec.deal, rec.level);
    for (const [p, a] of rec.actions) { const n = st.logN || 0; st = E.apply(st, p, a); st.log.forEach(e => { if (e.n > n && e.k === 'robber' && e.p !== 0 && e.from > 0 && e.r >= 0) rawSteals++; }); }
  }
  assert.ok(hiddenCards > 100 && hiddenSteals > 3 && rawSteals === hiddenSteals, `${hiddenCards} hidden hands, ${hiddenSteals}/${rawSteals} hidden steals`);
});

test('a quit game replays to where it stopped (no end reveal)', () => {
  const store = F.memStore(); B.startSeries(store, 'hard');
  const st = F.playOne(store, 1, { quitAt: 6 });
  const rec = store.get(B.replayKey('hard', 1), null);
  assert.equal(rec.result.quit, true);
  const steps = R.steps(E, rec, 0);
  assert.deepEqual(strip(steps[steps.length - 1].st), strip(st));
  assert.equal(R.view(CG, steps[steps.length - 1], 0).hands, undefined);
});

test('reading never writes: storage is byte-identical after every review', () => {
  const before = JSON.stringify(fx.store.m);
  const S = B.load(fx.store, 'hard');
  R.seriesReview(S.series[0], DATA, 'hard');
  for (let d = 1; d <= 10; d++) R.steps(E, fx.store.get(B.replayKey('hard', d), null), 0);
  assert.equal(JSON.stringify(fx.store.m), before);
});

test('vs each level: games, wins, expected if perfectly even (sum of 1/players), challenge split, mixed', () => {
  const rec = (r, l, n, more) => Object.assign({ i: Math.random().toString(36).slice(2), e: 1, r, l, n, m: 'computer' }, more || {});
  const log = [
    rec('w', 'hard', 4, { c: 1, m: 'benchmark', x: { bench: 1 } }), rec('l', 'hard', 4, { c: 1, m: 'benchmark' }), rec('a', 'hard', 4, { c: 1, m: 'benchmark' }), // challenge abort = loss
    rec('w', 'hard', 3), rec('l', 'hard', 4), rec('a', 'hard', 4),                       // a regular game left: not counted
    rec('w', 'easy', 3), rec('w', 'easy', 6),
    rec('l', 'expert', 4),
    rec('l', null, 4, { o: ['hard', 'easy', 'medium'] }), rec('w', null, 5, { o: ['person', 'hard', 'hard', 'hard'] }),
    rec('p', null, 4, { m: 'friends', o: ['person', 'person', 'person'] }),               // friends: nobody of mine to rate
    rec('l', null, 4, { m: 'online', o: ['person', 'person', 'person'] }),                // only people: not vs a computer
    rec('w', 'medium', null, { z: 1 }),                                                  // old list: no player count
  ];
  const all = R.vsLevels(log, 'all'), by = id => all.rows.find(r => r.id === id);
  assert.deepEqual(all.rows.map(r => r.id), ['easy', 'hard', 'expert', 'mixed']);
  const h = by('hard');
  assert.equal(h.games, 5); assert.equal(h.wins, 2); assert.ok(Math.abs(h.even - (4 * 0.25 + 1 / 3)) < 1e-9);
  assert.ok(Math.abs(h.diff - (2 - h.even)) < 1e-9); assert.ok(Math.abs(h.pct - 0.4) < 1e-9);
  assert.equal(by('easy').games, 2); assert.ok(Math.abs(by('easy').even - (1 / 3 + 1 / 6)) < 1e-9);
  assert.equal(by('mixed').games, 2); assert.equal(by('mixed').wins, 1);
  assert.equal(all.total.games, 10); assert.equal(all.skipped, 1, 'one old game without a player count');
  const ch = R.vsLevels(log, 'challenge'); assert.equal(ch.rows.length, 1); assert.equal(ch.rows[0].games, 3); assert.equal(ch.rows[0].wins, 1);
  const rg = R.vsLevels(log, 'regular'); assert.equal(rg.rows.find(r => r.id === 'hard').games, 2);
  assert.deepEqual(R.vsLevels([], 'all').rows, []);
});
