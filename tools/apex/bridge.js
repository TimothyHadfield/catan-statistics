// Agents of Longroad (github.com/Spix737/longroad: apex, race, greedy) as players at a table of our engine: choose(st, seat, rng, ctx)
// and observe(st, seat, ctx), like js/expert.js. Its format is described in its docs/protocol.md; nothing of Longroad is in here.
// Every question is made from CatanGame.seatView, the public table and the seat's own cards, and from notes kept from that same view.
//   ctx.memory  the seat's notes        ctx.game  a name for the game        ctx.trades  false = no offers between players
//   ctx.count   counters by name        ctx.rec   gets { ask, q, a } and { m, c } (moves in Longroad's words), for twin.py
'use strict';
const E = require('../../js/engine.js'), AD = require('../../js/adapter.js');
const SQ = Math.sqrt(3) / 2, OFFERS = 3, KINDS = ['K', 'V', 'R', 'P', 'M'], DECK = [14, 5, 2, 2, 2], NAMES = E.RES, zero = () => [0, 0, 0, 0, 0];
const ODDS = [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map(x => x / 36), sum = a => a.reduce((x, y) => x + y, 0), bump = (o, k, n) => { if (o) o[k] = (o[k] || 0) + (n === undefined ? 1 : n); };

// ------------------------------------------------------------ places
// Longroad's hexes lie in rings: the middle, six around it, twelve outside, each ring as in examples/geometry.json. That file's
// centres and corners, rounded; the test holds them against the file's own numbers.
const HEX = [[0, 0], [2, 0], [1, 1], [-1, 1], [-2, 0], [-1, -1], [1, -1], [4, 0], [3, 1], [2, 2], [0, 2], [-2, 2], [-3, 1], [-4, 0], [-3, -1], [-2, -2], [0, -2], [2, -2], [3, -1]]; // half hexes to the right, rows down
const HEXV = [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 2, 1], [2, 9, 10, 11, 12, 3], [4, 3, 12, 13, 14, 15], [16, 5, 4, 15, 17, 18], [19, 20, 0, 5, 16, 21], [22, 23, 6, 1, 0, 20], [24, 25, 26, 27, 8, 7], [8, 27, 28, 29, 10, 9], [10, 29, 30, 31, 32, 11],
  [12, 11, 32, 33, 34, 13], [14, 13, 34, 35, 36, 37], [17, 15, 14, 37, 38, 39], [40, 18, 17, 39, 41, 42], [43, 21, 16, 18, 40, 44], [45, 46, 19, 21, 43, 47], [48, 49, 22, 20, 19, 46], [50, 51, 52, 23, 22, 49], [52, 53, 24, 7, 6, 23]]; // clockwise from the top
const EDGES = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 1], [7, 8], [8, 9], [9, 2], [1, 6], [6, 7], [9, 10], [10, 11], [11, 12], [12, 3], [12, 13], [13, 14], [14, 15], [15, 4], [15, 17], [17, 18], [18, 16], [16, 5], [20, 0], [16, 21], [21, 19], [19, 20], [23, 6], [20, 22], [22, 23], [25, 26], [26, 27], [27, 8], [7, 24], [24, 25], [27, 28],
  [28, 29], [29, 10], [29, 30], [30, 31], [31, 32], [32, 11], [32, 33], [33, 34], [34, 13], [34, 35], [35, 36], [36, 37], [37, 14], [37, 38], [38, 39], [39, 17], [39, 41], [41, 42], [42, 40], [40, 18], [40, 44], [44, 43], [43, 21], [46, 19], [43, 47], [47, 45], [45, 46], [49, 22], [46, 48], [48, 49], [51, 52], [52, 23], [49, 50], [50, 51], [53, 24], [52, 53]];
// its nine harbours, always at these corners (seen in its own questions); it refuses a question with a harbour anywhere else
const HARBOURS = [[25, 26], [28, 29], [32, 33], [35, 36], [38, 39], [40, 44], [47, 45], [48, 49], [52, 53]];
const near = (l, x, y) => { const i = l.findIndex(q => Math.hypot(q.x - x, q.y - y) < 1e-3); if (i < 0) throw new Error('board map: a spot has no partner'); return i; };
const back = a => { const o = []; a.forEach((x, i) => { o[x] = i; }); return o; };
const MAP = (() => {
  const h = HEX.map(([x, y]) => near(E.G.HEXES, SQ * x, 1.5 * y)), v = new Array(54).fill(-1), V = [[0, -1], [SQ, -0.5], [SQ, 0.5], [0, 1], [-SQ, 0.5], [-SQ, -0.5]];
  HEXV.forEach((l, i) => l.forEach((k, c) => { const o = near(E.G.V, E.G.HEXES[h[i]].x + V[c][0], E.G.HEXES[h[i]].y + V[c][1]); if (v[k] >= 0 && v[k] !== o) throw new Error('board map: corner ' + k + ' in two places'); v[k] = o; }));
  const edge = ([a, b]) => { const e = E.G.E.findIndex(x => x.v.includes(v[a]) && x.v.includes(v[b])); if (e < 0) throw new Error('board map: no road ' + a + '-' + b); return e; }, e = EDGES.map(edge), ports = HARBOURS.map(edge);
  for (const [l, n] of [[h, 19], [v, 54], [e, 72], [ports, 9]]) if (new Set(l).size !== n || l.includes(-1)) throw new Error('board map: not one to one');
  return { h, v, e, ports, hT: back(h), vT: back(v), eT: back(e) }; // h, v, e, ports: theirs -> ours; hT, vT, eT: ours -> theirs
})();

