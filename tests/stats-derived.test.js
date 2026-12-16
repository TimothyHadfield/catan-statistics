// Derived stats in the game stats sheet (js/stats.js), Tim 2026-12-16:
// "robber that is cards blocked+cards stollen+cards discarded", "total wich is collected -robber".
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const CG = require('../js/adapter.js');
const { mulberry } = require('../tools/sim.js');

global.window = { CatanEngine: E };
require('../js/stats.js');
const S = global.window.CatanStats;

function played(seed) {
  let st = E.newGame(Array.from({ length: 4 }, () => ({ kind: 'cpu', level: 'hard' })), { board: 'random', first: seed % 4 }, seed);
  const rng = mulberry(seed * 7 + 3);
  for (let i = 0; i < 6000 && st.phase !== 'over'; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, rng)); }
  return CG.game.publicView(st);
}
const sum = a => a.reduce((x, y) => x + y, 0);

test('Robber and Total are chart measures, right after Discarded on 7s', () => {
  const k = S.MEASURES.map(m => m[0]);
  assert.deepStrictEqual(k.slice(k.indexOf('disc'), k.indexOf('disc') + 3), ['disc', 'robber', 'total']);
});

test('chart: Robber = blocked + stolen + discarded, Total = collected - Robber, every turn', () => {
  for (const seed of [3, 11]) {
    const g = played(seed);
    let sawRobber = false;
    for (let i = 0; i < g.hist.length; i++) for (let p = 0; p < 4; p++) {
      const r = S.val(g, i, p, 'blk') + S.val(g, i, p, 'stolen') + S.val(g, i, p, 'disc');
      assert.strictEqual(S.val(g, i, p, 'robber'), r);
      assert.strictEqual(S.val(g, i, p, 'total'), S.val(g, i, p, 'got') - r);
      if (r > 0) sawRobber = true;
    }
    assert.ok(sawRobber, 'the robber cost someone cards (test is not vacuous)');
  }
});

test('table: Robber and Total rows match the counts', () => {
  const g = played(5);
  const html = S.sheetHTML(g, 0, () => '#888', r => 'R' + r);
  const row = name => { const m = html.match(new RegExp(`<td>${name}</td>((?:<td[^>]*>-?\\d+</td>)+)`)); assert.ok(m, name + ' row'); return [...m[1].matchAll(/>(-?\d+)</g)].map(x => +x[1]); };
  const order = [0, 1, 2, 3];
  const robber = order.map(i => sum(g.stats[i].blk) + g.stats[i].robbed + g.stats[i].monoLost + g.stats[i].disc);
  assert.deepStrictEqual(row('Robber'), robber);
  assert.deepStrictEqual(row('Total'), order.map((i, j) => sum(g.stats[i].got) - robber[j]));
  // same numbers as the chart's last turn
  const last = g.hist.length - 1;
  assert.deepStrictEqual(order.map(p => S.val(g, last, p, 'robber')), robber);
});
