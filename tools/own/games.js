// One player against three of another (docs/own-net-plan.md: the first check, the memory test, bars A and B).
//   node tools/own/games.js --a own:net.bin --b gs --ports ours --seed 2001 --games 2000 [--range 0 500] [--procs 4] --json out.json
//   [--minutes 300: hands out no more boards after that time] [--step 4: games a piece]
// Players as in tools/own/teacher.js. Boards, dice and seat turns are numbered as in tools/match/match.js: board floor(g/4) of the
// seed is played four times, a's seat moving on each time. Saved every minute.
// Another table (from deep-part.js): table = { players: 3, rules: { ... } }. With three players a board is played three times.
'use strict';
const fs = require('fs'), path = require('path');
const pool = require('./pool.js'), { note } = require('./look-kinds.js'), { wilson } = require('../../tests/arena.js');

// what a look-ahead player counted in this piece only
const since = (x, y) => (typeof x === 'number' ? x - (y || 0) : Array.isArray(x) ? x.map((v, i) => v - ((y || [])[i] || 0)) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, since(v, (y || {})[k])])));
const seatsOf = x => (x.table && x.table.players) || 4;
function play(m) {
  const T = require('./teacher.js'), E = require('../../js/engine.js'), a = T.player(m.a), b = T.player(m.b), rows = [], was = a.stats && JSON.parse(JSON.stringify(a.stats)), t0 = Date.now();
  const n = seatsOf(m), rules = (m.table || {}).rules; if (rules && rules.trade && !E.asking) throw new Error('this branch\'s engine does not know the rule "Trading"'); // it would be ignored in silence
  for (let g = m.from; g < m.to; g++) {
    const seat = g % n, looks = [], all = a.options && a.options.plans && a.options.plans.all, hater = /robber-hater/.test(m.a), extra = all ? q => (q === seat ? { look: x => looks.push(note(x, all.c)), ...(a.want ? { want: a.want(m.seed * 1000003 + g) } : {}) } : {}) : hater ? q => (q === seat ? { target: (seat + 1) % n } : {}) : null; // it goes for the seat after its own, as arena.js --target 1
    const st = T.table(Array.from({ length: n }, (_, q) => (q === seat ? a : b)), (m.seed * 100003 + Math.floor(g / n)) >>> 0, m.ports, extra, null, rules), s = st.stats[seat];
    rows.push([g, st.winner === seat ? 1 : 0, st.winner, E.vp(st, seat), st.turns, s.deal, s.offer, E.sum(s.got), s.spent]); if (all) rows[rows.length - 1][10] = looks; // [9] = the piece's counts (below), [10] = every look (look-kinds.js)
  }
  if (was) rows[0][9] = { ...since(a.stats, was), most: a.stats.most, seconds: (Date.now() - t0) / 1000 };
  return rows;
}
// wins, 95% interval (Wilson, as the bars were always read) and the margin when a board's four games (three with three players) count as one draw
function sum(rows, seats = 4) {
  const n = rows.length, w = rows.reduce((x, r) => x + r[1], 0), by = {}, avg = i => +(rows.reduce((x, r) => x + r[i], 0) / n).toFixed(2); for (const r of rows) { const k = Math.floor(r[0] / seats); (by[k] = by[k] || [0, 0]); by[k][0] += r[1]; by[k][1]++; }
  const B = Object.values(by), m = w / n, se = Math.sqrt(B.reduce((x, [a, c]) => x + (a - m * c) ** 2, 0)) / n, pc = x => +(100 * x).toFixed(2), [lo, hi] = wilson(w, n);
  const out = { games: n, wins: w, winRate: pc(m), low: pc(lo), high: pc(hi), marginByBoard: pc(1.96 * se), bySeat: Array.from({ length: seats }, (_, q) => { const l = rows.filter(r => r[0] % seats === q); return pc(l.reduce((x, r) => x + r[1], 0) / Math.max(1, l.length)); }), points: avg(3), turns: avg(4), deals: avg(5), offers: avg(6), cardsGot: avg(7), cardsSpent: avg(8) };
  const L = rows.filter(r => r[9]).map(r => r[9]); if (L.length) { const add = k => L.reduce((x, r) => x + r[k], 0), K = {}; for (const r of L) for (const k in r.kinds) K[k] = (K[k] || [0, 0, 0]).map((v, i) => v + r.kinds[k][i]);
    out.look = { questionsAGame: +(add('calls') / n).toFixed(0), secondsAGame: +(add('seconds') / n).toFixed(1), mostInAMove: Math.max(...L.map(r => r.most)), overTheLookLimit: +((add('capped') || 0) / n).toFixed(3), kinds: Object.fromEntries(Object.entries(K).map(([k, [a, c, q]]) => [k, { aGame: +(a / n).toFixed(2), changed: pc(c / a), questions: Math.round(q / a) }])) }; }
  return out;
}
// a against b beside x against b on the same boards and seats: the difference in win points, interval by board (four games = one draw)
function paired(rows, base, seats = 4) {
  const w = new Map(base.map(r => [r[0], r[1]])), by = {}; let n = 0, d = 0; for (const r of rows) if (w.has(r[0])) { const x = r[1] - w.get(r[0]), k = Math.floor(r[0] / seats); (by[k] = by[k] || [0, 0]); by[k][0] += x; by[k][1]++; n++; d += x; }
  const m = d / n, se = Math.sqrt(Object.values(by).reduce((a, [x, c]) => a + (x - m * c) ** 2, 0)) / n, pc = x => +(100 * x).toFixed(2); return { games: n, difference: pc(m), low: pc(m - 1.96 * se), high: pc(m + 1.96 * se) };
}
async function main(o) {
  const todo = [], step = o.step || 8; for (let g = o.range[0]; g < o.range[1]; g += step) todo.push({ a: o.a, b: o.b, ports: o.ports, seed: o.seed, table: o.table, from: g, to: Math.min(o.range[1], g + step) });
  const t0 = Date.now(), part = []; let last = t0; if (o.json) fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true });
  const save = rows => { const out = { kind: 'games', id: o.id, a: o.a, b: o.b, ports: o.ports, seed: o.seed, table: o.table, minutes: +((Date.now() - t0) / 60000).toFixed(1), rows }; if (o.json) fs.writeFileSync(o.json, JSON.stringify(out)); return out; };
  const each = r => { part.push(...r); if (Date.now() - last > 60000) { last = Date.now(); save(part); } };
  const rows = (await pool.run(__filename, todo, o.procs, { minutes: o.minutes, each })).filter(Boolean).flat(), out = save(rows); if (rows.length) console.log(JSON.stringify(o.sealed ? { games: rows.length, minutes: out.minutes } : { ...sum(rows, seatsOf(o)), minutes: out.minutes })); return out;
}
module.exports = { play, sum, paired, main, seatsOf };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { a: '', b: '', ports: 'ours', seed: 2000, games: 8, range: null, procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } o.range = o.range || [0, o.games]; main(o).catch(e => { console.error(e); process.exit(1); }); }
}
