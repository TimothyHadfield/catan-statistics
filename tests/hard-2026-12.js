// FROZEN HARD (2026-12): the computers exactly as js/ai.js was at 2f02772 (main c509fdb, 2026-12-15), kept as
// the yardstick for the Expert computer (docs/expert-computer-plan.md, phase 0). Never edit the logic below.
// Differences from js/ai.js: engine path, and the CATAN_X tuning hook is removed so tuning runs can't move it.
// tests/hard-frozen.test.js checks it still makes the same moves as js/ai.js Hard (until ai.js changes on purpose).
// Catan computer players. choose(state, seat, rng) -> one legal action.
// They only read the public table plus their own hand (never another player's cards or the deck).
// Easy: rough placements, builds whatever it can, no trading with people, random robber.
// Medium: good placements, builds toward a plan, bank/port trades, fair 1-for-1 offers.
// Hard (2026-12-01): scores every build + the trades it needs with one evaluation of the table from its seat,
// looks ahead to its second start town, robs the leader, asks the table before paying the bank.
// Measured in tests/arena.js against the frozen old Hard (tests/baseline-ai.js); see docs/ai-strength.md.
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const E = node ? require('../js/engine.js') : root.CatanEngine;
  const { G, COST, pips, sum, canPay } = E;
  const BASE = [1.0, 1.0, 0.85, 1.05, 1.0];

  // scarce resources (fewer pips on this board) are worth more
  const HARD = BASE; // tried wheat/ore-heavy weights for Hard (400 games each): no measurable gain
  function weights(st, lvl) {
    const tot = [0, 0, 0, 0, 0];
    st.hexRes.forEach((r, h) => { if (r >= 0) tot[r] += pips(st.hexNum[h]); });
    const avg = sum(tot) / 5, B = lvl === 'hard' ? HARD : BASE;
    return tot.map((t, r) => B[r] * Math.sqrt(avg / Math.max(3, t)));
  }
  function prodOf(st, p) { // expected cards per 36 rolls, per resource
    const out = [0, 0, 0, 0, 0];
    st.vOwner.forEach((o, v) => { if (o !== p) return; E.geo(st).V[v].hexes.forEach(h => { const r = st.hexRes[h]; if (r >= 0 && h !== st.robber) out[r] += pips(st.hexNum[h]) * st.vLevel[v]; }); });
    return out;
  }
  function spotValue(st, v, w, have, lvl) {
    let s = 0; const got = new Set();
    for (const h of E.geo(st).V[v].hexes) {
      const r = st.hexRes[h]; if (r < 0) continue;
      const pv = pips(st.hexNum[h]);
      s += pv * w[r] * (h === st.robber ? 0.5 : 1);
      if (lvl === 'hard' && have) s += pv * 0.35 * w[r] * (have[r] < 3 ? 1 : 0); // fills a gap in what I produce
      got.add(r);
    }
    if (lvl !== 'easy') s += got.size * 0.9;
    const port = st.ports.find(pt => E.geo(st).E[pt.e].v.includes(v));
    if (port && lvl !== 'easy') {
      if (port.type === 'any') s += 1.2;
      else { const r = E.RES.indexOf(port.type); s += have ? Math.min(3, have[r] * 0.25) : 0.6; }
    }
    return s;
  }
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length) % arr.length];

  // ------------------------------------------------------------ setup
  function setupMove(st, p, lvl, rng) {
    const w = weights(st, lvl);
    if (st.sub === 'settle') {
      const spots = E.setupSpots(st);
      const have = prodOf(st, p), first = have.every(x => x === 0);
      const scored = spots.map(v => ({ v, s: lvl === 'easy' ? E.geo(st).V[v].hexes.reduce((a, h) => a + pips(st.hexNum[h]), 0) : spotValue(st, v, w, first ? null : have, lvl) }));
      scored.sort((a, b) => b.s - a.s);
      if (lvl === 'easy') return { t: 'settle', v: pick(scored.slice(0, 10), rng).v };
      if (lvl === 'medium') return { t: 'settle', v: pick(scored.slice(0, 2), rng).v };
      return { t: 'settle', v: scored[0].v };
    }
    // road from the new town toward the best open corner two steps away
    const opts = E.geo(st).V[st.lastV].edges.filter(e => st.eOwner[e] < 0);
    if (lvl === 'easy') return { t: 'road', e: pick(opts, rng) };
    let best = opts[0], bs = -1;
    for (const e of opts) {
      const far = E.geo(st).E[e].v[0] === st.lastV ? E.geo(st).E[e].v[1] : E.geo(st).E[e].v[0];
      let s = 0;
      for (const u of E.geo(st).V[far].adj) if (u !== st.lastV && E.farEnough(st, u)) s = Math.max(s, spotValue(st, u, w, null, lvl));
      if (s > bs) { bs = s; best = e; }
    }
    return { t: 'road', e: best };
  }

  // ------------------------------------------------------------ planning helpers
  // shortest path of empty edges from my network to a target corner (returns first edge, length)
  function pathTo(st, p, target) {
    const dist = new Map(), first = new Map(), q = [];
    st.vOwner.forEach((o, v) => { if (o === p) { dist.set(v, 0); q.push(v); } });
    st.eOwner.forEach((o, e) => { if (o === p) for (const v of E.geo(st).E[e].v) if (!dist.has(v) && (st.vOwner[v] < 0 || st.vOwner[v] === p)) { dist.set(v, 0); q.push(v); } });
    for (let i = 0; i < q.length; i++) {
      const v = q[i], d = dist.get(v);
      if (d >= 4) continue;
      if (st.vOwner[v] >= 0 && st.vOwner[v] !== p) continue;
      for (const e of E.geo(st).V[v].edges) {
        if (st.eOwner[e] >= 0) continue;
        const u = E.geo(st).E[e].v[0] === v ? E.geo(st).E[e].v[1] : E.geo(st).E[e].v[0];
        if (dist.has(u)) continue;
        dist.set(u, d + 1); first.set(u, d === 0 ? e : first.get(v)); q.push(u);
      }
    }
    if (!dist.has(target)) return null;
    return { e: first.get(target), len: dist.get(target) };
  }
  function bestTarget(st, p, w, lvl) {
    const have = prodOf(st, p);
    let best = null;
    for (let v = 0; v < E.geo(st).V.length; v++) {
      if (!E.farEnough(st, v)) continue;
      const path = E.settleOk(st, p, v) ? { e: -1, len: 0 } : pathTo(st, p, v);
      if (!path || path.len > (lvl === 'hard' ? 3 : 2)) continue;
      const s = spotValue(st, v, w, have, lvl) - path.len * 2.2;
      if (!best || s > best.s) best = { v, s, path };
    }
    return best;
  }
  function needValue(st, p, w) { // how much I want one more of each resource right now
    const P = st.players[p], have = prodOf(st, p);
    return w.map((x, r) => x * (1 + 0.6 / (1 + P.res[r])) * (have[r] < 4 ? 1.3 : 1));
  }

  // what to build next and what it costs
  function plans(st, p, w, lvl) {
    const out = [];
    const myS = []; st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === 1) myS.push(v); });
    if (E.citiesLeft(st, p) && myS.length) {
      myS.sort((a, b) => spotValue(st, b, w, null, 'medium') - spotValue(st, a, w, null, 'medium'));
      out.push({ kind: 'city', cost: COST.city, act: { t: 'city', v: myS[0] } });
    }
    const tgt = E.settlesLeft(st, p) ? bestTarget(st, p, w, lvl) : null;
    if (tgt && tgt.path.len === 0) out.push({ kind: 'settle', cost: COST.settle, act: { t: 'settle', v: tgt.v } });
    if (tgt && tgt.path.len > 0 && E.roadsLeft(st, p)) out.push({ kind: 'road', cost: COST.road, act: { t: 'road', e: tgt.path.e } });
    if (st.deck.length) out.push({ kind: 'dev', cost: COST.dev, act: { t: 'buy' } });
    // settlement first when a spot is ready (it's the cheaper point), else city
    const order = { settle: 0, city: 1, road: 2, dev: 3 };
    if (lvl === 'hard' && myS.length && E.settlesLeft(st, p) <= 1) order.city = -1;
    out.sort((a, b) => order[a.kind] - order[b.kind]);
    return { list: out, tgt };
  }

  function bankTrade(st, p, plan) {
    const P = st.players[p], miss = plan.cost.map((c, r) => Math.max(0, c - P.res[r]));
    const need = sum(miss); if (!need) return null;
    const spare = P.res.map((c, r) => c - plan.cost[r]);
    let trades = 0, getR = miss.findIndex(x => x > 0);
    let giveBest = -1, giveRate = 9;
    for (let r = 0; r < 5; r++) { const k = E.rate(st, p, r); if (spare[r] >= k) trades += Math.floor(spare[r] / k); if (spare[r] >= k && (k < giveRate || (k === giveRate && spare[r] > spare[giveBest]))) { giveBest = r; giveRate = k; } }
    if (trades < need || giveBest < 0 || st.bank[getR] < 1) return null;
    return { t: 'bank', give: giveBest, get: getR };
  }
  function offerFor(st, p, plan, lvl) {
    const P = st.players[p], miss = plan.cost.map((c, r) => Math.max(0, c - P.res[r]));
    if (sum(miss) !== 1 || st.offers >= (lvl === 'hard' ? 2 : 1)) return null;
    const spare = P.res.map((c, r) => c - plan.cost[r]);
    // give my most spare card, but never an offer already made this turn (it was turned down or done)
    const made = st.offered || [], want = miss.findIndex(x => x);
    const gives = [0, 1, 2, 3, 4].filter(r => spare[r] > 0).sort((a, b) => spare[b] - spare[a] || a - b);
    let give = null; const get = [0, 0, 0, 0, 0]; get[want] = 1;
    for (const g of gives) { const t = [0, 0, 0, 0, 0]; t[g] = 1; if (!made.includes(E.offerKey(t, get))) { give = t; break; } }
    if (!give) return null;
    // nobody can pay? don't bother
    if (!st.players.some((Q, i) => i !== p && (typeof Q.res === 'number' ? Q.res > 0 : sum(Q.res) > 0))) return null;
    return { t: 'offer', give, get };
  }

  // ------------------------------------------------------------ robber
  function robberMove(st, p, lvl, rng) {
    const vpOf = i => E.publicVP(st, i);
    const cards = i => (typeof st.players[i].res === 'number' ? st.players[i].res : sum(st.players[i].res));
    const cands = [];
    for (const h of E.robberHexes(st, p)) { // honours the friendly-robber option
      let mine = 0, hurt = 0;
      for (const v of E.geo(st).hexVerts[h]) {
        const o = st.vOwner[v]; if (o < 0) continue;
        if (o === p) mine += st.vLevel[v];
        else hurt += st.vLevel[v] * (1 + (lvl === 'hard' ? vpOf(o) * 0.25 : 0.1 * vpOf(o)));
      }
      const s = (st.hexRes[h] < 0 ? 0 : pips(st.hexNum[h])) * (hurt - mine * 2.5) + (E.victims(st, p, h).length ? 1 : 0);
      cands.push({ h, s });
    }
    cands.sort((a, b) => b.s - a.s);
    const h = lvl === 'easy' ? pick(cands.slice(0, 8), rng).h : cands[0].h;
    const vs = E.victims(st, p, h);
    let from = -1;
    if (vs.length) from = lvl === 'easy' ? pick(vs, rng) : vs.slice().sort((a, b) => (vpOf(b) - vpOf(a)) || (cards(b) - cards(a)))[0];
    return { t: 'robber', h, from };
  }

  function discardMove(st, p, lvl) {
    const P = st.players[p], n = st.discard[p];
    const keep = P.res.slice(), out = [0, 0, 0, 0, 0], w = weights(st, lvl);
    const goal = lvl === 'easy' ? [1, 1, 1, 1, 1] : [1, 1, 1, 2, 3];
    for (let k = 0; k < n; k++) {
      let r = -1, rs = 1e9;
      for (let i = 0; i < 5; i++) {
        if (!keep[i]) continue;
        const s = w[i] * (keep[i] <= goal[i] ? 3 : 1) / keep[i];
        if (s < rs) { rs = s; r = i; }
      }
      keep[r]--; out[r]++;
    }
    return { t: 'discard', cards: out };
  }

  // ------------------------------------------------------------ answering a trade offer
  function answer(st, p, lvl, rng) {
    const o = st.offer, w = weights(st, lvl);
    if (lvl === 'easy') return { t: 'answer', yes: sum(o.give) >= sum(o.get) && rng() < 0.5 };
    if (E.publicVP(st, o.from) >= st.rules.vp - 2) return { t: 'answer', yes: false }; // don't feed a near-winner
    const nv = needValue(st, p, w), P = st.players[p];
    let gain = 0, loss = 0;
    for (let r = 0; r < 5; r++) { gain += o.give[r] * nv[r]; loss += o.get[r] * w[r] * (P.res[r] - o.get[r] < 1 ? 1.5 : 1); }
    return { t: 'answer', yes: gain > loss * (lvl === 'hard' ? 1.1 : 1.0) };
  }

  // ------------------------------------------------------------ the turn
  function devMove(st, p, lvl, w, pl) {
    if (st.devUsed || lvl === 'easy' && st.phase !== 'main') return null;
    const P = st.players[p];
    const has = k => E.playable(st, p, k) > 0;
    const myOnRobber = E.geo(st).hexVerts[st.robber].some(v => st.vOwner[v] === p);
    if (has('K')) {
      const armyGain = P.knights + 1 >= 3 && P.knights + 1 > st.army.size && st.army.p !== p;
      if (myOnRobber || armyGain || (lvl === 'easy')) return { t: 'play', card: 'K' };
    }
    if (st.phase !== 'main') return null;
    if (has('R') && pl.tgt && pl.tgt.path.len > 0 && E.roadsLeft(st, p) >= 1) return { t: 'play', card: 'R' };
    const first = pl.list.find(x => x.kind !== 'dev' && x.kind !== 'road') || pl.list[0];
    if (has('P') && first) {
      const miss = first.cost.map((c, r) => Math.max(0, c - P.res[r]));
      if (sum(miss) >= 1 && sum(miss) <= 2) {
        const rs = []; miss.forEach((m, r) => { for (let i = 0; i < m; i++) rs.push(r); });
        while (rs.length < 2) rs.push(w.indexOf(Math.max(...w)));
        if (rs.every((r, i) => st.bank[r] >= rs.filter(x => x === r).length)) return { t: 'play', card: 'P', r1: rs[0], r2: rs[1] };
      }
    }
    if (has('M') && lvl !== 'easy') {
      const others = st.players.reduce((a, Q, i) => a + (i === p ? 0 : (typeof Q.res === 'number' ? Q.res : sum(Q.res))), 0);
      if (others >= 10) { // ask for what I most need for my next build
        const miss = first ? first.cost.map((c, r) => Math.max(0, c - P.res[r])) : [0, 0, 0, 0, 0];
        let r = miss.indexOf(Math.max(...miss)); if (!miss[r]) r = 3;
        return { t: 'play', card: 'M', r1: r };
      }
    }
    return null;
  }

  function mainMove(st, p, lvl, rng) {
    const P = st.players[p], w = weights(st, lvl);
    const pl = plans(st, p, w, lvl);
    const dev = devMove(st, p, lvl, w, pl); if (dev) return dev;
    if (lvl === 'easy') {
      const opts = pl.list.filter(x => canPay(P.res, x.cost));
      if (opts.length && rng() < 0.85) return opts[0].act;
      // occasionally a plain 4:1 when drowning in one card
      for (let r = 0; r < 5; r++) if (P.res[r] >= 5 && E.rate(st, p, r) <= P.res[r]) { const miss = [3, 4, 1, 0].find(x => P.res[x] === 0); if (miss !== undefined && st.bank[miss]) return { t: 'bank', give: r, get: miss }; }
      return { t: 'end' };
    }
    for (const x of pl.list) {
      if (x.kind === 'dev' && lvl === 'medium' && pl.list.some(y => y.kind === 'settle' || y.kind === 'road')) {
        if (!canPay(P.res, COST.dev) || sum(P.res) < 6) continue;
      }      if (canPay(P.res, x.cost)) return x.act;
    }
    for (const x of pl.list) {
      if (x.kind === 'road' && pl.list.some(y => y.kind === 'city')) continue; // don't trade for roads when saving for a city
      const b = bankTrade(st, p, x); if (b) return b;
      if (x.kind !== 'dev') { const o = offerFor(st, p, x, lvl); if (o) return o; }
    }
    if (lvl === 'hard' && sum(P.res) > 7) { // dump cards before a 7 eats them
      for (let r = 0; r < 5; r++) { const k = E.rate(st, p, r); if (P.res[r] >= k + 1) { const g = [3, 4, 2, 0, 1].find(x => x !== r && st.bank[x] > 0); if (g !== undefined) return { t: 'bank', give: r, get: g }; } }
    }
    return { t: 'end' };
  }

  // 5-6 players' extra build step on someone else's turn: build what the plan can pay for, else pass
  function buildMove(st, p, lvl, rng) {
    const P = st.players[p], w = weights(st, lvl), pl = plans(st, p, w, lvl);
    const opts = pl.list.filter(x => canPay(P.res, x.cost));
    if (lvl === 'easy') return opts.length && rng() < 0.85 ? opts[0].act : { t: 'end' };
    for (const x of opts) {
      if (x.kind === 'dev' && lvl === 'medium' && pl.list.some(y => y.kind === 'settle' || y.kind === 'road') && sum(P.res) < 6) continue;
      return x.act;
    }
    return { t: 'end' };
  }

  // ============================================================ Hard (2026-12-01): value-function player
  // Every turn decision is "which of my legal moves (with the bank trades it needs) leaves me the best
  // position?", scored by one evaluation of the table from my seat (Catanatron-style). It reads only what
  // the seat may know: the board, public points, card COUNTS of others, its own hand and dev cards.
  // A bought card is valued by its average, never by peeking at the deck.
  const X = {
    VP: 20, PIP0: 0.35, PIPK: 0.1, DIV: 1.0, CARD: 0.8, SYN: 0.7, DISC: [0.55, 0.38, 0.25, 0.15], SECOND: 0.45,
    RL: 0.6, RN: 1.5, RMINE: 3, RSTEAL: 6, NEWROB: 1, ACC: 0.4, KEAGER: 1, OPP: 0.15, MAXOFF: 2,
    CONTEST: 0.6, ROAD: 0.25, KNIGHT: 2.0, PROG: 2.5, ARMY: 0.9, PORT2: 0.12, PORT3: 0.04, ROB: 0.3, EPS: 0.05,
  };
  const cnt = a => (typeof a === 'number' ? a : (a ? a.length : 0));
  const handOf = Q => (typeof Q.res === 'number' ? Q.res : sum(Q.res));
  function cloneLite(st) {
    return Object.assign({}, st, {
      players: st.players.map(Q => Object.assign({}, Q, { res: Array.isArray(Q.res) ? Q.res.slice() : Q.res, dev: Array.isArray(Q.dev) ? Q.dev.slice() : Q.dev, fresh: Array.isArray(Q.fresh) ? Q.fresh.slice() : Q.fresh })),
      vOwner: st.vOwner.slice(), vLevel: st.vLevel.slice(), eOwner: st.eOwner.slice(), bank: st.bank.slice(),
      longest: Object.assign({}, st.longest), army: Object.assign({}, st.army), roadLen: (st.roadLen || []).slice(),
      log: [], offered: (st.offered || []).slice(), build: st.build ? { queue: st.build.queue.slice() } : st.build,
      discard: st.discard ? Object.assign({}, st.discard) : st.discard,
      stats: null, hist: null, histVp: null, // look-ahead copies must not count into the real game's stats
    });
  }
  // road distance from a set of networks to every corner (through empty edges, not through others' towns)
  function distFrom(st, who) {
    const g = E.geo(st), d = new Array(g.V.length).fill(9), q = [];
    const mine = o => who(o);
    st.vOwner.forEach((o, v) => { if (o >= 0 && mine(o)) { d[v] = 0; q.push(v); } });
    st.eOwner.forEach((o, e) => { if (o >= 0 && mine(o)) for (const v of g.E[e].v) if (d[v] && (st.vOwner[v] < 0 || mine(st.vOwner[v]))) { d[v] = 0; q.push(v); } });
    for (let i = 0; i < q.length; i++) {
      const v = q[i], dv = d[v];
      if (dv >= 3) continue;
      if (st.vOwner[v] >= 0 && !mine(st.vOwner[v])) continue;
      for (const e of g.V[v].edges) {
        if (st.eOwner[e] >= 0) continue;
        const u = g.E[e].v[0] === v ? g.E[e].v[1] : g.E[e].v[0];
        if (d[u] > dv + 1) { d[u] = dv + 1; q.push(u); }
      }
    }
    return d;
  }
  function spotProd(st, v, w) { let s = 0; for (const h of E.geo(st).V[v].hexes) { const r = st.hexRes[h]; if (r >= 0) s += pips(st.hexNum[h]) * w[r]; } return s; }
  function prodX(st, p) { // expected cards per 36 rolls, robber tile counted at X.ROB
    const out = [0, 0, 0, 0, 0], g = E.geo(st);
    st.vOwner.forEach((o, v) => { if (o !== p) return; for (const h of g.V[v].hexes) { const r = st.hexRes[h]; if (r >= 0) out[r] += pips(st.hexNum[h]) * st.vLevel[v] * (h === st.robber ? X.ROB : 1); } });
    return out;
  }
  function handValue(st, p, res, w, endTurn) {
    let s = 0; for (let r = 0; r < 5; r++) s += res[r] * X.CARD * Math.min(1.3, Math.max(0.7, w[r]));
    const dc = (Math.max(0, 2 - res[3]) + Math.max(0, 3 - res[4])) / 5;
    const ds = (Math.max(0, 1 - res[0]) + Math.max(0, 1 - res[1]) + Math.max(0, 1 - res[2]) + Math.max(0, 1 - res[3])) / 4;
    s += X.SYN * (2 - dc - ds);
    const tot = sum(res);
    if (endTurn && tot > 7) s -= (1 - Math.pow(5 / 6, st.n - 1)) * Math.floor(tot / 2) * X.CARD * 1.1;
    return s;
  }
  function evalX(st, p, w, opts) {
    if (st.winner === p) return 1e6;
    const P = st.players[p], vp = E.publicVP(st, p) + (P.vpCards || 0), goal = st.rules.vp;
    const PV = X.PIP0 + X.PIPK * Math.max(0, goal - vp);
    const pr = prodX(st, p), ports = E.portsOf(st, p);
    let prod = 0;
    for (let r = 0; r < 5; r++) {
      const x = pr[r], two = ports.has(E.RES[r]);
      prod += w[r] * (x <= 6 ? x : 6 + (two ? 0.95 : 0.7) * (x - 6));
      if (x > 0) prod += X.DIV;
      if (two) prod += X.PORT2 * x;
    }
    if (ports.has('any')) prod += X.PORT3 * sum(pr);
    let s = vp * X.VP + PV * prod;
    // room to grow: best open corners my roads can reach
    if (E.settlesLeft(st, p) > 0) {
      const dm = distFrom(st, o => o === p), dO = opts && opts.dOpp ? opts.dOpp : distFrom(st, o => o !== p);
      const canRoad = E.roadsLeft(st, p) > 0;
      let b1 = 0, b2 = 0;
      for (let v = 0; v < dm.length; v++) {
        const d = dm[v]; if (d > 3 || (d > 0 && !canRoad) || !E.farEnough(st, v)) continue;
        let val = (X.VP + PV * spotProd(st, v, w)) * X.DISC[d];
        if (dO[v] <= d) val *= X.CONTEST;
        if (val > b1) { b2 = b1; b1 = val; } else if (val > b2) b2 = val;
      }
      s += b1 + X.SECOND * b2;
      if (opts && opts.parts) opts.parts.grow = +(b1 + X.SECOND * b2).toFixed(2);
    }
    if (opts && opts.parts) Object.assign(opts.parts, { vp, prod: +(PV * prod).toFixed(2) });
    const L = (st.roadLen && st.roadLen[p]) || 0;
    s += X.ROAD * Math.min(L, 8);
    s += X.ARMY * (P.knights || 0);
    if (Array.isArray(P.dev)) for (const c of P.dev) s += c === 'K' ? X.KNIGHT : c === 'V' ? 0 : X.PROG;
    if (Array.isArray(P.res)) { const hv = handValue(st, p, P.res, w, opts && opts.endTurn); s += hv; if (opts && opts.parts) opts.parts.hand = +hv.toFixed(2); }
    return s;
  }
  function devEV(st) { return 0.2 * X.VP + 0.56 * (X.KNIGHT + X.ARMY * 0.5) + 0.24 * X.PROG; }

  // bank trades that turn my hand into `cost` (greedy, cheapest rate first); null if impossible
  function tradesFor(st, p, cost) {
    const res = st.players[p].res.slice(), bank = st.bank.slice(), out = [];
    for (let guard = 0; guard < 6; guard++) {
      const miss = cost.findIndex((c, r) => res[r] < c);
      if (miss < 0) return out;
      let give = -1, best = 9;
      for (let r = 0; r < 5; r++) { if (r === miss) continue; const k = E.rate(st, p, r); if (res[r] - cost[r] >= k && (k < best || (k === best && res[r] - cost[r] > res[give] - cost[give]))) { give = r; best = k; } }
      if (give < 0 || bank[miss] < 1) return null;
      res[give] -= best; bank[give] += best; res[miss]++; bank[miss]--;
      out.push({ t: 'bank', give, get: miss });
    }
    return null;
  }
  function tryApply(s, p, a) { try { return E.apply(s, p, a); } catch (e) { return null; } }

  function hardCandidates(st, p, inBuild) {
    const P = st.players[p], out = [];
    if (E.citiesLeft(st, p)) st.vOwner.forEach((o, v) => { if (o === p && st.vLevel[v] === 1) out.push({ t: 'city', v }); });
    if (E.settlesLeft(st, p)) for (const v of E.legalSettles(st, p)) out.push({ t: 'settle', v });
    if (E.roadsLeft(st, p)) for (const e of E.legalRoads(st, p)) out.push({ t: 'road', e });
    if (cnt(st.deck)) out.push({ t: 'buy' });
    const cost = a => (a.t === 'city' ? COST.city : a.t === 'settle' ? COST.settle : a.t === 'road' ? COST.road : COST.dev);
    const plans = [];
    for (const a of out) {
      const c = cost(a);
      const tr = canPay(P.res, c) ? [] : inBuild ? null : tradesFor(st, p, c);
      if (tr) plans.push({ a, tr, c });
    }
    return plans;
  }
  function scorePlan(st, p, w, pl, dOpp) {
    let s = cloneLite(st);
    for (const t of pl.tr) { s = tryApply(s, p, t); if (!s) return -1e9; }
    if (pl.a.t === 'buy') { const Q = s.players[p]; for (let r = 0; r < 5; r++) { Q.res[r] -= COST.dev[r]; s.bank[r] += COST.dev[r]; } return evalX(s, p, w, { endTurn: true, dOpp }) + devEV(s); }
    s = tryApply(s, p, pl.a); if (!s) return -1e9;
    return evalX(s, p, w, { endTurn: true, dOpp: pl.a.t === 'settle' || pl.a.t === 'road' ? null : dOpp });
  }
  function hardOffer(st, p, w, pl) { // ask the table for the one or two cards a plan lacks, before paying the bank
    if (st.offers >= X.MAXOFF || !pl.tr.length) return null;
    const P = st.players[p], miss = pl.c.map((c, r) => Math.max(0, c - P.res[r]));
    if (sum(miss) > 2 || !sum(miss)) return null;
    if (!st.players.some((Q, i) => i !== p && handOf(Q) > 0)) return null;
    const spare = P.res.map((c, r) => c - pl.c[r]), made = st.offered || [];
    const want = miss.findIndex(x => x), get = [0, 0, 0, 0, 0]; get[want] = 1;
    const gives = [0, 1, 2, 3, 4].filter(r => spare[r] > 0 && !miss[r]).sort((a, b) => spare[b] * (1 / w[b]) - spare[a] * (1 / w[a]) || a - b);
    for (const g of gives) { const t = [0, 0, 0, 0, 0]; t[g] = 1; if (!made.includes(E.offerKey(t, get))) return { t: 'offer', give: t, get }; }
    for (const g of gives) { if (spare[g] < 2) continue; const t = [0, 0, 0, 0, 0]; t[g] = 2; if (!made.includes(E.offerKey(t, get))) return { t: 'offer', give: t, get }; }
    return null;
  }
  function hardMain(st, p, rng, inBuild) {
    const w = weights(st, 'hard');
    if (!inBuild) { const pl0 = plans(st, p, w, 'hard'); const dev = devMove(st, p, 'hard', w, pl0); if (dev) return dev; }
    const dOpp = distFrom(st, o => o !== p);
    const base = evalX(st, p, w, { endTurn: true, dOpp });
    let best = null, bs = base + X.EPS;
    for (const pl of hardCandidates(st, p, inBuild)) {
      const s = scorePlan(st, p, w, pl, dOpp);
      if (s > bs) { bs = s; best = pl; }
    }
    if (!inBuild) { // a plain bank trade to get under the 7-card line
      const P = st.players[p];
      if (sum(P.res) > 7) for (let g = 0; g < 5; g++) { const k = E.rate(st, p, g); if (P.res[g] < k) continue; for (let r = 0; r < 5; r++) {
        if (r === g || st.bank[r] < 1) continue; const a = { t: 'bank', give: g, get: r }, s1 = tryApply(cloneLite(st), p, a);
        if (s1) { const v = evalX(s1, p, w, { endTurn: true, dOpp }); if (v > bs) { bs = v; best = { a, tr: [] }; } } } }
    }
    if (!best) {
      if (inBuild) return { t: 'end' };
      // nothing worth doing now: ask for the one card the best next build lacks
      const P = st.players[p];
      const wish = [{ c: COST.city, ok: E.citiesLeft(st, p) && st.vOwner.some((o, v) => o === p && st.vLevel[v] === 1) }, { c: COST.settle, ok: E.settlesLeft(st, p) && E.legalSettles(st, p).length }];
      for (const x of wish) if (x.ok) { const o = hardOffer(st, p, w, { c: x.c, tr: [1] }); if (o) return o; }
      if (X.OPP && st.offers < X.MAXOFF && st.players.some((Q, i) => i !== p && handOf(Q) > 0)) { // any one-for-one swap that improves my hand
        const made = st.offered || [], h0 = handValue(st, p, P.res, w, true);
        let bo = null, bg = X.OPP;
        for (let g = 0; g < 5; g++) { if (!P.res[g]) continue; for (let r = 0; r < 5; r++) { if (r === g) continue;
          const give = [0, 0, 0, 0, 0], get = [0, 0, 0, 0, 0]; give[g] = 1; get[r] = 1;
          if (made.includes(E.offerKey(give, get))) continue;
          const h = P.res.slice(); h[g]--; h[r]++; const gain = handValue(st, p, h, w, true) - h0;
          if (gain > bg) { bg = gain; bo = { t: 'offer', give, get }; } } }
        if (bo) return bo;
      }
      return { t: 'end' };
    }
    if (best.tr.length) { const o = hardOffer(st, p, w, best); if (o) return o; return best.tr[0]; }
    return best.a;
  }
  function hardAnswer(st, p) {
    const o = st.offer, w = weights(st, 'hard'), P = st.players[p];
    if (!canPay(P.res, o.get)) return { t: 'answer', yes: false };
    const lead = Math.max(...st.players.map((_, i) => E.publicVP(st, i)));
    if (E.publicVP(st, o.from) >= st.rules.vp - 2 || (E.publicVP(st, o.from) === lead && lead >= E.publicVP(st, p) + 2)) return { t: 'answer', yes: false };
    const s = cloneLite(st), Q = s.players[p];
    for (let r = 0; r < 5; r++) Q.res[r] += o.give[r] - o.get[r];
    const gain = evalX(s, p, w, { endTurn: true }) - evalX(st, p, w, { endTurn: true });
    return { t: 'answer', yes: gain > X.ACC };
  }
  function hardDiscard(st, p) {
    const w = weights(st, 'hard'), keep = st.players[p].res.slice(), out = [0, 0, 0, 0, 0];
    for (let k = 0; k < st.discard[p]; k++) {
      let r = -1, rs = -1e9;
      for (let i = 0; i < 5; i++) { if (!keep[i]) continue; keep[i]--; const v = handValue(st, p, keep, w, false); keep[i]++; if (v > rs) { rs = v; r = i; } }
      keep[r]--; out[r]++;
    }
    return { t: 'discard', cards: out };
  }
  // robber: hurt the leaders' production most, never my own, and steal from the leader who has cards
  function hardRobber(st, p) {
    const w = weights(st, 'hard'), g = E.geo(st), goal = st.rules.vp;
    const lf = o => { const v = E.publicVP(st, o) + Math.min(2, cnt(st.players[o].dev) * 0.3); return 1 + X.RL * v + (v >= goal - 3 ? X.RN : 0); };
    let best = null, bs = -1e9;
    for (const h of E.robberHexes(st, p)) {
      const r = st.hexRes[h], pv = r < 0 ? 0 : pips(st.hexNum[h]) * w[r];
      let s = 0;
      for (const v of g.hexVerts[h]) { const o = st.vOwner[v]; if (o < 0) continue; s += o === p ? -X.RMINE * pv * st.vLevel[v] : pv * st.vLevel[v] * lf(o); }
      const vs = E.victims(st, p, h); let from = -1, fs = -1;
      for (const o of vs) { const f = lf(o) * Math.min(1, 0.4 + 0.1 * handOf(st.players[o])); if (f > fs) { fs = f; from = o; } }
      if (from >= 0) s += X.RSTEAL * fs;
      if (s > bs) { bs = s; best = { t: 'robber', h, from }; }
    }
    return best;
  }
  function hardRoads(st, p) {
    const w = weights(st, 'hard'); let best = null, bs = -1e9;
    for (const e of E.legalRoads(st, p)) { const s = tryApply(cloneLite(st), p, { t: 'road', e }); if (!s) continue; const v = evalX(s, p, w, {}); if (v > bs) { bs = v; best = e; } }
    return best === null ? { t: 'stop' } : { t: 'road', e: best };
  }

  // ------------------------------------------------------------ Hard setup: look ahead to my second town
  const S = { DIV: 1.2, GAP: 0.4, P3: 1.5, P2: 0.3, GROW: 0.25, LOOK: 10, OLD: 0 };
  function setupVal(st, v, w, have) {
    const g = E.geo(st); let s = 0; const got = new Set();
    for (const h of g.V[v].hexes) {
      const r = st.hexRes[h]; if (r < 0) continue;
      const pv = pips(st.hexNum[h]); s += pv * w[r];
      if (have && have[r] === 0) s += pv * S.GAP * w[r];
      if (!got.has(r) && !(have && have[r] > 0)) s += S.DIV;
      got.add(r);
    }
    const port = st.ports.find(pt => g.E[pt.e].v.includes(v));
    if (port) {
      if (port.type === 'any') s += S.P3;
      else { const r = E.RES.indexOf(port.type); let own = have ? have[r] : 0; for (const h of g.V[v].hexes) if (st.hexRes[h] === r) own += pips(st.hexNum[h]); s += Math.min(4, own * S.P2); }
    }
    // room to grow: the best open corner two steps out
    let grow = 0;
    for (const u of g.V[v].adj) for (const x of g.V[u].adj) if (x !== v && st.vOwner[x] < 0 && g.V[x].adj.every(y => st.vOwner[y] < 0 && y !== v)) grow = Math.max(grow, spotProd(st, x, w));
    return s + S.GROW * grow;
  }
  function hardSetup(st, p) {
    const w = weights(st, 'hard'), g = E.geo(st);
    if (st.sub === 'settle') {
      const have = prodOf(st, p), first = have.every(x => x === 0);
      const spots = E.setupSpots(st);
      const one = spots.map(v => ({ v, s: setupVal(st, v, w, first ? null : have) })).sort((a, b) => b.s - a.s);
      if (!first) return { t: 'settle', v: one[0].v };
      // first town: others pick greedily until my second turn, then my best partner town
      const myNext = st.order.indexOf(p, st.step + 1), between = st.order.slice(st.step + 1, myNext);
      let best = one[0].v, bs = -1e9;
      for (const c of one.slice(0, st.n >= 5 ? Math.ceil(S.LOOK / 2) : S.LOOK)) { // 5-6 players: more picks between, fewer candidates (phone speed)
        const s = cloneLite(st); s.vOwner[c.v] = p; s.vLevel[c.v] = 1;
        for (const q of between) {
          let bv = -1, bq = -1e9; const hq = prodOf(s, q), fq = hq.every(x => x === 0);
          for (const u of E.setupSpots(s)) { const val = spotValue(s, u, w, fq ? null : hq, 'hard'); if (val > bq) { bq = val; bv = u; } }
          if (bv >= 0) { s.vOwner[bv] = q; s.vLevel[bv] = 1; }
        }
        const h2 = prodOf(s, p); let b2 = 0;
        for (const u of E.setupSpots(s)) b2 = Math.max(b2, setupVal(s, u, w, h2));
        const tot = c.s + b2;
        if (tot > bs) { bs = tot; best = c.v; }
      }
      return { t: 'settle', v: best };
    }
    // road: toward the best open corner two steps out, away from other players
    const dO = distFrom(st, o => o !== p);
    const opts = g.V[st.lastV].edges.filter(e => st.eOwner[e] < 0);
    let best = opts[0], bs = -1e9;
    for (const e of opts) {
      const far = g.E[e].v[0] === st.lastV ? g.E[e].v[1] : g.E[e].v[0];
      let s = 0;
      for (const u of g.V[far].adj) if (u !== st.lastV && E.farEnough(st, u)) s = Math.max(s, spotProd(st, u, w) * (dO[u] <= 1 ? 0.6 : 1));
      for (const u of g.V[far].adj) for (const x of g.V[u].adj) if (x !== far && E.farEnough(st, x) && !g.V[st.lastV].adj.includes(x) && x !== st.lastV) s = Math.max(s, spotProd(st, x, w) * 0.6 * (dO[x] <= 2 ? 0.7 : 1));
      if (s > bs) { bs = s; best = e; }
    }
    return { t: 'road', e: best };
  }

  function choose(st, p, rng) {
    rng = rng || Math.random;
    const lvl = st.players[p].level || 'medium';
    if (lvl === 'hard' && Array.isArray(st.players[p].res)) {
      switch (st.phase) {
        case 'setup': if (!S.OLD) return hardSetup(st, p); break;
        case 'main': return hardMain(st, p, rng, false);
        case 'build': return hardMain(st, p, rng, true);
        case 'discard': return hardDiscard(st, p);
        case 'robber': if (X.NEWROB) return hardRobber(st, p); break;
        case 'roll': if (X.KEAGER && !st.devUsed && E.playable(st, p, 'K') > 0) return { t: 'play', card: 'K' }; break;
        case 'roads': return hardRoads(st, p);
        case 'trade': if (st.offer.stage === 'ask') return hardAnswer(st, p); break;
      }
    }
    switch (st.phase) {
      case 'setup': return setupMove(st, p, lvl, rng);
      case 'discard': return discardMove(st, p, lvl);
      case 'robber': return robberMove(st, p, lvl, rng);
      case 'roads': { const w = weights(st, lvl), pl = plans(st, p, w, lvl); const opts = E.legalRoads(st, p);
        const want = pl.tgt && pl.tgt.path.len > 0 ? pl.tgt.path.e : -1;
        return opts.length ? { t: 'road', e: opts.includes(want) ? want : opts[0] } : { t: 'stop' }; }
      case 'trade': {
        const o = st.offer;
        if (o.stage === 'ask') return answer(st, p, lvl, rng);
        const yes = o.resp.map((r, i) => (r ? i : -1)).filter(i => i >= 0);
        yes.sort((a, b) => E.publicVP(st, a) - E.publicVP(st, b));
        return { t: 'deal', with: yes[0] };
      }
      case 'roll': { const d = devMove(st, p, lvl, weights(st, lvl), { list: [], tgt: null }); return d && d.card === 'K' && lvl !== 'easy' ? d : { t: 'roll' }; }
      case 'main': return mainMove(st, p, lvl, rng);
      case 'build': return buildMove(st, p, lvl, rng);
    }
    return { t: 'end' };
  }

  // 2026-12-15: exports added (no logic changed) so the frozen Expert v1 milestone (tests/expert-v1.js) runs on frozen Hard
  const api = { choose, weights, prodOf, spotValue, answer, _x: { evalX, X, S, parts: (st, p, w) => { const o = { endTurn: true, parts: {} }; evalX(st, p, w, o); return o.parts; },
    cloneLite, distFrom, handValue, tradesFor, hardCandidates, scorePlan, devEV, hardOffer, hardAnswer, hardDiscard, hardRoads, hardSetup, hardRobber, plans, prodX, spotProd } };
  if (node) module.exports = api; else root.CatanAI = api;
})(typeof window !== 'undefined' ? window : globalThis);
