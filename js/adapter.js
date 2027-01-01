// Catan as the shared online module expects it (js/online.js, copied unchanged from ../_online/).
// Seats 0..n-1 are the players in colour order. The host's browser holds the full state and runs
// the computers; everyone else sees publicView plus their own privateView.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('./engine.js') : root.CatanEngine;
  const AI = node ? require('./ai.js') : root.CatanAI;
  const LEVELS = ['easy', 'medium', 'hard'];
  const order = c => 'KVRPM'.indexOf(c);

  const game = {
    id: 'catan', minSeats: 2, maxSeats: 6,
    // options: { rules: { board, vp, friendly, balanced }, levels: ['hard', ...] } (5-6 seats get the big board)
    setup(n, options, rng, seats) {
      const o = options || {}, lv = o.levels || [];
      const S = Array.from({ length: n }, (_, i) => {
        const s = (seats && seats[i]) || {};
        const level = LEVELS.includes(lv[i]) ? lv[i] : 'medium';
        if (s.kind === 'computer') return { name: E.COLORS[i].name, kind: 'cpu', level };
        return { name: String(s.name || E.COLORS[i].name).slice(0, 20), kind: 'human', level };
      });
      const first = Math.floor(rng() * n); // random starter, like a real table
      // options.layout = the board the host saw before making the room (re-dealt with "Random board")
      return E.newGame(S, Object.assign({}, o.rules || {}, { first }, o.layout ? { layout: o.layout } : {}), Math.floor(rng() * 4294967296) || 1);
    },
    toAct(st) { return E.actors(st); },
    apply(st, seat, action) { return E.apply(st, seat, action); },
    publicView(st) { return E.view(st); },
    // only this seat's secrets, sorted so the doc stays the same until the hand really changes
    privateView(st, seat) {
      const P = st.players[seat]; if (!P) return null;
      // the last steal this seat took part in (thief or victim): which card it was
      let steal = null;
      for (let i = st.log.length - 1; i >= 0; i--) { const e = st.log[i]; if (e.k === 'robber' && e.from >= 0 && (e.p === seat || e.from === seat)) { steal = { n: e.n, r: e.r }; break; } }
      const mine = { res: P.res.slice(), dev: P.dev.slice().sort((a, b) => order(a) - order(b)), fresh: P.fresh.slice().sort((a, b) => order(a) - order(b)), vpCards: P.vpCards, steal };
      if (st.x) { const x = E.xMine(st, seat); if (x) mine.x = x; } // what the expansions let this seat alone see
      return mine;
    },
    bot(ctx, seat, rng) { return ctx.state.x ? xBot(ctx.state, seat, rng) : AI.choose(ctx.state, seat, rng); },
    isOver(st) { return st.phase === 'over'; },
  };

  // the state a player's screen draws: the public table plus their own hand
  function merge(pub, mine, seat) {
    const g = JSON.parse(JSON.stringify(pub));
    if (mine && g.players[seat]) Object.assign(g.players[seat], { res: mine.res.slice(), dev: mine.dev.slice(), fresh: mine.fresh.slice(), vpCards: mine.vpCards });
    if (mine && mine.steal) { const e = g.log.find(x => x.n === mine.steal.n); if (e) e.r = mine.steal.r; }
    if (mine && mine.x) E.xShow(g, mine.x);
    return g;
  }

  // Everything one seat may know (for the Expert computer): the public table, its own hand, and the card of
  // EVERY steal it took part in (privateView carries only the last one, which is all a screen needs).
  // Same result as merge(E.view(st), game.privateView(st, seat), seat) plus those cards, with one copy.
  // The record for the Stats sheet (st.rec, js/engine.js) is taken out before the copy: a computer never gets it.
  function seatView(st, seat) {
    const g = E.view(st.rec ? Object.assign({}, st, { rec: undefined }) : st), P = st.players[seat];
    Object.assign(g.players[seat], { res: P.res.slice(), dev: P.dev.slice().sort((a, b) => order(a) - order(b)), fresh: P.fresh.slice().sort((a, b) => order(a) - order(b)), vpCards: P.vpCards });
    const mine = new Map();
    for (const e of st.log) if (e.k === 'robber' && e.from >= 0 && (e.p === seat || e.from === seat)) mine.set(e.n, e.r);
    if (mine.size) for (const e of g.log) if (mine.has(e.n)) e.r = mine.get(e.n);
    if (st.x) E.xShow(g, E.xMine(st, seat));
    return g;
  }

  // ---- computers in expansion games (docs/expansions/API.md, section 7): the expansions' players are asked first (the
  // last one in the order sees the others' answer), then the base computer; whatever they say is tried on a copy, and
  // if it is refused a plain legal move is made, so a game never gets stuck. refused = for tests and debugging.
  const refused = { n: 0, last: null };
  function xBot(st, seat, rng) {
    rng = rng || Math.random;
    if (st.rules.trade) return AI.trading(st, seat, rng, st.players[seat].level || 'medium', s => xOwn(s, seat, rng)); // the house rule "Trading"
    return xOwn(st, seat, rng);
  }
  function xOwn(st, seat, rng) {
    // the base computer can't value goods that are not cards, so it turns such offers down
    let ask = () => (st.phase.includes('.') ? null : st.phase === 'trade' && st.offer.stage === 'ask' && (st.offer.gx || st.offer.wx) ? { t: 'answer', yes: false } : AI.chooseOwn(st, seat, rng));
    for (const k of st.x.on) { const ai = E.X.ais[k]; if (ai && ai.choose) { const next = ask; ask = () => ai.choose(next, st, seat, rng); } }
    let m = null, why = null;
    try { m = ask(); } catch (e) { why = e; }
    if (m && m.t === 'discard' && m.cards.length < st.bank.length) m = E.legal(st, seat)[0]; // it only counts the base five: give back what there is most of
    if (m && m.t === 'offer') { const K = st.bank.length, fit = a => a.concat(Array(Math.max(0, K - a.length)).fill(0)); m = Object.assign({}, m, { give: fit(m.give), get: fit(m.get) }); }
    if (m) { try { E.apply(JSON.parse(JSON.stringify(st)), seat, m); return m; } catch (e) { why = e; } }
    refused.n++; refused.last = { key: st.phase, move: m, why: why && why.message };
    return plainMove(st, seat, rng);
  }
  // no expansion offers a better one: build the biggest thing, else anything the phase asks for, else end the turn
  function plainMove(st, seat, rng) {
    const L = E.legal(st, seat), any = a => a[Math.floor(rng() * a.length) % a.length];
    if (!L.length) throw new Error('No legal move in ' + st.phase);
    for (const t of ['city', 'settle', 'roll', 'end']) { const a = L.filter(m => m.t === t); if (a.length) return any(a); }
    if (st.phase === 'robber') { const a = L.filter(m => m.from >= 0 && !E.geo(st).hexVerts[m.h].some(v => st.vOwner[v] === seat)); if (a.length) return any(a); }
    return any(L);
  }

  const api = { game, merge, seatView, refused };
  if (node) module.exports = api; else root.CatanGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
