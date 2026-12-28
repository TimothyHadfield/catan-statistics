// Board map between our engine (js/engine.js, geometry E.G) and the other engine's numbering, for tools/match.
// The other engine is described only by its public numbering facts: tiles in rows of 3-4-5-4-3, corners in zigzag
// rows of 7-9-11-11-9-7 (left to right), roads in the order of their corner pairs, nine fixed harbour corner pairs.
// The turn or mirror image of the board that lays their harbours on ours is searched for; if none fits, the plain
// map is used and `ports` names our road edge under each of their harbours.
'use strict';
const E = require('../../js/engine.js');
const S = Math.sqrt(3) / 2;
const ROWS = [7, 9, 11, 11, 9, 7], HEXROWS = [3, 4, 5, 4, 3];
const PORT_NODES = [[0, 1], [3, 4], [14, 15], [26, 37], [45, 46], [50, 51], [47, 48], [28, 38], [7, 17]];

const nodes = [], hexes = [];
ROWS.forEach((len, j) => {
  for (let i = 0; i < len; i++) {
    const odd = i % 2, top = -4 + 1.5 * j;
    nodes.push({ x: S * (i - (len - 1) / 2), y: j < 3 ? top + (odd ? 0 : 0.5) : top + (odd ? 0.5 : 0) });
  }
});
HEXROWS.forEach((len, j) => { for (let i = 0; i < len; i++) hexes.push({ x: 2 * S * (i - (len - 1) / 2), y: 1.5 * (j - 2) }); });
// their road order: corner rows top to bottom, the roads inside a row, then the ones down to the next row; pairs (low, high)
const edges = [];
{
  let base = 0;
  ROWS.forEach((len, j) => {
    for (let i = 0; i + 1 < len; i++) edges.push([base + i, base + i + 1]);
    for (let i = 0; i < len; i++) { const a = nodes[base + i], b = nodes.findIndex((n, k) => k >= base + len && Math.abs(n.x - a.x) < 1e-6 && Math.abs(n.y - a.y - 1) < 1e-6); if (b >= 0) edges.push([base + i, b]); }
    base += len;
  });
}

const near = (list, p) => list.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 1e-3);
function maps() { // the 12 ways to lay their board on ours
  const out = [];
  for (const flip of [1, -1]) for (let r = 0; r < 6; r++) {
    const a = Math.PI / 3 * r, f = p => { const x = p.x * flip; return { x: x * Math.cos(a) - p.y * Math.sin(a), y: x * Math.sin(a) + p.y * Math.cos(a) }; };
    const v = nodes.map(n => near(E.G.V, f(n))), h = hexes.map(n => near(E.G.HEXES, f(n)));
    const e = edges.map(([p, q]) => E.G.E.findIndex(x => x.v.includes(v[p]) && x.v.includes(v[q])));
    const ports = PORT_NODES.map(([p, q]) => E.G.E.findIndex(x => x.v.includes(v[p]) && x.v.includes(v[q])));
    if ([v, h, e, ports].some(l => l.some(i => i < 0))) throw new Error('board map: a spot has no partner');
    out.push({ flip, r, v, h, e, ports });
  }
  return out;
}
const all = maps(), fit = all.find(m => m.ports.every(e => E.G.portEdges.includes(e)));
const pick = process.env.MATCH_TURN ? +process.env.MATCH_TURN : fit ? all.indexOf(fit) : 0, M = all[pick]; // MATCH_TURN 0-11: another way to lay their board on ours
if (!M) throw new Error('MATCH_TURN 0 to 11');
const inv = (a, n) => { const o = new Array(n).fill(-1); a.forEach((x, i) => { o[x] = i; }); return o; };
module.exports = {
  exact: !!fit, pick, portsShared: Math.max(...all.map(m => m.ports.filter(e => E.G.portEdges.includes(e)).length)), turn: M.r, flip: M.flip,
  v: M.v, h: M.h, e: M.e, ports: M.ports,                                     // theirs -> ours
  vT: inv(M.v, 54), hT: inv(M.h, 19), eT: inv(M.e, 72),                        // ours -> theirs
  edges, nodes: nodes.length, PORT_NODES,
};
if (require.main === module) { console.log(JSON.stringify(module.exports)); console.log('hexVerts agree:', M.h.every((h, i) => { const mine = new Set(E.G.hexVerts[h]); return nodes.every((n, k) => (Math.hypot(n.x - hexes[i].x, n.y - hexes[i].y) < 1.01) === mine.has(M.v[k])); })); }
