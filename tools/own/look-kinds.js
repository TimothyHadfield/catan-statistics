// Which decisions are worth looking at? (docs/look-live-plan.md on branch look-live). games.js writes down every look of a look-ahead
// player; this adds them up by kind of decision and by how sure the network was before it looked.
//   node tools/own/look-kinds.js DIR [DIR ...]      (the parts of runs, as for deep-part.js --merge)
// Two gains, both in win points at my 2nd next turn, chosen answer minus the network's own:
//   seen = over all worlds of the look, the ones it was chosen by too: always too good (the luckiest of up to 4 answers is taken).
//   fair = chosen by the first half of the worlds, measured on the other half: no such luck in it, but it is the gain of a look half
//          as big, and noisy for one look; only averages over many looks say something.
'use strict';
const fs = require('fs'), path = require('path');
// x = what own-deep.js gives ctx.look; -> [kind, turn, answers tried, share of the network's own answer, of the chosen one, changed, seen, fair]
function note(x, c) {
  const n = Math.max(...x.q.map(l => l.length)), h = n >> 1, avg = (l, a, b) => { let s = 0; for (let k = a; k < b; k++) s += l[k]; return s / (b - a); }, r = (v, d) => +v.toFixed(d);
  const b = x.C.findIndex(y => y.a === x.best), whole = x.q.map((_, i) => i).filter(i => x.q[i].length === n); let f = 0; const first = i => avg(x.q[i], 0, h) + c * Math.log(x.C[i].p);
  for (const i of whole) if (first(i) > first(f)) f = i; // the answers played on to the end were picked by the first half alone, so this looks at nothing of the second
  return [x.kind, x.turn, x.C.length, r(x.C[0].p, 3), r(x.C[b].p, 3), b ? 1 : 0, r(avg(x.q[b], 0, n) - avg(x.q[0], 0, n), 4), r(avg(x.q[f], h, n) - avg(x.q[0], h, n), 4)];
}
// games = [[game number, looks], ...]; every table line with its 95% interval by board (a board's four games = one draw)
function tally(games, group) {
  const G = {}, boards = new Set(); for (const [g, l] of games) { const b = Math.floor(g / 4); boards.add(b); for (const x of l) for (const k of group(x)) { const o = G[k] || (G[k] = { n: 0, changed: 0, seen: 0, fair: 0, by: {} }), y = o.by[b] || (o.by[b] = [0, 0]); o.n++; o.changed += x[5]; o.seen += x[6]; o.fair += x[7]; y[0] += x[7]; y[1]++; } }
  return Object.entries(G).map(([k, o]) => { const m = o.fair / o.n, se = Math.sqrt(Object.values(o.by).reduce((a, [s, c]) => a + (s - m * c) ** 2, 0)) / o.n; return { group: k, aGame: o.n / games.length, looks: o.n, changed: 100 * o.changed / o.n, seen: 100 * o.seen / o.n, fair: 100 * m, margin: 196 * se, fairAGame: 100 * o.fair / games.length }; }).sort((a, b) => b.fairAGame - a.fairAGame);
}
const band = p => (p < 0.4 ? 'under 40%' : p < 0.55 ? '40 to 55%' : p < 0.7 ? '55 to 70%' : p < 0.8 ? '70 to 80%' : '80 to 90%');
function read(dirs) { const by = {}; for (const dir of dirs) for (const d of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, d))) if (f.endsWith('.json')) { const x = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); for (const r of x.rows || []) if (r[10]) (by[x.id] = by[x.id] || []).push([r[0], r[10]]); } return by; }
function text(games) {
  const f = (v, d = 1) => v.toFixed(d), rows = (name, group) => `\n| ${name} | looks a game | changed | gain seen | fair gain a look (95%) | fair gain, all looks of a game |\n|---|---|---|---|---|---|\n` + tally(games, group).map(r => `| ${r.group} | ${f(r.aGame, 2)} | ${f(r.changed)}% | ${f(r.seen, 2)} | ${f(r.fair, 2)} (${f(r.fair - r.margin, 2)} to ${f(r.fair + r.margin, 2)}) | ${f(r.fairAGame)} |`).join('\n') + '\n';
  return rows('decision', x => [x[0], 'ALL']) + rows('how sure before', x => [band(x[3])]) + rows('decision, how sure', x => [x[0] + ', ' + (x[3] < 0.55 ? 'under 55%' : 'over 55%')]);
}
module.exports = { note, tally, text, read };
if (require.main === module) { const by = read(process.argv.slice(2)); for (const id in by) console.log(`\n## ${id}, ${by[id].length} games` + text(by[id])); }
