// The 12 symmetries of the base board (6 turns x mirror) as index maps for tiles, corners and edges, from the engine's
// own geometry. tools/net-train.py uses them to show the net each position in a random one of its 12 equal forms
// (who wins doesn't change when the whole table is turned or mirrored).   node tools/net-sym.js > sym.json
'use strict';
const E = require('../js/engine.js');
const G = E.G;
const key = (x, y) => Math.round(x * 100) + ',' + Math.round(y * 100);
function maps() {
  const hk = new Map(G.HEXES.map((h, i) => [key(h.x, h.y), i])), vk = new Map(G.V.map((v, i) => [key(v.x, v.y), i]));
  const ek = new Map(G.E.map((e, i) => [e.v.slice().sort((a, b) => a - b).join(','), i]));
  const out = { hex: [], v: [], e: [] };
  for (let m = 0; m < 2; m++) for (let k = 0; k < 6; k++) {
    const a = Math.PI / 3 * k, c = Math.cos(a), s = Math.sin(a);
    const T = (x, y) => { if (m) x = -x; return [x * c - y * s, x * s + y * c]; };
    const look = (mp, x, y) => { const r = mp.get(key(...T(x, y))); if (r === undefined) throw new Error('board is not symmetric'); return r; };
    const hv = G.HEXES.map(h => look(hk, h.x, h.y)), vv = G.V.map(v => look(vk, v.x, v.y));
    const ev = G.E.map(e => { const r = ek.get(e.v.map(x => vv[x]).sort((p, q) => p - q).join(',')); if (r === undefined) throw new Error('edge'); return r; });
    out.hex.push(hv); out.v.push(vv); out.e.push(ev);
  }
  return out;
}
module.exports = { maps };
if (require.main === module) process.stdout.write(JSON.stringify(maps()));
