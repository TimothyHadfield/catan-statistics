// Soft targets from the look-ahead (docs/copy-lookahead-plan.md, section 1): what a network would be taught, and which T to use.
//   target(p, scores, T) -> the share each tried answer should get; they add up to 1 (the caller multiplies by what they had together)
//     p = the network's shares of the tried answers (its own pick first), scores[i] = answer i's score in each world it was played in
//   node --max-old-space-size=6000 tools/own/soft.js DIR [DIR ...]     the table over T from the leak map's .jsonl files, no new games
'use strict';
const fs = require('fs'), D = require('../../js/own/own-deep.js'), L = require('./leak.js');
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
// What a perfect student would keep of the points when the same questions also come with the network's old answer in the training mix (the
// auditor's flaw no. 1, 12-30). mix = { look: share of the draws with look-ahead labels, spread over the kinds by kinds: { kind: share },
// old: share of the draws that teach the old move on questions as they come up in games }. On a question where the look-ahead would look the
// student meets both, and learns their average by how often each comes; it then plays the biggest share.
const wouldLook = d => d.a.filter((_, j) => j < PLAN.top && (j === 0 || d.p[j] >= PLAN.min)).length > 1 && d.p[0] < PLAN.sure;
function kept(games, mix, T, worlds) {
  const one = new Uint16Array(games.length).fill(1), seats = 4 * games.length, all = games.reduce((a, g) => a + Object.values(g.count).reduce((x, y) => x + y, 0), 0) / seats, F = {}, total = Object.values(mix.kinds).reduce((a, b) => a + b, 0);
  const part = {}, base = {}; for (const g of games) for (const s in g.count) { const l = g.decs.filter(d => d.s === s); for (const d of l) { const w = g.count[s] / l.length; base[s] = (base[s] || 0) + w; if (wouldLook(d)) { part[s] = part[s] || {}; part[s][d.kind] = (part[s][d.kind] || 0) + w; } } }
  for (const s in part) for (const k in part[s]) F[k] = (F[k] || 0) + L.freq(games, s) * part[s][k] / base[s]; // questions where it would look, a seat and game
  const weight = k => { const look = mix.look * (mix.kinds[k] || 0) / total / F[k], old = mix.old / all; return look + old > 0 ? look / (look + old) : 0; };
  const K = L.gather(games, d => {
    if (!wouldLook(d)) return [0, 0]; const h = L.MARKS.indexOf(PLAN.rounds), C = d.a.map((_, j) => j).filter(j => j < PLAN.top && (j === 0 || d.p[j] >= PLAN.min)), p = C.map(j => d.p[j]), sum = p.reduce((a, b) => a + b, 0), r = weight(d.kind); let out = 0, full = 0;
    for (const s of [0, 1]) { const A = L.half(d, s), q = D.rank(p, { ...D.PLAN, ...PLAN, worlds, c: T }, (i, k) => d.val[C[i]][h][A[k]] / 200).q, t = target(p, q, T), x = C.map(j => 100 * L.above(d, j, L.half(d, 1 - s), L.MAIN.by)), mixed = t.map((y, i) => r * y + (1 - r) * p[i] / sum), top = l => l.indexOf(Math.max(...l)); out += x[top(mixed)] / 2; full += x[top(t)] / 2; }
    return [out, full];
  }), kinds = Object.keys(K), f = Object.fromEntries(kinds.map(s => [s, L.freq(games, s)])), sum = (w, k) => kinds.reduce((a, s) => a + f[s] * L.estimate(K[s], w, k), 0), [lo, hi] = L.lohi(L.draws(games).map(w => sum(w, 0)));
  return { kept: sum(one, 0), lo, hi, labelsOnly: sum(one, 1), weights: Object.fromEntries(Object.keys(F).map(k => [k, +weight(k).toFixed(2)])), possible: Object.fromEntries(Object.entries(F).map(([k, x]) => [k, +x.toFixed(2)])) };
}
module.exports = { target, decision, table, choose, kept, wouldLook };
if (require.main === module && process.argv[2] === '--mix') { //   --mix MIX.json DIR ...
  const games = L.read(process.argv.slice(4).flatMap(L.under)); console.log(JSON.stringify(kept(games, JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), 0.01, 32), null, 1));
} else if (require.main === module) {
  const games = L.read(process.argv.slice(2).flatMap(L.under)), rows = table(games, [0.01, 0.02, 0.04], [32, 16]), f = x => x.toFixed(2), ci = B => { const [a, b] = L.lohi(B.slice()); return `${f(a)} to ${f(b)}`; };
  console.log(`${games.length} games, ${games.reduce((a, g) => a + g.decs.length, 0)} decisions; win points a seat and game above the network's own pick\n\n| worlds | T | biggest share played (95%) | drawn from the target (95%) |\n|---|---|---|---|`);
  for (const r of rows) console.log(`| ${r.worlds} | ${r.T} | ${f(r.took)} (${ci(r.B)}) | ${f(r.drawn)} (${ci(r.D)}) |`);
  console.log('\n' + JSON.stringify(choose(rows)));
}