// ------------------------------------------------------------ notes: what everyone could count of the hands, from the seat's own view
const fresh = n => ({ seen: 0, est: Array.from({ length: n }, zero), bank: null, last: null });
const cards = P => (Array.isArray(P.res) ? sum(P.res) : P.res);
function follow(vw, me, m, count) {
  const est = m.est, take = (p, r, c) => { est[p][r] = Math.max(0, est[p][r] - c); }, pay = (p, cost) => cost.forEach((c, r) => { if (c) take(p, r, c); }); let news = false;
  for (const e of vw.log) {
    if (!(e.n > m.seen)) continue; m.seen = e.n; news = true;
    switch (e.k) {
      case 'settle': if (e.setup) { if (e.gain) e.gain.forEach((c, r) => { est[e.p][r] += c; }); } else pay(e.p, E.COST.settle); break;
      case 'road': if (!e.setup && !e.free) pay(e.p, E.COST.road); break;
      case 'city': pay(e.p, E.COST.city); break;
      case 'buy': pay(e.p, E.COST.dev); break;
      case 'roll': m.last = e.d[0] + e.d[1]; if (e.gain) e.gain.forEach((g, p) => g.forEach((c, r) => { est[p][r] += c; })); break;
      case 'bank': take(e.p, e.give, e.c); est[e.p][e.get]++; break;
      case 'play': if (e.card === 'P') for (const r of e.got) est[e.p][r]++; else if (e.card === 'M') { est.forEach((a, p) => { if (p !== e.p) a[e.r] = 0; }); est[e.p][e.r] += e.c; } break;
      case 'deal': for (let r = 0; r < 5; r++) { const d = e.get[r] - e.give[r]; for (const [p, x] of [[e.p, d], [e.with, -d]]) est[p][r] = Math.max(0, est[p][r] + x); } break;
      case 'discard': { // the cards go to the bank, face up: the bank's change says which
        const d = vw.bank.map((c, r) => c - m.bank[r]); if (sum(d) !== e.c || d.some(c => c < 0)) { bump(count, 'discardUnclear'); break; } pay(e.p, d); break;
      }
      case 'robber': if (e.from >= 0) {
        if (e.p === me || e.from === me) { take(e.from, e.r, 1); est[e.p][e.r]++; } else { const a = est[e.from], s = sum(a); for (let r = 0; r < 5; r++) { const c = s > 0 ? a[r] / s : 0; a[r] -= c; est[e.p][r] += c; } }
      } break;
    }
  }
  m.bank = vw.bank.slice(); if (news) fit(vw, me, m);
}
// the notes made to fit what is certain: this seat's own hand, everyone's number of cards, and per kind what the bank doesn't have
function fit(vw, me, m) {
  const n = vw.n, est = m.est, row = vw.players.map(cards), own = vw.players[me].res, col = own.map((c, r) => 19 - vw.bank[r] - c), others = []; for (let p = 0; p < n; p++) if (p !== me) others.push(p);
  est[me] = own.slice(); for (const p of others) if (!row[p]) est[p] = zero();
  const off = () => { let d = 0; for (const p of others) d = Math.max(d, Math.abs(sum(est[p]) - row[p])); for (let r = 0; r < 5; r++) d = Math.max(d, Math.abs(others.reduce((a, p) => a + est[p][r], 0) - col[r])); return d; };
  for (const dust of [0, 1e-3]) {
    if (dust) for (const p of others) if (row[p]) for (let r = 0; r < 5; r++) if (col[r] > 0) est[p][r] += dust; // what the notes thought impossible has happened
    for (let t = 0; t < 200 && off() > 1e-6; t++) {
      for (let r = 0; r < 5; r++) { const s = others.reduce((a, p) => a + est[p][r], 0), k = s > 0 ? col[r] / s : 0; for (const p of others) est[p][r] *= k; }
      for (const p of others) { const s = sum(est[p]), k = s > 0 ? row[p] / s : 0; for (let r = 0; r < 5; r++) est[p][r] *= k; }
    }
    if (off() < 1e-3) return;
  }
}

