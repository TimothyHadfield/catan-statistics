// Reads the games of docs/big-seats-plan.md, step 1. It refuses a set that isn't complete, so nothing is read halfway.
//   node tools/own/big-read.js --count DIR...            which games are there (shows no result)
//   node tools/own/big-read.js --base DIR...             the untrained network, seeds 5240 and 5241, 600 games a size
//   node tools/own/big-read.js --p3 DIR...               nets C and R on the same boards, against the kill lines and the untrained one; which goes on
//   node tools/own/big-read.js --p4 DIR...               the untrained network with the look-ahead and plain on the same boards, seeds 5248 and 5249
'use strict';
const fs = require('fs'), path = require('path'), G = require('./games.js');
const SIZE = { 6: { base: 5240, last: 5248, games: 1200, kill: 14, even: 100 / 6, go: 225 }, 5: { base: 5241, last: 5249, games: 1000, kill: 17, even: 20, go: 223 } }, FIRST = 600;
const under = d => fs.readdirSync(d).flatMap(f => { const q = path.join(d, f); return fs.statSync(q).isDirectory() ? under(q) : /^part-.*\.json$/.test(f) ? [q] : []; });
const read = dirs => dirs.flatMap(under).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))).filter(x => x.kind === 'games' && x.rows.length), short = a => a.replace(/^big/, '').replace(/^(@[\w-]+)?:.*[\\/](\w+)\.bin$/, (_, n, k) => k + (n || ''));
function rows(l, who, n, seed, games) {
  const m = new Map(); for (const x of l) if (short(x.a) === who && x.b === 'v42' && x.seed === seed && x.table.players === n) for (const r of x.rows) { if (m.has(r[0])) throw new Error('a game twice'); m.set(r[0], r); }
  for (let i = 0; i < games; i++) if (!m.has(i)) throw new Error(`${who}, ${n} players, seed ${seed}: game ${i} is missing. Nothing is read.`); if (m.size !== games) throw new Error('more games than planned'); return [...m.values()].sort((a, b) => a[0] - b[0]);
}
const line = (r, n) => { const s = G.sum(r, n), lo = Math.min(s.low, s.winRate - s.marginByBoard), hi = Math.max(s.high, s.winRate + s.marginByBoard); return `${s.winRate}% (${lo.toFixed(1)} to ${hi.toFixed(1)}), ${s.wins} of ${s.games}, points ${s.points}`; };
function p3(l) { const out = {}; for (const n of [6, 5]) { const S = SIZE[n], B = rows(l, 'wide', n, S.base, FIRST), R = { C: rows(l, 'C', n, S.base, FIRST), R: rows(l, 'R', n, S.base, FIRST) }, wins = r => r.reduce((a, x) => a + x[1], 0), o = out[n] = { text: [`untrained ${line(B, n)}`], on: null }, ok = [];
  for (const k of ['C', 'R']) { const w = wins(R[k]), d = G.paired(R[k], B, n), live = 100 * w / FIRST >= S.kill && w > wins(B); o.text.push(`${k} ${line(R[k], n)}; minus untrained ${d.difference} (${d.low} to ${d.high}): ${live ? 'stays' : `KILLED (${100 * w / FIRST < S.kill ? 'under ' + S.kill + '%' : 'not above the untrained one'})`}`); if (live) ok.push([w, k]); }
  ok.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)); o.on = ok.length ? ok[0][1] : null; } return out; } // level: C
// look minus plain in points, with its standard error, a board = one draw
function minus(a, b, n) { const by = {}; a.forEach((r, i) => { const k = Math.floor(r[0] / n); by[k] = (by[k] || 0) + r[1] - b[i][1]; }); const d = Object.values(by).reduce((x, y) => x + y, 0) / a.length; return { d: 100 * d, se: 100 * Math.sqrt(Object.values(by).reduce((x, y) => x + (y - n * d) ** 2, 0)) / a.length }; }
// both sizes or nothing. The look-ahead pays if look minus plain, the mean of the two sizes, has its lower 95% bound above 0; a size goes on if it pays, beats plain's wins and reaches its line
function p4(l) {
  const out = {}, D = []; for (const n of [6, 5]) { const S = SIZE[n], L = rows(l, 'wide@look' + n, n, S.last, S.games), P = rows(l, 'wide', n, S.last, S.games), m = minus(L, P, n), wins = r => r.reduce((a, x) => a + x[1], 0); D.push(m); out[n] = { look: wins(L), plain: wins(P), text: [`look ${line(L, n)}; even ${S.even.toFixed(1)}%`, `plain ${line(P, n)}`, `look minus plain ${m.d.toFixed(2)} (${(m.d - 1.96 * m.se).toFixed(2)} to ${(m.d + 1.96 * m.se).toFixed(2)})`] }; }
  const d = (D[0].d + D[1].d) / 2, e = 1.96 * Math.sqrt(D[0].se ** 2 + D[1].se ** 2) / 2, pays = d - e > 0; for (const n of [6, 5]) { const o = out[n], S = SIZE[n]; o.text.push(`both sizes: look minus plain ${d.toFixed(2)} (${(d - e).toFixed(2)} to ${(d + e).toFixed(2)}): looking ahead ${pays ? 'PAYS' : 'does not pay'}`); o.verdict = pays && o.look > o.plain && o.look >= S.go ? 'GO' : `NO (${[!pays && 'the look-ahead does not pay', o.look <= o.plain && 'not above plain', o.look < S.go && 'under ' + S.go + ' wins'].filter(Boolean).join(', ')})`; } return out;
}
module.exports = { rows, minus, p3, p4, SIZE, FIRST };
if (require.main === module) { const [what, ...d] = process.argv.slice(2), l = read(d), show = o => Object.entries(o).forEach(([n, x]) => console.log(`${n} players\n  ${x.text.join('\n  ')}\n  ${x.verdict || (x.on ? 'to P4: ' + x.on : 'this size stops')}`));
  if (what === '--count') { const c = {}; for (const x of l) { const k = `${short(x.a)}, ${x.table.players} players, seed ${x.seed}`; c[k] = (c[k] || 0) + x.rows.length; } console.log(c); }
  else if (what === '--base') for (const n of [6, 5]) console.log(`${n} players: untrained ${line(rows(l, 'wide', n, SIZE[n].base, FIRST), n)}`);
  else if (what === '--p3') show(p3(l)); else if (what === '--p4') show(p4(l)); else throw new Error('see the top of this file'); }
