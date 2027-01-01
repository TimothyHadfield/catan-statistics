// Islands or Cities and Knights alone, and the base game, must play as before the two could be mixed, move for move.
// The sums in x-mix-alone.json were taken from the code of 2026-12-29, before that change:
//   node tests/x-mix-alone.test.js record            (only after a change that is meant to change the rules)
//   node tests/x-mix-alone.test.js hard <file>       the same with Hard, for a one-time comparison of two versions
// Hard is left out here: its nets may be replaced at any time.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const K = require('./x-base-kit.cjs');
require('../js/x/sea.js'); require('../js/x/sea-ai.js'); require('../js/x/ck.js'); require('../js/x/ck-ai.js');
const FILE = path.join(__dirname, 'x-mix-alone.json'), LV = ['easy', 'medium', 'medium', 'easy', 'medium', 'medium'];
const sea = scenario => ({ x: { sea: { scenario } } }), ck = { vp: 13, x: { ck: {} } };

const GAMES = [];
for (const n of [3, 4, 5, 6]) {
  const maps = ['shores', 'four', 'fog', 'desert', 'world'].concat(n < 5 ? ['tribe', 'cloth', 'wonders', 'pirates'] : []);
  maps.forEach((m, i) => { GAMES.push(['sea ' + m, 'random', n, sea(m), 100 * n + i]); GAMES.push(['sea ' + m, 'computers', n, sea(m), 200 * n + i]); });
  for (const s of [1, 2]) { GAMES.push(['ck', 'random', n, ck, 300 * n + s]); GAMES.push(['ck', 'computers', n, ck, 400 * n + s]); }
  GAMES.push(['base', 'computers', n, {}, 500 * n]);
}
function sumOf([, how, n, rules, seed], levels) {
  const h = crypto.createHash('sha1'); let seen = 0;
  const o = { rules, n, seed, levels: levels || LV.slice(0, n), check(st) { for (const e of st.log) if (e.n > seen) { seen = e.n; h.update(JSON.stringify(e)); } h.update(JSON.stringify([st.phase, st.turn, st.players.map(P => P.res)])); } };
  const r = how === 'random' ? K.playRandom(Object.assign(o, { maxMoves: 40000 })) : K.playComputers(o);
  h.update(JSON.stringify(Object.assign(K.copy(r.st), { rec: undefined }))); /* rec = counters newer than the sums */ return `${r.moves} ${h.digest('hex')}`;
}
const name = g => `${g[0]}, ${g[2]} players, ${g[1]}, seed ${g[4]}`;

const cmd = process.argv[2];
if (cmd === 'record') { const o = {}; for (const g of GAMES) o[name(g)] = sumOf(g); fs.writeFileSync(FILE, JSON.stringify(o, null, 1) + '\n'); console.log(Object.keys(o).length, 'games recorded'); }
else if (cmd === 'hard') { const o = {}; for (const g of GAMES) if (g[1] === 'computers' && g[2] < 5 && g[0] !== 'base') o[name(g)] = sumOf(g, Array(g[2]).fill('hard')); fs.writeFileSync(process.argv[3], JSON.stringify(o, null, 1) + '\n'); console.log(Object.keys(o).length, 'games with Hard'); }
else {
  const test = require('node:test'), assert = require('node:assert'), was = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  for (const key of ['base', 'sea', 'ck']) test(`${key} alone plays as before, move for move`, () => {
    const L = GAMES.filter(g => g[0].startsWith(key)); assert.ok(L.length >= 4);
    for (const g of L) assert.strictEqual(sumOf(g), was[name(g)], name(g));
  });
}
