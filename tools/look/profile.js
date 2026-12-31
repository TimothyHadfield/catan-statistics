// Where the time of the look-ahead goes, in node on one core: looks of the reference player in one game of four v5.1.
//   node tools/look/profile.js [--looks 20] [--simd 0]
'use strict';
const K = require('./kit.js'), v = process.argv, opt = (k, d) => (v.includes('--' + k) ? +v[v.indexOf('--' + k) + 1] : d);
const net = K.Net.load(K.weights(), { simd: !!opt('simd', 1) }); let tn = 0, q = 0;
const timed = { run(x, g, n) { const t = performance.now(), r = net.run(x, g, n); tn += performance.now() - t; q++; return r; } };
const plain = K.P.make(K.P.brain(net), K.LIMITS), ai = K.D.make(timed, K.SETUP), ctx = [0, 1, 2, 3].map(() => ({ memory: new Map() }));
let st = K.newGame(opt('seed', 7001)), most = opt('looks', 20); const t0 = performance.now(); let spent = 0; const by = {};
for (let i = 0; st.phase !== 'over' && ai.stats.looked < most; i++) {
  const p = K.D.actor(st), now = i % 11 === 0; let a;
  if (now) { const t = performance.now(); a = ai.choose(st, p, K.mulberry(i), { memory: ctx[p].memory, look: l => { const b = by[l.kind] || (by[l.kind] = [0, 0]); b[0]++; b[1] += l.calls; } }); spent += performance.now() - t; } else a = plain.choose(st, p, null, ctx[p]);
  st = K.E.apply(st, p, a); for (let s = 0; s < 4; s++) ai.observe(st, s, ctx[s]);
}
console.log(JSON.stringify({ cfg: net.cfg, simd: net.simd, looks: ai.stats.looked, questions: q, msQuestion: +(spent / q).toFixed(3), msNet: +(tn / q).toFixed(3), rest: +((spent - tn) / q).toFixed(3), msLook: Math.round(spent / ai.stats.looked), total: Math.round(performance.now() - t0), by }));
