// What copied nets pick at the look-ahead's questions on boards they never saw, in points a look (docs/own-deep-plan.md, step 2 after the audit).
//   node tools/own/judge.js --labels DIR --nets A-half=FILE,R1=FILE --out out/judge.json     all looks on boards outside A-half's half
//        --boards half = the looks inside that half instead (for nets that learned from the other one); --views A,B = these nets once more, each
//        answer averaged over the four mirrored tables (mirror.js), as NAME*4
//   node tools/own/judge.js --read judge.json      the table and the differences, paired by board
// Points of a pick = 100 x (its mean score - the old pick's mean score over as many worlds), exactly as in audit-judge.js; the old pick and an answer
// that was not tried count 0. The picks don't depend on the worlds, so nothing is chosen on what scores it (unlike look-ahead's own number).
// Points a game = the sum over kinds of (questions of that kind a seat and game where a look is possible) x (points a look of that kind).
'use strict';
const fs = require('fs'), path = require('path'), J = require('./label.js');
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;

function points(look, q, j) { return j > 0 ? 100 * (mean(q[j]) - mean(q[0].slice(0, q[j].length))) : 0; } // j = place among the tried answers, -1 = not tried
// look-ahead's own points without flattery: chosen as with half the worlds, scored on the other half
function fair(l, q) { const D = require('../../js/own/own-deep.js'), n = q[0].length, h = n >> 1, b = D.rank(l.p, { ...J.PLAN, worlds: h }, (i, w) => (w < q[i].length ? q[i][w] : 0)).best; return b > 0 && q[b].length === n ? 100 * (mean(q[b].slice(h)) - mean(q[0].slice(h))) : 0; }
function* looks(dir, want, each) { // -> every look on a wanted board, with its input and the allowed moves; each(game) once for every such board
  const L = require('./data.js').info().length;
  for (const f of J.under(dir)) { const x = fs.readFileSync(f + '.x'), m = fs.readFileSync(f + '.m'), i = fs.readFileSync(f + '.i'); let row = 0, at = 0;
    for (const g of J.lines(f)) { const by = new Map(g.looks.map(l => [l.row, l])), use = want(g.b); if (use && each) each(g); for (let j = 0; j < g.n; j++, row++) { const c = m[row * 16 + 13], l = by.get(j); if (l && use) yield { b: g.b, l, x: new Uint8Array(x.subarray(row * L, (row + 1) * L)), ok: Array.from({ length: c }, (_, z) => i.readUInt16LE(2 * (at + z))) }; at += c; } }
    if (row * 16 !== m.length) throw new Error('rows left over: ' + f); }
}
// mean of v over the looks, 95% interval with a board's looks as one draw
function byBoard(boards, v) { const n = v.length, m = mean(v), S = new Map(); v.forEach((x, i) => S.set(boards[i], (S.get(boards[i]) || 0) + x - m)); const e = 1.96 * Math.sqrt([...S.values()].reduce((a, x) => a + x * x, 0)) / n; return [m, m - e, m + e]; }
// points a game: every kind's mean by how often it comes; a board's looks are one draw
function perGame(r, v, only) {
  const K = {}; r.kind.forEach((k, i) => { if (only && !only(k)) return; const y = K[k] = K[k] || { n: 0, s: 0 }; y.n++; y.s += v[i]; }); let m = 0; for (const k in K) m += (r.freq[k] || 0) * K[k].s / K[k].n;
  const S = new Map(); r.kind.forEach((k, i) => { const y = K[k]; if (y) S.set(r.boards[i], (S.get(r.boards[i]) || 0) + (r.freq[k] || 0) * (v[i] - y.s / y.n) / y.n); }); const e = 1.96 * Math.sqrt([...S.values()].reduce((a, x) => a + x * x, 0)); return [m, m - e, m + e];
}
const say3 = ([m, a, b]) => `${m.toFixed(3)} (${a.toFixed(3)} to ${b.toFixed(3)})`, say2 = ([m, a, b]) => `${m.toFixed(2)} (${a.toFixed(2)} to ${b.toFixed(2)})`, opens = k => /^(town|openroad)/.test(k);