// ------------------------------------------------------------ the question
const PHASE = { roll: 'before the roll', main: 'main', discard: 'discard', robber: 'robber', roads: 'road building' };
const phaseOf = vw => (vw.phase === 'setup' ? (vw.sub === 'settle' ? 'setup settlement' : 'setup road') : vw.phase === 'trade' ? (vw.offer.stage === 'ask' ? 'trade answers' : 'trade choice') : PHASE[vw.phase]);
const byKind = l => { const c = zero(); for (const k of l) c[KINDS.indexOf(k)]++; return c; }, seat = p => (p < 0 ? null : p), dev = P => (Array.isArray(P.dev) ? P.dev.length : P.dev);

function words(vw, a) { // a move of ours in their words
  switch (a.t) {
    case 'settle': return 'settlement ' + MAP.vT[a.v]; case 'city': return 'city ' + MAP.vT[a.v]; case 'road': return 'road ' + MAP.eT[a.e];
    case 'robber': return 'robber ' + MAP.hT[a.h] + (a.from >= 0 ? ' ' + a.from : ''); case 'bank': return `bank ${NAMES[a.give]} ${NAMES[a.get]}`;
    case 'answer': return a.yes ? 'accept' : 'reject'; case 'deal': return 'trade ' + a.with; case 'offer': return `offer ${pile(a.give)} for ${pile(a.get)}`;
    case 'play': return a.card === 'K' ? 'knight' : a.card === 'R' ? 'roadbuilding' : a.card === 'M' ? 'monopoly ' + NAMES[a.r1] : `plenty ${NAMES[Math.min(a.r1, a.r2)]} ${NAMES[Math.max(a.r1, a.r2)]}`;
    default: return a.t; // roll, end, buy, cancel
  }
}
const pile = c => c.map((n, r) => (n ? n + NAMES[r] : '')).filter(x => x).join('+');
function legal(vw, me) { // { their words: our move }
  const o = {}, back = vw.discard && vw.phase === 'discard';
  if (back) { vw.players[me].res.forEach((c, r) => { if (c) o['discard ' + NAMES[r]] = { t: 'discard', r }; }); return o; }
  for (const a of E.legal({ ...vw, deck: { length: vw.deck } }, me)) {
    if (a.t === 'stop') continue; // their free roads can't be given up while there is a place
    if (a.t === 'play' && a.card === 'R' && !(E.roadsLeft(vw, me) > 0 && E.legalRoads(vw, me).length)) continue; // the card would be wasted
    o[words(vw, a)] = a;
  }
  return o;
}
function question(vw, me, m, opt) {
  const trades = !(opt && opt.trades === false), out = zero(); if (vw.stats) for (const q of vw.stats) KINDS.forEach((k, i) => { out[i] += q.play[k] || 0; });
  const mine = vw.players[me], held = byKind(mine.dev), young = byKind(mine.fresh), setup = vw.phase === 'setup', used = !setup && !!vw.devUsed, own = v => MAP.vT[v];
  const players = vw.players.map((P, p) => {
    const list = l => vw.vOwner.flatMap((o, v) => (o === p && vw.vLevel[v] === l ? [own(v)] : [])).sort((a, b) => a - b), my = p === me, play = vw.stats ? vw.stats[p].play : { K: P.knights };
    return { points: my ? E.vp(vw, p) : E.publicVP(vw, p), cards: cards(P), hand: my ? P.res.slice() : null, expected: m.est[p].slice(), development: dev(P), development_hand: my ? held : null, bought: my ? young : null,
      playable: my ? held.map((c, i) => (i === 1 || used || !['roll', 'main'].includes(vw.phase) || vw.turn !== me ? 0 : c - young[i])) : null, played: KINDS.map(k => play[k] || 0),
      settlements: list(1), cities: list(2), roads: vw.eOwner.flatMap((o, e) => (o === p ? [MAP.eT[e]] : [])).sort((a, b) => a - b), road_length: E.longestRoad(vw, p), rates: [0, 1, 2, 3, 4].map(r => E.rate(vw, p, r)), to_discard: (vw.discard && vw.discard[p]) || 0 };
  });
  const of = vw.phase === 'trade' ? vw.offer : null, port = {}; for (const p of vw.ports) port[p.e] = p.type;
  return { version: 1, game: (opt && opt.game) || 'game/' + me,
    setup: { board: 'standard', players: vw.n, rules: { vp_to_win: vw.rules.vp, discard_limit: 7, friendly_vp: 0, balanced_dice: false, max_turns: vw.rules.maxTurns, max_proposals: trades ? OFFERS : 0 } },
    board: { resources: MAP.h.map(h => (vw.hexRes[h] < 0 ? 'desert' : NAMES[vw.hexRes[h]])), numbers: MAP.h.map(h => vw.hexNum[h] || 0), harbours: MAP.ports.map((e, i) => ({ vertices: HARBOURS[i], trades: port[e] })) },
    position: { me, phase: phaseOf(vw), to_move: me, turn_player: setup ? vw.order[vw.step] : vw.turn, turn: vw.turns, winner: null, over: false, last_roll: m.last, has_rolled: !setup && !!vw.dice, card_played: used, free_roads: vw.phase === 'roads' ? vw.freeRoads : 0,
      robber: MAP.hT[vw.robber], players, longest_road: seat(vw.longest.p), largest_army: seat(vw.army.p), bank: vw.bank.slice(), deck: vw.deck, unseen: DECK.map((c, i) => c - out[i] - held[i]),
      offer: of ? { give: of.give, get: of.get, accepted: of.resp.flatMap((r, q) => (r === true ? [q] : [])) } : null, offers_left: trades ? OFFERS - vw.offers : 0, odds: ODDS, dice: null },
    legal: Object.keys(legal(vw, me)) };
}

