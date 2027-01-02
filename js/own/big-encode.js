// What our own network sees and may pick at a table of 5 or 6 (docs/big-seats-plan.md): own-encode.js, widened. Same face as that file.
// A table of 3 or 4 gives byte for byte the input and the moves of own-encode.js (tests/own-big.test.js), so weights widened by
// tools/own/big-widen.py answer there exactly as before. What is new:
//   - seats 5 and 6 as owners of towns and roads (own-encode.js counts owners modulo 4: seat 5 would look like me),
//   - the building phase between turns as a phase of its own, with its moves (road, town, city, card, pass),
//   - the big game's 24 cards of a kind in the bank and 34 development cards.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine, N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const S = N.SCHEMA, KINDS = ['K', 'V', 'R', 'P', 'M'], DECK = KINDS.map(k => E.DEV[k] + E.DEV_BIG[k]);
  // new values come after the old ones of their field, so an old value keeps its number
  const PHASES = S.phases.concat('build'), MORE = { phase: PHASES.length, deck: 35 }; for (let r = 0; r < 5; r++) { MORE['bank' + r] = 25; MORE['unseen' + r] = 21; }
  const TABLE = S.table.map(([name, r, k]) => [name, MORE[name] || r, k]), AT = Object.fromEntries(TABLE.map((f, i) => [f[0], i]));
  // A road's owner is 0 to 6 (* 7 + harbour). A corner stays one byte: on somebody else's town or city the nearest other seat is always
  // 0 roads away, so the codes that say 1 there were never used. They now hold the seats 4 and 5 after me:
  // (3 + k) * 25 + my roads to it * 5 + 1, k = 0 town, 1 city of seat 4, 2 town, 3 city of seat 5
  const SCHEMA = { v: 2, table: TABLE, seat: S.seat, tile: S.tile, corner: S.corner, road: 7 * 7, misc: S.misc, phases: PHASES };

  function encode(vw, me, sit, m) {
    const x = N.encode(vw, me, sit, m), n = vw.n, s = sit || {}; if (!vw.rules || !vw.rules.big) return x;
    const g = E.geo(vw), rel = p => (p - me + n) % n, set = (name, v) => { const i = AT[name]; x[i] = Math.max(0, Math.min(TABLE[i][1] - 1, v)); }, O = vw.vOwner, W = vw.eOwner;
    const unseen = DECK.slice(); for (const k of vw.players[me].dev) unseen[KINDS.indexOf(k)]--; if (vw.stats) for (const q of vw.stats) KINDS.forEach((k, i) => { unseen[i] -= q.play[k] || 0; });
    unseen.forEach((c, i) => set('unseen' + i, c)); set('deck', Array.isArray(vw.deck) ? vw.deck.length : vw.deck); vw.bank.forEach((c, r) => set('bank' + r, c + (s.discard ? s.discard.back[r] : 0)));
    if (vw.phase === 'build') set('phase', PHASES.length - 1);
    const atV = TABLE.length + n * S.seat.length + 1 + g.HEXES.length, atE = atV + O.length;
    for (let v = 0; v < O.length; v++) if (O[v] >= 0 && rel(O[v]) > 3) x[atV + v] = (3 + (rel(O[v]) - 4) * 2 + (vw.vLevel[v] === 2 ? 1 : 0)) * 25 + Math.floor(x[atV + v] % 25 / 5) * 5 + 1;
    for (let e = 0; e < W.length; e++) if (W[e] >= 0 && rel(W[e]) > 3) x[atE + e] = (1 + rel(W[e])) * 7 + x[atE + e] % 7;
    return x;
  }

  function moves(vw, me, sit) {
    if (vw.phase !== 'build') return N.moves(vw, me, sit);
    const A = N.idsOf(vw), P = vw.players[me], out = [A.end], can = k => E.canPay(P.res, E.COST[k]);
    if (can('dev') && (Array.isArray(vw.deck) ? vw.deck.length : vw.deck)) out.push(A.buy);
    if (can('settle') && E.settlesLeft(vw, me) > 0) for (const v of E.legalSettles(vw, me)) out.push(A.settle + v);
    if (can('city') && E.citiesLeft(vw, me) > 0) vw.vOwner.forEach((o, v) => { if (o === me && vw.vLevel[v] === 1) out.push(A.city + v); });
    if (can('road') && E.roadsLeft(vw, me) > 0) for (const e of E.legalRoads(vw, me)) out.push(A.road + e);
    return out.sort((a, b) => a - b);
  }
  const api = Object.assign({}, N, { SCHEMA, encode, moves });
  if (node) module.exports = api; else root.CatanBigEncode = api;
})(typeof window !== 'undefined' ? window : globalThis);
