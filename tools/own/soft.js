// Soft targets from the look-ahead (docs/copy-lookahead-plan.md, section 1): what a network would be taught, and which T to use.
//   target(p, scores, T) -> the share each tried answer should get; they add up to 1 (the caller multiplies by what they had together)
//     p = the network's shares of the tried answers (its own pick first), scores[i] = answer i's score in each world it was played in
//   node --max-old-space-size=6000 tools/own/soft.js DIR [DIR ...]     the table over T from the leak map's .jsonl files, no new games
'use strict';
const D = require('../../js/own/own-deep.js'), L = require('./leak.js');
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;

// Share x e^(score / T). An answer dropped early (fewer worlds) is pulled towards the average by its fewer worlds, and never gets above the
// answer the look-ahead chose. T = the setting's c gives the look-ahead's own order, so its choice has the biggest share.
function target(p, scores, T) {
  const most = Math.max(...scores.map(l => l.length)), m = scores.map(mean), s = p.reduce((a, b) => a + b, 0), avg = m.reduce((a, x, i) => a + x * p[i] / s, 0);
  let key = p.map((x, i) => { const k = scores[i].length / most; return Math.log(x) + (k < 1 ? avg + (m[i] - avg) * k : m[i]) / T; });
  const top = Math.max(...key.filter((_, i) => scores[i].length === most)); key = key.map((x, i) => (scores[i].length < most ? Math.min(x, top) : x));
  const e = key.map(x => Math.exp(x - top)), sum = e.reduce((a, b) => a + b, 0); return e.map(x => x / sum);
}

// One decision of the leak map, with `worlds` worlds of one half to make the target and the other half to score it (my win output at my 4th next
// turn). took = win chance above the network's pick when the biggest share is played, drawn = when the answer is drawn from the target.
const PLAN = { top: 4, min: 0.02, sure: 0.9, rounds: 2, halve: true };
function decision(d, T, worlds) {
  const C = d.a.map((_, j) => j).filter(j => j < PLAN.top && (j === 0 || d.p[j] >= PLAN.min)); if (C.length < 2 || d.p[0] >= PLAN.sure) return [0, 0];
  const h = L.MARKS.indexOf(PLAN.rounds), out = [0, 0]; if (d.n / 2 < worlds) throw new Error('too few worlds: ' + d.n);
  for (const s of [0, 1]) {
    const p = C.map(j => d.p[j]), A = L.half(d, s), r = D.rank(p, { ...D.PLAN, ...PLAN, worlds, halve: worlds >= 32, c: T }, (i, k) => d.val[C[i]][h][A[k]] / 200), t = target(p, r.q, T), x = C.map(j => L.above(d, j, L.half(d, 1 - s), L.MAIN.by));
    out[0] += x[t.indexOf(Math.max(...t))] / 2; out[1] += t.reduce((a, y, i) => a + y * x[i], 0) / 2;
  }
  return out;
}
// win points a seat and game, all kinds added up as in leak.js; W = the same re-drawn games for every setting, so differences are paired
function table(games, Ts, sizes) {
  const W = L.draws(games), one = new Uint16Array(games.length).fill(1), rows = [];
  for (const n of sizes) for (const T of Ts) {
    const K = L.gather(games, d => decision(d, T, n).map(x => 100 * x)), kinds = Object.keys(K), f = Object.fromEntries(kinds.map(s => [s, L.freq(games, s)])), sum = (w, k) => kinds.reduce((a, s) => a + f[s] * L.estimate(K[s], w, k), 0);
    rows.push({ worlds: n, T, took: sum(one, 0), drawn: sum(one, 1), B: W.map(w => sum(w, 0)), D: W.map(w => sum(w, 1)) });
  }
  return rows;
}
// THE RULE, written down before the leak map was read: of the T's at 32 worlds, the largest whose "took" is at least 90% of the best one's.
// 16 worlds are good enough if at that T "took" is not lower than with 32 by more than 2 points (lower bound of the paired difference).
function choose(rows) {
  const l = rows.filter(r => r.worlds === 32), best = Math.max(...l.map(r => r.took)), T = Math.max(...l.filter(r => r.took >= 0.9 * best).map(r => r.T)), a = l.find(r => r.T === T), b = rows.find(r => r.worlds === 16 && r.T === T);
  const [lo, hi] = b ? L.lohi(b.B.map((x, i) => x - a.B[i])) : [NaN, NaN]; return { T, few: b ? { difference: b.took - a.took, lo, hi, enough: lo > -2 } : null };
}
module.exports = { target, decision, table, choose };
if (require.main === module) {
  const games = L.read(process.argv.slice(2).flatMap(L.under)), rows = table(games, [0.01, 0.02, 0.04], [32, 16]), f = x => x.toFixed(2), ci = B => { const [a, b] = L.lohi(B.slice()); return `${f(a)} to ${f(b)}`; };
  console.log(`${games.length} games, ${games.reduce((a, g) => a + g.decs.length, 0)} decisions; win points a seat and game above the network's own pick\n\n| worlds | T | biggest share played (95%) | drawn from the target (95%) |\n|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.worlds} | ${r.T} | ${f(r.took)} (${ci(r.B)}) | ${f(r.drawn)} (${ci(r.D)}) |`);
  console.log('\n' + JSON.stringify(choose(rows)));
}
