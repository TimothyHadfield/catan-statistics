// The Benchmark's yardstick for Master (docs/master-plan.md, C2): four of it on a fixed deal, game by game as tools/bench-baseline.js plays them
// (same deals, steal luck and averages), with the network in C++. A part of deep.yml: { id, kind: 'yard', player: 'own@look16', level: 'master-v5.1',
// deals: 10, n: 100, games: 1000, jobs, minutes }: game g = deal 1 + g % deals, its game floor(g / deals), so every deal grows at the same pace.
//   node tools/own/yard.js --file OUT.js LEVEL BUILD DEALS N DIR [DIR ...]     the data file for the site; refuses a set with a hole
//   node tools/own/yard.js --count DEALS N DIR [DIR ...]                        what is missing
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js'), Y = require('../bench-baseline.js');
function play(m) { const C = require('./teacher.js').player(m.player), r = Y.playOne(1 + m.g % m.deals, Math.floor(m.g / m.deals), m.level, C); return [m.g, r.win, r.vp, r.place, r.turns, r.x, m.keep ? r.actions : 0]; }
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g++) todo.push({ g, player: o.player, level: o.level, deals: o.deals, keep: g < (o.keep || 0) });
  const t0 = Date.now(), part = []; let last = t0; fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true });
  const save = rows => { const out = { kind: 'yard', id: o.id, player: o.player, level: o.level, deals: o.deals, minutes: +((Date.now() - t0) / 60000).toFixed(1), rows }; fs.writeFileSync(o.json, JSON.stringify(out)); return out; };
  const out = save((await pool.run(__filename, todo, o.procs, { minutes: o.minutes, each: r => { part.push(r); if (Date.now() - last > 60000) { last = Date.now(); save(part); } } })).filter(Boolean));
  console.log(`${out.rows.length} of ${todo.length} games in ${out.minutes} minutes`); return out;
}
const under = d => fs.readdirSync(d).flatMap(f => { const q = path.join(d, f); return fs.statSync(q).isDirectory() ? under(q) : /^part-.*\.json$/.test(f) ? [q] : []; });
function read(dirs) { const by = new Map(), ps = dirs.flatMap(under).map(f => JSON.parse(fs.readFileSync(f, 'utf8'))).filter(x => x.kind === 'yard'); for (const x of ps) for (const r of x.rows) { if (by.has(r[0])) throw new Error('a game twice: ' + r[0]); by.set(r[0], r); } if (new Set(ps.map(x => x.level + x.player.replace(/:.*/, '') + x.deals)).size > 1) throw new Error('different yardsticks'); return { by, level: ps[0] && ps[0].level, minutes: ps.reduce((a, x) => a + x.minutes, 0) }; }
const holes = (by, deals, n) => Array.from({ length: deals * n }, (_, g) => g).filter(g => !by.has(g));
function data(dirs, level, build, deals, n, made) {
  const { by, level: is, minutes } = read(dirs), miss = holes(by, deals, n); if (is !== level) throw new Error('this is ' + is); if (miss.length) throw new Error(miss.length + ' games are missing, the first is ' + miss[0]); const out = {};
  for (let d = 1; d <= deals; d++) out[d] = Y.average(Array.from({ length: n }, (_, k) => by.get(k * deals + d - 1)).map(([, win, vp, place, turns, x]) => ({ win, vp, place, turns, x })));
  return Y.fileText(level, { build, n, made, deals: out }, 'node tools/own/yard.js --file', `GitHub Actions, ${minutes.toFixed(0)} job-min`);
}
module.exports = { play, main, data, read, holes };
if (require.main === module) {
  const v = process.argv.slice(3);
  if (pool.child()) pool.serve(play);
  else if (process.argv[2] === '--count') { const m = holes(read(v.slice(2)).by, +v[0], +v[1]); console.log(m.length ? `${m.length} missing: ${m.slice(0, 20).join(' ')}` : 'complete'); }
  else if (process.argv[2] === '--file') { fs.writeFileSync(v[0], data(v.slice(5), v[1], v[2], +v[3], +v[4], new Date().toISOString().slice(0, 10))); console.log('wrote ' + v[0]); }
  else throw new Error('see the top of this file');
}
