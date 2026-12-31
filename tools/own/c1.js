// C1: which decisions of a player still cost the most win chance, and does it repeat? (docs/master-plan.md on master-look)
//   node tools/own/c1.js --count DIR ...                                 which games are there (shows no result)
//   node tools/own/c1.js --read PLAYER SEED:GAMES SEED:GAMES DIR ...     the leaks of PLAYER; refuses a set with a hole
// The maps come from leak.js with a player (kind 'leak', player 'own@NAME'). A loss = the answer chosen on one half of the made-up tables
// (win output at my 2nd next turn) minus the answer given, scored on the other half (win output at my 4th; real wins beside it).
// THE RULE, fixed before the first game: 6 groups and 16 kinds, 22 looks in all. A group or kind is a leak that repeats when
//   1. its loss a seat and game is above 0 with the interval widened for 22 looks (3.05 standard errors in place of 1.96), on all games;
//   2. it is above 0 in each half of the boards by itself (two seeds);   3. real wins point the same way.
// Leaks are listed by size, at most five; a kind that passes stands in for its group. Everything else is "not shown", never "not there".
//   node tools/own/c1.js --list DIR DIR                                  the same rule on older maps of the plain network, a folder = a half
//   node tools/own/c1.js --confirm A,B,.. PLAYER SEED:GAMES DIR ...      new games for a list fixed before: above 0 with 2.33 standard errors
//                                                                        (one side, five looks) and real wins the same way
'use strict';
const fs = require('fs'), path = require('path'), L = require('./leak.js');
const GROUPS = { openings: ['town1', 'town2', 'openroad1', 'openroad2'], building: ['build', 'dev', 'freeroad'], trading: ['offer', 'offer cards', 'answer', 'bank'], robber: ['tile', 'victim', 'discard'], turn: ['before roll', 'end', 'cancel'], sure: ['sure'] };
const KINDS = Object.values(GROUPS).flat().filter(k => k !== 'cancel' && k !== 'sure'), Z = 3.05, Z_LIST = 2.33, MOST = 5; // cancel and sure count in their groups only

