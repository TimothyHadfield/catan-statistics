// Loads our network into the C++ version (net.cc, built by build.sh): same face as js/own/own-net.js for tables of 4 on the usual board.
//   node tools/own/native/native.js --check net.bin [--positions 2000]      JS and C++ must agree within 0.0001 and a planted fault must fail
'use strict';
const path = require('path'), fs = require('fs'), Net = require('../../../js/own/own-net.js'), N = require('../../../js/own/own-encode.js'), E = require('../../../js/engine.js');
const FILE = path.join(__dirname, 'net.node'), there = () => fs.existsSync(FILE);
function load(buffer, fault) {
  const lib = require(FILE), file = Net.read(buffer), c = file.cfg, T = Net.topology(E.G), S = N.SCHEMA, parts = [], where = []; let at = 0;
  if (JSON.stringify(file.schema) !== JSON.stringify(S)) throw new Error('This network was trained on another input');
  const add = name => { const d = file.get(name).d; where.push(at); parts.push(d); at += d.length; }, both = name => { add(name + '.weight'); add(name + '.bias'); };
  for (const k of ['t_table', 'b_table', 't_seat', 'b_seat', 't_tile', 't_rob', 'b_tile', 't_corner_tile', 't_corner', 'b_corner', 't_tile_corner', 't_rob_corner', 't_road_corner', 't_road', 'b_road']) add(k);
  for (const k of ['in_table', 'in_seat', 'in_tile', 'in_corner', 'road_a', 'road_b', 'trunk1', 'trunk2', 'misc', 'query', 'value']) both(k);
  for (let i = 0; i < c.layers; i++) { const k = `layers.${i}.`; both(k + 'ln1'); both(k + 'qkv'); both(k + 'proj'); both(k + 'ln2'); both(k + 'ff1'); both(k + 'ff2'); add(k + 'rel'); }
  both('out_norm'); const all = new Float32Array(at); parts.forEach((d, i) => all.set(d, where[i]));
  const off = l => { let a = 0; return Int32Array.from(l, f => { const o = a; a += f[1]; return o; }); }, pair = Uint8Array.from(Net.pairs(T, 4)); if (fault) for (let i = 0; i < 78; i++) pair[i * 78 + 5] = 0; // planted: corner 5 seems far from everything
  const id = lib.load(Int32Array.from([c.d, c.heads, c.layers, c.e, c.ge, c.w, c.ff, S.misc, T.nV, T.nH, T.nE, 4]), all, Int32Array.from(where), off(S.table), off(S.seat), Int32Array.from(T.ends.flat()), Int32Array.from(T.hexVerts.flat()), pair);
  const js = Net.load(buffer), n = 2 * T.nV + T.nE + T.nH + 8 + S.misc;
  return { cfg: c, native: true, run(x, g, players) { if (g !== E.G || players !== 4) return js.run(x, g, players); const o = new Float32Array(n + 1); lib.run(id, x, o); return { logits: o.subarray(0, n), value: o[n] }; } };
}
function check(file, positions) {
  const b = fs.readFileSync(file), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), js = Net.load(buf), X = require('../agree.js').make(positions).X; let ok = true;
  for (const fault of [false, true]) {
    const cc = load(buf, fault); let worst = 0, tj = 0, tc = 0; for (const x of X) { let t = performance.now(); const a = js.run(x, E.G, 4); tj += performance.now() - t; t = performance.now(); const c = cc.run(x, E.G, 4); tc += performance.now() - t; worst = Math.max(worst, Math.abs(a.value - c.value)); a.logits.forEach((v, i) => { const d = Math.abs(v - c.logits[i]); if (!(d <= worst)) worst = d; }); }
    const good = worst <= 1e-4; if (good === fault) ok = false; console.log(JSON.stringify({ fault, positions: X.length, largest: worst, agree: good, msJS: +(tj / X.length).toFixed(3), msNative: +(tc / X.length).toFixed(3) }));
  }
  return ok;
}
module.exports = { load, there, check };
if (require.main === module) { const v = process.argv; process.exit(check(v[v.indexOf('--check') + 1], v.includes('--positions') ? +v[v.indexOf('--positions') + 1] : 2000) ? 0 : 1); }
