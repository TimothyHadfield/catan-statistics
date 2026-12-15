// FROZEN copy of js/expert-net.js for the Expert v2.0 milestone (tests/expert-v2.js), on frozen Hard. Never edit.
// Catan "Expert" value net (docs/expert-computer-plan.md, phase 2): who is likely to win from here, one chance per
// seat, from what ONE seat may see (its seat view + its card counting), 3 and 4 players on the base board.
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

  const NT = 19, NV = 54, NE = 72;
  // first-layer one-hot columns: shared by all players (board) and per player (ownership from its side)
  const C_TRES = 0, C_TNUM = C_TRES + NT * 6, C_ROB = C_TNUM + NT * 13, C_PORT = C_ROB + NT, NSHARED = C_PORT + NV * 6;
  const O_V = 0, O_E = O_V + NV * 4, NOWN = O_E + NE * 2;
  const RAW = ['me', 't0', 't1', 't2', 't3', 'o0', 'o1', 'o2', 'o3', 'vp', 'hand', 'dev', 'knights', 'road', 'longest', 'army',
    'settlesLeft', 'citiesLeft', 'roadsLeft', 'vpCards', 'r0', 'r1', 'r2', 'r3', 'r4', 'dK', 'dR', 'dP', 'dM'];
  const DER = ['p0', 'p1', 'p2', 'p3', 'p4', 'ptot', 'w0', 'w1', 'w2', 'w3', 'w4', 'wtot', 'm0', 'm1', 'm2', 'm3', 'm4', 'mtot',
    'q0', 'q1', 'q2', 'q3', 'q4', 'reach0', 'reach1', 'reach2', 'reach3', 'reachN', 'settleN', 'roadGap', 'armyGap',
    'evalX', 'xprod', 'xgrow', 'xhand', 'k0', 'k1', 'k2', 'k3', 'k4', 'unk'];
  const GLOB = ['n3', 'n4', 'b0', 'b1', 'b2', 'b3', 'b4', 'deck', 'turns', 'friendly'];
  const NR = RAW.length, NF = RAW.length + DER.length, NG = GLOB.length;
  const PORTCODE = { any: 1, wood: 2, brick: 3, sheep: 4, wheat: 5, ore: 6 };

  function make(E, AI, W) {
    const H = AI && AI._x;
    const cnt = a => (typeof a === 'number' ? a : (a ? (a.reduce ? a.reduce((x, y) => x + (typeof y === 'number' ? y : 1), 0) : a.length) : 0));
    const devN = d => (typeof d === 'number' ? d : (d ? d.length : 0));
    const handN = r => (typeof r === 'number' ? r : r[0] + r[1] + r[2] + r[3] + r[4]);
    const Wt = () => W || root.TrackerWeights;

    // which tables the net knows: 3-4 players, base board, 10 points (other tables keep Expert v1's score)
    function covers(st) { const n = st.players.length; return (n === 3 || n === 4) && !(st.rules && st.rules.big) && E.geo(st).V.length === NV && (!st.rules || !st.rules.vp || st.rules.vp === 10); }

    // st = a seat view (or a sampled world) as seen from me; turnSeat = whose turn it is (default st.turn)
    function encode(st, me, est, turnSeat) {
      const n = st.players.length, g = E.geo(st), TW = Wt();
      const rel = q => (q - me + n) % n;
      const ts = turnSeat == null ? st.turn : turnSeat, first = st.order ? st.order[0] : 0;
      const rec = { n, tRes: new Uint8Array(NT), tNum: new Uint8Array(NT), robber: st.robber, port: new Uint8Array(NV),
        vRel: new Uint8Array(NV).fill(255), vLvl: new Uint8Array(NV), eRel: new Uint8Array(NE).fill(255), F: new Float32Array(n * NF), G: new Float32Array(NG) };
      for (let h = 0; h < NT; h++) { rec.tRes[h] = st.hexRes[h] < 0 ? 5 : st.hexRes[h]; rec.tNum[h] = Math.max(0, Math.min(12, st.hexNum[h] | 0)); }
      for (const pt of st.ports) { const c = PORTCODE[pt.type] || 0; for (const v of g.E[pt.e].v) rec.port[v] = c; }
      for (let v = 0; v < NV; v++) if (st.vOwner[v] >= 0) { rec.vRel[v] = rel(st.vOwner[v]); rec.vLvl[v] = st.vLevel[v]; }
      for (let e = 0; e < NE; e++) if (st.eOwner[e] >= 0) rec.eRel[e] = rel(st.eOwner[e]);
      const G = rec.G;
      G[0] = n === 3 ? 1 : 0; G[1] = n === 4 ? 1 : 0;
      for (let r = 0; r < 5; r++) G[2 + r] = st.bank[r] / 19;
      G[7] = (Array.isArray(st.deck) ? st.deck.length : st.deck) / 25; G[8] = (st.turns || 0) / 100; G[9] = st.rules && st.rules.friendly ? 1 : 0;

      // what me sees of each player: others' hands and dev cards as counts only (so Hard's evalX reads the same
      // thing in a real seat view and in a sampled world)
      const seen = Object.assign({}, st, { players: st.players.map((P, q) => (q === me ? P : Object.assign({}, P, { res: handN(P.res), dev: devN(P.dev), vpCards: 0 }))) });
      const wHard = AI.weights(st, 'hard');
      const board = TW.totals(st.hexRes.map((r, h) => ({ resource: E.RES[r], number: st.hexNum[h] })));
      const wb = TW.weights(board);
      // open corners (nobody can build next to them yet) for "Mine"
      const openD = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }, spot = new Float32Array(NV), open = new Uint8Array(NV);
      for (let v = 0; v < NV; v++) {
        let sp = 0;
        for (const h of g.V[v].hexes) { const r = st.hexRes[h]; if (r >= 0) sp += E.pips(st.hexNum[h]) * wHard[r]; }
        spot[v] = sp;
        if (E.farEnough(st, v)) { open[v] = 1; for (const h of g.V[v].hexes) { const r = st.hexRes[h]; if (r >= 0) openD[E.RES[r]] += E.pips(st.hexNum[h]); } }
      }
      let maxRoad = [], maxKn = [];
      for (let q = 0; q < n; q++) { maxRoad.push((st.roadLen && st.roadLen[q]) || 0); maxKn.push(st.players[q].knights || 0); }
      for (let q = 0; q < n; q++) {
        const k = rel(q), P = st.players[q], o = k * NF, F = rec.F;
        F[o] = q === me ? 1 : 0;
        F[o + 1 + ((q - ts + n) % n)] = 1;
        F[o + 5 + ((q - first + n) % n)] = 1;
        F[o + 9] = E.publicVP(st, q) / 10; F[o + 10] = handN(P.res) / 10; F[o + 11] = devN(P.dev) / 5; F[o + 12] = (P.knights || 0) / 5;
        F[o + 13] = maxRoad[q] / 10; F[o + 14] = st.longest && st.longest.p === q ? 1 : 0; F[o + 15] = st.army && st.army.p === q ? 1 : 0;
        F[o + 16] = E.settlesLeft(st, q) / 5; F[o + 17] = E.citiesLeft(st, q) / 4; F[o + 18] = E.roadsLeft(st, q) / 15;
        if (q === me) {
          F[o + 19] = (P.vpCards || 0) / 2;
          for (let r = 0; r < 5; r++) F[o + 20 + r] = P.res[r] / 5;
          if (Array.isArray(P.dev)) for (const c of P.dev) { const i = 'KRPM'.indexOf(c); if (i >= 0) F[o + 25 + i] += 1 / 2; }
        }
        // ---- derived inputs
        const d = o + NR;
        const pr = AI.prodOf(st, q), own = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
        let pt = 0, wt = 0;
        for (let r = 0; r < 5; r++) { F[d + r] = pr[r] / 10; pt += pr[r]; const x = pr[r] * wb[E.RES[r]]; F[d + 6 + r] = x / 10; wt += x; }
        F[d + 5] = pt / 20; F[d + 11] = wt / 20;
        st.vOwner.forEach((ow, v) => { if (ow !== q) return; for (const h of g.V[v].hexes) { const r = st.hexRes[h]; if (r >= 0) own[E.RES[r]] += E.pips(st.hexNum[h]) * st.vLevel[v]; } });
        const mw = TW.personal(own, openD, board);
        let mt = 0; for (let r = 0; r < 5; r++) { const m = mw[E.RES[r]]; F[d + 12 + r] = m; mt += pr[r] * m; }
        F[d + 17] = mt / 20;
        for (let r = 0; r < 5; r++) F[d + 18 + r] = 2 / E.rate(st, q, r);
        const dist = H.distFrom(st, x => x === q), best = [0, 0, 0, 0];
        let nOpen = 0;
        for (let v = 0; v < NV; v++) { if (!open[v] || dist[v] > 3) continue; if (spot[v] > best[dist[v]]) best[dist[v]] = spot[v]; if (dist[v] <= 2) nOpen++; }
        for (let i = 0; i < 4; i++) F[d + 23 + i] = best[i] / 15;
        F[d + 27] = nOpen / 10; F[d + 28] = (E.settlesLeft(st, q) > 0 ? E.legalSettles(st, q).length : 0) / 5;
        let or = 0, ok = 0; for (let x = 0; x < n; x++) if (x !== q) { or = Math.max(or, maxRoad[x]); ok = Math.max(ok, maxKn[x]); }
        F[d + 29] = (maxRoad[q] - or) / 5; F[d + 30] = (maxKn[q] - ok) / 3;
        const parts = {}, ev = H.evalX(seen, q, wHard, { endTurn: true, parts });
        F[d + 31] = ev / 100; F[d + 32] = (parts.prod || 0) / 50; F[d + 33] = (parts.grow || 0) / 50; F[d + 34] = (parts.hand || 0) / 20;
        const es = q === me ? { k: P.res, u: 0 } : (est && est[q]) || { k: [0, 0, 0, 0, 0], u: handN(P.res) };
        for (let r = 0; r < 5; r++) F[d + 35 + r] = es.k[r] / 5;
        F[d + 40] = es.u / 5;
      }
      return rec;
    }
    return { encode, covers };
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
  function loadW(file) {
    const t = {};
    for (const k in file.t) {
      const u = bytes(file.t[k][1]);
      if (file.meta.dtype === 'f16') { const dv = new DataView(u.buffer), a = new Float32Array(u.length / 2); for (let i = 0; i < a.length; i++) a[i] = half(dv.getUint16(i * 2, true)); t[k] = a; }
      else t[k] = new Float32Array(u.buffer);
    }
    return Object.assign({}, file.meta, { t });
  }
  // rec -> chances (Float64Array, entry k = relative seat k)
  function forward(rec, M) {
    const { h1: H1, h2: H2, h3: H3 } = M, nf = M.nf, t = M.t, n = rec.n;
    const S = new Float64Array(H1);
    for (let j = 0; j < H1; j++) S[j] = t.b1[j];
    const addCol = (Wm, col) => { const o = col * H1; for (let j = 0; j < H1; j++) S[j] += Wm[o + j]; };
    for (let h = 0; h < NT; h++) { addCol(t.ws, C_TRES + h * 6 + rec.tRes[h]); addCol(t.ws, C_TNUM + h * 13 + rec.tNum[h]); }
    addCol(t.ws, C_ROB + rec.robber);
    for (let v = 0; v < NV; v++) if (rec.port[v]) addCol(t.ws, C_PORT + v * 6 + rec.port[v] - 1);
    for (let i = 0; i < NG; i++) { const x = rec.G[i]; if (x) { const o = i * H1; for (let j = 0; j < H1; j++) S[j] += x * t.wg[o + j]; } }
    const hs = [];
    for (let k = 0; k < n; k++) {
      const a = Float64Array.from(S);
      const add = col => { const o = col * H1; for (let j = 0; j < H1; j++) a[j] += t.wo[o + j]; };
      for (let v = 0; v < NV; v++) if (rec.vRel[v] !== 255) add(O_V + v * 4 + (rec.vRel[v] === k ? 0 : 2) + rec.vLvl[v] - 1);
      for (let e = 0; e < NE; e++) if (rec.eRel[e] !== 255) add(O_E + e * 2 + (rec.eRel[e] === k ? 0 : 1));
      for (let i = 0; i < nf; i++) { const x = rec.F[k * NF + i]; if (x) { const o = i * H1; for (let j = 0; j < H1; j++) a[j] += x * t.wf[o + j]; } }
      for (let j = 0; j < H1; j++) if (a[j] < 0) a[j] = 0;
      const h = new Float64Array(H2);
      for (let i = 0; i < H2; i++) { let s = t.b2[i]; const o = i * H1; for (let j = 0; j < H1; j++) s += t.w2[o + j] * a[j]; h[i] = s > 0 ? s : 0; }
      hs.push(h);
    }
    const sc = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const c = new Float64Array(H2);
      for (let q = 0; q < n; q++) if (q !== k) for (let i = 0; i < H2; i++) c[i] += hs[q][i] / (n - 1);
      let s = t.b4[0];
      for (let i = 0; i < H3; i++) {
        let z = t.b3[i]; const o = i * 2 * H2;
        for (let j = 0; j < H2; j++) z += t.w3[o + j] * hs[k][j] + t.w3[o + H2 + j] * c[j];
        if (z > 0) s += t.w4[i] * z;
      }
      sc[k] = s;
    }
    let mx = -Infinity; for (let k = 0; k < n; k++) mx = Math.max(mx, sc[k]);
    let tot = 0; const out = new Float64Array(n); for (let k = 0; k < n; k++) { out[k] = Math.exp(sc[k] - mx); tot += out[k]; }
    for (let k = 0; k < n; k++) out[k] /= tot;
    return out;
  }

  const api = { NT, NV, NE, NSHARED, NOWN, RAW, DER, GLOB, NR, NF, NG, C_TRES, C_TNUM, C_ROB, C_PORT, O_V, O_E, make, forward, loadW };
  if (node) {
    const E = require('../js/engine.js'), AI = require('./hard-2026-12.js'), W = require('../js/weights.js');
    Object.assign(api, make(E, AI, W));
    module.exports = api;
  } else {
    // the page and the worker: engine, ai and weights are loaded first
    Object.assign(api, make(root.CatanEngine, root.CatanAI, root.TrackerWeights));
    root.CatanExpertNet = api;
  }
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
