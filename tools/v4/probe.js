// v4 phase 0 feasibility check (docs/expert-v4-plan.md): on real positions from four-Expert games, how noisy is a
// real-dice line, how far apart are the candidates, how many lines a second, and would the look-ahead pick better?
//   node tools/v4/probe.js [positions] [worlds] [procs] [seed] [expr switch]
// "Better" is judged on the other half of the worlds than the one that picked, so noise doesn't count as a gain.
'use strict';
const { fork } = require('child_process');
const E = require('../../js/engine.js'), X = require('../../js/expert.js');
const T = X._t;
const mul = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / Math.max(1, a.length - 1)); };

function collect(want, seed) { // positions spread over whole games: about 1 searched decision in 12
  const out = [], rng = mul(seed * 77 + 3);
  T.setProbe(x => { if (rng() < 1 / 12) out.push(JSON.parse(JSON.stringify({ vw: x.vw, me: x.me, B: x.B, w: x.w, top: x.top, pick: x.sc.reduce((b, y, i, a) => (y.v > a[b].v ? i : b), 0) }))); });
  for (let g = 0; out.length < want; g++) {
    let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g);
    const memory = new Map(), rs = [0, 1, 2, 3].map(i => mul(seed * 31 + g * 7 + i));
    while (st.phase !== 'over' && out.length < want) { const p = E.actors(st)[0]; st = E.apply(st, p, X.choose(st, p, rs[p], { memory })); for (let i = 0; i < 4; i++) X.observe(st, i, { memory }); }
  }
  T.setProbe(null);
  return out;
}
function one(pos, W, sw, i) {
  const { vw, me, B, w, top, pick } = pos, n = top.length, P = top.map(() => []), H = top.map(() => []);
  const K = T.knobs('b' + W * n + '/' + sw), t0 = performance.now();
  T.withStyle('neutral', () => T.searchRound(vw, me, mul(i * 97 + 11), K, B, top, w, 0, (k, c, x) => { P[c].push(x ? x.p : 0); H[c].push(x ? x.h : -400); }), K.exp);
  const ms = (performance.now() - t0) / (W * n);
  // the search's own score of candidate c over worlds [a, b)
  const Q = /pure/.test(sw) ? 1 : 0.5;
  const sc = (c, a, b) => Q * 40 * Math.log(Math.max(1e-6, mean(P[c].slice(a, b)))) + (1 - Q) * mean(H[c].slice(a, b));
  const arg = (a, b, f) => top.reduce((m, _, c) => (f(c, a, b) > f(m, a, b) ? c : m), 0);
  const half = W / 2, val = c => mean(P[c].slice(half)), pOnly = (c, a, b) => mean(P[c].slice(a, b));
  const best = arg(0, W, pOnly), all = top.map((_, c) => mean(P[c])), r = { ms, n, pick: top[pick].a.t, gap: null, sds: [], bsds: [], gains: {}, base: all[pick], changed: 0 };
  const sorted = all.slice().sort((a, b) => b - a); r.gap = sorted[0] - sorted[1];
  for (let c = 0; c < n; c++) if (c !== best) {
    const d = P[c].map((x, k) => P[best][k] - x); r.sds.push(sd(d));
    const bl = []; for (let b = 0; b + 36 <= W; b += 36) bl.push(mean(d.slice(b, b + 36))); if (bl.length > 3) r.bsds.push(sd(bl) * 6);
  }
  for (const N of [6, 12, 36, 72, half]) if (N <= half) { r.gains['blend' + N] = val(arg(0, N, sc)) - val(pick); r.gains['net' + N] = val(arg(0, N, pOnly)) - val(pick); }
  r.changed = arg(0, half, sc) !== pick ? 1 : 0;
  return r;
}
const a = process.argv.slice(2), child = a[0] === 'child'; if (child) a.shift();
const [N, W, PR, SEED] = [+a[0] || 24, +a[1] || 288, +a[2] || 3, +a[3] || 1], SW = a[4] || 'roll';
if (child) { const ps = collect(N, SEED); process.send(ps.map((p, i) => one(p, W, SW, SEED * 1000 + i))); }
else {
  let left = PR; const rs = [], t0 = Date.now();
  for (let i = 0; i < PR; i++) fork(__filename, ['child', Math.ceil(N / PR), W, 1, SEED * 10 + i, SW]).on('message', m => rs.push(...m)).on('exit', c => { if (c) console.log('child failed', c); if (!--left) done(); });
  const done = () => {
    const f = x => (100 * x).toFixed(2), flat = k => [].concat(...rs.map(r => r[k]));
    console.log(`${rs.length} positions x ${W} worlds, ${SW}, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${mean(rs.map(r => r.ms)).toFixed(2)} ms a line, ${mean(rs.map(r => r.n)).toFixed(1)} candidates`);
    const s = flat('sds').sort((x, y) => x - y), b = flat('bsds').sort((x, y) => x - y), g = rs.map(r => r.gap).sort((x, y) => x - y), q = (z, p) => z[Math.floor(p * (z.length - 1))];
    console.log(`paired spread per line (points of win chance): median ${f(q(s, .5))}, 90% ${f(q(s, .9))}; with spread-out dice: median ${f(q(b, .5))}`);
    console.log(`best minus second: median ${f(q(g, .5))}, 25% ${f(q(g, .25))}, 75% ${f(q(g, .75))}; v3.15's pick changed in ${f(mean(rs.map(r => r.changed)))}%`);
    for (const k of Object.keys(rs[0].gains)) { const v = rs.map(r => r.gains[k]); console.log(`  ${k.padEnd(9)} gain over v3.15's pick ${f(mean(v))} +- ${f(1.96 * sd(v) / Math.sqrt(v.length))} points a decision`); }
    const by = {}; for (const r of rs) (by[r.pick] || (by[r.pick] = [])).push(r.gains['net' + W / 2]);
    console.log('  by v3.15 pick:', Object.entries(by).map(([k, v]) => `${k} ${v.length}x ${f(mean(v))}`).join(', '));
  };
}
