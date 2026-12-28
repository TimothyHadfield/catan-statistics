// Runs the network of Good Settler (Copyright 2026 Good Start Labs, Apache-2.0, github.com/GoodStartLabs/good-settler) in a
// browser worker or in node. This file is our own JavaScript, written after src/goodsettler/model.py and CHANGED from it: one
// position at a time, no training code, other matrix routines. The weights are not here; see docs/gs-web-plan.md.
//   const net = CatanGsNet.load(arrayBuffer, { simd: true });   the flat file of tools/gs-web/convert.py, 32-bit or 8-bit
//   net.run(x, h, portNodes) -> { logits, value, h }            x = 1147 inputs, h = 256 memory numbers (not changed)
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const T = node ? require('./gs-board.js') : root.CatanGsBoard;
  const D = 192, H = 6, DH = 32, NT = 78, NTP = 80, FF = 768, GRU = 256, OBS = 1084, N_ACT = 286;
  const pad8 = n => (n + 7) & ~7;

  // ------------------------------------------------------------ matrix product
  // out[t][o] = b[o] + sum over i of a[t][i] * w[o][i]. w is packed in panels of 8 outputs: w[panel][i][8]. Offsets are in
  // 32-bit floats inside one buffer; sa and so = floats from one row to the next.
  function jsKernel(F) {
    return function mul(a, rows, nIn, w, panels, b, out, sa, so) {
      let t = 0;
      for (; t + 4 <= rows; t += 4, a += 4 * sa, out += 4 * so) {
        for (let p = 0; p < panels; p++) {
          const wp = w + p * nIn * 8, bp = b + p * 8, op = out + p * 8;
          for (let k = 0; k < 8; k += 2) {
            const b0 = F[bp + k], b1 = F[bp + k + 1];
            let s00 = b0, s01 = b1, s10 = b0, s11 = b1, s20 = b0, s21 = b1, s30 = b0, s31 = b1;
            let a0 = a, a1 = a + sa, a2 = a1 + sa, a3 = a2 + sa, q = wp + k;
            for (let i = 0; i < nIn; i++, q += 8) {
              const w0 = F[q], w1 = F[q + 1], x0 = F[a0++], x1 = F[a1++], x2 = F[a2++], x3 = F[a3++];
              s00 += x0 * w0; s01 += x0 * w1; s10 += x1 * w0; s11 += x1 * w1; s20 += x2 * w0; s21 += x2 * w1; s30 += x3 * w0; s31 += x3 * w1;
            }
            const o = op + k;
            F[o] = s00; F[o + 1] = s01; F[o + so] = s10; F[o + so + 1] = s11; F[o + 2 * so] = s20; F[o + 2 * so + 1] = s21; F[o + 3 * so] = s30; F[o + 3 * so + 1] = s31;
          }
        }
      }
      for (; t < rows; t++, a += sa, out += so) for (let p = 0; p < panels; p++) for (let k = 0; k < 8; k += 2) {
        let s0 = F[b + p * 8 + k], s1 = F[b + p * 8 + k + 1], q = w + p * nIn * 8 + k;
        for (let i = 0; i < nIn; i++, q += 8) { const x = F[a + i]; s0 += x * F[q]; s1 += x * F[q + 1]; }
        F[out + p * 8 + k] = s0; F[out + p * 8 + k + 1] = s1;
      }
    };
  }

  // The same routine as WebAssembly with 4-wide arithmetic. The module is put together here byte by byte, so there is no
  // compiler and no extra file. Returns null where the browser can't run it (then the plain JS above does the work).
  function simdModule() {
    const u = n => { const o = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; o.push(b); } while (n); return o; };
    const s = n => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
    const I32 = 0x7f, V = 0x7b, vec = l => [...u(l.length), ...l], sec = (id, c) => [id, ...u(c.length), ...c];
    const names = ['a', 'rows', 'nIn', 'w', 'panels', 'b', 'out', 'sa', 'so', 'p', 'i', 'wp', 'bp', 'op', 'r0', 'r1', 'r2', 'r3', 'c00', 'c01', 'c10', 'c11', 'c20', 'c21', 'c30', 'c31', 'w0', 'w1', 'x'];
    const L = {}; names.forEach((n, i) => { L[n] = i; });
    const get = n => [0x20, ...u(L[n])], set = n => [0x21, ...u(L[n])], k = n => [0x41, ...s(n)];
    const add = [0x6a], sub = [0x6b], imul = [0x6c], fd = n => [0xfd, ...u(n)];
    const load = off => [...fd(0), 2, ...u(off)], splat = [...fd(9), 2, 0], store = off => [...fd(11), 2, ...u(off)], fadd = fd(228), fmul = fd(230);
    const inc = (n, v) => [...get(n), ...k(v), ...add, ...set(n)], move = (to, from) => [...get(from), ...set(to)];
    const loop = body => [0x03, 0x40, ...body, 0x0b], again = [0x0d, 0], block = body => [0x02, 0x40, ...body, 0x0b];
    const part = R => { // R rows at a time
      const rs = [...Array(R).keys()];
      const row = r => [...get('a'), ...k(r), ...get('sa'), ...imul, ...add, ...set('r' + r)];
      const inner = loop([
        ...get('wp'), ...load(0), ...set('w0'), ...get('wp'), ...load(16), ...set('w1'),
        ...rs.flatMap(r => [...get('r' + r), ...splat, ...set('x'), ...get('c' + r + '0'), ...get('x'), ...get('w0'), ...fmul, ...fadd, ...set('c' + r + '0'),
          ...get('c' + r + '1'), ...get('x'), ...get('w1'), ...fmul, ...fadd, ...set('c' + r + '1'), ...inc('r' + r, 4)]),
        ...inc('wp', 32), ...get('i'), ...k(1), ...sub, 0x22, ...u(L.i), ...again]);
      const panel = loop([
        ...rs.flatMap(row), ...move('i', 'nIn'),
        ...rs.flatMap(r => [...get('bp'), ...load(0), ...set('c' + r + '0'), ...get('bp'), ...load(16), ...set('c' + r + '1')]),
        ...inner,
        ...rs.flatMap(r => [...get('op'), ...k(r), ...get('so'), ...imul, ...add, ...set('r' + r), ...get('r' + r), ...get('c' + r + '0'), ...store(0), ...get('r' + r), ...get('c' + r + '1'), ...store(16)]),
        ...inc('bp', 32), ...inc('op', 32), ...get('p'), ...k(1), ...sub, 0x22, ...u(L.p), ...again]);
      return block(loop([ // while (rows >= R)
        ...get('rows'), ...k(R), 0x48, 0x0d, 1,
        ...move('p', 'panels'), ...move('wp', 'w'), ...move('bp', 'b'), ...move('op', 'out'), ...panel,
        ...get('a'), ...get('sa'), ...k(R), ...imul, ...add, ...set('a'), ...get('out'), ...get('so'), ...k(R), ...imul, ...add, ...set('out'),
        ...get('rows'), ...k(R), ...sub, ...set('rows'), 0x0c, 0]));
    };
    const code = [...vec([[9, I32], [11, V]].map(([n, t]) => [...u(n), t])).flat(), ...part(4), ...part(1), 0x0b];
    const str = t => vec([...t].map(c => c.charCodeAt(0)));
    return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
      ...sec(1, [1, 0x60, ...vec(Array(9).fill(I32)), 0]),
      ...sec(2, [1, ...str('e'), ...str('m'), 2, 0, 1]),
      ...sec(3, [1, 0]), ...sec(7, [1, ...str('mul'), 0, 0]), ...sec(10, [1, ...u(code.length), ...code])]);
  }
  function simdKernel(memory) {
    try {
      const f = new WebAssembly.Instance(new WebAssembly.Module(simdModule()), { e: { m: memory } }).exports.mul;
      return (a, rows, nIn, w, panels, b, out, sa, so) => f(a * 4, rows, nIn, w * 4, panels, b * 4, out * 4, sa * 4, so * 4);
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------ gelu(x) = x * (share of a normal distribution below x), exact form
  function normCdf(x) { // series near 0, continued fraction in the tails
    const a = Math.abs(x), phi = Math.exp(-a * a / 2) / Math.sqrt(2 * Math.PI); let up;
    if (a < 3) { let t = a, sum = a; for (let k = 1; k < 80; k++) { t *= a * a / (2 * k + 1); sum += t; } up = 0.5 - phi * sum; } else { let f = 0; for (let k = 60; k > 0; k--) f = k / (a + f); up = phi / (a + f); }
    return x < 0 ? up : 1 - up;
  }
  const GN = 128, GR = 8, GT = (() => { // a cubic per 1/128 of the range -8..8: error far below a 32-bit float
    const n = 2 * GR * GN, t = new Float64Array(n * 4), f = x => x * normCdf(x), d = x => normCdf(x) + x * Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI), h = 1 / GN;
    for (let i = 0; i < n; i++) { const x = -GR + i * h, a = f(x), b = f(x + h), p = d(x) * h, q = d(x + h) * h; t.set([a, p, 3 * (b - a) - 2 * p - q, 2 * (a - b) + p + q], i * 4); }
    return t;
  })();
  function gelu(F, at, n) {
    for (const end = at + n; at < end; at++) {
      const x = F[at];
      if (x >= GR) continue;
      if (!(x > -GR)) { F[at] = x === x ? 0 : NaN; continue; }
      const u = (x + GR) * GN, i = u | 0, r = u - i, k = i * 4;
      F[at] = GT[k] + r * (GT[k + 1] + r * (GT[k + 2] + r * GT[k + 3]));
    }
  }
  function softmaxRow(F, at, n) {
    let m = -Infinity, s = 0;
    for (let i = at; i < at + n; i++) if (F[i] > m) m = F[i];
    for (let i = at; i < at + n; i++) s += F[i] = Math.exp(F[i] - m);
    s = 1 / s; for (let i = at; i < at + n; i++) F[i] *= s;
  }

  // ------------------------------------------------------------ the flat file
  // "GSW1", header length (4 bytes), JSON { bits, tensors: { name: { shape, at, bits, scale, block } } }, padding to 4 bytes, data
  function read(buffer) {
    const u8 = new Uint8Array(buffer, 0, 8), dv = new DataView(buffer);
    if (String.fromCharCode(...u8.subarray(0, 4)) !== 'GSW1') throw new Error('Not a weights file');
    const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))), base = (8 + n + 3) & ~3;
    const get = name => {
      const t = head.tensors[name]; if (!t) throw new Error('Weights file has no ' + name);
      const size = t.shape.reduce((a, b) => a * b, 1);
      if (t.bits === 32) return { shape: t.shape, row: (r, c) => new Float32Array(buffer, base + t.at + r * c * 4, c), all: () => new Float32Array(buffer, base + t.at, size) };
      const C = t.shape[1], step = t.block || C, per = Math.ceil(C / step), q = new Int8Array(buffer, base + t.at, size), s = new Float32Array(buffer, base + t.scale, t.shape[0] * per); // one scale for every `block` numbers of a row
      return { shape: t.shape, row: (r, c) => { const o = new Float32Array(c); for (let i = 0; i < c; i++) o[i] = q[r * c + i] * s[r * per + Math.floor(i / step)]; return o; } };
    };
    return { bits: head.bits, get, names: Object.keys(head.tensors) };
  }

  function load(buffer, opts) {
    const o = opts || {}, file = read(buffer), total = 6 << 20; // floats: 4.6M weights + work space
    let memory = null, buf;
    if (o.simd !== false && typeof WebAssembly === 'object') { try { memory = new WebAssembly.Memory({ initial: total * 4 / 65536 }); } catch (e) { memory = null; } }
    let F = null, mul = null;
    if (memory && (mul = simdKernel(memory))) buf = memory.buffer; else { memory = null; buf = new ArrayBuffer(total * 4); }
    F = new Float32Array(buf); if (!mul) mul = jsKernel(F);
    let top = 0; const room = n => { const at = top; top += pad8(n); if (top > total) throw new Error('Out of room'); return at; };
    const ZERO = room(1024);

    // a linear layer: weights packed for the kernel, bias padded with zeros
    function lin(name, wKey, bKey, from, count) {
      const t = file.get(wKey || name + '.weight'), nIn = t.shape[1], r0 = from || 0, nOut = count || t.shape[0], panels = pad8(nOut) / 8, w = room(panels * 8 * nIn), b = room(nOut), bias = file.get(bKey || name + '.bias').all();
      for (let r = 0; r < nOut; r++) { const row = t.row(r0 + r, nIn), at = w + (r >> 3) * 8 * nIn + (r & 7); for (let i = 0; i < nIn; i++) F[at + i * 8] = row[i]; F[b + r] = bias[r0 + r]; }
      return { w, b, nIn, nOut, panels };
    }
    const norm = name => ({ g: file.get(name + '.weight').all().slice(), b: file.get(name + '.bias').all().slice() });
    const L = {
      node: lin('in_node'), hex: lin('in_hex'), seat: lin('in_seat'), glob: lin('in_global'), read: lin('readout'), gi: lin('', 'gru.weight_ih', 'gru.bias_ih'), gh: lin('', 'gru.weight_hh', 'gru.bias_hh'),
      pol: lin('policy_head'), v0: lin('value_head.0'), v2: lin('value_head.2'), q: ['q_settle', 'q_city', 'q_road', 'q_robber'].map(k => lin(k)),
      lay: [0, 1, 2, 3].map(i => { const k = 'layers.' + i + '.'; return { ln1: norm(k + 'ln1'), qkv: lin(k + 'qkv'), proj: lin(k + 'proj'), ln2: norm(k + 'ln2'), ff1: lin(k + 'ff1'), ff2: lin(k + 'ff2') }; }),
    };
    const outNorm = norm('out_norm'), readNorm = norm('read_norm'), scale = Array.from(file.get('logit_scale').all(), x => Math.min(15, Math.max(0, x)));
    const pos = new Float32Array(NT * D); { const t = file.get('pos'); for (let i = 0; i < NT; i++) pos.set(t.row(i, D), i * D); }
    // attention bonus per head and token pair
    const bias = new Float32Array(H * NT * NT);
    {
      const rb = file.get('rel_bias').all(), type = i => (i < 54 ? 0 : i < 73 ? 2 : i < 77 ? 3 : 4), touch = new Uint8Array(NT * NT), link = (a, b) => { touch[a * NT + b] = touch[b * NT + a] = 1; };
      for (const [a, b] of T.EDGE_NODES) link(a, b);
      T.HEX_NODES.forEach((l, h) => { for (const n of l) link(54 + h, n); T.HEX_NODES.forEach((m, g) => { if (g !== h && l.some(n => m.includes(n))) link(54 + h, 54 + g); }); });
      for (let a = 0; a < NT; a++) for (let b = 0; b < NT; b++) { const r = (type(a) * 5 + type(b)) * 2 + touch[a * NT + b]; for (let h = 0; h < H; h++) bias[(h * NT + a) * NT + b] = rb[r * H + h]; }
    }

    // ---- work space
    const X = room(54 * 32), t = room(NT * D), n = room(NT * D), q = room(NT * 3 * D), kp = room(NTP * DH), vp = room(NT * DH), s = room(NT * NTP), a = room(NT * D), u = room(NT * D), f = room(NT * FF);
    const pool = room(4 * D), z = room(FF + GRU), hIn = room(GRU), gi = room(3 * GRU), gh = room(3 * GRU), pol = room(N_ACT), qv = room(D), v0 = room(GRU), v2 = room(8);
    const apply = (l, at, rows, out, sa, so) => mul(at, rows, l.nIn, l.w, l.panels, l.b, out, sa || l.nIn, so || l.nOut);
    function layerNorm(from, to, rows, w, N) {
      const G = N.g, B = N.b;
      for (let r = 0; r < rows; r++, from += w, to += w) {
        let m = 0, v = 0; for (let i = 0; i < w; i++) m += F[from + i]; m /= w;
        for (let i = 0; i < w; i++) { const d = F[from + i] - m; v += d * d; }
        const k = 1 / Math.sqrt(v / w + 1e-5); for (let i = 0; i < w; i++) F[to + i] = (F[from + i] - m) * k * G[i] + B[i];
      }
    }
    const root8 = 1 / Math.sqrt(DH);
    function layer(l) {
      layerNorm(t, n, NT, D, l.ln1); apply(l.qkv, n, NT, q);
      for (let h = 0; h < H; h++) {
        const qa = q + h * DH, ka = qa + D, va = ka + D, W = 3 * D;
        for (let i = 0; i < NT; i++) {
          const kr = ka + i * W, vr = va + i * W, kt = kp + (i >> 3) * 8 * DH + (i & 7);
          for (let j = 0; j < DH; j++) F[kt + j * 8] = F[kr + j] * root8;
          for (let c = 0; c < DH; c += 8) { const to = vp + c * NT + i * 8; for (let j = 0; j < 8; j++) F[to + j] = F[vr + c + j]; }
        }
        mul(qa, NT, DH, kp, NTP / 8, ZERO, s, W, NTP);
        for (let i = 0, b = h * NT * NT; i < NT; i++) { const r = s + i * NTP; for (let j = 0; j < NT; j++) F[r + j] += bias[b++]; softmaxRow(F, r, NT); }
        mul(s, NT, NT, vp, DH / 8, ZERO, a + h * DH, NTP, D);
      }
      apply(l.proj, a, NT, u); for (let i = 0; i < NT * D; i++) F[t + i] += F[u + i];
      layerNorm(t, n, NT, D, l.ln2); apply(l.ff1, n, NT, f); gelu(F, f, NT * FF); apply(l.ff2, f, NT, u); for (let i = 0; i < NT * D; i++) F[t + i] += F[u + i];
    }
    function tokens(x, portNodes) {
      F.fill(0, X, X + 54 * 26);
      for (let i = 0; i < 54; i++) { const r = X + i * 26; for (let c = 0; c < 8; c++) F[r + c] = x[80 + i * 8 + c]; T.NODE_EDGES[i].forEach((e, k) => { for (let c = 0; c < 4; c++) F[r + 14 + k * 4 + c] = x[512 + e * 4 + c]; }); }
      portNodes.forEach((l, p) => { for (const i of l) for (let c = 0; c < 6; c++) F[X + i * 26 + 8 + c] += x[933 + p * 6 + c]; });
      apply(L.node, X, 54, t);
      for (let i = 0; i < 19; i++) { const r = X + i * 8; for (let c = 0; c < 6; c++) F[r + c] = x[800 + i * 6 + c]; F[r + 6] = x[914 + i]; F[r + 7] = x[987 + i]; }
      apply(L.hex, X, 19, t + 54 * D);
      F.fill(0, X, X + 4 * 32); for (let i = 0; i < 4; i++) for (let c = 0; c < 16; c++) F[X + i * 32 + c] = x[i * 16 + c]; for (let c = 0; c < 16; c++) F[X + 16 + c] = x[64 + c];
      apply(L.seat, X, 4, t + 73 * D);
      for (let c = 0; c < 141; c++) F[X + c] = x[1006 + c]; apply(L.glob, X, 1, t + 77 * D);
      for (let i = 0; i < NT * D; i++) F[t + i] += pos[i];
    }
    const sig = x => 1 / (1 + Math.exp(-x));
    const unit = at => { let v = 0; for (let i = 0; i < D; i++) v += F[at + i] * F[at + i]; return 1 / Math.max(1e-12, Math.sqrt(v)); };

    function run(x, h, portNodes) {
      tokens(x, portNodes); for (const l of L.lay) layer(l); layerNorm(t, t, NT, D, outNorm);
      for (let c = 0; c < D; c++) { let a0 = 0, a1 = 0; for (let i = 0; i < 54; i++) a0 += F[t + i * D + c]; for (let i = 54; i < 73; i++) a1 += F[t + i * D + c]; F[pool + c] = F[t + 77 * D + c]; F[pool + D + c] = F[t + 73 * D + c]; F[pool + 2 * D + c] = a0 / 54; F[pool + 3 * D + c] = a1 / 19; }
      apply(L.read, pool, 1, z); for (let i = 0; i < FF; i++) if (!(F[z + i] > 0)) F[z + i] = 0; layerNorm(z, z, 1, FF, readNorm);
      F.set(h, hIn); apply(L.gi, z, 1, gi); apply(L.gh, hIn, 1, gh);
      const h2 = new Float32Array(GRU);
      for (let i = 0; i < GRU; i++) { const r = sig(F[gi + i] + F[gh + i]), k = sig(F[gi + GRU + i] + F[gh + GRU + i]), c = Math.tanh(F[gi + 2 * GRU + i] + r * F[gh + 2 * GRU + i]); h2[i] = (1 - k) * c + k * h[i]; }
      F.set(h2, z + FF); apply(L.pol, z, 1, pol);
      const logits = new Float32Array(N_ACT); for (let i = 0; i < N_ACT; i++) logits[i] = F[pol + i];
      const score = (k, count, at, one) => { apply(L.q[k], z, 1, qv); const g = unit(qv) * scale[k]; for (let i = 0; i < count; i++) { const e = one(i); let v = 0; for (let c = 0; c < D; c++) v += F[e + c] * F[qv + c]; logits[at + i] += v * g * unit(e); } };
      score(0, 54, 0, i => t + i * D); score(1, 54, 54, i => t + i * D);
      score(2, 72, 108, e => { const [p, r] = T.EDGE_NODES[e]; for (let c = 0; c < D; c++) F[u + c] = F[t + p * D + c] + F[t + r * D + c]; return u; });
      score(3, 19, 187, i => t + (54 + i) * D);
      apply(L.v0, z, 1, v0); for (let i = 0; i < 256; i++) if (!(F[v0 + i] > 0)) F[v0 + i] = 0; apply(L.v2, v0, 1, v2);
      return { logits, value: Math.tanh(F[v2]), h: h2 };
    }
    return { run, bits: file.bits, simd: !!memory, bytes: total * 4, INPUT: OBS + 63, MEMORY: GRU };
  }
  const api = { load, read, gelu: x => { const F = new Float32Array([x]); gelu(F, 0, 1); return F[0]; } };
  if (node) module.exports = api; else root.CatanGsNet = api;
})(typeof window !== 'undefined' ? window : globalThis);
