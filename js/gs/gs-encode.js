// What the Good Settler network sees, built from OUR engine's seat view (CatanGame.seatView), and the moves it may pick.
// Written after Good Settler (Copyright 2026 Good Start Labs, Apache-2.0: docs/observation.md, src/goodsettler/features.py) and
// fastCatan (Copyright 2026 s1nbo, MIT: csrc/core/obs.inl, the offer rules in rules.inl); CHANGED: rewritten in JavaScript for
// another engine, harbours taken from the game, deck numbers limited to what the seat can know.
//   sit = where in a decision we are, on top of the state: { draft: { give, want, n }, offer: { from, give, get, resp }, answering,
//         discard: { res, owed }, steal: { h } }; card lists in the network's order (brick wood sheep wheat ore)
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const B = node ? require('./gs-board.js') : root.CatanGsBoard;
  const RT = [1, 0, 2, 3, 4];                                   // our wood brick sheep wheat ore <-> brick wood sheep wheat ore
  const DT = { K: 0, V: 1, R: 2, P: 3, M: 4 }, DECK = [14, 5, 2, 2, 2];
  const PT = { brick: 0, wood: 1, sheep: 2, wheat: 3, ore: 4, any: 5 };
  const A = { settle: 0, city: 54, road: 108, roll: 180, end: 181, discard: 182, robber: 187, steal: 206, bank: 210, buy: 235, knight: 236, roads: 237, yop: 238, mono: 263, give: 268, want: 273, open: 278, yes: 279, no: 280, deal: 281, cancel: 285, count: 286 };
  const OBS = 1084, SIZE = 1147, COMPOSE_CAP = 50, FLAG = { discard: 1, robber: 2, roads: 6, trade: 7 };
  const sum = a => a.reduce((x, y) => x + y, 0), count = x => (Array.isArray(x) ? x.length : x);
  const types = l => { const c = [0, 0, 0, 0, 0]; for (const k of l) c[DT[k]]++; return c; };
  const portNodes = st => st.ports.map(p => E.G.E[p.e].v.map(v => B.vT[v])); // the corners at each harbour, its numbering
  const theirs = cards => RT.map(r => cards[r]);

  function observe(vw, me, sit) {
    const x = new Float32Array(SIZE), n = 4, P = vw.players, mine = P[me], s = sit || {}, setup = vw.phase === 'setup';
    const res = s.discard ? s.discard.res : theirs(mine.res), rel = p => (p - me + n) % n;
    const owed = p => (vw.phase !== 'discard' ? 0 : p === me && s.discard ? s.discard.owed : vw.discard[p] || 0);
    const current = setup ? vw.order[vw.step] : s.answering ? me : vw.turn;
    // its road lengths start counting with the first road or town after the opening
    const start = 2 * (vw.seated || n), moved = vw.eOwner.filter(o => o >= 0).length > start || vw.vOwner.filter(o => o >= 0).length > start; // seated: three players and an empty seat (tools/own/teacher.js)
    for (let r = 0; r < n; r++) {
      const p = (me + r) % n, at = r * 16, ports = E.portsOf(vw, p);
      x[at] = (r ? E.publicVP(vw, p) : E.vp(vw, p)) / 10; x[at + 1] = (r ? E.sum(P[p].res) : sum(res)) / 25; x[at + 2] = count(P[p].dev) / 10; x[at + 3] = P[p].knights / 10;
      x[at + 4] = (moved ? vw.roadLen[p] : 0) / 15; x[at + 5] = E.settlesLeft(vw, p) / 5; x[at + 6] = E.citiesLeft(vw, p) / 4; x[at + 7] = E.roadsLeft(vw, p) / 15;
      for (const t of ports) x[at + 8 + PT[t]] = 1;
      x[at + 14] = owed(p) / 10; x[at + 15] = current === p ? 1 : 0;
    }
    const young = types(mine.fresh.filter(k => k !== 'V')), held = types(mine.dev);
    for (let i = 0; i < 5; i++) { x[64 + i] = res[i] / 19; x[69 + i] = (held[i] - young[i]) / 10; x[74 + i] = young[i] / 10; }
    x[79] = vw.devUsed && !setup ? 1 : 0;
    B.v.forEach((v, i) => { const o = vw.vOwner[v]; if (o >= 0) x[80 + i * 8 + rel(o) * 2 + (vw.vLevel[v] === 2 ? 1 : 0)] = 1; });
    B.e.forEach((e, i) => { const o = vw.eOwner[e]; if (o >= 0) x[512 + i * 4 + rel(o)] = 1; });
    B.h.forEach((h, i) => { const r = vw.hexRes[h]; x[800 + i * 6 + (r < 0 ? 5 : RT[r])] = 1; x[914 + i] = (vw.hexNum[h] || 0) / 12; });
    vw.ports.forEach((p, i) => { x[933 + i * 6 + PT[p.type]] = 1; });
    x[987 + B.hT[s.steal ? s.steal.h : vw.robber]] = 1;
    x[1006 + (setup ? (vw.step < n ? 0 : 1) : 2)] = 1;
    x[1010 + (s.steal ? 3 : s.offer ? 7 : FLAG[vw.phase] || 0)] = 1;
    x[1018 + (vw.dice ? sum(vw.dice) : 0)] = 1; x[1031] = vw.turns / 400;
    for (let i = 0; i < 5; i++) x[1032 + i] = (vw.bank[RT[i]] + (s.discard ? s.discard.back[i] : 0)) / 19;
    // the deck as this seat knows it: cards never shown and not its own, scaled to the size of the deck
    const out = [0, 0, 0, 0, 0]; if (vw.stats) for (const q of vw.stats) for (const k in q.play) out[DT[k]] += q.play[k];
    const unseen = DECK.map((c, i) => c - out[i] - held[i]), total = sum(unseen), deck = count(vw.deck);
    for (let i = 0; i < 5; i++) x[1037 + i] = total ? unseen[i] * (deck / total) / 25 : 0;
    x[1042 + (vw.longest.p < 0 ? 4 : rel(vw.longest.p))] = 1; x[1047 + (vw.army.p < 0 ? 4 : rel(vw.army.p))] = 1;
    x[1052 + rel(vw.order[0])] = 1; x[1056] = vw.phase === 'roads' ? vw.freeRoads / 2 : 0;
    const of = s.offer; x[1057 + (of ? rel(of.from) : 4)] = 1;
    const give = of ? theirs(of.give) : s.draft ? s.draft.give : null, want = of ? theirs(of.get) : s.draft ? s.draft.want : null;
    if (give) for (let i = 0; i < 5; i++) { x[1062 + i] = give[i] / 19; x[1067 + i] = want[i] / 19; }
    for (let r = 1; r < n; r++) { const p = (me + r) % n; x[1072 + (r - 1) * 4 + (!of ? 0 : p === of.from ? 3 : of.resp[p] === true ? 1 : of.resp[p] === false ? 2 : 0)] = 1; }
    return x;
  }

  // ------------------------------------------------------------ the 63 worked-out numbers, x[1084..1146], from x[0..1083] alone
  const PHI = [0, 0.2, 0.4, 0.917, 1.591, 2.243, 2.783, 3.197, 3.513], CAP = [15, 20, 20, 20, 15], SIX = [0, 1, 2, 3].map(k => 1 - Math.pow(5 / 6, k));
  const lack = h => [(Math.max(0, 2 - h[3]) + Math.max(0, 3 - h[4])) / 5, (Math.max(0, 1 - h[3]) + Math.max(0, 1 - h[2]) + Math.max(0, 1 - h[0]) + Math.max(0, 1 - h[1])) / 4];
  function features(x, ports) {
    const o = OBS, get = (at, k) => [0, 1, 2, 3, 4].map(i => Math.round(x[at + i] * k)), hand = get(64, 19), give = get(1062, 19), want = get(1067, 19);
    const pending = x[1057] + x[1058] + x[1059] + x[1060] > 0.5, sign = x[1057] > 0.5 ? -1 : 1;
    const [dc, ds] = lack(hand), syn = (2 - dc - ds) / 2; x[o] = syn; x[o + 1] = dc; x[o + 2] = ds;
    if (pending) {
      const [pc, ps] = lack(hand.map((c, i) => Math.max(0, c + sign * give[i] - sign * want[i]))), psyn = (2 - pc - ps) / 2;
      x[o + 3] = 1; x[o + 4] = psyn; x[o + 5] = pc; x[o + 6] = ps; x[o + 7] = psyn - syn; x[o + 8] = hand.every((c, i) => c >= Math.max(0, sign * want[i])) ? 1 : 0;
    }
    x[o + 9] = PHI[Math.min(8, Math.max(0, Math.round(x[2] * 10 + x[3] * 10)))] / 3;
    const size = Math.round(x[1] * 25); x[o + 10] = Math.max(0, size - 7) / 10;
    for (let i = 0; i < 5; i++) { x[o + 11 + i] = give[i] / 3; x[o + 16 + i] = want[i] / 3; }
    // dots per tile and corner
    const dots = [], kind = []; for (let h = 0; h < 19; h++) { const n = Math.round(x[914 + h] * 12); dots.push(n === 7 ? 0 : Math.min(5, Math.max(0, 6 - Math.abs(7 - n)))); let r = -1; for (let i = 0; i < 5; i++) if (x[800 + h * 6 + i] > 0.5) r = i; kind.push(r); }
    const spot = Array.from({ length: 54 }, () => [0, 0, 0, 0, 0]), all = [0, 0, 0, 0, 0];
    B.HEX_NODES.forEach((l, h) => { if (kind[h] < 0) return; all[kind[h]] += dots[h]; for (const i of l) spot[i][kind[h]] += dots[h]; });
    const own = [], taken = []; for (let i = 0; i < 54; i++) { let t = 0; for (let c = 0; c < 8; c++) t += x[80 + i * 8 + c]; taken.push(t > 0.5); own.push(x[80 + i * 8] + 2 * x[81 + i * 8]); }
    const free = taken.map((t, i) => !t && !B.NODE_ADJ[i].some(j => taken[j])), setup = x[1006] + x[1007] > 0.5;
    const reach = free.map((f, i) => f && (setup || B.NODE_EDGES[i].some(e => x[512 + e * 4] > 0.5)));
    const best = ok => [0, 1, 2, 3, 4].map(r => { let m = 0; for (let i = 0; i < 54; i++) if (ok[i] && spot[i][r] > m) m = spot[i][r]; return m; }), open = best(free), ceil = best(reach);
    const type = ports.map((_, p) => { for (let i = 0; i < 6; i++) if (x[933 + p * 6 + i] > 0.5) return i; return -1; }), near = [0, 0, 0, 0, 0, 0], have = [0, 0, 0, 0, 0, 0];
    ports.forEach((l, p) => { for (const i of l) if (type[p] >= 0) { if (reach[i]) near[type[p]] = 1; if (own[i] > 0.5) have[type[p]] = 1; } });
    for (let r = 0; r < 5; r++) {
      let now = 0; for (let i = 0; i < 54; i++) now += spot[i][r] * own[i];
      x[o + 21 + r] = all[r] / CAP[r]; x[o + 26 + r] = open[r] / 15; x[o + 31 + r] = now / (6 * CAP[r]); x[o + 36 + r] = ceil[r] / 15; x[o + 41 + r] = near[r] || x[8 + r] > 0.5 ? ceil[r] / 15 : 0;
      x[o + 52 + r] = have[r]; x[o + 57 + r] = have[r] ? 1 : have[5] ? 0.5 : 0;
    }
    x[o + 51] = have[5]; x[o + 62] = have[5] && near[5] && !near.slice(0, 5).some(y => y) ? 1 : 0;
    // risk on a 7
    x[o + 46] = Math.min(1, Math.max(0, (size - 4) / 6));
    let rolled = 0; for (let i = 1; i < 13; i++) rolled += x[1018 + i];
    let risk = 0; for (let r = 0; r < 4; r++) if (x[15 + r * 16] > 0.5) risk += rolled > 0.5 ? SIX[3 - r] : SIX[(4 - r) % 4];
    x[o + 47] = risk * (size > 7 ? 1 : size === 7 ? 0.5 : 0); x[o + 48] = size > 7 ? Math.floor(size / 2) / 10 : 0;
    let top = 0, tot = 0; B.HEX_NODES.forEach((l, h) => { let u = 0; for (const i of l) u += own[i]; const v = dots[h] * u; tot += v; if (v > top) top = v; }); x[o + 49] = top / Math.max(1, tot);
    let fat = 0; for (let r = 1; r < 4; r++) if (Math.round(x[1 + r * 16] * 25) > 7) fat++; x[o + 50] = fat / 3;
    return x;
  }

  // ------------------------------------------------------------ moves it may pick, as an ascending list of its move numbers
  const total = a => sum(a), differ = (a, b) => a.some((c, i) => c !== b[i]);
  // fewest cards still to add before this draft can be offered (99 = never), as in its own engine
  function addsLeft(give, want, res, most) {
    const g = total(give), w = total(want), more = give.some((c, i) => c < res[i]);
    if (!most || w > most || give.some((c, i) => c > res[i])) return 99;
    if (g && w) return differ(give, want) ? 0 : more || w < most ? 1 : 99;
    if (g) return w < most ? 1 : 99;
    if (!w) return more ? 2 : 99;
    if (!more) return 99;
    for (let k = 0; k < 5; k++) if (res[k] && want.some((c, i) => c !== (i === k ? 1 : 0))) return 1;
    return res.some(c => c >= 2) || w < most ? 2 : 99;
  }
  function draftMoves(res, draft, most) {
    const out = [], { give, want, n } = draft, left = COMPOSE_CAP - n - 2, plus = (a, i) => a.map((c, j) => c + (i === j ? 1 : 0));
    if (n + 1 < COMPOSE_CAP && most > 0) for (let r = 0; r < 5; r++) {
      if (res[r] > give[r] && !want[r] && addsLeft(plus(give, r), want, res, most) <= left) out.push(A.give + r);
      if (want[r] < 19 && total(want) < most && !give[r] && addsLeft(give, plus(want, r), res, most) <= left) out.push(A.want + r); // our table refuses the same kind on both sides
    }
    if (n < COMPOSE_CAP && total(give) && total(want) && differ(give, want) && most >= total(want) && give.every((c, i) => c <= res[i])) out.push(A.open);
    if (total(give) || total(want)) out.push(A.cancel);
    return out;
  }
  function moves(vw, me, sit) {
    const s = sit || {}, out = [], P = vw.players[me], G = E.G, res = s.discard ? s.discard.res : theirs(P.res);
    if (s.answering) { if (E.canPay(P.res, s.offer.get)) out.push(A.yes); out.push(A.no); return out; }
    if (s.steal) return E.victims(vw, me, s.steal.h).map(q => A.steal + (q - me + 4) % 4 - 1).sort((a, b) => a - b);
    const roads = l => l.forEach(e => out.push(A.road + B.eT[e])), cards = () => {
      if (vw.devUsed) return;
      const has = k => E.playable(vw, me, k) > 0, bank = theirs(vw.bank);
      if (has('K')) out.push(A.knight);
      if (has('R') && E.roadsLeft(vw, me) > 0 && E.legalRoads(vw, me).length) out.push(A.roads);
      if (has('P')) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (a === b ? bank[a] >= 2 : bank[a] && bank[b]) out.push(A.yop + a * 5 + b);
      if (has('M')) for (let r = 0; r < 5; r++) out.push(A.mono + r);
    };
    switch (vw.phase) {
      case 'setup': if (vw.sub === 'settle') E.setupSpots(vw).forEach(v => out.push(A.settle + B.vT[v])); else roads(G.V[vw.lastV].edges.filter(e => vw.eOwner[e] < 0)); break;
      case 'discard': res.forEach((c, r) => { if (c) out.push(A.discard + r); }); break;
      case 'robber': E.robberHexes(vw, me).forEach(h => out.push(A.robber + B.hT[h])); break;
      case 'roads': roads(E.legalRoads(vw, me)); break;
      case 'trade': vw.offer.resp.forEach((r, q) => { if (r === true) out.push(A.deal + q); }); out.push(A.cancel); break;
      case 'roll': out.push(A.roll); cards(); break;
      case 'main': {
        out.push(A.end); cards();
        if (count(vw.deck) && E.canPay(P.res, E.COST.dev)) out.push(A.buy);
        if (E.settlesLeft(vw, me) > 0 && E.canPay(P.res, E.COST.settle)) E.legalSettles(vw, me).forEach(v => out.push(A.settle + B.vT[v]));
        if (E.citiesLeft(vw, me) > 0 && E.canPay(P.res, E.COST.city)) vw.vOwner.forEach((o, v) => { if (o === me && vw.vLevel[v] === 1) out.push(A.city + B.vT[v]); });
        if (E.roadsLeft(vw, me) > 0 && E.canPay(P.res, E.COST.road)) roads(E.legalRoads(vw, me));
        for (let g = 0; g < 5; g++) if (P.res[g] >= E.rate(vw, me, g)) for (let w = 0; w < 5; w++) if (w !== g && vw.bank[w] > 0) out.push(A.bank + RT[g] * 5 + RT[w]);
        const most = Math.max(...[0, 1, 2, 3].filter(q => q !== me).map(q => E.sum(vw.players[q].res)));
        for (const a of draftMoves(res, s.draft, most)) if (a === A.cancel || vw.offers < 3) out.push(a);
      }
    }
    return out.sort((a, b) => a - b);
  }
  const input = (vw, me, sit, ports) => features(observe(vw, me, sit), ports || portNodes(vw));
  const api = { A, RT, OBS, SIZE, input, observe, features, moves, portNodes, theirs };
  if (node) module.exports = api; else root.CatanGsEncode = api;
})(typeof window !== 'undefined' ? window : globalThis);
