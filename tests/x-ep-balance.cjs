// How fair the seats of Explorers are: equal computers (Hard in every seat), who starts moves round.
//   node tests/x-ep-balance.cjs <s1..s5> <players> <games> [firstSeed] [0,2,2 = extra gold in turn order to try (s1: all the gold)]
// Prints wins by place in the turn order (0 = the starter), what a fair share is, and chi-square over the places.
'use strict';
const E = require('../js/engine.js'), CG = require('../js/adapter.js'), ep = require('../js/x/ep.js'); require('../js/x/ep-ai.js');
const [sc, n_, games_, from_, gold] = process.argv.slice(2), n = +n_, games = +games_, from = +from_ || 1;
if (gold) (sc === 's1' ? ep.START_GOLD : ep.LATE_GOLD[sc] = ep.LATE_GOLD[sc] || {})[n] = gold.split(',').map(Number);
const rnd = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const wins = Array(n).fill(0), pts = Array(n).fill(0), turns = []; let none = 0;
for (let i = 0; i < games; i++) {
  const seed = from + i, first = i % n, r = rnd(seed * 7919);
  let st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), { x: { ep: { scenario: sc } }, first }, seed);
  while (st.phase !== 'over') { const p = E.actors(st)[0]; st = E.apply(st, p, CG.game.bot({ state: st }, p, r)); }
  turns.push(st.turns); for (let k = 0; k < n; k++) pts[k] += E.vp(st, (first + k) % n) / games;
  if (st.winner >= 0 && st.winner < n) wins[(st.winner - first + n) % n]++; else none++;
}
turns.sort((a, b) => a - b); const fair = (games - none) / n;
console.log(sc, n + ' players', games + ' games', gold || '', 'wins', JSON.stringify(wins), '%', JSON.stringify(wins.map(w => Math.round(w / games * 100))), 'fair', Math.round(100 / n), 'chi2', wins.reduce((a, w) => a + (w - fair) ** 2 / fair, 0).toFixed(1), 'df', n - 1, 'points', JSON.stringify(pts.map(x => +x.toFixed(1))), 'median turns', turns[games >> 1], 'no winner', none);
