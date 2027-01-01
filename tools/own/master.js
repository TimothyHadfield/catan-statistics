// Reads the tests of docs/master-plan.md (branch master-look). It refuses a set that is not complete, so nothing is read halfway.
//   node tools/own/master.js --count DIR [DIR ...]                      which games are there and which are missing (shows no result)
//   node tools/own/master.js --same OLD NEW                             are the games of NEW identical to those of OLD, in every recorded number?
//   node tools/own/master.js --one A B SEED GAMES DIR [DIR ...]         one A against three B: win rate, with the wider of the two 95% intervals
//   node tools/own/master.js --minus A B X Y SEED GAMES DIR ...         one A against three B minus one X against three Y, same boards and seats
//   node tools/own/master.js --pooled NEW TODAY DIR ...                 the bar of A2: NEW minus TODAY against v5.1, GS and v4.2 (SETS below)
//   node tools/own/master.js --a4-stage1 DIR ...                        A4 after its first 7,000 games a side: says STOP or GO ON, never a number
//   node tools/own/master.js --a4 DIR ...                               A4's bar, on all 16,000 games a side: lookD minus look24
// Players: look16 (today's look-ahead at 16 worlds), look24 (at 24, what the site's clock really gives), lookA ..., plain (v5.1), gs, v42, or a bot's file. DIR = folders with part-*.json of deep.yml.
'use strict';
const fs = require('fs'), path = require('path'), G = require('./games.js');
// games = every game both sides must have; weight = the share in the pooled difference, fixed before the first game
const SETS = [{ b: 'plain', weight: 0.5, seeds: { 5091: 2000, 5110: 6000 } }, { b: 'gs', weight: 0.25, seeds: { 5092: 2000, 5111: 2000 } }, { b: 'v42', weight: 0.25, seeds: { 5093: 2000, 5112: 2000 } }];
const A4 = [{ b: 'plain', weight: 0.5, seeds: { 5120: 8000 } }, { b: 'gs', weight: 0.25, seeds: { 5121: 4000 } }, { b: 'v42', weight: 0.25, seeds: { 5122: 4000 } }]; // same sizes and weights
const A4_FIRST = A4.map((s, i) => ({ ...s, seeds: { [5120 + i]: [3000, 2000, 2000][i] } })); // stage 1, same weights; its games are the first ones of the full set
const under = d => fs.readdirSync(d).flatMap(f => { const q = path.join(d, f); return fs.statSync(q).isDirectory() ? under(q) : /^part-.*\.json$/.test(f) ? [q] : []; });
const short = x => x.replace(/^own@/, '').replace(/^tests\/bots\//, '').replace(/(\.js)?:.*$/, '');
const read = dirs => dirs.flatMap(under).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))).filter(x => x.kind === 'games' && x.rows.length);
// key = seed x 1,000,000 + game; 4 divides both, so a board's four games stay together
function rowsOf(l, a, b, seed) { const m = new Map(); for (const x of l) if (short(x.a) === a && short(x.b) === b && (!seed || x.seed === seed)) for (const r of x.rows) { const k = x.seed * 1000000 + r[0]; if (m.has(k)) throw new Error('a game twice: ' + k); m.set(k, [k, ...r.slice(1, 9)]); } return m; }
function whole(m, seeds, what) { let n = 0; for (const [s, g] of Object.entries(seeds)) for (let i = 0; i < g; i++, n++) if (!m.has(s * 1000000 + i)) throw new Error(`${what}: not complete, seed ${s} game ${i} is missing. Nothing is read.`); if (m.size !== n) throw new Error(`${what}: ${m.size} games instead of ${n}`); return m; }

