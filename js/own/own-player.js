// Our own network as one of the computers: choose(st, seat, rng, ctx) and observe(st, seat, ctx), like js/expert.js.
//   const ai = CatanOwnPlayer.make(CatanOwnPlayer.brain(net));      net from CatanOwnNet.load
// A move is a row of small questions: an offer is built card by card, a discard is a question a card, the robber is tile, then
// victim. A "brain" answers one question: { ask(vw, me, sit, notes, ctx) -> { logits, value }, everyOffer }. On the training
// runners Good Settler is a brain too (tools/own/teacher.js), so both are asked the very same questions; that way of asking, and
// the limits on offers, follow its "online" rules (Copyright 2026 Good Start Labs, Apache-2.0); CHANGED: rewritten here.
// ctx.memory (a Map, one per game) keeps the seat's notes under 'own:<seat>', plain data that can be saved with a game.
// ctx.trace(q) sees every question { vw, me, sit, notes, legal, ok, logits, value, pick } and may return another pick.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const AD = node ? require('../adapter.js') : root.CatanGame;
  const N = node ? require('./own-encode.js') : root.CatanOwnEncode;
  const Aids = node ? require('./own-aids.js') : root.CatanOwnAids;
  const Wins = node ? require('./own-wins.js') : root.CatanOwnWins;
  const LEADER = 3; // points from winning
  const LOOKS = 2000; // steps the sure-win search may take: under half a second; finds 86 of 88 wins in played games (the whole search took up to 9 s with huge hands)

  // the net's input, with the numbers of own-aids.js behind it if the net was trained with them
  function brain(net) {
    const on = net.aids && net.aids.on; if (on && JSON.stringify(net.aids) !== JSON.stringify(Aids.schema(on))) throw new Error('This network was trained on other aids');
    return { net, everyOffer: false, ask(vw, me, sit, notes) { let x = N.encode(vw, me, sit, notes); if (on) { const y = Aids.encode(vw, me, sit, notes, on), z = new Uint8Array(x.length + y.length); z.set(x); z.set(y, x.length); x = z; } return net.run(x, E.geo(vw), vw.n); } };
  }
  const notesOf = (ctx, me, n) => { const m = ctx.memory || (ctx.memory = new Map()), k = 'own:' + me; if (!m.has(k)) m.set(k, N.freshNotes(n)); return m.get(k); };
  const cut = (st, me) => (Array.isArray(st.deck) ? AD.seatView({ ...st, hist: undefined, histVp: undefined }, me) : st);

  // opts.wins: if this turn can be won for certain (js/own/own-wins.js), it is, without asking the net
  function make(mind, opts) {
    function ask(vw, me, mem, sit, ctx) {
      const A = N.idsOf(vw), legal = N.moves(vw, me, sit), r = mind.ask(vw, me, sit, mem, ctx); let ok = legal;
      if (vw.phase === 'roll') ok = legal.filter(a => a === A.roll || a === A.knight);
      else if (vw.phase === 'main' && !sit.offer && mem.closed === vw.turns) ok = legal.filter(a => !(a >= A.give && a <= A.open) && a !== A.cancel);
      else if (sit.offer && !sit.answering) { // someone said yes: trade with the one furthest from winning
        const yes = legal.filter(a => a !== A.cancel).map(a => (a - A.deal + me) % vw.n), key = q => (E.publicVP(vw, q) >= N.goalOf(vw) - LEADER ? vw.n : 0) + (q - vw.order[0] + vw.n) % vw.n;
        if (yes.length) ok = [A.deal + (yes.reduce((a, b) => (key(b) < key(a) ? b : a)) - me + vw.n) % vw.n];
      }
      if (!ok.length) ok = legal;
      const top = l => { let b = l[0]; for (const a of l) if (r.logits[a] > r.logits[b]) b = a; return b; };
      if (ok.includes(A.open) && !N.openOk(vw, me, mem)) { if (top(ok) === A.open) mem.closed = vw.turns; ok = ok.filter(a => a !== A.open); }
      let pick = top(ok);
      if (ctx.trace) { const t = ctx.trace({ vw, me, sit, notes: mem, legal, ok, pick, logits: r.logits, value: r.value }); if (t !== undefined) pick = t; }
      if (pick === A.open) { mem.made++; mem.sig[N.sigOf(mem.draft)] = vw.turns; }
      return pick;
    }

    // what this seat has heard when it answers: seats after it, clockwise from the one who offers, haven't spoken yet
    const heard = (n, from, me, resp) => resp.map((r, q) => ((q - from + n) % n < (me - from + n) % n ? r : null));

    function choose(st, me, rng, ctx) {
      ctx = ctx || {}; const n = st.n, mem = notesOf(ctx, me, n); N.follow(st, me, mem);
      const vw = cut(st, me), A = N.idsOf(vw), q = sit => ask(vw, me, mem, sit, ctx);
      if (mem.turn !== vw.turns) { mem.turn = vw.turns; mem.draft = { give: N.none(), want: N.none(), n: 0 }; mem.made = 0; }
      if (mind.offers) mem.cap = mind.offers; // a player that holds itself to so many offers a turn at an "open" table
      const D = mem.draft;
      if (opts && opts.wins) { const w = Wins.solve(vw, me, { cap: LOOKS }); if (w.win) return w.line[0]; }
      switch (vw.phase) {
        case 'discard': {
          const res = vw.players[me].res.slice(), back = N.none(), s = { draft: D, discard: { res, back, owed: vw.discard[me] } };
          for (; s.discard.owed > 0; s.discard.owed--) { const r = q(s) - A.discard; res[r]--; back[r]++; }
          return { t: 'discard', cards: back };
        }
        case 'robber': {
          const h = q({ draft: D }) - A.tile, v = E.victims(vw, me, h);
          return { t: 'robber', h, from: v.length < 2 ? (v.length ? v[0] : -1) : (me + q({ draft: D, steal: { h } }) - A.steal) % n };
        }
        case 'trade': {
          const o = vw.offer;
          if (o.stage === 'ask') { mem.asked = offerNo(vw); return { t: 'answer', yes: q({ draft: D, answering: true, offer: { from: o.from, give: o.give, get: o.get, resp: heard(n, o.from, me, o.resp) } }) === A.yes }; }
          const a = q({ draft: D, offer: o }); return a === A.cancel ? { t: 'cancel' } : { t: 'deal', with: (a - A.deal + me) % n };
        }
      }
      for (;;) {
        const a = q({ draft: D });
        if (a >= A.give && a < A.open) { if (a < A.want) D.give[a - A.give]++; else D.want[a - A.want]++; D.n++; continue; }
        if (a === A.cancel) { D.give = N.none(); D.want = N.none(); continue; }
        if (a === A.open) { const m = { t: 'offer', give: D.give, get: D.want }; D.give = N.none(); D.want = N.none(); D.n++; return m; }
        if (a < A.city) return { t: 'settle', v: a };
        if (a < A.road) return { t: 'city', v: a - A.city };
        if (a < A.tile) return { t: 'road', e: a - A.road };
        if (a === A.roll) return { t: 'roll' };
        if (a === A.end) return { t: 'end' };
        if (a >= A.bank && a < A.buy) return { t: 'bank', give: Math.floor((a - A.bank) / 5), get: (a - A.bank) % 5 };
        if (a === A.buy) return { t: 'buy' };
        if (a === A.knight) return { t: 'play', card: 'K' };
        if (a === A.roads) return { t: 'play', card: 'R' };
        if (a < A.mono) return { t: 'play', card: 'P', r1: Math.floor((a - A.yop) / 5), r2: (a - A.yop) % 5 };
        return { t: 'play', card: 'M', r1: a - A.mono };
      }
    }

    const offerNo = st => { for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].k === 'offer') return st.log[i].n; return 0; };
    // After every move of anyone: the notes follow the log. A brain with everyOffer is also asked about offers it can't pay (the
    // engine skips such seats), once everyone before this seat has answered; Good Settler's memory needs that.
    function observe(st, me, ctx) {
      const n = st.n, mem = notesOf(ctx, me, n); N.follow(st, me, mem);
      if (!mind.everyOffer) return;
      const L = st.log, end = L[L.length - 1]; if (!end || (st.phase !== 'trade' && end.k !== 'nodeal')) return;
      const o = st.phase === 'trade' ? st.offer : L.slice().reverse().find(e => e.k === 'offer'); if (!o) return;
      const from = o.from === undefined ? o.p : o.from; if (from === me) return;
      const no = offerNo(st); if (mem.asked === no || E.canPay(st.players[me].res, o.get)) return;
      const resp = heard(n, from, me, o.resp || Array(n).fill(false));
      for (let i = 1; (from + i) % n !== me; i++) if (resp[(from + i) % n] === null) return;
      mem.asked = no; ask(cut(st, me), me, mem, { draft: mem.draft, answering: true, offer: { from, give: o.give, get: o.get, resp } }, ctx);
    }
    return { choose, observe, brain: mind };
  }
  const api = { make, brain, notesOf };
  if (node) module.exports = api; else root.CatanOwnPlayer = api;
})(typeof window !== 'undefined' ? window : globalThis);
