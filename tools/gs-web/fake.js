// A weights file in the format of tools/gs-web/convert.py with the real sizes and random numbers (tests, local timing).
//   node tools/gs-web/fake.js [--simd off]    times one question to the net on this machine
'use strict';
const D = 192;
const SHAPES = {
  logit_scale: [4], pos: [78, D], rel_bias: [50, 6], 'in_node': [D, 26], 'in_hex': [D, 8], 'in_seat': [D, 32], 'in_global': [D, 141], out_norm: [D], readout: [768, 4 * D], read_norm: [768],
  policy_head: [286, 1024], q_settle: [D, 1024], q_city: [D, 1024], q_road: [D, 1024], q_robber: [D, 1024], 'value_head.0': [256, 1024], 'value_head.2': [1, 256],
};
for (let i = 0; i < 4; i++) Object.assign(SHAPES, { [`layers.${i}.ln1`]: [D], [`layers.${i}.qkv`]: [3 * D, D], [`layers.${i}.proj`]: [D, D], [`layers.${i}.ln2`]: [D], [`layers.${i}.ff1`]: [768, D], [`layers.${i}.ff2`]: [D, 768] });
function fakeFile(bits, seed) {
  let a = seed; const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; };
  const list = []; // [name, shape, numbers]
  const put = (name, shape, k, base) => list.push([name, shape, Float32Array.from({ length: shape.reduce((x, y) => x * y, 1) }, () => (base || 0) + rnd() * k)]);
  for (const k in SHAPES) {
    const s = SHAPES[k];
    if (['logit_scale', 'pos', 'rel_bias'].includes(k)) put(k, s, 1, k === 'logit_scale' ? 5 : 0);
    else if (s.length === 1) { put(k + '.weight', s, 0.2, 1); put(k + '.bias', s, 0.2); } else { put(k + '.weight', s, 3 / Math.sqrt(s[1])); put(k + '.bias', [s[0]], 0.2); }
  }
  put('gru.weight_ih', [768, 768], 0.1); put('gru.weight_hh', [768, 256], 0.2); put('gru.bias_ih', [768], 0.2); put('gru.bias_hh', [768], 0.2);
  const T = {}, parts = []; let at = 0;
  const add = arr => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), here = at, pad = (4 - b.length % 4) % 4; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; return here; };
  for (const [name, shape, v] of list) {
    if (bits === 32 || shape.length < 2 || shape[0] * shape[1] < 4096) { T[name] = { shape, bits: 32, at: add(v) }; continue; }
    const [R, C] = shape, block = 16, per = Math.ceil(C / block), s = new Float32Array(R * per), q = new Int8Array(R * C);
    for (let r = 0; r < R; r++) for (let k = 0; k < per; k++) { let m = 0; const from = r * C + k * block, to = Math.min(from + block, r * C + C); for (let i = from; i < to; i++) m = Math.max(m, Math.abs(v[i])); s[r * per + k] = m / 127 || 1; for (let i = from; i < to; i++) q[i] = Math.round(v[i] / s[r * per + k]); }
    T[name] = { shape, bits: 8, at: add(q), scale: add(s), block };
  }
  const head = Buffer.from(JSON.stringify({ bits, tensors: T })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const f = Buffer.concat([Buffer.from('GSW1'), len, head, Buffer.alloc((4 - (8 + head.length) % 4) % 4), ...parts]);
  return f.buffer.slice(f.byteOffset, f.byteOffset + f.length);
}
module.exports = { fakeFile };
if (require.main === module) {
  const Net = require('../../js/gs/gs-net.js'), B = require('../../js/gs/gs-board.js'), f = fakeFile(8, 1), simd = !process.argv.includes('off');
  const t0 = performance.now(), net = Net.load(f, { simd }), t1 = performance.now(), x = Float32Array.from({ length: 1147 }, Math.random), t = []; let h = new Float32Array(256);
  for (let i = 0; i < 40; i++) { const a = performance.now(); h = net.run(x, h, B.HOME_PORTS).h; t.push(performance.now() - a); }
  t.sort((a, b) => a - b); console.log(JSON.stringify({ simd: net.simd, fileMB: +(f.byteLength / 1e6).toFixed(2), loadMs: Math.round(t1 - t0), medianMs: +t[20].toFixed(1), slowestMs: +t[39].toFixed(1) }));
}
