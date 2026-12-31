// Ways of looking ahead side by side, from the stored games of the leak maps (docs/master-plan.md, A3 and A4). No new games.
//   node tools/own/screen.js DIR [DIR ...] [--sets tools/own/sets/plain.json]     (on GitHub: .github/workflows/aside.yml)
// Like settings() of leak.js (chosen on one half of the worlds, scored on the other by the win output at my 4th next turn, and by real
// wins), but every setting is tried on all the separate groups of worlds the half holds, not only on the first: less noise, same average.
// A set = { top, min, sure, worlds, rounds, c, halve } (js/own/own-deep.js), or with race: { from, step, z, sd } = the choosy rule:
// after `from` worlds, then every `step`, an answer more than z standard errors behind the leader is dropped; it stops when one is left or
// at `worlds`. sd = the spread between two answers in one world it expects beforehand (counts as 4 worlds). by: { kind: {...} } = other numbers for a kind.
'use strict';
const L = require('./leak.js'), D = require('../../js/own/own-deep.js'), BYS = [L.MAIN.by, -1];
function race(p, x, get) {
  const q = p.map(() => []), r = x.race; let alive = p.map((_, i) => i); const more = m => { for (let k = q[alive[0]].length; k < m; k++) for (const i of alive) q[i].push(get(i, k)); }, prior = i => x.c * Math.log(p[i]);
  for (let m = r.from; ; m = Math.min(x.worlds, m + r.step)) {
    more(m); const mean = i => q[i].reduce((a, b) => a + b, 0) / m + prior(i); alive.sort((i, j) => mean(j) - mean(i)); if (m >= x.worlds) break; const b = alive[0];
    alive = alive.filter(i => { if (i === b) return true; const d = mean(b) - mean(i), raw = d - prior(b) + prior(i); let s = 0; for (let k = 0; k < m; k++) s += (q[b][k] - q[i][k] - raw) ** 2; return d < r.z * Math.sqrt((s + 4 * r.sd * r.sd) / (m + 3) / m); });
    if (alive.length < 2) break;
  }
  return { best: alive[0] };
}
function one(d, set) { // -> [gain by the win output, by real wins, changed, questions, looked]
  const x = { ...D.PLAN, ...set, ...((set.by || {})[d.kind] || {}) }, none = [0, 0, 0, 0, 0], C = d.a.map((_, j) => j).filter(j => j < x.top && (j === 0 || d.p[j] >= x.min)); if (C.length < 2 || d.p[0] >= x.sure || !x.worlds) return none;
  const h = L.MARKS.indexOf(x.rounds), each = d.upTo[h] / d.n / d.a.length, p = C.map(j => d.p[j]), out = [0, 0, 0, 0, 1], G = Math.floor(d.n / 2 / x.worlds); if (!G || h < 0) throw new Error('too few worlds stored');
  for (const s of [0, 1]) { const A = L.half(d, s), O = L.half(d, 1 - s); for (let g = 0; g < G; g++) { const w = 1 / 2 / G, get = (i, k) => { out[3] += each * w; return d.val[C[i]][h][A[g * x.worlds + k]] / 200; }, b = C[(x.race ? race(p, x, get) : D.rank(p, x, get)).best]; if (b) { out[2] += w; BYS.forEach((y, k) => { out[k] += 100 * w * L.above(d, b, O, y); }); } } }
  return out;
}
function screen(games, sets) {
  const W = L.draws(games), solo = new Uint16Array(games.length).fill(1), all = Object.entries(sets).map(([name, set]) => {
    const K = L.gather(games, d => one(d, set)), kinds = Object.keys(K), F = Object.fromEntries(kinds.map(s => [s, L.freq(games, s)])), sum = (w, k) => kinds.reduce((a, s) => a + F[s] * L.estimate(K[s], w, k), 0);
    return { name, gain: sum(solo, 0), B: W.map(w => sum(w, 0)), V: W.map(w => sum(w, 1)), wins: sum(solo, 1), changed: sum(solo, 2), questions: sum(solo, 3), looks: sum(solo, 4), kinds: Object.fromEntries(kinds.map(s => [s, [F[s] * L.estimate(K[s], solo, 0), F[s] * L.estimate(K[s], solo, 3)]])) };
  });
  return all.map(a => { const [lo, hi] = L.lohi(a.B.slice()), [dlo, dhi] = L.lohi(a.B.map((y, i) => y - all[0].B[i])); const [wlo, whi] = L.lohi(a.V.map((y, i) => y - all[0].V[i])); return { ...a, B: 0, V: 0, wdiff: a.wins - all[0].wins, wlo, whi, lo, hi, diff: a.gain - all[0].gain, dlo, dhi }; });
}
module.exports = { race, one, screen };
if (require.main === module) {
  const v = process.argv.slice(2), at = v.indexOf('--sets'), file = at < 0 ? require('path').join(__dirname, 'sets/plain.json') : v.splice(at, 2)[1], sets = JSON.parse(require('fs').readFileSync(file, 'utf8')), f = x => x.toFixed(2);
  let games = []; for (const d of v) games = games.concat(L.read(L.under(d)).map(g => ({ ...g, g: d + g.g }))); const l = screen(games, sets), q0 = l[0].questions;
  console.log(`${games.length} self-play games, ${games.reduce((a, g) => a + g.decs.length, 0)} decisions\n\n| setting | gain (95%) | against the first (95%) | by real wins | looks a game | changed | questions a game |\n|---|---|---|---|---|---|---|`);
  for (const r of l) console.log(`| ${r.name} | ${f(r.gain)} (${f(r.lo)} to ${f(r.hi)}) | ${f(r.diff)} (${f(r.dlo)} to ${f(r.dhi)}) | ${f(r.wins)}, ${f(r.wdiff)} (${f(r.wlo)} to ${f(r.whi)}) | ${r.looks.toFixed(1)} | ${r.changed.toFixed(1)} | ${r.questions.toFixed(0)} (${(100 * r.questions / q0).toFixed(0)}%) |`);
  console.log('\nPer kind, first setting: gain, questions, gain per 1,000 questions'); for (const [k, [g, q]] of Object.entries(l[0].kinds).sort((a, b) => b[1][0] - a[1][0])) console.log(`${k}: ${f(g)}, ${q.toFixed(0)}, ${q ? f(1000 * g / q) : '-'}`);
}
