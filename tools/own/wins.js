// How often a player could have won its turn for certain and didn't (docs/own-aids-plan.md, test 1).
//   node tools/own/wins.js --a own:net.bin --b own:net.bin --seed 4000 --games 400 [--range 0 100] [--procs 4] --json out.json
// a = b: each board once, all four seats watched. Else as tools/own/games.js: board floor(g/4), a's seat moving on, only a watched.
// row = [game, winner, turns, seats watched, turns with a sure win, taken, [[seat, turn, need, kinds of move in the line]] for the missed ones, searches, slowest ms, gave up]
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js'), { wilson } = require('../../tests/arena.js');

function play(m) {
  const T = require('./teacher.js'), AD = require('../../js/adapter.js'), E = require('../../js/engine.js'), W = require('../../js/own/own-wins.js'), a = T.player(m.a), b = T.player(m.b), same = m.a === m.b, rows = [];
  for (let g = m.from; g < m.to; g++) {
    const seat = same ? -1 : g % 4, board = same ? g : Math.floor(g / 4), sure = new Map(); let asked = 0, slow = 0, capped = 0;
    const st = T.table([0, 1, 2, 3].map(q => (q === seat || same ? a : b)), (m.seed * 100003 + board) >>> 0, 'ours', null, (s, p) => {
      if (s.turn !== p || (!same && p !== seat) || !['roll', 'main', 'roads', 'trade'].includes(s.phase) || E.vp(s, p) >= s.rules.vp) return;
      const vw = AD.seatView({ ...s, hist: undefined, histVp: undefined }, p), t0 = process.hrtime.bigint(), r = W.solve(vw, p); slow = Math.max(slow, Number(process.hrtime.bigint() - t0) / 1e6); asked++; if (r.capped) capped++;
      if (r.win && !sure.has(s.turns)) sure.set(s.turns, [p, s.turns, s.rules.vp - E.vp(s, p), [...new Set(r.line.map(x => x.t + (x.card || '')))].join('+')]);
    });
    const missed = [...sure.values()].filter(([p, t]) => !(st.winner === p && st.turns === t));
    rows.push([g, st.winner, st.turns, same ? 4 : 1, sure.size, sure.size - missed.length, missed, asked, +slow.toFixed(1), capped]);
  }
  return rows;
}
function sum(rows) {
  const s = k => rows.reduce((a, r) => a + r[k], 0), seats = s(3), miss = rows.flatMap(r => [...new Set(r[6].map(x => x[0]))].map(p => r[1] === p)), lost = miss.filter(x => !x).length, kinds = {}; for (const r of rows) for (const x of r[6]) kinds[x[3]] = (kinds[x[3]] || 0) + 1;
  const pc = x => +(100 * x).toFixed(2), slow = rows.map(r => r[8]).sort((a, b) => a - b);
  return { games: rows.length, seatGames: seats, turnsWithSureWin: s(4), taken: s(5), missedPer100SeatGames: pc((s(4) - s(5)) / seats), seatGamesWithAMiss: miss.length, ofThoseLost: lost, gainAtMost: pc(lost / seats), gainInterval: wilson(lost, seats).map(pc), missedKinds: Object.fromEntries(Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 12)), searches: s(7), slowestMs: slow[slow.length - 1], gaveUp: s(9) };
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 8) todo.push({ a: o.a, b: o.b, seed: o.seed, from: g, to: Math.min(o.range[1], g + 8) });
  const rows = (await pool.run(__filename, todo, o.procs)).flat(), out = { kind: 'wins', id: o.id, a: o.a, b: o.b, seed: o.seed, rows };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(JSON.stringify(sum(rows))); return out;
}
module.exports = { main, sum };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { a: '', b: '', seed: 4000, games: 8, range: null, procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } o.range = o.range || [0, o.games]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
