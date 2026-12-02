// Arena helper: what does each computer actually do? Counts moves by kind per game for the candidate
// and for the average baseline seat.  node tests/arena-stats.js [games] [players] [--cand f:l] [--base f:l]
'use strict';
const A = require('./arena.js');
const E = require('../js/engine.js');
const o = A.parse(process.argv.slice(2));
const C = A.spec(o.cand), B = A.spec(o.base);
const tally = { cand: {}, base: {} };
let wins = 0, setupPips = { cand: 0, base: 0 };
for (let g = 0; g < o.games; g++) {
  const n = o.n, seat = g % n, seed = (o.seed * 100003 + Math.floor(g / n)) >>> 0 || 1;
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === seat ? C.level : B.level })), Object.assign({}, o.rules), seed);
  const rngs = Array.from({ length: n }, (_, i) => A.mulberry(seed * 31 + i * 7919 + 5));
  let guard = 0;
  while (st.phase !== 'over' && ++guard < 60000) {
    const p = E.actors(st)[0], who = p === seat ? 'cand' : 'base';
    const a = (p === seat ? C : B).ai.choose(st, p, rngs[p]);
    const k = a.t + (a.t === 'play' ? a.card : '') + (a.t === 'answer' ? (a.yes ? 'Y' : 'N') : '');
    tally[who][k] = (tally[who][k] || 0) + (who === 'base' ? 1 / (n - 1) : 1);
    if (st.phase === 'setup' && a.t === 'settle') setupPips[who] += E.geo(st).V[a.v].hexes.reduce((s, h) => s + E.pips(st.hexNum[h]), 0) / (who === 'base' ? n - 1 : 1);
    st = E.apply(st, p, a);
  }
  if (st.winner === seat) wins++;
}
const per = t => Object.fromEntries(Object.entries(t).sort().map(([k, v]) => [k, +(v / o.games).toFixed(2)]));
console.log('win', (wins / o.games * 100).toFixed(1) + '%', 'setup pips/game cand', (setupPips.cand / o.games).toFixed(1), 'base', (setupPips.base / o.games).toFixed(1));
console.log('cand', JSON.stringify(per(tally.cand)));
console.log('base', JSON.stringify(per(tally.base)));
