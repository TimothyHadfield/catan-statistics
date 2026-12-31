// How to share out the questions over the kinds of decision (docs/master-plan.md, A3 and A4), from the stored leak maps. No new games.
//   node tools/own/share.js DIR [DIR ...] [--cache FILE]
// Every kind may get its own number of worlds, moves tried, rounds and surest look; for a price a question the best option of every kind is
// taken, and the price is set so that the whole costs so many questions a game. Honest score: chosen on four fifths of the games, scored on
// the fifth left out, five times. The plan printed at the end is the one chosen on all games: its own score is flattering, use the honest one.
'use strict';
const fs = require('fs'), L = require('./leak.js'), S = require('./screen.js'), TODAY = { top: 4, min: 0.02, sure: 0.9, worlds: 16, rounds: 2, c: 0.01, halve: true }, FOLDS = 5;
const options = [{ ...TODAY, worlds: 0 }]; for (const worlds of [4, 8, 16, 32]) for (const [top, min] of [[4, 0.02], [10, 0.01]]) for (const rounds of [1, 2]) for (const sure of [0.9, 0.95]) options.push({ ...TODAY, worlds, top, min, rounds, sure });
const word = o => (o.worlds ? `${o.worlds}w ${o.top}m ${o.rounds}r ${o.sure}` : 'none');
function measure(games) { return options.map(o => Object.fromEntries(Object.entries(L.gather(games, d => S.one(d, o))).map(([s, m]) => [s, [...m].map(([i, r]) => [i, r.n, r.x[0], r.x[1], r.x[3]])]))); } // option -> kind -> [game, how often, gain, by wins, questions]
const est = (l, w, k) => { let a = 0, b = 0; for (const r of l) { a += w[r[0]] * r[1] * r[k]; b += w[r[0]] * r[1]; } return b ? a / b : 0; };
function choose(M, F, w, budget) { // F = how often a kind comes up; w = the games that count
  const kinds = Object.keys(F), T = kinds.map(s => M.map(m => [F[s] * est(m[s] || [], w, 2), F[s] * est(m[s] || [], w, 4)])), at = price => T.map(t => t.reduce((b, x, i) => (x[0] - price * x[1] > t[b][0] - price * t[b][1] + 1e-12 ? i : b), 0)), cost = c => c.reduce((a, i, k) => a + T[k][i][1], 0);
  let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (cost(at(m)) > budget) lo = m; else hi = m; } return Object.fromEntries(at(hi).map((i, k) => [kinds[k], i]));
}
const score = (M, F, c, w, k) => Object.keys(F).reduce((a, s) => a + F[s] * est(M[c[s]][s] || [], w, k), 0);
module.exports = { options, choose, score, est };
if (require.main === module) {
  const v = process.argv.slice(2), at = v.indexOf('--cache'), cache = at < 0 ? null : v.splice(at, 2)[1]; let X;
  if (cache && fs.existsSync(cache)) X = JSON.parse(fs.readFileSync(cache, 'utf8')); else { let games = []; for (const d of v) games = games.concat(L.read(L.under(d))); X = { n: games.length, F: Object.fromEntries([...new Set(games.flatMap(g => g.decs.map(d => d.s)))].filter(s => s !== 'sure').map(s => [s, L.freq(games, s)])), M: measure(games) }; if (cache) fs.writeFileSync(cache, JSON.stringify(X)); }
  const { n, F, M } = X, ones = Array(n).fill(1), today = Object.fromEntries(Object.keys(F).map(s => [s, options.findIndex(o => word(o) === '16w 4m 2r 0.9')])), Q = score(M, F, today, ones, 4), f = x => x.toFixed(2), draws = L.draws(Array(n).fill(0));
  const flat = w => Object.fromEntries(Object.keys(F).map(s => [s, options.findIndex(o => word(o) === `${w}w 4m 2r 0.9`)])); console.log(`${n} games; today ${f(score(M, F, today, ones, 2))} points, ${Q.toFixed(0)} questions a game\n\n| questions | shared out: honest points | same number of worlds everywhere | difference to today (95%) | by real wins, difference to today | questions really used |\n|---|---|---|---|---|---|`);
  for (const share of [0.17, 0.25, 0.34, 0.5, 0.75, 1, 1.25, 1.5, 2]) {
    const picks = Array.from({ length: FOLDS }, (_, k) => choose(M, F, ones.map((_, i) => (i % FOLDS === k ? 0 : 1)), share * Q)), part = Array.from({ length: FOLDS }, (_, k) => ones.map((_, i) => (i % FOLDS === k ? 1 : 0)));
    const honest = (w, k) => picks.reduce((a, c, j) => a + score(M, F, c, w.map((x, i) => x * part[j][i]), k), 0) / FOLDS, same = (w, k) => part.reduce((a, p) => a + score(M, F, today, w.map((x, i) => x * p[i]), k), 0) / FOLDS;
    const arr = draws.slice(0, 300).map(w => Array.from(w)), [lo, hi] = L.lohi(arr.map(w => honest(w, 2) - same(w, 2))), w0 = { 0.25: 4, 0.5: 8, 1: 16, 2: 32 }[share];
    console.log(`| ${(100 * share).toFixed(0)}% | ${f(honest(ones, 2))} | ${w0 ? f(score(M, F, flat(w0), ones, 2)) : ''} | ${f(honest(ones, 2) - same(ones, 2))} (${f(lo)} to ${f(hi)}) | ${f(honest(ones, 3) - same(ones, 3))} | ${(100 * honest(ones, 4) / Q).toFixed(0)}% |`);
  }
  for (const share of [0.34, 0.5, 1, 1.25]) { const c = choose(M, F, ones, share * Q); console.log(`\n${100 * share}%, chosen on all games: ` + Object.entries(c).map(([s, i]) => `${s}: ${word(options[i])} (${f(F[s] * est(M[i][s], ones, 2))} for ${(F[s] * est(M[i][s], ones, 4)).toFixed(0)})`).join('; ')); }
}
