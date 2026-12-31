// Our own network (own-net.js) with all its arithmetic in WebAssembly, several times faster; for the look-ahead (own-deep.js).
//   const net = CatanOwnFast.load(arrayBuffer, { relaxed: true });     null = this browser or this net can't: use CatanOwnNet.load
//   net.run(x, geometry, players) -> { logits, value }                 as own-net.js, which also answers for any other table
// The code is tools/look/fast.c, built on GitHub into own-fast-code.js in two forms: relaxed = multiply-and-add in one step, where
// the browser has it. Same numbers as own-net.js up to rounding (tools/look/netspeed.js, tests/own-fast.test.js).
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Net = node ? require('./own-net.js') : root.CatanOwnNet, CODE = node ? require('./own-fast-code.js') : root.CatanOwnFastCode, N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const SIZE = { d: 64, heads: 4, layers: 3, e: 64, ge: 256, w: 256, ff: 192 }, up8 = n => (n + 7) & ~7, ONE = ['table', 'seat', 'tile', 'corner'].map(k => 'in_' + k).concat('road_a', 'road_b', 'trunk1', 'trunk2', 'misc', 'query', 'value');
  const bytes = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); return u; };

  function load(buffer, opts) {
    const file = Net.read(buffer), S = N.SCHEMA; if (typeof WebAssembly !== 'object' || Object.keys(SIZE).some(k => file.cfg[k] !== SIZE[k]) || JSON.stringify(file.schema) !== JSON.stringify(S)) return null;
    const relaxed = !!(opts || {}).relaxed; let x; try { x = new WebAssembly.Instance(new WebAssembly.Module(bytes(relaxed ? CODE.relaxed : CODE.simd)), {}).exports; } catch (e) { return null; }
    // everything is laid out behind the module's own data: first counted, then written
    let top = up8(x.base() + 8) + 8 & ~15; const later = [], room = (n, fill) => { const at = top; top += (n * 4 + 15) & ~15; later.push([at, fill]); return at; };
    const nums = d => room(d.length, (F, I, at) => F.set(d, at)), ints = d => room(d.length, (F, I, at) => I.set(d, at)), one = name => nums(file.get(name).d);
    const lin = name => { // weights in panels of 8 outputs
      const t = file.get(name + '.weight'), [nOut, nIn] = t.shape, P = up8(nOut) / 8, bias = file.get(name + '.bias').d;
      const w = room(P * 8 * nIn, (F, I, at) => { for (let r = 0; r < nOut; r++) { const o = at + (r >> 3) * 8 * nIn + (r & 7); for (let i = 0; i < nIn; i++) F[o + i * 8] = t.d[r * nIn + i]; } });
      return [nIn, P, w, room(P * 8, (F, I, at) => F.set(bias, at))];
    };
    const norm = name => [one(name + '.weight'), one(name + '.bias')], each = f => [0, 1, 2].flatMap(i => f(`layers.${i}.`)), offs = l => { let a = 0; return l.map(f => { const o = a; a += f[1]; return o; }); };
    const made = new Map(); // board shape -> the numbers of fast.c's struct
    const tables = ['t_table', 'b_table', 't_seat', 'b_seat', 't_tile', 't_rob', 'b_tile', 't_corner_tile', 't_corner', 'b_corner', 't_tile_corner', 't_rob_corner', 't_road_corner', 't_road', 'b_road'].map(one);
    const lins = ONE.flatMap(lin).concat(...['qkv', 'proj', 'ff1', 'ff2'].map(k => each(l => lin(l + k)))), norms = [...each(l => norm(l + 'ln1')), ...each(l => norm(l + 'ln2')), ...norm('out_norm')], offT = ints(offs(S.table)), offS = ints(offs(S.seat));
    let F, I, U, fields, out, inAt, now = null;
    function settle() { // memory for what was asked since the last time, and fresh views of it
      const need = Math.ceil(top / 65536) - x.memory.buffer.byteLength / 65536; if (need > 0) x.memory.grow(need); F = new Float32Array(x.memory.buffer); I = new Int32Array(x.memory.buffer); U = new Uint8Array(x.memory.buffer); for (const [at, fill] of later.splice(0)) if (fill) fill(F, I, at / 4);
    }
    function shape(T, n) {
      const { nV, nH, nE } = T, NT = nV + nH + n + 1, NP = up8(NT), R = Net.pairs(T, n), H = SIZE.heads;
      const ends = ints(T.ends.flat()), hexv = ints(T.hexVerts.flat()), bias = each(l => { const rel = file.get(l + 'rel').d; return [room(H * NT * NP, (G, J, at) => { for (let h = 0; h < H; h++) for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) G[at + (h * NT + i) * NP + j] = j < NT ? rel[h * Net.KINDS + R[i * NT + j]] : -1e9; })]; });
      const s = [nV, nH, nE, n, NT, NP, S.table.length, S.seat.length, S.misc, offT, offS, ends, hexv, ...tables, ...lins, ...norms, ...bias]; if (s.length !== x.size()) throw new Error('own-fast: the struct has ' + x.size() + ' fields, not ' + s.length);
      settle(); return s;
    }
    inAt = room(1024); out = room(512); settle(); fields = x.fields() / 4;
    const slow = () => slow.net || (slow.net = Net.load(buffer, { simd: true }));
    function run(v, geometry, n) {
      const T = Net.topology(geometry); if (T.nV !== 54 || T.nE !== 72 || T.nH !== 19 || n > 4) return slow().run(v, geometry, n);
      if (v.length !== N.size(54, 72, 19, n)) throw new Error('input does not fit this board');
      let by = made.get(T); if (!by) made.set(T, by = []); if (!by[n]) by[n] = shape(T, n); if (now !== by[n]) { I.set(by[n], fields); now = by[n]; }
      U.set(v, inAt); x.run(inAt, out); const k = 2 * T.nV + T.nE + T.nH + 2 * n + S.misc, o = out / 4; return { logits: F.slice(o, o + k), value: 1 / (1 + Math.exp(-F[o + k])) };
    }
    return { run, cfg: file.cfg, simd: true, fast: relaxed ? 'relaxed' : 'simd', bytes: x.memory.buffer.byteLength };
  }
  /** The fastest form this browser has. */
  const best = buffer => load(buffer, { relaxed: true }) || load(buffer) || Net.load(buffer, { simd: true });
  const api = { load, best };
  if (node) module.exports = api; else root.CatanOwnFast = api;
})(typeof window !== 'undefined' ? window : globalThis);
