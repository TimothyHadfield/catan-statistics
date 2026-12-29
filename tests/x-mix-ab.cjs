// Islands + Cities and Knights: is one version of the computers stronger than another?
//   node tests/x-mix-ab.cjs <n> <from> <count> <level> <version> <other version>
// One seat plays <version>, the others <other version>. A version is a git revision, or a name of V: the files as they are
// here with some text replaced. The last line is JSON: wins of games, turns, moves that were refused.
'use strict';
const path = require('node:path'), W = path.join(__dirname, '..') + path.sep, { execFileSync } = require('node:child_process'), Module = require('node:module'), fs = require('node:fs');
const K = require('./x-base-kit.cjs'), { E, CG } = K; require('../js/x/sea.js'); require('../js/x/ck.js');
const SEAVAL = 's + 0.7 * (b1 + 0.45 * b2)', REST = ['> 1 && !SEA(st) ? next()', '> 1 ? next()'];
const V = {
  now: [],
  hand: [["lvl === 'hard' && NET &&", "lvl === 'hard' && NET && !SEA(st) &&"], ["=== 'hard') { if", "=== 'hard' && !st.x.ck) { if", 'sea-ai'], ["(lvl === 'hard' && SEA(st)) ||", '']], // Hard without the nets
  plan: [["=== 'hard') { if", "=== 'hard' && !st.x.ck) { if", 'sea-ai']], // Hard: the net of Cities and Knights, then Islands' plan by hand
  blind: [['I.each * I.got[q].length', '0'], ['I.ship[e] >= 0 ? I.ship[e] : g.eOwner[e]', 'g.eOwner[e]']], // that net without ships and island points
  setup: [["(lvl === 'hard' && SEA(st)) ||", '']], // Hard's second town by hand
  split: [['if (SEA(g)) s += seaVal(g, p, A, left) - (parts.grow || 0);', ''], ["if (SEA(g) && E.left(g, p, 'sea.ship') > 0)", 'if (false)'], REST], // ships only by Islands' computer
  rest: [REST], // ships in the search, and what is left over for Islands' computer
  low: [[SEAVAL, 's + 0.45 * (b1 + 0.45 * b2)']], high: [[SEAVAL, 's + 0.9 * (b1 + 0.45 * b2)']], one: [[SEAVAL, 's + 0.7 * (b1 + 0.2 * b2)']],
};
const [n, from, count] = process.argv.slice(2, 5).map(Number), [level, va, vb] = process.argv.slice(5, 8);
function get(v) {
  for (const f of ['sea-ai', 'ck-ai']) {
    let src = V[v] ? fs.readFileSync(W + `js/x/${f}.js`, 'utf8') : execFileSync('git', ['-C', W, 'show', `${v}:js/x/${f}.js`], { encoding: 'utf8', maxBuffer: 1e8 });
    for (const [a, b, file] of V[v] || []) if ((file || 'ck-ai') === f) { if (!src.includes(a)) throw new Error('not found: ' + a); src = src.replace(a, () => b); }
    const name = W + `js/x/ab-${v.replace(/\W/g, '')}-${f}.js`, m = new Module(name); m.filename = name; m.paths = []; m._compile(src, name);
  }
  return { sea: E.X.ais.sea, ck: E.X.ais.ck };
}
const A = get(va), B = get(vb), MAPS = ['shores', 'desert', 'four', 'world', 'fog'], bot = CG.game.bot, why = {}, turns = []; let win = 0, points = 0;
for (let i = 0; i < count; i++) {
  const g = from + i, me = g % n;
  CG.game.bot = (c, p, r) => { const Q = p === me ? A : B; E.X.ais.sea = Q.sea; E.X.ais.ck = Q.ck; const was = CG.refused.n, m = bot(c, p, r); if (CG.refused.n > was) { const L = CG.refused.last, k = `${p === me ? va : vb} ${L.key} ${L.move && L.move.t} ${L.why}`; why[k] = (why[k] || 0) + 1; } return m; };
  const { st } = K.playComputers({ rules: { x: { sea: { scenario: MAPS[Math.floor(g / n) % 5], mixed: g % 3 === 2 }, ck: {} }, first: Math.floor(g / 2) % n }, n, seed: 90000 + g, levels: Array(n).fill(level), check() {} });
  if (st.winner === me) win++; turns.push(st.turns); points += E.vp(st, me); if (i % 20 === 19) console.log(`${i + 1}: ${win}`);
}
turns.sort((a, b) => a - b);
console.log(JSON.stringify({ level, n, a: va, b: vb, win, games: count, median: turns[count >> 1], max: turns[count - 1], points: +(points / count).toFixed(1), refused: why }));
