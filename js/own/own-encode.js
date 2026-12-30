// What our own network sees and the moves it may pick (docs/own-net-plan.md). Everything comes from one seat's view of the
// table (CatanGame.seatView) plus that seat's own notes from the public log, so it holds nothing the seat can't know.
// Nothing carries a place number: corners, roads and tiles are told by what is on and around them, and the board's shape is read
// from the engine, so any board size gives a valid input.
//   encode(vw, me, sit, notes) -> Uint8Array, one byte a field:  table fields | seats, me first | robber tile | tiles | corners | roads
//   moves(vw, me, sit, notes) -> the moves the rules allow, as numbers (idsOf below)
//   sit = where in a decision we are: { draft: { give, want, n }, offer: { from, give, get, resp }, answering,
//         discard: { res, back, owed }, steal: { h } }; cards in the engine's order (wood brick sheep wheat ore)
// The way an offer is built card by card (addsLeft, draftMoves) follows fastCatan (Copyright 2026 s1nbo, MIT: rules.inl) and the
// limits on offers Good Settler's "online" rules (Copyright 2026 Good Start Labs, Apache-2.0: rules.py); CHANGED: rewritten here.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const R5 = [0, 1, 2, 3, 4], COMPOSE_CAP = 50, OFFERS = 2, REPEAT = 4, NEAR = 2;
  const sum = a => { let s = 0; for (const x of a) s += x; return s; }, count = x => (Array.isArray(x) ? x.length : x);
  const PT = { wood: 1, brick: 2, sheep: 3, wheat: 4, ore: 5, any: 6 }, KINDS = ['K', 'V', 'R', 'P', 'M'], DECK = [14, 5, 2, 2, 2];

  // ------------------------------------------------------------ fields: [name, how many values, how the values become numbers]
  // hot = one switch a value; bits = one switch a bit; [scale, steps...] = value / scale plus a switch "at least" for every step
  const x5 = (n, r, k) => R5.map(i => [n + i, r, k]), upto = n => Array.from({ length: n }, (_, i) => i + 1);
  const PHASES = ['town1', 'road1', 'town2', 'road2', 'roll', 'main', 'discard', 'robber', 'steal', 'roads', 'answer', 'partner'];
  const TABLE = [
    ...x5('hand', 20, [5, ...upto(6)]), ...x5('dev', 15, [2, 1, 2]), ...x5('fresh', 6, [2, 1]), ['vp', 14, [10, ...upto(12)]], ...x5('rate', 5, 'hot'),
    ...x5('unseen', 15, [5, 1, 2]), ['deck', 26, [25, 1, 3]], ...x5('bank', 20, [19, 1, 2, 4]), ['phase', PHASES.length, 'hot'], ['dice', 13, 'hot'],
    ['turns', 250, [100, 4, 8, 16, 24, 32, 40, 50, 60, 75, 90, 120]], ['devUsed', 2, 'hot'], ['freeRoads', 3, 'hot'], ['offers', 4, 'hot'], ['canOpen', 2, 'hot'], ['closed', 2, 'hot'],
    ...x5('dgive', 8, [3, 1, 2, 3]), ...x5('dwant', 8, [3, 1, 2, 3]), ['dn', 50, [20, 1]], ...x5('ogive', 8, [3, 1, 2, 3]), ...x5('oget', 8, [3, 1, 2, 3]), ['from', 7, 'hot'],
    ['longLen', 16, [10, 5, 6, 7, 8, 10]], ['armySize', 15, [5, 3, 4, 5, 6]], ['first', 6, 'hot'], ['owed', 14, [5, 1, 2, 3, 4]], ['afford', 16, 'bits'], ['after', 16, 'bits'], ['seats', 7, 'hot'], ['target', 15, [10]],
    // second version (docs/own-wide-plan.md): only ever add at the end, so weights learned before still fit (own-net.js load, model.py adapt)
    ['goal', 15, 'hot'], ['need', 14, [10, ...upto(12)]], ['trade', 4, 'hot'], ['made', 16, [8, 3, 4, 5, 6, 8, 10]], ['asking', 4, 'hot'],
  ];
  const SEAT = [
    ['rel', 6, 'hot'], ['pub', 14, [10, ...upto(12)]], ['cards', 26, [10, 1, 2, 3, 4, 5, 6, 7, 8, 10]], ['devs', 12, [4, 1, 2, 3, 4]], ['old', 12, [4, 1, 2, 3]], ['kn', 12, [4, 1, 2, 3, 4, 5]],
    ['len', 16, [8, 2, 3, 4, 5, 6, 7, 8, 10]], ['towns', 6, 'hot'], ['cities', 5, 'hot'], ['pieces', 16, [15, 1, 2, 4]], ['ports', 64, 'bits'], ['longest', 2, 'hot'], ['army', 2, 'hot'], ['turn', 2, 'hot'],
    ['give', 14, [5, 1]], ['resp', 5, 'hot'], ...x5('est', 81, [16, 1, 2, 4, 6, 8, 12]), ...x5('inc', 41, [10, 1, 3, 5, 8, 12]), ...x5('want', 17, [8, 9, 10]),
    ['need', 14, [10, ...upto(12)]], ...x5('back', 8, [3, 1, 2, 3]),
  ];
  // goal = points to win; need = points still missing; trade = the table's rule; made = own offers this turn at an "open" table.
  // Kept free for asks, always 0 today: asking = 1 making an ask, 2 answering one, 3 choosing between answers; back = the cards that seat wants for it.
  const TRADE = ['none', 'standard', 'ask', 'open'], ruleOf = vw => (vw.rules && vw.rules.trade) || 'standard', goalOf = vw => (vw.rules ? vw.rules.vp : 10);
  const TILE = 78, CORNER = 250, ROAD = 35; // tile: kind (0-4, 5 none) * 13 + number; corner: what stands there (0 open, 1-8 whose and what, 9 too close) * 25 + my roads to it * 5 + the nearest other's; road: whose (0 none) * 7 + harbour
  const SCHEMA = { v: 2, table: TABLE, seat: SEAT, tile: TILE, corner: CORNER, road: ROAD, misc: 79, phases: PHASES };

  // ------------------------------------------------------------ move numbers: places first (settle, city, road, robber), then seats, then the rest
  const MISC = { roll: 0, end: 1, discard: 2, bank: 7, buy: 32, knight: 33, roads: 34, yop: 35, mono: 60, give: 65, want: 70, open: 75, yes: 76, no: 77, cancel: 78 }, IDS = new Map();
  function idsOf(vw) {
    const g = E.geo(vw), nV = g.V.length, nE = g.E.length, nH = g.HEXES.length, n = vw.n, k = nV + '/' + nE + '/' + nH + '/' + n; let A = IDS.get(k);
    if (!A) {
      const at = 2 * nV + nE + nH; A = { nV, nE, nH, n, settle: 0, city: nV, road: 2 * nV, tile: 2 * nV + nE, steal: at, deal: at + n, misc: at + 2 * n, count: at + 2 * n + 79 };
      for (const m in MISC) A[m] = A.misc + MISC[m];
      IDS.set(k, A);
    }
    return A;
  }
  const size = (nV, nE, nH, n) => TABLE.length + n * SEAT.length + 1 + nH + nV + nE;

  // ------------------------------------------------------------ a seat's notes: what the public log says about the others' cards
  const none = () => [0, 0, 0, 0, 0];
  const freshNotes = n => ({ seen: 0, est: Array.from({ length: n }, none), want: Array.from({ length: n }, none), turn: -1, draft: { give: none(), want: none(), n: 0 }, made: 0, sig: {}, closed: -1, asked: 0, own: freshOwn(n) });
  // per seat: how many turns it has finished, and in which of its turns it bought each card it still holds (js/own/own-aids.js reads it)
  const freshOwn = n => Array.from({ length: n }, () => ({ t: 0, bought: [] }));
  // how many whole turns of its own seat p has had to play each of its k unplayed cards, oldest first
  function ages(m, p, k) {
    const o = m.own ? m.own[p] : { t: 0, bought: [] }, l = o.bought.slice(-k || o.bought.length).map(b => Math.max(0, o.t - b - 1)); while (l.length < k) l.unshift(o.t + 1); // notes saved by an older version
    return l;
  }
  // follow the log up to now. Which card a steal took is used only when this seat was part of it.
  function follow(st, me, m) {
    if (!m.own) m.own = freshOwn(st.n);
    const N = st.n, take = (p, r, c) => { m.est[p][r] = Math.max(0, m.est[p][r] - c); }, pay = (p, cost) => { for (let r = 0; r < 5; r++) if (cost[r]) take(p, r, cost[r]); };
    for (const e of st.log) {
      if (!(e.n > m.seen)) continue; m.seen = e.n;
      switch (e.k) {
        case 'settle': if (e.setup) { if (e.gain) for (let r = 0; r < 5; r++) m.est[e.p][r] += e.gain[r]; } else pay(e.p, E.COST.settle); break;
        case 'road': if (!e.setup && !e.free) pay(e.p, E.COST.road); break;
        case 'city': pay(e.p, E.COST.city); break;
        case 'buy': pay(e.p, E.COST.dev); m.own[e.p].bought.push(m.own[e.p].t); break;
        case 'end': m.own[e.p].t++; break;
        case 'roll': for (let p = 0; p < N; p++) { if (e.gain) for (let r = 0; r < 5; r++) m.est[p][r] += e.gain[p][r]; } for (let r = 0; r < 5; r++) m.want[e.p][r] *= 0.7; break;
        case 'bank': take(e.p, e.give, e.c); m.est[e.p][e.get]++; break;
        case 'play': { const o = m.own[e.p]; for (let i = o.bought.length - 1; i >= 0; i--) if (o.bought[i] < o.t) { o.bought.splice(i, 1); break; } } // the newest it could play: right 87% of the time (tools/own/replay.js, run 52724649025)
          if (e.card === 'P') for (const r of e.got) m.est[e.p][r]++; else if (e.card === 'M') { for (let p = 0; p < N; p++) if (p !== e.p) m.est[p][e.r] = 0; m.est[e.p][e.r] += e.c; } break;
        case 'offer': for (let r = 0; r < 5; r++) m.want[e.p][r] = Math.max(-4, Math.min(4, m.want[e.p][r] * 0.5 + e.get[r] - e.give[r])); break;
        case 'deal': for (let r = 0; r < 5; r++) { const d = e.get[r] - e.give[r]; m.est[e.p][r] = Math.max(0, m.est[e.p][r] + d); m.est[e.with][r] = Math.max(0, m.est[e.with][r] - d); } break;
        case 'discard': { const a = m.est[e.p], s = sum(a); if (s > 0) { const k = Math.max(0, 1 - e.c / s); for (let r = 0; r < 5; r++) a[r] *= k; } break; }
        case 'robber': if (e.from >= 0) {
          if (e.p === me || e.from === me) { if (e.r >= 0) { take(e.from, e.r, 1); m.est[e.p][e.r]++; } } else { const a = m.est[e.from], s = sum(a); for (let r = 0; r < 5; r++) { const c = s > 0 ? Math.min(a[r], a[r] / s) : 0.2; a[r] = Math.max(0, a[r] - c); m.est[e.p][r] += c; } }
        } break;
      }
    }
  }
  // the notes made to fit what everyone can count: each hand's size, and per kind what is not in the bank or this seat's hand
  function hands(vw, me, m, res, bank) {
    const n = vw.n, total = vw.rules && vw.rules.big ? 24 : 19, out = m.est.map((a, p) => (p === me ? res.slice() : a.map(x => x + 0.03)));
    const row = vw.players.map(P => count(P.res) === P.res ? P.res : sum(P.res)), col = R5.map(r => Math.max(0, total - bank[r] - res[r]));
    for (let t = 0; t < 4; t++) {
      for (let r = 0; r < 5; r++) { let s = 0; for (let p = 0; p < n; p++) if (p !== me) s += out[p][r]; const k = s > 0 ? col[r] / s : 0; for (let p = 0; p < n; p++) if (p !== me) out[p][r] *= k; }
      for (let p = 0; p < n; p++) if (p !== me) { const s = sum(out[p]), k = s > 0 ? row[p] / s : 0; for (let r = 0; r < 5; r++) out[p][r] = s > 0 ? out[p][r] * k : row[p] / 5; }
    }
    return out;
  }

  // roads player p still has to build to reach each corner (0-4, 4 = four or more); others' towns block the way
  function reach(vw, p, g) {
    const nV = g.V.length, d = new Uint8Array(nV).fill(4), q = [], O = vw.vOwner, W = vw.eOwner;
    for (let e = 0; e < W.length; e++) if (W[e] === p) for (const v of g.E[e].v) if (d[v]) { d[v] = 0; q.push(v); }
    for (let v = 0; v < nV; v++) if (O[v] === p && d[v]) { d[v] = 0; q.push(v); }
    for (let i = 0; i < q.length; i++) {
      const v = q[i], k = d[v]; if (k >= 3 || (O[v] >= 0 && O[v] !== p)) continue;
      for (const e of g.V[v].edges) { if (W[e] >= 0) continue; const [a, b] = g.E[e].v, u = a === v ? b : a; if (d[u] > k + 1) { d[u] = k + 1; q.push(u); } }
    }
    return d;
  }

  const lt = (v, r) => (v < 0 ? 0 : v > r - 1 ? r - 1 : Math.round(v));
  const affords = h => (E.canPay(h, E.COST.road) ? 1 : 0) + (E.canPay(h, E.COST.settle) ? 2 : 0) + (E.canPay(h, E.COST.city) ? 4 : 0) + (E.canPay(h, E.COST.dev) ? 8 : 0);
  const sigOf = d => d.give.join() + '>' + d.want.join();
  // may this draft be put on the table now? Two offers a turn (as many as it likes at an "open" table, or m.cap), nobody two points from
  // winning, the same offer not again within 4 turns
  function openOk(vw, me, m) {
    const rule = ruleOf(vw); if (rule === 'none' || m.made >= (m.cap || (rule === 'open' ? Infinity : OFFERS))) return false;
    for (let q = 0; q < vw.n; q++) if (q !== me && E.publicVP(vw, q) >= goalOf(vw) - NEAR) return false;
    const last = m.sig[sigOf(m.draft)]; return !(last !== undefined && vw.turns - last <= REPEAT);
  }

  function encode(vw, me, sit, m) {
    const g = E.geo(vw), n = vw.n, nV = g.V.length, nE = g.E.length, nH = g.HEXES.length, P = vw.players, mine = P[me], s = sit || {}, setup = vw.phase === 'setup';
    const x = new Uint8Array(size(nV, nE, nH, n)), rel = p => (p - me + n) % n; let at = 0, f = 0, F = TABLE;
    const put = v => { x[at++] = lt(v, F[f++][1]); }, five = a => { for (let i = 0; i < 5; i++) put(a[i]); };
    const res = s.discard ? s.discard.res : mine.res, bank = s.discard ? vw.bank.map((c, r) => c + s.discard.back[r]) : vw.bank;
    const types = l => { const c = none(); for (const k of l) c[KINDS.indexOf(k)]++; return c; }, held = types(mine.dev), young = types(mine.fresh);
    const out = none(); if (vw.stats) for (const q of vw.stats) KINDS.forEach((k, i) => { out[i] += q.play[k] || 0; });
    const of = s.offer, d = m.draft, zero = none(), rule = ruleOf(vw), goal = goalOf(vw);
    const phase = s.answering ? 'answer' : s.steal ? 'steal' : of ? 'partner' : setup ? (vw.sub === 'settle' ? 'town' : 'road') + (vw.step < n ? 1 : 2) : vw.phase;
    five(res); five(held.map((c, i) => (i === 1 ? c : c - young[i]))); five(young); put(E.vp(vw, me)); for (let r = 0; r < 5; r++) put(E.rate(vw, me, r));
    five(DECK.map((c, i) => c - out[i] - held[i])); put(count(vw.deck)); five(bank); put(PHASES.indexOf(phase)); put(vw.dice ? vw.dice[0] + vw.dice[1] : 0);
    put(vw.turns); put(vw.devUsed && !setup ? 1 : 0); put(vw.phase === 'roads' ? vw.freeRoads : 0); put(rule === 'none' ? 0 : rule === 'open' ? Math.min(2, vw.offers || 0) : vw.offers || 0); put(openOk(vw, me, m) ? 1 : 0); put(m.closed === vw.turns ? 1 : 0);
    five(of ? zero : d.give); five(of ? zero : d.want); put(d.n); five(of ? of.give : zero); five(of ? of.get : zero); put(of ? 1 + rel(of.from) : 0);
    put(vw.longest.len); put(vw.army.size); put(rel(vw.order[0])); put(s.discard ? s.discard.owed : 0);
    put(affords(res)); { const k = of ? (of.from === me ? 1 : -1) : 1, G = of ? of.give : d.give, W = of ? of.get : d.want; put(affords(res.map((c, r) => c - k * G[r] + k * W[r]))); }
    put(n); put(goal);
    put(goal); put(goal - E.vp(vw, me)); put(TRADE.indexOf(rule)); put(rule === 'open' ? m.made : 0); put(0);
    // seats
    const est = hands(vw, me, m, res, bank), inc = Array.from({ length: n }, none), robber = s.steal ? s.steal.h : vw.robber, current = setup ? vw.order[vw.step] : vw.turn;
    for (let h = 0; h < nH; h++) { const r = vw.hexRes[h]; if (r < 0 || h === vw.robber) continue; const w = E.pips(vw.hexNum[h]); for (const v of g.hexVerts[h]) if (vw.vOwner[v] >= 0) inc[vw.vOwner[v]][r] += w * vw.vLevel[v]; }
    for (let k = 0; k < n; k++) {
      const p = (me + k) % n, Q = P[p]; F = SEAT; f = 0; let bits = 0; for (const t of E.portsOf(vw, p)) bits |= 1 << (PT[t] - 1);
      put(k); put(E.publicVP(vw, p)); put(k ? E.sum(Q.res) : sum(res)); put(count(Q.dev)); put(count(Q.dev) - count(Q.fresh)); put(Q.knights); put(vw.roadLen[p]); put(E.settlesLeft(vw, p)); put(E.citiesLeft(vw, p)); put(E.roadsLeft(vw, p));
      put(bits); put(vw.longest.p === p ? 1 : 0); put(vw.army.p === p ? 1 : 0); put(current === p ? 1 : 0); put(vw.phase === 'discard' ? (p === me && s.discard ? s.discard.owed : vw.discard[p] || 0) : 0);
      put(!of ? 0 : p === of.from ? 3 : of.resp[p] === true ? 1 : of.resp[p] === false ? 2 : 4);
      five(est[p].map(c => c * 4)); five(inc[p]); five(m.want[p].map(c => c * 2 + 8));
      put(goal - E.publicVP(vw, p)); five(zero);
    }
    x[at++] = robber;
    for (let h = 0; h < nH; h++) x[at++] = (vw.hexRes[h] < 0 ? 5 : vw.hexRes[h]) * 13 + (vw.hexNum[h] || 0);
    const dist = P.map((_, p) => reach(vw, p, g)), O = vw.vOwner;
    for (let v = 0; v < nV; v++) {
      let c = 9; if (O[v] >= 0) c = 1 + rel(O[v]) % 4 * 2 + (vw.vLevel[v] === 2 ? 1 : 0); else if (!g.V[v].adj.some(u => O[u] >= 0)) c = 0;
      let o = 4; for (let p = 0; p < n; p++) if (p !== me && dist[p][v] < o) o = dist[p][v];
      x[at++] = c * 25 + dist[me][v] * 5 + o;
    }
    const port = new Uint8Array(nE); for (const p of vw.ports) port[p.e] = PT[p.type];
    for (let e = 0; e < nE; e++) x[at++] = (vw.eOwner[e] < 0 ? 0 : 1 + rel(vw.eOwner[e]) % 4) * 7 + port[e];
    return x;
  }

  // ------------------------------------------------------------ moves it may pick
  const differ = (a, b) => a.some((c, i) => c !== b[i]);
  // fewest cards still to add before this draft can be offered (99 = never)
  function addsLeft(give, want, res, most) {
    const g = sum(give), w = sum(want), more = give.some((c, i) => c < res[i]);
    if (!most || w > most || give.some((c, i) => c > res[i])) return 99;
    if (g && w) return differ(give, want) ? 0 : more || w < most ? 1 : 99;
    if (g) return w < most ? 1 : 99;
    if (!w) return more ? 2 : 99;
    if (!more) return 99;
    for (let k = 0; k < 5; k++) if (res[k] && want.some((c, i) => c !== (i === k ? 1 : 0))) return 1;
    return res.some(c => c >= 2) || w < most ? 2 : 99;
  }
  function draftMoves(A, res, draft, most) {
    const out = [], { give, want, n } = draft, left = COMPOSE_CAP - n - 2, plus = (a, i) => a.map((c, j) => c + (i === j ? 1 : 0));
    if (n + 1 < COMPOSE_CAP && most > 0) for (let r = 0; r < 5; r++) {
      if (res[r] > give[r] && !want[r] && addsLeft(plus(give, r), want, res, most) <= left) out.push(A.give + r);
      if (want[r] < 19 && sum(want) < most && !give[r] && addsLeft(give, plus(want, r), res, most) <= left) out.push(A.want + r);
    }
    if (n < COMPOSE_CAP && sum(give) && sum(want) && differ(give, want) && most >= sum(want) && give.every((c, i) => c <= res[i])) out.push(A.open);
    if (sum(give) || sum(want)) out.push(A.cancel);
    return out;
  }
  function moves(vw, me, sit) {
    const s = sit || {}, A = idsOf(vw), n = vw.n, out = [], P = vw.players[me], g = E.geo(vw), res = s.discard ? s.discard.res : P.res;
    if (s.answering) { if (E.canPay(P.res, s.offer.get)) out.push(A.yes); out.push(A.no); return out; }
    if (s.steal) return E.victims(vw, me, s.steal.h).map(q => A.steal + (q - me + n) % n).sort((a, b) => a - b);
    const roads = l => { for (const e of l) out.push(A.road + e); }, cards = () => {
      if (vw.devUsed) return;
      const has = k => E.playable(vw, me, k) > 0;
      if (has('K')) out.push(A.knight);
      if (has('R') && E.roadsLeft(vw, me) > 0 && E.legalRoads(vw, me).length) out.push(A.roads);
      if (has('P')) for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (a === b ? vw.bank[a] >= 2 : vw.bank[a] && vw.bank[b]) out.push(A.yop + a * 5 + b);
      if (has('M')) for (let r = 0; r < 5; r++) out.push(A.mono + r);
    };
    switch (vw.phase) {
      case 'setup': if (vw.sub === 'settle') E.setupSpots(vw).forEach(v => out.push(A.settle + v)); else roads(g.V[vw.lastV].edges.filter(e => vw.eOwner[e] < 0)); break;
      case 'discard': res.forEach((c, r) => { if (c) out.push(A.discard + r); }); break;
      case 'robber': E.robberHexes(vw, me).forEach(h => out.push(A.tile + h)); break;
      case 'roads': roads(E.legalRoads(vw, me)); break;
      case 'trade': vw.offer.resp.forEach((r, q) => { if (r === true) out.push(A.deal + (q - me + n) % n); }); out.push(A.cancel); break;
      case 'roll': out.push(A.roll); cards(); break;
      case 'main': {
        out.push(A.end); cards();
        if (count(vw.deck) && E.canPay(P.res, E.COST.dev)) out.push(A.buy);
        if (E.settlesLeft(vw, me) > 0 && E.canPay(P.res, E.COST.settle)) E.legalSettles(vw, me).forEach(v => out.push(A.settle + v));
        if (E.citiesLeft(vw, me) > 0 && E.canPay(P.res, E.COST.city)) vw.vOwner.forEach((o, v) => { if (o === me && vw.vLevel[v] === 1) out.push(A.city + v); });
        if (E.roadsLeft(vw, me) > 0 && E.canPay(P.res, E.COST.road)) roads(E.legalRoads(vw, me));
        for (let a = 0; a < 5; a++) if (P.res[a] >= E.rate(vw, me, a)) for (let b = 0; b < 5; b++) if (b !== a && vw.bank[b] > 0) out.push(A.bank + a * 5 + b);
        const rule = ruleOf(vw); if (rule === 'none') break;
        let most = 0; for (let q = 0; q < n; q++) if (q !== me) most = Math.max(most, E.sum(vw.players[q].res));
        for (const a of draftMoves(A, res, s.draft, most)) if (a === A.cancel || vw.offers < 3 || rule === 'open') out.push(a);
      }
    }
    return out.sort((a, b) => a - b);
  }

  const api = { SCHEMA, TRADE, ruleOf, goalOf, idsOf, size, encode, moves, follow, hands, ages, freshNotes, openOk, sigOf, none };
  if (node) module.exports = api; else root.CatanOwnEncode = api;
})(typeof window !== 'undefined' ? window : globalThis);
