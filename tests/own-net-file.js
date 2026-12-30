// A weights file (js/own/own-net.js) of a tiny net with drawn weights for the given input fields; aids = how strong the weights of the extra
// numbers of own-aids.js are, if schema.aids asks for some.
'use strict';
const { mulberry } = require('./arena.js');
function file(schema, seed, aids) {
  const d = 16, e = 16, ge = 16, w = 16, ff = 16, rows = l => l.reduce((a, f) => a + f[1], 0), T = { t_table: [rows(schema.table), ge], t_seat: [rows(schema.seat), e], t_tile: [78, e], t_corner_tile: [schema.corner, e], t_corner: [schema.corner, e], t_tile_corner: [78, e], t_road_corner: [schema.road, e], t_road: [schema.road, d], t_rob: [1, e], t_rob_corner: [1, e], b_table: [ge], b_seat: [e], b_tile: [e], b_corner: [e], b_road: [d] };
  const lin = (k, o, i) => { T[k + '.weight'] = [o, i]; T[k + '.bias'] = [o]; }, norm = k => { T[k + '.weight'] = [d]; T[k + '.bias'] = [d]; };
  for (const [k, o, i] of [['in_table', d, ge], ['in_seat', d, e], ['in_tile', d, e], ['in_corner', d, e], ['road_a', d, d], ['road_b', d, d], ['layers.0.qkv', 3 * d, d], ['layers.0.proj', d, d], ['layers.0.ff1', ff, d], ['layers.0.ff2', d, ff], ['trunk1', w, 5 * d + ge], ['trunk2', w, w], ['misc', schema.misc, w], ['query', 7 * d, w], ['value', 1, w]]) lin(k, o, i);
  ['layers.0.ln1', 'layers.0.ln2', 'out_norm'].forEach(norm); T['layers.0.rel'] = [2, 24]; if (schema.aids) { T.t_aid_seat = [rows(schema.aids.seat), e]; if (schema.aids.corner) T.t_aid_corner = [schema.aids.corner, e]; }
  const r = mulberry(seed), tensors = {}, blob = []; let at = 0; for (const k in T) { const n = T[k].reduce((a, b) => a * b, 1), size = k.startsWith('t_aid') ? aids : 1; tensors[k] = { shape: T[k], at }; blob.push(Buffer.from(Float32Array.from({ length: n }, () => (r() - 0.5) * 0.8 * size).buffer)); at += 4 * n; }
  const h = Buffer.from(JSON.stringify({ cfg: { d, heads: 2, layers: 1, e, ge, w, ff }, schema, tensors })), head = Buffer.alloc(8 + h.length + (-(8 + h.length) & 3)); head.write('OWN1'); head.writeUInt32LE(h.length, 4); h.copy(head, 8);
  const b = Buffer.concat([head, ...blob]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
module.exports = { file };
