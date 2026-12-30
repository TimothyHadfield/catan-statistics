// One player against three of another (docs/own-net-plan.md: the first check, the memory test, bars A and B).
//   node tools/own/games.js --a own:net.bin --b gs --ports ours --seed 2001 --games 2000 [--n 3] [--vp 8] [--trade none|open | --wild any|gs|held (a wild table of tools/own/wild.js for every board; gs = such as Good Settler can be shown; held = those kept out of training)] [--range 0 500] [--procs 4] --json out.json
// Players as in tools/own/teacher.js. Boards, dice and seat turns are numbered as in tools/match/match.js: board floor(g/n) of the
// seed is played n times (n = 3 or 4 players), a's seat moving on each time.
'use strict';
const fs = require('fs'), path = require('path');
const pool = require('./pool.js'), { wilson } = require('../../tests/arena.js');

const rulesOf = m => ({ ...(m.vp && m.vp !== 10 ? { vp: m.vp } : {}), ...(m.trade && m.trade !== 'standard' ? { trade: m.trade } : {}) });
const tableOf = o => (o.wild ? `${o.n || 4} players, wild tables (${o.wild})` : `${o.n || 4} players to ${o.vp || 10}, trade ${o.trade || 'standard'}`);
const wildOf = (m, seed) => ({ wild: require('./wild.js').wild(seed, { n: m.n || 4, gs: m.wild === 'gs' || m.wild === 'held', held: m.wild === 'held' }) });
function play(m) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), a = T.player(m.a), b = T.player(m.b), rows = [];
  for (let g = m.from; g < m.to; g++) {
    const n = m.n || 4, seat = g % n, seed = (m.seed * 100003 + Math.floor(g / n)) >>> 0, st = T.table(Array.from({ length: n }, (_, q) => (q === seat ? a : b)), seed, m.ports, null, null, m.wild ? wildOf(m, seed) : rulesOf(m)), s = st.stats[seat];
    rows.push([g, st.winner === seat ? 1 : 0, st.winner, E.vp(st, seat), st.turns, s.deal, s.offer, E.sum(s.got), s.spent, st.turns >= st.rules.maxTurns ? 1 : 0, s.bank + s.port]);
  }
  return rows;
}
// wins, 95% interval (Wilson, as the bars were always read) and the margin when a board's four games count as one draw
function sum(rows, P = 4) { // P = players
  const n = rows.length, w = rows.reduce((x, r) => x + r[1], 0), by = {}, avg = i => +(rows.reduce((x, r) => x + r[i], 0) / n).toFixed(2); for (const r of rows) { const k = Math.floor(r[0] / P); (by[k] = by[k] || [0, 0]); by[k][0] += r[1]; by[k][1]++; }
  const B = Object.values(by), m = w / n, se = Math.sqrt(B.reduce((x, [a, c]) => x + (a - m * c) ** 2, 0)) / n, pc = x => +(100 * x).toFixed(2), [lo, hi] = wilson(w, n);
  return { games: n, wins: w, winRate: pc(m), low: pc(lo), high: pc(hi), marginByBoard: pc(1.96 * se), even: pc(1 / P), bySeat: Array.from({ length: P }, (_, q) => { const l = rows.filter(r => r[0] % P === q); return pc(l.reduce((x, r) => x + r[1], 0) / Math.max(1, l.length)); }), points: avg(3), turns: avg(4), deals: avg(5), offers: avg(6), cardsGot: avg(7), cardsSpent: avg(8), bankTrades: avg(10), atTurnLimit: rows.reduce((x, r) => x + (r[9] || 0), 0) };
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 8) todo.push({ a: o.a, b: o.b, n: o.n, vp: o.vp, trade: o.trade, wild: o.wild, ports: o.ports, seed: o.seed, from: g, to: Math.min(o.range[1], g + 8) });
  const t0 = Date.now(), rows = (await pool.run(__filename, todo, o.procs)).flat(), out = { kind: 'games', id: o.id, a: o.a, b: o.b, n: o.n || 4, vp: o.vp || 10, trade: o.trade || 'standard', wild: o.wild, ports: o.ports, seed: o.seed, minutes: +((Date.now() - t0) / 60000).toFixed(1), rows };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(JSON.stringify({ ...sum(rows, o.n), minutes: out.minutes })); return out;
}
module.exports = { sum, main, tableOf, rulesOf };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { a: '', b: '', ports: 'ours', seed: 2000, games: 8, range: null, procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } o.range = o.range || [0, o.games]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
