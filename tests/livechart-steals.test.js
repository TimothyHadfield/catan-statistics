// Tim 2026-12-17: "show one of the graphs in the top left cornor in small and have it constantly be live while
// you play" and "when people steal from you it's hard to tell which card got stollen. could you like a -1 or
// something on or by that resource". Whole seeded computer games, checked move by move through the same views
// the screen uses (adapter merge of the public view + one seat's private view).
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const CG = require('../js/adapter.js');
const { mulberry } = require('../tools/sim.js');

global.window = { CatanEngine: E };
require('../js/stats.js');
const ST = global.window.CatanStats;
const { handMarks } = require('../js/steals.js');

const pm = (st, s) => (st.stats && st.stats[s] ? st.stats[s].monoLost : 0);
const seatView = (st, s) => CG.merge(CG.game.publicView(st), CG.game.privateView(st, s), s);
const newGame = (seed, n = 4) => E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: ['hard', 'medium', 'easy'][i % 3] })), { board: 'random' }, seed);

// plays whole games; calls f(before, after, newEntries) on every move
function each(seeds, f, n = 4) {
  for (const seed of seeds) {
    let st = newGame(seed, n); const rng = mulberry(seed * 13 + 5);
    for (let i = 0; i < 8000 && st.phase !== 'over'; i++) {
      const p = E.actors(st)[0], before = st;
      st = E.apply(JSON.parse(JSON.stringify(st)), p, AI.choose(st, p, rng));
      f(before, st, st.log.filter(e => e.n > (before.logN || 0)));
    }
  }
}

test('steal mark: the victim sees -1 on the real card, the thief +1, every other seat nothing', () => {
  let steals = 0;
  each([1, 2, 3, 4, 5, 6], (before, st, fresh) => {
    for (const e of fresh) {
      if (e.k !== 'robber' || e.from < 0) continue;
      steals++;
      for (let s = 0; s < st.players.length; s++) {
        const g = seatView(st, s), mine = g.log.filter(x => x.n > (before.logN || 0));
        const m = handMarks(g, s, mine, pm(before, s));
        if (s === e.from) assert.deepStrictEqual(m, [{ r: e.r, d: -1 }], `victim seat ${s}`);
        else if (s === e.p) assert.deepStrictEqual(m, [{ r: e.r, d: 1 }], `thief seat ${s}`);
        else {
          assert.deepStrictEqual(m, [], `other seat ${s} gets no mark`);
          assert.strictEqual(g.log.find(x => x.n === e.n).r, -2, `other seat ${s} never sees the card`);
        }
      }
    }
  });
  assert.ok(steals >= 10, 'enough steals seen: ' + steals);
});

test('monopoly mark: each victim sees -N of that kind (N = what they held), the player +total', () => {
  let monos = 0;
  each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], (before, st, fresh) => {
    for (const e of fresh) {
      if (e.k !== 'play' || e.card !== 'M') continue;
      monos++;
      for (let s = 0; s < st.players.length; s++) {
        const g = seatView(st, s), m = handMarks(g, s, g.log.filter(x => x.n > (before.logN || 0)), pm(before, s));
        const had = before.players[s].res[e.r];
        if (s === e.p) assert.deepStrictEqual(m, e.c ? [{ r: e.r, d: e.c }] : []);
        else assert.deepStrictEqual(m, had ? [{ r: e.r, d: -had }] : [], `seat ${s} held ${had}`);
      }
    }
  });
  assert.ok(monos >= 2, 'enough monopolies seen: ' + monos);
});

test('live chart: the "now" point equals the engine\'s own row at each turn end, from the public view', () => {
  let ends = 0;
  each([3, 8], (before, st, fresh) => {
    if (!fresh.some(e => e.k === 'end') || !st.hist || st.hist.length < 2) return;
    ends++;
    const v = CG.game.publicView(st), last = st.hist[st.hist.length - 1];
    assert.deepStrictEqual(ST.nowRow(v).slice(2), last.slice(2));
  });
  assert.ok(ends > 50, 'turn ends checked: ' + ends);
});

test('live chart: mid-game it shows public points only, never hidden point cards', () => {
  let checked = 0;
  each([2, 5, 9], (before, st) => {
    if (st.phase === 'over' || !st.hist || !st.players.some(P => P.vpCards > 0)) return;
    for (let s = 0; s < st.players.length; s++) {
      const g = seatView(st, s), rows = ST.liveRows(g), i = rows.length - 1, gg = Object.assign({}, g, { hist: rows });
      st.players.forEach((P, p) => assert.strictEqual(ST.val(gg, i, p, 'vp'), E.publicVP(st, p)));
      const html = ST.miniHTML(g, s, p => '#' + p, 'vp');
      assert.match(html, /<polyline/); assert.match(html, /Points/);
      checked++;
    }
  });
  assert.ok(checked > 20, 'views checked: ' + checked);
});

test('live chart: a play mid-turn moves the last point (it is live, not per turn only)', () => {
  let moved = 0;
  each([4], (before, st, fresh) => {
    if (st.phase === 'over' || !fresh.some(e => e.k === 'settle' || e.k === 'city') || !st.hist || !st.hist.length) return;
    const v = CG.game.publicView(st), rows = ST.liveRows(v);
    assert.strictEqual(rows.length, st.hist.length + 1, 'a "now" point after the last finished turn');
    moved++;
  });
  assert.ok(moved > 3, 'builds checked: ' + moved);
});
