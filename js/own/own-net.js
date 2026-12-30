// Runs our own Catan network (docs/own-net-plan.md) in a browser worker or in node: one position at a time. The same net is
// tools/own/model.py, where it learns; tools/own/agree.js checks that both give the same numbers.
//   const net = CatanOwnNet.load(arrayBuffer, { simd: true });     the flat file written by tools/own/model.py
//   net.run(x, geometry, players) -> { logits, value }     x = CatanOwnEncode.encode(...); value = own chance of winning, 0..1
//   net.aids = null, or the extra numbers it wants behind x (js/own/own-aids.js schema); brain() in own-player.js adds them
// Tokens: every corner, every tile, every seat, one for the table. No token has a place number: what stands on, next to and
// between them is all there is, plus a learned bonus for pairs that touch or are a few roads apart.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const pad8 = n => (n + 7) & ~7;

  // ------------------------------------------------------------ matrix product (as in js/gs/gs-net.js, our own code)
  // out[t][o] = b[o] + sum over i of a[t][i] * w[o][i]. w is packed in panels of 8 outputs: w[panel][i][8]. Offsets are in
  // 32-bit floats inside one buffer; sa and so = floats from one row to the next.
  function jsKernel(F) {
    return function mul(a, rows, nIn, w, panels, b, out, sa, so) {
      for (let t = 0; t < rows; t++, a += sa, out += so) for (let p = 0; p < panels; p++) for (let k = 0; k < 8; k += 4) {
        let s0 = F[b + p * 8 + k], s1 = F[b + p * 8 + k + 1], s2 = F[b + p * 8 + k + 2], s3 = F[b + p * 8 + k + 3], q = w + p * nIn * 8 + k;
        for (let i = 0; i < nIn; i++, q += 8) { const x = F[a + i]; s0 += x * F[q]; s1 += x * F[q + 1]; s2 += x * F[q + 2]; s3 += x * F[q + 3]; }
        const o = out + p * 8 + k; F[o] = s0; F[o + 1] = s1; F[o + 2] = s2; F[o + 3] = s3;
      }
    };
  }
  // the same routine as WebAssembly with 4-wide arithmetic, put together byte by byte (no compiler, no extra file)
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
  function softmaxRow(F, at, n) {
    let m = -Infinity, s = 0;
    for (let i = at; i < at + n; i++) if (F[i] > m) m = F[i];
    for (let i = at; i < at + n; i++) s += F[i] = Math.exp(F[i] - m);
    s = 1 / s; for (let i = at; i < at + n; i++) F[i] *= s;
  }

  // ------------------------------------------------------------ the board's shape: what touches what, and the kind of every token pair
  const TOPO = new WeakMap();
  function topology(g) {
    let T = TOPO.get(g); if (T) return T;
    const nV = g.V.length, nH = g.HEXES.length, far = Array.from({ length: nV }, (_, v) => { // roads between corners, 9 = more than three
      const d = new Uint8Array(nV).fill(9), q = [v]; d[v] = 0; for (let i = 0; i < q.length; i++) if (d[q[i]] < 3) for (const u of g.V[q[i]].adj) if (d[u] === 9) { d[u] = d[q[i]] + 1; q.push(u); } return d; });
    T = { nV, nH, nE: g.E.length, ends: g.E.map(e => e.v), hexVerts: g.hexVerts, far, hexAdj: g.hexAdj, pair: new Map() };
    TOPO.set(g, T); return T;
  }
  // corner 0, tile 1, seat 2, table 3: kind = 4 * from + to, then the special pairs
  function pairs(T, n) {
    if (T.pair.has(n)) return T.pair.get(n);
    const { nV, nH } = T, NT = nV + nH + n + 1, type = i => (i < nV ? 0 : i < nV + nH ? 1 : i < nV + nH + n ? 2 : 3), R = new Uint8Array(NT * NT);
    for (let a = 0; a < NT; a++) for (let b = 0; b < NT; b++) R[a * NT + b] = type(a) * 4 + type(b);
    for (let a = 0; a < nV; a++) for (let b = 0; b < nV; b++) { const d = T.far[a][b]; if (d < 4) R[a * NT + b] = d ? 15 + d : 19; }
    T.hexVerts.forEach((l, h) => { for (const v of l) { R[v * NT + nV + h] = 20; R[(nV + h) * NT + v] = 21; } for (const k of T.hexAdj[h]) R[(nV + h) * NT + nV + k] = 22; R[(nV + h) * NT + nV + h] = 23; });
    T.pair.set(n, R); return R;
  }
  const KINDS = 24;

  // ------------------------------------------------------------ the flat file: "OWN1", header length, JSON { cfg, schema, tensors: { name: { shape, at } } }, padding, 32-bit floats
  function read(buffer) {
    if (String.fromCharCode(...new Uint8Array(buffer, 0, 4)) !== 'OWN1') throw new Error('Not a weights file of our network');
    const n = new DataView(buffer).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))), base = (8 + n + 3) & ~3;
    const get = name => { const t = head.tensors[name]; if (!t) throw new Error('Weights file has no ' + name); return { shape: t.shape, d: new Float32Array(buffer, base + t.at, t.shape.reduce((a, b) => a * b, 1)) }; };
    return { cfg: head.cfg, schema: head.schema, get };
  }

  // A net trained before fields were added at the end of the input (docs/own-wide-plan.md): the new fields get zeros. Numbers of players
  // and points to win it never met are read as 4 and 10, the only ones it knows; raw: true leaves them as the file has them.
  // At 4 players to 10 points both give exactly what the old net gave.
  function grow(file, S, raw) {
    const { aids, ...from } = file.schema, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), out = {}; if (same(from, S)) return out;
    for (const k of ['tile', 'misc', 'phases']) if (!same(from[k], S[k])) throw new Error('This network was trained on another input');
    for (const [part, name] of [['table', 't_table'], ['seat', 't_seat']]) {
      if (!same(from[part], S[part].slice(0, from[part].length))) throw new Error('This network was trained on another input');
      const t = file.get(name), w = t.shape[1], rows = S[part].reduce((a, f) => a + f[1], 0), d = new Float32Array(rows * w); d.set(t.d); out[name] = d;
      if (part === 'table' && !raw) {
        const at = {}; let r = 0; for (const f of S.table) { at[f[0]] = r; r += f[1]; }
        for (const n of [2, 3, 5, 6]) d.copyWithin((at.seats + n) * w, (at.seats + 4) * w, (at.seats + 5) * w);
        for (let g = 0; g < 15; g++) d.copyWithin((at.target + g) * w, (at.target + 10) * w, (at.target + 11) * w);
      }
    }
    // pieces of a fifth and sixth seat start as those of the next one
    const longer = (name, n, like) => { const t = file.get(name), w = t.shape[1], d = new Float32Array(n * w); d.set(t.d); for (let r = t.shape[0]; r < n; r++) d.copyWithin(r * w, like(r) * w, (like(r) + 1) * w); out[name] = d; };
    if (from.corner === 250 && S.corner === 254) for (const k of ['t_corner', 't_corner_tile']) longer(k, 254, r => (3 + r % 2) * 25 + 20); else if (from.corner !== S.corner) throw new Error('This network was trained on another input');
    if (from.road === 35 && S.road === 49) for (const k of ['t_road', 't_road_corner']) longer(k, 49, r => 14 + r % 7); else if (from.road !== S.road) throw new Error('This network was trained on another input');
    return out;
  }

  function load(buffer, opts) {
    const file = read(buffer), { d: D, heads: H, layers, e: EW, ge: GW, w: W, ff: FF } = file.cfg, DH = D / H, S = N.SCHEMA, MAXT = 120;
    const grown = grow(file, S, (opts || {}).raw);
    if (DH % 8 || EW % 8 || GW % 8 || W % 8) throw new Error('sizes must be multiples of 8');
    const total = Math.ceil((buffer.byteLength / 4 * 1.2 + MAXT * (D * 12 + FF + MAXT + 8 * EW) + 80 * (EW + D) * 2 + 65536) / 16384) * 16384;
    let memory = null, buf, mul = null;
    if ((opts || {}).simd !== false && typeof WebAssembly === 'object') { try { memory = new WebAssembly.Memory({ initial: total * 4 / 65536 }); mul = simdKernel(memory); } catch (e) { memory = null; } }
    if (mul) buf = memory.buffer; else { memory = null; buf = new ArrayBuffer(total * 4); }
    const F = new Float32Array(buf); if (!mul) mul = jsKernel(F);
    let top = 0; const room = n => { const at = top; top += pad8(n); if (top > total) throw new Error('Out of room'); return at; };
    const ZERO = room(1024);
    function lin(name) { // weights packed for the kernel, bias padded with zeros
      const t = file.get(name + '.weight'), [nOut, nIn] = t.shape, panels = pad8(nOut) / 8, w = room(panels * 8 * nIn), b = room(nOut), bias = file.get(name + '.bias').d;
      for (let r = 0; r < nOut; r++) { const at = w + (r >> 3) * 8 * nIn + (r & 7); for (let i = 0; i < nIn; i++) F[at + i * 8] = t.d[r * nIn + i]; F[b + r] = bias[r]; }
      return { w, b, nIn, nOut, panels };
    }
    const apply = (l, at, rows, out, sa, so) => mul(at, rows, l.nIn, l.w, l.panels, l.b, out, sa || l.nIn, so || pad8(l.nOut));
    const vecs = name => grown[name] || file.get(name).d, norm = name => ({ g: vecs(name + '.weight'), b: vecs(name + '.bias') });
    const offsets = l => { let at = 0; return l.map(f => { const o = at; at += f[1]; return o; }); };
    const aids = file.schema.aids || null, nA = aids ? aids.seat.length : 0, offA = nA ? offsets(aids.seat) : [], aidSeat = nA ? vecs('t_aid_seat') : null, aidCorner = aids && aids.corner ? vecs('t_aid_corner') : null;
    const offT = offsets(S.table), offS = offsets(S.seat), nT = S.table.length, nS = S.seat.length;
    const E = { table: vecs('t_table'), table0: vecs('b_table'), seat: vecs('t_seat'), seat0: vecs('b_seat'), tile: vecs('t_tile'), rob: vecs('t_rob'), tile0: vecs('b_tile'), cornerTile: vecs('t_corner_tile'),
      corner: vecs('t_corner'), corner0: vecs('b_corner'), tileCorner: vecs('t_tile_corner'), robCorner: vecs('t_rob_corner'), roadCorner: vecs('t_road_corner'), road: vecs('t_road'), road0: vecs('b_road') };
    const L = { table: lin('in_table'), seat: lin('in_seat'), tile: lin('in_tile'), corner: lin('in_corner'), roadA: lin('road_a'), roadB: lin('road_b'), t1: lin('trunk1'), t2: lin('trunk2'), misc: lin('misc'), q: lin('query'), val: lin('value'),
      lay: Array.from({ length: layers }, (_, i) => { const k = `layers.${i}.`; return { ln1: norm(k + 'ln1'), qkv: lin(k + 'qkv'), proj: lin(k + 'proj'), ln2: norm(k + 'ln2'), ff1: lin(k + 'ff1'), ff2: lin(k + 'ff2'), rel: vecs(k + 'rel') }; }) };
    const outNorm = norm('out_norm'), biasFor = new Map();
    // attention bonus of every layer, head and pair, laid out once per board shape
    function bonus(T, n) {
      let by = biasFor.get(T); if (!by) biasFor.set(T, by = new Map());
      if (!by.has(n)) { const R = pairs(T, n), k = R.length; by.set(n, L.lay.map(l => { const b = new Float32Array(H * k); for (let h = 0; h < H; h++) for (let i = 0; i < k; i++) b[h * k + i] = l.rel[h * KINDS + R[i]]; return b; })); }
      return by.get(n);
    }
    // work space
    const X = room(MAXT * EW), g = room(GW), rd = room(140 * D), ra = room(MAXT * D), rs = room(MAXT * D), t = room(MAXT * D), nn = room(MAXT * D), q = room(MAXT * 3 * D), kp = room(MAXT * DH + 8 * DH), vp = room(MAXT * DH), s = room(MAXT * pad8(MAXT)), a = room(MAXT * D), u = room(MAXT * D), f = room(MAXT * pad8(FF));
    const pool = room(5 * D + GW), z = room(W), z2 = room(W), misc = room(L.misc.nOut), qv = room(L.q.nOut), val = room(8), relu = (at, n) => { for (const end = at + n; at < end; at++) if (!(F[at] > 0)) F[at] = 0; };
    const plus = (at, tab, row, w) => { row *= w; for (let i = 0; i < w; i++) F[at + i] += tab[row + i]; };
    const setRow = (at, tab, w) => { for (let i = 0; i < w; i++) F[at + i] = tab[i]; };
    function layerNorm(from, to, rows, N0) {
      const G = N0.g, B = N0.b;
      for (let r = 0; r < rows; r++, from += D, to += D) {
        let m = 0, v = 0; for (let i = 0; i < D; i++) m += F[from + i]; m /= D;
        for (let i = 0; i < D; i++) { const y = F[from + i] - m; v += y * y; }
        const k = 1 / Math.sqrt(v / D + 1e-5); for (let i = 0; i < D; i++) F[to + i] = (F[from + i] - m) * k * G[i] + B[i];
      }
    }
    const rootD = 1 / Math.sqrt(DH), rootQ = 1 / Math.sqrt(D);
    function layer(l, bias, NT) {
      const NP = pad8(NT); layerNorm(t, nn, NT, l.ln1); apply(l.qkv, nn, NT, q);
      for (let h = 0; h < H; h++) {
        const qa = q + h * DH, ka = qa + D, va = ka + D, QW = 3 * D; F.fill(0, kp, kp + NP * DH);
        for (let i = 0; i < NT; i++) {
          const kr = ka + i * QW, vr = va + i * QW, kt = kp + (i >> 3) * 8 * DH + (i & 7);
          for (let j = 0; j < DH; j++) F[kt + j * 8] = F[kr + j] * rootD;
          for (let c = 0; c < DH; c += 8) { const to = vp + c * NT + i * 8; for (let j = 0; j < 8; j++) F[to + j] = F[vr + c + j]; }
        }
        mul(qa, NT, DH, kp, NP / 8, ZERO, s, QW, NP);
        for (let i = 0, b = h * NT * NT; i < NT; i++) { const r = s + i * NP; for (let j = 0; j < NT; j++) F[r + j] += bias[b++]; softmaxRow(F, r, NT); }
        mul(s, NT, NT, vp, DH / 8, ZERO, a + h * DH, NP, D);
      }
      apply(l.proj, a, NT, u); for (let i = 0; i < NT * D; i++) F[t + i] += F[u + i];
      layerNorm(t, nn, NT, l.ln2); apply(l.ff1, nn, NT, f); relu(f, NT * pad8(FF)); apply(l.ff2, f, NT, u, pad8(FF)); for (let i = 0; i < NT * D; i++) F[t + i] += F[u + i];
    }
    const dot = (p, r) => { let v = 0; for (let c = 0; c < D; c++) v += F[p + c] * F[r + c]; return v * rootQ; };

    function run(x, geometry, n) {
      const T = topology(geometry), { nV, nH, nE } = T, NT = nV + nH + n + 1, atS = nT, atR = nT + n * nS, atH = atR + 1, atV = atH + nH, atE = atV + nV, atA = atE + nE, atC = atA + n * nA, rob = x[atR];
      if (x.length !== atC + (aidCorner ? nV : 0) || NT > MAXT || nE > 140) throw new Error('input does not fit this board');
      // table, seats
      setRow(g, E.table0, GW); for (let i = 0; i < nT; i++) plus(g, E.table, offT[i] + x[i], GW); relu(g, GW); apply(L.table, g, 1, t + (NT - 1) * D);
      for (let p = 0; p < n; p++) { const r = X + p * EW; setRow(r, E.seat0, EW); for (let i = 0; i < nS; i++) plus(r, E.seat, offS[i] + x[atS + p * nS + i], EW); for (let i = 0; i < nA; i++) plus(r, aidSeat, offA[i] + x[atA + p * nA + i], EW); }
      relu(X, n * EW); apply(L.seat, X, n, t + (nV + nH) * D);
      // tiles with what stands at their corners
      for (let h = 0; h < nH; h++) { const r = X + h * EW; setRow(r, E.tile0, EW); plus(r, E.tile, x[atH + h], EW); if (h === rob) plus(r, E.rob, 0, EW); for (const v of T.hexVerts[h]) plus(r, E.cornerTile, x[atV + v], EW); }
      relu(X, nH * EW); apply(L.tile, X, nH, t + nV * D);
      // corners with their tiles and roads
      for (let v = 0; v < nV; v++) { const r = X + v * EW; setRow(r, E.corner0, EW); plus(r, E.corner, x[atV + v], EW); if (aidCorner) plus(r, aidCorner, x[atC + v], EW); }
      for (let h = 0; h < nH; h++) for (const v of T.hexVerts[h]) { plus(X + v * EW, E.tileCorner, x[atH + h], EW); if (h === rob) plus(X + v * EW, E.robCorner, 0, EW); }
      for (let e = 0; e < nE; e++) for (const v of T.ends[e]) plus(X + v * EW, E.roadCorner, x[atE + e], EW);
      relu(X, nV * EW); apply(L.corner, X, nV, t);
      // what each road joins, back into its corners
      apply(L.roadA, t, nV, ra); F.fill(0, rs, rs + nV * D);
      for (let e = 0; e < nE; e++) {
        const r = rd + e * D, [p, o] = T.ends[e], w = x[atE + e] * D;
        for (let c = 0; c < D; c++) { const y = E.road0[c] + E.road[w + c] + F[ra + p * D + c] + F[ra + o * D + c], k = y > 0 ? y : 0; F[r + c] = k; F[rs + p * D + c] += k; F[rs + o * D + c] += k; }
      }
      apply(L.roadB, rs, nV, u); for (let i = 0; i < nV * D; i++) F[t + i] += F[u + i];
      const B = bonus(T, n); L.lay.forEach((l, i) => layer(l, B[i], NT)); layerNorm(t, t, NT, outNorm);
      // everything together
      const mean = (to, from, k) => { for (let c = 0; c < D; c++) { let y = 0; for (let i = 0; i < k; i++) y += F[from + i * D + c]; F[to + c] = y / k; } };
      mean(pool, t + (NT - 1) * D, 1); mean(pool + D, t + (nV + nH) * D, 1); mean(pool + 2 * D, t, nV); mean(pool + 3 * D, t + nV * D, nH); mean(pool + 4 * D, t + (nV + nH + 1) * D, n - 1); F.copyWithin(pool + 5 * D, g, g + GW);
      apply(L.t1, pool, 1, z); relu(z, W); apply(L.t2, z, 1, z2); relu(z2, W); for (let i = 0; i < W; i++) F[z + i] += F[z2 + i];
      apply(L.misc, z, 1, misc); apply(L.q, z, 1, qv); apply(L.val, z, 1, val);
      const at = 2 * nV + nE + nH, logits = new Float32Array(at + 2 * n + L.misc.nOut);
      for (let v = 0; v < nV; v++) { logits[v] = dot(qv, t + v * D); logits[nV + v] = dot(qv + D, t + v * D); }
      for (let e = 0; e < nE; e++) { const [p, o] = T.ends[e]; logits[2 * nV + e] = dot(qv + 2 * D, t + p * D) + dot(qv + 2 * D, t + o * D) + dot(qv + 3 * D, rd + e * D); }
      for (let h = 0; h < nH; h++) logits[2 * nV + nE + h] = dot(qv + 4 * D, t + (nV + h) * D);
      for (let p = 0; p < n; p++) { const r = t + (nV + nH + p) * D; logits[at + p] = dot(qv + 5 * D, r); logits[at + n + p] = dot(qv + 6 * D, r); }
      for (let i = 0; i < L.misc.nOut; i++) logits[at + 2 * n + i] = F[misc + i];
      return { logits, value: 1 / (1 + Math.exp(-F[val])) };
    }
    return { run, aids, cfg: file.cfg, simd: !!memory, bytes: total * 4 };
  }
  const api = { load, read, grow, topology, pairs, KINDS };
  if (node) module.exports = api; else root.CatanOwnNet = api;
})(typeof window !== 'undefined' ? window : globalThis);
