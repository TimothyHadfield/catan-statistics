// Does a newer engine (and the computers' files beside it) play the same games? Whole games from the same seeds with the files of another commit
// and with this checkout's, compared move for move and by the final table (docs/master-plan.md, A6: the open table).
//   part of .github/deep-run.json: { id, kind: 'same', old: '<full sha>', players: [..four names..], seed, games, minutes, jobs: 1, table }   (tools/own/deep-part.js)
//   planted: true = this checkout's side plays by the rule Trading 'open' and the other by none, so every game must come out as different
'use strict';
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process'), pool = require('./pool.js'), HERE = path.join(__dirname, '../..');
function play(m) { // one game with the files of m.root
  const T = require(path.join(m.root, 'tools/own/teacher.js')), moves = [], t0 = Date.now();
  const st = T.table(m.players.map(T.player), m.seed, 'ours', null, (s, p, a) => moves.push(p + ' ' + JSON.stringify(a)), m.rules); return { moves, end: JSON.stringify({ ...st, rec: undefined }) /* the record for the Stats sheet, new in engine 18: counts only, no rule reads it */, winner: st.winner, seconds: Math.round((Date.now() - t0) / 1000) };
}
function compare(a, b) { let i = 0; while (i < a.moves.length && i < b.moves.length && a.moves[i] === b.moves[i]) i++; return { moves: a.moves.length, differsAt: i === a.moves.length && i === b.moves.length ? -1 : i, old: a.moves[i], now: b.moves[i], table: a.end === b.end }; }
async function main(o) {
  const git = (...a) => execFileSync('git', a, { cwd: HERE, stdio: 'inherit' }), old = path.join(HERE, '..', 'old-engine');
  if (!fs.existsSync(old)) { git('fetch', '--depth', '1', 'origin', o.old); git('worktree', 'add', '--detach', old, o.old); if (process.env.OWN_NATIVE) execFileSync('bash', ['tools/own/native/build.sh'], { cwd: old, stdio: 'inherit' }); }
  const n = (o.table && o.table.players) || 4, rules = o.table && o.table.rules, todo = []; for (let g = o.range[0]; g < o.range[1]; g++) for (const root of [old, HERE]) todo.push({ root, players: Array.from({ length: n }, (_, i) => o.players[(i + g) % o.players.length]), seed: (o.seed * 100003 + g) >>> 0, rules: o.planted && root === HERE ? { ...rules, trade: 'open' } : rules });
  const r = await pool.run(__filename, todo, o.procs, { minutes: o.minutes }), rows = []; for (let i = 0; i < r.length; i += 2) if (r[i] && r[i + 1]) rows.push(compare(r[i], r[i + 1]));
  const out = { kind: 'same', id: o.id, games: rows.length, wanted: todo.length / 2, moves: rows.reduce((a, x) => a + x.moves, 0), sameMoves: rows.filter(x => x.differsAt < 0).length, sameTable: rows.filter(x => x.table).length, seconds: r.filter(Boolean).reduce((a, x) => a + x.seconds, 0), rows: rows.map(x => [x.moves, x.differsAt, x.table ? 1 : 0, x.old, x.now]) };
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(out)); const good = out.games === out.wanted && (o.planted ? out.sameMoves === 0 : out.sameMoves === out.games && out.sameTable === out.games); console.log(JSON.stringify({ ...out, rows: undefined, first: out.rows.find(x => x[1] >= 0) }), good ? 'AS WANTED' : 'NOT AS WANTED'); if (!good) process.exitCode = 1; return out;
}
module.exports = { play, compare, main };
if (pool.child()) pool.serve(play);
