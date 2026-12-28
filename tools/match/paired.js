// Two runs of the same seed and size compared board by board: the measured seat's wins in A minus in B, in win points.
//   node tools/match/paired.js <match-report.json> <run A> <match-report.json> <run B>     or  ... <run A> 25   (against an exact 25% a board)
// One board = four games (one per seat turn), one observation. Games with an error on either side drop their board.
'use strict';
const fs = require('fs');
const load = (f, name) => { const x = JSON.parse(fs.readFileSync(f, 'utf8')).find(r => r.report.name === name); if (!x) throw new Error('no run ' + name); const l = []; for (const k in x.raw.who) [...x.raw.who[k]].forEach((c, i) => { l[+k + i] = c; }); return { seed: x.o.seed, l }; };
function paired(A, B) { // B: a run, or a share
  const flat = typeof B === 'number'; if (!flat && A.seed !== B.seed) throw new Error('not the same seed');
  const n = flat ? A.l.length : Math.min(A.l.length, B.l.length), d = []; let same = 0, dropped = 0;
  for (let g = 0; g < n; g += 4) {
    let s = 0, bad = false;
    for (let i = g; i < g + 4; i++) { const a = A.l[i], b = flat ? '-' : B.l[i]; if (a === undefined || a === 'x' || b === undefined || b === 'x') { bad = true; continue; } s += (a === '0' ? 1 : 0) - (flat ? B : b === '0' ? 1 : 0); if (a === b) same++; }
    if (bad) dropped++; else d.push(s / 4);
  }
  const m = d.reduce((x, y) => x + y, 0) / d.length, se = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / (d.length - 1) / d.length), r = x => +(100 * x).toFixed(2);
  return { games: n, dropped, same, diff: r(m), lo: r(m - 1.96 * se), hi: r(m + 1.96 * se) };
}
module.exports = { load, paired };
if (require.main === module) { const v = process.argv.slice(2), r = paired(load(v[0], v[1]), v.length === 3 ? +v[2] / 100 : load(v[2], v[3])); console.log(`${v[1]} minus ${v[3] || v[2]}: ${r.diff} (${r.lo} to ${r.hi}) win points, ${r.games} games, same winner in ${r.same}, boards dropped ${r.dropped}`); }
