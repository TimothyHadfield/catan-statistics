// Good Settler as one of our computers: choose(st, seat, rng, ctx) and observe(st, seat, ctx), for 4 seats at 10 points.
// The trade limits follow Good Settler's "online" rules layer (Copyright 2026 Good Start Labs, Apache-2.0,
// src/goodsettler/rules.py and agent.py); CHANGED: rewritten in JavaScript, one whole move of our engine at a time.
//   const ai = CatanGsPlayer.make(net);   net from CatanGsNet.load
// ctx.memory (a Map, one per game) keeps the seat's notes under 'gs:<seat>': the net's 256 memory numbers, the offer being
// built, offers made. notes are plain data, so a page can store them with the game.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../engine.js') : root.CatanEngine;
  const AD = node ? require('../adapter.js') : root.CatanGame;
  const N = node ? require('./gs-encode.js') : root.CatanGsEncode;
  const B = node ? require('./gs-board.js') : root.CatanGsBoard;
  const { A, RT } = N, OFFERS = 2, REPEAT = 4, NEAR = 8, LEADER = 7;
  const none = () => [0, 0, 0, 0, 0], ours = l => RT.map(r => l[r]);

  function make(net) {
    const fresh = () => ({ h: new Array(net.MEMORY).fill(0), turn: -1, draft: { give: none(), want: none(), n: 0 }, made: 0, sig: {}, closed: -1, asked: 0 });
    function notes(ctx, me) { const m = ctx.memory || (ctx.memory = new Map()), k = 'gs:' + me; if (!m.has(k)) m.set(k, fresh()); return m.get(k); }
    const cut = (st, me) => (Array.isArray(st.deck) ? AD.seatView({ ...st, hist: undefined, histVp: undefined }, me) : st);

    // one question to the net: its memory moves on, the answer is one of its own move numbers
    function ask(vw, me, mem, sit, ctx, ports) {
      const x = N.input(vw, me, sit, ports), legal = N.moves(vw, me, sit), r = net.run(x, mem.h, ports); mem.h = Array.from(r.h);
      let ok = legal; const main = vw.phase === 'main' && !sit.offer;
      if (vw.phase === 'roll') ok = legal.filter(a => a === A.roll || a === A.knight);
      else if (main && mem.closed === vw.turns) ok = legal.filter(a => !(a >= A.give && a <= A.open) && a !== A.cancel);
      else if (sit.offer && !sit.answering) { // someone said yes: trade with the one furthest from winning
        const yes = legal.filter(a => a !== A.cancel).map(a => a - A.deal), key = q => (E.publicVP(vw, q) >= LEADER ? 4 : 0) + (q - vw.order[0] + 4) % 4;
        if (yes.length) ok = [A.deal + yes.reduce((a, b) => (key(b) < key(a) ? b : a))];
      }
      if (!ok.length) ok = legal;
      const key = () => sit.draft.give.join() + '>' + sit.draft.want.join();
      let pick;
      for (;;) {
        pick = ok[0]; for (const a of ok) if (r.logits[a] > r.logits[pick]) pick = a;
        if (pick !== A.open) break;
        const last = mem.sig[key()];
        if (![0, 1, 2, 3].some(q => q !== me && E.publicVP(vw, q) >= NEAR) && mem.made < OFFERS && !(last !== undefined && vw.turns - last <= REPEAT)) break;
        mem.closed = vw.turns; ok = ok.filter(a => a !== A.open);
      }
      if (ctx.trace) { const t = ctx.trace({ x, legal, ok, pick, logits: r.logits, value: r.value }); if (t !== undefined) pick = t; } // tools/gs-web/shadow.js follows along
      if (pick === A.open) { mem.made++; mem.sig[key()] = vw.turns; }
      return pick;
    }

    // what this seat has heard when it answers: seats after it, clockwise from the one who offers, haven't spoken yet
    const heard = (from, me, resp) => resp.map((r, q) => ((q - from + 4) % 4 < (me - from + 4) % 4 ? r : null));

    function choose(st, me, rng, ctx) {
      ctx = ctx || {}; const vw = cut(st, me), mem = notes(ctx, me), ports = N.portNodes(vw), q = sit => ask(vw, me, mem, sit, ctx, ports);
      if (vw.n !== 4) throw new Error('Good Settler plays at tables of 4');
      if (mem.turn !== vw.turns) { mem.turn = vw.turns; mem.draft = { give: none(), want: none(), n: 0 }; mem.made = 0; }
      const D = mem.draft;
      switch (vw.phase) {
        case 'discard': {
          const res = N.theirs(vw.players[me].res), back = none(), s = { discard: { res, back, owed: vw.discard[me] } };
          for (; s.discard.owed > 0; s.discard.owed--) { const r = q(s) - A.discard; res[r]--; back[r]++; }
          return { t: 'discard', cards: ours(back) };
        }
        case 'robber': {
          const h = B.h[q({ draft: D }) - A.robber], v = E.victims(vw, me, h);
          return { t: 'robber', h, from: v.length < 2 ? (v.length ? v[0] : -1) : (me + q({ draft: D, steal: { h } }) - A.steal + 1) % 4 };
        }
        case 'trade': {
          const o = vw.offer;
          if (o.stage === 'ask') { mem.asked = offerNo(vw); return { t: 'answer', yes: q({ answering: true, offer: { from: o.from, give: o.give, get: o.get, resp: heard(o.from, me, o.resp) } }) === A.yes }; }
          const a = q({ offer: o }); return a === A.cancel ? { t: 'cancel' } : { t: 'deal', with: a - A.deal };
        }
      }
      for (;;) {
        const a = q({ draft: D });
        if (a >= A.give && a < A.open) { if (a < A.want) D.give[a - A.give]++; else D.want[a - A.want]++; D.n++; continue; }
        if (a === A.cancel) { D.give = none(); D.want = none(); continue; }
        if (a === A.open) { const m = { t: 'offer', give: ours(D.give), get: ours(D.want) }; D.give = none(); D.want = none(); D.n++; return m; }
        if (a < A.city) return { t: 'settle', v: B.v[a] };
        if (a < A.road) return { t: 'city', v: B.v[a - A.city] };
        if (a < A.roll) return { t: 'road', e: B.e[a - A.road] };
        if (a === A.roll) return { t: 'roll' };
        if (a === A.end) return { t: 'end' };
        if (a >= A.bank && a < A.buy) return { t: 'bank', give: RT[Math.floor((a - A.bank) / 5)], get: RT[(a - A.bank) % 5] };
        if (a === A.buy) return { t: 'buy' };
        if (a === A.knight) return { t: 'play', card: 'K' };
        if (a === A.roads) return { t: 'play', card: 'R' };
        if (a < A.mono) return { t: 'play', card: 'P', r1: RT[Math.floor((a - A.yop) / 5)], r2: RT[(a - A.yop) % 5] };
        return { t: 'play', card: 'M', r1: RT[a - A.mono] };
      }
    }

    const offerNo = st => { for (let i = st.log.length - 1; i >= 0; i--) if (st.log[i].k === 'offer') return st.log[i].n; return 0; };
    // After every move of anyone. The original is also asked about offers it can't pay (it can only decline), and its memory
    // moves on; our engine skips such seats, so the question is put here, once everyone before this seat has answered.
    function observe(st, me, ctx) {
      const L = st.log, end = L[L.length - 1]; if (!end || (st.phase !== 'trade' && end.k !== 'nodeal')) return;
      const o = st.phase === 'trade' ? st.offer : L.slice().reverse().find(e => e.k === 'offer'); if (!o) return;
      const from = o.from === undefined ? o.p : o.from; if (from === me) return;
      const mem = notes(ctx, me), no = offerNo(st), P = st.players;
      if (mem.asked === no || E.canPay(P[me].res, o.get)) return;
      const resp = heard(from, me, o.resp || [false, false, false, false]);
      for (let i = 1; (from + i) % 4 !== me; i++) if (resp[(from + i) % 4] === null) return;
      mem.asked = no; const vw = cut(st, me);
      ask(vw, me, mem, { answering: true, offer: { from, give: o.give, get: o.get, resp } }, ctx, N.portNodes(vw));
    }
    return { choose, observe, tag: () => 'good-settler-web/' + net.bits, net };
  }
  const api = { make };
  if (node) module.exports = api; else root.CatanGsPlayer = api;
})(typeof window !== 'undefined' ? window : globalThis);
