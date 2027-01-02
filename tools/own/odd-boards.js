// Boards no real game would have (docs/big-look-plan.md; Tim, 12-30: "no ports, or all sheep ports, or 4 rock next to each other").
// Each is a random board of the site, changed in one way only, so the same seed always gives the same board:
//   noports     no harbour anywhere: every bank trade is 4 for 1
//   sheepports  all nine harbours are 2 for 1 sheep
//   rocks       four ore tiles in one clump, touching each other (the game has three; one other tile becomes ore); numbers stay where they were
'use strict';
const E = require('../../js/engine.js'), { mulberry } = require('../../tests/arena.js');
const ODD = ['noports', 'sheepports', 'rocks'], ORE = 4, SHEEP = 2;
const four = Array.from({ length: 4 }, () => ({}));

/** Four tiles that hang together, none of them the desert. */
function clump(res, adj, rng) {
  for (;;) {
    const c = [Math.floor(rng() * res.length)]; if (res[c[0]] < 0) continue;
    while (c.length < 4) { const next = [...new Set(c.flatMap(h => adj[h]))].filter(h => res[h] >= 0 && !c.includes(h)); if (!next.length) break; c.push(next[Math.floor(rng() * next.length)]); }
    if (c.length === 4) return c;
  }
}
function rocks(res, adj, rng) {
  const out = res.slice(), c = clump(res, adj, rng), have = out.map((r, h) => (r === ORE ? h : -1)).filter(h => h >= 0 && !c.includes(h)), want = c.filter(h => out[h] !== ORE);
  for (const h of want) { const from = have.pop(); if (from !== undefined) out[from] = out[h]; out[h] = ORE; } // swapped with an ore tile outside; the fourth one takes the tile's place
  return out;
}
/** What newGame gets for this board: { layout }, and the harbours afterwards (strip). */
function layout(kind, seed) {
  if (!ODD.includes(kind)) throw new Error('no such odd board: ' + kind);
  const st = E.newGame(four, {}, seed), types = st.ports.map(p => p.type), adj = E.geo(st).hexAdj;
  return { res: kind === 'rocks' ? rocks(st.hexRes, adj, mulberry(seed ^ 0x0dd)) : st.hexRes.slice(), nums: st.hexNum.slice(), ports: kind === 'sheepports' ? types.map(() => 'sheep') : types };
}
/** A table's rules with "odd" in them -> the rules the engine knows, and the change after the deal. */
function deal(rules, seed) {
  const { odd, ...known } = rules || {}; if (!odd) return { rules: known, after: st => st };
  return { rules: { ...known, layout: layout(odd, seed) }, after: st => (odd === 'noports' ? { ...st, ports: [] } : st) };
}
module.exports = { ODD, ORE, SHEEP, layout, deal };
