// Tim 2026-12-17: "if "odds" are turned on, show a good amount of odds on verticies on the board, no matter how
// many positions are left, so that the user always can choose where the next setlement should be. Something like
// the top 20%". Summarized odds (Red odds off) hid every corner under 7 dots, so late games showed almost none.
// Rule (js/board-art.js oddsCut + oddsShown): >= 7 dots, or in the top 20% of open corners, at least 5 (all when
// fewer are open), ties at the cutoff shown. Same function for Online and In-person play.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const { mulberry } = require('../tools/sim.js');
require('../js/board-art.js');
const ART = globalThis.CatanArt;

const shown = (vals, all) => { const cut = ART.oddsCut(vals); return vals.filter(v => ART.oddsShown(v, all, cut)).length; };

test('few open corners, all under 7: at least 5 show, or all of them when fewer than 5 are open', () => {
  assert.strictEqual(shown([3, 2, 5, 4, 1, 6, 2, 3]), 5);
  assert.strictEqual(shown([3, 2, 4]), 3);
  assert.strictEqual(shown([1]), 1);
  assert.strictEqual(shown([]), 0);
});

test('top 20% of many corners, ties at the cutoff shown, 7+ always shown, Red odds shows all', () => {
  const many = Array.from({ length: 40 }, (_, i) => i % 7); // 0..6, nothing at 7+
  assert.strictEqual(shown(many), many.filter(v => v >= 5).length, 'top 8 = all the 6s, then every tied 5');
  assert.strictEqual(shown([9, 8, 7, 7, 7, 7, 7, 1, 1, 1]), 7, '7+ always, even past the top 5');
  assert.strictEqual(shown([3, 2, 1], true), 3);
  assert.strictEqual(ART.oddsShown(6.6, false, ART.oddsCut([1, 2])), true, 'rounded the way the badge shows it');
});

test('real late games: open corners under 7 dots still get numbers (old rule showed fewer)', () => {
  let games = 0, helped = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let st = E.newGame(Array.from({ length: 4 }, () => ({ kind: 'cpu', level: 'hard' })), { board: 'random' }, seed);
    const rng = mulberry(seed * 5 + 1);
    for (let i = 0; i < 8000 && st.phase !== 'over'; i++) { const p = E.actors(st)[0]; st = E.apply(st, p, AI.choose(st, p, rng)); }
    const G = E.geo(st);
    const open = G.V.map((_, v) => v).filter(v => st.vOwner[v] < 0 && G.V[v].edges.every(e => G.E[e].v.every(u => st.vOwner[u] < 0)));
    const vals = open.map(v => G.V[v].hexes.reduce((a, h) => a + E.pips(st.hexNum[h]), 0));
    const old = vals.filter(v => Math.round(v) >= ART.ODDS_MIN).length, now = shown(vals);
    assert.ok(now >= Math.min(5, open.length), `seed ${seed}: ${now} of ${open.length} open corners shown`);
    games++; if (now > old) helped++;
  }
  assert.strictEqual(games, 6);
  assert.ok(helped >= 1, 'at least one finished game had too few 7+ corners left: ' + helped);
});
