// Offline score of an opening net (knob o<name>) before any arena run: the loss map stored, for setup towns of v4.0's games,
// how often each option won when played out to the end. This rebuilds those tables, asks the candidate for its town and
// compares the stored win rates. The candidate never saw the playouts, so no split is needed.
//   node tools/v4/opencheck.js <lossmap folder> <knobs, e.g. b180/oop1> [--seed 900]
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../../js/engine.js'), X = require('../../js/expert.js');
const { options } = require('./lossmap.js');
const dir = process.argv[2], knobs = process.argv[3], i0 = process.argv.indexOf('--seed'), seed = i0 < 0 ? 900 : +process.argv[i0 + 1];
const mulberry = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const games = fs.readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const rate = (d, j) => (d.w[j][0] + d.w[j][1]) / Math.max(1, d.c[j][0] + d.c[j][1]);
const rows = []; let lost = 0, outside = 0;
for (const g of games) {
  const want = g.decs.filter(d => d.kind === 'settle'); if (!want.length) continue;
  const rng = mulberry(seed * 104729 + g.g), mem = new Map(); let found = 0; // the same stream of numbers as lossmap.js mapGame
  let st = E.newGame([0, 1, 2, 3].map(i => ({ name: 'P' + i, kind: 'cpu', level: 'expert' })), {}, seed * 1000 + g.g), towns = 0;
  while (st.phase === 'setup') {
    const p = E.actors(st)[0], a = X.choose(st, p, rng, { memory: mem });
    if (a.t === 'settle') {
      const first = towns++ < 4, vw = X.seatView(st, p), key = JSON.stringify(options('settle', st, vw, p, a, null, rng).map(o => o.acts));
      const d = want.find(x => JSON.stringify(x.acts) === key);
      if (d) {
        found++;
        const b = X.choose(st, p, mulberry(1), { memory: new Map(), knobs }), j = d.acts.findIndex(x => x[0].v === b.v);
        if (j < 0) outside++; else rows.push({ first, d: rate(d, j) - rate(d, 0), changed: j > 0 });
      }
    }
    st = E.apply(st, p, a); for (let i = 0; i < 4; i++) X.observe(st, i, { memory: mem });
  }
  lost += want.length - found;
}
const say = (name, l) => { const n = l.length, m = l.reduce((a, x) => a + x.d, 0) / n, sd = Math.sqrt(l.reduce((a, x) => a + (x.d - m) ** 2, 0) / (n - 1)); console.log(`${name}: ${(100 * m).toFixed(1)} +-${(196 * sd / Math.sqrt(n)).toFixed(1)} win points against v4.0's town, n=${n}, other town in ${l.filter(x => x.changed).length}`); };
say('all towns', rows); say('first town', rows.filter(x => x.first)); say('second town', rows.filter(x => !x.first));
console.log(`picked a town the loss map has no playouts for: ${outside}; stored decisions not found again: ${lost}`);
