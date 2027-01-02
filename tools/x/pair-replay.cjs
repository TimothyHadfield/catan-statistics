// A fixed set of games of Seafarers + Cities & Knights together, all Hard with the embedded net, as one fingerprint: the same before and after a merge means move for move the same.
//   node tools/x/pair-replay.cjs [folder of another checkout] [net.json: is the embedded net exactly this one?]
'use strict';
const T0 = Date.now(); Date.now = () => T0; // the computer has a clock per move: on a busy laptop it cut searches short and changed the fingerprint (01-01-2027)
const path = require('path'), fs = require('fs'), crypto = require('crypto'), R = path.resolve(process.argv[2] || path.join(__dirname, '../..')), q = f => require(path.join(R, f));
const E = q('js/engine.js'); q('js/ai.js'); const CG = q('js/adapter.js'); for (const f of ['sea', 'ck', 'sea-ai', 'ck-ai']) q(`js/x/${f}.js`);
const rng = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
if (process.argv[3]) {
  const o = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), L = /^ {2}const TRAINED_PAIR = \{ nf: (\d+), h: \[([\d,]+)\], b: '([^']+)' \};$/m.exec(fs.readFileSync(path.join(R, 'js/x/ck-ai.js'), 'utf8')), b = Buffer.from(L[3], 'base64');
  let d = Math.abs(b.length / 2 - o.w.length); o.w.forEach((w, i) => { if (b.readInt16LE(2 * i) !== w) d++; }); console.log(`embedded net: ${L[1]} inputs, ${L[2]}, ${b.length / 2} weights, ${d} different from ${path.basename(process.argv[3])}`); if (d || +L[1] !== o.nf || L[2] !== String(o.h)) process.exitCode = 1;
}
const all = crypto.createHash('sha256'); let moves = 0;
['shores', 'desert', 'four', 'world', 'fog', 'shores', 'desert', 'four', 'world', 'fog'].forEach((scenario, i) => {
  const n = 3 + (i % 4), h = crypto.createHash('sha256'); let st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), { x: { sea: { scenario, mixed: i % 2 > 0 }, ck: {} } }, 8800 + i), k = 0;
  while (st.phase !== 'over') { const L = E.actors(st), p = L[k++ % L.length], m = CG.game.bot({ state: st }, p, rng(i * 1e5 + k)); h.update(p + JSON.stringify(m)); st = E.apply(st, p, m); }
  const x = h.digest('hex').slice(0, 12); all.update(x); moves += k; console.log(scenario, n, 'players', k, 'moves, winner', st.winner, x);
});
console.log('all', moves, 'moves', all.digest('hex').slice(0, 16), 'refused', CG.refused.n);
