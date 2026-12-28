// One player against three of another (docs/own-net-plan.md: the first check, the memory test, bars A and B).
//   node tools/own/games.js --a own:net.bin --b gs --ports ours --seed 2001 --games 2000 [--range 0 500] [--procs 4] --json out.json
// Players as in tools/own/teacher.js. Boards, dice and seat turns are numbered as in tools/match/match.js: board floor(g/4) of the
// seed is played four times, a's seat moving on each time.
'use strict';
const fs = require('fs'), path = require('path');
const pool = require('./pool.js'), { wilson } = require('../../tests/arena.js');

function play(m) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), a = T.player(m.a), b = T.player(m.b), rows = [];
  for (let g = m.from; g < m.to; g++) {
    const seat = g % 4, st = T.table([0, 1, 2, 3].map(q => (q === seat ? a : b)), (m.seed * 100003 + Math.floor(g / 4)) >>> 0, m.ports), s = st.stats[seat];
    rows.push([g, st.winner === seat ? 1 : 0, st.winner, E.vp(st, seat), st.turns, s.deal, s.offer, E.sum(s.got), s.spent]);
  }
  return rows;
}
// wins, 95% interval (Wilson, as the bars were always read) and the margin when a board's four games count as one draw
function sum(rows) {
  const n = rows.length, w = rows.reduce((x, r) => x + r[1], 0), by = {}, avg = i => +(rows.reduce((x, r) => x + r[i], 0) / n).toFixed(2); for (const r of rows) { const k = Math.floor(r[0] / 4); (by[k] = by[k] || [0, 0]); by[k][0] += r[1]; by[k][1]++; }
  const B = Object.values(by), m = w / n, se = Math.sqrt(B.reduce((x, [a, c]) => x + (a - m * c) ** 2, 0)) / n, pc = x => +(100 * x).toFixed(2), [lo, hi] = wilson(w, n);
  return { games: n, wins: w, winRate: pc(m), low: pc(lo), high: pc(hi), marginByBoard: pc(1.96 * se), bySeat: [0, 1, 2, 3].map(q => { const l = rows.filter(r => r[0] % 4 === q); return pc(l.reduce((x, r) => x + r[1], 0) / Math.max(1, l.length)); }), points: avg(3), turns: avg(4), deals: avg(5), offers: avg(6), cardsGot: avg(7), cardsSpent: avg(8) };
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 8) todo.push({ a: o.a, b: o.b, ports: o.ports, seed: o.seed, from: g, to: Math.min(o.range[1], g + 8) });
  const t0 = Date.now(), rows = (await pool.run(__filename, todo, o.procs)).flat(), out = { kind: 'games', id: o.id, a: o.a, b: o.b, ports: o.ports, seed: o.seed, minutes: +((Date.now() - t0) / 60000).toFixed(1), rows };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(JSON.stringify({ ...sum(rows), minutes: out.minutes })); return out;
}
module.exports = { sum, main };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { a: '', b: '', ports: 'ours', seed: 2000, games: 8, range: null, procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } o.range = o.range || [0, o.games]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
