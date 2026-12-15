// Exploiter bot (test-only, Expert plan phase 0): frozen Hard with one habit, ROBBER-HATER.
// Every time it moves the robber (a 7 or a knight) it puts it on the target seat's best tile it may use
// (most of the target's production there, least of its own) and steals from the target. The target is a
// seat given by the table config: tests/arena.js passes ctx.target (the seat of table entry --target,
// later the Expert seat). If no allowed tile touches the target, or no target is given, it plays like Hard.
// Everything else is frozen Hard.
'use strict';
const E = require('../../js/engine.js');
const H = require('../hard-2026-12.js');

function hateRobber(st, p, t) {
  const g = E.geo(st), w = H.weights(st, 'hard');
  let best = null, bs = -1e9;
  for (const h of E.robberHexes(st, p)) {
    if (!g.hexVerts[h].some(v => st.vOwner[v] === t)) continue;
    const r = st.hexRes[h], pv = r < 0 ? 0 : E.pips(st.hexNum[h]) * w[r];
    let s = 0.01; // a target tile with nothing on it still beats no target tile
    for (const v of g.hexVerts[h]) { const o = st.vOwner[v]; if (o === t) s += pv * st.vLevel[v]; else if (o === p) s -= 3 * pv * st.vLevel[v]; }
    const vs = E.victims(st, p, h);
    if (vs.includes(t)) s += 100; // the steal from the target comes first (it has cards)
    const from = vs.includes(t) ? t : vs.length ? vs.slice().sort((a, b) => E.publicVP(st, b) - E.publicVP(st, a))[0] : -1;
    if (s > bs) { bs = s; best = { t: 'robber', h, from }; }
  }
  return best;
}

function choose(st, p, rng, ctx) {
  const t = ctx && Number.isInteger(ctx.target) ? ctx.target : -1;
  if (st.phase === 'robber' && st.turn === p && t >= 0 && t !== p) { const a = hateRobber(st, p, t); if (a) return a; }
  return H.choose(st, p, rng);
}

module.exports = { choose, bot: 'robber-hater' };
