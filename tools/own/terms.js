// Could Good Settler's view of exact offers label asks (docs/own-wide-plan.md)? In games of four Good Settlers, whenever one is asked
// about an offer it can pay, the same cards are asked for again at 25 other prices: 1 or 2 of a kind, or one each of two kinds. An ask
// answered well needs yes-odds that rise with the price and tell the kinds apart. Its memory is put back after every extra question.
//   node tools/own/terms.js --seed 3015 --range 0 200 --procs 4 --json out.json
'use strict';
const fs = require('fs'), path = require('path'), pool = require('./pool.js'), N = require('../../js/own/own-encode.js');
const KEYS = ['asked', 'pairs', 'twoBetter', 'sums', 'bothBetter', 'someYes', 'allYes', 'mixed', 'bestIsTwo', 'range'];

function play(m) {
  const T = require('./teacher.js'), brain = T.teacher(T.gs()), p = T.player('gs'), x = Object.fromEntries(KEYS.map(k => [k, 0]));
  for (let g = m.from; g < m.to; g++) T.table([p, p, p, p], (m.seed * 100003 + g) >>> 0, 'ours', q => { const c = { memory: new Map(), trace: t => {
    if (!t.sit.answering || t.legal.length < 2) return;
    const A = N.idsOf(t.vw), k = 'gsh:' + t.me, h = c.memory.get(k), get = t.sit.offer.get, kinds = [0, 1, 2, 3, 4].filter(r => !get[r]); if (kinds.length < 2) return;
    const odds = cards => { const give = N.none(); for (const r of cards) give[r]++; const r = brain.ask(t.vw, t.me, { ...t.sit, offer: { ...t.sit.offer, give } }, t.notes, c); c.memory.set(k, h); return r.logits[A.yes] - r.logits[A.no]; };
    const one = kinds.map(r => odds([r])), two = kinds.map(r => odds([r, r])), all = [...one, ...two]; x.asked++;
    kinds.forEach((_, i) => { x.pairs++; if (two[i] > one[i]) x.twoBetter++; for (let j = i + 1; j < kinds.length; j++) { const b = odds([kinds[i], kinds[j]]); x.sums++; if (b > Math.max(one[i], one[j])) x.bothBetter++; } });
    if (one.some(v => v > 0)) x.someYes++; if (one.every(v => v > 0)) x.allYes++; if (one.some(v => v > 0) && one.some(v => v <= 0)) x.mixed++; if (Math.max(...two) >= Math.max(...one)) x.bestIsTwo++; x.range += Math.max(...one) - Math.min(...one);
  } }; return c; });
  return x;
}
const add = (a, b) => { for (const k of KEYS) a[k] = (a[k] || 0) + b[k]; return a; };
function table(x) {
  const pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(1) + '%';
  return `${x.asked} offers it could pay, each at other prices for the same cards:\n\n| | |\n|---|---|\n| two of a kind liked better than one of it | ${pc(x.twoBetter, x.pairs)} |\n| one each of two kinds liked better than either alone | ${pc(x.bothBetter, x.sums)} |\n| says yes to at least one single-card price | ${pc(x.someYes, x.asked)} |\n| to every single-card price | ${pc(x.allYes, x.asked)} |\n| to some and not to others | ${pc(x.mixed, x.asked)} |\n| log-odds between the best and the worst single card, average | ${(x.range / Math.max(1, x.asked)).toFixed(2)} |\n`;
}
async function main(o) {
  const todo = []; for (let g = o.range[0]; g < o.range[1]; g += 4) todo.push({ seed: o.seed, from: g, to: Math.min(o.range[1], g + 4) });
  const x = (await pool.run(__filename, todo, o.procs)).reduce(add, {}), out = { kind: 'terms', id: o.id, seed: o.seed, games: o.range[1] - o.range[0], ...x };
  if (o.json) { fs.mkdirSync(path.dirname(path.resolve(o.json)), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out)); } return out;
}
module.exports = { play, add, table, main };
if (require.main === module) {
  if (pool.child()) pool.serve(play);
  else { const o = { seed: 3015, range: [0, 4], procs: 2, json: null }, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { const k = v[i].slice(2); if (k === 'range') o.range = [+v[++i], +v[++i]]; else o[k] = /^\d+$/.test(v[i + 1]) ? +v[++i] : v[++i]; } main(o).then(r => console.log(table(r))).catch(e => { console.error(e); process.exit(1); }); }
}