function load(files) { return files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))); }
function count(files) { const by = {}; for (const g of load(files)) { const k = `${g.who}, seed ${g.seed}`; (by[k] = by[k] || []).push(g.g); } return Object.entries(by).map(([k, l]) => { const s = new Set(l), holes = []; for (let i = 0; i <= Math.max(...l); i++) if (!s.has(i)) holes.push(i); return `${k}: ${l.length} games, ${Math.min(...l)} to ${Math.max(...l)}, missing: ${holes.join(' ') || 'none'}${s.size < l.length ? ', SOME TWICE' : ''}`; }).join('\n'); }
function whole(games, who, seeds) { // the games of each seed, complete
  return Object.entries(seeds).map(([seed, n]) => { const l = games.filter(g => g.who === who && g.seed === +seed).sort((a, b) => a.g - b.g); if (l.length !== n || l.some((g, i) => g.g !== i)) throw new Error(`${who}, seed ${seed}: ${l.length} of ${n} games, or a hole. Nothing is read.`); return l; });
}
// the loss of one decision: [by the win output, by real wins, changed]
function loss(d) { const a = L.gain(d, L.MAIN.how, L.MAIN.by), b = L.gain(d, L.MAIN.how, -1); return [100 * a.g, 100 * b.g, a.moved]; }
// part: which seats count (all, those who won, those who lost). Per seat and game: a kind's decisions count by how often they come up
function sums(games, W, part) {
  games = games.map(g => (g.won ? g : { ...g, won: {} })); // older maps don't say who won
  const seats = part === 'won' ? 1 : part === 'lost' ? 3 : 4, n = g => (part === 'won' ? g.won : part === 'lost' ? Object.fromEntries(Object.entries(g.count).map(([k, v]) => [k, v - (g.won[k] || 0)])) : g.count);
  const G = games.map(g => ({ count: n(g), decs: part ? g.decs.filter(d => d.won === (part === 'won' ? 1 : 0)) : g.decs })), K = L.gather(G, d => d.loss), one = new Uint16Array(G.length).fill(1);
  const per = {}, at = (w, s, k) => (K[s] ? per[s] * L.estimate(K[s], w, k) : 0); for (const s of Object.values(GROUPS).flat()) per[s] = G.reduce((a, g) => a + (g.count[s] || 0), 0) / G.length / seats;
  const cell = l => { const f = (w, k) => l.reduce((a, s) => a + at(w, s, k), 0), B = W ? W.map(w => f(w, 0)) : [], m = B.reduce((a, b) => a + b, 0) / Math.max(1, B.length); return { loss: f(one, 0), wins: f(one, 1), sd: Math.sqrt(B.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, B.length - 1)), per: l.reduce((a, s) => a + per[s], 0), seen: l.reduce((a, s) => a + (K[s] ? [...K[s].values()].reduce((x, r) => x + r.k, 0) : 0), 0), changed: l.reduce((a, s) => a + at(one, s, 2), 0) }; };
  return { cell };
}
function judge(halves, list) { // list: only these kinds or groups can be leaks, each with Z_LIST
  if (list && (list.length > MOST || list.some(x => !KINDS.includes(x) && !GROUPS[x]))) throw new Error('at most five known kinds or groups');
  const z = list ? Z_LIST : Z, games = halves.flat(); for (const g of games) for (const d of g.decs) if (!d.loss) { if (!d.win) L.unpack(d); d.loss = loss(d); }
  const all = sums(games, L.draws(games)), each = halves.map(h => sums(h)), won = sums(games, null, 'won'), lost = sums(games, null, 'lost');
  const row = (name, l, type) => { const c = all.cell(l), e = each.map(x => x.cell(l).loss); return { name, type, ...c, low: c.loss - 1.96 * c.sd, high: c.loss + 1.96 * c.sd, halves: e, won: won.cell(l).loss, lost: lost.cell(l).loss, leak: (!list || list.includes(name)) && c.loss - z * c.sd > 0 && e.every(x => x > 0) && c.wins > 0 }; };
  const groups = Object.entries(GROUPS).map(([k, l]) => row(k, l, 'group')), kinds = KINDS.map(k => row(k, [k], 'kind')), total = row('all', Object.values(GROUPS).flat(), 'group');
  const leaks = kinds.filter(k => k.leak).concat(groups.filter(g => g.leak && !kinds.some(k => k.leak && GROUPS[g.name].includes(k.name)))).sort((a, b) => b.loss - a.loss).slice(0, MOST);
  return { games: games.length, decisions: games.reduce((a, g) => a + g.decs.length, 0), total, groups, kinds, leaks };
}
// why it went wrong, for the leaks only (a description, tested nowhere): did it look at all, and was the better answer among those it tried?
function why(games, kinds) {
  const o = { 'did not look': [0, 0], 'better answer not among those tried': [0, 0], 'tried it, chose another': [0, 0] }, to = {};
  for (const g of games) for (const d of g.decs) if (kinds.includes(d.s)) for (const s of [0, 1]) {
    const b = L.best(d, L.half(d, s), L.MAIN.how); if (!b) continue; const x = 50 * L.above(d, b, L.half(d, 1 - s), L.MAIN.by), k = !d.looked ? 'did not look' : d.looked.includes(d.a[b]) ? 'tried it, chose another' : 'better answer not among those tried'; o[k][0] += 0.5; o[k][1] += x;
    const c = `${d.cls[0]} -> ${d.cls[b]}`; (to[c] = to[c] || [0, 0]); to[c][0] += 0.5; to[c][1] += x; }
  if (games.every(g => g.decs.every(d => !d.looked))) for (const k in o) delete o[k]; // a player that never looks
  return { why: o, to: Object.entries(to).sort((a, b) => b[1][1] - a[1][1]).slice(0, 4) };
}
const f = x => x.toFixed(2);
function text(r, games) {
  const line = c => `| ${c.name} | ${c.seen} | ${c.per.toFixed(1)} | ${f(c.loss)} (${f(c.low)} to ${f(c.high)}) | ${c.halves.map(f).join(' / ')} | ${f(c.wins)} | ${f(c.won)} / ${f(c.lost)} | ${c.leak ? 'LEAK' : 'not shown'} |`, head = '| | decisions looked at | per seat and game | win points lost a seat and game (95%) | in each half | by real wins | in won / lost games | |\n|---|---|---|---|---|---|---|---|';
  const out = [`${r.games} games, ${r.decisions} decisions`, '', head, ...[r.total, ...r.groups].map(line), '', head, ...r.kinds.map(line), '', `Leaks that repeat: ${r.leaks.map(l => l.name).join(', ') || 'none shown'}`];
  for (const l of r.leaks) { const w = why(games, l.type === 'group' ? GROUPS[l.name] : [l.name]); out.push(`- ${l.name}: ${Object.entries(w.why).map(([k, [n, g]]) => `${k} ${n} times (${f(g / Math.max(1, n))} each)`).join('; ')}. ${w.to.map(([k, [n, g]]) => `${k} ${n} times (${f(g / n)})`).join('; ')}`); }
  return out.join('\n');
}
module.exports = { GROUPS, KINDS, Z, count, whole, loss, judge, why, text };
if (require.main === module) {
  const v = process.argv.slice(3), seeds = v.filter(x => /^\d+:\d+$/.test(x)), dirs = v.filter(x => fs.existsSync(x)), files = dirs.flatMap(L.under);
  if (process.argv[2] === '--count') console.log(count(files));
  else if (process.argv[2] === '--read') { const h = whole(load(files), v[0], Object.fromEntries(seeds.map(s => s.split(':').map(Number)))); console.log(text(judge(h), h.flat())); }
  else if (process.argv[2] === '--list') { const h = dirs.map(d => load(L.under(d))); console.log(text(judge(h), h.flat())); }
  else if (process.argv[2] === '--confirm') { const h = whole(load(files), v[1], Object.fromEntries(seeds.map(s => s.split(':').map(Number)))); console.log(text(judge(h, v[0].split(',')), h.flat())); }
  else throw new Error('see the top of this file');
}