function same(old, now) {
  const A = read([old]), B = read([now]), out = {};
  for (const x of B) { const id = short(x.a) + ' vs ' + short(x.b) + ' ' + x.seed, a = rowsOf(A, short(x.a), short(x.b), x.seed), o = out[id] || (out[id] = { games: 0, different: 0 }); for (const r of x.rows) { const k = x.seed * 1000000 + r[0], y = a.get(k); if (!y) throw new Error('not among the old games: ' + k); o.games++; if (JSON.stringify(y) !== JSON.stringify([k, ...r.slice(1, 9)])) o.different++; } }
  return out;
}
// mean difference and its standard error; a board's four games = one draw
function diff(X, Y) { const by = {}; let n = 0, d = 0; for (const [k, r] of X) { const x = r[1] - Y.get(k)[1], b = Math.floor(k / 4); (by[b] = by[b] || [0, 0]); by[b][0] += x; by[b][1]++; n++; d += x; } const m = d / n; return { n, m: 100 * m, se: 100 * Math.sqrt(Object.values(by).reduce((a, [x, c]) => a + (x - m * c) ** 2, 0)) / n }; }
const ci = (m, se) => ({ difference: +m.toFixed(2), low: +(m - 1.96 * se).toFixed(2), high: +(m + 1.96 * se).toFixed(2) });
function rate(m) { const r = G.sum([...m.values()]); return { games: r.games, winRate: r.winRate, low: Math.min(r.low, +(r.winRate - r.marginByBoard).toFixed(2)), high: Math.max(r.high, +(r.winRate + r.marginByBoard).toFixed(2)), bySeat: r.bySeat, points: r.points, turns: r.turns }; }
function pooled(l, a, t, sets) {
  let m = 0, v = 0; const each = {}; for (const s of sets || SETS) { const X = whole(rowsOf(l, a, s.b), s.seeds, `${a} against ${s.b}`), Y = whole(rowsOf(l, t, s.b), s.seeds, `${t} against ${s.b}`), d = diff(X, Y); m += s.weight * d.m; v += (s.weight * d.se) ** 2; each[s.b] = { ...ci(d.m, d.se), games: d.n, [a]: rate(X).winRate, [t]: rate(Y).winRate }; }
  const all = ci(m, Math.sqrt(v)); return { pooled: all, raw: m, each, pass: all.low > 0 && Object.values(each).every(e => e.high >= 0) };
}
const stage1 = l => (pooled(l, 'lookD', 'look24', A4_FIRST).raw < 0 ? 'STOP' : 'GO ON'); // the exact difference: -0.001 is below 0
function count(l) { const by = {}; for (const x of l) { const k = `${short(x.a)} vs ${short(x.b)}, seed ${x.seed}`; (by[k] = by[k] || []).push(...x.rows.map(r => r[0])); } return Object.entries(by).map(([k, g]) => { g.sort((a, b) => a - b); const holes = []; for (let i = 0; i <= g[g.length - 1]; i += 4) if (!g.includes(i)) holes.push(i); return `${k}: ${g.length} games, ${g[0]} to ${g[g.length - 1]}, first missing boards (first game of each): ${holes.slice(0, 12).join(' ') || 'none'}${holes.length > 12 ? ' ... ' + holes.length : ''}`; }).join('\n'); }
module.exports = { SETS, A4, A4_FIRST, stage1, count, same, pooled, rowsOf, diff, rate, short, whole };
if (require.main === module) {
  const v = process.argv.slice(3), say = x => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 1)), full = (l, a, b, s, n) => whole(rowsOf(l, a, b, s), { [s]: n }, `${a} against ${b}`);
  if (process.argv[2] === '--count') say(count(read(v)));
  else if (process.argv[2] === '--same') say(same(v[0], v[1]));
  else if (process.argv[2] === '--one') say(rate(full(read(v.slice(4)), v[0], v[1], +v[2], +v[3])));
  else if (process.argv[2] === '--minus') { const l = read(v.slice(6)), X = full(l, v[0], v[1], +v[4], +v[5]), Y = full(l, v[2], v[3], +v[4], +v[5]), d = diff(X, Y); say({ first: rate(X), second: rate(Y), ...ci(d.m, d.se) }); }
  else if (process.argv[2] === '--pooled') say(pooled(read(v.slice(2)), v[0], v[1]));
  else if (process.argv[2] === '--a4-stage1') say(stage1(read(v)));
  else if (process.argv[2] === '--a4') say(pooled(read(v), 'lookD', 'look24', A4));
  else throw new Error('see the top of this file');
}
