// The same question on a table where nothing that matters is different (docs/own-deep-plan.md, B4): wood and brick change places (every price has
// both or neither), and every number n becomes 14 - n (thrown as often). Four versions of a question, one right answer: 0 = as it is, 1 = wood and
// brick, 2 = numbers, 3 = both.
//   node tools/own/mirror.js --out mirrors.json      for tools/own/train.py: { x: per version [from: which byte of the old input, map: which value table],
//                                                    tables: value tables, move: per version, old move number -> new move number }
'use strict';
const N = require('../../js/own/own-encode.js'), E = require('../../js/engine.js');
const SWAP = [1, 0, 2, 3, 4], FIVE = ['hand', 'rate', 'bank', 'dgive', 'dwant', 'ogive', 'oget', 'est', 'inc', 'want']; // the fields with one place a resource
const flip = n => (n > 1 ? 14 - n : n), bits = v => (v & ~3) | ((v & 1) << 1) | ((v >> 1) & 1), port = v => (v === 1 ? 2 : v === 2 ? 1 : v);

// value tables of 256: 0 = nothing changes, then dice, set of harbours, tile, road, one set a version
function tables(k) {
  const res = k & 1, num = k & 2, T = f => Array.from({ length: 256 }, (_, v) => f(v));
  return { dice: T(v => (num && v <= 12 ? flip(v) : v)), ports: T(v => (res ? bits(v) : v)),
    tile: T(v => { if (v >= 78) return v; const r = Math.floor(v / 13), n = v % 13; return (res && r < 5 ? SWAP[r] : r) * 13 + (num ? flip(n) : n); }), road: T(v => (res && v < 35 ? Math.floor(v / 7) * 7 + port(v % 7) : v)) };
}
function version(k, n) {
  const g = E.G, S = N.SCHEMA, x = [], T = tables(k), res = k & 1, five = F => i => { const m = /^(\D+)([0-4])$/.exec(F[i][0]); return res && m && FIVE.includes(m[1]) ? i - +m[2] + SWAP[m[2]] : i; }; // hand0 ... hand4
  { const f = five(S.table); S.table.forEach(([name], i) => x.push([f(i), name === 'dice' ? 'dice' : ''])); }
  for (let q = 0; q < n; q++) { const f = five(S.seat), at = S.table.length + q * S.seat.length; S.seat.forEach(([name], i) => x.push([at + f(i), name === 'ports' ? 'ports' : ''])); }
  let at = x.length; x.push([at, '']); at++; for (let i = 0; i < g.hexVerts.length; i++) x.push([at++, 'tile']); for (let i = 0; i < g.V.length; i++) x.push([at++, '']); for (let i = 0; i < g.E.length; i++) x.push([at++, 'road']);
  const A = N.idsOf({ n }), move = Array.from({ length: A.count }, (_, a) => a); // move numbers
  if (res) { for (const m of ['discard', 'mono', 'give', 'want']) for (let r = 0; r < 5; r++) move[A[m] + r] = A[m] + SWAP[r]; for (const m of ['bank', 'yop']) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) move[A[m] + a * 5 + b] = A[m] + SWAP[a] * 5 + SWAP[b]; }
  return { from: x.map(y => y[0]), kind: x.map(y => y[1]), T, move };
}
const KEPT = {}, of = (k, n) => KEPT[k + '/' + n] || (KEPT[k + '/' + n] = version(k, n));
function mirror(x, k, n = 4) { const V = of(k, n), y = new Uint8Array(x.length); for (let i = 0; i < y.length; i++) { const v = x[V.from[i]]; y[i] = V.kind[i] ? V.T[V.kind[i]][v] : v; } return y; }
// a net's shares over the allowed moves, averaged over the four versions (what a player could do with four answers for one)
function views(net, x, ok, n = 4) {
  const s = ok.map(() => 0); for (let k = 0; k < 4; k++) { const l = net.run(mirror(x, k, n), E.G, n).logits, m = of(k, n).move; let top = -Infinity, all = 0; for (const a of ok) top = Math.max(top, l[m[a]]); const e = ok.map(a => Math.exp(l[m[a]] - top)); for (const y of e) all += y; e.forEach((y, i) => { s[i] += Math.log(Math.max(1e-9, y / all)); }); }
  return s;
}
function forTraining(n = 4) {
  const names = ['', 'dice', 'ports', 'tile', 'road'], id = Array.from({ length: 256 }, (_, v) => v), x = [], tabs = [], move = [];
  for (let k = 0; k < 4; k++) { const V = of(k, n), base = tabs.length; names.forEach(m => tabs.push(m ? V.T[m] : id)); x.push({ from: V.from, map: V.kind.map(m => base + names.indexOf(m)) }); move.push(V.move); }
  return { x, tables: tabs, move };
}
module.exports = { mirror, views, of, forTraining, SWAP, flip };
if (require.main === module) { const i = process.argv.indexOf('--out'); require('fs').writeFileSync(process.argv[i + 1], JSON.stringify(forTraining())); }