// ------------------------------------------------------------ the player
function parseOffer(s) {
  const x = /^offer (\S+) for (\S+)$/.exec(s); if (!x) return null;
  const hand = t => { const c = zero(); for (const w of t.split('+')) { const y = /^(\d+)([a-z]+)$/.exec(w), r = y ? NAMES.indexOf(y[2]) : -1; if (r < 0) return null; c[r] += +y[1]; } return c; }, give = hand(x[1]), get = hand(x[2]);
  return give && get ? { t: 'offer', give, get } : null;
}
const offerOk = (vw, me, a) => vw.phase === 'main' && vw.offers < OFFERS && sum(a.give) > 0 && sum(a.get) > 0 && E.canPay(vw.players[me].res, a.give) && !a.give.some((c, r) => c && a.get[r]);
const cut = (st, me) => AD.seatView({ ...st, hist: undefined, histVp: undefined }, me);
const notesOf = (ctx, me, n) => { const k = 'apex:' + me; if (!ctx.memory.has(k)) ctx.memory.set(k, fresh(n)); return ctx.memory.get(k); };

/** ask(seat, line) -> answer */
function make(ask) {
  function one(vw, me, m, ctx) { // one question: { text, move }
    const L = legal(vw, me), names = Object.keys(L), trades = ctx.trades !== false; if (!names.length) throw new Error('no legal move in ' + vw.phase);
    if (names.length === 1 && !(vw.phase === 'main' && trades && vw.offers < OFFERS && cards(vw.players[me]))) return { text: names[0], move: L[names[0]] }; // its own table doesn't ask then either
    let left = true;
    for (;;) {
      const q = question(vw, me, m, { trades: trades && left, game: ctx.game && ctx.game + '/' + me }), t0 = process.hrtime.bigint(); let a;
      try { a = ask(me, JSON.stringify(q)); } catch (e) { bump(ctx.count, e.late ? 'late' : 'refused'); if (ctx.bad) ctx.bad({ why: e.message, q }); return { text: names[0], move: L[names[0]] }; }
      bump(ctx.count, 'asked'); bump(ctx.count, 'ms', Number(process.hrtime.bigint() - t0) / 1e6); if (ctx.rec) ctx.rec({ ask: me, q, a });
      if (L[a]) return { text: a, move: L[a] };
      const o = parseOffer(a); if (o && trades && offerOk(vw, me, o)) return { text: a, move: o };
      bump(ctx.count, o ? 'offerLost' : 'illegal'); if (ctx.bad) ctx.bad({ why: 'answered ' + a, q }); if (!left) return { text: names[0], move: L[names[0]] }; left = false; // asked again without offers
    }
  }
  function choose(st, me, rng, ctx) {
    const m = notesOf(ctx, me, st.n), vw = cut(st, me); follow(vw, me, m, ctx.count);
    if (vw.phase !== 'discard') return one(vw, me, m, ctx).move;
    const P = vw.players[me], cardsBack = zero(), n2 = { ...m, est: m.est.map(a => a.slice()) };
    while (vw.discard[me] > 0) {
      const { text, move } = one(vw, me, n2, ctx), r = move.r; P.res[r]--; vw.bank[r]++; vw.discard[me]--; cardsBack[r]++; n2.est[me] = P.res.slice(); if (ctx.rec) ctx.rec({ m: text });
    }
    return { t: 'discard', cards: cardsBack };
  }
  const observe = (st, me, ctx) => { follow(cut(st, me), me, notesOf(ctx, me, st.n), ctx.count); };
  return { choose, observe, level: 'expert', apex: true };
}
module.exports = { make, question, legal, words, parseOffer, offerOk, follow, fresh, cut, MAP, HEX, HEXV, EDGES, HARBOURS, OFFERS };
