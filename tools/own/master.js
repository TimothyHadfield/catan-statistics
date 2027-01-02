// Reads the tests of docs/master-plan.md (branch master-look). It refuses a set that is not complete, so nothing is read halfway.
//   node tools/own/master.js --count DIR [DIR ...]                      which games are there and which are missing (shows no result)
//   node tools/own/master.js --same OLD NEW                             are the games of NEW identical to those of OLD, in every recorded number?
//   node tools/own/master.js --one A B SEED GAMES DIR [DIR ...]         one A against three B: win rate, with the wider of the two 95% intervals
//   node tools/own/master.js --minus A B X Y SEED GAMES DIR ...         one A against three B minus one X against three Y, same boards and seats
//   node tools/own/master.js --pooled NEW TODAY DIR ...                 the bar of A2: NEW minus TODAY against v5.1, GS and v4.2 (SETS below)
//   node tools/own/master.js --a4-stage1 DIR ...                        A4 after its first 7,000 games a side: says STOP or GO ON, never a number
//   node tools/own/master.js --a4 DIR ...                               A4's bar, on all 16,000 games a side: lookD minus look24
//   node tools/own/master.js --a6 TABLE DIR ...                         A6: Master at another table (A6 below), its gain over what the site seats there today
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
// key = seed x 3,000,000 + game; 3 and 4 divide the first, so a board's games stay together with three players too
const KEY = 3000000;
function rowsOf(l, a, b, seed) { const m = new Map(); for (const x of l) if (short(x.a) === a && short(x.b) === b && (!seed || x.seed === seed)) for (const r of x.rows) { const k = x.seed * KEY + r[0]; if (m.has(k)) throw new Error('a game twice: ' + k); m.set(k, [k, ...r.slice(1, 9)]); } return m; }
function whole(m, seeds, what) { let n = 0; for (const [s, g] of Object.entries(seeds)) for (let i = 0; i < g; i++, n++) if (!m.has(s * KEY + i)) throw new Error(`${what}: not complete, seed ${s} game ${i} is missing. Nothing is read.`); if (m.size !== n) throw new Error(`${what}: ${m.size} games instead of ${n}`); return m; }

