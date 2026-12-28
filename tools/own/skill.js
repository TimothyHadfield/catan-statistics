// Good Settler (or our net) in the setting of the "By skill level" chart (tools/skill-data.js): one against three Hard, the same
// boards, dice and seats, so every number compares with js/skill-data.js. Step 0a of docs/own-net-plan.md. Nothing goes on the site.
//   node tools/own/skill.js --who gs --range 0 2000 --procs 4 --json out.json          --who v4.2-check = an own level, must equal the chart's
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js');
const E = require('../../js/engine.js'), AI = require('../../js/ai.js'), K = require('../skill-data.js'), { mulberry } = require('../../tests/arena.js');

function playGame(C, g) { // = playGame of tools/skill-data.js with a player given
  const n = 4, seat = g % n, r = mulberry(K.SEED + g * 7919), seed = Math.floor(r() * 4294967296) || 1, dice = Math.floor(r() * 4294967296) || 1;
  let st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind: 'cpu', level: i === seat ? C.level : 'hard' })), { board: 'random', vp: 10, diceSeed: dice }, seed);
  const rngs = Array.from({ length: n }, (_, i) => mulberry(seed * 31 + i * 7919 + 5)), ctx = { memory: new Map(), key: 'g' }, w = K.watching(); let open = null, moves = 0;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], a = p === seat ? C.choose(st, p, rngs[p], ctx) : AI.choose(st, p, rngs[p]), was = { n, turns: st.turns, logN: st.logN, players: st.players, vOwner: st.vOwner.slice(), vLevel: st.vLevel.slice(), longest: { ...st.longest }, army: { ...st.army } };
    st = E.apply(st, p, a); K.watch(w, was, st, seat); if (C.observe) C.observe(st, seat, ctx); if (!open && st.phase !== 'setup') open = K.opening(st, seat);
    if (++moves > 60000) throw new Error('stuck: game ' + g);
  }
  return K.measure(st, seat, open, w);
}
const who = id => (K.LEVELS.includes(id) ? K.computer(id) : require('./teacher.js').player(id));
function table(rows, id) { // next to every level of the chart
  const D = require('../../js/skill-data.js').levels, all = { ...D, [id]: K.row(rows) }, ids = Object.keys(all), f = (k, [m, e]) => (K.PCT.includes(k) ? `${(m * 100).toFixed(1)}±${(e * 100).toFixed(1)}` : `${m.toFixed(2)}±${e.toFixed(2)}`);
  return `| measure | ${ids.join(' | ')} |\n|${'---|'.repeat(ids.length + 1)}\n` + K.KEYS.map(k => `| ${k} | ${ids.map(i => f(k, all[i][k])).join(' | ')} |`).join('\n') + '\n';
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 10) todo.push({ who: o.who, from: g, to: Math.min(o.range[1], g + 10) });
  const rows = (await pool.run(__filename, todo, o.procs)).flat(), out = { kind: 'skill', id: o.id, who: o.who, seed: K.SEED, rows };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } console.log(rows.length + ' games'); return out;
}
module.exports = { table, main, playGame };
if (require.main === module) {
  if (pool.child()) pool.serve(m => { const C = who(m.who), r = []; for (let g = m.from; g < m.to; g++) r.push(K.toRow(playGame(C, g))); return r; });
  else { const o = { who: 'gs', range: [0, 20], procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } main(o).then(r => console.log(table(r.rows, o.who))).catch(e => { console.error(e); process.exit(1); }); }
}
