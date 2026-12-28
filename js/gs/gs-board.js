// Board numbering for the Good Settler player: its corners, roads and tiles, and which of ours each one is. Worked out from
// plain numbering facts (tiles in rows of 3-4-5-4-3, corners in zigzag rows of 7-9-11-11-9-7, roads in the order of their
// corner pairs), the same way as tools/match/map.js; tests/gs-web.test.js checks that the two agree.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const S = Math.sqrt(3) / 2, ROWS = [7, 9, 11, 11, 9, 7], HEXROWS = [3, 4, 5, 4, 3], G = E.G;
  const nodes = [], hexes = [], EDGE_NODES = [];
  ROWS.forEach((len, j) => { for (let i = 0; i < len; i++) { const odd = i % 2, top = -4 + 1.5 * j; nodes.push({ x: S * (i - (len - 1) / 2), y: j < 3 ? top + (odd ? 0 : 0.5) : top + (odd ? 0.5 : 0) }); } });
  HEXROWS.forEach((len, j) => { for (let i = 0; i < len; i++) hexes.push({ x: 2 * S * (i - (len - 1) / 2), y: 1.5 * (j - 2) }); });
  let base = 0;
  for (const len of ROWS) {
    for (let i = 0; i + 1 < len; i++) EDGE_NODES.push([base + i, base + i + 1]);
    for (let i = 0; i < len; i++) { const a = nodes[base + i], b = nodes.findIndex((n, k) => k >= base + len && Math.abs(n.x - a.x) < 1e-6 && Math.abs(n.y - a.y - 1) < 1e-6); if (b >= 0) EDGE_NODES.push([base + i, b]); }
    base += len;
  }
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), near = (list, p) => list.findIndex(q => dist(q, p) < 1e-3);
  const HEX_NODES = hexes.map(h => nodes.map((n, i) => (dist(n, h) < 1.01 ? i : -1)).filter(i => i >= 0));
  const NODE_EDGES = nodes.map((_, n) => EDGE_NODES.map((e, i) => (e.includes(n) ? i : -1)).filter(i => i >= 0)); // rising road numbers
  const NODE_ADJ = nodes.map((_, n) => NODE_EDGES[n].map(e => EDGE_NODES[e][0] + EDGE_NODES[e][1] - n));
  const HOME_PORTS = [[0, 1], [3, 4], [14, 15], [26, 37], [45, 46], [50, 51], [47, 48], [28, 38], [7, 17]]; // where it was trained with harbours
  const v = nodes.map(n => near(G.V, n)), h = hexes.map(n => near(G.HEXES, n)), edgeAt = (a, b) => G.E.findIndex(x => x.v.includes(v[a]) && x.v.includes(v[b])), e = EDGE_NODES.map(([a, b]) => edgeAt(a, b));
  const inv = (a, n) => { const o = new Array(n).fill(-1); a.forEach((x, i) => { o[x] = i; }); return o; };
  const api = { EDGE_NODES, HEX_NODES, NODE_EDGES, NODE_ADJ, HOME_PORTS, v, h, e, homePorts: HOME_PORTS.map(([a, b]) => edgeAt(a, b)), vT: inv(v, 54), hT: inv(h, 19), eT: inv(e, 72) };
  if (node) module.exports = api; else root.CatanGsBoard = api;
})(typeof window !== 'undefined' ? window : globalThis);
