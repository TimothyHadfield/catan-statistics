// Net A against plain v5.1 on the same boards, over several runs and seeds (docs/own-deep-plan.md, step 1 after the audit).
//   node tools/own/ship.js --same OLD NEW        are the games of NEW identical to those of OLD? (every recorded number)
//   node tools/own/ship.js --minus A PLAIN --against gs|v42|hard --games N DIR [DIR ...]     A minus PLAIN over all seeds; stops unless exactly N games of both are there
//   node tools/own/ship.js --faces gs A PLAIN --games N DIR [DIR ...]      one gs against three A, and against three PLAIN, on the same boards
// DIR = folders with games-*.json (copy.yml) or part-*.json (deep.yml); PLAIN "old" is also deep.yml's own@plain.
'use strict';
const fs = require('fs'), path = require('path'), G = require('./games.js');
const under = d => fs.readdirSync(d).flatMap(f => { const q = path.join(d, f); return fs.statSync(q).isDirectory() ? under(q) : /^(games|part)-.*\.json$/.test(f) ? [q] : []; });
const who = (x, k) => (x.names ? x.names[k] : /^own@plain:/.test([x.a, x.b][k]) ? 'old' : [x.a, x.b][k].replace(/:.*/, ''));
const read = d => under(d).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))).filter(x => x.rows && x.rows.length);
const rowsOf = (l, a, b) => { const m = new Map(); for (const x of l) if (who(x, 0) === a && who(x, 1) === b) for (const r of x.rows) { const k = x.seed * 1000000 + r[0]; if (m.has(k)) throw new Error('a game twice: ' + k); m.set(k, [k, ...r.slice(1, 9)]); } return m; };

function same(old, now) {
  const A = old.flatMap(read), B = read(now), out = {}; for (const b of new Set(B.map(x => who(x, 1)))) { const x = rowsOf(A, 'old', b), y = rowsOf(B, 'old', b); let n = 0, bad = 0; for (const [k, r] of y) { if (!x.has(k)) throw new Error('not among the old games: ' + k); n++; if (JSON.stringify(x.get(k)) !== JSON.stringify(r)) bad++; } out[b] = { games: n, different: bad }; } return out;
}
// seeds are kept apart by the game's number: seed x 1,000,000 + game; 4 divides both, so four games stay one board
function minus(dirs, a, p, b, n) {
  const l = dirs.flatMap(read), [x, y, d] = beside(rowsOf(l, a, b), rowsOf(l, p, b), n); return `one ${a} against three ${b}: ${x}; ${p}: ${y}; difference ${d}, ${n} games each`;
}
// one player w (gs) against three A and against three PLAIN, same boards and seats
function faces(dirs, w, a, p, n) {
  const l = dirs.flatMap(read), [x, y, d] = beside(rowsOf(l, w, a), rowsOf(l, w, p), n); return `one ${w} against three ${a}: ${x}; against three ${p}: ${y}; difference ${d}, ${n} games each`;
}
function beside(A, P, n) {
  if (A.size !== n || P.size !== n || [...A.keys()].some(k => !P.has(k))) throw new Error(`not complete: ${A.size} and ${P.size} of ${n}`);
  const X = [...A.values()], Y = [...P.values()], one = s => { const r = G.sum(s); return `${r.winRate}% (${(r.winRate - r.marginByBoard).toFixed(2)} to ${(r.winRate + r.marginByBoard).toFixed(2)})`; }, r = G.paired(X, Y); return [one(X), one(Y), `${r.difference} (${r.low} to ${r.high})`];
}
module.exports = { same, minus, faces, rowsOf };
if (require.main === module) { const v = process.argv.slice(2); if (v[0] === '--same') console.log(JSON.stringify(same(v.slice(1, -1), v[v.length - 1]))); else if (v[0] === '--faces') console.log(faces(v.slice(6), v[1], v[2], v[3], +v[5])); else { const at = k => v.indexOf(k); console.log(minus(v.slice(at('--games') + 2), v[1], v[2], v[at('--against') + 1], +v[at('--games') + 1])); } }
