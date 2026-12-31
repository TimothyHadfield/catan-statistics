// Two arena runs on the same boards (same seed, players and games): entry 0 of the first minus entry 0 of the second, in win points.
// 95% by board: the games of one board (one per seat) count as one draw.   node tests/arena-pair.js A.json B.json   (merged reports)
'use strict';
const fs = require('fs');
function wins(m) { // 1 = entry 0 won, by game number
  const w = []; for (const [from, s] of Object.entries(m.raw.who)) [...s].forEach((c, i) => { if (w[+from + i] !== undefined) throw new Error('game twice'); w[+from + i] = c === '0' ? 1 : 0; });
  if (w.length !== m.games || w.includes(undefined)) throw new Error('games missing'); if (w.reduce((a, b) => a + b, 0) !== m.raw.wins) throw new Error('wins do not add up'); return w;
}
function pair(A, B) {
  for (const k of ['seed', 'players', 'games']) if (A[k] !== B[k]) throw new Error('not the same ' + k);
  if (JSON.stringify([A.rules, A.table.slice(1)]) !== JSON.stringify([B.rules, B.table.slice(1)])) throw new Error('not the same opponents or rules');
  const n = A.players, a = wins(A), b = wins(B), d = []; for (let g = 0; g < a.length; g += n) { let s = 0; for (let j = g; j < g + n; j++) s += a[j] - b[j]; d.push(100 * s / n); }
  const m = d.reduce((x, y) => x + y, 0) / d.length, se = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / (d.length - 1) / d.length);
  return { games: a.length, boards: d.length, a: 100 * A.raw.wins / a.length, b: 100 * B.raw.wins / b.length, difference: m, low: m - 1.96 * se, high: m + 1.96 * se };
}
module.exports = { pair };
if (require.main === module) console.log(JSON.stringify(pair(...process.argv.slice(2, 4).map(f => JSON.parse(fs.readFileSync(f, 'utf8')))), (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
