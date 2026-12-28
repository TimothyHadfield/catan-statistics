// Two arena runs of the same seed, games and rules, compared game by game: entry 0's wins in A minus in B, in win points.
//   node tools/v4/paired.js <folder or arena-report.json of A> <of B>
// The interval treats each board (one game per rotation of the table) as one observation, since its games share the board and dice.
'use strict';
const fs = require('fs'), path = require('path');
const read = p => JSON.parse(fs.readFileSync(fs.statSync(p).isDirectory() ? path.join(p, 'arena-report.json') : p, 'utf8'));
function wins(r) { const l = []; for (const k in r.raw.who) [...r.raw.who[k]].forEach((c, i) => { l[+k + i] = c === '0' ? 1 : 0; }); return l; }
function paired(A, B) {
  for (const k of ['seed', 'players', 'games']) if (A[k] !== B[k]) throw new Error('not the same ' + k);
  if (JSON.stringify(A.rules) !== JSON.stringify(B.rules)) throw new Error('not the same rules');
  const a = wins(A), b = wins(B), n = A.players, d = [];
  if (a.length !== A.games || b.length !== B.games || a.reduce((x, y) => x + y, 0) !== A.report.wins || b.reduce((x, y) => x + y, 0) !== B.report.wins) throw new Error('the game list does not add up to the report');
  for (let g = 0; g < a.length; g += n) { let s = 0; for (let i = 0; i < n; i++) s += a[g + i] - b[g + i]; d.push(s / n); }
  const m = d.reduce((x, y) => x + y, 0) / d.length, se = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / (d.length - 1) / d.length);
  return { diff: 100 * m, lo: 100 * (m - 1.96 * se), hi: 100 * (m + 1.96 * se), onlyA: a.filter((x, i) => x && !b[i]).length, onlyB: b.filter((x, i) => x && !a[i]).length, games: a.length };
}
module.exports = { paired };
if (require.main === module) { const r = paired(read(process.argv[2]), read(process.argv[3])); console.log(`A minus B: ${r.diff.toFixed(2)} (${r.lo.toFixed(2)} to ${r.hi.toFixed(2)}) win points, ${r.games} games, only A won ${r.onlyA}, only B won ${r.onlyB}`); }
