// What copied nets pick at the look-ahead's questions on boards they never saw, in points a look (docs/own-deep-plan.md, step 2 after the audit).
//   node tools/own/judge.js --labels DIR --nets A-half=FILE,R1=FILE --out out/judge.json     all looks on boards outside A-half's half
//   node tools/own/judge.js --read judge.json      the table and the differences, paired by board
// Points of a pick = 100 x (its mean score - the old pick's mean score over as many worlds), exactly as in audit-judge.js; the old pick and an answer
// that was not tried count 0. The picks don't depend on the worlds, so nothing is chosen on what scores it (unlike look-ahead's own number).
'use strict';
const fs = require('fs'), path = require('path'), J = require('./label.js');
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;

function points(look, q, j) { return j > 0 ? 100 * (mean(q[j]) - mean(q[0].slice(0, q[j].length))) : 0; } // j = place among the tried answers, -1 = not tried
function* looks(dir, want) { // -> every look on a wanted board, with its input and the allowed moves
  const L = require('./data.js').info().length;
  for (const f of J.under(dir)) { const x = fs.readFileSync(f + '.x'), m = fs.readFileSync(f + '.m'), i = fs.readFileSync(f + '.i'); let row = 0, at = 0;
    for (const g of J.lines(f)) { const by = new Map(g.looks.map(l => [l.row, l])); for (let j = 0; j < g.n; j++, row++) { const c = m[row * 16 + 13], l = by.get(j); if (l && want(g.b)) yield { b: g.b, l, x: new Uint8Array(x.subarray(row * L, (row + 1) * L)), ok: Array.from({ length: c }, (_, z) => i.readUInt16LE(2 * (at + z))) }; at += c; } }
    if (row * 16 !== m.length) throw new Error('rows left over: ' + f); }
}
// mean of v over the looks, 95% interval with a board's looks as one draw
function byBoard(boards, v) { const n = v.length, m = mean(v), S = new Map(); v.forEach((x, i) => S.set(boards[i], (S.get(boards[i]) || 0) + x - m)); const e = 1.96 * Math.sqrt([...S.values()].reduce((a, x) => a + x * x, 0)) / n; return [m, m - e, m + e]; }
const say3 = ([m, a, b]) => `${m.toFixed(3)} (${a.toFixed(3)} to ${b.toFixed(3)})`;

function main(o) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), names = o.nets.split(',').map(s => s.split('=')), nets = names.map(([, f]) => T.own(path.resolve(f))), out = { kind: 'judge', nets: names.map(n => n[0]), boards: [], opening: [], best: [], ahead: [], pick: names.map(() => []), points: names.map(() => []) }; let n = 0;
  for (const { b, l, x, ok } of looks(o.labels, b => !J.inHalf(b))) {
    const q = l.q.map(J.open16); out.boards.push(b); out.opening.push(/^(town|openroad)/.test(l.kind) ? 1 : 0); out.best.push(l.best); out.ahead.push(+points(l, q, l.best).toFixed(4));
    nets.forEach((net, k) => { const r = net.run(x, E.G, 4).logits; let a = ok[0]; for (const y of ok) if (r[y] > r[a]) a = y; const j = l.a.indexOf(a); out.pick[k].push(j); out.points[k].push(+points(l, q, j).toFixed(4)); });
    if (++n % 5000 === 0) console.log(n + ' looks');
  }
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, JSON.stringify(out)); return out;
}
function text(r) {
  const pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(1), N = r.boards.length, out = [`**${N} looks on ${new Set(r.boards).size} boards outside A-half's half; look-ahead's own number (optimistic): ${say3(byBoard(r.boards, r.ahead))}**\n`, '| net | points a look | openings | later | changed move found % | openings % | old pick kept where look-ahead kept it % | not tried |\n|---|---|---|---|---|---|---|---|'];
  const sub = (k, o) => { const id = r.boards.map((_, i) => i).filter(i => r.opening[i] === o); return say3(byBoard(id.map(i => r.boards[i]), id.map(i => r.points[k][i]))); };
  r.nets.forEach((name, k) => { let ch = 0, hit = 0, op = 0, oph = 0, un = 0, stay = 0; r.best.forEach((b, i) => { const j = r.pick[k][i]; if (b > 0) { ch++; hit += j === b; if (r.opening[i]) { op++; oph += j === b; } } else { un++; stay += j === 0; } }); out.push(`| ${name} | ${say3(byBoard(r.boards, r.points[k]))} | ${sub(k, 1)} | ${sub(k, 0)} | ${pc(hit, ch)} | ${pc(oph, op)} | ${pc(stay, un)} | ${r.pick[k].filter(j => j < 0).length} |`); });
  out.push('\n| difference, points a look, paired by board | |\n|---|---|'); for (let a = 0; a < r.nets.length; a++) for (let b = 0; b < r.nets.length; b++) if (a !== b) out.push(`| ${r.nets[a]} minus ${r.nets[b]} | ${say3(byBoard(r.boards, r.points[a].map((x, i) => x - r.points[b][i])))} |`);
  return out.join('\n');
}
module.exports = { points, byBoard, looks, main, text };
if (require.main === module) { const o = {}, v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1]; console.log(text(o.read ? JSON.parse(fs.readFileSync(o.read, 'utf8')) : main(o))); }
