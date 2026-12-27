// Catan "Expert" value net (docs/expert-computer-plan.md, phase 2): who is likely to win from here, one chance per
// seat, from what ONE seat may see (its seat view + its card counting). 3-4 players on the base board, and (docs/big-net-plan.md)
// 5-6 players on the big one: all sizes (tiles, corners, edges, seats, numbers per player) come from a LAYOUT, and a net
// says which layout it was trained on (meta.board; none = the base board).
// Pure JS, no DOM. Two parts:
//  1. encode(st, me, est, turnSeat) -> a compact record: the board (tiles, numbers, robber, harbours), who owns
//     each corner and edge (relative to me), per-player numbers (raw: points, hand count, dev count, knights,
//     road, titles, pieces left, my own hand) and the site's own derived numbers ("derived inputs": AI.prodOf
//     odds, TrackerWeights weighted odds, "Mine" odds (W.personal + W.openDots), harbour rates, road reach to
//     open corners, title gaps, Hard's evalX and its parts, the card-counted hand estimate) + a few table numbers.
//     tools/net-data.js writes exactly these records; tools/net-train.py expands them the same way as forward().
//  2. forward(rec, W) -> win chance per seat (relative order: entry k = seat (me + k) % n). The net: every player
//     gets the same small MLP over [board from that player's side + its numbers] -> h (64); each player's score
//     comes from [h, mean of the others' h]; softmax over players. W = weights from tools/net-train.py
//     (js/expert-net-w.js, float32, base64).
// est[q] = { k: [5 cards believed in q's hand], u: unknown count } (Expert's card counting); for me, my hand.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;

  const RAW = ['me', 't0', 't1', 't2', 't3', 'o0', 'o1', 'o2', 'o3', 'vp', 'hand', 'dev', 'knights', 'road', 'longest', 'army',
    'settlesLeft', 'citiesLeft', 'roadsLeft', 'vpCards', 'r0', 'r1', 'r2', 'r3', 'r4', 'dK', 'dR', 'dP', 'dM'];
  const DER = ['p0', 'p1', 'p2', 'p3', 'p4', 'ptot', 'w0', 'w1', 'w2', 'w3', 'w4', 'wtot', 'm0', 'm1', 'm2', 'm3', 'm4', 'mtot',
    'q0', 'q1', 'q2', 'q3', 'q4', 'reach0', 'reach1', 'reach2', 'reach3', 'reachN', 'settleN', 'roadGap', 'armyGap',
    'evalX', 'xprod', 'xgrow', 'xhand', 'k0', 'k1', 'k2', 'k3', 'k4', 'unk'];
  const GLOB = ['n3', 'n4', 'b0', 'b1', 'b2', 'b3', 'b4', 'deck', 'turns', 'friendly', 'goal'];
  const NR = RAW.length, NF = RAW.length + DER.length, NG = GLOB.length;
  // more numbers per player on every board but the base one, after the others: seats 5 and 6 of the turn and start order,
  // production spots by kind and number (the same input wherever on the board they are, so what the net learns about a
  // "wheat on 8" holds for every tile), what the robber blocks, and the best open corner nobody else is as near to
  const NUMS = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12], MORE = ['t4', 't5', 'o4', 'o5'];
  for (let r = 0; r < 5; r++) for (const x of NUMS) MORE.push('y' + r + 'n' + x);
  MORE.push('blk0', 'blk1', 'blk2', 'blk3', 'blk4', 'free0', 'free1', 'free2', 'free3');
  const NUMAT = NUMS.reduce((a, x, i) => { a[x] = i; return a; }, new Int8Array(13).fill(-1));

  // sizes and first-layer one-hot columns: shared by all players (C_, board) and per player (O_, ownership from its side)
  function layout(nt, nv, ne, seats, nf) {
    const C_TRES = 0, C_TNUM = C_TRES + nt * 6, C_ROB = C_TNUM + nt * 13, C_PORT = C_ROB + nt, NSHARED = C_PORT + nv * 6;
    const O_V = 0, O_E = O_V + nv * 4, NOWN = O_E + ne * 2, OWNW = Math.ceil((nv + nv + ne) / 4);
    return { nt, nv, ne, seats, nf, C_TRES, C_TNUM, C_ROB, C_PORT, NSHARED, O_V, O_E, NOWN, OWNW, POSW: OWNW + NG + 1 };
  }
  const BASE = layout(19, 54, 72, 4, NF), LAYS = [BASE];
  function layoutOf(nt, nv, ne, seats, nf) {
    for (const L of LAYS) if (L.nt === nt && L.nv === nv && L.ne === ne && L.seats === seats && L.nf === nf) return L;
    const L = layout(nt, nv, ne, seats, nf); LAYS.push(L); return L;
  }
  const modelLayout = M => (M && M.board ? layoutOf(M.board.nt, M.board.nv, M.board.ne, M.board.seats, M.board.nf) : BASE);
  const { C_TRES, C_TNUM, C_ROB, C_PORT, NSHARED, O_V, O_E, NOWN } = BASE, NT = BASE.nt, NV = BASE.nv, NE = BASE.ne;
  const PORTCODE = { any: 1, wood: 2, brick: 3, sheep: 4, wheat: 5, ore: 6 };

  function make(E, AI, W) {
    const H = AI && AI._x;
    const devN = d => (typeof d === 'number' ? d : (d ? d.length : 0));
    const handN = r => (typeof r === 'number' ? r : r[0] + r[1] + r[2] + r[3] + r[4]);
    const Wt = () => W || root.TrackerWeights;

    // the layout a table's records have: 3-4 seats on a 54-corner board = the base one, else 6 seats and the extra numbers
    function tableLayout(st) {
      const g = E.geo(st), n = st.players.length;
      return n <= 4 && g.V.length === NV ? BASE : layoutOf(g.HEXES ? g.HEXES.length : st.hexRes.length, g.V.length, g.E.length, 6, NF + MORE.length);
    }
    // which tables the net knows: the board and players it was trained on (M.board, M.n; none = base board, 3-4 players), 10 points or the range M was
    // trained on (M.vp, v4 phase 3); other tables play without it
    const inGoals = (x, r) => x >= r[0] && x <= r[1];
    function covers(st, M) {
      const n = st.players.length;
      if (!inGoals(n, (M && M.n) || [3, 4]) || !inGoals((st.rules && st.rules.vp) || 10, (M && M.vp) || [10, 10])) return false;
      return M && M.board ? tableLayout(st) === modelLayout(M) : !(st.rules && st.rules.big) && E.geo(st).V.length === NV;
    }

    // the inputs that depend on the board alone (tiles, numbers, harbours), kept for the last board (AI's boardOf compares contents)
    let kept = null;
    function boardPart(B) {
      if (kept && kept.B === B) return kept;
      const TW = Wt(), totals = TW.totals(B.res.map((r, h) => ({ resource: E.RES[r], number: B.num[h] }))), wb = TW.weights(totals);
      const nt = B.res.length, tRes = new Uint8Array(nt), tNum = new Uint8Array(nt), port = new Uint8Array(B.g.V.length);
      for (let h = 0; h < nt; h++) { tRes[h] = B.res[h] < 0 ? 5 : B.res[h]; tNum[h] = Math.max(0, Math.min(12, B.num[h] | 0)); }
      for (let i = 0; i < B.portE.length; i++) { const c = PORTCODE[B.portT[i]] || 0; for (const v of B.g.E[B.portE[i]].v) port[v] = c; }
      kept = { B, tRes, tNum, port, totals: E.RES.map(r => totals[r]), wb: E.RES.map(r => wb[r]), spot: Float32Array.from(B.spot) };
      return kept;
    }

    const blank = (n, Y) => ({ n, tRes: new Uint8Array(Y.nt), tNum: new Uint8Array(Y.nt), robber: -1, port: new Uint8Array(Y.nv),
      vRel: new Uint8Array(Y.nv), vLvl: new Uint8Array(Y.nv), eRel: new Uint8Array(Y.ne), F: new Float32Array(n * Y.nf), G: new Float32Array(NG) });

    // st = a seat view (or a sampled world) as seen from me; turnSeat = whose turn it is (default st.turn)
    // Speed only: look = AI._x.look(st) if the caller already has it; into = an old record of the same table size to overwrite.
    function encode(st, me, est, turnSeat, look, into) {
      const n = st.players.length, L = look || H.look(st), BP = boardPart(L.B), TW = Wt();
      const rel = q => (q - me + n) % n;
      const ts = turnSeat == null ? st.turn : turnSeat, first = st.order ? st.order[0] : 0;
      const Y = tableLayout(st), nv = Y.nv, ne = Y.ne, nf = Y.nf, more = nf > NF;
      const rec = into && into.n === n && into.vRel.length === nv && into.F.length === n * nf ? into : blank(n, Y);
      rec.robber = st.robber;
      rec.tRes.set(BP.tRes); rec.tNum.set(BP.tNum); rec.port.set(BP.port);
      for (let v = 0; v < nv; v++) { const o = st.vOwner[v]; if (o >= 0) { rec.vRel[v] = rel(o); rec.vLvl[v] = st.vLevel[v]; } else { rec.vRel[v] = 255; rec.vLvl[v] = 0; } }
      for (let e = 0; e < ne; e++) { const o = st.eOwner[e]; rec.eRel[e] = o >= 0 ? rel(o) : 255; }
      const G = rec.G, F = rec.F; F.fill(0);
      G[0] = n === Y.seats - 1 ? 1 : 0; G[1] = n === Y.seats ? 1 : 0; // one seat free / a full table
      for (let r = 0; r < 5; r++) G[2 + r] = st.bank[r] / 19;
      G[7] = (Array.isArray(st.deck) ? st.deck.length : st.deck) / 25; G[8] = (st.turns || 0) / 100; G[9] = st.rules && st.rules.friendly ? 1 : 0;
      G[10] = (((st.rules && st.rules.vp) || 10) - 10) / 5; // points to win: 0 for a normal game, and nets from before v4 phase 3 have no weights for it

      const wHard = L.B.w, { spot, wb } = BP, { T, res, pip } = L.B;
      // open corners (nobody can build next to them yet) for "Mine"
      const openD = [0, 0, 0, 0, 0];
      for (let i = 0; i < L.nOpen; i++) { const a = L.open[i] * T.W; for (let j = a; j < a + T.W; j++) { const h = T.hexes[j]; if (h < 0) break; const r = res[h]; if (r >= 0) openD[r] += pip[h]; } }
      const roadLen = [], knights = [];
      for (let q = 0; q < n; q++) { roadLen.push((st.roadLen && st.roadLen[q]) || 0); knights.push(st.players[q].knights || 0); }
      const own = [0, 0, 0, 0, 0], best = [0, 0, 0, 0], parts = { vp: 0, prod: 0, grow: 0, hand: 0 };
      for (let q = 0; q < n; q++) {
        const k = rel(q), P = st.players[q], o = k * nf, x = o + NF, hand = handN(P.res), ta = (q - ts + n) % n, sa = (q - first + n) % n;
        F[o] = q === me ? 1 : 0;
        F[ta < 4 ? o + 1 + ta : x + ta - 4] = 1;
        F[sa < 4 ? o + 5 + sa : x + 2 + sa - 4] = 1;
        F[o + 9] = L.vp[q] / 10; F[o + 10] = hand / 10; F[o + 11] = devN(P.dev) / 5; F[o + 12] = (P.knights || 0) / 5;
        F[o + 13] = roadLen[q] / 10; F[o + 14] = st.longest && st.longest.p === q ? 1 : 0; F[o + 15] = st.army && st.army.p === q ? 1 : 0;
        const settles = E.PIECES.settle - L.towns[q];
        F[o + 16] = settles / 5; F[o + 17] = (E.PIECES.city - L.cities[q]) / 4; F[o + 18] = (E.PIECES.road - L.roads[q]) / 15;
        if (q === me) {
          F[o + 19] = (P.vpCards || 0) / 2;
          for (let r = 0; r < 5; r++) F[o + 20 + r] = P.res[r] / 5;
          if (Array.isArray(P.dev)) for (const c of P.dev) { const i = 'KRPM'.indexOf(c); if (i >= 0) F[o + 25 + i] += 1 / 2; }
        }
        // ---- derived inputs
        const d = o + NR, q5 = q * 5, prod = L.prod;
        let pt = 0, wt = 0;
        for (let r = 0; r < 5; r++) { const y = prod[q5 + r]; F[d + r] = y / 10; pt += y; const x = y * wb[r]; F[d + 6 + r] = x / 10; wt += x; own[r] = L.own[q5 + r]; }
        F[d + 5] = pt / 20; F[d + 11] = wt / 20;
        const mw = TW.personal5(own, openD, BP.totals);
        let mt = 0; for (let r = 0; r < 5; r++) { F[d + 12 + r] = mw[r]; mt += prod[q5 + r] * mw[r]; }
        F[d + 17] = mt / 20;
        const ports = L.ports[q]; // bit r = a 2:1 harbour of r, bit 5 = a 3:1
        for (let r = 0; r < 5; r++) F[d + 18 + r] = 2 / ((ports >> r) & 1 ? 2 : ports & 32 ? 3 : 4);
        let nOpen = 0; best[0] = best[1] = best[2] = best[3] = 0;
        for (let i = 0; i < L.nOpen; i++) { const v = L.open[i], x = L.near[q * nv + v]; if (x > 3) continue; if (spot[v] > best[x]) best[x] = spot[v]; if (x <= 2) nOpen++; }
        for (let i = 0; i < 4; i++) F[d + 23 + i] = best[i] / 15;
        F[d + 27] = nOpen / 10; F[d + 28] = (settles > 0 ? L.spots[q] : 0) / 5;
        let or = 0, ok = 0; for (let x = 0; x < n; x++) if (x !== q) { or = Math.max(or, roadLen[x]); ok = Math.max(ok, knights[x]); }
        F[d + 29] = (roadLen[q] - or) / 5; F[d + 30] = (knights[q] - ok) / 3;
        // Hard's evalX as me sees each player: the others' hands and dev cards are hidden (hide), so a real seat view and a sampled world read the same
        parts.prod = parts.grow = parts.hand = 0;
        const ev = H.evalX(st, q, wHard, { endTurn: true, parts, look: L, hide: q !== me });
        F[d + 31] = ev / 100; F[d + 32] = (parts.prod || 0) / 50; F[d + 33] = (parts.grow || 0) / 50; F[d + 34] = (parts.hand || 0) / 20;
        if (q === me) for (let r = 0; r < 5; r++) F[d + 35 + r] = P.res[r] / 5; // my own hand: all known
        else if (est && est[q]) { const es = est[q]; for (let r = 0; r < 5; r++) F[d + 35 + r] = es.k[r] / 5; F[d + 40] = es.u / 5; }
        else F[d + 40] = hand / 5;
        if (more) {
          for (let r = 0; r < 5; r++) F[x + 54 + r] = (L.own[q5 + r] - prod[q5 + r]) / 5;
          for (let i = 0; i < L.nOpen; i++) {
            const v = L.open[i], near = L.near[q * nv + v]; if (near > 3 || !(spot[v] / 15 > F[x + 59 + near])) continue;
            let alone = true; for (let y = 0; y < n && alone; y++) if (y !== q && L.near[y * nv + v] <= near) alone = false;
            if (alone) F[x + 59 + near] = spot[v] / 15;
          }
        }
      }
      if (more) for (let v = 0; v < nv; v++) {
        const at = st.vOwner[v]; if (at < 0) continue;
        const x = rel(at) * nf + NF + 4;
        for (let j = v * T.W; j < v * T.W + T.W; j++) { const h = T.hexes[j]; if (h < 0) break; const r = res[h], c = NUMAT[BP.tNum[h]]; if (r >= 0 && c >= 0) F[x + r * 10 + c] += st.vLevel[v] / 2; }
      }
      return rec;
    }
    // the equal forms of a board as index maps for tiles, corners and edges; form 0 = as it is. Of the 6 turns x mirror the
    // base board keeps all 12, the big one 4. nt = the board's number of tiles
    const forms = {};
    function symmetries(nt) {
      nt = nt || NT; if (forms[nt]) return forms[nt];
      const G = [E.G, E.BIG].find(g => g.HEXES.length === nt), key = (x, y) => Math.round(x * 100) + ',' + Math.round(y * 100);
      const hk = new Map(G.HEXES.map((h, i) => [key(h.x, h.y), i])), vk = new Map(G.V.map((v, i) => [key(v.x, v.y), i]));
      const ek = new Map(G.E.map((e, i) => [e.v.slice().sort((a, b) => a - b).join(','), i])), out = { hex: [], v: [], e: [] };
      const odd = new Error('not a symmetry');
      for (let m = 0; m < 2; m++) for (let k = 0; k < 6; k++) try {
        const a = Math.PI / 3 * k, c = Math.cos(a), s = Math.sin(a);
        const T = (x, y) => { if (m) x = -x; return [x * c - y * s, x * s + y * c]; };
        const look = (mp, x, y) => { const r = mp.get(key(...T(x, y))); if (r === undefined) throw odd; return r; };
        const vv = G.V.map(v => look(vk, v.x, v.y)), hh = G.HEXES.map(h => look(hk, h.x, h.y));
        const ee = G.E.map(e => { const r = ek.get(e.v.map(x => vv[x]).sort((p, q) => p - q).join(',')); if (r === undefined) throw odd; return r; });
        out.hex.push(hh); out.v.push(vv); out.e.push(ee);
      } catch (e) { if (e !== odd) throw e; }
      return forms[nt] = out;
    }
    function turned(rec, s) { // the same table with the board turned / mirrored: the numbers (F, G) don't change
      const S = symmetries(rec.tRes.length), move = (a, m) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[m[i]] = a[i]; return o; };
      return { n: rec.n, tRes: move(rec.tRes, S.hex[s]), tNum: move(rec.tNum, S.hex[s]), robber: S.hex[s][rec.robber], port: move(rec.port, S.v[s]),
        vRel: move(rec.vRel, S.v[s]), vLvl: move(rec.vLvl, S.v[s]), eRel: move(rec.eRel, S.e[s]), F: rec.F, G: rec.G };
    }
    return { encode, covers, symmetries, turned, tableLayout };
  }

  // ---------------------------------------------------------------- the net (same maths as tools/net-train.py)
  function bytes(s) {
    if (node) { const b = Buffer.from(s, 'base64'); return new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
    const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function half(h) { // IEEE float16 bits -> number
    const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
    if (e === 0) return s * f * Math.pow(2, -24);
    if (e === 31) return f ? NaN : s * Infinity;
    return s * (1 + f / 1024) * Math.pow(2, e - 15);
  }
  // W file: { meta: { nf, h1, h2, h3, derived, dtype }, t: { name: [shape, base64] } } -> Float32Arrays
  // meta.board { nt, nv, ne, seats, nf } = the records' layout and meta.n = [fewest, most players]; without them the base board, 3-4 players.
  // meta.flat 0 = the net reads no one-hots of tiles, corners and edges, only the numbers (t.ws and t.wo are left out)
  function loadW(file) {
    const t = {};
    for (const k in file.t) {
      const u = bytes(file.t[k][1]);
      if (file.meta.dtype === 'f16') { const dv = new DataView(u.buffer), a = new Float32Array(u.length / 2); for (let i = 0; i < a.length; i++) a[i] = half(dv.getUint16(i * 2, true)); t[k] = a; }
      else t[k] = new Float32Array(u.buffer);
    }
    return Object.assign({}, file.meta, { t });
  }
  // The weights laid out for forward(): one list of first-layer columns (H1 numbers each: ownership, then per-player
  // numbers, then table numbers) and the second and third layers turned so that each INPUT's weights are a column too.
  // Adding columns, eight at a time, gives every unit exactly the same additions in the same order as the plain sum
  // over its inputs (floating-point sums depend on the order), and an input of 0 can be left out.
  const PREP = new WeakMap(); let lastM = null, lastP = null;
  function prep(M) {
    if (M === lastM) return lastP;
    let p = PREP.get(M);
    if (!p) {
      const Y = modelLayout(M), { NOWN, nt: NT, nv: NV, ne: NE } = Y;
      const { h1: H1, h2: H2, h3: H3, nf } = M, t = M.t, first = new Float32Array((NOWN + nf + NG) * H1);
      if (M.flat !== 0) first.set(t.wo.subarray(0, NOWN * H1), 0); first.set(t.wf.subarray(0, nf * H1), NOWN * H1); first.set(t.wg.subarray(0, NG * H1), (NOWN + nf) * H1);
      const turn = (w, rows, cols) => { const a = new Float32Array(rows * cols); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) a[j * rows + i] = w[i * cols + j]; return a; };
      const most = Math.max(NV + NE + nf, H1) + 8;
      p = { Y, first, second: turn(t.w2, H2, H1), third: turn(t.w3, H3, 2 * H2), at: new Int32Array(most), by: new Float64Array(most),
        a: new Float64Array(H1), S: new Float64Array(H1), z: new Float64Array(H3), c: new Float64Array(H2), hs: Array.from({ length: Y.seats }, () => new Float64Array(H2)),
        tRes: new Uint8Array(NT), tNum: new Uint8Array(NT), port: new Uint8Array(NV), base: null, baseId: null, memo: newMemo(H2, Y) };
      PREP.set(M, p);
    }
    lastM = M; lastP = p; return p;
  }
  // out[j] += by[0] * W[at[0] + j], then by[1] * W[at[1] + j], ... for m columns of H numbers
  function addColumns(out, H, W, at, by, m) {
    let i = 0;
    for (; i + 8 <= m; i += 8) {
      const a = at[i], b = at[i + 1], c = at[i + 2], d = at[i + 3], e = at[i + 4], f = at[i + 5], g = at[i + 6], h = at[i + 7];
      const A = by[i], B = by[i + 1], C = by[i + 2], D = by[i + 3], E = by[i + 4], F = by[i + 5], G = by[i + 6], I = by[i + 7];
      for (let j = 0; j < H; j++) out[j] = out[j] + A * W[a + j] + B * W[b + j] + C * W[c + j] + D * W[d + j] + E * W[e + j] + F * W[f + j] + G * W[g + j] + I * W[h + j];
    }
    for (; i < m; i++) { const a = at[i], A = by[i]; for (let j = 0; j < H; j++) out[j] += A * W[a + j]; }
  }
  const same = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  // the first layer's sum over tiles, robber and harbours: the same all game, so kept per robber tile for the last board
  function boardSum(rec, M, P) {
    const { nt: NT, nv: NV, C_TRES, C_TNUM, C_ROB, C_PORT } = P.Y;
    if (!P.base || !same(rec.tRes, P.tRes) || !same(rec.tNum, P.tNum) || !same(rec.port, P.port)) { P.tRes.set(rec.tRes); P.tNum.set(rec.tNum); P.port.set(rec.port); P.base = new Array(NT).fill(null); P.baseId = new Array(NT).fill(0); }
    if (P.base[rec.robber]) return P.base[rec.robber];
    const H1 = M.h1, t = M.t, S = new Float64Array(H1);
    for (let j = 0; j < H1; j++) S[j] = t.b1[j];
    const addCol = col => { const o = col * H1; for (let j = 0; j < H1; j++) S[j] += t.ws[o + j]; };
    if (M.flat !== 0) {
      for (let h = 0; h < NT; h++) { addCol(C_TRES + h * 6 + rec.tRes[h]); addCol(C_TNUM + h * 13 + rec.tNum[h]); }
      addCol(C_ROB + rec.robber);
      for (let v = 0; v < NV; v++) if (rec.port[v]) addCol(C_PORT + v * 6 + rec.port[v] - 1);
    }
    P.base[rec.robber] = S; P.baseId[rec.robber] = ++P.memo.serial; return S;
  }

  // While thinking about one move the same player rows come back again and again (4 of 5: the same table, only one hand
  // changed). So the last results are remembered: a position (who owns what, table numbers, board) gets a number, a
  // row = position number + that player's inputs, a table = its rows. Nothing is trusted to a hash: every remembered
  // input is compared bit for bit before its result is used again.
  const POSN = 32, ROWN = 512; // positions, rows kept (words per position: layout's POSW)
  function newMemo(H2, { OWNW, POSW, nf: NF, seats }) {
    const pos = new Uint32Array(POSW);
    return { serial: 0, pos, own: new Uint8Array(pos.buffer, 0, OWNW * 4), num: new Float32Array(pos.buffer, OWNW * 4, NG),
      posKeys: new Uint32Array(POSN * POSW), posHash: new Int32Array(POSN), posId: new Float64Array(POSN), posNext: 0,
      rowKeys: new Uint32Array(ROWN * NF), rowPos: new Float64Array(ROWN), rowId: new Float64Array(ROWN), rowH: new Float64Array(ROWN * H2),
      ids: new Float64Array(seats), outKeys: new Float64Array(ROWN * seats), outs: new Float64Array(ROWN * seats) };
  }
  const mix = (h, x) => { h = Math.imul(h ^ x, 0x9e3779b1); return h ^ (h >>> 15); };
  function sameWords(a, i, b, j, n) { for (let k = 0; k < n; k++) if (a[i + k] !== b[j + k]) return false; return true; }
  function positionId(rec, baseId, Y, { nv: NV, POSW }) {
    const w = Y.pos; Y.own.set(rec.vRel, 0); Y.own.set(rec.vLvl, NV); Y.own.set(rec.eRel, 2 * NV); Y.num.set(rec.G); w[POSW - 1] = baseId;
    let h = 0; for (let i = 0; i < POSW; i++) h = mix(h, w[i]);
    for (let i = 0; i < POSN; i++) if (Y.posId[i] && Y.posHash[i] === h && sameWords(Y.posKeys, i * POSW, w, 0, POSW)) return Y.posId[i];
    const i = Y.posNext; Y.posNext = (i + 1) % POSN;
    Y.posKeys.set(w, i * POSW); Y.posHash[i] = h; return Y.posId[i] = ++Y.serial;
  }
  // rec -> chances (Float64Array, entry k = relative seat k)
  function forward(rec, M) {
    const { h1: H1, h2: H2, h3: H3 } = M, nf = M.nf, t = M.t, n = rec.n, P = prep(M), { NOWN, O_V, O_E, nv: NV, ne: NE, nf: NF, seats } = P.Y;
    if (rec.vRel.length !== NV || rec.F.length !== n * NF || n > seats) throw new Error('this net was trained on another board or table size');
    const { first, second, third, at, by, a, S, z, c, hs } = P, { vRel, vLvl, eRel, F, G } = rec;
    const base = boardSum(rec, M, P), Y = P.memo, id = positionId(rec, P.baseId[rec.robber], Y, P.Y), flat = M.flat !== 0, ids = Y.ids, bits = new Uint32Array(F.buffer, F.byteOffset, n * NF);
    let m = 0, summed = false, hash = 0;
    for (let k = n; k < seats; k++) ids[k] = 0;
    for (let k = 0; k < n; k++) {
      let x = mix(k, id); for (let i = k * NF; i < k * NF + NF; i++) x = mix(x, bits[i]);
      const slot = x & (ROWN - 1), h = hs[k], from = slot * H2;
      if (Y.rowPos[slot] === id * seats + k && sameWords(Y.rowKeys, slot * NF, bits, k * NF, NF)) {
        for (let i = 0; i < H2; i++) h[i] = Y.rowH[from + i];
        ids[k] = Y.rowId[slot]; hash = mix(hash, ids[k]); continue;
      }
      if (!summed) { // the part all players share
        summed = true; S.set(base); m = 0;
        for (let i = 0; i < NG; i++) if (G[i]) { at[m] = (NOWN + nf + i) * H1; by[m++] = G[i]; }
        addColumns(S, H1, first, at, by, m);
      }
      m = 0;
      if (flat) for (let v = 0; v < NV; v++) if (vRel[v] !== 255) { at[m] = (O_V + v * 4 + (vRel[v] === k ? 0 : 2) + vLvl[v] - 1) * H1; by[m++] = 1; }
      if (flat) for (let e = 0; e < NE; e++) if (eRel[e] !== 255) { at[m] = (O_E + e * 2 + (eRel[e] === k ? 0 : 1)) * H1; by[m++] = 1; }
      for (let i = 0; i < nf; i++) { const x = F[k * NF + i]; if (x) { at[m] = (NOWN + i) * H1; by[m++] = x; } }
      a.set(S); addColumns(a, H1, first, at, by, m);
      m = 0;
      for (let j = 0; j < H1; j++) if (a[j] > 0) { at[m] = j * H2; by[m++] = a[j]; }
      for (let i = 0; i < H2; i++) h[i] = t.b2[i];
      addColumns(h, H2, second, at, by, m);
      for (let i = 0; i < H2; i++) { if (!(h[i] > 0)) h[i] = 0; Y.rowH[from + i] = h[i]; }
      for (let i = 0; i < NF; i++) Y.rowKeys[slot * NF + i] = bits[k * NF + i];
      Y.rowPos[slot] = id * seats + k; ids[k] = Y.rowId[slot] = ++Y.serial; hash = mix(hash, ids[k]);
    }
    const out = new Float64Array(n), kept = (hash & (ROWN - 1)) * seats;
    let known = true; for (let k = 0; k < seats && known; k++) known = Y.outKeys[kept + k] === ids[k];
    if (known) { for (let k = 0; k < n; k++) out[k] = Y.outs[kept + k]; return out; }
    const sc = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const hk = hs[k];
      c.fill(0);
      for (let q = 0; q < n; q++) if (q !== k) { const hq = hs[q]; for (let i = 0; i < H2; i++) c[i] += hq[i] / (n - 1); }
      for (let i = 0; i < H3; i++) z[i] = t.b3[i];
      m = 0; for (let j = 0; j < H2; j++) if (hk[j] || c[j]) at[m++] = j;
      let i = 0;
      for (; i + 4 <= m; i += 4) { // four inputs at a time; each adds (own weight x own + others' weight x others' mean)
        const j0 = at[i], j1 = at[i + 1], j2 = at[i + 2], j3 = at[i + 3], x0 = hk[j0], x1 = hk[j1], x2 = hk[j2], x3 = hk[j3], y0 = c[j0], y1 = c[j1], y2 = c[j2], y3 = c[j3];
        const a0 = j0 * H3, a1 = j1 * H3, a2 = j2 * H3, a3 = j3 * H3, b0 = a0 + H2 * H3, b1 = a1 + H2 * H3, b2 = a2 + H2 * H3, b3 = a3 + H2 * H3;
        for (let r = 0; r < H3; r++) z[r] = z[r] + (third[a0 + r] * x0 + third[b0 + r] * y0) + (third[a1 + r] * x1 + third[b1 + r] * y1) + (third[a2 + r] * x2 + third[b2 + r] * y2) + (third[a3 + r] * x3 + third[b3 + r] * y3);
      }
      for (; i < m; i++) { const j = at[i], x = hk[j], y = c[j], o = j * H3, u = o + H2 * H3; for (let r = 0; r < H3; r++) z[r] += third[o + r] * x + third[u + r] * y; }
      let s = t.b4[0];
      for (let r = 0; r < H3; r++) if (z[r] > 0) s += t.w4[r] * z[r];
      sc[k] = s;
    }
    let mx = -Infinity; for (let k = 0; k < n; k++) mx = Math.max(mx, sc[k]);
    let tot = 0; for (let k = 0; k < n; k++) { out[k] = Math.exp(sc[k] - mx); tot += out[k]; }
    for (let k = 0; k < n; k++) out[k] /= tot;
    for (let k = 0; k < n; k++) Y.outs[kept + k] = out[k];
    for (let k = 0; k < seats; k++) Y.outKeys[kept + k] = ids[k];
    return out;
  }

  const api = { NT, NV, NE, NSHARED, NOWN, RAW, DER, MORE, GLOB, NR, NF, NG, BASE, layoutOf, modelLayout, C_TRES, C_TNUM, C_ROB, C_PORT, O_V, O_E, make, forward, loadW };
  if (node) {
    const E = require('./engine.js'), AI = require('./ai.js'), W = require('./weights.js');
    Object.assign(api, make(E, AI, W));
    module.exports = api;
  } else {
    // the page and the worker: engine, ai and weights are loaded first
    Object.assign(api, make(root.CatanEngine, root.CatanAI, root.TrackerWeights));
    root.CatanExpertNet = api;
  }
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
