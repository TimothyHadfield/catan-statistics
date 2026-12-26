// Two rejudge.js runs on the same first towns, one per kind of opponent: is there a town that is better against BOTH?
// Picks on one half of the playouts (by the first run, the second, or their mean), scores on the other half, both ways round.
//   node tools/v4/rejudge-mix.js <parts against Expert> <parts against Hard>
'use strict';
const fs = require('fs'), path = require('path');
const read = d => new Map(fs.readdirSync(d).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))).map(x => [x.g + '/' + x.p, x]));
const A = read(process.argv[2]), B = read(process.argv[3]), keys = [...A.keys()].filter(k => B.has(k) && String(A.get(k).v) === String(B.get(k).v));
const r = (d, j, h) => d.w[j][h] / d.c[j][h], gain = (d, j, h) => 100 * (r(d, j, h) - r(d, 0, h));
const stat = l => { const m = l.reduce((a, b) => a + b, 0) / l.length, sd = Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / (l.length - 1)), e = 1.96 * sd / Math.sqrt(l.length); return `${m.toFixed(1)} (${(m - e).toFixed(1)} to ${(m + e).toFixed(1)})`; };
console.log(`${keys.length} towns judged in both\n\n| Town picked by | gain vs Expert | gain vs Hard | v4.0's own town kept |\n|---|---|---|---|`);
for (const [name, a, b] of [['games vs Expert', 1, 0], ['games vs Hard', 0, 1], ['both, equally', 0.5, 0.5]]) {
  const ga = [], gb = []; let own = 0;
  for (const k of keys) {
    const x = A.get(k), y = B.get(k); let sa = 0, sb = 0;
    for (const h of [0, 1]) {
      let best = 0, bv = 0; x.v.forEach((_, j) => { const v = a * gain(x, j, h) + b * gain(y, j, h); if (v > bv) { bv = v; best = j; } });
      sa += gain(x, best, 1 - h) / 2; sb += gain(y, best, 1 - h) / 2; own += best === 0 ? 0.5 : 0;
    }
    ga.push(sa); gb.push(sb);
  }
  console.log(`| ${name} | ${stat(ga)} | ${stat(gb)} | ${(100 * own / keys.length).toFixed(0)}% |`);
}
const xs = [], ys = []; for (const k of keys) A.get(k).v.forEach((_, j) => { if (j) { xs.push((gain(A.get(k), j, 0) + gain(A.get(k), j, 1)) / 2); ys.push((gain(B.get(k), j, 0) + gain(B.get(k), j, 1)) / 2); } });
const mean = l => l.reduce((a, b) => a + b, 0) / l.length, mx = mean(xs), my = mean(ys), cov = (p, q, mp, mq) => mean(p.map((v, i) => (v - mp) * (q[i] - mq)));
console.log(`\ncorrelation of a town's gain vs Expert and vs Hard: ${(cov(xs, ys, mx, my) / Math.sqrt(cov(xs, xs, mx, mx) * cov(ys, ys, my, my))).toFixed(2)} (${xs.length} towns, noise included)`);