function same(old, now) {
  const A = read([old]), B = read([now]), out = {};
  for (const x of B) { const id = short(x.a) + ' vs ' + short(x.b) + ' ' + x.seed, a = rowsOf(A, short(x.a), short(x.b), x.seed), o = out[id] || (out[id] = { games: 0, different: 0 }); for (const r of x.rows) { const k = x.seed * KEY + r[0], y = a.get(k); if (!y) throw new Error('not among the old games: ' + k); o.games++; if (JSON.stringify(y) !== JSON.stringify([k, ...r.slice(1, 9)])) o.different++; } }
  return out;
}
// mean difference and its standard error; a board's four games (three with three players) = one draw
function diff(X, Y, seats = 4) { const by = {}; let n = 0, d = 0; for (const [k, r] of X) { const x = r[1] - Y.get(k)[1], b = Math.floor(k / seats); (by[b] = by[b] || [0, 0]); by[b][0] += x; by[b][1]++; n++; d += x; } const m = d / n; return { n, m: 100 * m, se: 100 * Math.sqrt(Object.values(by).reduce((a, [x, c]) => a + (x - m * c) ** 2, 0)) / n }; }
const ci = (m, se) => ({ difference: +m.toFixed(2), low: +(m - 1.96 * se).toFixed(2), high: +(m + 1.96 * se).toFixed(2) });
function rate(m, seats) { const r = G.sum([...m.values()], seats); return { games: r.games, winRate: r.winRate, low: Math.min(r.low, +(r.winRate - r.marginByBoard).toFixed(2)), high: Math.max(r.high, +(r.winRate + r.marginByBoard).toFixed(2)), bySeat: r.bySeat, points: r.points, turns: r.turns }; }
function pooled(l, a, t, sets) {
  let m = 0, v = 0; const each = {}; for (const s of sets || SETS) { const X = whole(rowsOf(l, a, s.b), s.seeds, `${a} against ${s.b}`), Y = whole(rowsOf(l, t, s.b), s.seeds, `${t} against ${s.b}`), d = diff(X, Y); m += s.weight * d.m; v += (s.weight * d.se) ** 2; each[s.b] = { ...ci(d.m, d.se), games: d.n, [a]: rate(X).winRate, [t]: rate(Y).winRate }; }
  const all = ci(m, Math.sqrt(v)); return { pooled: all, raw: m, each, pass: all.low > 0 && Object.values(each).every(e => e.high >= 0) };
}
const stage1 = l => (pooled(l, 'lookD', 'look24', A4_FIRST).raw < 0 ? 'STOP' : 'GO ON'); // the exact difference: -0.001 is below 0
// A6: today's Master at another table. base = what the site seats there today: it fills the other seats, and its own games on the same boards and seats are taken off
const A6 = {
  three: { seed: 5123, games: 2001, base: 'plain', table: { players: 3 } },
  balanced: { seed: 5124, games: 2000, base: 'plain', table: { players: 4, rules: { balanced: true } } },
  spread: { seed: 5125, games: 2000, base: 'plain', table: { players: 4, rules: { spread: true } } },
  beginner: { seed: 5126, games: 2000, base: 'plain', table: { players: 4, rules: { board: 'beginner' } } },
  friendly: { seed: 5127, games: 2000, base: 'v42', table: { players: 4, rules: { friendly: true } } }, // v5.1 doesn't play this rule on the site, v4.2 does
  open: { seed: 5128, games: 2000, base: 'plain', table: { players: 4, rules: { trade: 'open' } } }, // needs an engine that knows the rule (games.js refuses without)
  points13: { seed: 5133, games: 2000, base: 'v42', table: { players: 4, rules: { vp: 13 } } }, // v4.2 is what plays these two on the site
  threehard: { seed: 5135, games: 2001, base: 'plain', against: 'hard', table: { players: 3 } }, // three passed: now against Hards (against = who fills the other seats, else the base)
  openhard: { seed: 5136, games: 2000, base: 'plain', against: 'hard', table: { players: 4, rules: { trade: 'open' } } }, // open passed: now against Hards
  friendlyhard: { seed: 5137, games: 2000, base: 'v42', against: 'hard', table: { players: 4, rules: { friendly: true } } }, // friendly and notrades passed: now against Hards
  notradeshard: { seed: 5138, games: 2000, base: 'v42', against: 'hard', table: { players: 4, rules: { trade: 'none' } } },
  points13hard: { seed: 5139, games: 2000, base: 'v42', against: 'hard', jobs: 8, table: { players: 4, rules: { vp: 13 } } }, // points13 passed: now against Hards. jobs: with 3 two of them ran into GitHub's 6 hours
  // docs/big-look-plan.md: boards no real game would have (odd-boards.js), and the shortest game the site offers
  noports: { seed: 5160, games: 2000, base: 'plain', table: { players: 4, rules: { odd: 'noports' } } }, // the site's v5.1 plays any base board at 10 points
  sheepports: { seed: 5161, games: 2000, base: 'plain', table: { players: 4, rules: { odd: 'sheepports' } } },
  rocks: { seed: 5162, games: 2000, base: 'plain', table: { players: 4, rules: { odd: 'rocks' } } },
  points8: { seed: 5163, games: 2000, base: 'v42', table: { players: 4, rules: { vp: 8 } } }, // v4.2 is what plays it on the site
  notrades: { seed: 5134, games: 2000, base: 'v42', table: { players: 4, rules: { trade: 'none' } } }, // as open: branch master-open only
};
const sameTable = (x, y) => { try { require('assert').deepStrictEqual(x, y); return true; } catch (e) { return false; } };
function a6(all, name) {
  const s = A6[name]; if (!s) throw new Error('no such table: ' + name); const l = all.filter(x => x.seed === s.seed), n = s.table.players; for (const x of l) if (!sameTable(x.table, s.table)) throw new Error(`${name}: games of another table: ${JSON.stringify(x.table)}`);
  const X = whole(rowsOf(l, 'look16', s.against || s.base), { [s.seed]: s.games }, 'look16'), Y = whole(rowsOf(l, s.base, s.against || s.base), { [s.seed]: s.games }, s.base), d = diff(X, Y, n), gain = ci(d.m, d.se); return { table: name, gain, pass: d.m - 1.96 * d.se > 0, games: d.n, master: rate(X, n), [s.base]: rate(Y, n) };
}
function count(l) { const by = {}, of = {}; for (const x of l) { const k = `${short(x.a)} vs ${short(x.b)}, seed ${x.seed}`; of[k] = G.seatsOf(x); (by[k] = by[k] || []).push(...x.rows.map(r => r[0])); } return Object.entries(by).map(([k, g]) => { g.sort((a, b) => a - b); const holes = []; for (let i = 0; i <= g[g.length - 1]; i += of[k]) if (!g.includes(i)) holes.push(i); return `${k}: ${g.length} games, ${g[0]} to ${g[g.length - 1]}, first missing boards (first game of each): ${holes.slice(0, 12).join(' ') || 'none'}${holes.length > 12 ? ' ... ' + holes.length : ''}`; }).join('\n'); }
module.exports = { SETS, A4, A4_FIRST, A6, a6, stage1, count, same, pooled, rowsOf, diff, rate, short, whole };
if (require.main === module) {
  const v = process.argv.slice(3), say = x => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 1)), full = (l, a, b, s, n) => whole(rowsOf(l, a, b, s), { [s]: n }, `${a} against ${b}`);
  if (process.argv[2] === '--count') say(count(read(v)));
  else if (process.argv[2] === '--same') say(same(v[0], v[1]));
  else if (process.argv[2] === '--one') say(rate(full(read(v.slice(4)), v[0], v[1], +v[2], +v[3])));
  else if (process.argv[2] === '--minus') { const l = read(v.slice(6)), X = full(l, v[0], v[1], +v[4], +v[5]), Y = full(l, v[2], v[3], +v[4], +v[5]), d = diff(X, Y); say({ first: rate(X), second: rate(Y), ...ci(d.m, d.se) }); }
  else if (process.argv[2] === '--pooled') say(pooled(read(v.slice(2)), v[0], v[1]));
  else if (process.argv[2] === '--a4-stage1') say(stage1(read(v)));
  else if (process.argv[2] === '--a4') say(pooled(read(v), 'lookD', 'look24', A4));
  else if (process.argv[2] === '--a6') say(a6(read(v.slice(1)), v[0]));
  else throw new Error('see the top of this file');
}