function main(o) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), M = require('./mirror.js'), names = o.nets.split(',').map(s => s.split('=')), nets = names.map(([, f]) => T.own(path.resolve(f))), four = String(o.views || '').split(',').filter(Boolean).map(n => names.findIndex(x => x[0] === n)); if (four.includes(-1)) throw new Error('views of a net that is not here');
  const players = [...nets.map(net => (x, ok) => { const l = net.run(x, E.G, 4).logits; return ok.map(a => l[a]); }), ...four.map(k => (x, ok) => M.views(nets[k], x, ok))], out = { nets: [...names.map(n => n[0]), ...four.map(k => names[k][0] + '*4')], boards: [], opening: [], best: [], ahead: [], fair: [], kind: [], pick: players.map(() => []), points: players.map(() => []), freq: {} }; let n = 0, seats = 0; const seen = {};
  for (const { b, l, x, ok } of looks(o.labels, b => (o.boards === 'half') === J.inHalf(b), g => { seats += g.seats.filter(s => s === 'own').length; for (const k in g.seen) seen[k] = (seen[k] || 0) + g.seen[k]; })) {
    const q = l.q.map(J.open16); out.boards.push(b); out.kind.push(l.kind); out.opening.push(opens(l.kind) ? 1 : 0); out.best.push(l.best); out.ahead.push(+points(l, q, l.best).toFixed(4)); out.fair.push(+fair(l, q).toFixed(4));
    players.forEach((ask, k) => { const r = ask(x, ok); let z = 0; for (let y = 1; y < ok.length; y++) if (r[y] > r[z]) z = y; const j = l.a.indexOf(ok[z]); out.pick[k].push(j); out.points[k].push(+points(l, q, j).toFixed(4)); });
    if (++n % 5000 === 0) console.log(n + ' looks');
  }
  for (const k in seen) out.freq[k] = seen[k] / seats;
  fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, JSON.stringify(out)); return out;
}
function text(r) {
  const pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(1), N = r.boards.length, all = Array.isArray(r.kind), out = [`**${N} looks on ${new Set(r.boards).size} boards these nets never saw; look-ahead's own number (optimistic): ${say3(byBoard(r.boards, r.ahead))}${all ? `; chosen on half its worlds, scored on the others: ${say3(byBoard(r.boards, r.fair))}` : ''}**\n`, '| net | points a look | openings | later | changed move found % | openings % | old pick kept where look-ahead kept it % | not tried |\n|---|---|---|---|---|---|---|---|'];
  const sub = (k, o) => { const id = r.boards.map((_, i) => i).filter(i => r.opening[i] === o); return say3(byBoard(id.map(i => r.boards[i]), id.map(i => r.points[k][i]))); };
  r.nets.forEach((name, k) => { let ch = 0, hit = 0, op = 0, oph = 0, un = 0, stay = 0; r.best.forEach((b, i) => { const j = r.pick[k][i]; if (b > 0) { ch++; hit += j === b; if (r.opening[i]) { op++; oph += j === b; } } else { un++; stay += j === 0; } }); out.push(`| ${name} | ${say3(byBoard(r.boards, r.points[k]))} | ${sub(k, 1)} | ${sub(k, 0)} | ${pc(hit, ch)} | ${pc(oph, op)} | ${pc(stay, un)} | ${r.pick[k].filter(j => j < 0).length} |`); });
  out.push('\n| difference, points a look, paired by board | |\n|---|---|'); for (let a = 0; a < r.nets.length; a++) for (let b = 0; b < r.nets.length; b++) if (a !== b) out.push(`| ${r.nets[a]} minus ${r.nets[b]} | ${say3(byBoard(r.boards, r.points[a].map((x, i) => x - r.points[b][i])))} |`);
  if (!all) return out.join('\n');
  const who = [['look-ahead (fair)', r.fair], ...r.nets.map((n, k) => [n, r.points[k]])], kinds = Object.keys(r.freq).filter(k => r.kind.includes(k)).sort((a, b) => perGame(r, r.fair, k => k === b)[0] - perGame(r, r.fair, k => k === a)[0]);
  out.push('\n**Points a seat and game: how often a kind comes x its points a look**\n', `| kind | a game | looks | changed % | ${who.map(w => w[0]).join(' | ')} |\n|---|---|---|---|${who.map(() => '---|').join('')}`);
  const line = (name, only, f) => { const id = r.kind.map((_, i) => i).filter(i => only(r.kind[i])); out.push(`| ${name} | ${f.toFixed(2)} | ${id.length} | ${pc(id.filter(i => r.best[i] > 0).length, id.length)} | ${who.map(w => say2(perGame(r, w[1], only))).join(' | ')} |`); }, sum = f => kinds.filter(f).reduce((a, k) => a + r.freq[k], 0);
  line('**all**', () => true, sum(() => true)); line('**openings**', opens, sum(opens)); line('**later**', k => !opens(k), sum(k => !opens(k))); for (const k of kinds) line(k, x => x === k, r.freq[k]);
  out.push('\n| difference, points a seat and game | |\n|---|---|'); for (let a = 0; a < r.nets.length; a++) for (let b = 0; b < r.nets.length; b++) if (a !== b) out.push(`| ${r.nets[a]} minus ${r.nets[b]} | ${say2(perGame(r, r.points[a].map((x, i) => x - r.points[b][i])))} |`);
  return out.join('\n');
}
module.exports = { points, fair, byBoard, perGame, looks, main, text };
if (require.main === module) { const o = {}, v = process.argv.slice(2); for (let i = 0; i < v.length; i += 2) o[v[i].slice(2)] = v[i + 1]; console.log(text(o.read ? JSON.parse(fs.readFileSync(o.read, 'utf8')) : main(o))); }
