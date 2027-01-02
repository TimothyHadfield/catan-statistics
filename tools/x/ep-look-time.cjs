// How long the made-up games of ep-look.cjs take, one core, without any look in the games themselves:
//   node tools/x/ep-look-time.cjs [--n 4] [--movers old,step,light,mid,full] [--seed 930] [--every 9]
// Hard plays one game per scenario; at every 9th decision of a turn its table is made up twice and played on for one round by each mover.
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '../..'), E = require(path.join(ROOT, 'js/engine.js')), K = require('./kits.cjs'), { mulberry } = require(path.join(ROOT, 'tests/x-base-kit.cjs')), { make } = require('./ep-look.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, now = () => Number(process.hrtime.bigint()) / 1e6;
const KIT = K.kits.ep, movers = arg('movers', 'old,step,light,mid,full').split(','), seed = +arg('seed', 930), every = +arg('every', 9), LOOK = Object.fromEntries(movers.map(m => [m, make({ mover: m })])), hard = LOOK[movers[0]].hard;
for (const n of arg('n', '4').split(',').map(Number)) for (const scen of K.scensFor(n)) {
  const G = KIT.game({ g: 0, n, seed, scen }), rng = mulberry(seed * 31 + n), R = Object.fromEntries(movers.map(m => [m, { ms: 0, k: 0, steps: 0, broken: 0, v: 0 }])); let st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'P' + k, kind: 'cpu', level: 'hard' })), Object.assign({ first: G.first }, G.rules), seed * 977 + n), main = 0, hm = 0, hk = 0, deal = 0, dk = 0; st.stats = null;
  while (st.phase !== 'over') {
    const p = E.actors(st)[0], t = now(), a = hard.choose(() => null, st, p, rng); hm += now() - t; hk++;
    if ((st.phase === 'main' || st.phase === 'ep.move') && ++main % every === 0) {
      const g = hard.look(st, p);
      for (let w = 0; w < 2; w++) { const t1 = now(), W = LOOK[movers[0]].world(g, p, rng), s1 = Math.floor(rng() * 1e9); deal += now() - t1; dk++; for (const m of movers) { const L = LOOK[m], c0 = L.stats.steps, b0 = L.stats.broken, t2 = now(); R[m].v += L.playout(W, p, [], 1, s1); R[m].ms += now() - t2; R[m].k++; R[m].steps += L.stats.steps - c0; R[m].broken += L.stats.broken - b0; } }
    }
    st = E.apply(st, p, a);
  }
  console.log(`n=${n} ${scen} turns ${String(st.turns).padStart(3)}, Hard ${(hm / hk).toFixed(1)} ms/move ${(hm / st.turns).toFixed(0)} ms/turn, deal ${(deal / dk).toFixed(2)} ms | ` + movers.map(m => `${m}: ${(R[m].ms / R[m].k).toFixed(1)} ms/round, ${(R[m].steps / R[m].k).toFixed(0)} moves, mean ${(R[m].v / R[m].k).toFixed(3)}, broken ${R[m].broken}`).join(' | '));
}
for (const m of movers) if (LOOK[m].stats.why) console.log(m, LOOK[m].stats.why);
