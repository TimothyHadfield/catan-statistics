// How long does one Hard decision take? Replays Hard decisions from whole games, times each one 3 times
// and keeps the fastest (the laptop is busy, so the fastest is the real CPU cost).
//   node tests/ai-speed.js [games] [players]
'use strict';
const E = require('../js/engine.js'), AI = require('../js/ai.js'), { mulberry } = require('./arena.js');
const games = +process.argv[2] || 6, n = +process.argv[3] || 4;
const times = [], byPhase = {};
for (let g = 0; g < games; g++) {
  let st = E.newGame(Array.from({ length: n }, () => ({ kind: 'cpu', level: 'hard' })), {}, 500 + g);
  const r = mulberry(g + 1);
  while (st.phase !== 'over') {
    const p = E.actors(st)[0];
    let best = 1e9, a;
    for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); a = AI.choose(st, p, mulberry(7)); best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6); }
    times.push(best); byPhase[st.phase] = Math.max(byPhase[st.phase] || 0, best);
    st = E.apply(st, p, AI.choose(st, p, r));
  }
}
times.sort((a, b) => a - b);
const q = f => times[Math.min(times.length - 1, Math.floor(times.length * f))].toFixed(2);
console.log(JSON.stringify({ decisions: times.length, avgMs: +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2), p50: q(0.5), p99: q(0.99), maxMs: times[times.length - 1].toFixed(1), slowestByPhase: Object.fromEntries(Object.entries(byPhase).map(([k, v]) => [k, +v.toFixed(1)])) }));
